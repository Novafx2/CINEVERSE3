import {
  buildSitemapXml,
  fetchPublishedCatalogForSitemap,
  FirebaseConfigSubset
} from '../../src/services/sitemapBuilder';
import firebaseConfigJson from '../../firebase-applet-config.json';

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

export default async function handler(req: Request): Promise<Response> {
  try {
    const origin = resolveOrigin(req);
    const rawConfig = firebaseConfigJson as FirebaseConfigSubset;
    const fbConfig: FirebaseConfigSubset = {
      projectId: rawConfig.projectId || '',
      firestoreDatabaseId: rawConfig.firestoreDatabaseId
    };
    const publishedCatalog = await fetchPublishedCatalogForSitemap(fbConfig);
    const xml = buildSitemapXml(origin, publishedCatalog);

    return new Response(xml, {
      status: 200,
      headers: {
        'Content-Type': 'application/xml; charset=utf-8',
        'Cache-Control': 'public, max-age=120'
      }
    });
  } catch (err: any) {
    return new Response(err?.message || 'Failed to generate live sitemap', {
      status: 500,
      headers: { 'Content-Type': 'text/plain; charset=utf-8' }
    });
  }
}
