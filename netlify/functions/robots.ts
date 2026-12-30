import { buildRobotsTxt } from '../../src/services/sitemapBuilder';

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
  const origin = resolveOrigin(req);
  return new Response(buildRobotsTxt(origin), {
    status: 200,
    headers: {
      'Content-Type': 'text/plain; charset=utf-8',
      'Cache-Control': 'public, max-age=300'
    }
  });
}
