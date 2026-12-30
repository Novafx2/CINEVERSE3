import { assertSafeOutboundUrl, inspectGoogleDrivePreview } from './linkInspector';
import {
  buildDropboxDirectCandidate,
  extractPCloudPublinkInfo,
  identifyVideoProvider,
  UniversalResolutionResult
} from './universalVideoResolver';

const MAX_REDIRECTS = 5;
const REQUEST_TIMEOUT_MS = 7000;
const SERVER_CACHE_TTL_MS = 60 * 1000;
const MAX_CACHE_ENTRIES = 200;

interface ServerCacheEntry {
  result: UniversalResolutionResult;
  expiresAt: number;
}

const serverResolveCache = new Map<string, ServerCacheEntry>();
const inflightServerResolves = new Map<string, Promise<UniversalResolutionResult>>();

// Simple bounded in-memory sliding-window rate limiter per client IP
const RATE_WINDOW_MS = 60 * 1000;
const RATE_MAX_REQUESTS = 30;
const ipHits = new Map<string, number[]>();

export function checkVideoResolveRateLimit(ipKey: string): boolean {
  const key = (ipKey || 'unknown').slice(0, 64);
  const now = Date.now();
  const prev = (ipHits.get(key) || []).filter(ts => now - ts < RATE_WINDOW_MS);
  if (prev.length >= RATE_MAX_REQUESTS) {
    ipHits.set(key, prev);
    return false;
  }
  prev.push(now);
  if (ipHits.size > 500) {
    const oldest = ipHits.keys().next().value;
    if (oldest) ipHits.delete(oldest);
  }
  ipHits.set(key, prev);
  return true;
}

function cacheServerResult(key: string, result: UniversalResolutionResult): void {
  if (serverResolveCache.size >= MAX_CACHE_ENTRIES) {
    const oldest = serverResolveCache.keys().next().value;
    if (oldest) serverResolveCache.delete(oldest);
  }
  serverResolveCache.set(key, {
    result,
    expiresAt: Date.now() + SERVER_CACHE_TTL_MS
  });
}

function inferStreamTypeFromContentTypeAndPath(
  contentType: string,
  urlPathOrHint: string
): 'mp4' | 'webm' | 'hls' | null {
  const ct = (contentType || '').toLowerCase().split(';')[0].trim();
  const lower = (urlPathOrHint || '').toLowerCase();

  if (
    ct === 'application/vnd.apple.mpegurl' ||
    ct === 'application/x-mpegurl' ||
    ct === 'audio/mpegurl' ||
    /\.m3u8($|[?#&/;])/i.test(lower)
  ) {
    return 'hls';
  }
  if (ct === 'video/webm' || /\.webm($|[?#&/;])/i.test(lower)) {
    return 'webm';
  }
  if (
    ct === 'video/mp4' ||
    ct === 'video/x-m4v' ||
    ct === 'video/quicktime' ||
    ct.startsWith('video/')
  ) {
    return 'mp4';
  }
  if (
    (ct === 'application/octet-stream' || ct === 'binary/octet-stream' || !ct) &&
    /\.(mp4|m4v|mov)($|[?#&/;])/i.test(lower)
  ) {
    return 'mp4';
  }
  return null;
}

function isAllowedPCloudMediaHost(hostname: string): boolean {
  const lower = (hostname || '').toLowerCase();
  return (
    lower === 'pcloud.com' ||
    lower.endsWith('.pcloud.com') ||
    lower === 'filedn.com' ||
    lower.endsWith('.filedn.com') ||
    lower === 'filedn.eu' ||
    lower.endsWith('.filedn.eu')
  );
}

function isAllowedDropboxHost(hostname: string): boolean {
  const lower = (hostname || '').toLowerCase();
  return (
    lower === 'dropbox.com' ||
    lower.endsWith('.dropbox.com') ||
    lower === 'dropboxusercontent.com' ||
    lower.endsWith('.dropboxusercontent.com')
  );
}

async function resolveDropboxUrl(originalUrl: string): Promise<UniversalResolutionResult> {
  const candidate = buildDropboxDirectCandidate(originalUrl);
  if (!candidate.ok || !candidate.directUrl) {
    return {
      ok: false,
      provider: 'dropbox',
      providerName: 'Dropbox',
      originalUrl,
      playbackMode: 'external_share',
      streamType: 'external_share',
      requiresServerResolution: true,
      requiresExternalAction: true,
      errorCode: candidate.isFolder ? 'DROPBOX_FOLDER_UNSUPPORTED' : 'DROPBOX_INVALID_URL',
      message:
        candidate.error ||
        'This Dropbox link cannot be played directly inside the video player.'
    };
  }

  let currentUrl = candidate.directUrl;
  let lastStatus: number | null = null;
  let contentType = '';
  let corsHeader: string | null = null;
  let acceptRanges = false;
  let contentDisposition = '';

  try {
    for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
      const safeParsed = await assertSafeOutboundUrl(currentUrl);
      if (hop === 0 && !isAllowedDropboxHost(safeParsed.hostname)) {
        return {
          ok: false,
          provider: 'dropbox',
          providerName: 'Dropbox',
          originalUrl,
          playbackMode: 'external_share',
          streamType: 'external_share',
          requiresServerResolution: true,
          requiresExternalAction: true,
          errorCode: 'DROPBOX_HOST_BLOCKED',
          message: 'Dropbox link did not resolve to a permitted Dropbox host.'
        };
      }

      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

      try {
        let resp = await fetch(safeParsed.toString(), {
          method: 'HEAD',
          redirect: 'manual',
          signal: controller.signal,
          headers: { 'User-Agent': 'CINEVERSE-VideoResolver/1.0' }
        });

        if (resp.status === 405 || resp.status === 501) {
          await resp.body?.cancel().catch(() => {});
          resp = await fetch(safeParsed.toString(), {
            method: 'GET',
            redirect: 'manual',
            signal: controller.signal,
            headers: {
              Range: 'bytes=0-0',
              'User-Agent': 'CINEVERSE-VideoResolver/1.0'
            }
          });
        }

        lastStatus = resp.status;

        if (resp.status >= 300 && resp.status < 400) {
          const location = resp.headers.get('location');
          await resp.body?.cancel().catch(() => {});
          if (!location || hop === MAX_REDIRECTS) {
            return {
              ok: false,
              provider: 'dropbox',
              providerName: 'Dropbox',
              originalUrl,
              playbackMode: 'external_share',
              streamType: 'external_share',
              requiresServerResolution: true,
              requiresExternalAction: true,
              errorCode: 'DROPBOX_REDIRECT_FAILED',
              message:
                'Dropbox returned an incomplete redirect. Try opening the link directly on Dropbox.'
            };
          }
          const nextUrl = new URL(location, safeParsed.toString()).toString();
          const nextHost = new URL(nextUrl).hostname.toLowerCase();
          if (
            (nextHost === 'dropbox.com' || nextHost.endsWith('.dropbox.com')) &&
            nextUrl.toLowerCase().includes('/login')
          ) {
            return {
              ok: false,
              provider: 'dropbox',
              providerName: 'Dropbox',
              originalUrl,
              playbackMode: 'external_share',
              streamType: 'external_share',
              requiresServerResolution: true,
              requiresExternalAction: true,
              errorCode: 'DROPBOX_LOGIN_REQUIRED',
              message:
                'This Dropbox file requires sign-in or access permission. Share it publicly as "Anyone with the link can view".'
            };
          }
          currentUrl = nextUrl;
          continue;
        }

        contentType = resp.headers.get('content-type') || '';
        corsHeader = resp.headers.get('access-control-allow-origin');
        acceptRanges = (resp.headers.get('accept-ranges') || '').toLowerCase() === 'bytes';
        contentDisposition = resp.headers.get('content-disposition') || '';
        await resp.body?.cancel().catch(() => {});
        break;
      } finally {
        clearTimeout(timer);
      }
    }
  } catch (err: any) {
    const isTimeout = err?.name === 'AbortError';
    return {
      ok: false,
      provider: 'dropbox',
      providerName: 'Dropbox',
      originalUrl,
      playbackMode: 'external_share',
      streamType: 'external_share',
      requiresServerResolution: true,
      requiresExternalAction: true,
      errorCode: isTimeout ? 'DROPBOX_TIMEOUT' : 'DROPBOX_NETWORK_ERROR',
      message: isTimeout
        ? 'Timed out while verifying this Dropbox video link. Try retrying or open it on Dropbox.'
        : 'Unable to verify this Dropbox video link right now. Open it directly on Dropbox below.'
    };
  }

  if (lastStatus === 404 || lastStatus === 410) {
    return {
      ok: false,
      provider: 'dropbox',
      providerName: 'Dropbox',
      originalUrl,
      playbackMode: 'external_share',
      streamType: 'external_share',
      requiresServerResolution: true,
      requiresExternalAction: true,
      errorCode: 'DROPBOX_NOT_FOUND',
      message: 'This Dropbox link appears to be expired, removed, or invalid (HTTP 404).'
    };
  }

  if (lastStatus === 401 || lastStatus === 403) {
    return {
      ok: false,
      provider: 'dropbox',
      providerName: 'Dropbox',
      originalUrl,
      playbackMode: 'external_share',
      streamType: 'external_share',
      requiresServerResolution: true,
      requiresExternalAction: true,
      errorCode: 'DROPBOX_ACCESS_DENIED',
      message:
        'Dropbox denied access to this file. Ensure link sharing is enabled for anyone with the link.'
    };
  }

  const ctLower = contentType.toLowerCase().split(';')[0].trim();
  if (ctLower === 'text/html' || ctLower === 'application/xhtml+xml') {
    return {
      ok: false,
      provider: 'dropbox',
      providerName: 'Dropbox',
      originalUrl,
      playbackMode: 'external_share',
      streamType: 'external_share',
      requiresServerResolution: true,
      requiresExternalAction: true,
      errorCode: 'DROPBOX_HTML_RESPONSE',
      message:
        'Dropbox returned a webpage instead of a playable video stream. The file may require login, be password-protected, or exceed preview limits.'
    };
  }

  if (lastStatus === null || lastStatus < 200 || lastStatus >= 400) {
    return {
      ok: false,
      provider: 'dropbox',
      providerName: 'Dropbox',
      originalUrl,
      playbackMode: 'external_share',
      streamType: 'external_share',
      requiresServerResolution: true,
      requiresExternalAction: true,
      errorCode: 'DROPBOX_UNAVAILABLE',
      message: `Dropbox returned HTTP ${lastStatus ?? 'unknown'} for this video link.`
    };
  }

  const inferred = inferStreamTypeFromContentTypeAndPath(
    contentType,
    `${candidate.directUrl} ${contentDisposition}`
  );
  if (!inferred) {
    return {
      ok: false,
      provider: 'dropbox',
      providerName: 'Dropbox',
      originalUrl,
      playbackMode: 'external_share',
      streamType: 'external_share',
      requiresServerResolution: true,
      requiresExternalAction: true,
      contentType,
      errorCode: 'DROPBOX_NON_VIDEO',
      message: `This Dropbox file does not appear to be a browser-playable video (${contentType || 'unknown type'}). Open it on Dropbox instead.`
    };
  }

  return {
    ok: true,
    provider: 'dropbox',
    providerName: 'Dropbox',
    originalUrl,
    resolvedUrl: candidate.directUrl,
    playbackMode: 'direct',
    streamType: inferred,
    contentType: contentType || (inferred === 'hls' ? 'application/vnd.apple.mpegurl' : `video/${inferred}`),
    corsAllowed: corsHeader !== null ? true : false,
    acceptRanges,
    requiresServerResolution: true,
    requiresExternalAction: false,
    ephemeral: true,
    message: `Dropbox ${inferred.toUpperCase()} stream verified for in-player playback.`
  };
}

async function resolvePCloudUrl(originalUrl: string): Promise<UniversalResolutionResult> {
  const info = extractPCloudPublinkInfo(originalUrl);
  if (!info.isPCloudShare || info.isFolder || !info.code) {
    return {
      ok: false,
      provider: 'pcloud',
      providerName: 'pCloud',
      originalUrl,
      playbackMode: 'external_share',
      streamType: 'external_share',
      requiresServerResolution: true,
      requiresExternalAction: true,
      errorCode: info.isFolder ? 'PCLOUD_FOLDER_UNSUPPORTED' : 'PCLOUD_INVALID_LINK',
      message: info.isFolder
        ? 'pCloud folder links cannot be streamed inside the player. Share an individual video file instead.'
        : 'This pCloud link format could not be resolved via pCloud’s public API. Use a full share link containing ?code=...'
    };
  }

  // Strictly allowlisted official pCloud public API hosts (US or EU)
  const apiHost = info.region === 'eu' ? 'eapi.pcloud.com' : 'api.pcloud.com';
  const apiUrl = `https://${apiHost}/getpublinkdownload?code=${encodeURIComponent(info.code)}`;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  try {
    const resp = await fetch(apiUrl, {
      method: 'GET',
      redirect: 'error',
      signal: controller.signal,
      headers: {
        Accept: 'application/json',
        'User-Agent': 'CINEVERSE-VideoResolver/1.0'
      }
    });

    if (!resp.ok) {
      await resp.body?.cancel().catch(() => {});
      return {
        ok: false,
        provider: 'pcloud',
        providerName: 'pCloud',
        originalUrl,
        playbackMode: 'external_share',
        streamType: 'external_share',
        requiresServerResolution: true,
        requiresExternalAction: true,
        errorCode: 'PCLOUD_API_ERROR',
        message: `pCloud public API returned HTTP ${resp.status}. Try again later or open on pCloud.`
      };
    }

    const rawText = (await resp.text()).slice(0, 32 * 1024);
    let data: any;
    try {
      data = JSON.parse(rawText);
    } catch {
      return {
        ok: false,
        provider: 'pcloud',
        providerName: 'pCloud',
        originalUrl,
        playbackMode: 'external_share',
        streamType: 'external_share',
        requiresServerResolution: true,
        requiresExternalAction: true,
        errorCode: 'PCLOUD_INVALID_RESPONSE',
        message: 'pCloud returned an unexpected response. Open the link directly on pCloud.'
      };
    }

    if (typeof data?.result !== 'number' || data.result !== 0) {
      const code = Number(data?.result);
      let message =
        'This pCloud link could not be resolved right now. It may be private, password-protected, or expired.';
      if (code === 7001 || code === 7005 || code === 2009) {
        message = 'This pCloud link is expired, invalid, or has been deleted.';
      } else if (code === 7002 || code === 7004 || code === 2000) {
        message =
          'This pCloud link is password-protected or requires authorization. Open it on pCloud instead.';
      } else if (code === 7003) {
        message = 'This pCloud link points to a folder or exceeds public download traffic limits.';
      }
      return {
        ok: false,
        provider: 'pcloud',
        providerName: 'pCloud',
        originalUrl,
        playbackMode: 'external_share',
        streamType: 'external_share',
        requiresServerResolution: true,
        requiresExternalAction: true,
        errorCode: `PCLOUD_RESULT_${Number.isFinite(code) ? code : 'ERROR'}`,
        message
      };
    }

    const hosts: unknown[] = Array.isArray(data.hosts) ? data.hosts : [];
    const selectedHost = typeof hosts[0] === 'string' ? hosts[0].trim() : '';
    const mediaPath = typeof data.path === 'string' ? data.path.trim() : '';

    if (
      !selectedHost ||
      !mediaPath ||
      !mediaPath.startsWith('/') ||
      mediaPath.startsWith('//') ||
      mediaPath.includes('\\') ||
      !isAllowedPCloudMediaHost(selectedHost)
    ) {
      return {
        ok: false,
        provider: 'pcloud',
        providerName: 'pCloud',
        originalUrl,
        playbackMode: 'external_share',
        streamType: 'external_share',
        requiresServerResolution: true,
        requiresExternalAction: true,
        errorCode: 'PCLOUD_HOST_INVALID',
        message: 'pCloud did not return a permitted video streaming host.'
      };
    }

    const inferred = inferStreamTypeFromContentTypeAndPath('', mediaPath);
    if (!inferred) {
      return {
        ok: false,
        provider: 'pcloud',
        providerName: 'pCloud',
        originalUrl,
        playbackMode: 'external_share',
        streamType: 'external_share',
        requiresServerResolution: true,
        requiresExternalAction: true,
        errorCode: 'PCLOUD_NON_VIDEO',
        message:
          'This pCloud file is not a browser-playable video format (MP4, WebM, or HLS M3U8). Open it on pCloud instead.'
      };
    }

    const resolvedUrl = `https://${selectedHost}${mediaPath}`;
    const validatedUrl = await assertSafeOutboundUrl(resolvedUrl);
    if (validatedUrl.hostname.toLowerCase() !== selectedHost.toLowerCase()) {
      return {
        ok: false,
        provider: 'pcloud',
        providerName: 'pCloud',
        originalUrl,
        playbackMode: 'external_share',
        streamType: 'external_share',
        requiresServerResolution: true,
        requiresExternalAction: true,
        errorCode: 'PCLOUD_HOST_MISMATCH',
        message: 'pCloud did not return a valid streaming URL.'
      };
    }

    return {
      ok: true,
      provider: 'pcloud',
      providerName: 'pCloud',
      originalUrl,
      resolvedUrl,
      playbackMode: 'direct',
      streamType: inferred,
      contentType: inferred === 'hls' ? 'application/vnd.apple.mpegurl' : `video/${inferred}`,
      corsAllowed: null,
      acceptRanges: true,
      requiresServerResolution: true,
      requiresExternalAction: false,
      ephemeral: true,
      message: `pCloud ${inferred.toUpperCase()} stream resolved via official public API (temporary playback URL).`
    };
  } catch (err: any) {
    const isTimeout = err?.name === 'AbortError';
    return {
      ok: false,
      provider: 'pcloud',
      providerName: 'pCloud',
      originalUrl,
      playbackMode: 'external_share',
      streamType: 'external_share',
      requiresServerResolution: true,
      requiresExternalAction: true,
      errorCode: isTimeout ? 'PCLOUD_TIMEOUT' : 'PCLOUD_NETWORK_ERROR',
      message: isTimeout
        ? 'Timed out while resolving this pCloud link. Try retrying or open it on pCloud.'
        : 'Unable to reach pCloud’s public link API right now. Open the link directly on pCloud.'
    };
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Safely resolves supported video sharing links on the server with:
 * - Strict SSRF protection & host allowlisting
 * - Request timeouts & redirect limits
 * - Short-TTL caching & in-flight deduplication
 * - Zero credential exposure & zero scraping/bypass logic
 */
export async function resolveVideoUrlOnServer(rawUrl: string): Promise<UniversalResolutionResult> {
  const trimmed = (rawUrl || '').trim();
  if (!trimmed || trimmed.length > 2048) {
    return {
      ok: false,
      provider: 'unsupported',
      providerName: 'Invalid URL',
      originalUrl: trimmed,
      playbackMode: 'unsupported',
      streamType: 'unsupported',
      requiresServerResolution: false,
      requiresExternalAction: false,
      errorCode: 'INVALID_INPUT',
      message: 'Provide a valid http(s) URL up to 2048 characters.'
    };
  }

  const identification = identifyVideoProvider(trimmed);

  // Never make outbound requests for TeraBox or MEGA (no safe unauthenticated direct stream API)
  if (identification.provider === 'terabox') {
    return {
      ok: false,
      provider: 'terabox',
      providerName: 'TeraBox',
      originalUrl: trimmed,
      playbackMode: 'terabox_share',
      streamType: 'terabox_share',
      requiresServerResolution: false,
      requiresExternalAction: true,
      errorCode: 'TERABOX_UNSUPPORTED_DIRECT',
      message:
        'TeraBox does not offer a public direct video-streaming API for in-player playback without account authentication. Use "Open in TeraBox" to watch on the original platform.'
    };
  }

  if (identification.provider === 'mega') {
    return {
      ok: false,
      provider: 'mega',
      providerName: 'MEGA',
      originalUrl: trimmed,
      playbackMode: 'external_share',
      streamType: 'external_share',
      requiresServerResolution: false,
      requiresExternalAction: true,
      errorCode: 'MEGA_ENCRYPTED_SHARE',
      message:
        'MEGA files are end-to-end encrypted and cannot be streamed directly inside this player without MEGA’s official client decryption. Use "Open on MEGA" to watch on the original platform.'
    };
  }

  if (identification.provider === 'google_drive') {
    if (!identification.fileId || identification.isFolder) {
      return {
        ok: false,
        provider: 'google_drive',
        providerName: 'Google Drive',
        originalUrl: trimmed,
        playbackMode: 'unsupported',
        streamType: 'unsupported',
        requiresServerResolution: false,
        requiresExternalAction: false,
        errorCode: 'DRIVE_INVALID_LINK',
        message: identification.isFolder
          ? 'Google Drive folder links cannot be streamed as a single video.'
          : 'Could not extract a Google Drive file ID from this URL.'
      };
    }
    const preview = await inspectGoogleDrivePreview(identification.fileId);
    return {
      ok: preview.accessible || preview.driveStatus === 'unverified',
      provider: 'google_drive',
      providerName: 'Google Drive',
      originalUrl: trimmed,
      embedUrl: preview.previewUrl,
      playbackMode: 'embed',
      streamType: 'embed',
      requiresServerResolution: false,
      requiresExternalAction: false,
      message: preview.message,
      errorCode: preview.accessible ? undefined : `DRIVE_${preview.driveStatus.toUpperCase()}`
    };
  }

  // Only perform outbound server resolution for explicitly supported share providers (Dropbox & pCloud)
  if (identification.provider !== 'dropbox' && identification.provider !== 'pcloud') {
    if (
      identification.provider === 'direct_mp4' ||
      identification.provider === 'direct_webm' ||
      identification.provider === 'hls' ||
      identification.provider === 'dash'
    ) {
      return {
        ok: true,
        provider: identification.provider,
        providerName: identification.providerName,
        originalUrl: trimmed,
        resolvedUrl: trimmed,
        playbackMode: 'direct',
        streamType:
          identification.provider === 'hls'
            ? 'hls'
            : identification.provider === 'dash'
              ? 'dash'
              : identification.provider === 'direct_webm'
                ? 'webm'
                : 'mp4',
        requiresServerResolution: false,
        requiresExternalAction: false,
        message: 'Direct stream URL ready for playback.'
      };
    }

    return {
      ok: false,
      provider: identification.provider,
      providerName: identification.providerName,
      originalUrl: trimmed,
      playbackMode: identification.provider === 'unsupported' ? 'unsupported' : 'external_share',
      streamType: identification.provider === 'unsupported' ? 'unsupported' : 'external_share',
      requiresServerResolution: false,
      requiresExternalAction: identification.provider !== 'unsupported',
      errorCode: 'PROVIDER_DIRECT_UNSUPPORTED',
      message:
        identification.provider === 'unsupported'
          ? 'This video link format is unsupported.'
          : `Direct in-player resolution is not supported for ${identification.providerName}.`
    };
  }

  // Short-TTL cache & in-flight deduplication
  const cached = serverResolveCache.get(trimmed);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.result;
  }
  const existingPromise = inflightServerResolves.get(trimmed);
  if (existingPromise) {
    return existingPromise;
  }

  const work = (async (): Promise<UniversalResolutionResult> => {
    try {
      const result =
        identification.provider === 'dropbox'
          ? await resolveDropboxUrl(trimmed)
          : await resolvePCloudUrl(trimmed);
      cacheServerResult(trimmed, result);
      return result;
    } finally {
      inflightServerResolves.delete(trimmed);
    }
  })();

  inflightServerResolves.set(trimmed, work);
  return work;
}
