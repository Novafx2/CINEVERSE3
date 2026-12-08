import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { createServer as createViteServer } from 'vite';
import {
  buildRobotsTxt,
  buildSitemapXml,
  fetchPublishedCatalogForSitemap,
  FirebaseConfigSubset
} from './src/services/sitemapBuilder';
import {
  buildWebsiteAndOrgSchemas,
  computeRouteSeoMeta,
  resolveAbsoluteUrl,
  SeoRouteInput
} from './src/services/seoService';
import { COLLECTION_DEFINITIONS, slugifyText } from './src/data/seoKeywords';
import { MovieItem } from './src/types/movie';
import { initializeApp as initFirebaseAdminApp, getApps as getFirebaseAdminApps } from 'firebase-admin/app';
import { getAuth as getFirebaseAdminAuth } from 'firebase-admin/auth';
import { inspectVideoLinkSafely } from './src/services/linkInspector';

const PRIMARY_OWNER_ADMIN_EMAIL = 'novafx22007@gmail.com';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

function getFirebaseConfig(): FirebaseConfigSubset {
  try {
    const raw = fs.readFileSync(path.resolve(__dirname, 'firebase-applet-config.json'), 'utf-8');
    return JSON.parse(raw) as FirebaseConfigSubset;
  } catch {
    return { projectId: '' };
  }
}

function getRequestOrigin(req: express.Request): string {
  const configured = (
    process.env.SITE_URL ||
    process.env.VITE_SITE_URL ||
    process.env.APP_URL ||
    ''
  ).trim();
  if (configured && /^https?:\/\//i.test(configured) && !configured.includes('MY_APP_URL')) {
    return configured.replace(/\/+$/, '');
  }
  const protoHeader = (req.headers['x-forwarded-proto'] as string) || req.protocol || 'http';
  const proto = protoHeader.split(',')[0].trim();
  const host = req.get('host') || `localhost:${process.env.PORT || 3000}`;
  return `${proto}://${host}`;
}

let cachedCatalog: MovieItem[] = [];
let cachedCatalogTimestamp = 0;
const CATALOG_CACHE_TTL_MS = 5 * 60 * 1000;

async function getCachedPublishedCatalog(): Promise<MovieItem[]> {
  const now = Date.now();
  if (cachedCatalog.length > 0 && now - cachedCatalogTimestamp < CATALOG_CACHE_TTL_MS) {
    return cachedCatalog;
  }
  const fresh = await fetchPublishedCatalogForSitemap(getFirebaseConfig());
  cachedCatalog = fresh;
  cachedCatalogTimestamp = now;
  return fresh;
}

function escapeHtmlAttr(value: string): string {
  return (value || '')
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function parseServerRoute(rawPath: string, query: Record<string, any>): SeoRouteInput {
  const pathname = (rawPath || '/').split('?')[0].split('#')[0].replace(/\/+$/, '') || '/';
  if (pathname === '/') return { kind: 'home' };
  if (pathname === '/movies') return { kind: 'movies' };
  if (pathname === '/tv-series') return { kind: 'tv' };
  if (pathname === '/trending') return { kind: 'trending' };
  if (pathname === '/categories' || pathname === '/genres') return { kind: 'categories' };
  if (pathname === '/about') return { kind: 'about' };
  if (pathname === '/contact') return { kind: 'contact' };
  if (pathname === '/privacy-policy') return { kind: 'privacy-policy' };
  if (pathname === '/terms') return { kind: 'terms' };
  if (pathname === '/watchlist') return { kind: 'watchlist' };
  if (pathname === '/subscription') return { kind: 'subscription' };
  if (pathname === '/profile') return { kind: 'profile' };
  if (pathname === '/admin') return { kind: 'admin' };
  if (pathname === '/search') {
    return { kind: 'search', q: typeof query.q === 'string' ? query.q : '' };
  }
  if (pathname.startsWith('/genre/')) {
    const slug = decodeURIComponent(pathname.slice('/genre/'.length));
    if (slug) return { kind: 'genre', slug: slugifyText(slug) || slug };
  }
  if (pathname.startsWith('/collections/')) {
    const slug = decodeURIComponent(pathname.slice('/collections/'.length));
    if (slug && COLLECTION_DEFINITIONS[slug]) {
      return { kind: 'collection', slug };
    }
    return { kind: 'not-found', path: pathname };
  }
  if (pathname.startsWith('/movie/')) {
    const slugOrId = decodeURIComponent(pathname.slice('/movie/'.length));
    if (slugOrId) return { kind: 'movie', slugOrId };
  }
  return { kind: 'not-found', path: pathname };
}

function injectRouteSeoIntoHtml(
  html: string,
  req: express.Request,
  origin: string,
  catalog: MovieItem[]
): string {
  const route = parseServerRoute(req.path, req.query);
  const seo = computeRouteSeoMeta(route, catalog, {
    origin,
    searchQuery: route.kind === 'search' ? route.q : undefined
  });

  const safeTitle = escapeHtmlAttr(seo.title);
  const safeDesc = escapeHtmlAttr(seo.description);
  const safeCanonical = escapeHtmlAttr(resolveAbsoluteUrl(seo.canonicalPath, origin));
  const safeRobots = escapeHtmlAttr(seo.robots || 'index, follow');
  const safeOgType = escapeHtmlAttr(seo.ogType || 'website');
  const safeOgImage = escapeHtmlAttr(
    seo.image ? resolveAbsoluteUrl(seo.image, origin) : resolveAbsoluteUrl('/icon-512.png', origin)
  );

  const schemas = [...buildWebsiteAndOrgSchemas(origin), ...(seo.structuredData || [])];
  const jsonLdScripts = schemas
    .map(
      schema =>
        `<script type="application/ld+json" data-cineverse-seo="true">${JSON.stringify(schema).replace(/</g, '\\u003c')}</script>`
    )
    .join('\n    ');

  let updated = html;

  // Strip previously injected SEO JSON-LD scripts and canonical tags safely (never touches google-site-verification)
  updated = updated.replace(
    /<script\s+type="application\/ld\+json"\s+data-cineverse-seo="true">[\s\S]*?<\/script>/gi,
    ''
  );
  updated = updated.replace(/<link\s+rel="canonical"[^>]*>/gi, '');

  // Replace title, description, robots, OpenGraph & Twitter tags cleanly
  updated = updated.replace(/<title>[\s\S]*?<\/title>/i, `<title>${safeTitle}</title>`);
  updated = updated.replace(
    /<meta\s+name="description"\s+content="[^"]*"\s*\/?>/i,
    `<meta name="description" content="${safeDesc}" />`
  );
  updated = updated.replace(
    /<meta\s+name="robots"\s+content="[^"]*"\s*\/?>/i,
    `<meta name="robots" content="${safeRobots}" />`
  );
  if (seo.keywords) {
    const safeKeywords = escapeHtmlAttr(seo.keywords);
    if (/<meta\s+name="keywords"/i.test(updated)) {
      updated = updated.replace(
        /<meta\s+name="keywords"\s+content="[^"]*"\s*\/?>/i,
        `<meta name="keywords" content="${safeKeywords}" />`
      );
    }
  }
  updated = updated.replace(
    /<meta\s+property="og:type"\s+content="[^"]*"\s*\/?>/i,
    `<meta property="og:type" content="${safeOgType}" />`
  );
  updated = updated.replace(
    /<meta\s+property="og:title"\s+content="[^"]*"\s*\/?>/i,
    `<meta property="og:title" content="${safeTitle}" />`
  );
  updated = updated.replace(
    /<meta\s+property="og:description"\s+content="[^"]*"\s*\/?>/i,
    `<meta property="og:description" content="${safeDesc}" />`
  );
  updated = updated.replace(
    /<meta\s+property="og:image"\s+content="[^"]*"\s*\/?>/i,
    `<meta property="og:image" content="${safeOgImage}" />`
  );
  updated = updated.replace(
    /<meta\s+name="twitter:title"\s+content="[^"]*"\s*\/?>/i,
    `<meta name="twitter:title" content="${safeTitle}" />`
  );
  updated = updated.replace(
    /<meta\s+name="twitter:description"\s+content="[^"]*"\s*\/?>/i,
    `<meta name="twitter:description" content="${safeDesc}" />`
  );
  updated = updated.replace(
    /<meta\s+name="twitter:image"\s+content="[^"]*"\s*\/?>/i,
    `<meta name="twitter:image" content="${safeOgImage}" />`
  );

  const injectedHeadTags = `<link rel="canonical" href="${safeCanonical}" />\n    <meta property="og:url" content="${safeCanonical}" />\n    ${jsonLdScripts}\n  </head>`;
  updated = updated.replace(/<\/head>/i, injectedHeadTags);

  return updated;
}

async function startServer() {
  const app = express();
  app.use(express.json());
  app.set('trust proxy', true);

  const isProduction = process.env.NODE_ENV === 'production';
  let vite: any;

  // Apply X-Robots-Tag HTTP headers for non-indexable internal utility routes
  app.use((req, res, next) => {
    const p = req.path.replace(/\/+$/, '') || '/';
    if (p === '/admin' || p.startsWith('/admin/') || p === '/profile' || p === '/watchlist') {
      res.setHeader('X-Robots-Tag', 'noindex, nofollow');
    } else if (p === '/search') {
      res.setHeader('X-Robots-Tag', 'noindex, follow');
    }
    next();
  });

  // Dynamic robots.txt & XML sitemap endpoints
  app.get('/robots.txt', (req, res) => {
    const origin = getRequestOrigin(req);
    res.type('text/plain; charset=utf-8');
    res.setHeader('Cache-Control', 'public, max-age=300');
    res.send(buildRobotsTxt(origin));
  });

  app.get('/sitemap.xml', async (req, res) => {
    try {
      const origin = getRequestOrigin(req);
      const publishedCatalog = await getCachedPublishedCatalog();
      const xml = buildSitemapXml(origin, publishedCatalog);
      res.type('application/xml; charset=utf-8');
      res.setHeader('Cache-Control', 'public, max-age=300');
      res.send(xml);
    } catch {
      res.status(500).type('text/plain').send('Failed to generate sitemap');
    }
  });

  // API Routes
  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok', service: 'cineverse-backend', timestamp: new Date().toISOString() });
  });

  app.post('/api/video/inspect-link', async (req, res) => {
    const authHeader = req.headers.authorization || '';
    const tokenMatch = authHeader.match(/^Bearer\s+(.+)$/i);
    if (!tokenMatch?.[1]) {
      res.status(401).json({
        error: 'UNAUTHORIZED',
        message: 'Admin sign-in is required to probe video URLs on the server.'
      });
      return;
    }

    const fbConfig = getFirebaseConfig();
    if (!fbConfig.projectId) {
      res.status(503).json({
        error: 'CONFIG_UNAVAILABLE',
        message: 'Firebase project configuration is unavailable.'
      });
      return;
    }

    try {
      if (getFirebaseAdminApps().length === 0) {
        initFirebaseAdminApp({ projectId: fbConfig.projectId });
      }
      const decoded = await getFirebaseAdminAuth().verifyIdToken(tokenMatch[1]);
      let isAuthorizedAdmin =
        decoded.email?.toLowerCase() === PRIMARY_OWNER_ADMIN_EMAIL && decoded.email_verified === true;

      if (!isAuthorizedAdmin) {
        const dbId = fbConfig.firestoreDatabaseId || '(default)';
        const adminDocUrl = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
          fbConfig.projectId
        )}/databases/${encodeURIComponent(dbId)}/documents/admins/${encodeURIComponent(decoded.uid)}`;
        const adminResp = await fetch(adminDocUrl, {
          headers: { Authorization: `Bearer ${tokenMatch[1]}` }
        });
        isAuthorizedAdmin = adminResp.ok;
      }

      if (!isAuthorizedAdmin) {
        res.status(403).json({
          error: 'FORBIDDEN',
          message: 'Administrator access is required to inspect video links.'
        });
        return;
      }
    } catch {
      res.status(401).json({
        error: 'INVALID_TOKEN',
        message: 'Invalid or expired authentication session.'
      });
      return;
    }

    const rawUrl = typeof req.body?.url === 'string' ? req.body.url.trim() : '';
    if (!rawUrl || rawUrl.length > 2048) {
      res.status(400).json({
        error: 'INVALID_INPUT',
        message: 'Provide a valid http(s) URL up to 2048 characters.'
      });
      return;
    }

    try {
      const report = await inspectVideoLinkSafely(rawUrl);
      res.status(200).json(report);
    } catch (err: any) {
      res.status(500).json({
        error: 'INSPECTION_FAILED',
        message: err?.message || 'Unable to inspect link.'
      });
    }
  });

  // Streaming configurations are stored separately in Firestore `streamingConfigs/{contentId}`
  // and must never be exposed via unauthenticated or placeholder public API routes.
  app.get('/api/stream/manifest/:movieId', (_req, res) => {
    res.status(403).json({
      error: 'FORBIDDEN',
      message: 'Public stream manifest endpoint is disabled. Authorized streaming configurations are resolved securely per title.'
    });
  });

  if (!isProduction) {
    vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(path.resolve(__dirname, 'dist'), { index: false }));
    app.get('*', async (req, res) => {
      try {
        const indexPath = path.resolve(__dirname, 'dist', 'index.html');
        const template = fs.readFileSync(indexPath, 'utf-8');
        const origin = getRequestOrigin(req);
        const catalog = await getCachedPublishedCatalog().catch(() => []);
        const renderedHtml = injectRouteSeoIntoHtml(template, req, origin, catalog);
        res.status(200).type('text/html; charset=utf-8').send(renderedHtml);
      } catch {
        res.sendFile(path.resolve(__dirname, 'dist', 'index.html'));
      }
    });
  }

  const PORT = Number(process.env.PORT) || 3000;
  app.listen(PORT, '0.0.0.0', () => {
    console.log(`CINEVERSE server running on port ${PORT} (Production: ${isProduction})`);
  });
}

startServer();
