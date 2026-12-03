import { MovieItem } from '../types/movie';

export type SortOption =
  | 'relevance'
  | 'recent'
  | 'newest'
  | 'oldest'
  | 'rating'
  | 'alpha_asc'
  | 'alpha_desc';

export interface SearchFilterOptions {
  query?: string;
  genre?: string;
  year?: string;
  language?: string;
  contentType?: 'all' | 'movie' | 'tv';
  rating?: string;
  featuredOnly?: boolean;
  trendingOnly?: boolean;
  sortBy?: SortOption;
}

export interface SearchExecutionResult {
  items: MovieItem[];
  totalCount: number;
  usedFuzzy: boolean;
  hasMore: boolean;
  error?: string;
}

export function isPublishedContent(item: MovieItem): boolean {
  return (
    item.status !== 'draft' &&
    item.status !== 'archived' &&
    item.publishingStatus !== 'draft' &&
    item.publishingStatus !== 'archived'
  );
}

/**
 * Normalizes strings for accent-insensitive, case-insensitive comparison.
 */
export function normalizeSearchText(value: string): string {
  return (value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/['’`]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

export function tokenizeQuery(query: string): string[] {
  const norm = normalizeSearchText(query);
  if (!norm) return [];
  return Array.from(new Set(norm.split(/\s+/).filter(Boolean)));
}

/**
 * Builds deduplicated normalized keywords for Firestore indexing and search.
 */
export function buildSearchKeywords(movie: Partial<MovieItem>): string[] {
  const rawParts: string[] = [
    movie.title || '',
    movie.slug || '',
    ...(movie.aliases || []),
    ...(movie.genres || []),
    movie.language || '',
    movie.director || '',
    movie.releaseYear ? String(movie.releaseYear) : '',
    movie.releaseDate || '',
    movie.type === 'tv' ? 'tv series show' : 'movie film',
    ...(movie.cast || []).map(c => c.name)
  ];

  const tokens = new Set<string>();
  for (const part of rawParts) {
    const norm = normalizeSearchText(part);
    if (!norm) continue;
    tokens.add(norm);
    for (const word of norm.split(/\s+/)) {
      if (word.length >= 2) {
        tokens.add(word);
      }
    }
  }
  return Array.from(tokens).slice(0, 80);
}

/**
 * Bounded Damerau-Levenshtein edit distance with early abort.
 */
function boundedEditDistance(a: string, b: string, maxDist: number): number {
  if (a === b) return 0;
  const lenA = a.length;
  const lenB = b.length;
  if (Math.abs(lenA - lenB) > maxDist) return maxDist + 1;
  if (lenA === 0) return lenB;
  if (lenB === 0) return lenA;

  const dp: number[][] = Array.from({ length: lenA + 1 }, () =>
    new Array<number>(lenB + 1).fill(0)
  );

  for (let i = 0; i <= lenA; i++) dp[i][0] = i;
  for (let j = 0; j <= lenB; j++) dp[0][j] = j;

  for (let i = 1; i <= lenA; i++) {
    let rowMin = maxDist + 1;
    for (let j = 1; j <= lenB; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      let val = Math.min(
        dp[i - 1][j] + 1,
        dp[i][j - 1] + 1,
        dp[i - 1][j - 1] + cost
      );
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        val = Math.min(val, dp[i - 2][j - 2] + cost);
      }
      dp[i][j] = val;
      if (val < rowMin) rowMin = val;
    }
    if (rowMin > maxDist) return maxDist + 1;
  }

  return dp[lenA][lenB];
}

function isNumericToken(token: string): boolean {
  return /^\d+$/.test(token);
}

interface SearchableDocument {
  item: MovieItem;
  titleNorm: string;
  titleWords: string[];
  aliasesNorm: string[];
  aliasWords: string[];
  genresNorm: string[];
  genreWords: string[];
  yearStr: string;
  releaseDateNorm: string;
  languageNorm: string;
  directorNorm: string;
  directorWords: string[];
  castNorm: string[];
  castWords: string[];
  synopsisNorm: string;
  typeNorm: string;
  fuzzyPool: string[];
}

function prepareDocument(item: MovieItem): SearchableDocument {
  const titleNorm = normalizeSearchText(item.title || '');
  const titleWords = titleNorm ? titleNorm.split(/\s+/) : [];
  const aliasesNorm = (item.aliases || []).map(normalizeSearchText).filter(Boolean);
  const aliasWords = aliasesNorm.flatMap(a => a.split(/\s+/)).filter(Boolean);
  const genresNorm = (item.genres || []).map(normalizeSearchText).filter(Boolean);
  const genreWords = genresNorm.flatMap(g => g.split(/\s+/)).filter(Boolean);
  const yearStr = item.releaseYear ? String(item.releaseYear) : '';
  const releaseDateNorm = normalizeSearchText(item.releaseDate || '');
  const languageNorm = normalizeSearchText(item.language || '');
  const directorNorm = normalizeSearchText(item.director || '');
  const directorWords = directorNorm ? directorNorm.split(/\s+/) : [];
  const castNorm = (item.cast || []).map(c => normalizeSearchText(c.name)).filter(Boolean);
  const castWords = castNorm.flatMap(c => c.split(/\s+/)).filter(Boolean);
  const synopsisNorm = normalizeSearchText(`${item.synopsis || ''} ${item.tagline || ''}`);
  const typeNorm = item.type === 'tv' ? 'tv series show television' : 'movie film cinema';

  const fuzzyPool = Array.from(
    new Set([
      ...titleWords,
      ...aliasWords,
      ...genreWords,
      languageNorm,
      ...directorWords
    ].filter(w => w.length >= 4 && !isNumericToken(w)))
  );

  return {
    item,
    titleNorm,
    titleWords,
    aliasesNorm,
    aliasWords,
    genresNorm,
    genreWords,
    yearStr,
    releaseDateNorm,
    languageNorm,
    directorNorm,
    directorWords,
    castNorm,
    castWords,
    synopsisNorm,
    typeNorm,
    fuzzyPool
  };
}

interface MatchScoreResult {
  matched: boolean;
  score: number;
  usedFuzzy: boolean;
}

function evaluateToken(doc: SearchableDocument, token: string, allowFuzzy: boolean): MatchScoreResult {
  let score = 0;
  let directMatched = false;

  // 1. Title matching (highest relevance)
  if (doc.titleWords.includes(token)) {
    score += 120;
    directMatched = true;
  } else if (doc.titleWords.some(w => w.startsWith(token))) {
    score += 95;
    directMatched = true;
  } else if (doc.titleNorm.includes(token)) {
    score += 70;
    directMatched = true;
  }

  // 2. Aliases / Alternative titles
  if (doc.aliasWords.includes(token)) {
    score += 85;
    directMatched = true;
  } else if (doc.aliasesNorm.some(a => a.includes(token))) {
    score += 65;
    directMatched = true;
  }

  // 3. Genres
  if (doc.genreWords.includes(token) || doc.genresNorm.some(g => g === token)) {
    score += 60;
    directMatched = true;
  } else if (doc.genresNorm.some(g => g.includes(token))) {
    score += 45;
    directMatched = true;
  }

  // 4. Release Year / Release Date (strict exact/prefix for numeric tokens)
  if (isNumericToken(token)) {
    if (doc.yearStr === token || (token.length >= 4 && doc.releaseDateNorm.includes(token))) {
      score += 55;
      directMatched = true;
    } else if (token.length < 4 && doc.yearStr.startsWith(token)) {
      score += 35;
      directMatched = true;
    }
  }

  // 5. Language
  if (doc.languageNorm === token || (token.length >= 3 && doc.languageNorm.includes(token))) {
    score += 50;
    directMatched = true;
  }

  // 6. Director & Cast
  if (doc.directorWords.some(w => w.startsWith(token)) || doc.directorNorm.includes(token)) {
    score += 45;
    directMatched = true;
  }
  if (doc.castWords.some(w => w.startsWith(token)) || doc.castNorm.some(c => c.includes(token))) {
    score += 40;
    directMatched = true;
  }

  // 7. Content Type & Synopsis
  if (doc.typeNorm.split(' ').includes(token)) {
    score += 25;
    directMatched = true;
  }
  if (token.length >= 3 && doc.synopsisNorm.includes(token)) {
    score += 20;
    directMatched = true;
  }

  if (directMatched) {
    return { matched: true, score, usedFuzzy: false };
  }

  // 8. Bounded Typo Tolerance (non-numeric words >= 4 chars only)
  if (allowFuzzy && !isNumericToken(token) && token.length >= 4) {
    const maxDist = token.length >= 7 ? 2 : 1;
    let bestDist = maxDist + 1;

    for (const candidate of doc.fuzzyPool) {
      const dist = boundedEditDistance(token, candidate, maxDist);
      if (dist <= maxDist && dist < bestDist) {
        bestDist = dist;
      }
      if (bestDist === 1) break;
    }

    if (bestDist <= maxDist) {
      return { matched: true, score: bestDist === 1 ? 22 : 12, usedFuzzy: true };
    }
  }

  return { matched: false, score: 0, usedFuzzy: false };
}

function scoreDocumentAgainstQuery(
  doc: SearchableDocument,
  fullQueryNorm: string,
  tokens: string[],
  allowFuzzy: boolean
): MatchScoreResult {
  if (!fullQueryNorm || tokens.length === 0) {
    return { matched: true, score: 0, usedFuzzy: false };
  }

  let totalScore = 0;
  let usedFuzzy = false;

  // Phrase boost on full query
  if (doc.titleNorm === fullQueryNorm || doc.aliasesNorm.includes(fullQueryNorm)) {
    totalScore += 1000;
  } else if (doc.titleNorm.startsWith(fullQueryNorm)) {
    totalScore += 600;
  } else if (doc.titleNorm.includes(fullQueryNorm)) {
    totalScore += 320;
  } else if (doc.aliasesNorm.some(a => a.includes(fullQueryNorm))) {
    totalScore += 240;
  }

  // Multi-word AND: EVERY token in the search query must match across the item's fields
  for (const token of tokens) {
    const res = evaluateToken(doc, token, allowFuzzy);
    if (!res.matched) {
      return { matched: false, score: 0, usedFuzzy: false };
    }
    totalScore += res.score;
    if (res.usedFuzzy) usedFuzzy = true;
  }

  // Subtle tie-breakers
  totalScore += (doc.item.imdbRating || 0) * 1.2;
  totalScore += Math.min((doc.item.popularity || 0) / 1000, 10);
  if (doc.item.trending) totalScore += 4;

  return { matched: true, score: totalScore, usedFuzzy };
}

/**
 * Generates a lightweight deterministic signature for the current catalog state.
 * Whenever any movie is added, edited, deleted, published, or unpublished,
 * this signature changes and automatically invalidates cached search queries.
 */
export function computeCatalogSignature(items: MovieItem[]): string {
  if (items.length === 0) return 'empty';
  const parts = items
    .map(m =>
      [
        m.id,
        m.updatedAt || '',
        m.status || 'published',
        m.publishingStatus || 'published',
        m.title || '',
        m.releaseYear || '',
        (m.genres || []).join(','),
        (m.aliases || []).join(',')
      ].join(':')
    )
    .sort();
  return `${items.length}|${parts.join(';')}`;
}

interface CacheEntry {
  result: SearchExecutionResult;
}

const MAX_CACHE_ENTRIES = 40;
let cachedCatalogSig = '';
const queryCache = new Map<string, CacheEntry>();

export function clearSearchCache(): void {
  queryCache.clear();
  cachedCatalogSig = '';
}

function matchesStructuredFilters(item: MovieItem, options: SearchFilterOptions): boolean {
  const {
    genre = 'All',
    year = 'All',
    language = 'All',
    contentType = 'all',
    rating = 'All',
    featuredOnly = false,
    trendingOnly = false
  } = options;

  if (contentType !== 'all' && item.type !== contentType) {
    return false;
  }

  if (genre !== 'All') {
    const targetGenre = normalizeSearchText(genre);
    const hasGenre = (item.genres || []).some(g => normalizeSearchText(g) === targetGenre);
    if (!hasGenre) return false;
  }

  if (year !== 'All' && String(item.releaseYear || '') !== year) {
    return false;
  }

  if (language !== 'All') {
    const targetLang = normalizeSearchText(language);
    if (normalizeSearchText(item.language || '') !== targetLang) return false;
  }

  if (rating !== 'All' && item.rating !== rating) {
    return false;
  }

  if (featuredOnly && !item.featured && !item.heroFeatured) {
    return false;
  }

  if (trendingOnly && !item.trending) {
    return false;
  }

  return true;
}

function sortItemsWithOptionalScores(
  entries: Array<{ item: MovieItem; score: number }>,
  sortBy: SortOption,
  hasQuery: boolean
): MovieItem[] {
  const effectiveSort: SortOption =
    sortBy === 'relevance' || (hasQuery && sortBy === 'recent') ? 'relevance' : sortBy;

  return entries
    .sort((a, b) => {
      switch (effectiveSort) {
        case 'relevance': {
          if (b.score !== a.score) return b.score - a.score;
          const timeA = new Date(a.item.updatedAt || a.item.createdAt || 0).getTime();
          const timeB = new Date(b.item.updatedAt || b.item.createdAt || 0).getTime();
          return timeB - timeA;
        }
        case 'recent': {
          const timeA = new Date(a.item.createdAt || a.item.updatedAt || 0).getTime();
          const timeB = new Date(b.item.createdAt || b.item.updatedAt || 0).getTime();
          return timeB - timeA;
        }
        case 'newest': {
          if ((b.item.releaseYear || 0) !== (a.item.releaseYear || 0)) {
            return (b.item.releaseYear || 0) - (a.item.releaseYear || 0);
          }
          return (b.item.releaseDate || '').localeCompare(a.item.releaseDate || '');
        }
        case 'oldest': {
          if ((a.item.releaseYear || 0) !== (b.item.releaseYear || 0)) {
            return (a.item.releaseYear || 0) - (b.item.releaseYear || 0);
          }
          return (a.item.releaseDate || '').localeCompare(b.item.releaseDate || '');
        }
        case 'rating': {
          return (b.item.imdbRating || 0) - (a.item.imdbRating || 0);
        }
        case 'alpha_asc': {
          return (a.item.title || '').localeCompare(b.item.title || '');
        }
        case 'alpha_desc': {
          return (b.item.title || '').localeCompare(a.item.title || '');
        }
        default:
          return 0;
      }
    })
    .map(entry => entry.item);
}

/**
 * Synchronous multi-field permanent search engine for CINEVERSE.
 * Automatically operates over live Firestore catalog data without static arrays.
 */
export function searchCatalogDetailed(
  items: MovieItem[],
  options: SearchFilterOptions
): { items: MovieItem[]; usedFuzzy: boolean } {
  const { query = '', sortBy = query.trim() ? 'relevance' : 'recent' } = options;

  const fullQueryNorm = normalizeSearchText(query);
  const tokens = tokenizeQuery(query);
  const publishedCandidates = items
    .filter(isPublishedContent)
    .filter(item => matchesStructuredFilters(item, options));

  if (tokens.length === 0) {
    const sorted = sortItemsWithOptionalScores(
      publishedCandidates.map(item => ({ item, score: 0 })),
      sortBy === 'relevance' ? 'recent' : sortBy,
      false
    );
    return { items: sorted, usedFuzzy: false };
  }

  const preparedDocs = publishedCandidates.map(prepareDocument);

  // Pass 1: Direct exact/prefix/substring multi-word AND matching
  const directMatches: Array<{ item: MovieItem; score: number }> = [];
  for (const doc of preparedDocs) {
    const res = scoreDocumentAgainstQuery(doc, fullQueryNorm, tokens, false);
    if (res.matched) {
      directMatches.push({ item: doc.item, score: res.score });
    }
  }

  if (directMatches.length > 0) {
    return {
      items: sortItemsWithOptionalScores(directMatches, sortBy, true),
      usedFuzzy: false
    };
  }

  // Pass 2: Bounded typo tolerance fallback (only when Pass 1 finds 0 results)
  const fuzzyMatches: Array<{ item: MovieItem; score: number }> = [];
  for (const doc of preparedDocs) {
    const res = scoreDocumentAgainstQuery(doc, fullQueryNorm, tokens, true);
    if (res.matched) {
      fuzzyMatches.push({ item: doc.item, score: res.score });
    }
  }

  return {
    items: sortItemsWithOptionalScores(fuzzyMatches, sortBy, true),
    usedFuzzy: fuzzyMatches.length > 0
  };
}

/**
 * Backward-compatible synchronous helper used by views and discovery pages.
 */
export function filterAndSortContent(
  items: MovieItem[],
  options: SearchFilterOptions
): MovieItem[] {
  return searchCatalogDetailed(items, options).items;
}

/**
 * Cached, cancellable, paginated search execution for interactive SearchView.
 */
export async function executeSmartSearchAsync(params: {
  items: MovieItem[];
  options: SearchFilterOptions;
  page?: number;
  pageSize?: number;
  signal?: AbortSignal;
}): Promise<SearchExecutionResult> {
  const { items, options, page = 1, pageSize = 15, signal } = params;

  if (signal?.aborted) {
    throw new DOMException('Search aborted', 'AbortError');
  }

  const sig = computeCatalogSignature(items);
  if (sig !== cachedCatalogSig) {
    queryCache.clear();
    cachedCatalogSig = sig;
  }

  const cacheKey = JSON.stringify({
    q: normalizeSearchText(options.query || ''),
    g: options.genre || 'All',
    y: options.year || 'All',
    l: options.language || 'All',
    c: options.contentType || 'all',
    r: options.rating || 'All',
    f: Boolean(options.featuredOnly),
    t: Boolean(options.trendingOnly),
    s: options.sortBy || (options.query?.trim() ? 'relevance' : 'recent'),
    page,
    pageSize
  });

  // Yield a microtask so UI loading states render smoothly and stale requests abort cleanly
  await Promise.resolve();
  if (signal?.aborted) {
    throw new DOMException('Search aborted', 'AbortError');
  }

  const cached = queryCache.get(cacheKey);
  if (cached) {
    // Refresh LRU order
    queryCache.delete(cacheKey);
    queryCache.set(cacheKey, cached);
    return cached.result;
  }

  const detailed = searchCatalogDetailed(items, options);
  const totalCount = detailed.items.length;
  const visibleItems = detailed.items.slice(0, page * pageSize);
  const result: SearchExecutionResult = {
    items: visibleItems,
    totalCount,
    usedFuzzy: detailed.usedFuzzy,
    hasMore: visibleItems.length < totalCount
  };

  if (queryCache.size >= MAX_CACHE_ENTRIES) {
    const oldestKey = queryCache.keys().next().value;
    if (oldestKey) queryCache.delete(oldestKey);
  }
  queryCache.set(cacheKey, { result });

  return result;
}

/**
 * Returns top live search suggestions for autocomplete dropdowns across desktop and mobile.
 */
export function getLiveSuggestions(
  items: MovieItem[],
  query: string,
  limit = 6
): MovieItem[] {
  if (!query || query.trim().length === 0) return [];
  return searchCatalogDetailed(items, { query, sortBy: 'relevance' }).items.slice(0, limit);
}
