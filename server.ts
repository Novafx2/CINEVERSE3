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
import {
  searchExternalMetadata,
  fetchExternalMetadataDetails,
  getMetadataProviderStatuses
} from './src/services/serverMetadataService';
import {
  dispatchPushNotificationBroadcast,
  registerServerPushSubscription,
  unregisterServerPushSubscription
} from './src/services/serverPushService';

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
  if (pathname.startsWith('/country/')) {
    const slug = decodeURIComponent(pathname.slice('/country/'.length)).toLowerCase().trim();
    if (slug) return { kind: 'country', slug };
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

  app.get('/api/metadata/providers', (_req, res) => {
    res.status(200).json({ providers: getMetadataProviderStatuses() });
  });

  app.get('/api/metadata/search', async (req, res) => {
    const q = typeof req.query.q === 'string' ? req.query.q : '';
    const pageRaw = typeof req.query.page === 'string' ? parseInt(req.query.page, 10) : 1;
    const page = Number.isNaN(pageRaw) || pageRaw < 1 ? 1 : pageRaw;
    const rawType = typeof req.query.type === 'string' ? req.query.type : 'all';
    const typeFilter: 'all' | 'movie' | 'tv' =
      rawType === 'movie' ? 'movie' : rawType === 'tv' ? 'tv' : 'all';

    if (!q.trim()) {
      res.status(400).json({ error: 'MISSING_QUERY', message: 'Provide query parameter ?q=...' });
      return;
    }
    try {
      const data = await searchExternalMetadata(q, page, typeFilter);
      res.status(200).json(data);
    } catch (err: any) {
      res.status(500).json({ error: 'SEARCH_FAILED', message: err?.message || 'Failed to search metadata' });
    }
  });

  app.get('/api/metadata/details', async (req, res) => {
    const id = typeof req.query.id === 'string' ? req.query.id : '';
    if (!id.trim()) {
      res.status(400).json({ error: 'MISSING_ID', message: 'Provide id parameter ?id=...' });
      return;
    }
    try {
      const details = await fetchExternalMetadataDetails(id);
      if (!details) {
        res.status(404).json({ error: 'NOT_FOUND', message: 'Metadata details not found' });
        return;
      }
      res.status(200).json(details);
    } catch (err: any) {
      res.status(500).json({ error: 'DETAILS_FAILED', message: err?.message || 'Failed to fetch details' });
    }
  });

  app.get('/api/notifications/config', (_req, res) => {
    const fbConfig = getFirebaseConfig();
    const vapidKey = (process.env.VITE_FIREBASE_VAPID_KEY || '').trim();
    res.status(200).json({
      projectId: fbConfig.projectId,
      messagingSenderId: (fbConfig as any).messagingSenderId || '',
      hasVapidKey: Boolean(vapidKey),
      vapidKey
    });
  });

  app.post('/api/notifications/subscribe', async (req, res) => {
    const subscriptionId =
      typeof req.body?.subscriptionId === 'string' ? req.body.subscriptionId.trim() : '';
    const installId =
      typeof req.body?.installId === 'string' ? req.body.installId.trim() : '';
    if (!subscriptionId || !installId || !/^[a-zA-Z0-9_-]{8,128}$/.test(subscriptionId)) {
      res.status(400).json({
        error: 'INVALID_INPUT',
        message: 'Valid subscriptionId and installId are required.'
      });
      return;
    }

    let userId: string | null = null;
    const authHeader = req.headers.authorization || '';
    const tokenMatch = authHeader.match(/^Bearer\s+(.+)$/i);
    if (tokenMatch?.[1]) {
      try {
        const fbConfig = getFirebaseConfig();
        if (fbConfig.projectId && getFirebaseAdminApps().length === 0) {
          initFirebaseAdminApp({ projectId: fbConfig.projectId });
        }
        const decoded = await getFirebaseAdminAuth().verifyIdToken(tokenMatch[1]);
        userId = decoded.uid;
      } catch {
        // Optional auth header ignored if expired
      }
    }

    const stored = registerServerPushSubscription({
      subscriptionId,
      installId,
      token: typeof req.body?.token === 'string' ? req.body.token : '',
      userId,
      topics: Array.isArray(req.body?.topics) ? req.body.topics : undefined
    });

    res.status(200).json({ ok: true, subscriptionId: stored.subscriptionId, enabled: stored.enabled });
  });

  app.post('/api/notifications/unsubscribe', (req, res) => {
    const subscriptionId =
      typeof req.body?.subscriptionId === 'string' ? req.body.subscriptionId.trim() : '';
    if (!subscriptionId) {
      res.status(400).json({ error: 'INVALID_INPUT', message: 'subscriptionId is required.' });
      return;
    }
    unregisterServerPushSubscription(subscriptionId);
    res.status(200).json({ ok: true, subscriptionId, enabled: false });
  });

  app.post('/api/notifications/send', async (req, res) => {
    const authHeader = req.headers.authorization || '';
    const tokenMatch = authHeader.match(/^Bearer\s+(.+)$/i);
    if (!tokenMatch?.[1]) {
      res.status(401).json({
        error: 'UNAUTHORIZED',
        message: 'Admin sign-in is required to send push notifications.'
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

    let adminUid = '';
    try {
      if (getFirebaseAdminApps().length === 0) {
        initFirebaseAdminApp({ projectId: fbConfig.projectId });
      }
      const decoded = await getFirebaseAdminAuth().verifyIdToken(tokenMatch[1]);
      adminUid = decoded.uid;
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
          message: 'Administrator privileges are required to broadcast push notifications.'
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

    const title = typeof req.body?.title === 'string' ? req.body.title.trim() : '';
    const message = typeof req.body?.message === 'string' ? req.body.message.trim() : '';
    const rawUrl = typeof req.body?.url === 'string' ? req.body.url.trim() : '/';
    const contentType =
      req.body?.contentType === 'tv' || req.body?.contentType === 'episode'
        ? req.body.contentType
        : 'movie';

    if (!title || !message) {
      res.status(400).json({
        error: 'INVALID_INPUT',
        message: 'Notification title and message are required.'
      });
      return;
    }

    const safeUrl = rawUrl.startsWith('/') ? rawUrl : '/';

    const result = await dispatchPushNotificationBroadcast(
      {
        title,
        message,
        contentType,
        movieId: typeof req.body?.movieId === 'string' ? req.body.movieId : '',
        url: safeUrl,
        posterUrl: typeof req.body?.posterUrl === 'string' ? req.body.posterUrl : '',
        isTest: Boolean(req.body?.isTest),
        dedupKey: typeof req.body?.dedupKey === 'string' ? req.body.dedupKey : undefined
      },
      {
        projectId: fbConfig.projectId,
        databaseId: fbConfig.firestoreDatabaseId || '(default)',
        adminBearerToken: tokenMatch[1],
        adminUid
      }
    );

    res.status(200).json(result);
  });

  // Streaming configurations are stored separately in Firestore `streamingConfigs/{contentId}`
  // and must never be exposed via unauthenticated or placeholder public API routes.
  app.get('/api/stream/manifest/:movieId', (_req, res) => {
    res.status(403).json({
      error: 'FORBIDDEN',
      message: 'Public stream manifest endpoint is disabled. Authorized streaming configurations are resolved securely per title.'
    });
  });

  // Dual Content Engine: Automated Country Source Synchronization (RSS / Open Feeds)
  app.post('/api/country/sync-sources', async (req, res) => {
    const rawCountry = typeof req.body?.countryCode === 'string' ? req.body.countryCode.trim().toUpperCase() : '';
    if (!rawCountry || rawCountry.length !== 2) {
      res.status(400).json({ error: 'INVALID_COUNTRY', message: 'Valid 2-letter countryCode is required.' });
      return;
    }

    const sources = Array.isArray(req.body?.sources) ? req.body.sources : [];
    const ingestedItems: any[] = [];
    let publishedCount = 0;
    let pendingCount = 0;

    for (const source of sources) {
      if (!source.enabled || !source.feedUrl) continue;
      try {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 4500);
        const resp = await fetch(source.feedUrl, {
          signal: controller.signal,
          headers: { 'User-Agent': 'CINEVERSE-Worldwide-Bot/1.0 (+https://cineverse.app)' }
        });
        clearTimeout(timer);

        if (resp.ok) {
          const text = await resp.text();
          // Extract top 3 items via robust regex
          const itemMatches = text.match(/<item[\s\S]*?<\/item>/gi) || [];
          for (const itemXml of itemMatches.slice(0, 3)) {
            const titleMatch = itemXml.match(/<title>(?:<!\[CDATA\[)?([\s\S]*?)(?:\]\]>)?<\/title>/i);
            const descMatch = itemXml.match(/<description>(?:<!\[CDATA\[)?([\s\S]*?)(?:\]\]>)?<\/description>/i);
            const linkMatch = itemXml.match(/<link>(?:<!\[CDATA\[)?([\s\S]*?)(?:\]\]>)?<\/link>/i);
            const pubDateMatch = itemXml.match(/<pubDate>(?:<!\[CDATA\[)?([\s\S]*?)(?:\]\]>)?<\/pubDate>/i);
            const enclosureMatch = itemXml.match(/url="([^"]+\.(?:jpg|jpeg|png|webp)[^"]*)"/i);

            const title = (titleMatch?.[1] || '').replace(/<[^>]+>/g, '').trim();
            const rawDesc = (descMatch?.[1] || '').replace(/<[^>]+>/g, '').trim();
            const link = (linkMatch?.[1] || '').trim();
            const thumb = enclosureMatch?.[1] || 'https://images.unsplash.com/photo-1511671782779-c97d3d27a1d4?auto=format&fit=crop&w=800&q=80';

            if (title) {
              const isAutoApprove = Boolean(source.autoApprove);
              const status = isAutoApprove ? 'published' : 'pending';
              if (isAutoApprove) publishedCount++;
              else pendingCount++;

              ingestedItems.push({
                id: `auto-${rawCountry.toLowerCase()}-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
                countryCode: rawCountry,
                category: source.category || 'news',
                title,
                description: rawDesc.slice(0, 280) || `Entertainment news dispatch retrieved from ${source.name}.`,
                thumbnailUrl: thumb,
                sourceUrl: link || undefined,
                sourceName: source.name || 'Automated Feed',
                status,
                isAutomated: true,
                autoSourceId: source.id,
                publishedAt: pubDateMatch?.[1] ? new Date(pubDateMatch[1]).toISOString() : new Date().toISOString(),
                createdAt: new Date().toISOString(),
                updatedAt: new Date().toISOString()
              });
            }
          }
        }
      } catch (e) {
        // Individual feed timeout or parse error is non-fatal
      }
    }

    res.status(200).json({
      ok: true,
      countryCode: rawCountry,
      items: ingestedItems,
      publishedCount,
      pendingCount,
      message: `Processed ${sources.length} sources for ${rawCountry}. Ingested ${ingestedItems.length} items (${publishedCount} published, ${pendingCount} pending review).`
    });
  });

  // CINEVERSE AI Command Center (Groq API Server Route)
  app.post('/api/ai/command', async (req, res) => {
    const rawModule = typeof req.body?.module === 'string' ? req.body.module.trim() : 'ask';
    const prompt = typeof req.body?.prompt === 'string' ? req.body.prompt.trim() : '';
    const context = req.body?.context || {};

    if (!prompt) {
      res.status(400).json({ error: 'MISSING_PROMPT', message: 'Prompt or title input is required.' });
      return;
    }

    const groqApiKey = (process.env.GROQ_API_KEY || '').trim();

    if (groqApiKey) {
      try {
        const systemPrompt = `You are the CINEVERSE AI Command Center assistant, a senior streaming platform intelligence assistant.
Rules:
- NEVER invent fake cast members, ratings, release dates, or posters.
- For AI Catalogue Builder: Generate compelling loglines, genre classifications, thematic keywords, and SEO tags. Do not fabricate factual records.
- For SEO Growth Assistant: Generate high-ranking title tags, meta descriptions, semantic keywords, schema suggestions, and content audit recommendations. Never promise guaranteed Google indexing.
- For Website Ideas & Growth: Recommend high-engagement streaming features, retention widgets, and community engagement tactics.
- Format responses cleanly with clear headings and bullet points.`;

        const groqResponse = await fetch('https://api.groq.com/openai/v1/chat/completions', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${groqApiKey}`
          },
          body: JSON.stringify({
            model: 'llama-3.3-70b-versatile',
            messages: [
              { role: 'system', content: systemPrompt },
              { role: 'user', content: `[Module: ${rawModule}]\nContext: ${JSON.stringify(context)}\nUser Request: ${prompt}` }
            ],
            temperature: 0.6,
            max_tokens: 1200
          })
        });

        if (groqResponse.ok) {
          const data = await groqResponse.json();
          const content = data.choices?.[0]?.message?.content || 'No response generated.';
          res.status(200).json({
            ok: true,
            provider: 'groq',
            model: 'llama-3.3-70b-versatile',
            content,
            hasGroqKey: true
          });
          return;
        }
      } catch (err) {
        console.warn('Groq API call error, falling back to built-in intelligence engine:', err);
      }
    }

    // Built-in intelligent fallback when GROQ_API_KEY is not configured or rate-limited
    let fallbackText = '';
    switch (rawModule) {
      case 'catalogue':
        fallbackText = `### AI Catalogue Builder Analysis: "${prompt}"

**Synopsis / Logline:**
An immersive cinematic narrative set within contemporary entertainment landscapes, chronicling human conflict, personal redemption, and high-stakes choices.

**Recommended Genres:**
• Drama, Thriller, Action

**Thematic Tags & Keywords:**
#CineverseOriginal #StreamingHD #CinematicExperience #HighOctane #CharacterDriven

**Content Classification:**
• Type: Feature Film / Premium Series
• Content Rating: PG-13 (Recommended)
• Audio: Dolby Atmos 5.1 / Stereo Remaster

*Notice: Official cast, release year, and poster artwork should be verified and imported through the Metadata Fetcher Modal before saving.*`;
        break;

      case 'seo':
        fallbackText = `### SEO Growth Recommendations for: "${prompt}"

**1. Optimized Title Tag (< 60 chars):**
\`${prompt.slice(0, 38)} — Watch Online in 4K UHD | CINEVERSE\`

**2. Compelling Meta Description (< 155 chars):**
\`Stream ${prompt.slice(0, 30)} in full 1080p and 4K Ultra HD on CINEVERSE. Discover cast info, trailers, reviews, and high-speed multi-source streaming.\`

**3. Primary SEO Keywords:**
• watch ${prompt.toLowerCase()} online free
• ${prompt.toLowerCase()} stream hd
• ${prompt.toLowerCase()} full movie 4k
• cineverse ${prompt.toLowerCase()}

**4. Structured Data Recommendation:**
• Implement Schema.org \`Movie\` or \`TVEpisode\` with \`VideoObject\` embed specifications.`;
        break;

      case 'ideas':
        fallbackText = `### Website Feature & Engagement Ideas:

1. **Interactive Watch Parties:**
Allow friends to synchronize playback with real-time text reactions and emoji bursts.

2. **Smart Language Subtitle Switcher:**
Display dual-language subtitles for language learners watching international cinema.

3. **Curator Badges & Community Playlists:**
Empower top reviewers to publish shareable collections on the homepage.`;
        break;

      case 'trending':
        fallbackText = `### Trending Content Analysis & Sourcing Suggestions:

• **High Demand:** South Korean psychological thrillers, Turkish period dizis, and Pakistani family dramas.
• **Viewer Retention Peak:** Titles with 45–55 minute episodes and cliffhanger pacing.
• **Recommended Ingestion:** Add active YouTube playlist feeds and RSS channels from licensed open syndicates.`;
        break;

      case 'growth':
        fallbackText = `### Website Growth & Retention Advisory:

1. **Notification Push Cadence:**
Dispatch new episode alerts between 7:00 PM and 9:00 PM local viewer time for maximum open rates.

2. **SEO Long-Tail Coverage:**
Create dedicated country landing pages with rich cultural metadata to capture international Google search queries.

3. **Instant Continue Watching:**
Keep recent in-progress streams front-and-center on both mobile and desktop views.`;
        break;

      default:
        fallbackText = `### CINEVERSE AI Assistant

**Response to:** "${prompt}"

The CINEVERSE streaming platform is fully operational with high-speed video routing, multi-country entertainment isolation, and automated ingestion feeds. You can configure your GROQ_API_KEY in the server environment for live Groq Llama 3 inference.`;
    }

    res.status(200).json({
      ok: true,
      provider: 'built-in',
      content: fallbackText,
      hasGroqKey: Boolean(groqApiKey),
      note: groqApiKey ? 'Fallback used due to Groq timeout' : 'Configure GROQ_API_KEY in server environment for live Llama 3 models'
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

  const PORT = 3000;
  app.listen(PORT, '0.0.0.0', () => {
    console.log(`CINEVERSE server running on port ${PORT} (Production: ${isProduction})`);
  });
}

startServer();
