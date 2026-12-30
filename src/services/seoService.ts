import { MovieItem } from '../types/movie';
import {
  COLLECTION_DEFINITIONS,
  GENRE_SEO_PROFILES,
  buildUniqueMovieMetaDescription,
  getMovieCanonicalPath,
  getMovieSlug,
  getWatchCanonicalPath,
  resolveGenreProfile,
  slugifyText,
  trimDescriptionAtWordBoundary
} from '../data/seoKeywords';
import { getMoviesForCategory } from '../utils/smartCategories';
import { parseYoutubeEmbedUrl } from './streamingService';
import { getCountryBySlug } from '../data/worldwideCountries';

export interface SeoHeadConfig {
  title: string;
  description: string;
  canonicalPath: string;
  robots?: 'index, follow' | 'noindex, follow' | 'noindex, nofollow';
  ogType?: 'website' | 'video.movie' | 'video.tv_show' | 'article';
  image?: string;
  keywords?: string;
  structuredData?: Record<string, any>[];
}

export type SeoRouteInput =
  | { kind: 'home' }
  | { kind: 'movies' }
  | { kind: 'tv' }
  | { kind: 'trending' }
  | { kind: 'categories' }
  | { kind: 'genre'; slug: string }
  | { kind: 'collection'; slug: string }
  | { kind: 'world-cinema' }
  | { kind: 'country'; slug: string }
  | { kind: 'movie'; slugOrId: string }
  | { kind: 'watch'; slugOrId: string }
  | { kind: 'search'; q?: string }
  | { kind: 'watchlist' }
  | { kind: 'subscription' }
  | { kind: 'profile' }
  | { kind: 'about' }
  | { kind: 'contact' }
  | { kind: 'privacy-policy' }
  | { kind: 'terms' }
  | { kind: 'admin' }
  | { kind: 'after-dark' }
  | { kind: 'after-dark-watch'; itemId: string }
  | { kind: 'not-found'; path: string };

export const DEFAULT_HOME_TITLE =
  'Cinverse Movies - Movies & Entertainment';

export const DEFAULT_DESCRIPTION =
  'Watch and discover movies, Bollywood cinema, Pakistani dramas, Hindi web series, and international entertainment on Cinverse Movies with verified streaming links.';

const ALTERNATE_LOCALES = ['hi_IN', 'ur_PK', 'en_IN', 'en_PK', 'en_GB'] as const;

function upsertMetaTag(attr: 'name' | 'property', key: string, content: string) {
  if (typeof document === 'undefined') return;
  let el = document.head.querySelector<HTMLMetaElement>(`meta[${attr}="${key}"]`);
  if (!el) {
    el = document.createElement('meta');
    el.setAttribute(attr, key);
    document.head.appendChild(el);
  }
  el.setAttribute('content', content);
}

function upsertLinkTag(rel: string, href: string) {
  if (typeof document === 'undefined') return;
  let el = document.head.querySelector<HTMLLinkElement>(`link[rel="${rel}"]`);
  if (!el) {
    el = document.createElement('link');
    el.setAttribute('rel', rel);
    document.head.appendChild(el);
  }
  el.setAttribute('href', href);
}

function getBaseOrigin(originOverride?: string): string {
  if (originOverride && /^https?:\/\//i.test(originOverride.trim())) {
    const trimmed = originOverride.trim().replace(/\/+$/, '');
    if (!trimmed.includes('asia-east1.run.app') && !trimmed.includes('localhost')) {
      return trimmed;
    }
  }
  if (typeof window !== 'undefined' && window.location?.origin) {
    const loc = window.location.origin;
    if (!loc.includes('asia-east1.run.app') && !loc.includes('localhost')) {
      return loc;
    }
  }
  return 'https://cinversemovies.netlify.app';
}

export function resolveAbsoluteUrl(pathOrUrl: string, originOverride?: string): string {
  const base = getBaseOrigin(originOverride);
  if (!pathOrUrl) return `${base}/`;
  if (/^https?:\/\//i.test(pathOrUrl)) return pathOrUrl;
  const normalizedPath = pathOrUrl.startsWith('/') ? pathOrUrl : `/${pathOrUrl}`;
  return `${base}${normalizedPath}`;
}

export function toIsoDuration(raw?: string): string | undefined {
  if (!raw) return undefined;
  const normalized = raw.trim().toLowerCase();
  const hoursMatch = normalized.match(/(\d+)\s*h/);
  const minsMatch = normalized.match(/(\d+)\s*m/);
  const hours = hoursMatch ? Number(hoursMatch[1]) : 0;
  const mins = minsMatch ? Number(minsMatch[1]) : 0;
  if (hours > 0 || mins > 0) {
    return `PT${hours > 0 ? `${hours}H` : ''}${mins > 0 ? `${mins}M` : ''}`;
  }
  return undefined;
}

export function buildBreadcrumbSchema(
  items: Array<{ name: string; path: string }>,
  originOverride?: string
): Record<string, any> {
  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: items.map((item, idx) => ({
      '@type': 'ListItem',
      position: idx + 1,
      name: item.name,
      item: resolveAbsoluteUrl(item.path, originOverride)
    }))
  };
}

export function buildWebsiteAndOrgSchemas(originOverride?: string): Record<string, any>[] {
  const origin = getBaseOrigin(originOverride);
  return [
    {
      '@context': 'https://schema.org',
      '@type': 'WebSite',
      name: 'CINVERSE MOVIES',
      alternateName: ['Cinverse Movies', 'Cinverse', 'CINEVERSE', 'CINEVERSE MOVIES'],
      url: `${origin}/`,
      inLanguage: ['en', 'hi', 'ur'],
      description: DEFAULT_DESCRIPTION,
      potentialAction: {
        '@type': 'SearchAction',
        target: `${origin}/search?q={search_term_string}`,
        'query-input': 'required name=search_term_string'
      }
    },
    {
      '@context': 'https://schema.org',
      '@type': 'Organization',
      name: 'CINVERSE MOVIES',
      alternateName: 'Cinverse Movies',
      url: `${origin}/`,
      logo: resolveAbsoluteUrl('/icon-512.png', originOverride),
      email: 'novafx22007@gmail.com',
      contactPoint: {
        '@type': 'ContactPoint',
        contactType: 'customer support',
        email: 'novafx22007@gmail.com',
        url: resolveAbsoluteUrl('/contact', originOverride)
      }
    }
  ];
}

export function buildMovieSchemas(
  movie: MovieItem,
  originOverride?: string
): Record<string, any>[] {
  const canonicalUrl = resolveAbsoluteUrl(getMovieCanonicalPath(movie), originOverride);
  const imageUrl =
    movie.posterUrl || movie.backdropUrl
      ? resolveAbsoluteUrl(movie.posterUrl || movie.backdropUrl, originOverride)
      : undefined;
  const isTv = movie.type === 'tv';

  const languages = [movie.language, movie.originalLanguage]
    .map(l => (l || '').trim())
    .filter((l, idx, arr) => Boolean(l) && arr.indexOf(l) === idx);

  const primarySchema: Record<string, any> = {
    '@context': 'https://schema.org',
    '@type': isTv ? 'TVSeries' : 'Movie',
    name: movie.title,
    url: canonicalUrl,
    description:
      movie.synopsis?.trim() ||
      buildUniqueMovieMetaDescription(movie),
    genre: movie.genres && movie.genres.length > 0 ? movie.genres : ['Movies'],
    inLanguage: languages.length > 1 ? languages : languages[0] || 'English'
  };

  if (imageUrl) {
    primarySchema.image = imageUrl;
  }

  if (movie.releaseDate) {
    primarySchema.datePublished = movie.releaseDate;
  } else if (movie.releaseYear) {
    primarySchema.datePublished = `${movie.releaseYear}-01-01`;
  }

  const isoDuration = !isTv ? toIsoDuration(movie.runtime || movie.duration) : undefined;
  if (isoDuration) {
    primarySchema.duration = isoDuration;
  }

  if (movie.director) {
    primarySchema.director = {
      '@type': 'Person',
      name: movie.director
    };
  }

  if (movie.cast && movie.cast.length > 0) {
    primarySchema.actor = movie.cast.slice(0, 10).map(actor => ({
      '@type': 'Person',
      name: actor.name
    }));
  }

  // Only include aggregateRating when actual user reviews exist (never invent fake ratings)
  if (movie.reviews && movie.reviews.length > 0) {
    const avg =
      movie.reviews.reduce((sum, r) => sum + (Number(r.rating) || 0), 0) / movie.reviews.length;
    if (avg > 0) {
      primarySchema.aggregateRating = {
        '@type': 'AggregateRating',
        ratingValue: Number(avg.toFixed(1)),
        bestRating: 5,
        worstRating: 1,
        ratingCount: movie.reviews.length
      };
    }
  }

  if (isTv && movie.seasons && movie.seasons.length > 0) {
    primarySchema.numberOfSeasons = movie.seasons.length;
    primarySchema.numberOfEpisodes = movie.seasons.reduce(
      (sum, s) => sum + (s.episodes ? s.episodes.length : 0),
      0
    );

    primarySchema.containsSeason = movie.seasons.slice(0, 10).map(season => {
      const seasonObj: Record<string, any> = {
        '@type': 'TVSeason',
        name: season.title || `Season ${season.seasonNumber}`,
        seasonNumber: season.seasonNumber
      };
      if (season.episodes && season.episodes.length > 0) {
        seasonObj.numberOfEpisodes = season.episodes.length;
        seasonObj.episode = season.episodes.slice(0, 25).map(ep => {
          const epObj: Record<string, any> = {
            '@type': 'TVEpisode',
            name: ep.title,
            episodeNumber: ep.episodeNumber
          };
          if (ep.synopsis) epObj.description = ep.synopsis;
          if (ep.airDate) epObj.datePublished = ep.airDate;
          const epIso = toIsoDuration(ep.duration);
          if (epIso) epObj.timeRequired = epIso;
          return epObj;
        });
      }
      return seasonObj;
    });
  }

  const schemas: Record<string, any>[] = [primarySchema];

  // Emit VideoObject ONLY when an actual trailer embed or direct playable stream URL exists
  const trailerEmbed = parseYoutubeEmbedUrl(movie.trailerUrl);
  const directStream =
    movie.streamingMode === 'direct' && movie.streamUrl && /^https?:\/\//i.test(movie.streamUrl)
      ? movie.streamUrl
      : undefined;

  if (trailerEmbed || directStream) {
    const videoSchema: Record<string, any> = {
      '@context': 'https://schema.org',
      '@type': 'VideoObject',
      name: directStream ? `${movie.title} — Stream` : `${movie.title} — Official Trailer`,
      description:
        movie.synopsis?.trim() ||
        `Watch ${movie.title} (${movie.releaseYear || ''}) trailer and details on CINEVERSE.`,
      uploadDate:
        movie.createdAt ||
        (movie.releaseYear ? `${movie.releaseYear}-01-01T00:00:00Z` : new Date().toISOString())
    };
    if (imageUrl) {
      videoSchema.thumbnailUrl = [imageUrl];
    }
    if (directStream) {
      videoSchema.contentUrl = directStream;
    } else if (trailerEmbed) {
      videoSchema.embedUrl = trailerEmbed;
    }
    schemas.push(videoSchema);
  }

  return schemas;
}

export function computeRouteSeoMeta(
  route: SeoRouteInput,
  publishedMovies: MovieItem[],
  options?: {
    origin?: string;
    isLoading?: boolean;
    searchQuery?: string;
    activeDetailMovie?: MovieItem | null;
  }
): SeoHeadConfig {
  const origin = options?.origin;
  const isLoading = Boolean(options?.isLoading);
  const searchQuery = options?.searchQuery || '';

  if (route.kind === 'home') {
    return {
      title: DEFAULT_HOME_TITLE,
      description: DEFAULT_DESCRIPTION,
      canonicalPath: '/',
      robots: 'index, follow',
      keywords:
        'Cinverse Movies, Cinverse, Hindi Movies, Bollywood Movies, Hindi Dubbed Movies, Hindi Cinema, Urdu Movies, Pakistani Movies, Pakistani Dramas, Hindi Web Series, Movie Discovery, TV Series Discovery, Where to Watch Movies',
      structuredData: []
    };
  }

  if (route.kind === 'movies') {
    const movieCount = publishedMovies.filter(m => m.type === 'movie').length;
    return {
      title: 'Hindi, Urdu & International Movies Catalog — CINEVERSE',
      description:
        'Browse Hindi movies, Bollywood films, Urdu cinema, and international movies on CINEVERSE by genre, language, and year with cast details and watch links.',
      canonicalPath: '/movies',
      robots: 'index, follow',
      keywords:
        'Hindi movies, Bollywood movies, Hindi dubbed movies, Urdu movies, Pakistani movies, movie catalog, where to watch movies',
      structuredData: [
        buildBreadcrumbSchema(
          [
            { name: 'Home', path: '/' },
            { name: 'Movies', path: '/movies' }
          ],
          origin
        ),
        {
          '@context': 'https://schema.org',
          '@type': 'CollectionPage',
          name: 'CINEVERSE Movies Catalog',
          url: resolveAbsoluteUrl('/movies', origin),
          numberOfItems: movieCount
        }
      ]
    };
  }

  if (route.kind === 'tv') {
    const tvCount = publishedMovies.filter(m => m.type === 'tv').length;
    return {
      title: 'Hindi Web Series, Pakistani Dramas & TV Series — CINEVERSE',
      description:
        'Explore Hindi web series, Pakistani dramas, and multi-season TV series on CINEVERSE with episode guides, cast credits, trailers, and watch options.',
      canonicalPath: '/tv-series',
      robots: 'index, follow',
      keywords:
        'Hindi web series, Hindi TV series, Pakistani dramas, Urdu web series, TV series discovery',
      structuredData: [
        buildBreadcrumbSchema(
          [
            { name: 'Home', path: '/' },
            { name: 'TV Series', path: '/tv-series' }
          ],
          origin
        ),
        {
          '@context': 'https://schema.org',
          '@type': 'CollectionPage',
          name: 'CINEVERSE TV Series & Web Series',
          url: resolveAbsoluteUrl('/tv-series', origin),
          numberOfItems: tvCount
        }
      ]
    };
  }

  if (route.kind === 'trending') {
    return {
      title: 'Trending Hindi Movies, Dramas & Featured Releases — CINEVERSE',
      description:
        'Browse trending Hindi cinema, Bollywood releases, Pakistani dramas, and featured international titles across the CINEVERSE catalog.',
      canonicalPath: '/trending',
      robots: 'index, follow',
      structuredData: [
        buildBreadcrumbSchema(
          [
            { name: 'Home', path: '/' },
            { name: 'Trending', path: '/trending' }
          ],
          origin
        ),
        {
          '@context': 'https://schema.org',
          '@type': 'CollectionPage',
          name: 'Trending Worldwide Movies & Series',
          url: resolveAbsoluteUrl('/trending', origin)
        }
      ]
    };
  }

  if (route.kind === 'categories') {
    return {
      title: 'Movie Genres & Categories — Action, Thriller, Drama & More | CINEVERSE',
      description:
        'Explore curated movie and TV genres on CINEVERSE including Action, Drama, Romance, Thriller, Horror, Comedy, Sci-Fi, Adventure, and Documentary.',
      canonicalPath: '/categories',
      robots: 'index, follow',
      structuredData: [
        buildBreadcrumbSchema(
          [
            { name: 'Home', path: '/' },
            { name: 'Categories', path: '/categories' }
          ],
          origin
        ),
        {
          '@context': 'https://schema.org',
          '@type': 'CollectionPage',
          name: 'Movie Genres & Categories',
          url: resolveAbsoluteUrl('/categories', origin)
        }
      ]
    };
  }

  if (route.kind === 'genre') {
    const profile = resolveGenreProfile(route.slug);
    const isNoiseMoviesSlug = profile.slug === 'movies';
    const isKnown = !isNoiseMoviesSlug && Boolean(GENRE_SEO_PROFILES[profile.slug]);
    const smartMatches = getMoviesForCategory(publishedMovies, profile.name);
    const hasMatches =
      smartMatches.length > 0 ||
      publishedMovies.some(m =>
        (m.genres || []).some(g => slugifyText(g) === profile.slug)
      );
    const canonicalPath = isNoiseMoviesSlug ? '/movies' : `/genre/${profile.slug}`;
    return {
      title: `${profile.name} Movies & Series — Discover ${profile.name} Cinema | CINEVERSE`,
      description: profile.metaDescription,
      canonicalPath,
      robots: isNoiseMoviesSlug || isKnown || hasMatches || isLoading ? 'index, follow' : 'noindex, follow',
      keywords: `${profile.name.toLowerCase()} movies, Hindi ${profile.name.toLowerCase()} movies, watch ${profile.name.toLowerCase()} films online, CINEVERSE ${profile.name.toLowerCase()}`,
      structuredData: [
        buildBreadcrumbSchema(
          [
            { name: 'Home', path: '/' },
            { name: 'Categories', path: '/categories' },
            { name: `${profile.name} Movies`, path: canonicalPath }
          ],
          origin
        ),
        {
          '@context': 'https://schema.org',
          '@type': 'CollectionPage',
          name: profile.headline,
          url: resolveAbsoluteUrl(canonicalPath, origin),
          numberOfItems: smartMatches.length
        }
      ]
    };
  }

  if (route.kind === 'collection') {
    const col = COLLECTION_DEFINITIONS[route.slug];
    if (col) {
      return {
        title: col.seoTitle,
        description: col.metaDescription,
        canonicalPath: `/collections/${col.slug}`,
        robots: 'index, follow',
        structuredData: [
          buildBreadcrumbSchema(
            [
              { name: 'Home', path: '/' },
              { name: col.title, path: `/collections/${col.slug}` }
            ],
            origin
          ),
          {
            '@context': 'https://schema.org',
            '@type': 'CollectionPage',
            name: col.heading,
            url: resolveAbsoluteUrl(`/collections/${col.slug}`, origin)
          }
        ]
      };
    }
  }

  if (route.kind === 'world-cinema') {
    return {
      title: 'World Cinema — Country TV Channels Directory | CINEVERSE',
      description:
        'Explore official country-wise TV channels, live television broadcasts, and international networks across Pakistan, India, USA, UK, Turkey, Korea, Japan, and more on CINEVERSE.',
      canonicalPath: '/world-cinema',
      robots: 'index, follow',
      keywords:
        'Country TV Channels, World Cinema TV, Watch TV Channels Online, Live TV Streams, International TV Directory, CINEVERSE',
      structuredData: [
        buildBreadcrumbSchema(
          [
            { name: 'Home', path: '/' },
            { name: 'World Cinema', path: '/world-cinema' }
          ],
          origin
        ),
        {
          '@context': 'https://schema.org',
          '@type': 'CollectionPage',
          name: 'World Cinema & Country TV Directory',
          url: resolveAbsoluteUrl('/world-cinema', origin)
        }
      ]
    };
  }

  if (route.kind === 'country') {
    const country = getCountryBySlug(route.slug);
    if (country) {
      const countryTitles = publishedMovies.filter(
        m => m.countryOfOrigin?.toUpperCase() === country.code.toUpperCase()
      );
      return {
        title: `${country.name} Cinema, Movies & Dramas (${country.nativeName}) | CINEVERSE`,
        description: `Explore authentic ${country.name} cinema, ${country.filmIndustry}, prominent directors, and top ${country.primaryLanguage} movies & television serials on CINEVERSE.`,
        canonicalPath: `/country/${country.slug}`,
        robots: 'index, follow',
        keywords: `${country.name} movies, ${country.primaryLanguage} cinema, ${country.filmIndustry}, watch ${country.name} films online, ${country.nativeName} entertainment`,
        structuredData: [
          buildBreadcrumbSchema(
            [
              { name: 'Home', path: '/' },
              { name: 'Worldwide Cinema', path: '/#worldwide' },
              { name: `${country.name} Cinema`, path: `/country/${country.slug}` }
            ],
            origin
          ),
          {
            '@context': 'https://schema.org',
            '@type': 'CollectionPage',
            name: `${country.name} Cinema & Entertainment`,
            description: country.description,
            url: resolveAbsoluteUrl(`/country/${country.slug}`, origin),
            inLanguage: country.primaryLanguageCode,
            about: {
              '@type': 'Country',
              name: country.name,
              alternateName: country.nativeName,
            },
            numberOfItems: countryTitles.length,
          }
        ]
      };
    }
  }

  if (route.kind === 'movie') {
    const detailMovie =
      options?.activeDetailMovie ??
      publishedMovies.find(m => {
        const needle = route.slugOrId.toLowerCase();
        return (
          getMovieSlug(m).toLowerCase() === needle ||
          m.id.toLowerCase() === needle ||
          (m.slug && m.slug.toLowerCase() === needle)
        );
      }) ??
      null;

    if (detailMovie) {
      const yearPart = detailMovie.releaseYear ? ` (${detailMovie.releaseYear})` : '';
      const mediaLabel = detailMovie.type === 'tv' ? 'TV Series' : 'Movie';
      const canonical = getMovieCanonicalPath(detailMovie);
      const breadcrumb = buildBreadcrumbSchema(
        [
          { name: 'Home', path: '/' },
          {
            name: detailMovie.type === 'tv' ? 'TV Series' : 'Movies',
            path: detailMovie.type === 'tv' ? '/tv-series' : '/movies'
          },
          { name: detailMovie.title, path: canonical }
        ],
        origin
      );
      return {
        title: `${detailMovie.title}${yearPart} – ${mediaLabel} Details & Where to Watch | CINEVERSE`,
        description: buildUniqueMovieMetaDescription(detailMovie),
        canonicalPath: canonical,
        robots: 'index, follow',
        ogType: detailMovie.type === 'tv' ? 'video.tv_show' : 'video.movie',
        image: detailMovie.posterUrl || detailMovie.backdropUrl,
        keywords: [
          detailMovie.title,
          ...(detailMovie.genres || []),
          detailMovie.language || 'English',
          detailMovie.originalLanguage || '',
          mediaLabel,
          'Movie Details',
          'Where to Watch'
        ]
          .filter(Boolean)
          .join(', '),
        structuredData: [breadcrumb, ...buildMovieSchemas(detailMovie, origin)]
      };
    }

    if (!isLoading) {
      return {
        title: 'Title Not Found — CINEVERSE',
        description: 'The requested movie or TV series could not be found in the CINEVERSE catalog.',
        canonicalPath: `/movie/${route.slugOrId}`,
        robots: 'noindex, nofollow'
      };
    }
  }

  if (route.kind === 'watch') {
    const watchMovie =
      options?.activeDetailMovie ??
      publishedMovies.find(m => {
        const needle = route.slugOrId.toLowerCase();
        return (
          getMovieSlug(m).toLowerCase() === needle ||
          m.id.toLowerCase() === needle ||
          (m.slug && m.slug.toLowerCase() === needle)
        );
      }) ??
      null;

    if (watchMovie) {
      const yearPart = watchMovie.releaseYear ? ` (${watchMovie.releaseYear})` : '';
      const watchPath = getWatchCanonicalPath(watchMovie);
      const breadcrumb = buildBreadcrumbSchema(
        [
          { name: 'Home', path: '/' },
          { name: watchMovie.title, path: getMovieCanonicalPath(watchMovie) },
          { name: `Watch ${watchMovie.title}`, path: watchPath }
        ],
        origin
      );
      return {
        title: `Watch ${watchMovie.title}${yearPart} — CINEVERSE Movies`,
        description: buildUniqueMovieMetaDescription(watchMovie),
        canonicalPath: watchPath,
        robots: 'index, follow',
        ogType: watchMovie.type === 'tv' ? 'video.tv_show' : 'video.movie',
        image: watchMovie.backdropUrl || watchMovie.posterUrl,
        keywords: [
          `Watch ${watchMovie.title}`,
          watchMovie.title,
          ...(watchMovie.genres || []),
          watchMovie.language || 'English',
          'CINEVERSE Watch'
        ]
          .filter(Boolean)
          .join(', '),
        structuredData: [breadcrumb, ...buildMovieSchemas(watchMovie, origin)]
      };
    }

    if (!isLoading) {
      return {
        title: 'Watch Title Not Found — CINEVERSE',
        description: 'The requested watch page could not be found in the CINEVERSE catalog.',
        canonicalPath: `/watch/${encodeURIComponent(route.slugOrId)}`,
        robots: 'noindex, nofollow'
      };
    }
  }

  if (route.kind === 'about') {
    return {
      title: 'About CINEVERSE — Hindi, Urdu & International Movie Discovery',
      description:
        'Learn how CINEVERSE helps viewers across Pakistan, India, and worldwide discover movies, TV series, trailers, and authorized watch links.',
      canonicalPath: '/about',
      robots: 'index, follow',
      structuredData: [
        buildBreadcrumbSchema(
          [
            { name: 'Home', path: '/' },
            { name: 'About Us', path: '/about' }
          ],
          origin
        )
      ]
    };
  }

  if (route.kind === 'contact') {
    return {
      title: 'Contact Us — CINEVERSE Support & Inquiries',
      description:
        'Contact the CINEVERSE site administrator for catalog updates, external link feedback, copyright notices, or privacy inquiries.',
      canonicalPath: '/contact',
      robots: 'index, follow',
      structuredData: [
        buildBreadcrumbSchema(
          [
            { name: 'Home', path: '/' },
            { name: 'Contact Us', path: '/contact' }
          ],
          origin
        )
      ]
    };
  }

  if (route.kind === 'privacy-policy') {
    return {
      title: 'Privacy Policy — CINEVERSE',
      description:
        'Read how CINEVERSE handles Google Sign-In, Firebase Authentication, Cloud Firestore data, Cloudinary poster assets, and third-party TeraBox links.',
      canonicalPath: '/privacy-policy',
      robots: 'index, follow',
      structuredData: [
        buildBreadcrumbSchema(
          [
            { name: 'Home', path: '/' },
            { name: 'Privacy Policy', path: '/privacy-policy' }
          ],
          origin
        )
      ]
    };
  }

  if (route.kind === 'terms') {
    return {
      title: 'Terms of Service — CINEVERSE',
      description:
        'Review CINEVERSE Terms of Service covering catalog access, user accounts, Google Sign-In, third-party TeraBox links, and service limitations.',
      canonicalPath: '/terms',
      robots: 'index, follow',
      structuredData: [
        buildBreadcrumbSchema(
          [
            { name: 'Home', path: '/' },
            { name: 'Terms of Service', path: '/terms' }
          ],
          origin
        )
      ]
    };
  }

  if (route.kind === 'search') {
    return {
      title: searchQuery
        ? `Search: ${searchQuery} — CINEVERSE`
        : 'Search Movies & TV Series — CINEVERSE',
      description:
        'Search Hindi, Urdu, and international movies, TV series, actors, directors, and genres across the CINEVERSE catalog.',
      canonicalPath: '/search',
      robots: 'noindex, follow'
    };
  }

  if (route.kind === 'subscription') {
    return {
      title: 'CINEVERSE PREMIUM ACCESS — Subscription & Billing',
      description: 'Manage your CINEVERSE PREMIUM ACCESS membership, payment requests, and downloads/After Dark access.',
      canonicalPath: '/subscription',
      robots: 'noindex, follow'
    };
  }

  if (route.kind === 'watchlist' || route.kind === 'profile' || route.kind === 'admin' || route.kind === 'after-dark' || route.kind === 'after-dark-watch') {
    const isWatch = route.kind === 'after-dark-watch';
    return {
      title: isWatch ? 'CINEVERSE After Dark — Watch 18+ Cinema' : (route.kind === 'after-dark' ? 'CINEVERSE After Dark — 18+ Mature Cinema' : `${route.kind.charAt(0).toUpperCase() + route.kind.slice(1)} — CINEVERSE`),
      description: 'Explore CINEVERSE After Dark 18+ mature cinema and adult entertainment.',
      canonicalPath: isWatch ? `/after-dark/watch/${route.itemId}` : `/${route.kind}`,
      robots: 'noindex, follow'
    };
  }

  return {
    title: 'Page Not Found — CINEVERSE',
    description: 'The requested page could not be found on CINEVERSE.',
    canonicalPath: route.kind === 'not-found' && route.path ? route.path : '/',
    robots: 'noindex, nofollow'
  };
}

export function applySeoHead(config: SeoHeadConfig): void {
  if (typeof document === 'undefined') return;

  const fullTitle = config.title.trim();
  const description = trimDescriptionAtWordBoundary(config.description || DEFAULT_DESCRIPTION, 160);
  const canonicalUrl = resolveAbsoluteUrl(config.canonicalPath);
  const robots = config.robots || 'index, follow';
  const ogImage = config.image
    ? resolveAbsoluteUrl(config.image)
    : resolveAbsoluteUrl('/icon-512.png');

  document.title = fullTitle;

  upsertMetaTag('name', 'description', description);
  upsertMetaTag('name', 'robots', robots);
  if (config.keywords) {
    upsertMetaTag('name', 'keywords', config.keywords);
  }

  upsertLinkTag('canonical', canonicalUrl);

  // OpenGraph
  upsertMetaTag('property', 'og:site_name', 'CINVERSE MOVIES');
  upsertMetaTag('property', 'og:locale', 'en_US');
  upsertMetaTag('property', 'og:type', config.ogType || 'website');
  upsertMetaTag('property', 'og:title', fullTitle);
  upsertMetaTag('property', 'og:description', description);
  upsertMetaTag('property', 'og:url', canonicalUrl);
  upsertMetaTag('property', 'og:image', ogImage);

  // Ensure alternate locales stay clean without duplicating across route transitions
  if (document.head.querySelectorAll('meta[property="og:locale:alternate"]').length === 0) {
    ALTERNATE_LOCALES.forEach(locale => {
      const altEl = document.createElement('meta');
      altEl.setAttribute('property', 'og:locale:alternate');
      altEl.setAttribute('content', locale);
      document.head.appendChild(altEl);
    });
  }

  // Twitter / X
  upsertMetaTag('name', 'twitter:card', 'summary_large_image');
  upsertMetaTag('name', 'twitter:title', fullTitle);
  upsertMetaTag('name', 'twitter:description', description);
  upsertMetaTag('name', 'twitter:image', ogImage);

  // Replace managed JSON-LD structured data script elements
  document.head
    .querySelectorAll('script[type="application/ld+json"][data-cineverse-seo="true"]')
    .forEach(node => node.remove());

  const schemas = [
    ...buildWebsiteAndOrgSchemas(),
    ...(config.structuredData || [])
  ];

  schemas.forEach(schema => {
    const script = document.createElement('script');
    script.type = 'application/ld+json';
    script.setAttribute('data-cineverse-seo', 'true');
    script.textContent = JSON.stringify(schema);
    document.head.appendChild(script);
  });
}
