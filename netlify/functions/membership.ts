import {
  adminUpdateMemberStatusOnServer,
  fetchMembershipConfigFromFirestore,
  loadFirebaseConfigForMembership,
  resolveEffectiveMembershipOnServer,
  verifyAdminBearerToken,
  verifyMembershipAccessOnServer,
  verifyUserBearerToken,
  verifyWatchAccessOnServer
} from '../../src/services/serverMembershipService';
import { FREE_MEMBERSHIP_STATE } from '../../src/utils/membershipPermissions';

const NO_STORE_HEADERS = {
  'Content-Type': 'application/json; charset=utf-8',
  'Cache-Control': 'no-store'
};

export default async function handler(req: Request): Promise<Response> {
  const url = new URL(req.url);
  const subPath = url.pathname
    .replace(/^\/\.netlify\/functions\/membership/, '')
    .replace(/^\/api\/membership/, '')
    .replace(/\/+$/, '');

  const fbConfig = loadFirebaseConfigForMembership();

  // Strictly block development test endpoint in Netlify / production deployments
  if (subPath === '/dev-test') {
    return Response.json(
      {
        error: 'DEV_TEST_DISABLED',
        message: 'Development test mode is strictly disabled in production.'
      },
      { status: 403, headers: NO_STORE_HEADERS }
    );
  }

  if (subPath === '/status') {
    if (req.method !== 'GET') {
      return Response.json(
        { error: 'METHOD_NOT_ALLOWED', message: 'Use GET for membership status.' },
        { status: 405, headers: { ...NO_STORE_HEADERS, Allow: 'GET' } }
      );
    }

    const authResult = await verifyUserBearerToken(req.headers.get('authorization'), fbConfig);
    if (!authResult.ok) {
      return Response.json(
        { error: authResult.error, message: authResult.message },
        { status: authResult.status, headers: NO_STORE_HEADERS }
      );
    }

    const [membership, config] = await Promise.all([
      resolveEffectiveMembershipOnServer(authResult.uid, authResult.token, fbConfig),
      fetchMembershipConfigFromFirestore(fbConfig)
    ]);

    return Response.json(
      {
        membership,
        config,
        devTestAllowed: false
      },
      { status: 200, headers: NO_STORE_HEADERS }
    );
  }

  if (subPath === '/check-access') {
    if (req.method !== 'POST') {
      return Response.json(
        { error: 'METHOD_NOT_ALLOWED', message: 'Use POST for access checks.' },
        { status: 405, headers: { ...NO_STORE_HEADERS, Allow: 'POST' } }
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

    const targetType =
      body.targetType === 'section' ||
      body.targetType === 'early_access' ||
      body.targetType === 'watchlist_add'
        ? body.targetType
        : null;

    if (!targetType) {
      return Response.json(
        {
          allowed: false,
          tier: 'free',
          status: 'none',
          isBasic: false,
          isExpired: false,
          reason: 'invalid_request',
          message: 'Provide a valid targetType (section, early_access, or watchlist_add).'
        },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    const authHeader = req.headers.get('authorization');
    let membership = FREE_MEMBERSHIP_STATE;

    if (authHeader) {
      const authResult = await verifyUserBearerToken(authHeader, fbConfig);
      if (!authResult.ok) {
        return Response.json(
          {
            allowed: false,
            tier: 'free',
            status: 'none',
            isBasic: false,
            isExpired: false,
            reason: 'invalid_request',
            message: authResult.message
          },
          { status: authResult.status, headers: NO_STORE_HEADERS }
        );
      }
      membership = await resolveEffectiveMembershipOnServer(authResult.uid, authResult.token, fbConfig);
    } else if (targetType === 'watchlist_add') {
      return Response.json(
        {
          allowed: false,
          tier: 'free',
          status: 'none',
          isBasic: false,
          isExpired: false,
          reason: 'invalid_request',
          message: 'Sign in required to save titles to your watchlist.'
        },
        { status: 401, headers: NO_STORE_HEADERS }
      );
    }

    const config = await fetchMembershipConfigFromFirestore(fbConfig);
    const result = await verifyMembershipAccessOnServer(
      {
        targetType,
        targetId: typeof body.targetId === 'string' ? body.targetId.trim() : undefined,
        currentCount: typeof body.currentCount === 'number' ? body.currentCount : undefined
      },
      membership,
      config
    );

    return Response.json(result, { status: 200, headers: NO_STORE_HEADERS });
  }

  if (subPath === '/check-watch-access') {
    if (req.method !== 'POST') {
      return Response.json(
        { error: 'METHOD_NOT_ALLOWED', message: 'Use POST for watch access checks.' },
        { status: 405, headers: { ...NO_STORE_HEADERS, Allow: 'POST' } }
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

    const { result } = await verifyWatchAccessOnServer(
      {
        movieId: typeof body.movieId === 'string' ? body.movieId.trim() : '',
        contentType: body.contentType === 'tv' ? 'tv' : 'movie',
        seasonNumber: typeof body.seasonNumber === 'number' ? body.seasonNumber : undefined,
        episodeNumber: typeof body.episodeNumber === 'number' ? body.episodeNumber : undefined,
        genres: Array.isArray(body.genres) ? (body.genres as string[]) : undefined,
        category: typeof body.category === 'string' ? body.category.trim() : undefined
      },
      req.headers.get('authorization'),
      fbConfig
    );

    return Response.json(result, { status: 200, headers: NO_STORE_HEADERS });
  }

  if (subPath === '/admin/update-status') {
    if (req.method !== 'POST') {
      return Response.json(
        { error: 'METHOD_NOT_ALLOWED', message: 'Use POST for admin membership updates.' },
        { status: 405, headers: { ...NO_STORE_HEADERS, Allow: 'POST' } }
      );
    }

    const adminAuth = await verifyAdminBearerToken(req.headers.get('authorization'), fbConfig);
    if (!adminAuth.ok) {
      return Response.json(
        { error: adminAuth.error, message: adminAuth.message },
        { status: adminAuth.status, headers: NO_STORE_HEADERS }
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

    const targetUserId = typeof body.userId === 'string' ? body.userId.trim() : '';
    const action = body.action === 'suspend' || body.action === 'revoke' ? body.action : null;
    const reason = typeof body.reason === 'string' ? body.reason : undefined;

    if (!targetUserId || !action) {
      return Response.json(
        { error: 'INVALID_REQUEST', message: 'Provide a valid userId and action (suspend or revoke).' },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    const result = await adminUpdateMemberStatusOnServer({
      targetUserId,
      action,
      reason,
      admin: { uid: adminAuth.uid, email: adminAuth.email, token: adminAuth.token },
      fbConfig
    });

    if (!result.ok) {
      return Response.json(
        { error: result.error, message: result.message },
        { status: result.status, headers: NO_STORE_HEADERS }
      );
    }

    return Response.json(
      { ok: true, userId: targetUserId, status: result.status, updatedAt: result.updatedAt },
      { status: 200, headers: NO_STORE_HEADERS }
    );
  }

  return Response.json(
    { error: 'NOT_FOUND', message: 'Membership endpoint not found.' },
    { status: 404, headers: NO_STORE_HEADERS }
  );
}
