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
import { GROQ_TOOL_DEFINITIONS } from './src/services/groqEngineService';
import { executeGroqTool, generateAiArtwork } from './src/services/serverToolExecutor';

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

  // ==========================================
  // GROQ V.5 ENGINE — CONFIGURATION & STATUS (ADMIN ONLY)
  // ==========================================
  app.get('/api/groq/config', async (req, res) => {
    if (!(await verifyAdminRequest(req, res))) return;

    const groqKey = (process.env.GROQ_API_KEY || '').trim();
    const geminiKey = (process.env.GEMINI_API_KEY || '').trim();
    const tmdbKey = (process.env.TMDB_API_KEY || '').trim();

    res.status(200).json({
      ok: true,
      engine: 'GROQ V.5 ENGINE',
      hasGroqKey: Boolean(groqKey),
      configuredModel: 'llama-3.3-70b-versatile',
      availableModels: [
        'llama-3.3-70b-versatile',
        'llama-3.1-8b-instant',
        'mixtral-8x7b-32768'
      ],
      imageStudio: {
        activeProvider: geminiKey ? 'Gemini Imagen 3' : 'Pollinations AI (Active)',
        hasGeminiKey: Boolean(geminiKey),
        aspectRatios: ['16:9', '2:3', '1:1', '9:16'],
        styles: ['cinematic', 'retro-poster', 'drama-thumbnail', 'news-graphic', 'category-banner']
      },
      metadataProviders: {
        hasTmdbKey: Boolean(tmdbKey),
        openProviders: ['Wikidata (CC0)', 'TVmaze (CC BY-SA 4.0)', 'Internet Archive (Public Domain)', 'Wikipedia REST']
      }
    });
  });

  // Helper for verifying admin authentication on Groq endpoints
  async function verifyAdminRequest(req: express.Request, res: express.Response): Promise<boolean> {
    const authHeader = req.headers.authorization || '';
    const tokenMatch = authHeader.match(/^Bearer\s+(.+)$/i);
    if (!tokenMatch?.[1]) {
      res.status(401).json({ error: 'UNAUTHORIZED', message: 'Admin sign-in is required to access GROQ V.5 ENGINE.' });
      return false;
    }

    const fbConfig = getFirebaseConfig();
    if (!fbConfig.projectId) {
      res.status(503).json({ error: 'CONFIG_UNAVAILABLE', message: 'Firebase configuration unavailable.' });
      return false;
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
        res.status(403).json({ error: 'FORBIDDEN', message: 'Administrator privileges required.' });
        return false;
      }
      return true;
    } catch {
      res.status(401).json({ error: 'INVALID_TOKEN', message: 'Invalid or expired auth session.' });
      return false;
    }
  }

  // ==========================================
  // GROQ V.5 ENGINE — AI IMAGE STUDIO GENERATOR (ADMIN ONLY)
  // ==========================================
  app.post('/api/ai/generate-image', async (req, res) => {
    if (!(await verifyAdminRequest(req, res))) return;

    const prompt = typeof req.body?.prompt === 'string' ? req.body.prompt.trim() : '';
    const style = typeof req.body?.style === 'string' ? req.body.style.trim() : 'cinematic';
    const aspectRatio = typeof req.body?.aspectRatio === 'string' ? req.body.aspectRatio.trim() : '16:9';

    if (!prompt) {
      res.status(400).json({ error: 'MISSING_PROMPT', message: 'Prompt is required.' });
      return;
    }

    try {
      const result = await generateAiArtwork(prompt, style, aspectRatio);
      res.status(200).json({
        ok: true,
        provider: 'Pollinations AI / High-Resolution Engine',
        imageUrl: result.imageUrl,
        prompt: result.prompt,
        style: result.style,
        dimensions: result.dimensions,
        aspectRatio,
        copyrightNotice: 'Original synthetic promotional artwork. Tagged as AI-generated media.'
      });
    } catch (err: any) {
      res.status(500).json({ error: 'GENERATION_FAILED', message: err?.message || 'Failed to generate image' });
    }
  });

  // ==========================================
  // GROQ V.5 ENGINE — TOOL EXECUTION ENGINE (ADMIN ONLY)
  // ==========================================
  app.post('/api/groq/tools/execute', async (req, res) => {
    if (!(await verifyAdminRequest(req, res))) return;

    const toolName = typeof req.body?.toolName === 'string' ? req.body.toolName.trim() : '';
    const parameters = req.body?.parameters || {};

    if (!toolName) {
      res.status(400).json({ error: 'MISSING_TOOL', message: 'toolName parameter is required.' });
      return;
    }

    try {
      const catalog = await getCachedPublishedCatalog().catch(() => []);
      const fbConfig = getFirebaseConfig();
      const executionResult = await executeGroqTool(toolName, parameters, {
        projectId: fbConfig.projectId,
        databaseId: fbConfig.firestoreDatabaseId || '(default)',
        catalog
      });

      res.status(200).json({
        ok: true,
        toolName,
        status: executionResult.status,
        data: executionResult.data,
        message: executionResult.message
      });
    } catch (err: any) {
      res.status(500).json({
        ok: false,
        toolName,
        status: 'error',
        message: err?.message || 'Tool execution encountered an internal error.'
      });
    }
  });

  // ==========================================
  // GROQ V.5 ENGINE — CONVERSATIONAL AGENT WITH TOOL CALLING (ADMIN ONLY)
  // ==========================================
  app.post('/api/groq/chat', async (req, res) => {
    if (!(await verifyAdminRequest(req, res))) return;

    const messages = Array.isArray(req.body?.messages) ? req.body.messages : [];
    const model = typeof req.body?.model === 'string' ? req.body.model.trim() : 'llama-3.3-70b-versatile';

    if (messages.length === 0) {
      res.status(400).json({ error: 'EMPTY_MESSAGES', message: 'Chat messages array is required.' });
      return;
    }

    const latestUserMsg = [...messages].reverse().find(m => m.role === 'user')?.content || '';
    const groqApiKey = (process.env.GROQ_API_KEY || '').trim();
    const catalog = await getCachedPublishedCatalog().catch(() => []);
    const fbConfig = getFirebaseConfig();

    const systemPrompt = `You are GROQ V.5 ENGINE, the primary autonomous AI Command Center inside the CINEVERSE Admin Panel.
You possess real function calling tools to inspect, research, create, edit, audit, and generate content for the CINEVERSE streaming platform.
Capabilities:
- search_movies: Inspect catalog titles.
- find_missing_posters: Find titles with broken/missing artwork in any country section (e.g. Indian, Pakistani, Korean).
- find_duplicate_entries: Identify duplicate titles.
- research_metadata: Verify real international metadata from TVmaze, Wikidata, and Wikipedia.
- generate_image: Create promotional artwork or poster concepts with AI Image Studio.
- search_entertainment_news: Retrieve country-specific entertainment news and live updates.
- get_website_analytics: Retrieve live catalog counts.

Rules:
1. ALWAYS call tools when the user requests actions or facts.
2. NEVER claim an action succeeded without calling the appropriate tool.
3. NEVER invent missing cast, release dates, or fake posters.
4. Keep replies clear, structured, and professional.`;

    if (groqApiKey) {
      try {
        const groqMessages = [
          { role: 'system', content: systemPrompt },
          ...messages.map((m: any) => ({
            role: m.role,
            content: m.content || '',
            ...(m.tool_call_id ? { tool_call_id: m.tool_call_id } : {}),
            ...(m.tool_calls ? { tool_calls: m.tool_calls } : {})
          }))
        ];

        const initialResp = await fetch('https://api.groq.com/openai/v1/chat/completions', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${groqApiKey}`
          },
          body: JSON.stringify({
            model,
            messages: groqMessages,
            tools: GROQ_TOOL_DEFINITIONS,
            tool_choice: 'auto',
            temperature: 0.4,
            max_tokens: 1500
          })
        });

        if (initialResp.ok) {
          const completion = await initialResp.json();
          const choice = completion.choices?.[0]?.message;

          // If Groq called one or more tools, execute them and generate follow-up response
          if (choice?.tool_calls && choice.tool_calls.length > 0) {
            const toolExecutions: any[] = [];
            const followUpMessages = [...groqMessages, choice];

            for (const call of choice.tool_calls) {
              const name = call.function?.name;
              let parsedArgs = {};
              try {
                parsedArgs = JSON.parse(call.function?.arguments || '{}');
              } catch {
                parsedArgs = {};
              }

              const execResult = await executeGroqTool(name, parsedArgs, {
                projectId: fbConfig.projectId,
                databaseId: fbConfig.firestoreDatabaseId || '(default)',
                catalog
              });

              toolExecutions.push({
                toolCallId: call.id,
                toolName: name,
                arguments: parsedArgs,
                result: execResult
              });

              followUpMessages.push({
                role: 'tool',
                tool_call_id: call.id,
                content: JSON.stringify(execResult)
              });
            }

            // Request final synthesis from Groq
            const secondResp = await fetch('https://api.groq.com/openai/v1/chat/completions', {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${groqApiKey}`
              },
              body: JSON.stringify({
                model,
                messages: followUpMessages,
                temperature: 0.4,
                max_tokens: 1200
              })
            });

            if (secondResp.ok) {
              const secondData = await secondResp.json();
              const finalContent = secondData.choices?.[0]?.message?.content || 'Completed.';
              res.status(200).json({
                ok: true,
                provider: 'groq',
                model,
                hasGroqKey: true,
                message: {
                  role: 'assistant',
                  content: finalContent
                },
                toolExecutions
              });
              return;
            }
          } else {
            // No tool call needed, return standard reply
            res.status(200).json({
              ok: true,
              provider: 'groq',
              model,
              hasGroqKey: true,
              message: {
                role: 'assistant',
                content: choice?.content || ''
              },
              toolExecutions: []
            });
            return;
          }
        }
      } catch (err) {
        console.warn('Groq API call error, falling back to local Groq V.5 Engine execution:', err);
      }
    }

    // =========================================================================
    // BUILT-IN GROQ V.5 HEURISTIC NLP ROUTER (Executes Real Tools Seamlessly)
    // =========================================================================
    const lower = latestUserMsg.toLowerCase();
    const toolExecutions: any[] = [];
    let assistantReply = '';

    // Intent 1: Missing posters detection
    if (lower.includes('missing poster') || lower.includes('no poster') || lower.includes('without poster')) {
      let country = '';
      if (lower.includes('indian') || lower.includes('india') || lower.includes('in')) country = 'IN';
      if (lower.includes('pakistani') || lower.includes('pakistan') || lower.includes('pk')) country = 'PK';
      if (lower.includes('korean') || lower.includes('korea') || lower.includes('kr')) country = 'KR';
      if (lower.includes('turkish') || lower.includes('turkey') || lower.includes('tr')) country = 'TR';

      const exec = await executeGroqTool('find_missing_posters', { country }, { catalog });
      toolExecutions.push({
        toolCallId: `call_missing_${Date.now()}`,
        toolName: 'find_missing_posters',
        arguments: { country },
        result: exec
      });

      const count = exec.data?.totalMissing || 0;
      assistantReply = count > 0
        ? `### 🔍 Missing Poster Audit Complete\n\nI scanned the catalog and identified **${count} titles** missing valid poster artwork${country ? ` in the **${country}** section` : ''}.\n\n` +
          exec.data.items.slice(0, 5).map((i: any) => `• **${i.title}** (${i.releaseYear || 'N/A'}) — Country: \`${i.countryOfOrigin}\`\n  *Recommendation:* ${i.recommendation}`).join('\n\n') +
          `\n\nWould you like me to research official posters or generate original artwork via AI Image Studio?`
        : `### ✅ Poster Audit: All Good!\n\nAll titles${country ? ` in the **${country}** section` : ''} have valid, high-resolution poster artwork assigned. Zero missing posters detected.`;
    }
    // Intent 2: Duplicate entries detection
    else if (lower.includes('duplicate') || lower.includes('duplicates') || lower.includes('copies') || lower.includes('repeated')) {
      const exec = await executeGroqTool('find_duplicate_entries', {}, { catalog });
      toolExecutions.push({
        toolCallId: `call_dup_${Date.now()}`,
        toolName: 'find_duplicate_entries',
        arguments: {},
        result: exec
      });

      const clusters = exec.data?.duplicates || [];
      assistantReply = clusters.length > 0
        ? `### ⚠️ Duplicate Title Audit Complete\n\nDetected **${clusters.length} potential duplicate groups** in the database:\n\n` +
          clusters.map((c: any) => `• **${c.title}** (${c.entriesCount} copies detected):\n` + c.records.map((r: any) => `   - ID: \`${r.id}\` | Year: ${r.releaseYear || 'N/A'}`).join('\n')).join('\n\n') +
          `\n\nWould you like to review these records for merging or deletion?`
        : `### ✅ Duplicate Audit: Clean Database\n\nScanned all ${catalog.length} records. Zero duplicate entries found across the CINEVERSE library.`;
    }
    // Intent 3: Entertainment news / live wire
    else if (lower.includes('news') || lower.includes('headlines') || lower.includes('trending in') || lower.includes('updates')) {
      let countryCode = 'PK';
      if (lower.includes('india') || lower.includes('indian')) countryCode = 'IN';
      if (lower.includes('korea') || lower.includes('korean')) countryCode = 'KR';
      if (lower.includes('turkey') || lower.includes('turkish')) countryCode = 'TR';

      const exec = await executeGroqTool('search_entertainment_news', { countryCode }, { catalog });
      toolExecutions.push({
        toolCallId: `call_news_${Date.now()}`,
        toolName: 'search_entertainment_news',
        arguments: { countryCode },
        result: exec
      });

      const articles = exec.data?.articles || [];
      assistantReply = `### 📰 Latest Entertainment News for ${exec.data?.country || countryCode}\n\n` +
        articles.map((a: any) => `• **${a.title}**\n  ${a.description}\n  *Source: ${a.sourceName} • ${new Date(a.publishedAt).toLocaleDateString()}*`).join('\n\n');
    }
    // Intent 4: AI Image Generation
    else if (lower.includes('generate') || lower.includes('artwork') || lower.includes('poster for') || lower.includes('create poster')) {
      const promptClean = latestUserMsg.replace(/generate|create|poster|artwork|for|me/gi, '').trim() || 'Cinematic streaming blockbuster hero poster';
      const exec = await executeGroqTool('generate_image', { prompt: promptClean, style: 'cinematic', aspectRatio: '2:3' }, { catalog });
      toolExecutions.push({
        toolCallId: `call_img_${Date.now()}`,
        toolName: 'generate_image',
        arguments: { prompt: promptClean },
        result: exec
      });

      assistantReply = `### 🎨 AI Image Studio: Artwork Generated\n\nI have generated original promotional artwork for **"${promptClean}"**.\n\n` +
        `• **Resolution:** ${exec.data?.dimensions?.width}x${exec.data?.dimensions?.height} (Aspect Ratio: \`${exec.data?.aspectRatio}\`)\n` +
        `• **Style:** Cinematic 4K Master\n` +
        `• **Synthetic Disclaimer:** Original synthetic media. Ready to save to Media Library or attach to content.`;
    }
    // Intent 5: Research metadata
    else if (lower.includes('research') || lower.includes('find drama') || lower.includes('details for') || lower.includes('cast of')) {
      const q = latestUserMsg.replace(/research|metadata for|metadata|find drama|details for|cast of|pakistani drama|korean drama|indian drama|movie|series|drama|about|info for|show|for/gi, ' ').replace(/\s+/g, ' ').trim();
      const exec = await executeGroqTool('research_metadata', { query: q }, { catalog });
      toolExecutions.push({
        toolCallId: `call_res_${Date.now()}`,
        toolName: 'research_metadata',
        arguments: { query: q },
        result: exec
      });

      const top = exec.data?.verifiedResults || [];
      assistantReply = top.length > 0
        ? `### 🎬 Research Results for "${q}"\n\nVerified metadata from ${exec.data?.attribution}:\n\n` +
          top.map((t: any) => `• **${t.title}** (${t.releaseYear || 'N/A'}) — Type: \`${t.type.toUpperCase()}\` • Provider: \`${t.provider}\`\n  ${t.synopsis?.slice(0, 200)}...\n  *Confidence: ${t.confidenceScore} • Poster: ${t.hasPoster ? 'Available' : 'Missing'}*`).join('\n\n')
        : `Could not locate verified metadata for "${q}". Please check the spelling or specify the release year.`;
    }
    // Intent 6: Analytics & Website Stats
    else if (lower.includes('analytics') || lower.includes('stats') || lower.includes('how many') || lower.includes('balance')) {
      const exec = await executeGroqTool('get_website_analytics', {}, { catalog });
      toolExecutions.push({
        toolCallId: `call_analytics_${Date.now()}`,
        toolName: 'get_website_analytics',
        arguments: {},
        result: exec
      });

      assistantReply = `### 📊 CINEVERSE Database & Platform Analytics\n\n` +
        `• **Total Catalogue Titles:** ${exec.data?.totalCatalogTitles}\n` +
        `• **Movies:** ${exec.data?.moviesCount}\n` +
        `• **TV / Web Series:** ${exec.data?.seriesCount}\n` +
        `• **Supported Worldwide Markets:** ${exec.data?.supportedCountriesCount} countries\n` +
        `• **System Status:** ${exec.data?.serverStatus}\n` +
        `• **Engine:** ${exec.data?.engine}`;
    }
    // Default helpful guidance
    else {
      assistantReply = `### ⚡ GROQ V.5 ENGINE Active\n\nI am your autonomous entertainment command assistant. I can directly execute actions on your live CINEVERSE database:\n\n` +
        `• **Audit & Maintenance:** "Find missing posters in my Indian section" or "Find duplicate movie entries"\n` +
        `• **Metadata Intelligence:** "Research Pakistani drama Parizaad" or "Find details for Queen of Tears"\n` +
        `• **AI Image Studio:** "Generate a poster for a sci-fi space thriller" or "Create a drama thumbnail"\n` +
        `• **Live News:** "Find latest entertainment news for Pakistan"\n` +
        `• **Platform Insights:** "Get website analytics"\n\n` +
        `*(Note: To connect live Groq Llama 3 cloud inference, configure your \`GROQ_API_KEY\` in the server environment. The built-in execution engine is running with full database access.)*`;
    }

    res.status(200).json({
      ok: true,
      provider: 'built-in',
      model: 'GROQ V.5 Local Engine',
      hasGroqKey: Boolean(groqApiKey),
      message: {
        role: 'assistant',
        content: assistantReply
      },
      toolExecutions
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
