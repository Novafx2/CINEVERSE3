import {
  loadFirebaseConfigForMembership,
  verifyAdminBearerToken,
  verifyUserBearerToken
} from '../../src/services/serverMembershipService';
import {
  reviewPaymentRequestOnServer,
  submitManualPaymentRequestOnServer
} from '../../src/services/serverPaymentService';

const NO_STORE_HEADERS = {
  'Content-Type': 'application/json; charset=utf-8',
  'Cache-Control': 'no-store'
};

export default async function handler(req: Request): Promise<Response> {
  const url = new URL(req.url);
  const subPath = url.pathname
    .replace(/^\/\.netlify\/functions\/payments/, '')
    .replace(/^\/api\/payments/, '')
    .replace(/\/+$/, '');

  const fbConfig = loadFirebaseConfigForMembership();

  if (subPath === '/submit') {
    if (req.method !== 'POST') {
      return Response.json(
        { error: 'METHOD_NOT_ALLOWED', message: 'Use POST to submit a payment request.' },
        { status: 405, headers: { ...NO_STORE_HEADERS, Allow: 'POST' } }
      );
    }

    const userAuth = await verifyUserBearerToken(req.headers.get('authorization'), fbConfig);
    if (!userAuth.ok) {
      return Response.json(
        { error: userAuth.error, message: userAuth.message },
        { status: userAuth.status, headers: NO_STORE_HEADERS }
      );
    }

    let body: Record<string, unknown> = {};
    try {
      const parsed = await req.json();
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        body = parsed as Record<string, unknown>;
      }
    } catch {
      return Response.json(
        { error: 'INVALID_JSON', message: 'Invalid payment submission payload.' },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    const result = await submitManualPaymentRequestOnServer({
      rawBody: body,
      user: { uid: userAuth.uid, email: userAuth.email, token: userAuth.token },
      fbConfig
    });

    if (!result.ok) {
      return Response.json(
        { error: result.error, message: result.message },
        { status: result.status, headers: NO_STORE_HEADERS }
      );
    }

    return Response.json(result, { status: 201, headers: NO_STORE_HEADERS });
  }

  if (subPath === '/admin/review') {
    if (req.method !== 'POST') {
      return Response.json(
        { error: 'METHOD_NOT_ALLOWED', message: 'Use POST to review a payment request.' },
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
      return Response.json(
        { error: 'INVALID_JSON', message: 'Invalid review payload.' },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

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
      return Response.json(
        { error: result.error, message: result.message },
        { status: result.status, headers: NO_STORE_HEADERS }
      );
    }

    return Response.json(result, { status: 200, headers: NO_STORE_HEADERS });
  }

  return Response.json(
    { error: 'NOT_FOUND', message: 'Payments endpoint not found.' },
    { status: 404, headers: NO_STORE_HEADERS }
  );
}
