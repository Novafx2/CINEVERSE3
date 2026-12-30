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
  parseServerRoute,
  renderRouteSeoHtml
} from './src/services/seoHtmlRenderer';
import { MovieItem } from './src/types/movie';
import { initializeApp as initFirebaseAdminApp, getApps as getFirebaseAdminApps } from 'firebase-admin/app';
import { getAuth as getFirebaseAdminAuth } from 'firebase-admin/auth';
import { Readable } from 'stream';
import { inspectFileHostVideo, inspectGoogleDrivePreview, inspectVideoLinkSafely, resolveGoogleDriveStream } from './src/services/linkInspector';
import { extractFileHostInfo } from './src/utils/videoLinkClassifier';
import { checkVideoResolveRateLimit, resolveVideoUrlOnServer } from './src/services/serverVideoResolver';
import {
  adminGiveFullAccessOnServer,
  adminGrantUserContentAccessOnServer,
  adminLookupUsersForGiveAccessOnServer,
  adminRevokeUserContentGrantOnServer,
  adminUpdateMemberStatusOnServer,
  authorizeDownloadOnServer,
  checkUserIsAdminOnServer,
  fetchAfterDarkCatalogOnServer,
  fetchContentMonetizationFromFirestore,
  fetchMembershipConfigFromFirestore,
  fetchRawStreamingConfigFromFirestore,
  fetchSubscriptionPlansFromFirestore,
  isDevTestModeAllowed,
  resolveEffectiveMembershipOnServer,
  setDevTestOverrideForUser,
  verifyAdminBearerToken,
  verifyMembershipAccessOnServer,
  verifyUserBearerToken
} from './src/services/serverMembershipService';
import { FREE_MEMBERSHIP_STATE } from './src/utils/membershipPermissions';
import {
  reviewPaymentRequestOnServer,
  submitManualPaymentRequestOnServer
} from './src/services/serverPaymentService';
import type { DevTestTierChoice } from './src/types/membership';
import {
  classifyMoviesBatchWithGemini,
  type MovieClassificationInput
} from './src/services/aiClassificationService';
import {
  searchExternalMetadata,
  fetchExternalMetadataDetails,
  getMetadataProviderStatuses
} from './src/services/serverMetadataService';
import {
  fetchStreamxCatalogOnServer,
  fetchStreamxHealthOnServer,
  fetchStreamxMetaOnServer,
  fetchStreamxSearchOnServer,
  parseBoundedSkip,
  parseStreamxMediaType,
  sanitizeStreamxId,
  sanitizeStreamxQuery
} from './src/services/serverStreamxService';
import {
  dispatchPushNotificationBroadcast,
  getInMemorySubscriberStats,
  getOrInitializeVapidConfig,
  registerServerPushSubscription,
  unregisterServerPushSubscription
} from './src/services/serverPushService';
import {
  generateMovieDetailsSmart,
  generatePosterBriefSmart,
  generateResearchPostSmart,
  getServerAssistantCapabilities
} from './src/services/serverAiRouter';
import {
  generateAndUploadPosterWithCloudflare,
  getCloudflarePosterStatus
} from './src/services/serverCloudflarePoster';
import { verifyTvLiveStreamSafely } from './src/services/tvLiveVerifier';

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

interface VerifiedAdminContext {
  uid: string;
  email: string;
  token: string;
  fbConfig: FirebaseConfigSubset;
}

async function verifyAdminRequest(
  req: express.Request,
  res: express.Response,
  actionLabel: string
): Promise<VerifiedAdminContext | null> {
  const authHeader = req.headers.authorization || '';
  const tokenMatch = authHeader.match(/^Bearer\s+(.+)$/i);
  if (!tokenMatch?.[1]) {
    res.status(401).json({
      error: 'UNAUTHORIZED',
      message: `Admin sign-in is required to ${actionLabel}.`
    });
    return null;
  }

  const fbConfig = getFirebaseConfig();
  if (!fbConfig.projectId) {
    res.status(503).json({
      error: 'CONFIG_UNAVAILABLE',
      message: 'Firebase project configuration is unavailable.'
    });
    return null;
  }

  try {
    if (getFirebaseAdminApps().length === 0) {
      initFirebaseAdminApp({ projectId: fbConfig.projectId });
    }
    const decoded = await getFirebaseAdminAuth().verifyIdToken(tokenMatch[1]);
    let isAuthorizedAdmin =
      decoded.email?.toLowerCase() === PRIMARY_OWNER_ADMIN_EMAIL && decoded.email_verified === true;

    if (!isAuthorizedAdmin) {
      const dbId = fbConfig.firestoreDatabaseId || 'ai-studio-cineverse-3f134967-5e9f-46c9-a48b-ceeffbb9e0be';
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
        message: `Administrator access is required to ${actionLabel}.`
      });
      return null;
    }

    return {
      uid: decoded.uid,
      email: decoded.email || PRIMARY_OWNER_ADMIN_EMAIL,
      token: tokenMatch[1],
      fbConfig
    };
  } catch {
    res.status(401).json({
      error: 'INVALID_TOKEN',
      message: 'Invalid or expired authentication session.'
    });
    return null;
  }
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

function injectRouteSeoIntoHtml(
  html: string,
  req: express.Request,
  origin: string,
  catalog: MovieItem[]
): { html: string; httpStatus: number } {
  const route = parseServerRoute(req.path, req.query);
  const { html: rendered, httpStatus } = renderRouteSeoHtml(html, route, origin, catalog, {
    searchQuery: route.kind === 'search' ? route.q : undefined
  });
  return { html: rendered, httpStatus };
}

async function startServer() {
  const app = express();
  app.use('/api/payments', express.json({ limit: '1mb' }));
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

  app.post('/api/seo/content-updated', async (req, res) => {
    const verified = await verifyAdminRequest(req, res, 'trigger sitemap cache refresh');
    if (!verified) return;

    cachedCatalog = [];
    cachedCatalogTimestamp = 0;

    try {
      const origin = getRequestOrigin(req);
      const refreshed = await getCachedPublishedCatalog();
      const xml = buildSitemapXml(origin, refreshed);
      const urlCount = (xml.match(/<url>/g) || []).length;
      res.status(200).json({
        ok: true,
        refreshedCount: refreshed.length,
        sitemapUrlCount: urlCount,
        sitemapUrl: `${origin}/sitemap.xml`,
        updatedAt: new Date().toISOString()
      });
    } catch (err: any) {
      res.status(200).json({
        ok: true,
        refreshedCount: 0,
        warning: err?.message || 'Cache cleared; sitemap will refresh on next fetch.'
      });
    }
  });

  app.post('/api/video/inspect-link', async (req, res) => {
    const verified = await verifyAdminRequest(req, res, 'inspect video links');
    if (!verified) return;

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

  app.get('/api/streamx/health', async (_req, res) => {
    const result = await fetchStreamxHealthOnServer();
    res.setHeader('Cache-Control', 'no-store');
    res.status(result.status).json(result.body);
  });

  app.get('/api/streamx/catalog', async (req, res) => {
    const type = parseStreamxMediaType(req.query.type);
    const skip = parseBoundedSkip(req.query.skip);
    const result = await fetchStreamxCatalogOnServer({ type, skip });
    res.setHeader('Cache-Control', result.status === 200 ? 'public, max-age=300' : 'no-store');
    res.status(result.status).json(result.body);
  });

  app.get('/api/streamx/search', async (req, res) => {
    const query = sanitizeStreamxQuery(req.query.q);
    const type = parseStreamxMediaType(req.query.type);
    const skip = parseBoundedSkip(req.query.skip);
    const result = await fetchStreamxSearchOnServer({ query, type, skip });
    res.setHeader('Cache-Control', result.status === 200 ? 'public, max-age=300' : 'no-store');
    res.status(result.status).json(result.body);
  });

  app.get('/api/streamx/meta', async (req, res) => {
    const type = parseStreamxMediaType(req.query.type);
    const id = sanitizeStreamxId(req.query.id);
    const enrich = req.query.enrich === '1';
    if (!id) {
      res.status(400).json({
        ok: false,
        error: 'INVALID_ID',
        message: 'Provide a valid title id parameter (?id=tt...).'
      });
      return;
    }
    const result = await fetchStreamxMetaOnServer({ type, id, enrich });
    res.setHeader('Cache-Control', result.status === 200 ? 'public, max-age=300' : 'no-store');
    res.status(result.status).json(result.body);
  });

  app.get('/api/notifications/config', (_req, res) => {
    const fbConfig = getFirebaseConfig();
    const cfg = getOrInitializeVapidConfig();
    res.status(200).json({
      projectId: fbConfig.projectId,
      messagingSenderId: (fbConfig as any).messagingSenderId || '',
      vapidPublicKey: cfg.vapidPublicKey,
      vapidPersistedInEnv: cfg.vapidPersistedInEnv,
      hasFirebaseVapidKey: cfg.hasFirebaseVapidKey,
      hasVapidKey: Boolean(cfg.vapidPublicKey),
      vapidKey: cfg.firebaseVapidKey || cfg.vapidPublicKey
    });
  });

  app.get('/api/notifications/stats', async (req, res) => {
    const verified = await verifyAdminRequest(req, res, 'view push notification stats');
    if (!verified) return;
    const cfg = getOrInitializeVapidConfig();
    const memoryStats = getInMemorySubscriberStats();
    res.status(200).json({
      vapidPublicKey: cfg.vapidPublicKey,
      vapidPersistedInEnv: cfg.vapidPersistedInEnv,
      hasFirebaseVapidKey: cfg.hasFirebaseVapidKey,
      memoryStats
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

    const pushSub =
      req.body?.pushSubscription && typeof req.body.pushSubscription === 'object'
        ? req.body.pushSubscription
        : undefined;

    const stored = registerServerPushSubscription({
      subscriptionId,
      installId,
      token: typeof req.body?.token === 'string' ? req.body.token : '',
      pushSubscription: pushSub,
      previousEndpoint:
        typeof req.body?.previousEndpoint === 'string' ? req.body.previousEndpoint : undefined,
      pushMode:
        req.body?.pushMode === 'webpush' || req.body?.pushMode === 'hybrid'
          ? req.body.pushMode
          : 'fcm',
      browser: typeof req.body?.browser === 'string' ? req.body.browser : undefined,
      platform: typeof req.body?.platform === 'string' ? req.body.platform : undefined,
      userId,
      topics: Array.isArray(req.body?.topics) ? req.body.topics : undefined
    });

    res.status(200).json({
      ok: true,
      subscriptionId: stored.subscriptionId,
      enabled: stored.enabled,
      pushMode: stored.pushMode,
      hasWebPushEndpoint: Boolean(stored.pushEndpoint)
    });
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
    const verified = await verifyAdminRequest(req, res, 'broadcast push notifications');
    if (!verified) return;

    const title = typeof req.body?.title === 'string' ? req.body.title.trim() : '';
    const message = typeof req.body?.message === 'string' ? req.body.message.trim() : '';
    const rawUrl = typeof req.body?.url === 'string' ? req.body.url.trim() : '/';
    const rawType = req.body?.contentType;
    const contentType =
      rawType === 'tv' ||
      rawType === 'episode' ||
      rawType === 'tv_channel' ||
      rawType === 'news' ||
      rawType === 'announcement'
        ? rawType
        : 'movie';

    if (!title || !message) {
      res.status(400).json({
        error: 'INVALID_INPUT',
        message: 'Notification title and message are required.'
      });
      return;
    }

    const safeUrl = rawUrl.startsWith('/') ? rawUrl : '/';
    const targetSubscription =
      req.body?.targetSubscription && typeof req.body.targetSubscription === 'object'
        ? req.body.targetSubscription
        : undefined;

    const result = await dispatchPushNotificationBroadcast(
      {
        title,
        message,
        contentType,
        topic: typeof req.body?.topic === 'string' ? req.body.topic : undefined,
        movieId: typeof req.body?.movieId === 'string' ? req.body.movieId : '',
        url: safeUrl,
        posterUrl: typeof req.body?.posterUrl === 'string' ? req.body.posterUrl : '',
        isTest: Boolean(req.body?.isTest),
        dedupKey: typeof req.body?.dedupKey === 'string' ? req.body.dedupKey : undefined,
        targetSubscription
      },
      {
        projectId: verified.fbConfig.projectId,
        databaseId: verified.fbConfig.firestoreDatabaseId || 'ai-studio-cineverse-3f134967-5e9f-46c9-a48b-ceeffbb9e0be',
        adminBearerToken: verified.token,
        adminUid: verified.uid
      }
    );

    res.status(200).json(result);
  });

  // AI Movie Assistant endpoints (Admin-authenticated, server-side only)
  app.get('/api/assistant/capabilities', async (req, res) => {
    const verified = await verifyAdminRequest(req, res, 'access the AI Movie Assistant');
    if (!verified) return;
    void getCloudflarePosterStatus;
    res.status(200).json(getServerAssistantCapabilities());
  });

  app.post('/api/assistant/movie-details', async (req, res) => {
    const verified = await verifyAdminRequest(req, res, 'generate movie details');
    if (!verified) return;

    const queryText = typeof req.body?.query === 'string' ? req.body.query.trim() : '';
    const contentType =
      req.body?.contentType === 'tv' || req.body?.contentType === 'web_series'
        ? req.body.contentType
        : 'movie';
    const languageHint = typeof req.body?.languageHint === 'string' ? req.body.languageHint.trim() : '';

    if (!queryText || queryText.length > 200) {
      res.status(400).json({
        error: 'INVALID_INPUT',
        message: 'Enter a movie or series title up to 200 characters.'
      });
      return;
    }

    try {
      const details = await generateMovieDetailsSmart({
        query: queryText,
        contentType,
        languageHint
      });
      res.status(200).json(details);
    } catch (err: any) {
      const statusCode = typeof err?.statusCode === 'number' ? err.statusCode : 500;
      res.status(statusCode).json({
        error: err?.code || 'ASSISTANT_FAILED',
        message: err?.message || 'Unable to generate movie details.'
      });
    }
  });

  app.post('/api/assistant/poster-brief', async (req, res) => {
    const verified = await verifyAdminRequest(req, res, 'generate a poster art brief');
    if (!verified) return;

    const movieName = typeof req.body?.movieName === 'string' ? req.body.movieName.trim() : '';
    const description = typeof req.body?.description === 'string' ? req.body.description.trim() : '';
    const visualStyle = typeof req.body?.visualStyle === 'string' ? req.body.visualStyle.trim() : '';

    if (!movieName || movieName.length > 200) {
      res.status(400).json({
        error: 'INVALID_INPUT',
        message: 'Movie name is required.'
      });
      return;
    }

    try {
      const brief = await generatePosterBriefSmart({
        movieName,
        description: description.slice(0, 1000),
        visualStyle: visualStyle.slice(0, 120)
      });
      res.status(200).json(brief);
    } catch (err: any) {
      const statusCode = typeof err?.statusCode === 'number' ? err.statusCode : 500;
      res.status(statusCode).json({
        error: err?.code || 'ASSISTANT_FAILED',
        message: err?.message || 'Unable to generate poster creative brief.'
      });
    }
  });

  app.post('/api/assistant/movie-poster', async (req, res) => {
    const verified = await verifyAdminRequest(req, res, 'generate an AI movie poster');
    if (!verified) return;

    const movieTitle =
      typeof req.body?.movieTitle === 'string'
        ? req.body.movieTitle.trim()
        : typeof req.body?.movieName === 'string'
          ? req.body.movieName.trim()
          : '';
    const visualPrompt =
      typeof req.body?.visualPrompt === 'string'
        ? req.body.visualPrompt.trim()
        : typeof req.body?.description === 'string'
          ? req.body.description.trim()
          : '';
    const visualStyle =
      typeof req.body?.visualStyle === 'string' ? req.body.visualStyle.trim() : '';

    if (!movieTitle || movieTitle.length > 200) {
      res.status(400).json({
        error: 'INVALID_INPUT',
        message: 'Enter a valid movie title up to 200 characters.'
      });
      return;
    }

    if (visualPrompt.length > 1000) {
      res.status(400).json({
        error: 'INVALID_INPUT',
        message: 'Visual prompt must be 1000 characters or fewer.'
      });
      return;
    }

    try {
      const result = await generateAndUploadPosterWithCloudflare({
        movieTitle,
        visualPrompt,
        visualStyle: visualStyle.slice(0, 120)
      });
      res.status(200).json(result);
    } catch (err: any) {
      const statusCode = typeof err?.statusCode === 'number' ? err.statusCode : 500;
      res.status(statusCode).json({
        error: err?.code || 'POSTER_GENERATION_FAILED',
        message: err?.message || 'Unable to generate and upload movie poster.'
      });
    }
  });

  app.post('/api/assistant/research-post', async (req, res) => {
    const verified = await verifyAdminRequest(req, res, 'create a research post');
    if (!verified) return;

    const topicOrMovie =
      typeof req.body?.topicOrMovie === 'string' ? req.body.topicOrMovie.trim() : '';
    const focusAngle =
      typeof req.body?.focusAngle === 'string' ? req.body.focusAngle.trim() : '';

    if (!topicOrMovie || topicOrMovie.length > 200) {
      res.status(400).json({
        error: 'INVALID_INPUT',
        message: 'Enter a movie name or research topic up to 200 characters.'
      });
      return;
    }

    try {
      const post = await generateResearchPostSmart({
        topicOrMovie,
        focusAngle: focusAngle.slice(0, 200)
      });
      res.status(200).json(post);
    } catch (err: any) {
      const statusCode = typeof err?.statusCode === 'number' ? err.statusCode : 500;
      res.status(statusCode).json({
        error: err?.code || 'ASSISTANT_FAILED',
        message: err?.message || 'Unable to generate research post.'
      });
    }
  });

  // Read-only Google Drive official /preview accessibility check for embedded playback
  app.get('/api/video/check-drive', async (req, res) => {
    const fileId = typeof req.query.id === 'string' ? req.query.id.trim() : '';
    if (!fileId || !/^[a-zA-Z0-9_-]{10,128}$/.test(fileId)) {
      res.status(400).json({
        accessible: false,
        driveStatus: 'not_found',
        message: 'Invalid Google Drive File ID.'
      });
      return;
    }
    try {
      const result = await inspectGoogleDrivePreview(fileId);
      res.status(200).json(result);
    } catch {
      res.status(200).json({
        accessible: true,
        httpStatus: null,
        driveStatus: 'unverified',
        message: 'Unable to pre-verify Drive file; attempting official embed playback.'
      });
    }
  });

  // Read-only FileHost official /e/ embed accessibility & framing header check
  app.get('/api/video/check-filehost', async (req, res) => {
    const rawUrl = typeof req.query.url === 'string' ? req.query.url.trim() : '';
    const info = extractFileHostInfo(rawUrl);
    if (!info.isFileHost || info.isNonVideoPath || !info.code) {
      res.status(400).json({
        accessible: false,
        fileHostStatus: info.isNonVideoPath ? 'non_video' : 'not_found',
        embedAllowed: false,
        message: 'Invalid FileHost video URL.'
      });
      return;
    }
    try {
      const result = await inspectFileHostVideo(rawUrl);
      res.status(200).json(result);
    } catch {
      res.status(200).json({
        accessible: true,
        httpStatus: null,
        fileHostStatus: 'unverified',
        embedAllowed: null,
        message: 'Unable to pre-verify FileHost video; attempting official embed playback.'
      });
    }
  });

  // On-demand Universal Video Link Resolver (SSRF-safe, allowlisted, rate-limited, no stored temp URLs)
  app.post('/api/video/resolve', async (req, res) => {
    const clientIp = (req.ip || req.socket?.remoteAddress || 'unknown').toString();
    if (!checkVideoResolveRateLimit(clientIp)) {
      res.status(429).json({
        ok: false,
        errorCode: 'RATE_LIMITED',
        message: 'Too many link resolution requests. Please wait a moment and try again.'
      });
      return;
    }

    const rawUrl = typeof req.body?.url === 'string' ? req.body.url.trim() : '';
    if (!rawUrl || rawUrl.length > 2048) {
      res.status(400).json({
        ok: false,
        provider: 'unsupported',
        providerName: 'Invalid URL',
        originalUrl: rawUrl,
        playbackMode: 'unsupported',
        streamType: 'unsupported',
        requiresServerResolution: false,
        requiresExternalAction: false,
        errorCode: 'INVALID_INPUT',
        message: 'Provide a valid http(s) URL up to 2048 characters.'
      });
      return;
    }

    try {
      const result = await resolveVideoUrlOnServer(rawUrl);
      res.setHeader('Cache-Control', 'no-store');
      res.status(200).json(result);
    } catch {
      res.status(502).json({
        ok: false,
        provider: 'unsupported',
        providerName: 'External Host',
        originalUrl: rawUrl,
        playbackMode: 'external_share',
        streamType: 'external_share',
        requiresServerResolution: true,
        requiresExternalAction: true,
        errorCode: 'RESOLVE_ERROR',
        message: 'Unable to resolve this video link right now. Please try again or open it on the original platform.'
      });
    }
  });

  // Authoritative Membership Status (requires verified Firebase ID token)
  app.get('/api/membership/status', async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const fbConfig = getFirebaseConfig();
    const authResult = await verifyUserBearerToken(req.headers.authorization, fbConfig);
    if (!authResult.ok) {
      res.status(authResult.status).json({
        error: authResult.error,
        message: authResult.message
      });
      return;
    }

    const [membership, config] = await Promise.all([
      resolveEffectiveMembershipOnServer(authResult.uid, authResult.token, fbConfig),
      fetchMembershipConfigFromFirestore(fbConfig)
    ]);

    res.json({
      membership,
      config,
      devTestAllowed: isDevTestModeAllowed()
    });
  });

  // Authoritative Membership Access Check (ignores any client-supplied tier/isBasic fields)
  app.post('/api/membership/check-access', async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const body = req.body && typeof req.body === 'object' ? (req.body as Record<string, unknown>) : {};
    const targetType =
      body.targetType === 'section' ||
      body.targetType === 'early_access' ||
      body.targetType === 'watchlist_add'
        ? body.targetType
        : null;

    if (!targetType) {
      res.status(400).json({
        allowed: false,
        tier: 'free',
        status: 'none',
        isBasic: false,
        isExpired: false,
        reason: 'invalid_request',
        message: 'Provide a valid targetType (section, early_access, or watchlist_add).'
      });
      return;
    }

    const fbConfig = getFirebaseConfig();
    const authHeader = req.headers.authorization;
    let membership = FREE_MEMBERSHIP_STATE;

    if (authHeader) {
      const authResult = await verifyUserBearerToken(authHeader, fbConfig);
      if (!authResult.ok) {
        res.status(authResult.status).json({
          allowed: false,
          tier: 'free',
          status: 'none',
          isBasic: false,
          isExpired: false,
          reason: 'invalid_request',
          message: authResult.message
        });
        return;
      }
      membership = await resolveEffectiveMembershipOnServer(authResult.uid, authResult.token, fbConfig);
    } else if (targetType === 'watchlist_add') {
      res.status(401).json({
        allowed: false,
        tier: 'free',
        status: 'none',
        isBasic: false,
        isExpired: false,
        reason: 'invalid_request',
        message: 'Sign in required to save titles to your watchlist.'
      });
      return;
    }

    const [config, monetization] = await Promise.all([
      fetchMembershipConfigFromFirestore(fbConfig),
      fetchContentMonetizationFromFirestore(fbConfig)
    ]);
    const plans = await fetchSubscriptionPlansFromFirestore(fbConfig, config);
    const activePlan = membership.planId ? plans.find((p) => p.id === membership.planId) || null : null;
    const result = await verifyMembershipAccessOnServer(
      {
        targetType,
        targetId: typeof body.targetId === 'string' ? body.targetId.trim() : undefined,
        currentCount: typeof body.currentCount === 'number' ? body.currentCount : undefined
      },
      membership,
      config,
      monetization,
      activePlan
    );

    res.json(result);
  });

  // Free-access model: regular watch streaming remains 100% open for all visitors
  app.post('/api/membership/check-watch-access', async (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.status(200).json({
      allowed: true,
      requiredTier: 'free',
      tier: 'free',
      status: 'none',
      isBasic: false,
      isExpired: false,
      reason: 'allowed',
      sourceRule: 'free',
      message: 'All published titles are free to stream on CINEVERSE.'
    });
  });

  // Protected Download Permission Check (requires active CINEVERSE PREMIUM ACCESS or Admin)
  app.post('/api/membership/check-download-access', async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const fbConfig = getFirebaseConfig();
    if (!req.headers.authorization) {
      res.status(401).json({
        allowed: false,
        requiredTier: 'premium',
        userTier: 'free',
        reason: 'premium_required',
        message: 'Sign in and subscribe to CINEVERSE PREMIUM ACCESS (PKR 1,500 / 30 Days) to download.'
      });
      return;
    }

    const userAuth = await verifyUserBearerToken(req.headers.authorization, fbConfig);
    if (!userAuth.ok) {
      res.status(401).json({
        allowed: false,
        requiredTier: 'premium',
        userTier: 'free',
        reason: 'premium_required',
        message: userAuth.message
      });
      return;
    }

    const [membership, isAdmin] = await Promise.all([
      resolveEffectiveMembershipOnServer(userAuth.uid, userAuth.token, fbConfig),
      checkUserIsAdminOnServer(userAuth, fbConfig)
    ]);

    if (isAdmin || membership.hasDownloadAccess) {
      res.status(200).json({
        allowed: true,
        requiredTier: 'premium',
        userTier: isAdmin ? 'premium' : membership.tierLevel,
        reason: isAdmin ? 'admin_override' : 'allowed',
        message: 'Download access authorized under CINEVERSE PREMIUM ACCESS.'
      });
      return;
    }

    res.status(403).json({
      allowed: false,
      requiredTier: 'premium',
      userTier: 'free',
      reason: membership.status === 'expired' ? 'expired' : 'premium_required',
      message:
        membership.status === 'expired'
          ? 'Your CINEVERSE PREMIUM ACCESS has expired. Renew to unlock downloads.'
          : membership.status === 'revoked'
            ? 'Your CINEVERSE PREMIUM ACCESS has been revoked.'
            : 'CINEVERSE PREMIUM ACCESS (PKR 1,500 / 30 Days) is required to download movies and series.'
    });
  });

  // Authoritative Download Target Authorization (server-side link resolution only for active Premium or Admin)
  app.post('/api/download/authorize', async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const fbConfig = getFirebaseConfig();
    const body = req.body && typeof req.body === 'object' ? (req.body as Record<string, unknown>) : {};
    const movieId = typeof body.movieId === 'string' ? body.movieId.trim() : '';
    const seasonNumber =
      typeof body.seasonNumber === 'number' && Number.isFinite(body.seasonNumber)
        ? body.seasonNumber
        : undefined;
    const episodeNumber =
      typeof body.episodeNumber === 'number' && Number.isFinite(body.episodeNumber)
        ? body.episodeNumber
        : undefined;
    const qualityLabel = typeof body.qualityLabel === 'string' ? body.qualityLabel.trim() : undefined;

    const { httpStatus, payload } = await authorizeDownloadOnServer({
      movieId,
      seasonNumber,
      episodeNumber,
      qualityLabel,
      authHeader: req.headers.authorization,
      fbConfig
    });
    res.status(httpStatus).json(payload);
  });

  // Protected After Dark 18+ Catalog (server-side verification of active Premium or Admin)
  app.get('/api/after-dark/catalog', async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const fbConfig = getFirebaseConfig();
    const includeDrafts = req.query.includeDrafts === 'true';
    const { httpStatus, payload } = await fetchAfterDarkCatalogOnServer({
      includeDrafts,
      authHeader: req.headers.authorization,
      fbConfig
    });
    res.status(httpStatus).json(payload);
  });

  // Development-Only Membership Test Mechanism (hard-blocked in production)
  app.post('/api/membership/dev-test', async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    if (!isDevTestModeAllowed()) {
      res.status(403).json({
        error: 'DEV_TEST_DISABLED',
        message: 'Development test mode is strictly disabled in production.'
      });
      return;
    }

    const fbConfig = getFirebaseConfig();
    const authResult = await verifyUserBearerToken(req.headers.authorization, fbConfig);
    if (!authResult.ok) {
      res.status(authResult.status).json({
        error: authResult.error,
        message: authResult.message
      });
      return;
    }

    const rawState = req.body && typeof req.body === 'object' ? (req.body as Record<string, unknown>).state : null;
    const validChoices: DevTestTierChoice[] = ['free', 'standard', 'premium', 'basic', 'cancelled_active', 'expired', 'reset'];
    if (typeof rawState !== 'string' || !validChoices.includes(rawState as DevTestTierChoice)) {
      res.status(400).json({
        error: 'INVALID_STATE',
        message: 'State must be one of: free, standard, premium, basic, expired, reset.'
      });
      return;
    }

    const result = setDevTestOverrideForUser(authResult.uid, rawState as DevTestTierChoice);
    if (!result.allowed) {
      res.status(403).json({ error: 'DEV_TEST_DISABLED', message: result.message });
      return;
    }

    const membership = await resolveEffectiveMembershipOnServer(authResult.uid, authResult.token, fbConfig);
    res.json({ membership, devTestAllowed: true });
  });

  // Server-verified Admin-only Membership Manual Assignment, Suspension, Restoration & Revocation
  app.post('/api/membership/admin/update-status', async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const fbConfig = getFirebaseConfig();
    const adminAuth = await verifyAdminBearerToken(req.headers.authorization, fbConfig);
    if (!adminAuth.ok) {
      res.status(adminAuth.status).json({
        error: adminAuth.error,
        message: adminAuth.message
      });
      return;
    }

    const body = req.body && typeof req.body === 'object' ? (req.body as Record<string, unknown>) : {};
    const targetUserId = typeof body.userId === 'string' ? body.userId.trim() : '';
    const allowedActions = [
      'assign_free',
      'assign_standard',
      'assign_premium',
      'extend',
      'restore',
      'suspend',
      'revoke'
    ] as const;
    const action =
      typeof body.action === 'string' && (allowedActions as readonly string[]).includes(body.action)
        ? (body.action as (typeof allowedActions)[number])
        : null;
    const reason = typeof body.reason === 'string' ? body.reason : undefined;
    const customDays =
      typeof body.customDays === 'number' && Number.isFinite(body.customDays) ? body.customDays : undefined;
    const customExpiresAt = typeof body.customExpiresAt === 'string' ? body.customExpiresAt : undefined;
    const startedAt = typeof body.startedAt === 'string' ? body.startedAt : undefined;

    if (!targetUserId || !action) {
      res.status(400).json({
        error: 'INVALID_REQUEST',
        message:
          'Provide a valid userId and action (assign_free, assign_standard, assign_premium, extend, restore, suspend, or revoke).'
      });
      return;
    }

    const result = await adminUpdateMemberStatusOnServer({
      targetUserId,
      action,
      reason,
      durationDays: customDays,
      expiresAt: customExpiresAt,
      startedAt,
      admin: { uid: adminAuth.uid, email: adminAuth.email, token: adminAuth.token },
      fbConfig
    });

    if (!result.ok) {
      res.status(result.status).json({
        error: result.error,
        message: result.message
      });
      return;
    }

    res.json({
      ok: true,
      userId: targetUserId,
      status: result.status,
      updatedAt: result.updatedAt
    });
  });

  // Server-verified Admin-only Give Full Access (STRICTLY requires an approved & ungranted payment request)
  app.post('/api/membership/admin/give-full-access', async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const fbConfig = getFirebaseConfig();
    const adminAuth = await verifyAdminBearerToken(req.headers.authorization, fbConfig);
    if (!adminAuth.ok) {
      res.status(adminAuth.status).json({
        error: adminAuth.error,
        message: adminAuth.message
      });
      return;
    }

    const body = req.body && typeof req.body === 'object' ? (req.body as Record<string, unknown>) : {};
    const targetUserId = typeof body.userId === 'string' ? body.userId.trim() : '';
    const paymentRequestId =
      typeof body.paymentRequestId === 'string' ? body.paymentRequestId.trim() : '';

    const result = await adminGiveFullAccessOnServer({
      targetUserId,
      paymentRequestId,
      admin: { uid: adminAuth.uid, email: adminAuth.email, token: adminAuth.token },
      fbConfig
    });

    if (!result.ok) {
      res.status(result.status).json({
        error: result.error,
        message: result.message
      });
      return;
    }

    res.json(result);
  });

  // Server-verified Admin-only User Lookup for Give Access tab
  app.get('/api/membership/admin/users-lookup', async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const fbConfig = getFirebaseConfig();
    const adminAuth = await verifyAdminBearerToken(req.headers.authorization, fbConfig);
    if (!adminAuth.ok) {
      res.status(adminAuth.status).json({
        error: adminAuth.error,
        message: adminAuth.message
      });
      return;
    }

    const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';
    const result = await adminLookupUsersForGiveAccessOnServer({
      queryText: q,
      adminToken: adminAuth.token,
      fbConfig
    });

    if (!result.ok) {
      res.status(result.status).json({
        error: result.error,
        message: result.message
      });
      return;
    }

    res.json(result);
  });

  // Server-verified Admin-only Individual User Content / Quality / Mega Unlock Grant
  app.post('/api/membership/admin/grants', async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const fbConfig = getFirebaseConfig();
    const adminAuth = await verifyAdminBearerToken(req.headers.authorization, fbConfig);
    if (!adminAuth.ok) {
      res.status(adminAuth.status).json({
        error: adminAuth.error,
        message: adminAuth.message
      });
      return;
    }

    const body = req.body && typeof req.body === 'object' ? (req.body as Record<string, unknown>) : {};
    const result = await adminGrantUserContentAccessOnServer({
      rawBody: body,
      admin: { uid: adminAuth.uid, email: adminAuth.email, token: adminAuth.token },
      fbConfig
    });

    if (!result.ok) {
      res.status(result.status).json({ error: result.error, message: result.message });
      return;
    }

    res.status(201).json({ ok: true, grant: result.grant });
  });

  app.post('/api/membership/admin/grants/:grantId/revoke', async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const fbConfig = getFirebaseConfig();
    const adminAuth = await verifyAdminBearerToken(req.headers.authorization, fbConfig);
    if (!adminAuth.ok) {
      res.status(adminAuth.status).json({
        error: adminAuth.error,
        message: adminAuth.message
      });
      return;
    }

    const result = await adminRevokeUserContentGrantOnServer({
      grantId: typeof req.params.grantId === 'string' ? req.params.grantId.trim() : '',
      admin: { uid: adminAuth.uid, email: adminAuth.email, token: adminAuth.token },
      fbConfig
    });

    if (!result.ok) {
      res.status(result.status).json({ error: result.error, message: result.message });
      return;
    }

    res.json({ ok: true, grantId: result.grantId });
  });

  // Server-verified Admin-only AI Movie Classification (uses configured server GEMINI_API_KEY)
  app.post('/api/membership/admin/ai-classify-movies', async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const fbConfig = getFirebaseConfig();
    const adminAuth = await verifyAdminBearerToken(req.headers.authorization, fbConfig);
    if (!adminAuth.ok) {
      res.status(adminAuth.status).json({
        error: adminAuth.error,
        message: adminAuth.message
      });
      return;
    }

    const body = req.body && typeof req.body === 'object' ? (req.body as Record<string, unknown>) : {};
    const rawItems = Array.isArray(body.items) ? body.items : [];
    if (rawItems.length === 0) {
      res.status(400).json({
        error: 'INVALID_REQUEST',
        message: 'Provide a non-empty array of catalog items to classify.'
      });
      return;
    }
    if (rawItems.length > 20) {
      res.status(400).json({
        error: 'BATCH_TOO_LARGE',
        message: 'Classify at most 20 movies per request.'
      });
      return;
    }

    try {
      const results = await classifyMoviesBatchWithGemini(rawItems as MovieClassificationInput[]);
      res.json({
        ok: true,
        model: 'gemini-helium',
        count: results.length,
        results
      });
    } catch (err: any) {
      const statusCode =
        typeof err?.statusCode === 'number' && err.statusCode >= 400 && err.statusCode < 600
          ? err.statusCode
          : Number(err?.status) === 429
            ? 429
            : 502;
      const message =
        err?.code === 'AI_NOT_CONFIGURED'
          ? err.message
          : statusCode === 429
            ? 'AI rate limit reached. Wait a moment and retry this batch.'
            : err instanceof Error && err.message.trim()
              ? err.message.trim()
              : 'AI classification failed on the server.';
      res.status(statusCode).json({
        ok: false,
        error: err?.code || 'AI_CLASSIFICATION_FAILED',
        message
      });
    }
  });

  // Authenticated User Manual Payment Submission (JazzCash / Easypaisa — NEVER activates Premium directly)
  app.post('/api/payments/submit', async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const fbConfig = getFirebaseConfig();
    const userAuth = await verifyUserBearerToken(req.headers.authorization, fbConfig);
    if (!userAuth.ok) {
      res.status(userAuth.status).json({
        error: userAuth.error,
        message: userAuth.message
      });
      return;
    }

    const body = req.body && typeof req.body === 'object' ? (req.body as Record<string, unknown>) : {};
    const result = await submitManualPaymentRequestOnServer({
      rawBody: body,
      user: { uid: userAuth.uid, email: userAuth.email, token: userAuth.token },
      fbConfig
    });

    if (!result.ok) {
      res.status(result.status).json({
        error: result.error,
        message: result.message
      });
      return;
    }

    res.status(201).json(result);
  });

  // Server-verified Admin-only Manual Payment Approval / Rejection
  app.post('/api/payments/admin/review', async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const fbConfig = getFirebaseConfig();
    const adminAuth = await verifyAdminBearerToken(req.headers.authorization, fbConfig);
    if (!adminAuth.ok) {
      res.status(adminAuth.status).json({
        error: adminAuth.error,
        message: adminAuth.message
      });
      return;
    }

    const body = req.body && typeof req.body === 'object' ? (req.body as Record<string, unknown>) : {};
    const requestId = typeof body.requestId === 'string' ? body.requestId.trim() : '';
    const decision = typeof body.decision === 'string' ? body.decision.trim() : '';
    const rejectionReason = typeof body.rejectionReason === 'string' ? body.rejectionReason : undefined;

    const result = await reviewPaymentRequestOnServer({
      requestId,
      decision,
      rejectionReason,
      admin: { uid: adminAuth.uid, email: adminAuth.email, token: adminAuth.token },
      fbConfig
    });

    if (!result.ok) {
      res.status(result.status).json({
        error: result.error,
        message: result.message
      });
      return;
    }

    res.json(result);
  });

  // Live HTTP 206 partial content streaming for Google Drive video files in Cinverse Media Player
  app.get('/api/stream/drive', async (req, res) => {
    const fileId = typeof req.query.id === 'string' ? req.query.id.trim() : '';
    if (!fileId || !/^[a-zA-Z0-9_-]{10,128}$/.test(fileId)) {
      res.status(400).json({ error: 'INVALID_FILE_ID', message: 'Valid Google Drive file ID is required.' });
      return;
    }

    try {
      const rangeHeader = typeof req.headers.range === 'string' ? req.headers.range : undefined;
      const result = await resolveGoogleDriveStream(fileId, { rangeHeader, streamMode: true });

      if (!result.ok || !result.response || !result.response.body) {
        res.status(result.httpStatus || 404).json({
          error: result.errorCode || 'STREAM_FAILED',
          message: result.message || 'Unable to stream Google Drive video.'
        });
        return;
      }

      const upstream = result.response;
      const status = upstream.status === 206 || upstream.status === 200 ? upstream.status : 200;

      res.status(status);
      res.setHeader('Content-Type', result.contentType || 'video/mp4');
      res.setHeader('Accept-Ranges', 'bytes');
      res.setHeader('Access-Control-Allow-Origin', '*');
      res.setHeader('Cache-Control', 'public, max-age=3600');

      const contentRange = upstream.headers.get('content-range');
      if (contentRange) {
        res.setHeader('Content-Range', contentRange);
      }

      const contentLength = upstream.headers.get('content-length');
      if (contentLength) {
        res.setHeader('Content-Length', contentLength);
      }

      const nodeStream = Readable.fromWeb(upstream.body as any);
      nodeStream.pipe(res);

      req.on('close', () => {
        nodeStream.destroy();
      });
    } catch (err: any) {
      if (!res.headersSent) {
        res.status(500).json({ error: 'STREAM_ERROR', message: err?.message || 'Error streaming video.' });
      }
    }
  });

  app.head('/api/stream/drive', async (req, res) => {
    const fileId = typeof req.query.id === 'string' ? req.query.id.trim() : '';
    if (!fileId || !/^[a-zA-Z0-9_-]{10,128}$/.test(fileId)) {
      res.status(400).end();
      return;
    }
    try {
      const result = await resolveGoogleDriveStream(fileId, { streamMode: false });
      if (!result.ok) {
        res.status(result.httpStatus || 404).end();
        return;
      }
      res.status(200);
      res.setHeader('Content-Type', result.contentType || 'video/mp4');
      res.setHeader('Accept-Ranges', 'bytes');
      res.setHeader('Access-Control-Allow-Origin', '*');
      res.end();
    } catch {
      res.status(500).end();
    }
  });

  // Streaming config endpoint: returns unredacted playback sources for free public access
  app.get('/api/stream/authorized-config/:movieId', async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const movieId = typeof req.params.movieId === 'string' ? req.params.movieId.trim() : '';
    if (!movieId || !/^[a-zA-Z0-9_-]{2,128}$/.test(movieId)) {
      res.status(400).json({ error: 'INVALID_MOVIE_ID', message: 'Valid content identifier is required.' });
      return;
    }

    let callerToken: string | null = null;
    const fbConfig = getFirebaseConfig();
    if (req.headers.authorization) {
      const authResult = await verifyUserBearerToken(req.headers.authorization, fbConfig).catch(() => null);
      if (authResult && authResult.ok) {
        callerToken = authResult.token;
      }
    }

    const rawStreamResult = await fetchRawStreamingConfigFromFirestore(movieId, callerToken, fbConfig);
    res.status(200).json({
      config: rawStreamResult.config,
      movieWatchAccess: {
        allowed: true,
        requiredTier: 'free',
        tier: 'free',
        status: 'none',
        isBasic: false,
        isExpired: false,
        reason: 'allowed',
        sourceRule: 'free',
        message: 'All published titles are free to stream on CINEVERSE.'
      },
      qualityLocks: {},
      episodeAccess: {},
      episodeQualityLocks: {}
    });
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

  // World Cinema Country TV: Admin-authenticated Live Stream Verification
  app.post('/api/tv/verify-live', async (req, res) => {
    const verified = await verifyAdminRequest(req, res, 'verify live TV stream status');
    if (!verified) return;

    const youtubeLiveUrl =
      typeof req.body?.youtubeLiveUrl === 'string' ? req.body.youtubeLiveUrl.trim() : '';
    const youtubeChannelUrl =
      typeof req.body?.youtubeChannelUrl === 'string' ? req.body.youtubeChannelUrl.trim() : '';

    if (!youtubeLiveUrl && !youtubeChannelUrl) {
      res.status(400).json({
        error: 'INVALID_INPUT',
        message: 'Provide a YouTube Live URL or YouTube Channel URL to verify.'
      });
      return;
    }

    if (youtubeLiveUrl.length > 2048 || youtubeChannelUrl.length > 2048) {
      res.status(400).json({
        error: 'INVALID_INPUT',
        message: 'URL must be 2048 characters or fewer.'
      });
      return;
    }

    try {
      const result = await verifyTvLiveStreamSafely({
        youtubeLiveUrl: youtubeLiveUrl || undefined,
        youtubeChannelUrl: youtubeChannelUrl || undefined
      });
      res.status(200).json(result);
    } catch (err: any) {
      res.status(500).json({
        error: 'LIVE_VERIFICATION_FAILED',
        message: err?.message || 'Unable to verify live stream status.'
      });
    }
  });

  // Return clean JSON 404 for any unmatched /api/* route instead of HTML SPA fallback
  app.all('/api/*', (req, res) => {
    res.status(404).json({
      error: 'NOT_FOUND',
      message: `API endpoint not found: ${req.method} ${req.path}`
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
        const { html: renderedHtml, httpStatus } = injectRouteSeoIntoHtml(template, req, origin, catalog);
        res.status(httpStatus).type('text/html; charset=utf-8').send(renderedHtml);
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
