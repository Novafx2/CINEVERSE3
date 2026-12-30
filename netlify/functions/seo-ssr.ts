import fs from 'fs';
import path from 'path';
import {
  fetchPublishedCatalogForSitemap,
  FirebaseConfigSubset
} from '../../src/services/sitemapBuilder';
import {
  parseServerRoute,
  renderRouteSeoHtml
} from '../../src/services/seoHtmlRenderer';
import { MovieItem } from '../../src/types/movie';
import firebaseConfigJson from '../../firebase-applet-config.json';

let cachedCatalog: MovieItem[] = [];
let cachedAt = 0;
const CATALOG_CACHE_TTL_MS = 2 * 60 * 1000;

function resolveOrigin(req: Request): string {
  const envOrigin = (
    process.env.SITE_URL ||
    process.env.VITE_SITE_URL ||
    process.env.URL ||
    ''
  ).trim();
  if (envOrigin && /^https?:\/\//i.test(envOrigin) && !envOrigin.includes('MY_APP_URL')) {
    return envOrigin.replace(/\/+$/, '');
  }
  try {
    const parsed = new URL(req.url);
    return `${parsed.protocol}//${parsed.host}`;
  } catch {
    const proto = req.headers.get('x-forwarded-proto') || 'https';
    const host = req.headers.get('host') || 'cinversemovies.netlify.app';
    return `${proto}://${host}`;
  }
}

async function getCatalog(): Promise<MovieItem[]> {
  const now = Date.now();
  if (cachedCatalog.length > 0 && now - cachedAt < CATALOG_CACHE_TTL_MS) {
    return cachedCatalog;
  }
  const rawConfig = firebaseConfigJson as FirebaseConfigSubset;
  const fbConfig: FirebaseConfigSubset = {
    projectId: rawConfig.projectId || '',
    firestoreDatabaseId: rawConfig.firestoreDatabaseId
  };
  const items = await fetchPublishedCatalogForSitemap(fbConfig);
  cachedCatalog = items;
  cachedAt = now;
  return items;
}

async function loadTemplateHtml(origin: string): Promise<string | null> {
  const candidatePaths = [
    path.resolve(process.cwd(), 'dist', 'index.html'),
    path.resolve('dist', 'index.html'),
    path.resolve(process.cwd(), 'index.html')
  ];
  for (const p of candidatePaths) {
    try {
      if (fs.existsSync(p)) {
        const html = fs.readFileSync(p, 'utf-8');
        if (html.includes('<div id="root">')) {
          return html;
        }
      }
    } catch {
      // Check next candidate
    }
  }

  try {
    const resp = await fetch(`${origin}/index.html`, {
      headers: { 'x-cineverse-ssr-template': '1' }
    });
    if (resp.ok) {
      return await resp.text();
    }
  } catch {
    // Fallback to null
  }
  return null;
}

export default async function handler(req: Request): Promise<Response> {
  const origin = resolveOrigin(req);
  const url = new URL(req.url);
  const queryObj: Record<string, string> = {};
  url.searchParams.forEach((value, key) => {
    queryObj[key] = value;
  });

  const route = parseServerRoute(url.pathname, queryObj);
  const [templateHtml, catalog] = await Promise.all([
    loadTemplateHtml(origin),
    getCatalog().catch(() => [] as MovieItem[])
  ]);

  if (!templateHtml) {
    return new Response('<!doctype html><html><head><title>CINEVERSE</title></head><body><div id="root"></div></body></html>', {
      status: 200,
      headers: { 'Content-Type': 'text/html; charset=utf-8' }
    });
  }

  const { html, seo, httpStatus } = renderRouteSeoHtml(templateHtml, route, origin, catalog, {
    searchQuery: route.kind === 'search' ? route.q : undefined
  });

  const headers: Record<string, string> = {
    'Content-Type': 'text/html; charset=utf-8',
    'Cache-Control': 'public, max-age=0, must-revalidate'
  };

  if (seo.robots && seo.robots.startsWith('noindex')) {
    headers['X-Robots-Tag'] = seo.robots;
  }

  return new Response(html, {
    status: httpStatus,
    headers
  });
}
