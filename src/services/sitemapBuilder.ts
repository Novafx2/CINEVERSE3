import { MovieItem } from '../types/movie';
import { mockMovies } from '../data/mockMovies';
import { getAllCountries } from '../data/worldwideCountries';
import {
  COLLECTION_DEFINITIONS,
  GENRE_SEO_PROFILES,
  getGenrePath,
  getMovieCanonicalPath,
  slugifyText
} from '../data/seoKeywords';
import { isPublishedContent } from './searchService';

import { CINEVERSE_CATEGORIES, getMoviesForCategory } from '../utils/smartCategories';

export interface FirebaseConfigSubset {
  projectId: string;
  firestoreDatabaseId?: string;
}

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function normalizeOrigin(siteOrigin: string): string {
  const cleaned = (siteOrigin || '').trim().replace(/\/+$/, '');
  if (
    /^https?:\/\//i.test(cleaned) &&
    !cleaned.includes('asia-east1.run.app') &&
    !cleaned.includes('localhost')
  ) {
    return cleaned;
  }
  return 'https://cinversemovies.netlify.app';
}

function extractStringField(fields: Record<string, any>, key: string): string | undefined {
  const val = fields?.[key];
  return typeof val?.stringValue === 'string' ? val.stringValue : undefined;
}

function extractStringArrayField(fields: Record<string, any>, key: string): string[] {
  const values = fields?.[key]?.arrayValue?.values;
  if (!Array.isArray(values)) return [];
  return values
    .map((entry: any) => (typeof entry?.stringValue === 'string' ? entry.stringValue : ''))
    .filter(Boolean);
}

function extractCastArrayField(fields: Record<string, any>): MovieItem['cast'] {
  const values = fields?.cast?.arrayValue?.values;
  if (!Array.isArray(values)) return [];
  const list: MovieItem['cast'] = [];
  for (const entry of values) {
    if (typeof entry?.stringValue === 'string' && entry.stringValue.trim()) {
      list.push({ name: entry.stringValue.trim(), role: '', avatar: '' });
    } else if (entry?.mapValue?.fields) {
      const name = extractStringField(entry.mapValue.fields, 'name') || '';
      const role = extractStringField(entry.mapValue.fields, 'role') || '';
      const avatar = extractStringField(entry.mapValue.fields, 'avatar') || '';
      if (name.trim()) {
        list.push({ name: name.trim(), role: role.trim(), avatar });
      }
    }
  }
  return list;
}

/**
 * Queries Firestore REST API directly for published movies so build scripts and Node servers
 * fetch live catalog entries without leaving open Firebase SDK sockets or gRPC timers.
 */
export async function fetchPublishedCatalogForSitemap(
  firebaseConfig: FirebaseConfigSubset
): Promise<MovieItem[]> {
  if (!firebaseConfig?.projectId) {
    return mockMovies.filter(isPublishedContent);
  }

  const databaseId =
    firebaseConfig.firestoreDatabaseId || 'ai-studio-cineverse-3f134967-5e9f-46c9-a48b-ceeffbb9e0be';
  const endpoint = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
    firebaseConfig.projectId
  )}/databases/${encodeURIComponent(databaseId)}/documents:runQuery`;

  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 5000);

    const response = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: controller.signal,
      body: JSON.stringify({
        structuredQuery: {
          from: [{ collectionId: 'movies' }],
          where: {
            fieldFilter: {
              field: { fieldPath: 'status' },
              op: 'EQUAL',
              value: { stringValue: 'published' }
            }
          }
        }
      })
    });

    clearTimeout(timeout);

    if (!response.ok) {
      return mockMovies.filter(isPublishedContent);
    }

    const rows = (await response.json()) as Array<{ document?: { name: string; fields?: Record<string, any>; updateTime?: string } }>;
    const parsed: MovieItem[] = [];

    for (const row of rows) {
      if (!row.document?.fields) continue;
      const fields = row.document.fields;
      const docId = row.document.name.split('/').pop() || '';
      const title = extractStringField(fields, 'title');
      if (!docId || !title) continue;

      const status = (extractStringField(fields, 'status') || 'published') as MovieItem['status'];
      const publishingStatus = (extractStringField(fields, 'publishingStatus') || status) as MovieItem['publishingStatus'];

      const item: MovieItem = {
        id: docId,
        title,
        slug: extractStringField(fields, 'slug'),
        type: extractStringField(fields, 'type') === 'tv' ? 'tv' : 'movie',
        synopsis: extractStringField(fields, 'synopsis') || '',
        releaseYear: Number(fields.releaseYear?.integerValue || fields.releaseYear?.doubleValue || 2026),
        releaseDate: extractStringField(fields, 'releaseDate'),
        duration: extractStringField(fields, 'duration') || '',
        runtime: extractStringField(fields, 'runtime') || '',
        rating: extractStringField(fields, 'rating') || '',
        imdbRating: Number(fields.imdbRating?.doubleValue || fields.imdbRating?.integerValue || 0),
        matchScore: Number(fields.matchScore?.integerValue || 0),
        popularity: Number(fields.popularity?.integerValue || fields.popularity?.doubleValue || 0),
        language: extractStringField(fields, 'language') || '',
        originalLanguage: extractStringField(fields, 'originalLanguage') || '',
        countryOfOrigin: extractStringField(fields, 'countryOfOrigin'),
        genres: extractStringArrayField(fields, 'genres'),
        cast: extractCastArrayField(fields),
        director: extractStringField(fields, 'director') || '',
        posterUrl: extractStringField(fields, 'posterUrl') || '',
        backdropUrl: extractStringField(fields, 'backdropUrl') || '',
        trailerUrl: extractStringField(fields, 'trailerUrl') || '',
        featured: Boolean(fields.featured?.booleanValue),
        trending: Boolean(fields.trending?.booleanValue),
        reviews: [],
        status,
        publishingStatus,
        createdAt: extractStringField(fields, 'createdAt'),
        updatedAt: extractStringField(fields, 'updatedAt') || row.document.updateTime
      };

      if (isPublishedContent(item)) {
        parsed.push(item);
      }
    }

    return parsed.length > 0 ? parsed : mockMovies.filter(isPublishedContent);
  } catch {
    return mockMovies.filter(isPublishedContent);
  }
}

interface SitemapUrlEntry {
  loc: string;
  lastmod?: string;
  changefreq: 'daily' | 'weekly' | 'monthly';
  priority: string;
}

const EXCLUDED_RAW_GENRE_SLUGS = new Set(['movies', 'movie', 'tv', 'series', 'all']);

export function buildSitemapXml(siteOrigin: string, publishedMovies: MovieItem[]): string {
  const origin = normalizeOrigin(siteOrigin);
  const todayIso = new Date().toISOString().split('T')[0];

  const entries: SitemapUrlEntry[] = [
    { loc: `${origin}/`, lastmod: todayIso, changefreq: 'daily', priority: '1.0' },
    { loc: `${origin}/movies`, lastmod: todayIso, changefreq: 'daily', priority: '0.9' },
    { loc: `${origin}/tv-series`, lastmod: todayIso, changefreq: 'daily', priority: '0.9' },
    { loc: `${origin}/trending`, lastmod: todayIso, changefreq: 'daily', priority: '0.8' },
    { loc: `${origin}/categories`, lastmod: todayIso, changefreq: 'weekly', priority: '0.8' },
    { loc: `${origin}/world-cinema`, lastmod: todayIso, changefreq: 'daily', priority: '0.85' },
    { loc: `${origin}/about`, lastmod: todayIso, changefreq: 'monthly', priority: '0.6' },
    { loc: `${origin}/contact`, lastmod: todayIso, changefreq: 'monthly', priority: '0.6' },
    { loc: `${origin}/privacy-policy`, lastmod: todayIso, changefreq: 'monthly', priority: '0.5' },
    { loc: `${origin}/terms`, lastmod: todayIso, changefreq: 'monthly', priority: '0.5' }
  ];

  // Curated collections
  Object.values(COLLECTION_DEFINITIONS).forEach(col => {
    entries.push({
      loc: `${origin}/collections/${col.slug}`,
      lastmod: todayIso,
      changefreq: 'weekly',
      priority: '0.8'
    });
  });

  // Country Landing Pages (20+ countries)
  const allCountries = getAllCountries();
  allCountries.forEach(country => {
    entries.push({
      loc: `${origin}/country/${country.slug}`,
      lastmod: todayIso,
      changefreq: 'weekly',
      priority: '0.85'
    });
  });

  // Genre & category hubs: include active genres and smart categories with published titles
  // Exclude noisy non-genre values like 'movies' that duplicate /movies.
  const activePublished = publishedMovies.filter(isPublishedContent);
  const genreSlugs = new Set<string>();
  activePublished.forEach(movie => {
    (movie.genres || []).forEach(g => {
      const slug = slugifyText(g);
      if (slug && !EXCLUDED_RAW_GENRE_SLUGS.has(slug)) genreSlugs.add(slug);
    });
  });
  CINEVERSE_CATEGORIES.forEach(cat => {
    const slug = slugifyText(cat);
    if (slug && !EXCLUDED_RAW_GENRE_SLUGS.has(slug) && getMoviesForCategory(activePublished, cat).length > 0) {
      genreSlugs.add(slug);
    }
  });

  if (genreSlugs.size === 0) {
    Object.keys(GENRE_SEO_PROFILES).forEach(slug => genreSlugs.add(slug));
  }

  Array.from(genreSlugs)
    .sort()
    .forEach(slug => {
      entries.push({
        loc: `${origin}${getGenrePath(slug)}`,
        lastmod: todayIso,
        changefreq: 'weekly',
        priority: '0.7'
      });
    });

  // Published individual Movie & TV Series pages (deduplicated by canonical path)
  const seenPaths = new Set<string>(entries.map(e => e.loc));
  publishedMovies
    .filter(isPublishedContent)
    .forEach(movie => {
      const fullLoc = `${origin}${getMovieCanonicalPath(movie)}`;
      if (seenPaths.has(fullLoc)) return;
      seenPaths.add(fullLoc);

      const rawDate = movie.updatedAt || movie.createdAt;
      const lastmod = rawDate && !Number.isNaN(Date.parse(rawDate))
        ? new Date(rawDate).toISOString().split('T')[0]
        : todayIso;

      entries.push({
        loc: fullLoc,
        lastmod,
        changefreq: 'weekly',
        priority: '0.8'
      });
    });

  const urlBlocks = entries
    .map(entry => {
      const lastmodTag = entry.lastmod ? `\n    <lastmod>${escapeXml(entry.lastmod)}</lastmod>` : '';
      return `  <url>\n    <loc>${escapeXml(entry.loc)}</loc>${lastmodTag}\n    <changefreq>${entry.changefreq}</changefreq>\n    <priority>${entry.priority}</priority>\n  </url>`;
    })
    .join('\n');

  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urlBlocks}\n</urlset>\n`;
}

export function buildRobotsTxt(siteOrigin?: string): string {
  const origin = siteOrigin ? normalizeOrigin(siteOrigin) : '';
  const sitemapLine = origin ? `Sitemap: ${origin}/sitemap.xml` : 'Sitemap: /sitemap.xml';

  return [
    'User-agent: *',
    'Allow: /',
    'Allow: /assets/',
    'Disallow: /admin',
    'Disallow: /profile',
    'Disallow: /watchlist',
    'Disallow: /search',
    'Disallow: /api/',
    '',
    sitemapLine,
    ''
  ].join('\n');
}
