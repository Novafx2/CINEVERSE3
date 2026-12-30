export type ServerStreamxMediaType = 'movie' | 'series';
export type ServerStreamxUpstream = 'streamx' | 'cinemeta';

const STREAMX_BASE = 'https://api.streamx.qzz.io';
const CINEMETA_BASE = 'https://v3-cinemeta.strem.io';
const CINEMETA_CATALOGS_BASE = 'https://cinemeta-catalogs.strem.io';

const DEFAULT_TIMEOUT_MS = 9500;
const SAFE_ID_PATTERN = /^[a-zA-Z0-9_:-]{1,64}$/;

export interface ProxyErrorPayload {
  ok: false;
  error: string;
  message: string;
}

export function isValidStreamxMediaType(raw: unknown): raw is ServerStreamxMediaType {
  return raw === 'movie' || raw === 'series';
}

export function parseStreamxMediaType(raw: unknown): ServerStreamxMediaType {
  return raw === 'series' || raw === 'tv' ? 'series' : 'movie';
}

export function parseBoundedSkip(raw: unknown): number {
  const num = typeof raw === 'number' ? raw : parseInt(String(raw ?? '0'), 10);
  if (!Number.isFinite(num) || num < 0) return 0;
  return Math.min(5000, Math.floor(num));
}

export function sanitizeStreamxId(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed || !SAFE_ID_PATTERN.test(trimmed)) return null;
  return trimmed;
}

export function sanitizeStreamxQuery(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  return raw.replace(/\s+/g, ' ').trim().slice(0, 200);
}

/**
 * Strips any playback/stream fields so the import system strictly handles metadata and artwork only.
 */
function stripStreamFieldsFromMeta(meta: Record<string, any>): Record<string, any> {
  const cleaned: Record<string, any> = {};
  const blockedKeys = new Set(['streams', 'stream', 'streamUrl', 'videoUrl', 'sources', 'magnet', 'infoHash', 'fileIdx']);
  for (const [key, value] of Object.entries(meta)) {
    if (blockedKeys.has(key)) continue;
    if (key === 'videos' && Array.isArray(value)) {
      cleaned[key] = value.map((v) => {
        if (!v || typeof v !== 'object') return v;
        const copy = { ...(v as Record<string, unknown>) };
        delete copy.streams;
        delete copy.url;
        delete copy.magnet;
        delete copy.infoHash;
        return copy;
      });
      continue;
    }
    cleaned[key] = value;
  }
  return cleaned;
}

interface FetchUpstreamResult {
  ok: boolean;
  status: number;
  data: Record<string, any> | null;
  errorKind?: 'timeout' | 'network' | 'http' | 'invalid_json';
  errorMessage?: string;
}

async function fetchUpstreamJson(url: string, timeoutMs = DEFAULT_TIMEOUT_MS): Promise<FetchUpstreamResult> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const resp = await fetch(url, {
      method: 'GET',
      redirect: 'follow',
      signal: controller.signal,
      headers: {
        Accept: 'application/json',
        'User-Agent': 'CineverseMetadataProxy/1.0'
      }
    });

    const contentType = (resp.headers.get('content-type') || '').toLowerCase();
    const rawText = await resp.text();

    if (!resp.ok) {
      return {
        ok: false,
        status: resp.status,
        data: null,
        errorKind: 'http',
        errorMessage: `Upstream returned HTTP ${resp.status}.`
      };
    }

    // Reject HTML error/interstitial pages cleanly
    if (contentType.includes('text/html') || rawText.trimStart().startsWith('<')) {
      return {
        ok: false,
        status: resp.status,
        data: null,
        errorKind: 'invalid_json',
        errorMessage: 'Upstream returned HTML instead of JSON.'
      };
    }

    let parsed: unknown;
    try {
      parsed = JSON.parse(rawText);
    } catch {
      return {
        ok: false,
        status: resp.status,
        data: null,
        errorKind: 'invalid_json',
        errorMessage: 'Upstream returned invalid JSON.'
      };
    }

    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return {
        ok: false,
        status: resp.status,
        data: null,
        errorKind: 'invalid_json',
        errorMessage: 'Upstream returned an unexpected response format.'
      };
    }

    const record = parsed as Record<string, any>;
    if (record.ok === false) {
      return {
        ok: false,
        status: resp.status,
        data: null,
        errorKind: 'http',
        errorMessage: typeof record.error === 'string' ? record.error : 'Upstream reported an error.'
      };
    }

    return { ok: true, status: resp.status, data: record };
  } catch (err: any) {
    if (err?.name === 'AbortError') {
      return {
        ok: false,
        status: 504,
        data: null,
        errorKind: 'timeout',
        errorMessage: 'Upstream metadata API timed out.'
      };
    }
    return {
      ok: false,
      status: 502,
      data: null,
      errorKind: 'network',
      errorMessage: err?.message || 'Unable to connect to upstream metadata API.'
    };
  } finally {
    clearTimeout(timer);
  }
}

export async function fetchStreamxHealthOnServer(): Promise<{
  status: number;
  body: Record<string, unknown>;
}> {
  const streamxRes = await fetchUpstreamJson(`${STREAMX_BASE}/health`, 6500);
  if (streamxRes.ok && streamxRes.data) {
    return {
      status: 200,
      body: {
        ok: true,
        service: streamxRes.data.service || 'streamx-api',
        version: streamxRes.data.version || '2.0.0',
        requiresApiKey: false,
        upstream: 'streamx' as ServerStreamxUpstream,
        fallbackActive: false,
        time: new Date().toISOString()
      }
    };
  }

  const cinemetaRes = await fetchUpstreamJson(`${CINEMETA_BASE}/manifest.json`, 6500);
  if (cinemetaRes.ok && cinemetaRes.data) {
    return {
      status: 200,
      body: {
        ok: true,
        service: cinemetaRes.data.name || 'cinemeta',
        version: cinemetaRes.data.version || '3.0.0',
        requiresApiKey: false,
        upstream: 'cinemeta' as ServerStreamxUpstream,
        fallbackActive: true,
        note: 'Primary StreamX API is temporarily unreachable; using Cinemeta fallback.',
        time: new Date().toISOString()
      }
    };
  }

  return {
    status: 503,
    body: {
      ok: false,
      error: 'UPSTREAMS_UNAVAILABLE',
      message: 'Both StreamX and Cinemeta metadata services are currently unreachable. Please retry shortly.',
      time: new Date().toISOString()
    }
  };
}

export async function fetchStreamxCatalogOnServer(options: {
  type: ServerStreamxMediaType;
  skip: number;
}): Promise<{ status: number; body: Record<string, unknown> }> {
  const { type, skip } = options;

  const streamxUrl = `${STREAMX_BASE}/catalog/${type}/top?skip=${skip}`;
  const streamxRes = await fetchUpstreamJson(streamxUrl, DEFAULT_TIMEOUT_MS);
  if (streamxRes.ok && streamxRes.data && Array.isArray(streamxRes.data.metas)) {
    return {
      status: 200,
      body: {
        ok: true,
        upstream: 'streamx' as ServerStreamxUpstream,
        count: streamxRes.data.metas.length,
        hasMore: Boolean(streamxRes.data.hasMore ?? streamxRes.data.metas.length >= 20),
        metas: streamxRes.data.metas
      }
    };
  }

  const cinemetaCatalogPath = skip > 0 ? `top/skip=${skip}.json` : 'top.json';
  const cinemetaUrl = `${CINEMETA_CATALOGS_BASE}/top/catalog/${type}/${cinemetaCatalogPath}`;
  const cinemetaRes = await fetchUpstreamJson(cinemetaUrl, DEFAULT_TIMEOUT_MS);
  if (cinemetaRes.ok && cinemetaRes.data && Array.isArray(cinemetaRes.data.metas)) {
    return {
      status: 200,
      body: {
        ok: true,
        upstream: 'cinemeta' as ServerStreamxUpstream,
        count: cinemetaRes.data.metas.length,
        hasMore: Boolean(cinemetaRes.data.hasMore ?? cinemetaRes.data.metas.length >= 20),
        metas: cinemetaRes.data.metas
      }
    };
  }

  const timedOut = streamxRes.errorKind === 'timeout' || cinemetaRes.errorKind === 'timeout';
  return {
    status: timedOut ? 504 : 502,
    body: {
      ok: false,
      error: timedOut ? 'UPSTREAM_TIMEOUT' : 'CATALOG_UNAVAILABLE',
      message: timedOut
        ? 'The metadata catalogue request timed out. Please try again.'
        : 'Unable to load the popular metadata catalogue right now. Please retry.'
    }
  };
}

export async function fetchStreamxSearchOnServer(options: {
  query: string;
  type: ServerStreamxMediaType;
  skip: number;
}): Promise<{ status: number; body: Record<string, unknown> }> {
  const { query, type, skip } = options;
  if (!query) {
    return fetchStreamxCatalogOnServer({ type, skip });
  }

  const params = new URLSearchParams({ q: query, type });
  if (skip > 0) params.set('skip', String(skip));
  const streamxUrl = `${STREAMX_BASE}/search?${params.toString()}`;
  const streamxRes = await fetchUpstreamJson(streamxUrl, DEFAULT_TIMEOUT_MS);

  if (streamxRes.ok && streamxRes.data && Array.isArray(streamxRes.data.metas)) {
    return {
      status: 200,
      body: {
        ok: true,
        upstream: 'streamx' as ServerStreamxUpstream,
        count: streamxRes.data.metas.length,
        hasMore: Boolean(streamxRes.data.hasMore ?? streamxRes.data.metas.length >= 20),
        metas: streamxRes.data.metas
      }
    };
  }

  // Fallback to free official Cinemeta search endpoint
  const encodedQuery = encodeURIComponent(query);
  const skipSegment = skip > 0 ? `&skip=${skip}` : '';
  const cinemetaUrl = `${CINEMETA_BASE}/catalog/${type}/top/search=${encodedQuery}${skipSegment}.json`;
  const cinemetaRes = await fetchUpstreamJson(cinemetaUrl, DEFAULT_TIMEOUT_MS);

  if (cinemetaRes.ok && cinemetaRes.data && Array.isArray(cinemetaRes.data.metas)) {
    return {
      status: 200,
      body: {
        ok: true,
        upstream: 'cinemeta' as ServerStreamxUpstream,
        count: cinemetaRes.data.metas.length,
        hasMore: Boolean(cinemetaRes.data.hasMore ?? cinemetaRes.data.metas.length >= 20),
        metas: cinemetaRes.data.metas
      }
    };
  }

  const timedOut = streamxRes.errorKind === 'timeout' || cinemetaRes.errorKind === 'timeout';
  return {
    status: timedOut ? 504 : 502,
    body: {
      ok: false,
      error: timedOut ? 'UPSTREAM_TIMEOUT' : 'SEARCH_UNAVAILABLE',
      message: timedOut
        ? `Search for "${query}" timed out while contacting metadata services. Please try again.`
        : `Unable to search metadata for "${query}" right now. Both primary and fallback sources failed to respond.`
    }
  };
}

export async function fetchStreamxMetaOnServer(options: {
  type: ServerStreamxMediaType;
  id: string;
  enrich?: boolean;
}): Promise<{ status: number; body: Record<string, unknown> }> {
  const { type, id, enrich = false } = options;
  const encodedId = encodeURIComponent(id);

  const streamxUrl = `${STREAMX_BASE}/meta/${type}/${encodedId}${enrich ? '' : '?enrich=0'}`;
  const streamxRes = await fetchUpstreamJson(streamxUrl, enrich ? 12000 : DEFAULT_TIMEOUT_MS);

  if (streamxRes.ok && streamxRes.data?.meta && typeof streamxRes.data.meta === 'object') {
    return {
      status: 200,
      body: {
        ok: true,
        upstream: 'streamx' as ServerStreamxUpstream,
        meta: stripStreamFieldsFromMeta(streamxRes.data.meta as Record<string, any>)
      }
    };
  }

  const cinemetaUrl = `${CINEMETA_BASE}/meta/${type}/${encodedId}.json`;
  const cinemetaRes = await fetchUpstreamJson(cinemetaUrl, DEFAULT_TIMEOUT_MS);
  if (cinemetaRes.ok && cinemetaRes.data?.meta && typeof cinemetaRes.data.meta === 'object') {
    return {
      status: 200,
      body: {
        ok: true,
        upstream: 'cinemeta' as ServerStreamxUpstream,
        meta: stripStreamFieldsFromMeta(cinemetaRes.data.meta as Record<string, any>)
      }
    };
  }

  return {
    status: 502,
    body: {
      ok: false,
      error: 'META_UNAVAILABLE',
      message: `Unable to load full metadata details for "${id}".`
    }
  };
}
