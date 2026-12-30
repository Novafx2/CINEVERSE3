import { MovieItem } from '../types/movie';

/**
 * Canonical 17 dynamic CINEVERSE categories supported across the Admin Panel,
 * homepage sections, category views, and search filters.
 */
export const CINEVERSE_CATEGORIES = [
  'Hollywood',
  'Bollywood',
  'Pakistani Cinema',
  'Korean Cinema (K-Drama)',
  'Japanese Cinema',
  'Anime',
  'Chinese Cinema',
  'TV Series',
  'Web Series',
  'Documentary',
  'Action',
  'Comedy',
  'Horror',
  'Romance',
  'Thriller',
  'Sci-Fi',
  'Adventure'
] as const;

export type CineverseCategory = (typeof CINEVERSE_CATEGORIES)[number];

export interface CategoryMeta {
  name: CineverseCategory;
  slug: string;
  aliases: string[];
  homeSectionTitle: string;
  group: 'industry' | 'format' | 'genre';
}

export const CATEGORY_DEFINITIONS: Record<CineverseCategory, CategoryMeta> = {
  Hollywood: {
    name: 'Hollywood',
    slug: 'hollywood',
    aliases: ['hollywood', 'us cinema', 'american cinema', 'uk cinema'],
    homeSectionTitle: 'Hollywood',
    group: 'industry'
  },
  Bollywood: {
    name: 'Bollywood',
    slug: 'bollywood',
    aliases: ['bollywood', 'hindi cinema', 'indian cinema', 'tollywood', 'kollywood'],
    homeSectionTitle: 'Bollywood',
    group: 'industry'
  },
  'Pakistani Cinema': {
    name: 'Pakistani Cinema',
    slug: 'pakistani-cinema',
    aliases: ['pakistani cinema', 'pakistan cinema', 'lollywood', 'urdu cinema'],
    homeSectionTitle: 'Pakistani Cinema',
    group: 'industry'
  },
  'Korean Cinema (K-Drama)': {
    name: 'Korean Cinema (K-Drama)',
    slug: 'korean-cinema',
    aliases: ['korean cinema (k-drama)', 'korean cinema', 'k-drama', 'kdrama', 'korean drama', 'korean'],
    homeSectionTitle: 'Korean Cinema (K-Drama)',
    group: 'industry'
  },
  'Japanese Cinema': {
    name: 'Japanese Cinema',
    slug: 'japanese-cinema',
    aliases: ['japanese cinema', 'j-cinema', 'j-drama', 'japanese'],
    homeSectionTitle: 'Japanese Cinema',
    group: 'industry'
  },
  Anime: {
    name: 'Anime',
    slug: 'anime',
    aliases: ['anime', 'japanese animation'],
    homeSectionTitle: 'Anime',
    group: 'industry'
  },
  'Chinese Cinema': {
    name: 'Chinese Cinema',
    slug: 'chinese-cinema',
    aliases: ['chinese cinema', 'c-drama', 'cdrama', 'hong kong cinema', 'mandarin cinema', 'wuxia'],
    homeSectionTitle: 'Chinese Cinema',
    group: 'industry'
  },
  'TV Series': {
    name: 'TV Series',
    slug: 'tv-series',
    aliases: ['tv series', 'tv show', 'television series', 'series'],
    homeSectionTitle: 'TV Series',
    group: 'format'
  },
  'Web Series': {
    name: 'Web Series',
    slug: 'web-series',
    aliases: ['web series', 'web-series', 'ott series', 'streaming series', 'original series'],
    homeSectionTitle: 'Web Series',
    group: 'format'
  },
  Documentary: {
    name: 'Documentary',
    slug: 'documentary',
    aliases: ['documentary', 'docuseries', 'documentaries', 'non-fiction'],
    homeSectionTitle: 'Documentary',
    group: 'genre'
  },
  Action: {
    name: 'Action',
    slug: 'action',
    aliases: ['action', 'action movies', 'martial arts'],
    homeSectionTitle: 'Action',
    group: 'genre'
  },
  Comedy: {
    name: 'Comedy',
    slug: 'comedy',
    aliases: ['comedy', 'comedy movies', 'rom-com'],
    homeSectionTitle: 'Comedy',
    group: 'genre'
  },
  Horror: {
    name: 'Horror',
    slug: 'horror',
    aliases: ['horror', 'horror movies', 'supernatural horror', 'slasher'],
    homeSectionTitle: 'Horror',
    group: 'genre'
  },
  Romance: {
    name: 'Romance',
    slug: 'romance',
    aliases: ['romance', 'romantic', 'love story'],
    homeSectionTitle: 'Romance',
    group: 'genre'
  },
  Thriller: {
    name: 'Thriller',
    slug: 'thriller',
    aliases: ['thriller', 'mystery thriller', 'crime thriller', 'suspense'],
    homeSectionTitle: 'Thriller',
    group: 'genre'
  },
  'Sci-Fi': {
    name: 'Sci-Fi',
    slug: 'sci-fi',
    aliases: ['sci-fi', 'scifi', 'science fiction', 'cyberpunk', 'sci fi'],
    homeSectionTitle: 'Sci-Fi',
    group: 'genre'
  },
  Adventure: {
    name: 'Adventure',
    slug: 'adventure',
    aliases: ['adventure', 'expedition', 'quest'],
    homeSectionTitle: 'Adventure',
    group: 'genre'
  }
};

const CANONICAL_BY_LOWER = new Map<string, CineverseCategory>();
const CANONICAL_BY_SLUG = new Map<string, CineverseCategory>();

for (const cat of CINEVERSE_CATEGORIES) {
  const def = CATEGORY_DEFINITIONS[cat];
  CANONICAL_BY_LOWER.set(cat.toLowerCase(), cat);
  CANONICAL_BY_SLUG.set(def.slug, cat);
  for (const alias of def.aliases) {
    CANONICAL_BY_LOWER.set(alias.toLowerCase(), cat);
  }
}
// Extra slug aliases
CANONICAL_BY_SLUG.set('korean-cinema-k-drama', 'Korean Cinema (K-Drama)');
CANONICAL_BY_SLUG.set('k-drama', 'Korean Cinema (K-Drama)');

export function slugifyCategory(value: string): string {
  return (value || '')
    .toLowerCase()
    .trim()
    .replace(/['’]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '');
}

/**
 * Resolves any known alias or casing to a canonical CINEVERSE category label,
 * or trims custom labels cleanly if not in the canonical 17 list.
 */
export function normalizeCategoryLabel(raw: string): string {
  const clean = (raw || '').trim();
  if (!clean) return '';
  const direct = CANONICAL_BY_LOWER.get(clean.toLowerCase());
  if (direct) return direct;
  const slugMatch = CANONICAL_BY_SLUG.get(slugifyCategory(clean));
  return slugMatch || clean;
}

export function resolveCategoryBySlug(slug: string): CineverseCategory | null {
  const clean = slugifyCategory(decodeURIComponent(slug || ''));
  return CANONICAL_BY_SLUG.get(clean) || null;
}

export function getCategorySlug(category: string): string {
  const canonical = normalizeCategoryLabel(category) as CineverseCategory;
  if (canonical && CATEGORY_DEFINITIONS[canonical]) {
    return CATEGORY_DEFINITIONS[canonical].slug;
  }
  return slugifyCategory(category);
}

/**
 * Deduplicates and preserves canonical order for known categories followed by custom tags.
 */
export function normalizeCategoryList(categories?: string[] | null): string[] {
  if (!Array.isArray(categories)) return [];
  const seen = new Set<string>();
  const result: string[] = [];
  for (const raw of categories) {
    const norm = normalizeCategoryLabel(typeof raw === 'string' ? raw : '');
    if (!norm) continue;
    const key = norm.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      result.push(norm);
    }
  }
  return result;
}

const NON_ENGLISH_SEED_PREFIXES = new Set([
  'kr', 'jp', 'fr', 'tr', 'cn', 'es', 'de', 'it', 'br', 'eg', 'th', 'id'
]);

const SOUTH_ASIAN_LANGUAGES = [
  'hindi', 'urdu', 'punjabi', 'tamil', 'telugu', 'malayalam', 'kannada', 'bengali', 'marathi', 'bhojpuri'
];

/**
 * Protects against legacy records imported/edited over `ww-<cc>-*` seed IDs
 * where `countryOfOrigin` / `originalLanguage` from the old seed record remained
 * behind after the admin replaced the title & language (e.g. a Hindi film saved over `ww-kr-parasite`).
 */
export function hasStaleSeedOrigin(movie: Partial<MovieItem>): boolean {
  const id = (movie.id || '').toLowerCase();
  if (!id.startsWith('ww-')) return false;
  const parts = id.split('-');
  const seedCc = parts[1] || '';
  if (!seedCc || !NON_ENGLISH_SEED_PREFIXES.has(seedCc)) return false;

  const langLower = (movie.language || '').trim().toLowerCase();
  const titleLower = `${movie.title || ''} ${movie.originalTitle || ''}`.toLowerCase();
  const countryLower = (movie.countryOfOrigin || '').trim().toLowerCase();

  // Only flag when countryOfOrigin still matches the old seed country prefix while primary language clearly differs
  if (countryLower && countryLower !== seedCc) return false;

  const matchesSeedLanguage =
    (seedCc === 'kr' && (langLower.includes('korean') || /[\uAC00-\uD7AF]/.test(titleLower))) ||
    (seedCc === 'jp' && (langLower.includes('japanese') || /[\u3040-\u30FF]/.test(titleLower))) ||
    (seedCc === 'cn' && (langLower.includes('chinese') || langLower.includes('mandarin') || langLower.includes('cantonese'))) ||
    (seedCc === 'fr' && langLower.includes('french')) ||
    (seedCc === 'tr' && langLower.includes('turkish')) ||
    (seedCc === 'es' && langLower.includes('spanish')) ||
    (seedCc === 'de' && langLower.includes('german')) ||
    (seedCc === 'it' && langLower.includes('italian')) ||
    (seedCc === 'br' && langLower.includes('portuguese')) ||
    (seedCc === 'eg' && langLower.includes('arabic')) ||
    (seedCc === 'th' && langLower.includes('thai')) ||
    (seedCc === 'id' && langLower.includes('indonesian'));

  if (matchesSeedLanguage) return false;

  if (SOUTH_ASIAN_LANGUAGES.some(l => langLower.includes(l)) || langLower.includes('english')) {
    return true;
  }
  return false;
}

export interface SmartCategorySuggestion {
  categories: CineverseCategory[];
  reasons: Partial<Record<CineverseCategory, string>>;
}

function includesWordOrPhrase(haystack: string, needle: string): boolean {
  if (!haystack || !needle) return false;
  if (needle.length <= 2) {
    const regex = new RegExp(`\\b${needle.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i');
    return regex.test(haystack);
  }
  return haystack.includes(needle);
}

/**
 * Automatically detects and recommends relevant CINEVERSE categories using title,
 * original title/script, language, country, type/format, film industry, genres, and synopsis.
 */
export function detectSmartCategories(movie: Partial<MovieItem>): SmartCategorySuggestion {
  const categories: CineverseCategory[] = [];
  const reasons: Partial<Record<CineverseCategory, string>> = {};

  const add = (cat: CineverseCategory, reason: string) => {
    if (!categories.includes(cat)) {
      categories.push(cat);
      reasons[cat] = reason;
    }
  };

  const staleSeed = hasStaleSeedOrigin(movie);

  const titleRaw = `${movie.title || ''} ${movie.originalTitle || ''}`;
  const titleLower = titleRaw.toLowerCase();
  const lang = (movie.language || '').trim().toLowerCase();
  const origLang = staleSeed ? '' : (movie.originalLanguage || '').trim().toLowerCase();
  const langCombined = `${lang} ${origLang}`.trim();

  const countryCode = staleSeed ? '' : (movie.countryOfOrigin || '').trim().toUpperCase();
  const prodCountries = staleSeed
    ? ''
    : (movie.productionCountries || []).join(' ').toLowerCase();
  const countryCombined = `${countryCode.toLowerCase()} ${prodCountries}`.trim();

  const genresList = (movie.genres || []).map(g => g.trim().toLowerCase());
  const genresJoined = genresList.join(' ');
  const industry = staleSeed ? '' : (movie.filmIndustry || '').trim().toLowerCase();
  const synopsis = (movie.synopsis || '').trim().toLowerCase();
  const metadataBlob = `${titleLower} ${industry} ${genresJoined} ${synopsis}`;

  // Unicode script detection on title / originalTitle
  const hasHangul = /[\uAC00-\uD7AF\u1100-\u11FF\u3130-\u318F]/.test(titleRaw);
  const hasKana = /[\u3040-\u309F\u30A0-\u30FF]/.test(titleRaw);
  const hasCJKHan = /[\u4E00-\u9FFF]/.test(titleRaw);

  // 1. Anime vs Japanese Cinema
  const hasAnimeSignal =
    genresList.some(g => g === 'anime' || g.includes('anime')) ||
    industry.includes('anime') ||
    includesWordOrPhrase(titleLower, 'anime') ||
    includesWordOrPhrase(synopsis, 'anime') ||
    includesWordOrPhrase(synopsis, 'studio ghibli') ||
    includesWordOrPhrase(synopsis, 'shonen') ||
    includesWordOrPhrase(synopsis, 'isekai') ||
    ((genresList.some(g => g.includes('animation') || g.includes('animated'))) &&
      (hasKana ||
        langCombined.includes('japanese') ||
        langCombined === 'ja' ||
        countryCode === 'JP' ||
        prodCountries.includes('japan')));

  if (hasAnimeSignal) {
    add('Anime', 'Matched anime or Japanese animation metadata');
  }

  const hasJapaneseOrigin =
    hasKana ||
    langCombined.includes('japanese') ||
    langCombined === 'ja' ||
    countryCode === 'JP' ||
    countryCombined.includes('japan') ||
    industry.includes('japanese');

  if (hasJapaneseOrigin && !hasAnimeSignal) {
    add('Japanese Cinema', 'Matched Japanese language or origin');
  }

  // 2. Korean Cinema (K-Drama)
  const hasKoreanSignal =
    hasHangul ||
    langCombined.includes('korean') ||
    langCombined === 'ko' ||
    countryCode === 'KR' ||
    countryCombined.includes('korea') ||
    industry.includes('k-drama') ||
    industry.includes('korean') ||
    industry.includes('hallyu') ||
    includesWordOrPhrase(metadataBlob, 'k-drama') ||
    includesWordOrPhrase(metadataBlob, 'kdrama') ||
    genresList.some(g => g.includes('k-drama') || g.includes('korean'));

  if (hasKoreanSignal) {
    add('Korean Cinema (K-Drama)', 'Matched Korean language, script, or South Korean origin');
  }

  // 3. Chinese Cinema
  const hasChineseSignal =
    (!hasHangul && !hasKana && hasCJKHan) ||
    langCombined.includes('chinese') ||
    langCombined.includes('mandarin') ||
    langCombined.includes('cantonese') ||
    langCombined === 'zh' ||
    countryCode === 'CN' ||
    countryCode === 'HK' ||
    countryCode === 'TW' ||
    countryCombined.includes('china') ||
    countryCombined.includes('hong kong') ||
    countryCombined.includes('taiwan') ||
    industry.includes('chinese') ||
    industry.includes('hong kong') ||
    includesWordOrPhrase(metadataBlob, 'wuxia') ||
    includesWordOrPhrase(metadataBlob, 'c-drama');

  if (hasChineseSignal) {
    add('Chinese Cinema', 'Matched Chinese/Mandarin/Cantonese language or origin');
  }

  // 4. Pakistani Cinema
  const hasPakistaniSignal =
    langCombined.includes('urdu') ||
    langCombined === 'ur' ||
    countryCode === 'PK' ||
    countryCombined.includes('pakistan') ||
    industry.includes('pakistan') ||
    industry.includes('lollywood') ||
    includesWordOrPhrase(titleLower, 'pakistani');

  if (hasPakistaniSignal) {
    add('Pakistani Cinema', 'Matched Urdu language or Pakistani cinema metadata');
  }

  // 5. Bollywood
  const hasBollywoodSignal =
    langCombined.includes('hindi') ||
    langCombined === 'hi' ||
    langCombined.includes('punjabi') ||
    langCombined.includes('tamil') ||
    langCombined.includes('telugu') ||
    langCombined.includes('malayalam') ||
    langCombined.includes('kannada') ||
    langCombined.includes('marathi') ||
    langCombined.includes('bengali') ||
    countryCode === 'IN' ||
    countryCombined.includes('india') ||
    industry.includes('bollywood') ||
    industry.includes('indian') ||
    includesWordOrPhrase(metadataBlob, 'bollywood');

  if (hasBollywoodSignal) {
    add('Bollywood', 'Matched Hindi/Indian language or Bollywood metadata');
  }

  // 6. Hollywood
  const hasWesternEnglishCountry =
    ['US', 'GB', 'UK', 'CA', 'AU', 'NZ'].includes(countryCode) ||
    countryCombined.includes('united states') ||
    countryCombined.includes('usa') ||
    countryCombined.includes('united kingdom') ||
    countryCombined.includes('uk') ||
    countryCombined.includes('canada') ||
    countryCombined.includes('australia') ||
    industry.includes('hollywood');

  const isNonWesternCinema =
    hasKoreanSignal ||
    hasJapaneseOrigin ||
    hasChineseSignal ||
    hasPakistaniSignal ||
    hasBollywoodSignal ||
    ['FR', 'TR', 'ES', 'DE', 'IT', 'BR', 'EG', 'TH', 'ID', 'RU'].includes(countryCode);

  const isEnglishLiveAction =
    (lang.includes('english') || lang === 'en') &&
    !isNonWesternCinema &&
    !hasAnimeSignal;

  if (hasWesternEnglishCountry || isEnglishLiveAction) {
    add('Hollywood', 'Matched English-language or US/UK studio cinema metadata');
  }

  // 7. Format categories: Web Series & TV Series
  const isWebSeries =
    movie.contentFormat === 'web_series' ||
    genresList.some(g => g.includes('web series') || g.includes('web-series')) ||
    industry.includes('web series') ||
    includesWordOrPhrase(titleLower, 'web series') ||
    includesWordOrPhrase(synopsis, 'web series') ||
    includesWordOrPhrase(synopsis, 'ott original');

  if (isWebSeries) {
    add('Web Series', 'Matched web series / OTT format');
  }

  if (movie.type === 'tv' || movie.contentFormat === 'tv_series' || genresList.some(g => g === 'tv series')) {
    if (!isWebSeries || movie.contentFormat === 'tv_series') {
      add('TV Series', 'Matched episodic TV series format');
    }
  }

  // 8. Genre categories
  if (
    genresList.some(g => g.includes('documentary') || g.includes('docuseries')) ||
    includesWordOrPhrase(titleLower, 'documentary')
  ) {
    add('Documentary', 'Matched Documentary genre');
  }

  if (
    genresList.some(g => g.includes('action') || g.includes('martial arts')) ||
    includesWordOrPhrase(synopsis, 'high-octane') ||
    includesWordOrPhrase(synopsis, 'action-packed')
  ) {
    add('Action', 'Matched Action genre or keywords');
  }

  if (
    genresList.some(g => g.includes('comedy') || g.includes('rom-com') || g.includes('sitcom')) ||
    includesWordOrPhrase(synopsis, 'hilarious')
  ) {
    add('Comedy', 'Matched Comedy genre');
  }

  if (
    genresList.some(g => g.includes('horror') || g.includes('slasher')) ||
    includesWordOrPhrase(synopsis, 'haunted') ||
    includesWordOrPhrase(synopsis, 'terrifying')
  ) {
    add('Horror', 'Matched Horror genre or keywords');
  }

  if (
    genresList.some(g => g.includes('romance') || g.includes('romantic') || g.includes('rom-com')) ||
    includesWordOrPhrase(synopsis, 'love story')
  ) {
    add('Romance', 'Matched Romance genre');
  }

  if (
    genresList.some(
      g =>
        g.includes('thriller') ||
        g.includes('suspense') ||
        g.includes('mystery') ||
        g.includes('crime')
    )
  ) {
    add('Thriller', 'Matched Thriller / Crime / Mystery genre');
  }

  if (
    genresList.some(
      g =>
        g.includes('sci-fi') ||
        g.includes('scifi') ||
        g.includes('science fiction') ||
        g.includes('cyberpunk')
    ) ||
    includesWordOrPhrase(metadataBlob, 'cyberpunk') ||
    includesWordOrPhrase(metadataBlob, 'sci-fi') ||
    includesWordOrPhrase(metadataBlob, 'science fiction')
  ) {
    add('Sci-Fi', 'Matched Sci-Fi / Science Fiction genre');
  }

  if (
    genresList.some(g => g.includes('adventure') || g.includes('quest')) ||
    includesWordOrPhrase(synopsis, 'expedition')
  ) {
    add('Adventure', 'Matched Adventure genre');
  }

  return { categories, reasons };
}

/**
 * Resolves the authoritative categories for a MovieItem:
 * - If categories were explicitly saved (`categoriesConfigured` or non-empty `categories`),
 *   uses ONLY those categories (so editing/removing a category immediately updates sections).
 * - Otherwise auto-detects categories seamlessly for legacy catalog entries.
 */
export function getEffectiveMovieCategories(movie: MovieItem): string[] {
  const raw = movie as any;
  if (raw.categoriesConfigured) {
    return normalizeCategoryList(raw.categories);
  }
  if (Array.isArray(raw.categories) && raw.categories.length > 0) {
    return normalizeCategoryList(raw.categories);
  }
  return detectSmartCategories(movie).categories;
}

/**
 * Checks whether a movie belongs to a given category or genre label.
 */
export function doesMovieBelongToCategory(movie: MovieItem, targetCategory: string): boolean {
  const normTarget = normalizeCategoryLabel(targetCategory);
  if (!normTarget) return false;
  const targetSlug = slugifyCategory(normTarget);

  const effectiveCats = getEffectiveMovieCategories(movie);
  if (
    effectiveCats.some(
      cat => cat.toLowerCase() === normTarget.toLowerCase() || slugifyCategory(cat) === targetSlug
    )
  ) {
    return true;
  }

  // Also check explicit genres ONLY if this movie doesn't have categoriesConfigured
  // OR if the target isn't one of the canonical categories that was deliberately omitted
  const raw = movie as any;
  const isCanonicalCategory = CINEVERSE_CATEGORIES.some(
    c => c.toLowerCase() === normTarget.toLowerCase() || slugifyCategory(c) === targetSlug
  );
  if (!raw.categoriesConfigured || !isCanonicalCategory) {
    const rawGenres = (movie.genres || []).map(g => normalizeCategoryLabel(g));
    if (
      rawGenres.some(
        g => g.toLowerCase() === normTarget.toLowerCase() || slugifyCategory(g) === targetSlug
      )
    ) {
      return true;
    }
  }

  return false;
}

/**
 * Returns deduplicated list of movies belonging to a category.
 * Guarantees each movie appears at most once even if multiple categories overlap.
 */
export function getMoviesForCategory(movies: MovieItem[], category: string): MovieItem[] {
  const seenIds = new Set<string>();
  const result: MovieItem[] = [];
  for (const movie of movies) {
    if (!movie?.id || seenIds.has(movie.id)) continue;
    if (doesMovieBelongToCategory(movie, category)) {
      seenIds.add(movie.id);
      result.push(movie);
    }
  }
  return result;
}
