import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import {
  buildRobotsTxt,
  buildSitemapXml,
  fetchPublishedCatalogForSitemap,
  FirebaseConfigSubset
} from '../src/services/sitemapBuilder';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');
const PUBLIC_DIR = path.join(ROOT_DIR, 'public');

function readFirebaseConfig(): FirebaseConfigSubset {
  const configPath = path.join(ROOT_DIR, 'firebase-applet-config.json');
  try {
    const raw = fs.readFileSync(configPath, 'utf-8');
    return JSON.parse(raw) as FirebaseConfigSubset;
  } catch {
    return { projectId: '' };
  }
}

function resolveBuildSiteOrigin(): string {
  const candidates = [
    process.env.SITE_URL,
    process.env.VITE_SITE_URL,
    process.env.URL, // Injected automatically by Netlify during production builds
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
  if (!fs.existsSync(PUBLIC_DIR)) {
    fs.mkdirSync(PUBLIC_DIR, { recursive: true });
  }

  const siteOrigin = resolveBuildSiteOrigin();
  const firebaseConfig = readFirebaseConfig();
  const publishedCatalog = await fetchPublishedCatalogForSitemap(firebaseConfig);

  const sitemapXml = buildSitemapXml(siteOrigin, publishedCatalog);
  const robotsTxt = buildRobotsTxt(siteOrigin);

  fs.writeFileSync(path.join(PUBLIC_DIR, 'sitemap.xml'), sitemapXml, 'utf-8');
  fs.writeFileSync(path.join(PUBLIC_DIR, 'robots.txt'), robotsTxt, 'utf-8');

  const urlCount = (sitemapXml.match(/<url>/g) || []).length;
  console.log(
    `[SEO] Generated public/sitemap.xml (${urlCount} URLs, origin: ${siteOrigin}) and public/robots.txt`
  );
}

run().catch((err) => {
  console.error('[SEO] Failed to generate sitemap:', err);
  process.exit(1);
});
