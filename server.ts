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
      const publishedCatalog = await fetchPublishedCatalogForSitemap(getFirebaseConfig());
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
    app.use(express.static(path.resolve(__dirname, 'dist')));
    app.get('*', (req, res) => {
      res.sendFile(path.resolve(__dirname, 'dist', 'index.html'));
    });
  }

  const PORT = Number(process.env.PORT) || 3000;
  app.listen(PORT, '0.0.0.0', () => {
    console.log(`CINEVERSE server running on port ${PORT} (Production: ${isProduction})`);
  });
}

startServer();
