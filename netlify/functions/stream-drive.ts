import { resolveGoogleDriveStream } from '../../src/services/linkInspector';
import {
  loadFirebaseConfigForMembership,
  verifyWatchAccessOnServer
} from '../../src/services/serverMembershipService';

export default async function handler(request: Request): Promise<Response> {
  const url = new URL(request.url);
  const fileId = url.searchParams.get('id');

  if (!fileId || !/^[a-zA-Z0-9_-]{10,128}$/.test(fileId)) {
    return new Response(
      JSON.stringify({ error: 'INVALID_FILE_ID', message: 'Valid Google Drive file ID is required.' }),
      {
        status: 400,
        headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' }
      }
    );
  }

  const movieId = url.searchParams.get('movieId')?.trim() || '';
  if (movieId) {
    const rawSeason = url.searchParams.get('season');
    const rawEpisode = url.searchParams.get('episode');
    const fbConfig = loadFirebaseConfigForMembership();
    const watchCheck = await verifyWatchAccessOnServer(
      {
        movieId,
        contentType: rawSeason !== null && rawEpisode !== null ? 'tv' : 'movie',
        seasonNumber: rawSeason !== null ? Number(rawSeason) : undefined,
        episodeNumber: rawEpisode !== null ? Number(rawEpisode) : undefined
      },
      request.headers.get('authorization'),
      fbConfig
    );
    if (!watchCheck.result.allowed) {
      return new Response(
        JSON.stringify({
          error: 'PREMIUM_REQUIRED',
          message: watchCheck.result.message
        }),
        {
          status: 403,
          headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }
        }
      );
    }
  }

  try {
    const rangeHeader = request.headers.get('range') || request.headers.get('Range') || undefined;
    const result = await resolveGoogleDriveStream(fileId, { rangeHeader, streamMode: true });

    if (!result.ok || !result.response || !result.response.body) {
      return new Response(
        JSON.stringify({
          error: result.errorCode || 'STREAM_FAILED',
          message: result.message || 'Unable to stream Google Drive video.'
        }),
        {
          status: result.httpStatus || 404,
          headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' }
        }
      );
    }

    const upstream = result.response;
    const status = upstream.status === 206 || upstream.status === 200 ? upstream.status : 200;

    const headers = new Headers({
      'Content-Type': result.contentType || 'video/mp4',
      'Accept-Ranges': 'bytes',
      'Access-Control-Allow-Origin': '*',
      'Cache-Control': 'public, max-age=3600'
    });

    const contentRange = upstream.headers.get('content-range');
    if (contentRange) headers.set('Content-Range', contentRange);

    const contentLength = upstream.headers.get('content-length');
    if (contentLength) headers.set('Content-Length', contentLength);

    return new Response(upstream.body, {
      status,
      headers
    });
  } catch (err: any) {
    return new Response(
      JSON.stringify({ error: 'STREAM_ERROR', message: err?.message || 'Error streaming video.' }),
      {
        status: 500,
        headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' }
      }
    );
  }
}
