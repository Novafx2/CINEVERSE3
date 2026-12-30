import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import {
  fetchPublishedCatalogForSitemap,
  FirebaseConfigSubset
} from '../src/services/sitemapBuilder';
import { SeoRouteInput } from '../src/services/seoService';
import { renderRouteSeoHtml } from '../src/services/seoHtmlRenderer';
import {
  COLLECTION_DEFINITIONS,
  GENRE_SEO_PROFILES,
  getMovieCanonicalPath,
  getWatchCanonicalPath,
  slugifyText
} from '../src/data/seoKeywords';
import { CINEVERSE_CATEGORIES, getMoviesForCategory } from '../src/utils/smartCategories';
import { getAllCountries } from '../src/data/worldwideCountries';
import { MovieItem } from '../src/types/movie';
import { isPublishedContent } from '../src/services/searchService';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');
const DIST_DIR = path.join(ROOT_DIR, 'dist');

function readFirebaseConfig(): FirebaseConfigSubset {
  try {
    const raw = fs.readFileSync(path.join(ROOT_DIR, 'firebase-applet-config.json'), 'utf-8');
    return JSON.parse(raw) as FirebaseConfigSubset;
  } catch {
    return { projectId: '' };
  }
}

function resolveBuildSiteOrigin(): string {
  const candidates = [
    process.env.SITE_URL,
    process.env.VITE_SITE_URL,
    process.env.URL,
    process.env.DEPLOY_PRIME_URL,
    process.env.APP_URL
  ];

  for (const candidate of candidates) {
    const cleaned = (candidate || '').trim();
    if (
      cleaned &&
      /^https?:\/\//i.test(cleaned) &&
      !cleaned.includes('MY_APP_URL') &&
      !cleaned.includes('asia-east1.run.app') &&
      !cleaned.includes('localhost')
    ) {
      return cleaned.replace(/\/+$/, '');
    }
  }
  return 'https://cinversemovies.netlify.app';
}

async function run() {
  const indexHtmlPath = path.join(DIST_DIR, 'index.html');
  if (!fs.existsSync(indexHtmlPath)) {
    throw new Error('dist/index.html not found. Run vite build before prerender-seo.ts.');
  }

  const template = fs.readFileSync(indexHtmlPath, 'utf-8');
  const origin = resolveBuildSiteOrigin();
  const catalog = await fetchPublishedCatalogForSitemap(readFirebaseConfig());
  const activeCatalog = catalog.filter(isPublishedContent);

  const targets: Array<{ route: SeoRouteInput; activeMovie?: MovieItem }> = [
    { route: { kind: 'home' } },
    { route: { kind: 'movies' } },
    { route: { kind: 'tv' } },
    { route: { kind: 'trending' } },
    { route: { kind: 'categories' } },
    { route: { kind: 'world-cinema' } },
    { route: { kind: 'about' } },
    { route: { kind: 'contact' } },
    { route: { kind: 'privacy-policy' } },
    { route: { kind: 'terms' } },
    // Utility / private routes prerendered with self-canonical & noindex so they never inherit '/' canonical
    { route: { kind: 'search' } },
    { route: { kind: 'watchlist' } },
    { route: { kind: 'profile' } },
    { route: { kind: 'admin' } }
  ];

  Object.values(COLLECTION_DEFINITIONS).forEach((col) => {
    targets.push({ route: { kind: 'collection', slug: col.slug } });
  });

  getAllCountries().forEach((country) => {
    targets.push({ route: { kind: 'country', slug: country.slug } });
  });

  const genreSlugs = new Set<string>(Object.keys(GENRE_SEO_PROFILES));
  activeCatalog.forEach((m) => {
    (m.genres || []).forEach((g) => {
      const s = slugifyText(g);
      if (s && s !== 'movies' && s !== 'movie' && s !== 'tv' && s !== 'series' && s !== 'all') {
        genreSlugs.add(s);
      }
    });
  });
  CINEVERSE_CATEGORIES.forEach((cat) => {
    const s = slugifyText(cat);
    if (s && s !== 'movies' && getMoviesForCategory(activeCatalog, cat).length > 0) {
      genreSlugs.add(s);
    }
  });
  genreSlugs.forEach((slug) => {
    targets.push({ route: { kind: 'genre', slug } });
  });

  const seenMoviePaths = new Set<string>();
  const seenWatchPaths = new Set<string>();
  activeCatalog.forEach((movie) => {
    const canonicalMoviePath = getMovieCanonicalPath(movie);
    if (!seenMoviePaths.has(canonicalMoviePath)) {
      seenMoviePaths.add(canonicalMoviePath);
      targets.push({
        route: { kind: 'movie', slugOrId: movie.slug || movie.id },
        activeMovie: movie
      });
    }

    const canonicalWatchPath = getWatchCanonicalPath(movie);
    if (!seenWatchPaths.has(canonicalWatchPath)) {
      seenWatchPaths.add(canonicalWatchPath);
      targets.push({
        route: { kind: 'watch', slugOrId: movie.slug || movie.id },
        activeMovie: movie
      });
    }
  });

  let writtenCount = 0;
  for (const target of targets) {
    const { html, seo } = renderRouteSeoHtml(template, target.route, origin, activeCatalog, {
      activeMovie: target.activeMovie
    });

    const routePath = seo.canonicalPath || '/';
    if (routePath === '/') {
      fs.writeFileSync(indexHtmlPath, html, 'utf-8');
    } else {
      const cleanRel = decodeURIComponent(routePath).replace(/^\/+|\/+$/g, '');
      if (!cleanRel || cleanRel.includes('..')) continue;
      const targetDir = path.join(DIST_DIR, cleanRel);
      fs.mkdirSync(targetDir, { recursive: true });
      fs.writeFileSync(path.join(targetDir, 'index.html'), html, 'utf-8');
    }
    writtenCount++;
  }

  console.log(`[SEO] Prerendered ${writtenCount} route HTML files with canonicals, JSON-LD & crawlable body in dist/`);
}

run().catch((err) => {
  console.error('[SEO] Prerender error:', err);
  process.exit(1);
});
