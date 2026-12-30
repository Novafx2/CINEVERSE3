import firebaseConfig from '../../firebase-applet-config.json';
import { getApps, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import {
  generateMovieDetailsSmart,
  generatePosterBriefSmart,
  generateResearchPostSmart,
  getServerAssistantCapabilities
} from '../../src/services/serverAiRouter';
import { generateAndUploadPosterWithCloudflare } from '../../src/services/serverCloudflarePoster';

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
  const pathname = new URL(req.url).pathname.replace(/\/+$/, '');
  const endpoint = (pathname.split('/').pop() || '').toLowerCase();

  // 1. Capabilities check
  if (endpoint === 'capabilities') {
    if (req.method !== 'GET') {
      return Response.json({ error: 'METHOD_NOT_ALLOWED' }, { status: 405 });
    }
    const authCheck = await verifyNetlifyAdmin(req, 'access the AI Movie Assistant');
    if (!authCheck.ok) return authCheck.response;
    return Response.json(getServerAssistantCapabilities(), { status: 200 });
  }

  if (req.method !== 'POST') {
    return Response.json({ error: 'METHOD_NOT_ALLOWED' }, { status: 405 });
  }

  const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;

  // 2. Movie / Series Details
  if (endpoint === 'movie-details') {
    const authCheck = await verifyNetlifyAdmin(req, 'generate movie details');
    if (!authCheck.ok) return authCheck.response;

    const queryText = typeof body.query === 'string' ? body.query.trim() : '';
    const contentType =
      body.contentType === 'tv' || body.contentType === 'web_series' ? body.contentType : 'movie';
    const languageHint = typeof body.languageHint === 'string' ? body.languageHint.trim() : '';

    if (!queryText || queryText.length > 200) {
      return Response.json(
        { error: 'INVALID_INPUT', message: 'Enter a movie or series title up to 200 characters.' },
        { status: 400 }
      );
    }

    try {
      const details = await generateMovieDetailsSmart({
        query: queryText,
        contentType,
        languageHint
      });
      return Response.json(details, { status: 200 });
    } catch (err: any) {
      const statusCode = typeof err?.statusCode === 'number' ? err.statusCode : 500;
      return Response.json(
        {
          error: err?.code || 'ASSISTANT_FAILED',
          message: err?.message || 'Unable to generate movie details.'
        },
        { status: statusCode }
      );
    }
  }

  // 3. Poster Art Direction Brief
  if (endpoint === 'poster-brief') {
    const authCheck = await verifyNetlifyAdmin(req, 'generate a poster art brief');
    if (!authCheck.ok) return authCheck.response;

    const movieName = typeof body.movieName === 'string' ? body.movieName.trim() : '';
    const description = typeof body.description === 'string' ? body.description.trim() : '';
    const visualStyle = typeof body.visualStyle === 'string' ? body.visualStyle.trim() : '';

    if (!movieName || movieName.length > 200) {
      return Response.json(
        { error: 'INVALID_INPUT', message: 'Movie name is required.' },
        { status: 400 }
      );
    }

    try {
      const brief = await generatePosterBriefSmart({
        movieName,
        description: description.slice(0, 1000),
        visualStyle: visualStyle.slice(0, 120)
      });
      return Response.json(brief, { status: 200 });
    } catch (err: any) {
      const statusCode = typeof err?.statusCode === 'number' ? err.statusCode : 500;
      return Response.json(
        {
          error: err?.code || 'ASSISTANT_FAILED',
          message: err?.message || 'Unable to generate poster creative brief.'
        },
        { status: statusCode }
      );
    }
  }

  // 4. Cloudflare FLUX.1 Schnell Poster Generator + Cloudinary Upload
  if (endpoint === 'movie-poster') {
    const authCheck = await verifyNetlifyAdmin(req, 'generate an AI movie poster');
    if (!authCheck.ok) return authCheck.response;

    const movieTitle =
      typeof body.movieTitle === 'string'
        ? body.movieTitle.trim()
        : typeof body.movieName === 'string'
          ? body.movieName.trim()
          : '';
    const visualPrompt =
      typeof body.visualPrompt === 'string'
        ? body.visualPrompt.trim()
        : typeof body.description === 'string'
          ? body.description.trim()
          : '';
    const visualStyle = typeof body.visualStyle === 'string' ? body.visualStyle.trim() : '';

    if (!movieTitle || movieTitle.length > 200) {
      return Response.json(
        { error: 'INVALID_INPUT', message: 'Enter a valid movie title up to 200 characters.' },
        { status: 400 }
      );
    }

    if (visualPrompt.length > 1000) {
      return Response.json(
        { error: 'INVALID_INPUT', message: 'Visual prompt must be 1000 characters or fewer.' },
        { status: 400 }
      );
    }

    try {
      const result = await generateAndUploadPosterWithCloudflare({
        movieTitle,
        visualPrompt,
        visualStyle: visualStyle.slice(0, 120)
      });
      return Response.json(result, { status: 200 });
    } catch (err: any) {
      const statusCode = typeof err?.statusCode === 'number' ? err.statusCode : 500;
      return Response.json(
        {
          error: err?.code || 'POSTER_GENERATION_FAILED',
          message: err?.message || 'Unable to generate and upload movie poster.'
        },
        { status: statusCode }
      );
    }
  }

  // 5. Research Post Generator
  if (endpoint === 'research-post') {
    const authCheck = await verifyNetlifyAdmin(req, 'create a research post');
    if (!authCheck.ok) return authCheck.response;

    const topicOrMovie =
      typeof body.topicOrMovie === 'string' ? body.topicOrMovie.trim() : '';
    const focusAngle = typeof body.focusAngle === 'string' ? body.focusAngle.trim() : '';

    if (!topicOrMovie || topicOrMovie.length > 200) {
      return Response.json(
        { error: 'INVALID_INPUT', message: 'Enter a movie name or research topic up to 200 characters.' },
        { status: 400 }
      );
    }

    try {
      const post = await generateResearchPostSmart({
        topicOrMovie,
        focusAngle: focusAngle.slice(0, 200)
      });
      return Response.json(post, { status: 200 });
    } catch (err: any) {
      const statusCode = typeof err?.statusCode === 'number' ? err.statusCode : 500;
      return Response.json(
        {
          error: err?.code || 'ASSISTANT_FAILED',
          message: err?.message || 'Unable to generate research post.'
        },
        { status: statusCode }
      );
    }
  }

  return Response.json(
    { error: 'NOT_FOUND', message: `Unknown AI assistant endpoint: /api/assistant/${endpoint}` },
    { status: 404 }
  );
}
