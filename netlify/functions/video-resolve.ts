import {
  checkVideoResolveRateLimit,
  resolveVideoUrlOnServer
} from '../../src/services/serverVideoResolver';
import {
  loadFirebaseConfigForMembership,
  verifyWatchAccessOnServer
} from '../../src/services/serverMembershipService';

const NO_STORE_HEADERS = {
  'Content-Type': 'application/json; charset=utf-8',
  'Cache-Control': 'no-store'
};

function getClientIp(req: Request): string {
  const netlifyIp = req.headers.get('x-nf-client-connection-ip');
  if (netlifyIp?.trim()) return netlifyIp.trim();

  const forwarded = req.headers.get('x-forwarded-for');
  if (forwarded?.trim()) {
    const first = forwarded.split(',')[0]?.trim();
    if (first) return first;
  }

  const realIp = req.headers.get('x-real-ip');
  if (realIp?.trim()) return realIp.trim();

  return 'unknown';
}

export default async function handler(req: Request): Promise<Response> {
  if (req.method !== 'POST') {
    return Response.json(
      {
        ok: false,
        errorCode: 'METHOD_NOT_ALLOWED',
        message: 'Use POST with a JSON body containing { "url": "..." }.'
      },
      {
        status: 405,
        headers: {
          ...NO_STORE_HEADERS,
          Allow: 'POST'
        }
      }
    );
  }

  const clientIp = getClientIp(req);
  if (!checkVideoResolveRateLimit(clientIp)) {
    return Response.json(
      {
        ok: false,
        errorCode: 'RATE_LIMITED',
        message: 'Too many link resolution requests. Please wait a moment and try again.'
      },
      {
        status: 429,
        headers: NO_STORE_HEADERS
      }
    );
  }

  let body: Record<string, unknown> = {};
  try {
    const parsed = await req.json();
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      body = parsed as Record<string, unknown>;
    }
  } catch {
    body = {};
  }

  const rawUrl = typeof body.url === 'string' ? body.url.trim() : '';
  if (!rawUrl || rawUrl.length > 2048) {
    return Response.json(
      {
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
      },
      {
        status: 400,
        headers: NO_STORE_HEADERS
      }
    );
  }

  const requestedMovieId = typeof body.movieId === 'string' ? body.movieId.trim() : '';
  if (requestedMovieId) {
    const fbConfig = loadFirebaseConfigForMembership();
    const watchCheck = await verifyWatchAccessOnServer(
      {
        movieId: requestedMovieId,
        contentType: body.contentType === 'tv' ? 'tv' : 'movie',
        seasonNumber: typeof body.seasonNumber === 'number' ? body.seasonNumber : undefined,
        episodeNumber: typeof body.episodeNumber === 'number' ? body.episodeNumber : undefined
      },
      req.headers.get('authorization'),
      fbConfig
    );
    if (!watchCheck.result.allowed) {
      return Response.json(
        {
          ok: false,
          provider: 'unsupported',
          providerName: 'CINEVERSE PREMIUM',
          originalUrl: rawUrl,
          playbackMode: 'unsupported',
          streamType: 'unsupported',
          requiresServerResolution: false,
          requiresExternalAction: false,
          errorCode: 'PREMIUM_REQUIRED',
          message: watchCheck.result.message
        },
        {
          status: 403,
          headers: NO_STORE_HEADERS
        }
      );
    }
  }

  try {
    const result = await resolveVideoUrlOnServer(rawUrl);
    return Response.json(result, {
      status: 200,
      headers: NO_STORE_HEADERS
    });
  } catch {
    return Response.json(
      {
        ok: false,
        provider: 'unsupported',
        providerName: 'External Host',
        originalUrl: rawUrl,
        playbackMode: 'external_share',
        streamType: 'external_share',
        requiresServerResolution: true,
        requiresExternalAction: true,
        errorCode: 'RESOLVE_ERROR',
        message:
          'Unable to resolve this video link right now. Please try again or open it on the original platform.'
      },
      {
        status: 502,
        headers: NO_STORE_HEADERS
      }
    );
  }
}
