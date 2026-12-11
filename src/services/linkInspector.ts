import dns from 'dns/promises';
import net from 'net';
import {
  classifyPlaybackLink,
  isDisallowedHost,
  PlaybackLinkClassification,
  refineClassificationWithHeaders
} from '../utils/videoLinkClassifier';

export interface LinkInspectionReport {
  checkedOnServer: boolean;
  reachable: boolean;
  status: number | null;
  expiredOrNotFound: boolean;
  accessRestricted: boolean;
  contentType: string;
  corsAllowed: boolean | null;
  acceptRanges: boolean;
  finalUrl: string;
  classification: PlaybackLinkClassification;
  message: string;
}

const MAX_REDIRECTS = 3;
const PROBE_TIMEOUT_MS = 6000;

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
 * Validates and safely inspects HTTP headers of a public video/streaming URL.
 * Never scrapes HTML bodies, bypasses logins, or attempts private token extraction.
 */
export async function inspectVideoLinkSafely(rawUrl: string): Promise<LinkInspectionReport> {
  const baseClassification = classifyPlaybackLink(rawUrl);

  if (!baseClassification.valid || !baseClassification.normalizedUrl) {
    return {
      checkedOnServer: true,
      reachable: false,
      status: null,
      expiredOrNotFound: false,
      accessRestricted: false,
      contentType: '',
      corsAllowed: null,
      acceptRanges: false,
      finalUrl: (rawUrl || '').trim(),
      classification: baseClassification,
      message: baseClassification.error || 'Invalid or unsupported URL.'
    };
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
