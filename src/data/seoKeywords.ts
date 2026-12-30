import { MovieItem } from '../types/movie';

export interface KeywordStrategyEntry {
  category: string;
  primaryKeyword: string;
  secondaryKeywords: string[];
  longTailKeywords: string[];
  searchIntent: 'Informational' | 'Navigational' | 'Transactional / Watch' | 'Discovery';
  landingPage: string;
  variations: string[];
}

/**
 * Verified CINEVERSE Keyword Strategy (no fabricated search volume, KD, or competition metrics).
 */
export const KEYWORD_RESEARCH_STRATEGY: KeywordStrategyEntry[] = [
  {
    category: 'Free Movies Online',
    primaryKeyword: 'free movies online',
    secondaryKeywords: ['watch free movies', 'free movie catalog', 'stream movies free'],
    longTailKeywords: [
      'where to watch free movies online without subscription',
      'free authorized movie streaming links online'
    ],
    searchIntent: 'Discovery',
    landingPage: '/collections/free-movies',
    variations: ['free online movies', 'watch movies for free', 'free movie streaming guide']
  },
  {
    category: 'Watch Movies Online Free Legally',
    primaryKeyword: 'watch movies online free legally',
    secondaryKeywords: ['legal free movies', 'licensed free films', 'ad-free movie discovery'],
    longTailKeywords: [
      'watch licensed and authorized movies online free legally',
      'legally available free films and series catalog'
    ],
    searchIntent: 'Transactional / Watch',
    landingPage: '/collections/free-movies',
    variations: ['watch free legal movies', 'legal online movie directory', 'authorized movie streams']
  },
  {
    category: 'Public Domain Movies',
    primaryKeyword: 'public domain movies',
    secondaryKeywords: ['public domain films online', 'copyright free movies', 'archive classic films'],
    longTailKeywords: [
      'watch public domain movies online free legally',
      'curated public domain cinema collection'
    ],
    searchIntent: 'Discovery',
    landingPage: '/collections/public-domain-classics',
    variations: ['public domain cinema', 'open access movies', 'public domain film archive']
  },
  {
    category: 'Free Classic Movies',
    primaryKeyword: 'free classic movies',
    secondaryKeywords: ['classic cinema online', 'vintage movies free', 'timeless classic films'],
    longTailKeywords: [
      'watch free classic movies online by genre',
      'classic mystery and sci-fi films to discover'
    ],
    searchIntent: 'Discovery',
    landingPage: '/collections/public-domain-classics',
    variations: ['classic movies free online', 'retro classic cinema', 'classic films collection']
  },
  {
    category: 'Action Movies',
    primaryKeyword: 'action movies',
    secondaryKeywords: ['action films online', 'high octane action cinema', 'action thrillers'],
    longTailKeywords: [
      'best action movies to discover and watch online',
      'action movies with cast and synopsis details'
    ],
    searchIntent: 'Discovery',
    landingPage: '/genre/action',
    variations: ['action cinema', 'action adventure films', 'action movie catalog']
  },
  {
    category: 'Horror Movies',
    primaryKeyword: 'horror movies',
    secondaryKeywords: ['horror films', 'supernatural suspense', 'scary movies online'],
    longTailKeywords: [
      'discover suspenseful horror movies and dark thrillers',
      'browse horror films by release year and language'
    ],
    searchIntent: 'Discovery',
    landingPage: '/genre/horror',
    variations: ['horror cinema', 'psychological horror movies', 'horror film guide']
  },
  {
    category: 'Thriller Movies',
    primaryKeyword: 'thriller movies',
    secondaryKeywords: ['mystery thriller films', 'crime thriller movies', 'suspense cinema'],
    longTailKeywords: [
      'top thriller and mystery movies to watch online',
      'crime and cyber thriller films catalog'
    ],
    searchIntent: 'Discovery',
    landingPage: '/genre/thriller',
    variations: ['thriller films', 'mystery thrillers', 'suspense thriller movies']
  },
  {
    category: 'Comedy Movies',
    primaryKeyword: 'comedy movies',
    secondaryKeywords: ['comedy films online', 'family comedy', 'lighthearted movies'],
    longTailKeywords: [
      'watch fun comedy movies and feel good films online',
      'browse comedy titles by language and year'
    ],
    searchIntent: 'Discovery',
    landingPage: '/genre/comedy',
    variations: ['comedy cinema', 'funny movies', 'comedy movie collection']
  },
  {
    category: 'Romance Movies',
    primaryKeyword: 'romance movies',
    secondaryKeywords: ['romantic drama films', 'love stories', 'romantic cinema'],
    longTailKeywords: [
      'discover romantic drama and romance movies online',
      'romance films with cast synopsis and details'
    ],
    searchIntent: 'Discovery',
    landingPage: '/genre/romance',
    variations: ['romantic movies', 'romance drama films', 'love story movies']
  },
  {
    category: 'Sci-Fi Movies',
    primaryKeyword: 'sci-fi movies',
    secondaryKeywords: ['science fiction films', 'cyberpunk movies', 'space exploration cinema'],
    longTailKeywords: [
      'discover sci-fi and cyberpunk movies online',
      'futuristic science fiction movies and series'
    ],
    searchIntent: 'Discovery',
    landingPage: '/genre/sci-fi',
    variations: ['science fiction movies', 'scifi films', 'futuristic sci-fi cinema']
  },
  {
    category: 'Adventure Movies',
    primaryKeyword: 'adventure movies',
    secondaryKeywords: ['fantasy adventure films', 'quest cinema', 'action adventure'],
    longTailKeywords: [
      'epic adventure and fantasy movies to watch online',
      'discover adventure films with detailed synopses'
    ],
    searchIntent: 'Discovery',
    landingPage: '/genre/adventure',
    variations: ['adventure cinema', 'fantasy adventure movies', 'expedition films']
  },
  {
    category: 'Documentary Movies',
    primaryKeyword: 'documentary movies',
    secondaryKeywords: ['nature documentaries', 'science documentary films', 'non-fiction cinema'],
    longTailKeywords: [
      'watch educational documentary movies and nature films',
      'free science and deep ocean documentaries online'
    ],
    searchIntent: 'Informational',
    landingPage: '/genre/documentary',
    variations: ['documentary films', 'nature documentary movies', 'nonfiction film guide']
  },
  {
    category: 'Latest Movie Releases',
    primaryKeyword: 'latest movie releases',
    secondaryKeywords: ['new authorized releases', 'recent movies 2026', 'new TV series'],
    longTailKeywords: [
      'browse latest authorized movie releases and trending films',
      'newly added movies and TV episodes on CINEVERSE'
    ],
    searchIntent: 'Discovery',
    landingPage: '/collections/latest-releases',
    variations: ['newest movies', 'recent movie releases', 'trending movies online']
  }
];

export interface GenreSeoProfile {
  name: string;
  slug: string;
  headline: string;
  metaDescription: string;
  intro: string;
  relatedGenres: string[];
}

export const GENRE_SEO_PROFILES: Record<string, GenreSeoProfile> = {
  action: {
    name: 'Action',
    slug: 'action',
    headline: 'Action Movies & High-Stakes Cinema',
    metaDescription: 'Explore Action movies and adrenaline-driven series on CINEVERSE. Browse casts, synopses, trailers, and authorized streaming links.',
    intro: 'Discover fast-paced action movies, heist thrillers, and kinetic series featuring detailed synopses, cast credits, and direct or TeraBox viewing options.',
    relatedGenres: ['Thriller', 'Adventure', 'Sci-Fi', 'Cyberpunk']
  },
  horror: {
    name: 'Horror',
    slug: 'horror',
    headline: 'Horror Movies & Atmospheric Suspense',
    metaDescription: 'Browse Horror movies, supernatural suspense, and chilling thrillers on CINEVERSE with cast credits, synopses, and viewing links.',
    intro: 'Dive into atmospheric horror movies, dark mysteries, and psychological suspense titles organized by release year, language, and rating.',
    relatedGenres: ['Thriller', 'Mystery', 'Dark Fantasy']
  },
  thriller: {
    name: 'Thriller',
    slug: 'thriller',
    headline: 'Thriller Movies & Mystery Suspense',
    metaDescription: 'Discover gripping Thriller movies and detective mysteries on CINEVERSE. View cast profiles, story summaries, and streaming links.',
    intro: 'Uncover high-tension thriller movies, cyber-espionage plots, and international crime mysteries curated across movies and multi-season series.',
    relatedGenres: ['Action', 'Mystery', 'Cyberpunk', 'Horror']
  },
  comedy: {
    name: 'Comedy',
    slug: 'comedy',
    headline: 'Comedy Movies & Lighthearted Favorites',
    metaDescription: 'Browse Comedy movies and entertaining series on CINEVERSE. Explore storylines, languages, and authorized watch links.',
    intro: 'Find lighthearted comedy movies and ensemble stories designed for effortless discovery by release year, runtime, and language.',
    relatedGenres: ['Romance', 'Adventure', 'Drama', 'Animation']
  },
  romance: {
    name: 'Romance',
    slug: 'romance',
    headline: 'Romance Movies & Emotional Dramas',
    metaDescription: 'Explore Romance movies and heartfelt dramatic stories on CINEVERSE with full metadata, trailers, and watch options.',
    intro: 'Browse character-driven romance movies and emotional dramas featuring cast guides, synopses, and accessible viewing options.',
    relatedGenres: ['Drama', 'Comedy', 'Fantasy']
  },
  'sci-fi': {
    name: 'Sci-Fi',
    slug: 'sci-fi',
    headline: 'Sci-Fi Movies & Futuristic Worlds',
    metaDescription: 'Discover Sci-Fi movies, space epics, and cyberpunk series on CINEVERSE with cast info, synopses, and streaming links.',
    intro: 'Journey through speculative science fiction movies, deep-space expeditions, and near-future cyberpunk series with complete episode guides.',
    relatedGenres: ['Cyberpunk', 'Adventure', 'Thriller', 'Documentary']
  },
  adventure: {
    name: 'Adventure',
    slug: 'adventure',
    headline: 'Adventure Movies & Epic Quests',
    metaDescription: 'Explore Adventure movies, fantasy quests, and global expeditions on CINEVERSE with cast credits and watch options.',
    intro: 'Embark on sweeping adventure movies and fantasy journeys complete with detailed world-building notes, ratings, and watch links.',
    relatedGenres: ['Action', 'Fantasy', 'Dark Fantasy', 'Sci-Fi']
  },
  documentary: {
    name: 'Documentary',
    slug: 'documentary',
    headline: 'Documentary Movies & Real-World Cinema',
    metaDescription: 'Discover Documentary movies covering science, nature, and exploration on CINEVERSE with synopses and viewing details.',
    intro: 'Explore visually rich documentary movies illuminating ocean depths, natural science, and real-world frontiers.',
    relatedGenres: ['Sci-Fi', 'Drama', 'Adventure']
  },
  cyberpunk: {
    name: 'Cyberpunk',
    slug: 'cyberpunk',
    headline: 'Cyberpunk Movies & Neo-Noir Sci-Fi',
    metaDescription: 'Browse Cyberpunk movies and animated series on CINEVERSE featuring neon-noir worlds, cast lists, and watch options.',
    intro: 'Explore neon-lit cyberpunk cinema blending artificial intelligence, cyber-heists, and atmospheric neo-noir storytelling.',
    relatedGenres: ['Sci-Fi', 'Action', 'Thriller', 'Animation']
  },
  'dark-fantasy': {
    name: 'Dark Fantasy',
    slug: 'dark-fantasy',
    headline: 'Dark Fantasy Movies & Mythic Realms',
    metaDescription: 'Discover Dark Fantasy movies and mythic sagas on CINEVERSE with synopses, cast credits, and viewing details.',
    intro: 'Step into mythic dark fantasy worlds filled with ancient prophecies, atmospheric battles, and dramatic character arcs.',
    relatedGenres: ['Fantasy', 'Adventure', 'Action', 'Horror']
  },
  drama: {
    name: 'Drama',
    slug: 'drama',
    headline: 'Drama Movies & Character-Driven Series',
    metaDescription: 'Explore Drama movies and acclaimed episodic series on CINEVERSE with story overviews, cast profiles, and watch links.',
    intro: 'Discover thoughtful drama movies and character-focused series across multiple languages and release eras.',
    relatedGenres: ['Romance', 'Mystery', 'Sci-Fi', 'Thriller']
  },
  animation: {
    name: 'Animation',
    slug: 'animation',
    headline: 'Animated Series & Visual Storytelling',
    metaDescription: 'Browse Animation movies and series on CINEVERSE with episode guides, cast credits, and authorized watch links.',
    intro: 'Enjoy stylized animated stories and imaginative episodic series showcased with high-contrast artwork and full metadata.',
    relatedGenres: ['Fantasy', 'Sci-Fi', 'Adventure', 'Comedy']
  },
  mystery: {
    name: 'Mystery',
    slug: 'mystery',
    headline: 'Mystery Movies & Mind-Bending Investigations',
    metaDescription: 'Discover Mystery movies and investigative series on CINEVERSE with synopses, ratings, and viewing links.',
    intro: 'Follow intricate mystery plots, temporal puzzles, and global investigations across curated films and series.',
    relatedGenres: ['Thriller', 'Horror', 'Drama', 'Sci-Fi']
  },
  fantasy: {
    name: 'Fantasy',
    slug: 'fantasy',
    headline: 'Fantasy Movies & Imaginative Cinema',
    metaDescription: 'Explore Fantasy movies and arcane adventures on CINEVERSE with cast information, story synopses, and watch options.',
    intro: 'Explore imaginative fantasy films combining mystery, historic intrigue, and richly crafted worlds.',
    relatedGenres: ['Dark Fantasy', 'Adventure', 'Animation', 'Mystery']
  },
  crime: {
    name: 'Crime',
    slug: 'crime',
    headline: 'Crime Movies, Heists & Detective Dramas',
    metaDescription: 'Watch and discover Crime movies, gangster sagas, and investigative thrillers on CINEVERSE with cast details and watch links.',
    intro: 'Browse gritty crime cinema, detective investigations, and heist thrillers across Hindi, Urdu, and international catalogs.',
    relatedGenres: ['Thriller', 'Mystery', 'Drama', 'Action']
  },
  family: {
    name: 'Family',
    slug: 'family',
    headline: 'Family Movies & All-Ages Entertainment',
    metaDescription: 'Discover Family movies and heartwarming cinema on CINEVERSE for all audiences with ratings, synopses, and watch options.',
    intro: 'Explore uplifting family films, heartfelt dramas, and lighthearted comedies curated for shared viewing.',
    relatedGenres: ['Comedy', 'Adventure', 'Animation', 'Drama']
  },
  biography: {
    name: 'Biography',
    slug: 'biography',
    headline: 'Biography Movies & True-Story Cinema',
    metaDescription: 'Explore Biography films and inspiring true-story dramas on CINEVERSE with cast credits, release years, and watch links.',
    intro: 'Discover biographical dramas and real-life stories highlighting remarkable figures, history, and human resilience.',
    relatedGenres: ['Drama', 'Historical', 'Documentary', 'War']
  },
  war: {
    name: 'War',
    slug: 'war',
    headline: 'War Movies & Historical Military Cinema',
    metaDescription: 'Discover War movies and historical military dramas on CINEVERSE with story summaries, cast details, and watch links.',
    intro: 'Browse gripping war films and historical epics portraying courage, strategy, and human stories on the frontlines.',
    relatedGenres: ['Action', 'Drama', 'Historical', 'Thriller']
  },
  musical: {
    name: 'Musical',
    slug: 'musical',
    headline: 'Musical Movies & Concert Cinema',
    metaDescription: 'Explore Musical films, romantic soundtracks, and music-driven cinema on CINEVERSE with cast details and watch links.',
    intro: 'Enjoy music-driven movies, romantic musicals, and expressive storytelling celebrated across global film industries.',
    relatedGenres: ['Romance', 'Drama', 'Comedy', 'Family']
  },
  nature: {
    name: 'Nature',
    slug: 'nature',
    headline: 'Nature Documentaries & Wildlife Films',
    metaDescription: 'Watch Nature documentaries and environmental films on CINEVERSE exploring Earth, oceans, and wildlife.',
    intro: 'Experience breathtaking nature cinema, wildlife expeditions, and environmental documentaries in high definition.',
    relatedGenres: ['Documentary', 'Adventure', 'Family']
  },
  historical: {
    name: 'Historical',
    slug: 'historical',
    headline: 'Historical Movies & Period Epics',
    metaDescription: 'Browse Historical films, period dramas, and cultural epics on CINEVERSE with full cast and story details.',
    intro: 'Journey through historical eras, cultural landmarks, and richly detailed period dramas from India, Pakistan, and worldwide.',
    relatedGenres: ['Drama', 'War', 'Biography', 'Adventure']
  },
  hollywood: {
    name: 'Hollywood',
    slug: 'hollywood',
    headline: 'Hollywood Movies & English Cinema',
    metaDescription: 'Discover Hollywood blockbusters, action thrillers, and English-language cinema on CINEVERSE with details and watch links.',
    intro: 'Browse popular Hollywood feature films, sci-fi epics, and acclaimed series from US and UK studios.',
    relatedGenres: ['Action', 'Sci-Fi', 'Thriller', 'Adventure']
  },
  bollywood: {
    name: 'Bollywood',
    slug: 'bollywood',
    headline: 'Bollywood & Hindi Movies Catalog',
    metaDescription: 'Discover Bollywood movies, Hindi blockbusters, and Indian cinema on CINEVERSE with cast info, synopses, and watch options.',
    intro: 'Explore vibrant Bollywood and Hindi-language films spanning action, romance, comedy, and acclaimed drama.',
    relatedGenres: ['Romance', 'Action', 'Drama', 'Comedy']
  },
  'pakistani-cinema': {
    name: 'Pakistani Cinema',
    slug: 'pakistani-cinema',
    headline: 'Pakistani Cinema, Urdu Movies & Dramas',
    metaDescription: 'Explore Pakistani movies, Urdu cinema, and acclaimed Pakistani dramas on CINEVERSE with episode guides and watch links.',
    intro: 'Discover Urdu feature films and celebrated Pakistani dramas showcasing storytelling from Lahore, Karachi, and beyond.',
    relatedGenres: ['Drama', 'Romance', 'Comedy', 'Mystery']
  },
  'korean-cinema': {
    name: 'Korean Cinema (K-Drama)',
    slug: 'korean-cinema',
    headline: 'Korean Cinema & K-Drama Hits',
    metaDescription: 'Explore Korean movies and K-Drama series on CINEVERSE with synopses, cast credits, and streaming links.',
    intro: 'Browse gripping Korean thrillers, romantic K-Dramas, and acclaimed South Korean cinema.',
    relatedGenres: ['Thriller', 'Romance', 'Drama', 'Action']
  },
  'korean-cinema-k-drama': {
    name: 'Korean Cinema (K-Drama)',
    slug: 'korean-cinema-k-drama',
    headline: 'Korean Cinema & K-Drama Hits',
    metaDescription: 'Explore Korean movies and K-Drama series on CINEVERSE with synopses, cast credits, and streaming links.',
    intro: 'Browse gripping Korean thrillers, romantic K-Dramas, and acclaimed South Korean cinema.',
    relatedGenres: ['Thriller', 'Romance', 'Drama', 'Action']
  },
  'japanese-cinema': {
    name: 'Japanese Cinema',
    slug: 'japanese-cinema',
    headline: 'Japanese Cinema & J-Drama Catalog',
    metaDescription: 'Discover Japanese movies, anime classics, and J-Drama series on CINEVERSE with details and watch links.',
    intro: 'Explore evocative Japanese feature films, mystery dramas, and iconic visual storytelling.',
    relatedGenres: ['Anime', 'Drama', 'Mystery', 'Sci-Fi']
  },
  anime: {
    name: 'Anime',
    slug: 'anime',
    headline: 'Anime Movies & Animated Series',
    metaDescription: 'Discover Anime films and series on CINEVERSE with episode guides, genres, and watch links.',
    intro: 'Streamlined discovery for Japanese animation, fantasy anime sagas, and sci-fi animated adventures.',
    relatedGenres: ['Animation', 'Action', 'Fantasy', 'Sci-Fi']
  },
  'chinese-cinema': {
    name: 'Chinese Cinema',
    slug: 'chinese-cinema',
    headline: 'Chinese Cinema, Wuxia & C-Dramas',
    metaDescription: 'Explore Chinese movies, martial arts epics, and C-Dramas on CINEVERSE with cast credits and watch options.',
    intro: 'Browse Mandarin cinema, wuxia martial arts legends, and modern Chinese dramas.',
    relatedGenres: ['Action', 'Fantasy', 'Historical', 'Drama']
  },
  'tv-series': {
    name: 'TV Series',
    slug: 'tv-series',
    headline: 'TV Series & Multi-Season Shows',
    metaDescription: 'Discover multi-season TV series and episodic dramas on CINEVERSE with episode guides and watch links.',
    intro: 'Browse episodic television shows, dramas, and thrillers with full season breakdowns.',
    relatedGenres: ['Drama', 'Thriller', 'Mystery', 'Web Series']
  },
  'web-series': {
    name: 'Web Series',
    slug: 'web-series',
    headline: 'Streaming Web Series & Originals',
    metaDescription: 'Explore streaming web series and OTT originals in Hindi, Urdu, and English on CINEVERSE.',
    intro: 'Discover binge-worthy web series and limited digital dramas with episode lists and watch options.',
    relatedGenres: ['Thriller', 'Crime', 'Drama', 'TV Series']
  }
};

export interface CollectionDefinition {
  slug: 'free-movies' | 'public-domain-classics' | 'latest-releases';
  title: string;
  seoTitle: string;
  metaDescription: string;
  heading: string;
  intro: string;
  legalNote: string;
}

export const COLLECTION_DEFINITIONS: Record<string, CollectionDefinition> = {
  'free-movies': {
    slug: 'free-movies',
    title: 'Authorized Movies & Watch Links',
    seoTitle: 'Authorized Movies, Hindi Cinema & Watch Links — CINEVERSE',
    metaDescription: 'Browse authorized movies, Hindi cinema, international films, and TV series on CINEVERSE with cast credits, trailers, and verified watch links.',
    heading: 'Authorized Movie & Web Series Collection',
    intro:
      'CINEVERSE is free to browse without any subscription fee. Explore published Hindi, Urdu, Bollywood, and international movies and TV series with complete metadata, cast credits, trailers, and administrator-configured watch or TeraBox links.',
    legalNote:
      'External streaming platforms such as TeraBox operate independently under their own terms and privacy policies. Only authorized or publicly permitted listings are surfaced.'
  },
  'public-domain-classics': {
    slug: 'public-domain-classics',
    title: 'Classic & Archive Discovery',
    seoTitle: 'Classic Cinema & Timeless Films Discovery — CINEVERSE',
    metaDescription: 'Discover classic cinema, timeless mysteries, and archive-inspired Indian and international films organized by year, genre, and language on CINEVERSE.',
    heading: 'Classic & Timeless Cinema Collection',
    intro:
      'Browse timeless stories, historical mysteries, and earlier-era titles alongside curated genres designed for fans of classic narrative cinema, Hindi classics, and documentaries.',
    legalNote:
      'CINEVERSE displays catalog metadata and authorized links only; external media hosts remain governed by their own licensing and access terms.'
  },
  'latest-releases': {
    slug: 'latest-releases',
    title: 'Latest Releases & New Additions',
    seoTitle: 'Latest Movie Releases, Hindi Web Series & New Additions — CINEVERSE',
    metaDescription: 'Discover the latest movie releases, Bollywood films, Urdu dramas, and newly added TV series on CINEVERSE by year, language, and genre.',
    heading: 'Latest Movie Releases & Recent Additions',
    intro:
      'Stay up to date with the newest published Hindi, Urdu, and international feature films and episodic web series added to the CINEVERSE catalog, complete with genres, languages, and viewing links.',
    legalNote:
      'All listed releases represent entries published by authorized site administrators.'
  }
};

export function slugifyText(value: string): string {
  return (value || '')
    .toLowerCase()
    .trim()
    .replace(/['’]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '');
}

export function getMovieSlug(movie: Pick<MovieItem, 'id' | 'slug' | 'title'>): string {
  const baseSlug = movie.slug ? slugifyText(movie.slug) : slugifyText(movie.title);
  if (baseSlug) return baseSlug;
  return slugifyText(movie.id) || 'title';
}

export function getMovieCanonicalPath(movie: Pick<MovieItem, 'id' | 'slug' | 'title'>): string {
  return `/movie/${encodeURIComponent(getMovieSlug(movie))}`;
}

export function getWatchCanonicalPath(movie: Pick<MovieItem, 'id' | 'slug' | 'title'>): string {
  return `/watch/${encodeURIComponent(getMovieSlug(movie))}`;
}

export function getGenrePath(genreName: string): string {
  return `/genre/${encodeURIComponent(slugifyText(genreName))}`;
}

export function resolveGenreProfile(genreSlug: string): GenreSeoProfile {
  const cleanSlug = slugifyText(decodeURIComponent(genreSlug || ''));
  if (GENRE_SEO_PROFILES[cleanSlug]) {
    return GENRE_SEO_PROFILES[cleanSlug];
  }
  const readable = cleanSlug
    .split('-')
    .filter(Boolean)
    .map(w => w.charAt(0).toUpperCase() + w.slice(1))
    .join(' ') || 'Movies';
  return {
    name: readable,
    slug: cleanSlug || 'movies',
    headline: `${readable} Movies & Series`,
    metaDescription: `Discover ${readable} movies, Hindi & international films, and TV series on CINEVERSE with synopses, cast credits, release years, and watch links.`,
    intro: `Browse published ${readable} titles in the CINEVERSE catalog with detailed overviews, language filters including Hindi, Urdu, and English, and related genre suggestions.`,
    relatedGenres: ['Action', 'Sci-Fi', 'Thriller', 'Drama']
  };
}

export function trimDescriptionAtWordBoundary(text: string, maxLength = 158): string {
  const clean = (text || '').replace(/\s+/g, ' ').trim();
  if (clean.length <= maxLength) return clean;
  const sliced = clean.slice(0, maxLength - 1);
  const lastSpace = sliced.lastIndexOf(' ');
  return (lastSpace > 80 ? sliced.slice(0, lastSpace) : sliced).trim() + '…';
}

/**
 * Generates a unique, factual meta description per movie or TV series without fabricating details.
 */
export function buildUniqueMovieMetaDescription(movie: MovieItem): string {
  const yearPart = movie.releaseYear ? ` (${movie.releaseYear})` : '';
  const mediaLabel = movie.type === 'tv' ? 'TV series' : 'movie';
  const genresText = (movie.genres || []).slice(0, 2).join(' & ');
  const langParts = [movie.language, movie.originalLanguage].filter(
    (val, idx, arr): val is string => Boolean(val && val.trim()) && arr.indexOf(val) === idx
  );
  const langText = langParts.length > 0 ? ` in ${langParts.join(' / ')}` : '';
  const cleanSynopsis = (movie.synopsis || '').replace(/\s+/g, ' ').trim();

  if (cleanSynopsis.length >= 75) {
    const prefix = `${movie.title}${yearPart}${langText}: `;
    if (prefix.length + cleanSynopsis.length <= 158) {
      return `${prefix}${cleanSynopsis}`;
    }
    return trimDescriptionAtWordBoundary(`${prefix}${cleanSynopsis}`, 158);
  }

  const castPart =
    movie.cast && movie.cast.length > 0
      ? ` starring ${movie.cast.slice(0, 2).map(c => c.name).join(', ')}`
      : '';
  const genrePart = genresText ? `${genresText} ${mediaLabel}` : mediaLabel;

  const fallback = cleanSynopsis
    ? `${movie.title}${yearPart} — ${genrePart}${langText}. ${cleanSynopsis} View cast, details & watch options on CINEVERSE.`
    : `Explore ${movie.title}${yearPart}, a ${genrePart}${langText}${castPart}. View story overview, cast, genres & watch links on CINEVERSE.`;

  return trimDescriptionAtWordBoundary(fallback, 158);
}
