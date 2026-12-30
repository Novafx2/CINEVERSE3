import { MovieItem } from '../types/movie';
import {
  buildUniqueMovieMetaDescription,
  getMovieSlug,
  slugifyText
} from '../data/seoKeywords';
import {
  CLOUDINARY_ASSET_FOLDER,
  CLOUDINARY_UPLOAD_PRESET,
  CLOUDINARY_UPLOAD_URL
} from './cloudinaryConfig';

export const STREAMX_API_BASE = 'https://api.streamx.qzz.io';
export const CINEMETA_API_BASE = 'https://v3-cinemeta.strem.io';
export const CINEMETA_CATALOGS_BASE = 'https://cinemeta-catalogs.strem.io';
const LOCAL_PROXY_BASE = '/api/streamx';

export type StreamXMediaType = 'movie' | 'series';
export type StreamXUpstreamSource = 'streamx' | 'cinemeta';

export interface StreamXHealthResponse {
  ok: boolean;
  service?: string;
  version?: string;
  upstream?: StreamXUpstreamSource;
  fallbackActive?: boolean;
  requiresApiKey?: boolean;
  note?: string;
  endpoints?: Record<string, string>;
  time?: string;
}

export interface StreamXSearchItem {
  id: string;
  imdbId: string | null;
  type: StreamXMediaType;
  title: string;
  year: number | null;
  releaseInfo: string;
  posterUrl: string | null;
  backgroundUrl: string | null;
  description: string;
  genres: string[];
  imdbRating: number | null;
}

export interface StreamXFullMetadata extends StreamXSearchItem {
  runtime: string;
  director: string;
  cast: Array<{ name: string; role: string; avatar: string }>;
  country: string;
  language: string;
  releaseDate: string;
  seasonsCount?: number;
}

export interface StreamXSearchResponse {
  items: StreamXSearchItem[];
  count: number;
  hasMoreUpstream: boolean;
  source: 'search' | 'catalog';
  upstream?: StreamXUpstreamSource;
}

function parseReleaseYear(rawYear?: unknown, rawReleaseInfo?: unknown, rawReleased?: unknown): number | null {
  const candidates = [rawYear, rawReleaseInfo, rawReleased];
  for (const val of candidates) {
    if (typeof val === 'number' && val >= 1888 && val <= 2100) {
      return Math.floor(val);
    }
    if (typeof val === 'string') {
      const match = val.match(/(19\d{2}|20\d{2})/);
      if (match) return Number(match[1]);
    }
  }
  return null;
}

const GENRE_ALIAS_MAP: Record<string, string> = {
  'science fiction': 'Sci-Fi',
  'sci-fi & fantasy': 'Sci-Fi',
  'action & adventure': 'Action',
  'war & politics': 'War',
  romantic: 'Romance'
};

const COUNTRY_CODE_MAP: Record<string, string> = {
  india: 'IN',
  'united states': 'US',
  usa: 'US',
  'united kingdom': 'GB',
  uk: 'GB',
  'south korea': 'KR',
  japan: 'JP',
  france: 'FR',
  turkey: 'TR',
  spain: 'ES',
  germany: 'DE',
  italy: 'IT',
  pakistan: 'PK',
  canada: 'CA',
  australia: 'AU',
  china: 'CN',
  thailand: 'TH',
  indonesia: 'ID',
  brazil: 'BR',
  egypt: 'EG',
  mexico: 'MX',
  russia: 'RU'
};

function normalizeGenreLabel(rawGenre: string): string {
  const trimmed = rawGenre.trim();
  if (!trimmed) return '';
  return GENRE_ALIAS_MAP[trimmed.toLowerCase()] || trimmed;
}

function extractGenres(meta: Record<string, any>): string[] {
  const raw = Array.isArray(meta.genres)
    ? meta.genres
    : Array.isArray(meta.genre)
      ? meta.genre
      : [];
  const cleaned = raw
    .map((g) => (typeof g === 'string' ? normalizeGenreLabel(g) : ''))
    .filter(Boolean);
  return Array.from(new Set(cleaned));
}

function parseCountries(rawCountry: string): {
  productionCountries: string[];
  countryOfOrigin?: string;
} {
  const list = (rawCountry || '')
    .split(',')
    .map((c) => c.trim())
    .filter(Boolean);
  const firstCode = list.length > 0 ? COUNTRY_CODE_MAP[list[0].toLowerCase()] : undefined;
  return {
    productionCountries: list,
    countryOfOrigin: firstCode
  };
}

export function formatImportErrorMessage(err: unknown, fallback = 'Import failed. Please try again.'): string {
  const rawMsg = err instanceof Error ? err.message : typeof err === 'string' ? err : '';
  if (!rawMsg) return fallback;

  if (rawMsg.startsWith('{') && rawMsg.includes('"error"')) {
    try {
      const parsed = JSON.parse(rawMsg) as { error?: string; operationType?: string; path?: string };
      const inner = parsed.error || '';
      if (/missing or insufficient permissions/i.test(inner)) {
        return 'Firestore permission denied while saving. Please make sure you are signed in with your Admin account (novafx22007@gmail.com).';
      }
      if (inner) return inner;
    } catch {
      // Fall through to rawMsg
    }
  }

  if (/missing or insufficient permissions/i.test(rawMsg)) {
    return 'Firestore permission denied while saving. Please sign in with your verified Admin account.';
  }
  if (/failed to fetch|networkerror|load failed|err_name_not_resolved/i.test(rawMsg)) {
    return 'Unable to reach the movie metadata service. Please check your internet connection or disable ad/tracker blockers for this site, then click Retry.';
  }
  if (/abort|timed out|timeout/i.test(rawMsg)) {
    return 'The metadata request timed out while waiting for a response. Please click Retry.';
  }
  return rawMsg;
}

function sanitizeImageUrl(url?: unknown): string | null {
  if (typeof url !== 'string') return null;
  const trimmed = url.trim();
  if (!/^https?:\/\//i.test(trimmed)) return null;
  return trimmed;
}

function normalizeStreamXMetaToSearchItem(
  raw: Record<string, any>,
  fallbackType: StreamXMediaType
): StreamXSearchItem | null {
  const rawId = typeof raw.id === 'string' ? raw.id.trim() : '';
  const rawImdb = typeof raw.imdb_id === 'string' ? raw.imdb_id.trim() : '';
  const imdbId = /^tt\d+$/i.test(rawImdb)
    ? rawImdb
    : /^tt\d+$/i.test(rawId)
      ? rawId
      : null;

  const id = rawId || imdbId || '';
  const title = typeof raw.name === 'string' ? raw.name.trim() : '';
  if (!id || !title) return null;

  const rawType = typeof raw.type === 'string' ? raw.type.toLowerCase() : fallbackType;
  const type: StreamXMediaType =
    rawType === 'series' || rawType === 'tv' || rawType === 'tvshow' || rawType === 'show'
      ? 'series'
      : 'movie';

  const year = parseReleaseYear(raw.year, raw.releaseInfo, raw.released);
  const releaseInfo =
    typeof raw.releaseInfo === 'string' && raw.releaseInfo.trim()
      ? raw.releaseInfo.trim()
      : year
        ? String(year)
        : '';

  const parsedRating =
    raw.imdbRating !== undefined && raw.imdbRating !== null && raw.imdbRating !== ''
      ? Number(raw.imdbRating)
      : NaN;

  // Strictly metadata & artwork fields only; never extract streams or playback URLs
  return {
    id,
    imdbId,
    type,
    title,
    year,
    releaseInfo,
    posterUrl: sanitizeImageUrl(raw.poster),
    backgroundUrl: sanitizeImageUrl(raw.background),
    description: typeof raw.description === 'string' ? raw.description.trim() : '',
    genres: extractGenres(raw),
    imdbRating: Number.isFinite(parsedRating) && parsedRating > 0 ? parsedRating : null
  };
}

async function fetchJsonSafely<T>(url: string, timeoutMs = 11000): Promise<T> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const resp = await fetch(url, {
      method: 'GET',
      signal: controller.signal,
      headers: {
        Accept: 'application/json'
      }
    });

    const contentType = (resp.headers.get('content-type') || '').toLowerCase();
    const rawText = await resp.text();

    if (contentType.includes('text/html') || rawText.trimStart().startsWith('<')) {
      throw new Error(`Endpoint returned HTML instead of JSON (HTTP ${resp.status}).`);
    }

    let data: Record<string, any> | null = null;
    try {
      const parsed = JSON.parse(rawText);
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        data = parsed as Record<string, any>;
      }
    } catch {
      data = null;
    }

    if (!resp.ok || (data && data.ok === false)) {
      const msg =
        (data && typeof data.message === 'string' && data.message) ||
        (data && typeof data.error === 'string' && data.error) ||
        `Metadata API returned HTTP ${resp.status}`;
      throw new Error(msg);
    }

    if (!data) {
      throw new Error('Metadata API returned an invalid JSON payload.');
    }

    return data as T;
  } catch (err: any) {
    if (err?.name === 'AbortError') {
      throw new Error('Metadata request timed out. Please try again.');
    }
    throw err instanceof Error ? err : new Error('Network error reaching metadata service.');
  } finally {
    clearTimeout(timer);
  }
}

async function fetchWithFallback<T>(
  candidates: Array<{ url: string; timeoutMs?: number; retryOnce?: boolean }>
): Promise<T> {
  let lastError: unknown = null;

  for (const candidate of candidates) {
    const attempts = candidate.retryOnce ? 2 : 1;
    for (let attempt = 0; attempt < attempts; attempt += 1) {
      try {
        return await fetchJsonSafely<T>(candidate.url, candidate.timeoutMs ?? 11000);
      } catch (err) {
        lastError = err;
        // Brief delay before retrying the same candidate once on transient network errors
        if (attempt + 1 < attempts) {
          await new Promise((resolve) => setTimeout(resolve, 350));
        }
      }
    }
  }

  throw new Error(
    formatImportErrorMessage(
      lastError,
      'Unable to reach any movie metadata service. Please check your connection and try again.'
    )
  );
}

export async function checkStreamXHealth(): Promise<StreamXHealthResponse> {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    throw new Error('You appear to be offline. Reconnect to the internet and try again.');
  }

  return fetchWithFallback<StreamXHealthResponse>([
    { url: `${LOCAL_PROXY_BASE}/health`, timeoutMs: 9000 },
    { url: `${STREAMX_API_BASE}/health`, timeoutMs: 7000 }
  ]).then((res) => ({
    ...res,
    ok: res.ok !== false
  }));
}

/**
 * Searches movie & TV metadata via the same-origin `/api/streamx` server proxy
 * (which automatically tries StreamX and falls back to Cinemeta), with direct
 * browser fallbacks if the proxy endpoint is temporarily unavailable.
 * Strictly returns catalogue metadata & posters only.
 */
export async function searchStreamXCatalog(options: {
  query: string;
  type: StreamXMediaType;
  skip?: number;
}): Promise<StreamXSearchResponse> {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    throw new Error('You appear to be offline. Check your internet connection and retry.');
  }

  const cleanQuery = (options.query || '').trim();
  const skip = Math.max(0, Math.floor(options.skip || 0));

  if (!cleanQuery) {
    const cinemetaCatalogPath = skip > 0 ? `top/skip=${skip}.json` : 'top.json';
    const data = await fetchWithFallback<{
      ok?: boolean;
      count?: number;
      hasMore?: boolean;
      upstream?: StreamXUpstreamSource;
      metas?: Record<string, any>[];
    }>([
      {
        url: `${LOCAL_PROXY_BASE}/catalog?type=${options.type}&skip=${skip}`,
        timeoutMs: 12000,
        retryOnce: true
      },
      {
        url: `${CINEMETA_CATALOGS_BASE}/top/catalog/${options.type}/${cinemetaCatalogPath}`,
        timeoutMs: 10000
      },
      {
        url: `${STREAMX_API_BASE}/catalog/${options.type}/top?skip=${skip}`,
        timeoutMs: 10000
      }
    ]);

    const rawMetas = Array.isArray(data.metas) ? data.metas : [];
    const items = rawMetas
      .map((m) => normalizeStreamXMetaToSearchItem(m, options.type))
      .filter((item): item is StreamXSearchItem => Boolean(item));

    return {
      items,
      count: items.length,
      hasMoreUpstream: Boolean(data.hasMore ?? rawMetas.length >= 20),
      source: 'catalog',
      upstream: data.upstream
    };
  }

  const params = new URLSearchParams({
    q: cleanQuery,
    type: options.type
  });
  if (skip > 0) {
    params.set('skip', String(skip));
  }

  const encodedQuery = encodeURIComponent(cleanQuery);
  const cinemetaSkip = skip > 0 ? `&skip=${skip}` : '';

  const data = await fetchWithFallback<{
    ok?: boolean;
    count?: number;
    hasMore?: boolean;
    upstream?: StreamXUpstreamSource;
    metas?: Record<string, any>[];
  }>([
    {
      url: `${LOCAL_PROXY_BASE}/search?${params.toString()}`,
      timeoutMs: 13000,
      retryOnce: true
    },
    {
      url: `${CINEMETA_API_BASE}/catalog/${options.type}/top/search=${encodedQuery}${cinemetaSkip}.json`,
      timeoutMs: 10000
    },
    {
      url: `${STREAMX_API_BASE}/search?${params.toString()}`,
      timeoutMs: 10000
    }
  ]);

  const rawMetas = Array.isArray(data.metas) ? data.metas : [];
  const items = rawMetas
    .map((m) => normalizeStreamXMetaToSearchItem(m, options.type))
    .filter((item): item is StreamXSearchItem => Boolean(item));

  return {
    items,
    count: items.length,
    hasMoreUpstream: Boolean(data.hasMore ?? rawMetas.length >= 20),
    source: 'search',
    upstream: data.upstream
  };
}

/**
 * Fetches full title metadata via `/api/streamx/meta` with automatic Cinemeta fallback
 * (strictly excluding video/stream fields).
 */
export async function fetchStreamXFullMetadata(
  item: StreamXSearchItem
): Promise<StreamXFullMetadata> {
  const id = item.imdbId || item.id;
  const encodedId = encodeURIComponent(id);
  let rawMeta: Record<string, any> | null = null;

  try {
    const fastResp = await fetchWithFallback<{ meta?: Record<string, any> }>([
      {
        url: `${LOCAL_PROXY_BASE}/meta?type=${item.type}&id=${encodedId}&enrich=0`,
        timeoutMs: 12000
      },
      {
        url: `${CINEMETA_API_BASE}/meta/${item.type}/${encodedId}.json`,
        timeoutMs: 10000
      },
      {
        url: `${STREAMX_API_BASE}/meta/${item.type}/${encodedId}?enrich=0`,
        timeoutMs: 10000
      }
    ]);
    rawMeta = fastResp.meta || null;
  } catch {
    rawMeta = null;
  }

  // If description is missing and fast path returned empty, try enriched response (Wikipedia/Wikidata)
  if (rawMeta && !rawMeta.description) {
    try {
      const fullResp = await fetchWithFallback<{ meta?: Record<string, any> }>([
        {
          url: `${LOCAL_PROXY_BASE}/meta?type=${item.type}&id=${encodedId}&enrich=1`,
          timeoutMs: 13000
        },
        {
          url: `${STREAMX_API_BASE}/meta/${item.type}/${encodedId}`,
          timeoutMs: 11000
        }
      ]);
      if (fullResp.meta) {
        rawMeta = fullResp.meta;
      }
    } catch {
      // Keep fast metadata on enrichment failure
    }
  }

  if (!rawMeta) {
    return {
      ...item,
      runtime: item.type === 'series' ? 'TV Series' : 'Feature Film',
      director: '',
      cast: [],
      country: '',
      language: 'English',
      releaseDate: item.year ? `${item.year}-01-01` : ''
    };
  }

  const normalizedBase = normalizeStreamXMetaToSearchItem(rawMeta, item.type) || item;
  const castNames: string[] = Array.isArray(rawMeta.cast)
    ? rawMeta.cast.filter((c): c is string => typeof c === 'string' && Boolean(c.trim()))
    : [];

  const directors: string[] = Array.isArray(rawMeta.director)
    ? rawMeta.director.filter((d): d is string => typeof d === 'string' && Boolean(d.trim()))
    : typeof rawMeta.director === 'string' && rawMeta.director.trim()
      ? [rawMeta.director.trim()]
      : [];

  const wikiExtract =
    rawMeta.wiki && typeof rawMeta.wiki.extract === 'string' ? rawMeta.wiki.extract.trim() : '';

  const description =
    normalizedBase.description ||
    wikiExtract ||
    item.description ||
    '';

  const manifestPoster =
    sanitizeImageUrl(rawMeta.images?.poster?.large) ||
    sanitizeImageUrl(rawMeta.images?.poster?.medium) ||
    normalizedBase.posterUrl ||
    item.posterUrl;

  const manifestBackdrop =
    sanitizeImageUrl(rawMeta.images?.background?.large) ||
    sanitizeImageUrl(rawMeta.images?.background?.medium) ||
    normalizedBase.backgroundUrl ||
    item.backgroundUrl ||
    manifestPoster;

  const releaseDate =
    typeof rawMeta.released === 'string' && rawMeta.released.trim()
      ? rawMeta.released.split('T')[0]
      : normalizedBase.year
        ? `${normalizedBase.year}-01-01`
        : '';

  const runtime =
    typeof rawMeta.runtime === 'string' && rawMeta.runtime.trim()
      ? rawMeta.runtime.trim()
      : item.type === 'series'
        ? 'TV Series'
        : 'Feature Film';

  const country = typeof rawMeta.country === 'string' ? rawMeta.country.trim() : '';
  const seasonsArr = Array.isArray(rawMeta.seasons) ? rawMeta.seasons : [];

  return {
    ...normalizedBase,
    posterUrl: manifestPoster,
    backgroundUrl: manifestBackdrop,
    description,
    runtime,
    director: directors.join(', '),
    cast: castNames.slice(0, 12).map((name) => ({
      name,
      role: 'Cast',
      avatar: ''
    })),
    country,
    language: 'English',
    releaseDate,
    seasonsCount: seasonsArr.length > 0 ? seasonsArr.length : undefined
  };
}

/**
 * Checks whether a StreamX result already exists in Firestore catalog using IMDb ID,
 * external sourceId, or normalized title + releaseYear + type fallback.
 */
export function findDuplicateCatalogItem(
  candidate: Pick<StreamXSearchItem, 'id' | 'imdbId' | 'title' | 'year' | 'type'>,
  existingMovies: MovieItem[]
): MovieItem | null {
  const candidateImdb = candidate.imdbId?.trim().toLowerCase() || '';
  const candidateId = candidate.id.trim().toLowerCase();
  const mappedContentType = candidate.type === 'series' ? 'tv' : 'movie';
  const normalizedTitle = candidate.title.trim().toLowerCase();

  for (const existing of existingMovies) {
    const existingImdb = existing.imdbId?.trim().toLowerCase() || '';
    const existingSourceId = existing.dataSource?.sourceId?.trim().toLowerCase() || '';

    if (candidateImdb) {
      if (
        existingImdb === candidateImdb ||
        existingSourceId === candidateImdb ||
        existing.id.toLowerCase() === `sx_${candidateImdb}` ||
        existing.id.toLowerCase() === candidateImdb
      ) {
        return existing;
      }
    }

    if (
      candidateId &&
      (existingSourceId === candidateId || existing.id.toLowerCase() === `sx_${candidateId}`)
    ) {
      return existing;
    }

    if (
      existing.type === mappedContentType &&
      existing.title.trim().toLowerCase() === normalizedTitle &&
      (!candidate.year || !existing.releaseYear || existing.releaseYear === candidate.year)
    ) {
      return existing;
    }
  }

  return null;
}

/**
 * Optionally mirrors an external poster URL into Cloudinary using the existing unsigned preset.
 * Falls back cleanly to the original URL if Cloudinary upload fails or is disabled.
 */
export async function optionalCopyPosterToCloudinary(
  posterUrl: string,
  title: string
): Promise<{ posterUrl: string; publicId?: string; copiedToCloudinary: boolean }> {
  if (!posterUrl || !/^https?:\/\//i.test(posterUrl)) {
    return { posterUrl: '', copiedToCloudinary: false };
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 15000);

  try {
    const formData = new FormData();
    formData.append('file', posterUrl);
    formData.append('upload_preset', CLOUDINARY_UPLOAD_PRESET);
    formData.append('folder', CLOUDINARY_ASSET_FOLDER);

    const safeTag = slugifyText(title).slice(0, 40) || 'streamx-poster';
    formData.append('context', `alt=${safeTag}`);

    const resp = await fetch(CLOUDINARY_UPLOAD_URL, {
      method: 'POST',
      body: formData,
      signal: controller.signal
    });
    const parsed = (await resp.json().catch(() => null)) as Record<string, any> | null;
    if (resp.ok && parsed?.secure_url) {
      return {
        posterUrl: String(parsed.secure_url),
        publicId: typeof parsed.public_id === 'string' ? parsed.public_id : undefined,
        copiedToCloudinary: true
      };
    }
  } catch {
    // Graceful fallback to original StreamX poster URL
  } finally {
    clearTimeout(timer);
  }

  return { posterUrl, copiedToCloudinary: false };
}

function buildUniqueImportSlug(
  title: string,
  year: number,
  imdbId: string | null,
  existingMovies: MovieItem[]
): string {
  const existingSlugs = new Set(existingMovies.map((m) => getMovieSlug(m).toLowerCase()));
  const baseSlug = slugifyText(title) || slugifyText(imdbId || '') || `title-${Date.now()}`;

  if (!existingSlugs.has(baseSlug)) {
    return baseSlug;
  }

  const withYear = year ? `${baseSlug}-${year}` : baseSlug;
  if (!existingSlugs.has(withYear)) {
    return withYear;
  }

  const withImdb = imdbId ? `${baseSlug}-${slugifyText(imdbId)}` : `${baseSlug}-${Date.now()}`;
  return withImdb;
}

/**
 * Converts StreamX metadata strictly into CINEVERSE's Firestore MovieItem structure.
 * Never sets any streaming URLs or playback sources.
 */
export function buildMovieItemFromStreamX(
  details: StreamXFullMetadata,
  existingMovies: MovieItem[],
  posterOverride?: { posterUrl: string; publicId?: string }
): MovieItem {
  const cleanExternalId = (details.imdbId || details.id).replace(/[^a-zA-Z0-9_-]/g, '');
  const docId = `sx_${cleanExternalId || Date.now()}`;
  const isSeries = details.type === 'series';
  const parsedYear = Number(details.year);
  const releaseYear =
    Number.isFinite(parsedYear) && parsedYear >= 1888 && parsedYear <= 2100
      ? Math.floor(parsedYear)
      : new Date().getFullYear();
  const slug = buildUniqueImportSlug(details.title, releaseYear, details.imdbId, existingMovies);
  const now = new Date().toISOString();

  const posterUrl = posterOverride?.posterUrl ?? details.posterUrl ?? '';
  const backdropUrl = details.backgroundUrl || posterUrl;
  const genres = details.genres.length > 0 ? details.genres : [isSeries ? 'Drama' : 'Cinema'];
  const durationLabel =
    isSeries && details.seasonsCount
      ? `${details.seasonsCount} ${details.seasonsCount === 1 ? 'Season' : 'Seasons'}`
      : details.runtime || (isSeries ? 'TV Series' : 'Feature Film');
  const { productionCountries, countryOfOrigin } = parseCountries(details.country);

  const baseItem: MovieItem = {
    id: docId,
    title: details.title,
    slug,
    type: isSeries ? 'tv' : 'movie',
    contentFormat: isSeries ? 'tv_series' : 'movie',
    genres,
    releaseYear,
    releaseDate: details.releaseDate || `${releaseYear}-01-01`,
    rating: isSeries ? 'TV-14' : 'PG-13',
    imdbRating: details.imdbRating ?? 0,
    matchScore: details.imdbRating ? Math.min(99, Math.round(details.imdbRating * 10 + 8)) : 88,
    duration: durationLabel,
    runtime: details.runtime || durationLabel,
    synopsis:
      details.description ||
      `${details.title} (${releaseYear}) — ${genres.join(', ')} ${isSeries ? 'series' : 'movie'} catalogued on CINEVERSE.`,
    tagline: '',
    aliases: [],
    posterUrl,
    ...(posterOverride?.publicId ? { posterPublicId: posterOverride.publicId } : {}),
    backdropUrl,
    heroBannerUrl: '',
    trailerUrl: '',
    featured: false,
    heroFeatured: false,
    trending: false,
    cast: details.cast || [],
    director: details.director || '',
    reviews: [],
    ...(isSeries ? { seasons: [] } : {}),
    language: details.language || 'English',
    ...(countryOfOrigin ? { countryOfOrigin } : {}),
    ...(productionCountries.length > 0 ? { productionCountries } : {}),
    popularity: details.imdbRating ? Math.round(details.imdbRating * 1000) : 7500,
    status: 'published',
    publishingStatus: 'published',
    imdbId: details.imdbId || undefined,
    hasStreamingSource: false,
    streamUrl: '',
    videoSources: [],
    createdAt: now,
    updatedAt: now,
    dataSource: {
      provider: 'streamx',
      sourceId: details.imdbId || details.id,
      attribution: 'Metadata & posters via StreamX API',
      ...(details.imdbId ? { permalink: `https://www.imdb.com/title/${details.imdbId}/` } : {})
    }
  };

  const mediaTypeLabel = isSeries ? 'TV Series' : 'Movie';
  baseItem.seoTitle = `${baseItem.title} (${releaseYear}) – ${mediaTypeLabel} Details | CINEVERSE`;
  baseItem.seoDescription = buildUniqueMovieMetaDescription(baseItem);
  baseItem.seoKeywords = Array.from(
    new Set([
      baseItem.title,
      ...genres,
      mediaTypeLabel,
      String(releaseYear),
      'CINEVERSE',
      ...(details.imdbId ? [details.imdbId] : [])
    ])
  );

  return baseItem;
}
