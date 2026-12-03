import { MovieItem } from '../types/movie';
import { getMovieCanonicalPath } from '../data/seoKeywords';
import { parseYoutubeEmbedUrl } from './streamingService';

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

const DEFAULT_DESCRIPTION =
  'Discover free and authorized movies and TV series on CINEVERSE. Browse genres, synopses, cast credits, trailers, and direct or TeraBox watch links.';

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

function getBaseOrigin(): string {
  if (typeof window !== 'undefined' && window.location?.origin) {
    return window.location.origin;
  }
  return 'https://cineverse.app';
}

export function resolveAbsoluteUrl(pathOrUrl: string): string {
  if (!pathOrUrl) return getBaseOrigin() + '/';
  if (/^https?:\/\//i.test(pathOrUrl)) return pathOrUrl;
  const normalizedPath = pathOrUrl.startsWith('/') ? pathOrUrl : `/${pathOrUrl}`;
  return `${getBaseOrigin()}${normalizedPath}`;
}

export function buildBreadcrumbSchema(items: Array<{ name: string; path: string }>): Record<string, any> {
  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: items.map((item, idx) => ({
      '@type': 'ListItem',
      position: idx + 1,
      name: item.name,
      item: resolveAbsoluteUrl(item.path)
    }))
  };
}

export function buildWebsiteAndOrgSchemas(): Record<string, any>[] {
  const origin = getBaseOrigin();
  return [
    {
      '@context': 'https://schema.org',
      '@type': 'WebSite',
      name: 'CINEVERSE',
      url: `${origin}/`,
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
      name: 'CINEVERSE',
      url: `${origin}/`,
      email: 'novafx22007@gmail.com',
      sameAs: []
    }
  ];
}

export function buildMovieSchemas(movie: MovieItem): Record<string, any>[] {
  const canonicalUrl = resolveAbsoluteUrl(getMovieCanonicalPath(movie));
  const imageUrl = movie.posterUrl || movie.backdropUrl
    ? resolveAbsoluteUrl(movie.posterUrl || movie.backdropUrl)
    : undefined;
  const isTv = movie.type === 'tv';

  const primarySchema: Record<string, any> = {
    '@context': 'https://schema.org',
    '@type': isTv ? 'TVSeries' : 'Movie',
    name: movie.title,
    url: canonicalUrl,
    description:
      movie.synopsis?.trim() ||
      `Explore ${movie.title} (${movie.releaseYear || 'Feature'}) on CINEVERSE including cast, genres, and viewing options.`,
    genre: movie.genres && movie.genres.length > 0 ? movie.genres : ['Movies'],
    inLanguage: movie.language || 'English'
  };

  if (imageUrl) {
    primarySchema.image = imageUrl;
  }

  if (movie.releaseDate) {
    primarySchema.datePublished = movie.releaseDate;
  } else if (movie.releaseYear) {
    primarySchema.datePublished = `${movie.releaseYear}-01-01`;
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
        `Watch ${movie.title} (${movie.releaseYear || ''}) on CINEVERSE.`,
      uploadDate: movie.createdAt || (movie.releaseYear ? `${movie.releaseYear}-01-01T00:00:00Z` : new Date().toISOString())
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

export function applySeoHead(config: SeoHeadConfig): void {
  if (typeof document === 'undefined') return;

  const fullTitle = config.title.trim();
  const description = (config.description || DEFAULT_DESCRIPTION).trim().slice(0, 160);
  const canonicalUrl = resolveAbsoluteUrl(config.canonicalPath);
  const robots = config.robots || 'index, follow';
  const ogImage = config.image
    ? resolveAbsoluteUrl(config.image)
    : resolveAbsoluteUrl('/src/assets/images/cineverse_hero_banner_1796158796455.jpg');

  document.title = fullTitle;

  upsertMetaTag('name', 'description', description);
  upsertMetaTag('name', 'robots', robots);
  if (config.keywords) {
    upsertMetaTag('name', 'keywords', config.keywords);
  }

  upsertLinkTag('canonical', canonicalUrl);

  // OpenGraph
  upsertMetaTag('property', 'og:site_name', 'CINEVERSE');
  upsertMetaTag('property', 'og:type', config.ogType || 'website');
  upsertMetaTag('property', 'og:title', fullTitle);
  upsertMetaTag('property', 'og:description', description);
  upsertMetaTag('property', 'og:url', canonicalUrl);
  upsertMetaTag('property', 'og:image', ogImage);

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
