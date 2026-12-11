export type MetadataProviderId = 'tvmaze' | 'wikidata' | 'archive_org' | 'tmdb';

export interface ProviderStatusInfo {
  id: MetadataProviderId;
  name: string;
  enabled: boolean;
  commercialPermitted: boolean;
  license: string;
  attribution: string;
  status: 'active' | 'commercial_license_required' | 'unconfigured' | 'rate_limited';
  message: string;
}

export interface ExternalCastMember {
  name: string;
  role?: string;
  avatar?: string;
}

export interface ExternalMetadataResult {
  id: string; // unique provider-prefixed ID e.g. wd_Q61448040, tvm_431, ia_..., tmdb_movie_...
  provider: MetadataProviderId;
  sourceId: string; // raw provider ID
  title: string;
  originalTitle?: string;
  type: 'movie' | 'tv';
  releaseDate?: string; // YYYY-MM-DD when available
  releaseYear: number | null;
  synopsis: string;
  posterUrl: string; // empty string when unavailable (never invented)
  backdropUrl: string; // empty string when unavailable
  language: string;
  genres: string[];
  rating: number | null;
  countryOfOrigin?: string; // ISO-2 code when known
  countryName?: string;
  director?: string;
  runtimeMinutes?: number | null;
  cast?: ExternalCastMember[];
  network?: string;
  seasonsCount?: number;
  license: string;
  attribution: string;
  permalink?: string;
}

export interface MetadataSearchResponse {
  results: ExternalMetadataResult[];
  page: number;
  hasMore: boolean;
  providers: ProviderStatusInfo[];
  warnings: string[];
}

const WIKIMEDIA_HEADERS: Record<string, string> = {
  Accept: 'application/json',
  'User-Agent': 'CineverseMetadataBot/1.0 (https://cineverse.app; novafx22007@gmail.com)',
};

const FILM_ENTITY_TYPES = new Set([
  'Q11424', // film
  'Q202866', // animated film
  'Q20650540', // anime film
  'Q29168811', // animated feature film
  'Q24862', // short film
  'Q506240', // television film
  'Q93204', // documentary film
  'Q24856', // film series
  'Q5398426', // television series
  'Q1259759', // miniseries
  'Q63952888', // anime television series
  'Q526877', // web series
  'Q15416', // television program
  'Q1107', // anime
]);

const TV_ENTITY_TYPES = new Set([
  'Q5398426',
  'Q1259759',
  'Q63952888',
  'Q526877',
  'Q15416',
  'Q1107',
]);

// Lightweight in-memory TTL cache to prevent redundant upstream requests & protect rate limits
const SEARCH_CACHE_TTL_MS = 5 * 60 * 1000;
const DETAILS_CACHE_TTL_MS = 15 * 60 * 1000;
const searchCache = new Map<string, { expiresAt: number; data: MetadataSearchResponse }>();
const detailsCache = new Map<string, { expiresAt: number; data: ExternalMetadataResult }>();
const entityLabelCache = new Map<string, { label: string; iso2?: string }>();
const rateLimitCooldownUntil: Partial<Record<MetadataProviderId, number>> = {};

function isProviderInCooldown(id: MetadataProviderId): boolean {
  const until = rateLimitCooldownUntil[id];
  return Boolean(until && Date.now() < until);
}

function setProviderCooldown(id: MetadataProviderId, seconds = 20): void {
  rateLimitCooldownUntil[id] = Date.now() + seconds * 1000;
}

function stripHtmlTags(raw?: string | null): string {
  if (!raw) return '';
  return raw
    .replace(/<[^>]*>?/gm, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function parseWikidataDate(timeStr?: string): { releaseDate?: string; releaseYear: number | null } {
  if (!timeStr) return { releaseYear: null };
  // Wikidata time format: +2019-05-30T00:00:00Z
  const match = timeStr.match(/^[+-]?(\d{4})-(\d{2})-(\d{2})/);
  if (!match) return { releaseYear: null };
  const year = parseInt(match[1], 10);
  if (Number.isNaN(year) || year < 1880 || year > 2100) return { releaseYear: null };
  const month = match[2];
  const day = match[3];
  const releaseDate = month !== '00' && day !== '00' ? `${match[1]}-${month}-${day}` : `${match[1]}`;
  return { releaseDate, releaseYear: year };
}

function commonsFilenameToUrl(filename?: string, width = 500): string {
  if (!filename || typeof filename !== 'string') return '';
  const clean = filename.trim().replace(/\s+/g, '_');
  if (!clean) return '';
  return `https://commons.wikimedia.org/wiki/Special:FilePath/${encodeURIComponent(clean)}?width=${width}`;
}

export function getMetadataProviderStatuses(): ProviderStatusInfo[] {
  const tmdbKeyConfigured = Boolean((process.env.TMDB_API_KEY || process.env.TMDB_READ_ACCESS_TOKEN || '').trim());
  const tmdbCommercialApproved = process.env.TMDB_COMMERCIAL_LICENSED === 'true';

  const tmdbStatus: ProviderStatusInfo = tmdbKeyConfigured && tmdbCommercialApproved
    ? {
        id: 'tmdb',
        name: 'The Movie Database (TMDB Commercial)',
        enabled: true,
        commercialPermitted: true,
        license: 'TMDB Commercial API License',
        attribution: 'Data and imagery provided by TMDB under commercial license',
        status: isProviderInCooldown('tmdb') ? 'rate_limited' : 'active',
        message: 'Active with backend commercial TMDB credentials.',
      }
    : tmdbKeyConfigured
      ? {
          id: 'tmdb',
          name: 'The Movie Database (TMDB)',
          enabled: false,
          commercialPermitted: false,
          license: 'Commercial License Required for AdSense/Monetized Websites',
          attribution: 'TMDB',
          status: 'commercial_license_required',
          message:
            'A TMDB key is present, but TMDB developer keys are non-commercial only. Set TMDB_COMMERCIAL_LICENSED=true after obtaining TMDB commercial approval.',
        }
      : {
          id: 'tmdb',
          name: 'The Movie Database (TMDB)',
          enabled: false,
          commercialPermitted: false,
          license: 'Commercial License Required for AdSense/Monetized Websites',
          attribution: 'TMDB',
          status: 'unconfigured',
          message:
            'TMDB is not configured. Free TMDB developer keys do not permit AdSense/commercial use; set TMDB_API_KEY and TMDB_COMMERCIAL_LICENSED=true on the backend once licensed.',
        };

  return [
    {
      id: 'wikidata',
      name: 'Wikidata + Wikipedia Open Knowledge Base',
      enabled: true,
      commercialPermitted: true,
      license: 'CC0 1.0 Universal (Wikidata) / CC BY-SA 4.0 (Wikipedia)',
      attribution: 'Metadata via Wikidata (CC0 1.0) & Wikipedia (CC BY-SA 4.0)',
      status: isProviderInCooldown('wikidata') ? 'rate_limited' : 'active',
      message: 'Active worldwide multilingual cinema & TV catalog (commercial use permitted).',
    },
    {
      id: 'tvmaze',
      name: 'TVmaze Worldwide Television API',
      enabled: true,
      commercialPermitted: true,
      license: 'CC BY-SA 4.0 (Attribution & ShareAlike Required)',
      attribution: 'Data and posters provided by TVmaze (CC BY-SA 4.0)',
      status: isProviderInCooldown('tvmaze') ? 'rate_limited' : 'active',
      message: 'Active for worldwide TV series, dramas, anime & web series with CC BY-SA 4.0 attribution.',
    },
    {
      id: 'archive_org',
      name: 'Internet Archive Open Film Library',
      enabled: true,
      commercialPermitted: true,
      license: 'Public Domain Mark 1.0 / CC0',
      attribution: 'Metadata and posters via Internet Archive (archive.org)',
      status: isProviderInCooldown('archive_org') ? 'rate_limited' : 'active',
      message: 'Active for public domain & open-access international cinema.',
    },
    tmdbStatus,
  ];
}

async function resolveWikidataEntities(qIds: string[]): Promise<Map<string, { label: string; iso2?: string }>> {
  const result = new Map<string, { label: string; iso2?: string }>();
  const missing: string[] = [];

  for (const id of qIds) {
    if (!id) continue;
    const cached = entityLabelCache.get(id);
    if (cached) {
      result.set(id, cached);
    } else if (!missing.includes(id)) {
      missing.push(id);
    }
  }

  for (let i = 0; i < missing.length; i += 45) {
    const chunk = missing.slice(i, i + 45);
    try {
      const url = `https://www.wikidata.org/w/api.php?action=wbgetentities&ids=${chunk.join('|')}&props=labels|claims&languages=en|mul&languagefallback=1&format=json`;
      const res = await fetch(url, { headers: WIKIMEDIA_HEADERS });
      if (res.status === 429) {
        setProviderCooldown('wikidata', 25);
        break;
      }
      if (!res.ok) continue;
      const json = await res.json();
      const entities = json.entities || {};
      for (const id of chunk) {
        const ent = entities[id];
        if (!ent) continue;
        const label =
          ent.labels?.en?.value ||
          ent.labels?.mul?.value ||
          (Object.values(ent.labels || {})[0] as any)?.value ||
          id;
        const iso2 = ent.claims?.P297?.[0]?.mainsnak?.datavalue?.value;
        const entry = { label, iso2: typeof iso2 === 'string' ? iso2.toUpperCase() : undefined };
        entityLabelCache.set(id, entry);
        result.set(id, entry);
      }
    } catch {
      // ignore resolution batch failure
    }
  }

  return result;
}

async function searchWikidata(
  query: string,
  page: number,
  typeFilter: 'all' | 'movie' | 'tv'
): Promise<{ items: ExternalMetadataResult[]; hasMore: boolean; warning?: string }> {
  if (isProviderInCooldown('wikidata')) {
    return { items: [], hasMore: false, warning: 'Wikidata rate limit active; please wait a few seconds before searching again.' };
  }

  const pageSize = 12;
  const offset = (page - 1) * pageSize;

  try {
    const p31Clause =
      typeFilter === 'tv'
        ? 'haswbstatement:P31=Q5398426|P31=Q1259759|P31=Q63952888|P31=Q526877|P31=Q15416|P31=Q1107'
        : typeFilter === 'movie'
          ? 'haswbstatement:P31=Q11424|P31=Q202866|P31=Q20650540|P31=Q29168811|P31=Q506240|P31=Q93204|P31=Q24862'
          : 'haswbstatement:P31=Q11424|P31=Q5398426|P31=Q202866|P31=Q20650540|P31=Q29168811|P31=Q1107|P31=Q506240|P31=Q63952888|P31=Q1259759|P31=Q526877|P31=Q93204|P31=Q24862';

    const srUrl = `https://www.wikidata.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(
      `${query} ${p31Clause}`
    )}&srlimit=${pageSize}&sroffset=${offset}&format=json`;

    const wbPromises: Promise<Response>[] = [fetch(srUrl, { headers: WIKIMEDIA_HEADERS })];
    if (page === 1) {
      const wbUrl = `https://www.wikidata.org/w/api.php?action=wbsearchentities&search=${encodeURIComponent(
        query
      )}&language=en&limit=12&format=json`;
      wbPromises.push(fetch(wbUrl, { headers: WIKIMEDIA_HEADERS }));
    }

    const responses = await Promise.all(wbPromises);
    if (responses.some(r => r.status === 429)) {
      setProviderCooldown('wikidata', 25);
      return { items: [], hasMore: false, warning: 'Wikidata rate limit reached. Retrying shortly.' };
    }

    const srJson = responses[0].ok ? await responses[0].json() : { query: { search: [] } };
    const wbJson = responses[1]?.ok ? await responses[1].json() : { search: [] };

    const totalHits = srJson.query?.searchinfo?.totalhits || 0;
    const candidateIds: string[] = [];
    const seen = new Set<string>();

    for (const s of wbJson.search || []) {
      if (s?.id && !seen.has(s.id)) {
        seen.add(s.id);
        candidateIds.push(s.id);
      }
    }
    for (const s of srJson.query?.search || []) {
      if (s?.title && !seen.has(s.title)) {
        seen.add(s.title);
        candidateIds.push(s.title);
      }
    }

    if (candidateIds.length === 0) {
      return { items: [], hasMore: false };
    }

    const entUrl = `https://www.wikidata.org/w/api.php?action=wbgetentities&ids=${candidateIds
      .slice(0, 22)
      .join('|')}&props=labels|descriptions|claims|sitelinks&languages=en|mul|en-gb|hi|ur|ko|ja|fr|es|tr|zh|ar|ta|te|pt|de|it&languagefallback=1&format=json`;
    const entResp = await fetch(entUrl, { headers: WIKIMEDIA_HEADERS });
    if (entResp.status === 429) {
      setProviderCooldown('wikidata', 25);
      return { items: [], hasMore: false, warning: 'Wikidata rate limit reached. Please try again in a moment.' };
    }
    if (!entResp.ok) return { items: [], hasMore: false };

    const entJson = await entResp.json();
    const rawEntities: Array<{ id: string; entity: any; sitelinksCount: number; isTv: boolean; exactMatchScore: number }> = [];
    const idsToResolve: string[] = [];
    const qLower = query.trim().toLowerCase();

    for (const id of candidateIds.slice(0, 22)) {
      const entity = entJson.entities?.[id];
      if (!entity || entity.missing !== undefined) continue;

      const p31Ids: string[] = (entity.claims?.P31 || [])
        .map((c: any) => c.mainsnak?.datavalue?.value?.id)
        .filter(Boolean);
      if (!p31Ids.some(t => FILM_ENTITY_TYPES.has(t))) continue;
      if (p31Ids.includes('Q21191270')) continue; // exclude individual TV episodes

      const isTv = p31Ids.some(t => TV_ENTITY_TYPES.has(t));
      if (typeFilter === 'movie' && isTv) continue;
      if (typeFilter === 'tv' && !isTv) continue;

      const label =
        entity.labels?.en?.value ||
        entity.labels?.mul?.value ||
        (Object.values(entity.labels || {})[0] as any)?.value ||
        '';
      if (!label) continue;

      const sitelinksCount = Object.keys(entity.sitelinks || {}).length;
      const lowerLabel = label.toLowerCase();
      const exactMatchScore =
        lowerLabel === qLower ? 2000 : lowerLabel.startsWith(qLower) ? 500 : 0;

      rawEntities.push({ id, entity, sitelinksCount, isTv, exactMatchScore });

      for (const c of (entity.claims?.P495 || []).slice(0, 2)) {
        const refId = c.mainsnak?.datavalue?.value?.id;
        if (refId) idsToResolve.push(refId);
      }
      for (const c of (entity.claims?.P364 || []).slice(0, 2)) {
        const refId = c.mainsnak?.datavalue?.value?.id;
        if (refId) idsToResolve.push(refId);
      }
      for (const c of (entity.claims?.P136 || []).slice(0, 4)) {
        const refId = c.mainsnak?.datavalue?.value?.id;
        if (refId) idsToResolve.push(refId);
      }
    }

    rawEntities.sort((a, b) => (b.exactMatchScore + b.sitelinksCount) - (a.exactMatchScore + a.sitelinksCount));
    const resolvedMap = await resolveWikidataEntities(idsToResolve);

    const items: ExternalMetadataResult[] = rawEntities.slice(0, pageSize).map(({ id, entity, isTv }) => {
      const title =
        entity.labels?.en?.value ||
        entity.labels?.mul?.value ||
        (Object.values(entity.labels || {})[0] as any)?.value ||
        id;

      const origTitleClaim = entity.claims?.P1476?.[0]?.mainsnak?.datavalue?.value?.text;
      const desc = entity.descriptions?.en?.value || (Object.values(entity.descriptions || {})[0] as any)?.value || '';
      const dateRaw =
        entity.claims?.P577?.[0]?.mainsnak?.datavalue?.value?.time ||
        entity.claims?.P580?.[0]?.mainsnak?.datavalue?.value?.time;
      const { releaseDate, releaseYear } = parseWikidataDate(dateRaw);

      const countryId = entity.claims?.P495?.[0]?.mainsnak?.datavalue?.value?.id;
      const countryResolved = countryId ? resolvedMap.get(countryId) : undefined;

      const langId = entity.claims?.P364?.[0]?.mainsnak?.datavalue?.value?.id;
      const langResolved = langId ? resolvedMap.get(langId) : undefined;

      const genres = (entity.claims?.P136 || [])
        .slice(0, 4)
        .map((c: any) => resolvedMap.get(c.mainsnak?.datavalue?.value?.id)?.label)
        .filter((g: unknown): g is string => Boolean(g));

      const posterFilename =
        entity.claims?.P3383?.[0]?.mainsnak?.datavalue?.value ||
        entity.claims?.P18?.[0]?.mainsnak?.datavalue?.value;
      const posterUrl = commonsFilenameToUrl(posterFilename, 500);

      const enwikiTitle = entity.sitelinks?.enwiki?.title;
      const permalink = enwikiTitle
        ? `https://en.wikipedia.org/wiki/${encodeURIComponent(enwikiTitle.replace(/\s+/g, '_'))}`
        : `https://www.wikidata.org/wiki/${id}`;

      return {
        id: `wd_${id}`,
        provider: 'wikidata',
        sourceId: id,
        title,
        originalTitle: typeof origTitleClaim === 'string' && origTitleClaim !== title ? origTitleClaim : undefined,
        type: isTv ? 'tv' : 'movie',
        releaseDate,
        releaseYear,
        synopsis: desc,
        posterUrl,
        backdropUrl: posterFilename ? commonsFilenameToUrl(posterFilename, 1000) : '',
        language: langResolved?.label || '',
        genres,
        rating: null,
        countryOfOrigin: countryResolved?.iso2,
        countryName: countryResolved?.label,
        license: 'CC0 1.0 (Wikidata) / CC BY-SA 4.0 (Wikipedia)',
        attribution: 'Metadata via Wikidata (CC0 1.0) & Wikimedia',
        permalink,
      };
    });

    return {
      items,
      hasMore: offset + pageSize < totalHits,
    };
  } catch (err) {
    console.warn('Wikidata search failed:', err);
    return { items: [], hasMore: false, warning: 'Unable to reach Wikidata at this moment.' };
  }
}

async function searchTvmaze(
  query: string,
  page: number,
  typeFilter: 'all' | 'movie' | 'tv'
): Promise<{ items: ExternalMetadataResult[]; hasMore: boolean; warning?: string }> {
  if (typeFilter === 'movie') return { items: [], hasMore: false };
  if (isProviderInCooldown('tvmaze')) {
    return { items: [], hasMore: false, warning: 'TVmaze rate limit active; please wait a moment.' };
  }

  try {
    const res = await fetch(`https://api.tvmaze.com/search/shows?q=${encodeURIComponent(query)}`, {
      headers: { Accept: 'application/json' },
    });
    if (res.status === 429) {
      setProviderCooldown('tvmaze', 15);
      return { items: [], hasMore: false, warning: 'TVmaze rate limit reached. Showing results from other sources.' };
    }
    if (!res.ok) return { items: [], hasMore: false };

    const raw = await res.json();
    const pageSize = 8;
    const start = (page - 1) * pageSize;
    const slice = Array.isArray(raw) ? raw.slice(start, start + pageSize) : [];

    const items: ExternalMetadataResult[] = [];
    for (const entry of slice) {
      const show = entry?.show;
      if (!show || !show.id || !show.name) continue;
      const year = show.premiered ? parseInt(String(show.premiered).slice(0, 4), 10) : null;
      const country = show.network?.country || show.webChannel?.country;
      const poster = show.image?.original || show.image?.medium || '';

      items.push({
        id: `tvm_${show.id}`,
        provider: 'tvmaze',
        sourceId: String(show.id),
        title: show.name,
        type: 'tv',
        releaseDate: show.premiered || undefined,
        releaseYear: Number.isNaN(year as number) ? null : year,
        synopsis: stripHtmlTags(show.summary),
        posterUrl: poster,
        backdropUrl: poster,
        language: show.language || '',
        genres: Array.isArray(show.genres) ? show.genres : [],
        rating: typeof show.rating?.average === 'number' ? show.rating.average : null,
        countryOfOrigin: country?.code ? String(country.code).toUpperCase() : undefined,
        countryName: country?.name || undefined,
        runtimeMinutes: show.averageRuntime || show.runtime || null,
        network: show.network?.name || show.webChannel?.name || undefined,
        license: 'CC BY-SA 4.0',
        attribution: 'Data & poster provided by TVmaze (CC BY-SA 4.0)',
        permalink: show.url || `https://www.tvmaze.com/shows/${show.id}`,
      });
    }

    return {
      items,
      hasMore: Array.isArray(raw) && start + pageSize < raw.length,
    };
  } catch (err) {
    console.warn('TVmaze search failed:', err);
    return { items: [], hasMore: false };
  }
}

async function searchArchiveOrg(
  query: string,
  page: number,
  typeFilter: 'all' | 'movie' | 'tv'
): Promise<{ items: ExternalMetadataResult[]; hasMore: boolean }> {
  if (typeFilter === 'tv') return { items: [], hasMore: false };
  if (isProviderInCooldown('archive_org')) return { items: [], hasMore: false };

  try {
    const rows = 5;
    const url = `https://archive.org/advancedsearch.php?q=title:(${encodeURIComponent(
      query
    )})+AND+mediatype:(movies)&fl[]=identifier,title,description,year,language&sort[]=downloads+desc&rows=${rows}&page=${page}&output=json`;
    const res = await fetch(url, { headers: { Accept: 'application/json' } });
    if (!res.ok) return { items: [], hasMore: false };
    const json = await res.json();
    const docs = json.response?.docs || [];
    const numFound = json.response?.numFound || 0;

    const items: ExternalMetadataResult[] = docs
      .filter((d: any) => d?.identifier && d?.title)
      .map((d: any) => {
        const parsedYear = d.year ? parseInt(String(d.year), 10) : NaN;
        const langVal = Array.isArray(d.language) ? d.language[0] : d.language;
        return {
          id: `ia_${d.identifier}`,
          provider: 'archive_org' as const,
          sourceId: d.identifier,
          title: d.title,
          type: 'movie' as const,
          releaseDate: !Number.isNaN(parsedYear) ? String(parsedYear) : undefined,
          releaseYear: !Number.isNaN(parsedYear) ? parsedYear : null,
          synopsis: stripHtmlTags(typeof d.description === 'string' ? d.description.slice(0, 600) : ''),
          posterUrl: `https://archive.org/services/img/${encodeURIComponent(d.identifier)}`,
          backdropUrl: '',
          language: typeof langVal === 'string' ? langVal : '',
          genres: ['Classic', 'Public Domain'],
          rating: null,
          license: 'Public Domain / Open Access',
          attribution: 'Metadata & thumbnail via Internet Archive (archive.org)',
          permalink: `https://archive.org/details/${d.identifier}`,
        };
      });

    return {
      items,
      hasMore: page * rows < numFound,
    };
  } catch {
    return { items: [], hasMore: false };
  }
}

async function searchCommercialTmdbIfApproved(
  query: string,
  page: number,
  typeFilter: 'all' | 'movie' | 'tv'
): Promise<{ items: ExternalMetadataResult[]; hasMore: boolean; warning?: string }> {
  const apiKey = (process.env.TMDB_API_KEY || '').trim();
  const bearer = (process.env.TMDB_READ_ACCESS_TOKEN || '').trim();
  const commercialApproved = process.env.TMDB_COMMERCIAL_LICENSED === 'true';

  if ((!apiKey && !bearer) || !commercialApproved) {
    return { items: [], hasMore: false };
  }
  if (isProviderInCooldown('tmdb')) {
    return { items: [], hasMore: false, warning: 'TMDB rate limit reached.' };
  }

  try {
    const endpoint =
      typeFilter === 'movie'
        ? 'search/movie'
        : typeFilter === 'tv'
          ? 'search/tv'
          : 'search/multi';
    const url = new URL(`https://api.themoviedb.org/3/${endpoint}`);
    url.searchParams.set('query', query);
    url.searchParams.set('page', String(page));
    url.searchParams.set('include_adult', 'false');
    if (!bearer && apiKey) {
      url.searchParams.set('api_key', apiKey);
    }

    const res = await fetch(url.toString(), {
      headers: bearer ? { Accept: 'application/json', Authorization: `Bearer ${bearer}` } : { Accept: 'application/json' },
    });

    if (res.status === 429) {
      setProviderCooldown('tmdb', 20);
      return { items: [], hasMore: false, warning: 'TMDB rate limit reached.' };
    }
    if (!res.ok) return { items: [], hasMore: false };

    const json = await res.json();
    const results = (json.results || []).filter(
      (r: any) => r && (typeFilter !== 'all' || r.media_type === 'movie' || r.media_type === 'tv')
    );

    const items: ExternalMetadataResult[] = results.map((r: any) => {
      const mediaType: 'movie' | 'tv' =
        typeFilter === 'tv' ? 'tv' : typeFilter === 'movie' ? 'movie' : r.media_type === 'tv' ? 'tv' : 'movie';
      const title = r.title || r.name || 'Untitled';
      const origTitle = r.original_title || r.original_name;
      const dateStr = r.release_date || r.first_air_date;
      const year = dateStr ? parseInt(String(dateStr).slice(0, 4), 10) : NaN;

      return {
        id: `tmdb_${mediaType}_${r.id}`,
        provider: 'tmdb',
        sourceId: `${mediaType}:${r.id}`,
        title,
        originalTitle: origTitle && origTitle !== title ? origTitle : undefined,
        type: mediaType,
        releaseDate: dateStr || undefined,
        releaseYear: !Number.isNaN(year) ? year : null,
        synopsis: r.overview || '',
        posterUrl: r.poster_path ? `https://image.tmdb.org/t/p/w500${r.poster_path}` : '',
        backdropUrl: r.backdrop_path ? `https://image.tmdb.org/t/p/w1280${r.backdrop_path}` : '',
        language: r.original_language ? String(r.original_language).toUpperCase() : '',
        genres: [],
        rating: typeof r.vote_average === 'number' && r.vote_average > 0 ? Number(r.vote_average.toFixed(1)) : null,
        countryOfOrigin: Array.isArray(r.origin_country) && r.origin_country[0] ? r.origin_country[0] : undefined,
        license: 'TMDB Commercial API License',
        attribution: 'Data & posters provided by TMDB',
        permalink: `https://www.themoviedb.org/${mediaType}/${r.id}`,
      };
    });

    return {
      items,
      hasMore: page < (json.total_pages || 1),
    };
  } catch (err) {
    console.warn('TMDB search failed:', err);
    return { items: [], hasMore: false };
  }
}

export async function searchExternalMetadata(
  query: string,
  page = 1,
  typeFilter: 'all' | 'movie' | 'tv' = 'all'
): Promise<MetadataSearchResponse> {
  const cleanQuery = (query || '').trim();
  const safePage = Math.max(1, Math.floor(page) || 1);
  const providers = getMetadataProviderStatuses();

  if (!cleanQuery) {
    return { results: [], page: safePage, hasMore: false, providers, warnings: [] };
  }

  const cacheKey = `${cleanQuery.toLowerCase()}::p${safePage}::${typeFilter}`;
  const cached = searchCache.get(cacheKey);
  if (cached && Date.now() < cached.expiresAt) {
    return { ...cached.data, providers };
  }

  const [tmdbRes, tvmazeRes, wikiRes, archiveRes] = await Promise.all([
    searchCommercialTmdbIfApproved(cleanQuery, safePage, typeFilter),
    searchTvmaze(cleanQuery, safePage, typeFilter),
    searchWikidata(cleanQuery, safePage, typeFilter),
    safePage === 1 ? searchArchiveOrg(cleanQuery, safePage, typeFilter) : Promise.resolve({ items: [], hasMore: false }),
  ]);

  const warnings: string[] = [];
  if (tmdbRes.warning) warnings.push(tmdbRes.warning);
  if (tvmazeRes.warning) warnings.push(tvmazeRes.warning);
  if (wikiRes.warning) warnings.push(wikiRes.warning);

  // Merge keeping real provider data intact and deduplicating only identical source entries
  const combined: ExternalMetadataResult[] = [];
  const seenProviderIds = new Set<string>();
  const seenTitleYearType = new Set<string>();

  const pushUnique = (list: ExternalMetadataResult[]) => {
    for (const item of list) {
      if (seenProviderIds.has(item.id)) continue;
      // If another provider already returned the exact same title+year+type WITH a poster, prefer the one with a poster
      const key = `${item.title.toLowerCase().trim()}_${item.releaseYear || 'ny'}_${item.type}`;
      if (seenTitleYearType.has(key) && !item.posterUrl) continue;
      seenProviderIds.add(item.id);
      seenTitleYearType.add(key);
      combined.push(item);
    }
  };

  // Priority order: Licensed TMDB (if enabled) -> TVmaze (has TV posters) -> Wikidata (movies & series) -> Archive.org
  pushUnique(tmdbRes.items);
  pushUnique(tvmazeRes.items);
  pushUnique(wikiRes.items);
  pushUnique(archiveRes.items);

  const response: MetadataSearchResponse = {
    results: combined,
    page: safePage,
    hasMore: Boolean(tmdbRes.hasMore || tvmazeRes.hasMore || wikiRes.hasMore || archiveRes.hasMore),
    providers,
    warnings,
  };

  if (combined.length > 0 && warnings.length === 0) {
    searchCache.set(cacheKey, { expiresAt: Date.now() + SEARCH_CACHE_TTL_MS, data: response });
  }

  return response;
}

async function fetchWikipediaSummary(wikiSite: string, pageTitle: string): Promise<string> {
  try {
    const langSubdomain = wikiSite.replace(/wiki$/, '');
    if (!/^[a-z-]{2,10}$/i.test(langSubdomain)) return '';
    const url = `https://${langSubdomain}.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(
      pageTitle.replace(/\s+/g, '_')
    )}`;
    const res = await fetch(url, { headers: WIKIMEDIA_HEADERS });
    if (!res.ok) return '';
    const json = await res.json();
    return typeof json.extract === 'string' ? json.extract.trim() : '';
  } catch {
    return '';
  }
}

export async function fetchExternalMetadataDetails(id: string): Promise<ExternalMetadataResult | null> {
  if (!id || typeof id !== 'string') return null;

  const cached = detailsCache.get(id);
  if (cached && Date.now() < cached.expiresAt) {
    return cached.data;
  }

  // 1. TVmaze Show Details
  if (id.startsWith('tvm_')) {
    const showId = id.slice(4);
    try {
      const res = await fetch(`https://api.tvmaze.com/shows/${encodeURIComponent(showId)}?embed[]=seasons&embed[]=cast`, {
        headers: { Accept: 'application/json' },
      });
      if (!res.ok) return null;
      const show = await res.json();
      const year = show.premiered ? parseInt(String(show.premiered).slice(0, 4), 10) : null;
      const country = show.network?.country || show.webChannel?.country;
      const poster = show.image?.original || show.image?.medium || '';
      const cast: ExternalCastMember[] = (show._embedded?.cast || [])
        .slice(0, 12)
        .map((c: any) => ({
          name: c.person?.name || '',
          role: c.character?.name || 'Cast',
          avatar: c.person?.image?.medium || c.person?.image?.original || '',
        }))
        .filter((c: ExternalCastMember) => Boolean(c.name));

      const detail: ExternalMetadataResult = {
        id,
        provider: 'tvmaze',
        sourceId: String(show.id),
        title: show.name,
        type: 'tv',
        releaseDate: show.premiered || undefined,
        releaseYear: Number.isNaN(year as number) ? null : year,
        synopsis: stripHtmlTags(show.summary),
        posterUrl: poster,
        backdropUrl: poster,
        language: show.language || '',
        genres: Array.isArray(show.genres) ? show.genres : [],
        rating: typeof show.rating?.average === 'number' ? show.rating.average : null,
        countryOfOrigin: country?.code ? String(country.code).toUpperCase() : undefined,
        countryName: country?.name || undefined,
        runtimeMinutes: show.averageRuntime || show.runtime || null,
        cast,
        network: show.network?.name || show.webChannel?.name || undefined,
        seasonsCount: Array.isArray(show._embedded?.seasons) ? show._embedded.seasons.length : undefined,
        license: 'CC BY-SA 4.0',
        attribution: 'Data & poster provided by TVmaze (CC BY-SA 4.0)',
        permalink: show.url || `https://www.tvmaze.com/shows/${show.id}`,
      };
      detailsCache.set(id, { expiresAt: Date.now() + DETAILS_CACHE_TTL_MS, data: detail });
      return detail;
    } catch {
      return null;
    }
  }

  // 2. Wikidata + Wikipedia Summary Details
  if (id.startsWith('wd_')) {
    const qId = id.slice(3);
    try {
      const url = `https://www.wikidata.org/w/api.php?action=wbgetentities&ids=${encodeURIComponent(
        qId
      )}&props=labels|descriptions|claims|sitelinks&languages=en|mul|en-gb|hi|ur|ko|ja|fr|es|tr|zh|ar|ta|te|pt|de|it&languagefallback=1&format=json`;
      const res = await fetch(url, { headers: WIKIMEDIA_HEADERS });
      if (!res.ok) return null;
      const json = await res.json();
      const entity = json.entities?.[qId];
      if (!entity || entity.missing !== undefined) return null;

      const p31Ids: string[] = (entity.claims?.P31 || [])
        .map((c: any) => c.mainsnak?.datavalue?.value?.id)
        .filter(Boolean);
      const isTv = p31Ids.some(t => TV_ENTITY_TYPES.has(t));

      const title =
        entity.labels?.en?.value ||
        entity.labels?.mul?.value ||
        (Object.values(entity.labels || {})[0] as any)?.value ||
        qId;
      const origTitle = entity.claims?.P1476?.[0]?.mainsnak?.datavalue?.value?.text;

      const dateRaw =
        entity.claims?.P577?.[0]?.mainsnak?.datavalue?.value?.time ||
        entity.claims?.P580?.[0]?.mainsnak?.datavalue?.value?.time;
      const { releaseDate, releaseYear } = parseWikidataDate(dateRaw);

      const idsToResolve: string[] = [];
      const pushIds = (prop: string, limit: number) => {
        for (const c of (entity.claims?.[prop] || []).slice(0, limit)) {
          const valId = c.mainsnak?.datavalue?.value?.id;
          if (valId) idsToResolve.push(valId);
        }
      };
      pushIds('P495', 3); // country of origin
      pushIds('P364', 3); // original language
      pushIds('P136', 6); // genres
      pushIds('P57', 2); // director
      pushIds('P161', 10); // cast members

      const resolved = await resolveWikidataEntities(idsToResolve);

      const countryId = entity.claims?.P495?.[0]?.mainsnak?.datavalue?.value?.id;
      const countryEntry = countryId ? resolved.get(countryId) : undefined;
      const langId = entity.claims?.P364?.[0]?.mainsnak?.datavalue?.value?.id;
      const langEntry = langId ? resolved.get(langId) : undefined;
      const genres = (entity.claims?.P136 || [])
        .slice(0, 6)
        .map((c: any) => resolved.get(c.mainsnak?.datavalue?.value?.id)?.label)
        .filter((g: unknown): g is string => Boolean(g));
      const directorId = entity.claims?.P57?.[0]?.mainsnak?.datavalue?.value?.id;
      const directorName = directorId ? resolved.get(directorId)?.label : undefined;
      const cast: ExternalCastMember[] = (entity.claims?.P161 || [])
        .slice(0, 10)
        .map((c: any) => {
          const name = resolved.get(c.mainsnak?.datavalue?.value?.id)?.label;
          return name ? { name, role: 'Cast' } : null;
        })
        .filter((x: ExternalCastMember | null): x is ExternalCastMember => Boolean(x));

      const runtimeAmount = entity.claims?.P2047?.[0]?.mainsnak?.datavalue?.value?.amount;
      const runtimeMinutes = runtimeAmount ? Math.round(Math.abs(parseFloat(runtimeAmount))) : null;

      const posterFilename =
        entity.claims?.P3383?.[0]?.mainsnak?.datavalue?.value ||
        entity.claims?.P18?.[0]?.mainsnak?.datavalue?.value;
      const posterUrl = commonsFilenameToUrl(posterFilename, 500);

      // Fetch genuine overview from Wikipedia REST Summary API (CC BY-SA 4.0)
      let wikiSummary = '';
      const enwikiTitle = entity.sitelinks?.enwiki?.title;
      if (enwikiTitle) {
        wikiSummary = await fetchWikipediaSummary('enwiki', enwikiTitle);
      } else {
        const firstWikiKey = Object.keys(entity.sitelinks || {}).find(k => k.endsWith('wiki') && k !== 'commonswiki');
        if (firstWikiKey) {
          wikiSummary = await fetchWikipediaSummary(firstWikiKey, entity.sitelinks[firstWikiKey].title);
        }
      }

      const shortDesc = entity.descriptions?.en?.value || '';
      const synopsis = wikiSummary || shortDesc;

      const detail: ExternalMetadataResult = {
        id,
        provider: 'wikidata',
        sourceId: qId,
        title,
        originalTitle: typeof origTitle === 'string' && origTitle !== title ? origTitle : undefined,
        type: isTv ? 'tv' : 'movie',
        releaseDate,
        releaseYear,
        synopsis,
        posterUrl,
        backdropUrl: posterFilename ? commonsFilenameToUrl(posterFilename, 1000) : '',
        language: langEntry?.label || '',
        genres,
        rating: null,
        countryOfOrigin: countryEntry?.iso2,
        countryName: countryEntry?.label,
        director: directorName,
        runtimeMinutes: runtimeMinutes && !Number.isNaN(runtimeMinutes) ? runtimeMinutes : null,
        cast,
        license: 'CC0 1.0 (Wikidata) / CC BY-SA 4.0 (Wikipedia)',
        attribution: 'Metadata via Wikidata (CC0 1.0) & Wikipedia (CC BY-SA 4.0)',
        permalink: enwikiTitle
          ? `https://en.wikipedia.org/wiki/${encodeURIComponent(enwikiTitle.replace(/\s+/g, '_'))}`
          : `https://www.wikidata.org/wiki/${qId}`,
      };
      detailsCache.set(id, { expiresAt: Date.now() + DETAILS_CACHE_TTL_MS, data: detail });
      return detail;
    } catch {
      return null;
    }
  }

  // 3. Internet Archive Details
  if (id.startsWith('ia_')) {
    const identifier = id.slice(3);
    try {
      const res = await fetch(`https://archive.org/metadata/${encodeURIComponent(identifier)}`);
      if (!res.ok) return null;
      const json = await res.json();
      const meta = json.metadata || {};
      const parsedYear = meta.year ? parseInt(String(meta.year), 10) : NaN;
      const rawDesc = Array.isArray(meta.description) ? meta.description[0] : meta.description;
      const langVal = Array.isArray(meta.language) ? meta.language[0] : meta.language;
      const detail: ExternalMetadataResult = {
        id,
        provider: 'archive_org',
        sourceId: identifier,
        title: Array.isArray(meta.title) ? meta.title[0] : meta.title || identifier,
        type: 'movie',
        releaseDate: meta.date || (!Number.isNaN(parsedYear) ? String(parsedYear) : undefined),
        releaseYear: !Number.isNaN(parsedYear) ? parsedYear : null,
        synopsis: stripHtmlTags(rawDesc),
        posterUrl: `https://archive.org/services/img/${encodeURIComponent(identifier)}`,
        backdropUrl: '',
        language: typeof langVal === 'string' ? langVal : '',
        genres: ['Classic', 'Public Domain'],
        rating: null,
        director: Array.isArray(meta.director) ? meta.director[0] : meta.director,
        license: 'Public Domain / Open Access',
        attribution: 'Metadata & thumbnail via Internet Archive (archive.org)',
        permalink: `https://archive.org/details/${identifier}`,
      };
      detailsCache.set(id, { expiresAt: Date.now() + DETAILS_CACHE_TTL_MS, data: detail });
      return detail;
    } catch {
      return null;
    }
  }

  // 4. Commercial TMDB Details (only when TMDB_API_KEY + TMDB_COMMERCIAL_LICENSED=true)
  if (id.startsWith('tmdb_')) {
    const apiKey = (process.env.TMDB_API_KEY || '').trim();
    const bearer = (process.env.TMDB_READ_ACCESS_TOKEN || '').trim();
    if ((!apiKey && !bearer) || process.env.TMDB_COMMERCIAL_LICENSED !== 'true') {
      return null;
    }
    const parts = id.split('_'); // tmdb_movie_123
    const mediaType = parts[1] === 'tv' ? 'tv' : 'movie';
    const rawId = parts.slice(2).join('_');
    try {
      const url = new URL(`https://api.themoviedb.org/3/${mediaType}/${encodeURIComponent(rawId)}`);
      url.searchParams.set('append_to_response', 'credits');
      if (!bearer && apiKey) url.searchParams.set('api_key', apiKey);
      const res = await fetch(url.toString(), {
        headers: bearer ? { Accept: 'application/json', Authorization: `Bearer ${bearer}` } : { Accept: 'application/json' },
      });
      if (!res.ok) return null;
      const d = await res.json();
      const dateStr = d.release_date || d.first_air_date;
      const year = dateStr ? parseInt(String(dateStr).slice(0, 4), 10) : NaN;
      const director = (d.credits?.crew || []).find((c: any) => c.job === 'Director')?.name;
      const cast: ExternalCastMember[] = (d.credits?.cast || []).slice(0, 10).map((c: any) => ({
        name: c.name,
        role: c.character || 'Cast',
        avatar: c.profile_path ? `https://image.tmdb.org/t/p/w185${c.profile_path}` : '',
      }));

      const detail: ExternalMetadataResult = {
        id,
        provider: 'tmdb',
        sourceId: `${mediaType}:${rawId}`,
        title: d.title || d.name,
        originalTitle:
          (d.original_title || d.original_name) !== (d.title || d.name)
            ? d.original_title || d.original_name
            : undefined,
        type: mediaType,
        releaseDate: dateStr || undefined,
        releaseYear: !Number.isNaN(year) ? year : null,
        synopsis: d.overview || '',
        posterUrl: d.poster_path ? `https://image.tmdb.org/t/p/w500${d.poster_path}` : '',
        backdropUrl: d.backdrop_path ? `https://image.tmdb.org/t/p/w1280${d.backdrop_path}` : '',
        language: d.spoken_languages?.[0]?.english_name || d.original_language?.toUpperCase() || '',
        genres: (d.genres || []).map((g: any) => g.name).filter(Boolean),
        rating: typeof d.vote_average === 'number' && d.vote_average > 0 ? Number(d.vote_average.toFixed(1)) : null,
        countryOfOrigin: d.production_countries?.[0]?.iso_3166_1 || d.origin_country?.[0],
        countryName: d.production_countries?.[0]?.name,
        director,
        runtimeMinutes: d.runtime || d.episode_run_time?.[0] || null,
        cast,
        seasonsCount: d.number_of_seasons,
        license: 'TMDB Commercial API License',
        attribution: 'Data & posters provided by TMDB',
        permalink: `https://www.themoviedb.org/${mediaType}/${rawId}`,
      };
      detailsCache.set(id, { expiresAt: Date.now() + DETAILS_CACHE_TTL_MS, data: detail });
      return detail;
    } catch {
      return null;
    }
  }

  return null;
}
