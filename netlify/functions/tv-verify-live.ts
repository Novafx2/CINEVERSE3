import firebaseConfig from '../../firebase-applet-config.json';
import { getApps, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { verifyTvLiveStreamSafely } from '../../src/services/tvLiveVerifier';

const PRIMARY_OWNER_ADMIN_EMAIL = 'novafx22007@gmail.com';

async function verifyNetlifyAdmin(
  req: Request,
  actionLabel: string
): Promise<{ ok: true } | { ok: false; response: Response }> {
  const authHeader = req.headers.get('authorization') || '';
  const match = authHeader.match(/^Bearer\s+(.+)$/i);
  if (!match?.[1]) {
    return {
      ok: false,
      response: Response.json(
        { error: 'UNAUTHORIZED', message: `Admin sign-in is required to ${actionLabel}.` },
        { status: 401 }
      )
    };
  }

  try {
    if (getApps().length === 0) {
      initializeApp({ projectId: firebaseConfig.projectId });
    }
    const decoded = await getAuth().verifyIdToken(match[1]);
    let isAuthorized =
      decoded.email?.toLowerCase() === PRIMARY_OWNER_ADMIN_EMAIL && decoded.email_verified === true;

    if (!isAuthorized) {
      const dbId =
        (firebaseConfig as { firestoreDatabaseId?: string }).firestoreDatabaseId ||
        'ai-studio-cineverse-3f134967-5e9f-46c9-a48b-ceeffbb9e0be';
      const adminDocUrl = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
        firebaseConfig.projectId
      )}/databases/${encodeURIComponent(dbId)}/documents/admins/${encodeURIComponent(decoded.uid)}`;
      const adminResp = await fetch(adminDocUrl, {
        headers: { Authorization: `Bearer ${match[1]}` }
      });
      isAuthorized = adminResp.ok;
    }

    if (!isAuthorized) {
      return {
        ok: false,
        response: Response.json(
          { error: 'FORBIDDEN', message: `Administrator access is required to ${actionLabel}.` },
          { status: 403 }
        )
      };
    }

    return { ok: true };
  } catch {
    return {
      ok: false,
      response: Response.json(
        { error: 'INVALID_TOKEN', message: 'Invalid or expired authentication session.' },
        { status: 401 }
      )
    };
  }
}

export default async function handler(req: Request): Promise<Response> {
  if (req.method !== 'POST') {
    return Response.json({ error: 'METHOD_NOT_ALLOWED' }, { status: 405 });
  }

  const authCheck = await verifyNetlifyAdmin(req, 'verify live TV stream status');
  if (!authCheck.ok) return authCheck.response;

  const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const youtubeLiveUrl = typeof body.youtubeLiveUrl === 'string' ? body.youtubeLiveUrl.trim() : '';
  const youtubeChannelUrl =
    typeof body.youtubeChannelUrl === 'string' ? body.youtubeChannelUrl.trim() : '';

  if (!youtubeLiveUrl && !youtubeChannelUrl) {
    return Response.json(
      {
        error: 'INVALID_INPUT',
        message: 'Provide a YouTube Live URL or YouTube Channel URL to verify.'
      },
      { status: 400 }
    );
  }

  if (youtubeLiveUrl.length > 2048 || youtubeChannelUrl.length > 2048) {
    return Response.json(
      { error: 'INVALID_INPUT', message: 'URL must be 2048 characters or fewer.' },
      { status: 400 }
    );
  }

  try {
    const result = await verifyTvLiveStreamSafely({
      youtubeLiveUrl: youtubeLiveUrl || undefined,
      youtubeChannelUrl: youtubeChannelUrl || undefined
    });
    return Response.json(result, { status: 200 });
  } catch (err: any) {
    return Response.json(
      {
        error: 'LIVE_VERIFICATION_FAILED',
        message: err?.message || 'Unable to verify live stream status.'
      },
      { status: 500 }
    );
  }
}
