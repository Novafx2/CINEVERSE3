import {
  classifyPlaybackLink,
  extractGoogleDriveInfo,
  isDisallowedHost,
  isTeraBoxHostname
} from '../utils/videoLinkClassifier';

export type UniversalVideoProvider =
  | 'google_drive'
  | 'terabox'
  | 'mega'
  | 'dropbox'
  | 'pcloud'
  | 'direct_mp4'
  | 'direct_webm'
  | 'hls'
  | 'dash'
  | 'official_embed'
  | 'external_share'
  | 'unsupported';

export type UniversalPlaybackMode =
  | 'direct'
  | 'embed'
  | 'terabox_share'
  | 'external_share'
  | 'unsupported';

export type UniversalStreamType =
  | 'mp4'
  | 'webm'
  | 'hls'
  | 'dash'
  | 'embed'
  | 'terabox_share'
  | 'external_share'
  | 'unsupported';

export interface UniversalProviderIdentification {
  provider: UniversalVideoProvider;
  providerName: string;
  normalizedUrl: string;
  isFolder: boolean;
  requiresServerResolution: boolean;
  fileId?: string;
  pcloudRegion?: 'us' | 'eu';
}

export interface UniversalResolutionResult {
  ok: boolean;
  provider: UniversalVideoProvider;
  providerName: string;
  originalUrl: string;
  resolvedUrl?: string;
  embedUrl?: string;
  playbackMode: UniversalPlaybackMode;
  streamType?: UniversalStreamType;
  contentType?: string;
  corsAllowed?: boolean | null;
  acceptRanges?: boolean;
  requiresServerResolution: boolean;
  requiresExternalAction: boolean;
  ephemeral?: boolean;
  message: string;
  errorCode?: string;
}

const VIDEO_FILE_EXT_REGEX = /\.(mp4|m4v|mov|webm|m3u8|mpd)($|[?#&/;])/i;
const PCLOUD_CODE_REGEX = /^[a-zA-Z0-9_-]{4,64}$/;

const RESOLVED_CACHE_TTL_MS = 2 * 60 * 1000;
const RESOLVE_TIMEOUT_MS = 10000;

interface CachedEntry {
  result: UniversalResolutionResult;
  expiresAt: number;
}

const clientResolutionCache = new Map<string, CachedEntry>();
const inflightClientResolutions = new Map<string, Promise<UniversalResolutionResult>>();

function isSafeHttpUrl(rawUrl: string): URL | null {
  const trimmed = (rawUrl || '').trim();
  if (!trimmed || trimmed.length > 2048) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return null;
    if (isDisallowedHost(parsed.hostname)) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function isDropboxHostname(hostname: string): boolean {
  const lower = hostname.toLowerCase();
  return (
    lower === 'dropbox.com' ||
    lower.endsWith('.dropbox.com') ||
    lower === 'dropboxusercontent.com' ||
    lower.endsWith('.dropboxusercontent.com')
  );
}

export function isMegaHostname(hostname: string): boolean {
  const lower = hostname.toLowerCase();
  return (
    lower === 'mega.nz' ||
    lower.endsWith('.mega.nz') ||
    lower === 'mega.co.nz' ||
    lower.endsWith('.mega.co.nz')
  );
}

export function isPCloudHostname(hostname: string): boolean {
  const lower = hostname.toLowerCase();
  return (
    lower === 'pcloud.link' ||
    lower.endsWith('.pcloud.link') ||
    lower === 'pcloud.com' ||
    lower.endsWith('.pcloud.com') ||
    lower === 'pc.cd' ||
    lower.endsWith('.pc.cd')
  );
}

export function isPCloudDirectCdnHostname(hostname: string): boolean {
  const lower = hostname.toLowerCase();
  return (
    lower === 'filedn.com' ||
    lower.endsWith('.filedn.com') ||
    lower === 'filedn.eu' ||
    lower.endsWith('.filedn.eu')
  );
}

export interface DropboxCandidateInfo {
  ok: boolean;
  isFolder: boolean;
  directUrl?: string;
  streamType?: 'mp4' | 'webm' | 'hls';
  hasVideoExtension: boolean;
  error?: string;
}

/**
 * Builds an official Dropbox direct-render URL (`raw=1`) while keeping all
 * signed query parameters (`rlkey`, `st`, etc.) intact. Never modifies saved DB URLs.
 */
export function buildDropboxDirectCandidate(rawUrl: string): DropboxCandidateInfo {
  const parsed = isSafeHttpUrl(rawUrl);
  if (!parsed || !isDropboxHostname(parsed.hostname)) {
    return {
      ok: false,
      isFolder: false,
      hasVideoExtension: false,
      error: 'Invalid Dropbox URL.'
    };
  }

  const pathLower = parsed.pathname.toLowerCase();
  if (pathLower.includes('/sh/') || pathLower.includes('/scl/fo/')) {
    return {
      ok: false,
      isFolder: true,
      hasVideoExtension: false,
      error:
        'Dropbox folder links cannot be streamed directly. Paste an individual Dropbox video file share link.'
    };
  }

  let decodedPath = pathLower;
  try {
    decodedPath = decodeURIComponent(parsed.pathname).toLowerCase();
  } catch {
    decodedPath = pathLower;
  }

  const hasVideoExtension = VIDEO_FILE_EXT_REGEX.test(pathLower) || VIDEO_FILE_EXT_REGEX.test(decodedPath);
  const streamType: 'mp4' | 'webm' | 'hls' | undefined =
    /\.m3u8($|[?#&/;])/i.test(decodedPath)
      ? 'hls'
      : /\.webm($|[?#&/;])/i.test(decodedPath)
        ? 'webm'
        : /\.(mp4|m4v|mov)($|[?#&/;])/i.test(decodedPath)
          ? 'mp4'
          : undefined;

  const candidate = new URL(parsed.toString());
  const hostLower = candidate.hostname.toLowerCase();
  if (hostLower.endsWith('dropbox.com')) {
    candidate.searchParams.delete('dl');
    candidate.searchParams.set('raw', '1');
  }

  return {
    ok: true,
    isFolder: false,
    directUrl: candidate.toString(),
    streamType,
    hasVideoExtension
  };
}

export interface PCloudPublinkInfo {
  isPCloudShare: boolean;
  isFolder: boolean;
  code: string | null;
  region: 'us' | 'eu';
  isShortLink: boolean;
}

/**
 * Extracts pCloud public share code and API region from official pCloud share URLs.
 */
export function extractPCloudPublinkInfo(rawUrl: string): PCloudPublinkInfo {
  const parsed = isSafeHttpUrl(rawUrl);
  if (!parsed || !isPCloudHostname(parsed.hostname)) {
    return { isPCloudShare: false, isFolder: false, code: null, region: 'us', isShortLink: false };
  }

  const hostLower = parsed.hostname.toLowerCase();
  if (hostLower === 'pc.cd' || hostLower.endsWith('.pc.cd')) {
    return { isPCloudShare: true, isFolder: false, code: null, region: 'us', isShortLink: true };
  }

  const region: 'us' | 'eu' =
    hostLower === 'e.pcloud.link' || hostLower.endsWith('.e.pcloud.link') || hostLower === 'e.pcloud.com'
      ? 'eu'
      : 'us';

  const codeParam = (parsed.searchParams.get('code') || '').trim();
  const isValidCode = PCLOUD_CODE_REGEX.test(codeParam);
  const pathLower = parsed.pathname.toLowerCase();

  return {
    isPCloudShare: true,
    isFolder: pathLower.includes('folder'),
    code: isValidCode ? codeParam : null,
    region,
    isShortLink: false
  };
}

/**
 * Automatically identifies the video provider from any pasted or saved URL.
 * Pure, synchronous, zero network calls.
 */
export function identifyVideoProvider(rawUrl: string): UniversalProviderIdentification {
  const trimmed = (rawUrl || '').trim();
  if (!trimmed) {
    return {
      provider: 'unsupported',
      providerName: 'None',
      normalizedUrl: '',
      isFolder: false,
      requiresServerResolution: false
    };
  }

  // Google Drive (including legacy /api/stream/drive?id=...)
  const driveInfo = extractGoogleDriveInfo(trimmed);
  if (driveInfo.isGoogleDrive) {
    return {
      provider: driveInfo.isFolder ? 'unsupported' : 'google_drive',
      providerName: driveInfo.isFolder ? 'Google Drive Folder' : 'Google Drive',
      normalizedUrl: driveInfo.canonicalUrl || trimmed,
      isFolder: driveInfo.isFolder,
      requiresServerResolution: false,
      fileId: driveInfo.fileId || undefined
    };
  }

  const parsed = isSafeHttpUrl(trimmed);
  if (!parsed) {
    return {
      provider: 'unsupported',
      providerName: 'Invalid URL',
      normalizedUrl: trimmed,
      isFolder: false,
      requiresServerResolution: false
    };
  }

  const hostLower = parsed.hostname.toLowerCase();

  if (isTeraBoxHostname(hostLower)) {
    return {
      provider: 'terabox',
      providerName: 'TeraBox',
      normalizedUrl: trimmed,
      isFolder: false,
      requiresServerResolution: false
    };
  }

  if (isMegaHostname(hostLower)) {
    return {
      provider: 'mega',
      providerName: 'MEGA',
      normalizedUrl: trimmed,
      isFolder: /\/folder\//i.test(parsed.pathname),
      requiresServerResolution: false
    };
  }

  if (isDropboxHostname(hostLower)) {
    const dbxInfo = buildDropboxDirectCandidate(trimmed);
    return {
      provider: 'dropbox',
      providerName: 'Dropbox',
      normalizedUrl: trimmed,
      isFolder: dbxInfo.isFolder,
      requiresServerResolution: !dbxInfo.isFolder
    };
  }

  if (isPCloudHostname(hostLower)) {
    const pcloudInfo = extractPCloudPublinkInfo(trimmed);
    return {
      provider: 'pcloud',
      providerName: 'pCloud',
      normalizedUrl: trimmed,
      isFolder: pcloudInfo.isFolder,
      requiresServerResolution: Boolean(pcloudInfo.code) && !pcloudInfo.isFolder,
      fileId: pcloudInfo.code || undefined,
      pcloudRegion: pcloudInfo.region
    };
  }

  // Fallback to existing battle-tested classifier for direct MP4/WebM/HLS/DASH & official embeds
  const base = classifyPlaybackLink(trimmed);
  if (!base.valid || base.mode === 'unsupported') {
    return {
      provider: 'unsupported',
      providerName: base.providerName || 'Unsupported',
      normalizedUrl: trimmed,
      isFolder: false,
      requiresServerResolution: false
    };
  }

  if (base.mode === 'direct') {
    if (base.type === 'hls') {
      return {
        provider: 'hls',
        providerName: isPCloudDirectCdnHostname(hostLower) ? 'pCloud HLS' : base.providerName,
        normalizedUrl: base.normalizedUrl || trimmed,
        isFolder: false,
        requiresServerResolution: false
      };
    }
    if (base.type === 'dash') {
      return {
        provider: 'dash',
        providerName: base.providerName,
        normalizedUrl: base.normalizedUrl || trimmed,
        isFolder: false,
        requiresServerResolution: false
      };
    }
    if (base.type === 'webm') {
      return {
        provider: 'direct_webm',
        providerName: isPCloudDirectCdnHostname(hostLower) ? 'pCloud WebM' : base.providerName,
        normalizedUrl: base.normalizedUrl || trimmed,
        isFolder: false,
        requiresServerResolution: false
      };
    }
    return {
      provider: 'direct_mp4',
      providerName: isPCloudDirectCdnHostname(hostLower) ? 'pCloud Direct' : base.providerName,
      normalizedUrl: base.normalizedUrl || trimmed,
      isFolder: false,
      requiresServerResolution: false
    };
  }

  if (base.mode === 'embed') {
    return {
      provider: 'official_embed',
      providerName: base.providerName,
      normalizedUrl: base.normalizedUrl || trimmed,
      isFolder: false,
      requiresServerResolution: false
    };
  }

  return {
    provider: 'external_share',
    providerName: base.providerName,
    normalizedUrl: base.normalizedUrl || trimmed,
    isFolder: false,
    requiresServerResolution: false
  };
}

/**
 * Returns true ONLY for share providers that genuinely benefit from on-demand
 * server-side stream resolution when the Watch Page loads them.
 */
export function needsUniversalServerResolution(rawUrl?: string | null): boolean {
  if (!rawUrl) return false;
  return identifyVideoProvider(rawUrl).requiresServerResolution;
}

function buildLocalCompatibilityResult(rawUrl: string): UniversalResolutionResult {
  const id = identifyVideoProvider(rawUrl);

  if (id.provider === 'terabox') {
    return {
      ok: false,
      provider: 'terabox',
      providerName: 'TeraBox',
      originalUrl: id.normalizedUrl,
      playbackMode: 'terabox_share',
      streamType: 'terabox_share',
      requiresServerResolution: false,
      requiresExternalAction: true,
      errorCode: 'TERABOX_UNSUPPORTED_DIRECT',
      message:
        'TeraBox does not offer a public direct video-streaming API for in-player playback without account authentication. Use "Open in TeraBox" below to watch safely on the original platform.'
    };
  }

  if (id.provider === 'mega') {
    return {
      ok: false,
      provider: 'mega',
      providerName: 'MEGA',
      originalUrl: id.normalizedUrl,
      playbackMode: 'external_share',
      streamType: 'external_share',
      requiresServerResolution: false,
      requiresExternalAction: true,
      errorCode: 'MEGA_ENCRYPTED_SHARE',
      message:
        'MEGA files are end-to-end encrypted and cannot be streamed directly inside this browser player without MEGA’s official client decryption. Use "Open on MEGA" below to watch on the original platform.'
    };
  }

  if (id.provider === 'dropbox' && id.isFolder) {
    return {
      ok: false,
      provider: 'dropbox',
      providerName: 'Dropbox',
      originalUrl: id.normalizedUrl,
      playbackMode: 'external_share',
      streamType: 'external_share',
      requiresServerResolution: false,
      requiresExternalAction: true,
      errorCode: 'DROPBOX_FOLDER_UNSUPPORTED',
      message:
        'Dropbox folder links cannot be streamed inside the player. Paste an individual Dropbox video file share link or open the folder on Dropbox.'
    };
  }

  if (id.provider === 'pcloud' && (!id.fileId || id.isFolder)) {
    return {
      ok: false,
      provider: 'pcloud',
      providerName: 'pCloud',
      originalUrl: id.normalizedUrl,
      playbackMode: 'external_share',
      streamType: 'external_share',
      requiresServerResolution: false,
      requiresExternalAction: true,
      errorCode: 'PCLOUD_LINK_REQUIRES_CODE',
      message: id.isFolder
        ? 'pCloud folder links cannot be streamed inside the player. Share an individual video file instead.'
        : 'This pCloud link format could not be resolved directly (use the full pCloud public link containing ?code=...). Open it on pCloud below.'
    };
  }

  const base = classifyPlaybackLink(rawUrl);
  if (id.provider === 'google_drive') {
    if (id.fileId && !id.isFolder) {
      return {
        ok: true,
        provider: 'google_drive',
        providerName: 'Google Drive',
        originalUrl: id.normalizedUrl,
        embedUrl: `https://drive.google.com/file/d/${id.fileId}/preview`,
        playbackMode: 'embed',
        streamType: 'embed',
        requiresServerResolution: false,
        requiresExternalAction: false,
        message: 'Google Drive official preview embed ready.'
      };
    }
    return {
      ok: false,
      provider: 'google_drive',
      providerName: 'Google Drive',
      originalUrl: id.normalizedUrl,
      playbackMode: 'unsupported',
      streamType: 'unsupported',
      requiresServerResolution: false,
      requiresExternalAction: false,
      errorCode: 'DRIVE_INVALID_LINK',
      message: base.error || 'Invalid Google Drive file link.'
    };
  }

  if (!base.valid || base.mode === 'unsupported') {
    return {
      ok: false,
      provider: 'unsupported',
      providerName: base.providerName,
      originalUrl: id.normalizedUrl,
      playbackMode: 'unsupported',
      streamType: 'unsupported',
      requiresServerResolution: false,
      requiresExternalAction: false,
      errorCode: 'UNSUPPORTED_URL',
      message: base.error || 'This video source format is not supported.'
    };
  }

  if (base.mode === 'direct') {
    return {
      ok: true,
      provider: id.provider,
      providerName: id.providerName,
      originalUrl: base.normalizedUrl || rawUrl,
      resolvedUrl: base.normalizedUrl || rawUrl,
      playbackMode: 'direct',
      streamType: base.type,
      requiresServerResolution: false,
      requiresExternalAction: false,
      message: base.note || 'Direct stream ready.'
    };
  }

  if (base.mode === 'embed') {
    return {
      ok: true,
      provider: 'official_embed',
      providerName: base.providerName,
      originalUrl: base.normalizedUrl || rawUrl,
      embedUrl: base.embedUrl,
      playbackMode: 'embed',
      streamType: 'embed',
      requiresServerResolution: false,
      requiresExternalAction: false,
      message: base.note || 'Official embed ready.'
    };
  }

  return {
    ok: false,
    provider: id.provider,
    providerName: id.providerName,
    originalUrl: base.normalizedUrl || rawUrl,
    playbackMode: 'external_share',
    streamType: 'external_share',
    requiresServerResolution: false,
    requiresExternalAction: true,
    errorCode: 'EXTERNAL_PROVIDER_ONLY',
    message:
      base.note ||
      `Direct in-player streaming is not supported for ${id.providerName} sharing links.`
  };
}

/**
 * Resolves a video link for in-page playback inside the existing CINEVERSE player.
 * - Direct MP4/WebM/HLS/DASH, official embeds, Google Drive, TeraBox, and MEGA resolve locally (zero extra API calls).
 * - Dropbox and pCloud public sharing links resolve on demand via `/api/video/resolve` with timeout, caching, and request deduplication.
 * - Temporary resolved URLs are NEVER persisted back to Firestore.
 */
export async function resolveVideoLinkForPlayback(
  rawUrl: string,
  options?: { forceRefresh?: boolean }
): Promise<UniversalResolutionResult> {
  const trimmed = (rawUrl || '').trim();
  if (!trimmed) {
    return buildLocalCompatibilityResult('');
  }

  const identification = identifyVideoProvider(trimmed);
  if (!identification.requiresServerResolution) {
    return buildLocalCompatibilityResult(trimmed);
  }

  if (!options?.forceRefresh) {
    const cached = clientResolutionCache.get(trimmed);
    if (cached && cached.expiresAt > Date.now()) {
      return cached.result;
    }
    const pending = inflightClientResolutions.get(trimmed);
    if (pending) {
      return pending;
    }
  }

  const requestPromise = (async (): Promise<UniversalResolutionResult> => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), RESOLVE_TIMEOUT_MS);

    try {
      const resp = await fetch('/api/video/resolve', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: trimmed }),
        signal: controller.signal
      });

      const contentType = (resp.headers.get('content-type') || '').toLowerCase();
      if (!contentType.includes('application/json')) {
        return {
          ok: false,
          provider: identification.provider,
          providerName: identification.providerName,
          originalUrl: trimmed,
          playbackMode: 'external_share',
          streamType: 'external_share',
          requiresServerResolution: true,
          requiresExternalAction: true,
          errorCode: 'RESOLVER_UNAVAILABLE',
          message: `In-player link resolution is temporarily unavailable for ${identification.providerName}. You can still open the original link below.`
        };
      }

      const data = (await resp.json()) as UniversalResolutionResult;
      if (!resp.ok && !data?.message) {
        return {
          ok: false,
          provider: identification.provider,
          providerName: identification.providerName,
          originalUrl: trimmed,
          playbackMode: 'external_share',
          streamType: 'external_share',
          requiresServerResolution: true,
          requiresExternalAction: true,
          errorCode: 'RESOLVER_HTTP_ERROR',
          message: `Could not verify this ${identification.providerName} link right now. Try retrying or open it on ${identification.providerName}.`
        };
      }

      // Guard against unsafe resolved URLs before handing to <video>
      if (data.ok && data.resolvedUrl) {
        const safeResolved = isSafeHttpUrl(data.resolvedUrl);
        if (!safeResolved) {
          return {
            ok: false,
            provider: identification.provider,
            providerName: identification.providerName,
            originalUrl: trimmed,
            playbackMode: 'external_share',
            streamType: 'external_share',
            requiresServerResolution: true,
            requiresExternalAction: true,
            errorCode: 'UNSAFE_RESOLVED_URL',
            message: `Resolved ${identification.providerName} stream URL did not pass safety checks.`
          };
        }
      }

      const finalResult: UniversalResolutionResult = {
        ...data,
        originalUrl: trimmed,
        provider: data.provider || identification.provider,
        providerName: data.providerName || identification.providerName
      };

      // Cache successful resolutions and hard compatibility failures briefly to prevent duplicate API hits
      if (finalResult.ok || finalResult.errorCode) {
        if (clientResolutionCache.size > 100) {
          const oldestKey = clientResolutionCache.keys().next().value;
          if (oldestKey) clientResolutionCache.delete(oldestKey);
        }
        clientResolutionCache.set(trimmed, {
          result: finalResult,
          expiresAt: Date.now() + RESOLVED_CACHE_TTL_MS
        });
      }

      return finalResult;
    } catch (err: any) {
      const isTimeout = err?.name === 'AbortError';
      return {
        ok: false,
        provider: identification.provider,
        providerName: identification.providerName,
        originalUrl: trimmed,
        playbackMode: 'external_share',
        streamType: 'external_share',
        requiresServerResolution: true,
        requiresExternalAction: true,
        errorCode: isTimeout ? 'RESOLVER_TIMEOUT' : 'RESOLVER_NETWORK_ERROR',
        message: isTimeout
          ? `Timed out while checking this ${identification.providerName} link. Try retrying or open it on ${identification.providerName}.`
          : `Unable to resolve this ${identification.providerName} link right now. Open it directly on ${identification.providerName} below.`
      };
    } finally {
      clearTimeout(timer);
      inflightClientResolutions.delete(trimmed);
    }
  })();

  inflightClientResolutions.set(trimmed, requestPromise);
  return requestPromise;
}

/**
 * Returns a concise, honest compatibility summary for an identified provider.
 */
export function getProviderCompatibilityNote(rawUrl: string): string {
  const result = buildLocalCompatibilityResult(rawUrl);
  if (result.ok) return result.message;
  if (needsUniversalServerResolution(rawUrl)) {
    const id = identifyVideoProvider(rawUrl);
    if (id.provider === 'dropbox') {
      return 'Dropbox sharing link detected — verified for direct in-player streaming at playback time.';
    }
    if (id.provider === 'pcloud') {
      return 'pCloud public sharing link detected — resolved via pCloud’s official public API at playback time.';
    }
  }
  return result.message;
}
