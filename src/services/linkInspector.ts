import dns from 'dns/promises';
import net from 'net';
import {
  classifyPlaybackLink,
  extractFileHostInfo,
  extractGoogleDriveInfo,
  isDisallowedHost,
  PlaybackLinkClassification,
  refineClassificationWithHeaders
} from '../utils/videoLinkClassifier';

export type DriveInspectionStatus =
  | 'accessible'
  | 'restricted'
  | 'not_found'
  | 'processing'
  | 'quota_exceeded'
  | 'non_video'
  | 'unverified';

export type FileHostInspectionStatus =
  | 'accessible'
  | 'not_found'
  | 'restricted'
  | 'signed_link_error'
  | 'processing'
  | 'embed_blocked'
  | 'non_video'
  | 'unverified';

export interface LinkInspectionReport {
  checkedOnServer: boolean;
  reachable: boolean;
  playable: boolean;
  status: number | null;
  expiredOrNotFound: boolean;
  accessRestricted: boolean;
  quotaExceeded?: boolean;
  stillProcessing?: boolean;
  driveStatus?: DriveInspectionStatus;
  fileHostStatus?: FileHostInspectionStatus;
  embedAllowed?: boolean | null;
  externalFileId?: string;
  contentType: string;
  corsAllowed: boolean | null;
  acceptRanges: boolean;
  finalUrl: string;
  classification: PlaybackLinkClassification;
  message: string;
}

const MAX_REDIRECTS = 5;
const PROBE_TIMEOUT_MS = 7000;

function isPrivateOrReservedIp(ip: string): boolean {
  const normalized = ip.trim().toLowerCase();
  if (!normalized) return true;

  // Strip IPv4-mapped IPv6 prefix ::ffff:
  const ipv4Candidate = normalized.startsWith('::ffff:') ? normalized.slice(7) : normalized;

  if (net.isIPv4(ipv4Candidate)) {
    const parts = ipv4Candidate.split('.').map(Number);
    if (parts.length !== 4 || parts.some(Number.isNaN)) return true;
    const [a, b, c] = parts;
    if (
      a === 0 ||
      a === 10 ||
      a === 127 ||
      (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168) ||
      (a === 100 && b >= 64 && b <= 127) ||
      (a === 192 && b === 0 && c === 0) ||
      (a === 192 && b === 0 && c === 2) ||
      (a === 198 && (b === 18 || b === 19)) ||
      a >= 224
    ) {
      return true;
    }
    return false;
  }

  if (net.isIPv6(normalized)) {
    if (
      normalized === '::' ||
      normalized === '::1' ||
      normalized.startsWith('fe80:') ||
      normalized.startsWith('fc') ||
      normalized.startsWith('fd') ||
      normalized.startsWith('ff')
    ) {
      return true;
    }
    return false;
  }

  return true;
}

export async function assertSafeOutboundUrl(rawUrl: string): Promise<URL> {
  const parsed = new URL(rawUrl);
  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    throw new Error('Only HTTP and HTTPS protocols are allowed.');
  }

  const hostname = parsed.hostname.replace(/^\[|\]$/g, '');
  if (isDisallowedHost(hostname)) {
    throw new Error('Private or loopback hostnames are blocked.');
  }

  if (net.isIP(hostname)) {
    if (isPrivateOrReservedIp(hostname)) {
      throw new Error('Private or reserved IP addresses are blocked.');
    }
    return parsed;
  }

  const records = await dns.lookup(hostname, { all: true });
  if (!records || records.length === 0) {
    throw new Error(`DNS lookup failed for ${hostname}.`);
  }
  for (const record of records) {
    if (isPrivateOrReservedIp(record.address)) {
      throw new Error(`Resolved address for ${hostname} is private or restricted.`);
    }
  }

  return parsed;
}

function isGoogleLoginUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    const host = parsed.hostname.toLowerCase();
    return (
      host === 'accounts.google.com' ||
      host.endsWith('.accounts.google.com') ||
      parsed.pathname.toLowerCase().includes('servicelogin')
    );
  } catch {
    return false;
  }
}

function isAllowedGoogleDriveHost(rawUrl: string): boolean {
  try {
    const host = new URL(rawUrl).hostname.toLowerCase();
    return (
      host === 'drive.google.com' ||
      host === 'drive.usercontent.google.com' ||
      host.endsWith('.googleusercontent.com')
    );
  } catch {
    return false;
  }
}

async function readBoundedTextSnippet(resp: Response, maxBytes = 48 * 1024): Promise<string> {
  if (!resp.body) {
    const text = await resp.text().catch(() => '');
    return text.slice(0, maxBytes);
  }

  const reader = resp.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;

  try {
    while (total < maxBytes) {
      const { done, value } = await reader.read();
      if (done || !value) break;
      chunks.push(value);
      total += value.byteLength;
    }
  } finally {
    await reader.cancel().catch(() => {});
  }

  return Buffer.concat(chunks).toString('utf-8').slice(0, maxBytes);
}

function decodeHtmlEntitiesSimple(value: string): string {
  return value
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>');
}

function extractDriveVirusScanConfirmUrl(html: string, fallbackFileId: string): string | null {
  const lower = html.toLowerCase();
  const looksLikeVirusScanPage =
    lower.includes("can't scan this file for viruses") ||
    lower.includes('too large for google to scan') ||
    lower.includes('virus scan warning') ||
    lower.includes('id="download-form"');

  if (!looksLikeVirusScanPage) {
    return null;
  }

  const formMatch = html.match(/<form[^>]*id=["']download-form["'][^>]*action=["']([^"']+)["'][^>]*>([\s\S]*?)<\/form>/i)
    || html.match(/<form[^>]*action=["']([^"']*drive\.usercontent\.google\.com\/download[^"']*)["'][^>]*>([\s\S]*?)<\/form>/i);

  if (formMatch?.[1]) {
    const actionRaw = decodeHtmlEntitiesSimple(formMatch[1]);
    try {
      const target = new URL(actionRaw);
      if (!isAllowedGoogleDriveHost(target.toString())) return null;
      const bodyHtml = formMatch[2] || '';
      const inputRegex = /<input[^>]*type=["']hidden["'][^>]*>/gi;
      let m: RegExpExecArray | null;
      while ((m = inputRegex.exec(bodyHtml)) !== null) {
        const tag = m[0];
        const nameMatch = tag.match(/name=["']([^"']+)["']/i);
        const valMatch = tag.match(/value=["']([^"']*)["']/i);
        if (nameMatch?.[1] && valMatch?.[1] !== undefined) {
          target.searchParams.set(nameMatch[1], decodeHtmlEntitiesSimple(valMatch[1]));
        }
      }
      if (!target.searchParams.get('id')) {
        target.searchParams.set('id', fallbackFileId);
      }
      if (!target.searchParams.get('export')) {
        target.searchParams.set('export', 'download');
      }
      if (!target.searchParams.get('confirm')) {
        target.searchParams.set('confirm', 't');
      }
      return target.toString();
    } catch {
      return null;
    }
  }

  return `https://drive.usercontent.google.com/download?id=${encodeURIComponent(fallbackFileId)}&export=download&confirm=t`;
}

function classifyDriveHtmlError(html: string): {
  driveStatus: Exclude<DriveInspectionStatus, 'accessible' | 'non_video' | 'unverified'>;
  httpStatus: number;
  code: string;
  message: string;
} {
  const lower = html.toLowerCase();

  if (
    lower.includes('too many users have viewed or downloaded') ||
    lower.includes('download quota exceeded') ||
    lower.includes('quota exceeded for this file') ||
    lower.includes('you cannot view or download this file at this time')
  ) {
    return {
      driveStatus: 'quota_exceeded',
      httpStatus: 429,
      code: 'DRIVE_QUOTA_EXCEEDED',
      message:
        'Google Drive playback/download quota has been exceeded for this file. Wait until Google resets the quota or configure a backup link.'
    };
  }

  if (
    lower.includes('still processing') ||
    lower.includes("we're processing this video") ||
    lower.includes('video is currently processing')
  ) {
    return {
      driveStatus: 'processing',
      httpStatus: 409,
      code: 'DRIVE_PROCESSING',
      message:
        'Google Drive is still processing this video. Playback will be available once processing finishes.'
    };
  }

  if (
    lower.includes('you need access') ||
    lower.includes('request access') ||
    lower.includes('sign in to continue') ||
    lower.includes('accounts.google.com')
  ) {
    return {
      driveStatus: 'restricted',
      httpStatus: 403,
      code: 'DRIVE_ACCESS_RESTRICTED',
      message:
        'Google Drive file is private or restricted. In Google Drive Share settings, set General Access to "Anyone with the link" (Viewer).'
    };
  }

  if (
    lower.includes('file you have requested does not exist') ||
    lower.includes('requested url was not found') ||
    lower.includes("file doesn't exist") ||
    lower.includes('moved to trash')
  ) {
    return {
      driveStatus: 'not_found',
      httpStatus: 404,
      code: 'DRIVE_NOT_FOUND',
      message:
        'Google Drive file is unavailable or does not exist (404). Verify the file ID and make sure it has not been deleted.'
    };
  }

  return {
    driveStatus: 'restricted',
    httpStatus: 403,
    code: 'DRIVE_UNPLAYABLE',
    message:
      'Google Drive did not return a streamable video file. Confirm the file is a supported video and shared as "Anyone with the link can view".'
  };
}

function inferVideoContentType(rawContentType: string, contentDisposition: string): string {
  const ct = (rawContentType || '').toLowerCase().split(';')[0].trim();
  if (ct.startsWith('video/')) return ct;

  if (ct === 'application/octet-stream' || ct === 'binary/octet-stream' || !ct) {
    const cdLower = (contentDisposition || '').toLowerCase();
    if (cdLower.includes('.webm')) return 'video/webm';
    if (cdLower.includes('.mov')) return 'video/quicktime';
    if (cdLower.includes('.m4v') || cdLower.includes('.mp4')) return 'video/mp4';
    if (cdLower.includes('.mkv')) return 'video/x-matroska';
    if (cdLower.includes('attachment')) return 'video/mp4';
  }

  return ct;
}

export interface GoogleDriveResolvedStream {
  ok: boolean;
  httpStatus: number;
  errorCode?: string;
  driveStatus: DriveInspectionStatus;
  message: string;
  finalUrl: string;
  contentType: string;
  acceptRanges: boolean;
  response?: Response;
}

/**
 * Resolves a public Google Drive file ID honestly without bypassing auth, permissions, or quotas.
 * When `streamMode` is true, returns the open upstream Response (with Range support) if streamable.
 */
export async function resolveGoogleDriveStream(
  fileId: string,
  options?: { rangeHeader?: string; streamMode?: boolean }
): Promise<GoogleDriveResolvedStream> {
  if (!/^[a-zA-Z0-9_-]{10,128}$/.test(fileId)) {
    return {
      ok: false,
      httpStatus: 400,
      errorCode: 'INVALID_FILE_ID',
      driveStatus: 'not_found',
      message: 'Invalid Google Drive File ID format.',
      finalUrl: '',
      contentType: '',
      acceptRanges: false
    };
  }

  const startUrl = `https://drive.google.com/uc?export=download&confirm=t&id=${encodeURIComponent(fileId)}`;

  const fetchWithSafeRedirects = async (initialUrl: string, allowVirusConfirmFollow: boolean): Promise<GoogleDriveResolvedStream> => {
    let currentUrl = initialUrl;

    for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
      await assertSafeOutboundUrl(currentUrl);

      const controller = new AbortController();
      const timer = options?.streamMode
        ? setTimeout(() => controller.abort(), 15000)
        : setTimeout(() => controller.abort(), PROBE_TIMEOUT_MS);

      const headers: Record<string, string> = {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) CINEVERSE-MediaClient/1.0'
      };
      if (options?.rangeHeader) {
        headers['Range'] = options.rangeHeader;
      } else if (!options?.streamMode) {
        headers['Range'] = 'bytes=0-1023';
      }

      let resp: Response;
      try {
        resp = await fetch(currentUrl, {
          method: 'GET',
          redirect: 'manual',
          signal: controller.signal,
          headers
        });
      } finally {
        clearTimeout(timer);
      }

      if (resp.status >= 300 && resp.status < 400) {
        const location = resp.headers.get('location');
        await resp.body?.cancel().catch(() => {});
        if (!location) {
          return {
            ok: false,
            httpStatus: 502,
            errorCode: 'DRIVE_REDIRECT_INVALID',
            driveStatus: 'restricted',
            message: 'Google Drive returned an incomplete redirect.',
            finalUrl: currentUrl,
            contentType: '',
            acceptRanges: false
          };
        }

        const nextUrl = new URL(location, currentUrl).toString();
        if (isGoogleLoginUrl(nextUrl)) {
          return {
            ok: false,
            httpStatus: 403,
            errorCode: 'DRIVE_ACCESS_RESTRICTED',
            driveStatus: 'restricted',
            message:
              'This Google Drive file is private or requires Google sign-in. Set sharing to "Anyone with the link" (Viewer).',
            finalUrl: currentUrl,
            contentType: 'text/html',
            acceptRanges: false
          };
        }

        if (!isAllowedGoogleDriveHost(nextUrl)) {
          await assertSafeOutboundUrl(nextUrl);
        }
        currentUrl = nextUrl;
        continue;
      }

      const rawCt = resp.headers.get('content-type') || '';
      const contentDisposition = resp.headers.get('content-disposition') || '';
      const acceptRanges = (resp.headers.get('accept-ranges') || '').toLowerCase() === 'bytes';

      if (resp.status === 404 || resp.status === 410) {
        await resp.body?.cancel().catch(() => {});
        return {
          ok: false,
          httpStatus: 404,
          errorCode: 'DRIVE_NOT_FOUND',
          driveStatus: 'not_found',
          message: 'Google Drive file was not found or has been deleted (HTTP 404).',
          finalUrl: currentUrl,
          contentType: rawCt,
          acceptRanges: false
        };
      }

      if (resp.status === 429) {
        await resp.body?.cancel().catch(() => {});
        return {
          ok: false,
          httpStatus: 429,
          errorCode: 'DRIVE_QUOTA_EXCEEDED',
          driveStatus: 'quota_exceeded',
          message: 'Google Drive playback/download quota exceeded right now. Try again later.',
          finalUrl: currentUrl,
          contentType: rawCt,
          acceptRanges: false
        };
      }

      const isHtml = rawCt.toLowerCase().includes('text/html') || rawCt.toLowerCase().includes('application/xhtml+xml');
      if (isHtml) {
        const snippet = await readBoundedTextSnippet(resp);
        if (allowVirusConfirmFollow && resp.status < 400) {
          const confirmUrl = extractDriveVirusScanConfirmUrl(snippet, fileId);
          if (confirmUrl) {
            return await fetchWithSafeRedirects(confirmUrl, false);
          }
        }
        const diagnosed = classifyDriveHtmlError(snippet);
        return {
          ok: false,
          httpStatus: resp.status === 401 || resp.status === 403 ? resp.status : diagnosed.httpStatus,
          errorCode: diagnosed.code,
          driveStatus: diagnosed.driveStatus,
          message: diagnosed.message,
          finalUrl: currentUrl,
          contentType: rawCt,
          acceptRanges: false
        };
      }

      if (resp.status === 401 || resp.status === 403) {
        await resp.body?.cancel().catch(() => {});
        return {
          ok: false,
          httpStatus: resp.status,
          errorCode: 'DRIVE_ACCESS_RESTRICTED',
          driveStatus: 'restricted',
          message:
            'Google Drive denied access (HTTP ' +
            resp.status +
            '). Ensure sharing is set to "Anyone with the link" (Viewer).',
          finalUrl: currentUrl,
          contentType: rawCt,
          acceptRanges: false
        };
      }

      if (!resp.ok && resp.status !== 206) {
        await resp.body?.cancel().catch(() => {});
        return {
          ok: false,
          httpStatus: resp.status,
          errorCode: 'DRIVE_FETCH_FAILED',
          driveStatus: 'restricted',
          message: `Google Drive returned HTTP ${resp.status}.`,
          finalUrl: currentUrl,
          contentType: rawCt,
          acceptRanges: false
        };
      }

      const inferredCt = inferVideoContentType(rawCt, contentDisposition);
      const isNonVideoFile =
        inferredCt.startsWith('image/') ||
        inferredCt.startsWith('text/') ||
        inferredCt === 'application/pdf' ||
        inferredCt === 'application/zip' ||
        inferredCt === 'application/json';

      if (isNonVideoFile) {
        await resp.body?.cancel().catch(() => {});
        return {
          ok: false,
          httpStatus: 415,
          errorCode: 'DRIVE_NON_VIDEO',
          driveStatus: 'non_video',
          message: `This Google Drive file is not a video (${inferredCt || rawCt}).`,
          finalUrl: currentUrl,
          contentType: inferredCt || rawCt,
          acceptRanges: false
        };
      }

      if (!options?.streamMode) {
        await resp.body?.cancel().catch(() => {});
      }

      return {
        ok: true,
        httpStatus: resp.status,
        driveStatus: 'accessible',
        message: 'Google Drive video verified accessible and streamable in Cinverse Media Player.',
        finalUrl: currentUrl,
        contentType: inferredCt || 'video/mp4',
        acceptRanges: acceptRanges || resp.status === 206,
        response: options?.streamMode ? resp : undefined
      };
    }

    return {
      ok: false,
      httpStatus: 502,
      errorCode: 'DRIVE_TOO_MANY_REDIRECTS',
      driveStatus: 'restricted',
      message: 'Google Drive exceeded maximum redirect hops.',
      finalUrl: currentUrl,
      contentType: '',
      acceptRanges: false
    };
  };

  return fetchWithSafeRedirects(startUrl, true);
}

async function safeHeadOrProbe(targetUrl: string): Promise<{
  finalUrl: string;
  status: number;
  contentType: string;
  corsHeader: string | null;
  acceptRanges: boolean;
}> {
  let currentUrl = targetUrl;

  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    await assertSafeOutboundUrl(currentUrl);

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), PROBE_TIMEOUT_MS);

    try {
      let resp = await fetch(currentUrl, {
        method: 'HEAD',
        redirect: 'manual',
        signal: controller.signal,
        headers: {
          'User-Agent': 'CINEVERSE-LinkValidator/1.0'
        }
      });

      if (resp.status === 405 || resp.status === 501) {
        await resp.body?.cancel().catch(() => {});
        resp = await fetch(currentUrl, {
          method: 'GET',
          redirect: 'manual',
          signal: controller.signal,
          headers: {
            Range: 'bytes=0-0',
            'User-Agent': 'CINEVERSE-LinkValidator/1.0'
          }
        });
      }

      if (resp.status >= 300 && resp.status < 400) {
        const location = resp.headers.get('location');
        await resp.body?.cancel().catch(() => {});
        if (!location || hop === MAX_REDIRECTS) {
          return {
            finalUrl: currentUrl,
            status: resp.status,
            contentType: resp.headers.get('content-type') || '',
            corsHeader: resp.headers.get('access-control-allow-origin'),
            acceptRanges: (resp.headers.get('accept-ranges') || '').toLowerCase() === 'bytes'
          };
        }
        currentUrl = new URL(location, currentUrl).toString();
        continue;
      }

      const result = {
        finalUrl: currentUrl,
        status: resp.status,
        contentType: resp.headers.get('content-type') || '',
        corsHeader: resp.headers.get('access-control-allow-origin'),
        acceptRanges: (resp.headers.get('accept-ranges') || '').toLowerCase() === 'bytes'
      };
      await resp.body?.cancel().catch(() => {});
      return result;
    } finally {
      clearTimeout(timer);
    }
  }

  throw new Error('Exceeded maximum redirect hops.');
}

/**
 * Checks whether an official Google Drive /preview embed URL is publicly accessible
 * ("Anyone with the link") vs restricted/private, unavailable (404), or quota-limited.
 */
export async function inspectGoogleDrivePreview(fileId: string): Promise<{
  accessible: boolean;
  httpStatus: number | null;
  driveStatus: DriveInspectionStatus;
  message: string;
  previewUrl: string;
}> {
  const trimmedId = (fileId || '').trim();
  const previewUrl = `https://drive.google.com/file/d/${encodeURIComponent(trimmedId)}/preview`;

  if (!/^[a-zA-Z0-9_-]{10,128}$/.test(trimmedId)) {
    return {
      accessible: false,
      httpStatus: 400,
      driveStatus: 'not_found',
      message: 'Invalid Google Drive File ID format.',
      previewUrl
    };
  }

  let currentUrl = previewUrl;
  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    await assertSafeOutboundUrl(currentUrl);
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), PROBE_TIMEOUT_MS);

    let resp: Response;
    try {
      resp = await fetch(currentUrl, {
        method: 'GET',
        redirect: 'manual',
        signal: controller.signal,
        headers: {
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) CINEVERSE-MediaClient/1.0'
        }
      });
    } finally {
      clearTimeout(timer);
    }

    if (resp.status >= 300 && resp.status < 400) {
      const location = resp.headers.get('location');
      await resp.body?.cancel().catch(() => {});
      if (!location) {
        return {
          accessible: false,
          httpStatus: 502,
          driveStatus: 'restricted',
          message: 'Google Drive returned an incomplete redirect.',
          previewUrl
        };
      }
      const nextUrl = new URL(location, currentUrl).toString();
      if (isGoogleLoginUrl(nextUrl)) {
        return {
          accessible: false,
          httpStatus: 403,
          driveStatus: 'restricted',
          message:
            'This Google Drive file is private or restricted. In Google Drive Share settings, set General Access to "Anyone with the link" (Viewer).',
          previewUrl
        };
      }
      if (!isAllowedGoogleDriveHost(nextUrl)) {
        await assertSafeOutboundUrl(nextUrl);
      }
      currentUrl = nextUrl;
      continue;
    }

    const snippet = await readBoundedTextSnippet(resp, 32768);
    if (resp.status === 404 || resp.status === 410) {
      return {
        accessible: false,
        httpStatus: resp.status,
        driveStatus: 'not_found',
        message: 'Google Drive file was not found or has been deleted (HTTP 404).',
        previewUrl
      };
    }

    if (resp.status === 401 || resp.status === 403) {
      const diagnosed = classifyDriveHtmlError(snippet);
      return {
        accessible: false,
        httpStatus: resp.status,
        driveStatus: diagnosed.driveStatus,
        message: diagnosed.message,
        previewUrl
      };
    }

    const lower = snippet.toLowerCase();
    if (
      lower.includes('you need access') ||
      lower.includes('request access') ||
      lower.includes('sign in to continue') ||
      lower.includes('accounts.google.com/servicelogin')
    ) {
      return {
        accessible: false,
        httpStatus: 403,
        driveStatus: 'restricted',
        message:
          'Google Drive file is private or restricted. In Google Drive Share settings, set General Access to "Anyone with the link" (Viewer).',
        previewUrl
      };
    }

    if (
      lower.includes('file you have requested does not exist') ||
      lower.includes("file doesn't exist") ||
      lower.includes('moved to trash')
    ) {
      return {
        accessible: false,
        httpStatus: 404,
        driveStatus: 'not_found',
        message: 'Google Drive file is unavailable or does not exist (404).',
        previewUrl
      };
    }

    if (
      lower.includes('still processing') ||
      lower.includes("we're processing this video") ||
      lower.includes('video is currently processing')
    ) {
      return {
        accessible: false,
        httpStatus: 409,
        driveStatus: 'processing',
        message:
          'Google Drive is still processing this video. Playback will be ready once Google finishes processing.',
        previewUrl
      };
    }

    if (resp.ok) {
      return {
        accessible: true,
        httpStatus: resp.status,
        driveStatus: 'accessible',
        message: 'Google Drive preview verified accessible — plays in CINEVERSE embedded player.',
        previewUrl
      };
    }

    return {
      accessible: false,
      httpStatus: resp.status,
      driveStatus: 'unverified',
      message: `Google Drive preview returned HTTP ${resp.status}.`,
      previewUrl
    };
  }

  return {
    accessible: false,
    httpStatus: 502,
    driveStatus: 'restricted',
    message: 'Google Drive exceeded maximum redirect hops.',
    previewUrl
  };
}

function isAllowedFileHostHost(rawUrl: string): boolean {
  try {
    const host = new URL(rawUrl).hostname.toLowerCase();
    return (
      host === 'filehost.net' ||
      host === 'www.filehost.net' ||
      host === 'api.filehost.net'
    );
  } catch {
    return false;
  }
}

/**
 * Checks X-Frame-Options and CSP frame-ancestors headers to honestly report
 * whether a remote page allows cross-origin iframe embedding.
 */
function checkFramingBlockedByHeaders(
  xFrameOptions: string | null,
  csp: string | null
): string | null {
  if (xFrameOptions) {
    const xfo = xFrameOptions.trim().toLowerCase();
    if (xfo.includes('deny')) {
      return 'FileHost returned X-Frame-Options: DENY, which blocks embedded playback.';
    }
    if (xfo.includes('sameorigin')) {
      return 'FileHost returned X-Frame-Options: SAMEORIGIN, which blocks cross-origin embedding.';
    }
  }

  if (csp) {
    const match = csp.match(/(?:^|;)\s*frame-ancestors\s+([^;]+)/i);
    if (match?.[1]) {
      const tokens = match[1].trim().toLowerCase().split(/\s+/).filter(Boolean);
      const allowsCrossOrigin = tokens.some(
        (t) => t === '*' || t === 'https:' || t === 'http:'
      );
      if (!allowsCrossOrigin) {
        if (tokens.includes("'none'")) {
          return "FileHost returned Content-Security-Policy frame-ancestors 'none', which blocks embedded playback.";
        }
        if (tokens.length === 1 && tokens[0] === "'self'") {
          return "FileHost returned Content-Security-Policy frame-ancestors 'self', which blocks cross-origin embedding.";
        }
        if (tokens.every((t) => t === "'self'" || t.includes('filehost.net'))) {
          return `FileHost restricts framing via CSP frame-ancestors (${match[1].trim()}).`;
        }
      }
    }
  }

  return null;
}

/**
 * Validates a FileHost.net video link using:
 * 1. Official keyless oEmbed 1.0 API (https://api.filehost.net/oembed)
 * 2. Official /e/{code} embed endpoint status, X-FileHost-Link-Error, and framing headers
 * Never bypasses signed links, access controls, or framing restrictions.
 */
export async function inspectFileHostVideo(rawUrl: string): Promise<{
  accessible: boolean;
  httpStatus: number | null;
  fileHostStatus: FileHostInspectionStatus;
  embedAllowed: boolean | null;
  contentType: string;
  embedUrl: string;
  message: string;
  code: string | null;
}> {
  const info = extractFileHostInfo(rawUrl);
  if (!info.isFileHost || info.isNonVideoPath || !info.code || !info.embedUrl) {
    return {
      accessible: false,
      httpStatus: 400,
      fileHostStatus: info.isNonVideoPath ? 'non_video' : 'not_found',
      embedAllowed: false,
      contentType: '',
      embedUrl: '',
      message: info.isNonVideoPath
        ? 'FileHost download/folder links (/d/, /f/, /fd/) are not embeddable videos.'
        : 'Invalid FileHost video URL. Expected https://filehost.net/v/VIDEO_CODE or https://filehost.net/e/VIDEO_CODE.',
      code: null
    };
  }

  const embedUrl = info.embedUrl;
  const parsedEmbed = new URL(embedUrl);
  const hasSignedLinkParams =
    parsedEmbed.searchParams.has('sig') || parsedEmbed.searchParams.has('exp');

  // Step 1: Check official keyless FileHost oEmbed 1.0 endpoint
  let oembedTitle = '';
  if (!hasSignedLinkParams) {
    const oembedUrl = `https://api.filehost.net/oembed?url=${encodeURIComponent(
      `https://filehost.net/v/${info.code}`
    )}&format=json`;
    try {
      await assertSafeOutboundUrl(oembedUrl);
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), PROBE_TIMEOUT_MS);
      let resp: Response;
      try {
        resp = await fetch(oembedUrl, {
          method: 'GET',
          redirect: 'manual',
          signal: controller.signal,
          headers: {
            Accept: 'application/json',
            'User-Agent': 'Mozilla/5.0 CINEVERSE-LinkValidator/1.0'
          }
        });
      } finally {
        clearTimeout(timer);
      }

      if (resp.status === 404 || resp.status === 410) {
        await resp.body?.cancel().catch(() => {});
        return {
          accessible: false,
          httpStatus: resp.status,
          fileHostStatus: 'not_found',
          embedAllowed: false,
          contentType: resp.headers.get('content-type') || '',
          embedUrl,
          message: `FileHost video "${info.code}" was not found or has been deleted (HTTP ${resp.status}).`,
          code: info.code
        };
      }

      if (resp.ok) {
        const ct = (resp.headers.get('content-type') || '').toLowerCase();
        if (ct.includes('json')) {
          const data = (await resp.json().catch(() => null)) as {
            type?: string;
            title?: string;
            html?: string;
          } | null;
          if (data?.type && data.type !== 'video') {
            return {
              accessible: false,
              httpStatus: resp.status,
              fileHostStatus: 'non_video',
              embedAllowed: false,
              contentType: ct,
              embedUrl,
              message: `FileHost reports this link is "${data.type}", not a playable video.`,
              code: info.code
            };
          }
          if (typeof data?.title === 'string' && data.title.trim()) {
            oembedTitle = data.title.trim();
          }
        } else {
          await resp.body?.cancel().catch(() => {});
        }
      } else {
        await resp.body?.cancel().catch(() => {});
      }
    } catch {
      // Fall through to direct embed endpoint check
    }
  }

  // Step 2: Inspect the official /e/{code} embed endpoint status & framing headers
  let currentUrl = embedUrl;
  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    await assertSafeOutboundUrl(currentUrl);
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), PROBE_TIMEOUT_MS);

    let resp: Response;
    try {
      resp = await fetch(currentUrl, {
        method: 'GET',
        redirect: 'manual',
        signal: controller.signal,
        headers: {
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) CINEVERSE-MediaClient/1.0'
        }
      });
    } finally {
      clearTimeout(timer);
    }

    if (resp.status >= 300 && resp.status < 400) {
      const location = resp.headers.get('location');
      await resp.body?.cancel().catch(() => {});
      if (!location) {
        return {
          accessible: false,
          httpStatus: 502,
          fileHostStatus: 'unverified',
          embedAllowed: null,
          contentType: '',
          embedUrl,
          message: 'FileHost embed URL returned an incomplete redirect.',
          code: info.code
        };
      }
      const nextUrl = new URL(location, currentUrl).toString();
      if (!isAllowedFileHostHost(nextUrl)) {
        await assertSafeOutboundUrl(nextUrl);
      }
      currentUrl = nextUrl;
      continue;
    }

    const rawCt = resp.headers.get('content-type') || '';
    const linkError = (resp.headers.get('x-filehost-link-error') || '').trim().toLowerCase();
    const xFrameOptions = resp.headers.get('x-frame-options');
    const csp = resp.headers.get('content-security-policy');
    const snippet = await readBoundedTextSnippet(resp, 32768);
    const lower = snippet.toLowerCase();

    if (resp.status === 404 || resp.status === 410) {
      return {
        accessible: false,
        httpStatus: resp.status,
        fileHostStatus: 'not_found',
        embedAllowed: false,
        contentType: rawCt,
        embedUrl,
        message: `FileHost embed page was not found or the video was deleted (HTTP ${resp.status}).`,
        code: info.code
      };
    }

    if (linkError) {
      const errorReasons: Record<string, string> = {
        missing: 'This FileHost video requires a signed player link (missing signature).',
        invalid: 'The signed FileHost player link is invalid.',
        signature: 'The signed FileHost player link signature failed verification.',
        expired: 'This signed FileHost player link has expired.',
        too_long: 'The signed FileHost player link expiration window exceeds FileHost limits.',
        window: 'The viewing window for this signed FileHost player link has ended.',
        blocked: 'This viewer is blocked from playing this FileHost video.'
      };
      return {
        accessible: false,
        httpStatus: resp.status,
        fileHostStatus: 'signed_link_error',
        embedAllowed: false,
        contentType: rawCt,
        embedUrl,
        message:
          errorReasons[linkError] ||
          `FileHost rejected the signed player link (${linkError}).`,
        code: info.code
      };
    }

    if (resp.status === 401 || resp.status === 403) {
      return {
        accessible: false,
        httpStatus: resp.status,
        fileHostStatus: 'restricted',
        embedAllowed: false,
        contentType: rawCt,
        embedUrl,
        message: `FileHost denied access to this embedded video (HTTP ${resp.status}). Check video visibility or signed-link settings in FileHost.`,
        code: info.code
      };
    }

    const framingBlockReason = checkFramingBlockedByHeaders(xFrameOptions, csp);
    if (framingBlockReason) {
      return {
        accessible: false,
        httpStatus: resp.status,
        fileHostStatus: 'embed_blocked',
        embedAllowed: false,
        contentType: rawCt,
        embedUrl,
        message: framingBlockReason,
        code: info.code
      };
    }

    if (
      lower.includes('<title>page not found') ||
      lower.includes('video not found') ||
      lower.includes('file has been deleted') ||
      lower.includes('this file was deleted')
    ) {
      return {
        accessible: false,
        httpStatus: resp.status,
        fileHostStatus: 'not_found',
        embedAllowed: false,
        contentType: rawCt,
        embedUrl,
        message: 'FileHost reports this video is unavailable or has been deleted.',
        code: info.code
      };
    }

    if (
      lower.includes('still processing') ||
      lower.includes('encoding in progress') ||
      lower.includes('video is being processed')
    ) {
      return {
        accessible: false,
        httpStatus: 409,
        fileHostStatus: 'processing',
        embedAllowed: true,
        contentType: rawCt,
        embedUrl,
        message: 'FileHost is still encoding this video. Playback will start once processing finishes.',
        code: info.code
      };
    }

    if (resp.ok) {
      const titleSuffix = oembedTitle ? ` ("${oembedTitle}")` : '';
      return {
        accessible: true,
        httpStatus: resp.status,
        fileHostStatus: 'accessible',
        embedAllowed: true,
        contentType: rawCt,
        embedUrl,
        message: `FileHost official /e/ embed${titleSuffix} verified accessible with framing allowed — plays inside CINEVERSE player. (Note: free-tier FileHost embeds may display FileHost ads.)`,
        code: info.code
      };
    }

    return {
      accessible: false,
      httpStatus: resp.status,
      fileHostStatus: 'unverified',
      embedAllowed: null,
      contentType: rawCt,
      embedUrl,
      message: `FileHost embed returned HTTP ${resp.status}.`,
      code: info.code
    };
  }

  return {
    accessible: false,
    httpStatus: 502,
    fileHostStatus: 'unverified',
    embedAllowed: null,
    contentType: '',
    embedUrl,
    message: 'FileHost exceeded maximum redirect hops.',
    code: info.code
  };
}

/**
 * Validates and safely inspects HTTP headers of a public video/streaming URL.
 * Never scrapes private pages, bypasses logins, or attempts to bypass Drive limits/quotas.
 */
export async function inspectVideoLinkSafely(rawUrl: string): Promise<LinkInspectionReport> {
  const baseClassification = classifyPlaybackLink(rawUrl);

  if (!baseClassification.valid || !baseClassification.normalizedUrl) {
    return {
      checkedOnServer: true,
      reachable: false,
      playable: false,
      status: null,
      expiredOrNotFound: false,
      accessRestricted: false,
      externalFileId: baseClassification.externalFileId,
      contentType: '',
      corsAllowed: null,
      acceptRanges: false,
      finalUrl: (rawUrl || '').trim(),
      classification: baseClassification,
      message: baseClassification.error || 'Invalid or unsupported URL.'
    };
  }

  const driveInfo = extractGoogleDriveInfo(baseClassification.normalizedUrl);
  if (driveInfo.isGoogleDrive && driveInfo.fileId) {
    try {
      const previewStatus = await inspectGoogleDrivePreview(driveInfo.fileId);
      return {
        checkedOnServer: true,
        reachable: previewStatus.accessible || previewStatus.driveStatus === 'processing',
        playable: previewStatus.accessible,
        status: previewStatus.httpStatus,
        expiredOrNotFound: previewStatus.driveStatus === 'not_found',
        accessRestricted: previewStatus.driveStatus === 'restricted',
        stillProcessing: previewStatus.driveStatus === 'processing',
        driveStatus: previewStatus.driveStatus,
        externalFileId: driveInfo.fileId,
        contentType: 'text/html',
        corsAllowed: null,
        acceptRanges: false,
        finalUrl: previewStatus.previewUrl,
        classification: {
          ...baseClassification,
          playableInApp: previewStatus.accessible,
          note: previewStatus.accessible ? previewStatus.message : baseClassification.note,
          error: previewStatus.accessible ? undefined : previewStatus.message
        },
        message: previewStatus.message
      };
    } catch (err: any) {
      const errMsg = `Could not verify Google Drive file (${err?.message || 'network timeout'}).`;
      return {
        checkedOnServer: true,
        reachable: false,
        playable: false,
        status: null,
        expiredOrNotFound: false,
        accessRestricted: false,
        driveStatus: 'unverified',
        externalFileId: driveInfo.fileId,
        contentType: '',
        corsAllowed: null,
        acceptRanges: false,
        finalUrl: baseClassification.normalizedUrl,
        classification: baseClassification,
        message: errMsg
      };
    }
  }

  const fileHostInfo = extractFileHostInfo(baseClassification.normalizedUrl);
  if (fileHostInfo.isFileHost && fileHostInfo.code) {
    try {
      const fhResult = await inspectFileHostVideo(baseClassification.normalizedUrl);
      return {
        checkedOnServer: true,
        reachable: fhResult.accessible || fhResult.fileHostStatus === 'processing',
        playable: fhResult.accessible,
        status: fhResult.httpStatus,
        expiredOrNotFound: fhResult.fileHostStatus === 'not_found',
        accessRestricted:
          fhResult.fileHostStatus === 'restricted' ||
          fhResult.fileHostStatus === 'signed_link_error' ||
          fhResult.fileHostStatus === 'embed_blocked',
        stillProcessing: fhResult.fileHostStatus === 'processing',
        fileHostStatus: fhResult.fileHostStatus,
        embedAllowed: fhResult.embedAllowed,
        contentType: fhResult.contentType,
        corsAllowed: null,
        acceptRanges: false,
        finalUrl: fhResult.embedUrl || baseClassification.normalizedUrl,
        classification: {
          ...baseClassification,
          playableInApp: fhResult.accessible,
          note: fhResult.accessible ? fhResult.message : baseClassification.note,
          error: fhResult.accessible ? undefined : fhResult.message
        },
        message: fhResult.message
      };
    } catch (err: any) {
      const errMsg = `Could not verify FileHost video (${err?.message || 'network timeout'}).`;
      return {
        checkedOnServer: true,
        reachable: false,
        playable: false,
        status: null,
        expiredOrNotFound: false,
        accessRestricted: false,
        fileHostStatus: 'unverified',
        embedAllowed: null,
        contentType: '',
        corsAllowed: null,
        acceptRanges: false,
        finalUrl: baseClassification.normalizedUrl,
        classification: baseClassification,
        message: errMsg
      };
    }
  }

  try {
    const probe = await safeHeadOrProbe(baseClassification.normalizedUrl);
    const refined = refineClassificationWithHeaders(
      baseClassification,
      probe.status,
      probe.contentType
    );

    const expiredOrNotFound = probe.status === 404 || probe.status === 410;
    const accessRestricted = probe.status === 401 || probe.status === 403;
    const reachable = probe.status >= 200 && probe.status < 400;
    const corsAllowed = probe.corsHeader !== null ? true : null;
    const playable =
      reachable &&
      refined.valid &&
      (refined.mode === 'direct' || refined.mode === 'embed' || refined.mode === 'terabox_share' || refined.mode === 'external_share');

    let message = refined.note || refined.error || '';
    if (expiredOrNotFound) {
      message = `Link returned HTTP ${probe.status} (expired or removed).`;
    } else if (baseClassification.mode === 'terabox_share') {
      message = `TeraBox share link detected (HTTP ${probe.status}). Standard TeraBox share links open directly in TeraBox ("Open in TeraBox") without scraping.`;
    } else if (baseClassification.mode === 'embed') {
      message = `${baseClassification.providerName} official embed ready (HTTP ${probe.status}).`;
    } else if (accessRestricted) {
      message = `Host returned HTTP ${probe.status} (access restricted or signed token required).`;
    } else if (refined.mode === 'direct' && corsAllowed === null && (refined.type === 'hls' || refined.type === 'dash')) {
      message = `${refined.note || 'Stream verified.'} Note: no Access-Control-Allow-Origin header detected on HEAD — verify browser CORS allows playback.`;
    }

    return {
      checkedOnServer: true,
      reachable,
      playable,
      status: probe.status,
      expiredOrNotFound,
      accessRestricted,
      contentType: probe.contentType,
      corsAllowed,
      acceptRanges: probe.acceptRanges,
      finalUrl: probe.finalUrl,
      classification: refined,
      message
    };
  } catch (err: any) {
    return {
      checkedOnServer: true,
      reachable: false,
      playable: false,
      status: null,
      expiredOrNotFound: false,
      accessRestricted: false,
      contentType: '',
      corsAllowed: null,
      acceptRanges: false,
      finalUrl: baseClassification.normalizedUrl,
      classification: baseClassification,
      message:
        baseClassification.mode === 'terabox_share' || baseClassification.mode === 'embed'
          ? `${baseClassification.note || ''} (Network probe note: ${err?.message || 'timeout'})`.trim()
          : `Could not reach URL (${err?.message || 'network timeout or DNS error'}).`
    };
  }
}
