import {
  fetchExternalMetadataDetails,
  getMetadataProviderStatuses,
  searchExternalMetadata
} from '../../src/services/serverMetadataService';

const CORS_HEADERS: Record<string, string> = {
  'Content-Type': 'application/json; charset=utf-8',
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Accept, Authorization',
  'Cache-Control': 'public, max-age=180, s-maxage=300'
};

export default async function handler(req: Request): Promise<Response> {
  if (req.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: CORS_HEADERS });
  }

  if (req.method !== 'GET') {
    return Response.json(
      { error: 'METHOD_NOT_ALLOWED', message: 'Use GET for metadata endpoints.' },
      { status: 405, headers: { ...CORS_HEADERS, 'Cache-Control': 'no-store' } }
    );
  }

  const url = new URL(req.url);
  const subPath = url.pathname
    .replace(/^\/\.netlify\/functions\/metadata/, '')
    .replace(/^\/api\/metadata/, '')
    .replace(/\/+$/, '');

  if (subPath === '/providers') {
    return Response.json(
      { providers: getMetadataProviderStatuses() },
      { status: 200, headers: { ...CORS_HEADERS, 'Cache-Control': 'no-store' } }
    );
  }

  if (subPath === '/search') {
    const q = (url.searchParams.get('q') || '').trim().slice(0, 200);
    const pageRaw = parseInt(url.searchParams.get('page') || '1', 10);
    const page = Number.isNaN(pageRaw) || pageRaw < 1 ? 1 : Math.min(20, pageRaw);
    const rawType = url.searchParams.get('type') || 'all';
    const typeFilter: 'all' | 'movie' | 'tv' =
      rawType === 'movie' ? 'movie' : rawType === 'tv' ? 'tv' : 'all';

    if (!q) {
      return Response.json(
        { error: 'MISSING_QUERY', message: 'Provide query parameter ?q=...' },
        { status: 400, headers: { ...CORS_HEADERS, 'Cache-Control': 'no-store' } }
      );
    }

    try {
      const data = await searchExternalMetadata(q, page, typeFilter);
      return Response.json(data, { status: 200, headers: CORS_HEADERS });
    } catch (err: any) {
      return Response.json(
        { error: 'SEARCH_FAILED', message: err?.message || 'Failed to search metadata.' },
        { status: 502, headers: { ...CORS_HEADERS, 'Cache-Control': 'no-store' } }
      );
    }
  }

  if (subPath === '/details') {
    const id = (url.searchParams.get('id') || '').trim().slice(0, 128);
    if (!id) {
      return Response.json(
        { error: 'MISSING_ID', message: 'Provide id parameter ?id=...' },
        { status: 400, headers: { ...CORS_HEADERS, 'Cache-Control': 'no-store' } }
      );
    }

    try {
      const details = await fetchExternalMetadataDetails(id);
      if (!details) {
        return Response.json(
          { error: 'NOT_FOUND', message: 'Metadata details not found.' },
          { status: 404, headers: { ...CORS_HEADERS, 'Cache-Control': 'no-store' } }
        );
      }
      return Response.json(details, { status: 200, headers: CORS_HEADERS });
    } catch (err: any) {
      return Response.json(
        { error: 'DETAILS_FAILED', message: err?.message || 'Failed to fetch details.' },
        { status: 502, headers: { ...CORS_HEADERS, 'Cache-Control': 'no-store' } }
      );
    }
  }

  return Response.json(
    { error: 'NOT_FOUND', message: `Unknown metadata endpoint: ${subPath}` },
    { status: 404, headers: { ...CORS_HEADERS, 'Cache-Control': 'no-store' } }
  );
}
