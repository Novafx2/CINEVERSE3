import {
  fetchStreamxCatalogOnServer,
  fetchStreamxHealthOnServer,
  fetchStreamxMetaOnServer,
  fetchStreamxSearchOnServer,
  parseBoundedSkip,
  parseStreamxMediaType,
  sanitizeStreamxId,
  sanitizeStreamxQuery
} from '../../src/services/serverStreamxService';

const CORS_HEADERS: Record<string, string> = {
  'Content-Type': 'application/json; charset=utf-8',
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Accept, Authorization',
  'Cache-Control': 'public, max-age=300, s-maxage=600'
};

export default async function handler(req: Request): Promise<Response> {
  if (req.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: CORS_HEADERS });
  }

  if (req.method !== 'GET') {
    return Response.json(
      { ok: false, error: 'METHOD_NOT_ALLOWED', message: 'Use GET for metadata proxy requests.' },
      { status: 405, headers: { ...CORS_HEADERS, 'Cache-Control': 'no-store' } }
    );
  }

  const url = new URL(req.url);
  const subPath = url.pathname
    .replace(/^\/\.netlify\/functions\/streamx/, '')
    .replace(/^\/api\/streamx/, '')
    .replace(/\/+$/, '');

  if (subPath === '/health' || subPath === '') {
    const result = await fetchStreamxHealthOnServer();
    return Response.json(result.body, {
      status: result.status,
      headers: { ...CORS_HEADERS, 'Cache-Control': 'no-store' }
    });
  }

  if (subPath === '/catalog') {
    const type = parseStreamxMediaType(url.searchParams.get('type'));
    const skip = parseBoundedSkip(url.searchParams.get('skip'));
    const result = await fetchStreamxCatalogOnServer({ type, skip });
    return Response.json(result.body, {
      status: result.status,
      headers: result.status === 200 ? CORS_HEADERS : { ...CORS_HEADERS, 'Cache-Control': 'no-store' }
    });
  }

  if (subPath === '/search') {
    const query = sanitizeStreamxQuery(url.searchParams.get('q'));
    const type = parseStreamxMediaType(url.searchParams.get('type'));
    const skip = parseBoundedSkip(url.searchParams.get('skip'));
    const result = await fetchStreamxSearchOnServer({ query, type, skip });
    return Response.json(result.body, {
      status: result.status,
      headers: result.status === 200 ? CORS_HEADERS : { ...CORS_HEADERS, 'Cache-Control': 'no-store' }
    });
  }

  if (subPath === '/meta') {
    const type = parseStreamxMediaType(url.searchParams.get('type'));
    const id = sanitizeStreamxId(url.searchParams.get('id'));
    const enrich = url.searchParams.get('enrich') === '1';

    if (!id) {
      return Response.json(
        { ok: false, error: 'INVALID_ID', message: 'Provide a valid title id parameter (?id=tt...).' },
        { status: 400, headers: { ...CORS_HEADERS, 'Cache-Control': 'no-store' } }
      );
    }

    const result = await fetchStreamxMetaOnServer({ type, id, enrich });
    return Response.json(result.body, {
      status: result.status,
      headers: result.status === 200 ? CORS_HEADERS : { ...CORS_HEADERS, 'Cache-Control': 'no-store' }
    });
  }

  return Response.json(
    { ok: false, error: 'NOT_FOUND', message: `Unknown metadata endpoint: ${subPath}` },
    { status: 404, headers: { ...CORS_HEADERS, 'Cache-Control': 'no-store' } }
  );
}
