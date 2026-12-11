import crypto from 'node:crypto';
import firebaseConfigJson from '../../firebase-applet-config.json';
import { GoogleGenAI } from '@google/genai';
import { GROQ_TOOL_DEFINITIONS } from './groqEngineService';
import { executeGroqTool } from './serverToolExecutor';
import {
  buildQuotaMetricsFromResponse,
  getInitialEmptyQuotaMetrics,
  GroqQuotaMetrics
} from './groqQuotaService';
import { fetchPublishedCatalogForSitemap } from './sitemapBuilder';
import { MovieItem } from '../types/movie';

const PRIMARY_OWNER_ADMIN_EMAIL = 'novafx22007@gmail.com';
const GROQ_CHAT_COMPLETIONS_URL = 'https://api.groq.com/openai/v1/chat/completions';

export const DEFAULT_GROQ_MODEL = 'llama-3.3-70b-versatile';
export const SUPPORTED_GROQ_MODELS = [
  'llama-3.3-70b-versatile',
  'llama-3.1-8b-instant',
  'meta-llama/llama-4-scout-17b-16e-instruct'
];

export interface AuthVerificationResult {
  authorized: boolean;
  status: number;
  error?: string;
  message?: string;
  uid?: string;
  email?: string;
}

export interface ApiHandlerResponse {
  status: number;
  body: Record<string, any>;
}

// Cached Google public X509 certificates for Firebase JWT verification
let cachedCerts: Record<string, string> = {};
let certsExpiresAt = 0;

// In-memory runtime tracking for real Groq quota headers + app session counters
let appSessionRequests = 0;
let appSessionTokens = 0;
let latestQuotaMetrics: GroqQuotaMetrics = getInitialEmptyQuotaMetrics();

// Lightweight catalog cache for serverless/Express reuse
let cachedCatalog: MovieItem[] = [];
let cachedCatalogTimestamp = 0;
const CATALOG_CACHE_TTL_MS = 3 * 60 * 1000;

export function getFirebaseProjectConfig() {
  return {
    projectId: (process.env.FIREBASE_PROJECT_ID || firebaseConfigJson?.projectId || '').trim(),
    firestoreDatabaseId: (
      process.env.FIREBASE_DATABASE_ID ||
      firebaseConfigJson?.firestoreDatabaseId ||
      '(default)'
    ).trim()
  };
}

export function resolveConfiguredGroqModel(requestedModel?: string): string {
  const envDefault = (process.env.GROQ_MODEL || '').trim() || DEFAULT_GROQ_MODEL;
  const candidate = (requestedModel || '').trim();
  if (!candidate) return envDefault;
  // Block deprecated / decommissioned Groq model IDs
  const deprecatedModels = new Set([
    'mixtral-8x7b-32768',
    'llama3-70b-8192',
    'llama3-8b-8192',
    'gemma2-9b-it',
    'gemma-7b-it'
  ]);
  if (deprecatedModels.has(candidate.toLowerCase())) {
    return envDefault;
  }
  return candidate;
}

export function getAvailableGroqModels(): string[] {
  const envDefault = (process.env.GROQ_MODEL || '').trim();
  if (envDefault && !SUPPORTED_GROQ_MODELS.includes(envDefault)) {
    return [envDefault, ...SUPPORTED_GROQ_MODELS];
  }
  return [...SUPPORTED_GROQ_MODELS];
}

async function fetchGooglePublicCerts(): Promise<Record<string, string>> {
  const now = Date.now();
  if (Object.keys(cachedCerts).length > 0 && now < certsExpiresAt) {
    return cachedCerts;
  }

  const resp = await fetch(
    'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com'
  );
  if (!resp.ok) {
    throw new Error(`Failed to load Firebase public certificates (${resp.status}).`);
  }
  const certs = (await resp.json()) as Record<string, string>;
  const cacheControl = resp.headers.get('cache-control') || '';
  const maxAgeMatch = cacheControl.match(/max-age=(\d+)/i);
  const ttlSec = maxAgeMatch ? parseInt(maxAgeMatch[1], 10) : 3600;
  cachedCerts = certs;
  certsExpiresAt = now + Math.max(300, ttlSec) * 1000;
  return certs;
}

function decodeBase64UrlJson<T = Record<string, any>>(segment: string): T {
  const normalized = segment.replace(/-/g, '+').replace(/_/g, '/');
  const padded = normalized.padEnd(normalized.length + ((4 - (normalized.length % 4)) % 4), '=');
  return JSON.parse(Buffer.from(padded, 'base64').toString('utf8')) as T;
}

/**
 * Cryptographically verifies Firebase Auth ID token using RS256 + Google public certs,
 * and checks admin authorization (owner email or Firestore admins/{uid} doc).
 * Works cleanly in both Express and Netlify serverless functions.
 */
export async function verifyAdminBearerToken(authorizationHeader?: string): Promise<AuthVerificationResult> {
  const tokenMatch = (authorizationHeader || '').match(/^Bearer\s+(.+)$/i);
  const idToken = tokenMatch?.[1]?.trim();

  if (!idToken) {
    return {
      authorized: false,
      status: 401,
      error: 'UNAUTHORIZED',
      message: 'Admin sign-in is required to access GROQ V.5 ENGINE.'
    };
  }

  const fbConfig = getFirebaseProjectConfig();
  if (!fbConfig.projectId) {
    return {
      authorized: false,
      status: 503,
      error: 'CONFIG_UNAVAILABLE',
      message: 'Firebase configuration is unavailable on the server.'
    };
  }

  try {
    const parts = idToken.split('.');
    if (parts.length !== 3) {
      return {
        authorized: false,
        status: 401,
        error: 'INVALID_TOKEN',
        message: 'Malformed authentication token.'
      };
    }

    const header = decodeBase64UrlJson<{ alg?: string; kid?: string }>(parts[0]);
    const payload = decodeBase64UrlJson<{
      aud?: string;
      iss?: string;
      sub?: string;
      exp?: number;
      iat?: number;
      email?: string;
      email_verified?: boolean;
    }>(parts[1]);

    if (header.alg !== 'RS256' || !header.kid) {
      return {
        authorized: false,
        status: 401,
        error: 'INVALID_TOKEN',
        message: 'Unsupported token signature algorithm.'
      };
    }

    const certs = await fetchGooglePublicCerts();
    const certPem = certs[header.kid];
    if (!certPem) {
      return {
        authorized: false,
        status: 401,
        error: 'INVALID_TOKEN',
        message: 'Unable to match token signing certificate.'
      };
    }

    const signatureValid = crypto
      .createVerify('RSA-SHA256')
      .update(`${parts[0]}.${parts[1]}`)
      .end()
      .verify(certPem, Buffer.from(parts[2].replace(/-/g, '+').replace(/_/g, '/'), 'base64'));

    if (!signatureValid) {
      return {
        authorized: false,
        status: 401,
        error: 'INVALID_TOKEN',
        message: 'Invalid token signature.'
      };
    }

    const nowSec = Math.floor(Date.now() / 1000);
    const expectedIssuer = `https://securetoken.google.com/${fbConfig.projectId}`;
    if (
      payload.aud !== fbConfig.projectId ||
      payload.iss !== expectedIssuer ||
      !payload.sub ||
      typeof payload.exp !== 'number' ||
      payload.exp <= nowSec
    ) {
      return {
        authorized: false,
        status: 401,
        error: 'INVALID_TOKEN',
        message: 'Authentication session expired or project mismatch.'
      };
    }

    let isAuthorizedAdmin =
      payload.email?.toLowerCase() === PRIMARY_OWNER_ADMIN_EMAIL && payload.email_verified === true;

    if (!isAuthorizedAdmin) {
      const adminDocUrl = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
        fbConfig.projectId
      )}/databases/${encodeURIComponent(fbConfig.firestoreDatabaseId)}/documents/admins/${encodeURIComponent(
        payload.sub
      )}`;
      const adminResp = await fetch(adminDocUrl, {
        headers: { Authorization: `Bearer ${idToken}` }
      });
      isAuthorizedAdmin = adminResp.ok;
    }

    if (!isAuthorizedAdmin) {
      return {
        authorized: false,
        status: 403,
        error: 'FORBIDDEN',
        message: 'Administrator privileges are required to access GROQ V.5 ENGINE.'
      };
    }

    return {
      authorized: true,
      status: 200,
      uid: payload.sub,
      email: payload.email
    };
  } catch (err: any) {
    return {
      authorized: false,
      status: 401,
      error: 'INVALID_TOKEN',
      message: err?.message || 'Invalid or expired authentication session.'
    };
  }
}

async function getPublishedCatalog(): Promise<MovieItem[]> {
  const now = Date.now();
  if (cachedCatalog.length > 0 && now - cachedCatalogTimestamp < CATALOG_CACHE_TTL_MS) {
    return cachedCatalog;
  }
  try {
    const fresh = await fetchPublishedCatalogForSitemap(getFirebaseProjectConfig());
    cachedCatalog = fresh;
    cachedCatalogTimestamp = now;
    return fresh;
  } catch {
    return [];
  }
}

export interface IndependentResearchOutput {
  title: string;
  originalTitle?: string;
  type: 'movie' | 'tv';
  releaseYear: number | null;
  releaseDate?: string | null;
  description: string;
  genres: string[];
  country: string;
  language: string;
  rating: number | null;
  runtime?: string | null;
  director?: string | null;
  cast: string[];
  posterUrl?: string;
  backdropUrl?: string;
  sources: Array<{ title: string; url: string; provider: string }>;
  missingFields: string[];
}

/**
 * Independent web research using ONLY open encyclopedic/search sources (Wikipedia + Wikidata + DuckDuckGo).
 * Zero TMDB, TVMaze, IMDb API, or OMDb API calls.
 */
export async function performIndependentWebResearch(
  query: string,
  typeHint: 'all' | 'movie' | 'tv' = 'all'
): Promise<IndependentResearchOutput> {
  const cleanQuery = query.trim();
  const sources: Array<{ title: string; url: string; provider: string }> = [];
  let wikiTitle = cleanQuery;
  let wikiSummary = '';
  let wikiPageUrl = '';
  let wikiThumb = '';
  let ddgAbstract = '';
  let ddgUrl = '';
  let releaseYear: number | null = null;
  let inferredType: 'movie' | 'tv' = typeHint === 'tv' ? 'tv' : 'movie';
  let wikidataId = '';
  let wikidataDesc = '';

  const headers = {
    Accept: 'application/json',
    'User-Agent': 'CineverseResearchBot/1.0'
  };

  // 1. Wikipedia Search & REST Summary
  try {
    const searchUrl = `https://en.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(
      `${cleanQuery}${typeHint === 'tv' ? ' television series' : typeHint === 'movie' ? ' film' : ''}`
    )}&format=json&origin=*&srlimit=3`;
    const sResp = await fetch(searchUrl, { headers });
    if (sResp.ok) {
      const sJson = (await sResp.json()) as any;
      const topHit = sJson?.query?.search?.[0];
      if (topHit?.title) {
        wikiTitle = topHit.title;
        const sumResp = await fetch(
          `https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(wikiTitle)}`,
          { headers }
        );
        if (sumResp.ok) {
          const sumJson = (await sumResp.json()) as any;
          wikiSummary = (sumJson?.extract || '').trim();
          wikiPageUrl = sumJson?.content_urls?.desktop?.page || '';
          wikiThumb = sumJson?.originalimage?.source || sumJson?.thumbnail?.source || '';
          if (wikiPageUrl) {
            sources.push({ title: wikiTitle, url: wikiPageUrl, provider: 'Wikipedia' });
          }
          const yearMatch = wikiSummary.match(/\b(19\d{2}|20[0-3]\d)\b/);
          if (yearMatch) {
            releaseYear = parseInt(yearMatch[1], 10);
          }
          if (
            typeHint === 'all' &&
            /\b(television series|tv series|drama series|miniseries|sitcom|anime series|seasons?)\b/i.test(
              wikiSummary
            )
          ) {
            inferredType = 'tv';
          }
        }
      }
    }
  } catch {
    // Continue with remaining open sources
  }

  // 2. Wikidata wbsearchentities
  try {
    const wdUrl = `https://www.wikidata.org/w/api.php?action=wbsearchentities&search=${encodeURIComponent(
      cleanQuery
    )}&language=en&limit=3&format=json&origin=*`;
    const wdResp = await fetch(wdUrl, { headers });
    if (wdResp.ok) {
      const wdJson = (await wdResp.json()) as any;
      const best =
        (wdJson?.search || []).find((e: any) =>
          /film|movie|television|series|drama|anime/i.test(e?.description || '')
        ) || wdJson?.search?.[0];
      if (best?.id) {
        wikidataId = best.id;
        wikidataDesc = best.description || '';
        sources.push({
          title: best.label || cleanQuery,
          url: `https://www.wikidata.org/wiki/${best.id}`,
          provider: 'Wikidata (CC0)'
        });
        if (!releaseYear && wikidataDesc) {
          const ym = wikidataDesc.match(/\b(19\d{2}|20[0-3]\d)\b/);
          if (ym) releaseYear = parseInt(ym[1], 10);
        }
      }
    }
  } catch {
    // Non-blocking
  }

  // 3. DuckDuckGo Instant Answer API
  try {
    const ddgResp = await fetch(
      `https://api.duckduckgo.com/?q=${encodeURIComponent(cleanQuery)}&format=json&no_html=1&skip_disambig=1`,
      { headers }
    );
    if (ddgResp.ok) {
      const ddgJson = (await ddgResp.json()) as any;
      ddgAbstract = (ddgJson?.AbstractText || '').trim();
      ddgUrl = (ddgJson?.AbstractURL || '').trim();
      if (ddgUrl && !sources.some((s) => s.url === ddgUrl)) {
        sources.push({
          title: ddgJson?.Heading || cleanQuery,
          url: ddgUrl,
          provider: ddgJson?.AbstractSource || 'DuckDuckGo Web'
        });
      }
    }
  } catch {
    // Non-blocking
  }

  const combinedDescription =
    wikiSummary ||
    ddgAbstract ||
    wikidataDesc ||
    `Independent web search found limited verified details for "${cleanQuery}".`;

  const genres: string[] = [];
  const lowerCombined = `${wikiSummary} ${wikidataDesc}`.toLowerCase();
  for (const g of [
    'Action',
    'Sci-Fi',
    'Science Fiction',
    'Drama',
    'Thriller',
    'Comedy',
    'Horror',
    'Romance',
    'Mystery',
    'Crime',
    'Adventure',
    'Animation',
    'Documentary'
  ]) {
    if (lowerCombined.includes(g.toLowerCase())) {
      genres.push(g === 'Science Fiction' ? 'Sci-Fi' : g);
    }
  }

  const missingFields: string[] = [];
  if (!releaseYear) missingFields.push('releaseYear');
  if (genres.length === 0) missingFields.push('genres');
  missingFields.push('cast (verify manually)', 'rating (not invented)', 'poster (generate or upload verified)');

  return {
    title: wikiTitle || cleanQuery,
    type: inferredType,
    releaseYear,
    releaseDate: releaseYear ? `${releaseYear}` : null,
    description: combinedDescription,
    genres: genres.length > 0 ? Array.from(new Set(genres)).slice(0, 4) : ['Drama'],
    country: 'US',
    language: 'English',
    rating: null,
    runtime: null,
    director: null,
    cast: [],
    posterUrl: wikiThumb || undefined,
    backdropUrl: wikiThumb || undefined,
    sources,
    missingFields
  };
}

function getImageStudioStatus() {
  const imageKey = (process.env.IMAGE_GENERATION_API_KEY || '').trim();
  const imageModel = (process.env.IMAGE_GENERATION_MODEL || '').trim() || 'dall-e-3';
  const geminiKey = (process.env.GEMINI_API_KEY || '').trim();

  if (imageKey) {
    return {
      configured: true,
      activeProvider: `Modular Image API (${imageModel})`,
      hasImageKey: true,
      hasGeminiKey: Boolean(geminiKey),
      aspectRatios: ['2:3', '16:9', '1:1', '9:16'],
      styles: ['cinematic', 'retro-poster', 'drama-thumbnail', 'news-graphic', 'category-banner']
    };
  }
  if (geminiKey) {
    return {
      configured: true,
      activeProvider: 'Gemini Image Studio',
      hasImageKey: false,
      hasGeminiKey: true,
      aspectRatios: ['2:3', '16:9', '1:1', '9:16'],
      styles: ['cinematic', 'retro-poster', 'drama-thumbnail', 'news-graphic', 'category-banner']
    };
  }
  return {
    configured: false,
    activeProvider: 'Not Configured',
    hasImageKey: false,
    hasGeminiKey: false,
    aspectRatios: ['2:3', '16:9', '1:1', '9:16'],
    styles: ['cinematic', 'retro-poster', 'drama-thumbnail', 'news-graphic', 'category-banner']
  };
}

/**
 * Generates real synthetic poster artwork via configured server-side provider
 * (IMAGE_GENERATION_API_KEY or GEMINI_API_KEY). Never fabricates fake generation when unconfigured.
 */
export async function generateModularPosterArtwork(
  prompt: string,
  style: string = 'cinematic',
  aspectRatio: string = '2:3'
): Promise<ApiHandlerResponse> {
  const cleanPrompt = prompt.trim();
  if (!cleanPrompt) {
    return {
      status: 400,
      body: { ok: false, error: 'MISSING_PROMPT', message: 'Poster prompt is required.' }
    };
  }

  const styleMap: Record<string, string> = {
    cinematic:
      'ultra-detailed dramatic movie poster artwork, cinematic lighting, theatrical framing, no text overlay, no watermark',
    'retro-poster':
      'vintage 1980s painted illustrated theatrical cinema poster, rich analog grain, dramatic composition, no watermark',
    'drama-thumbnail':
      'emotional television drama key visual portrait, studio rim lighting, broadcast photography aesthetic, no watermark',
    'news-graphic':
      'modern editorial cinema spotlight visual backdrop, clean lighting, sharp depth, no watermark',
    'category-banner':
      'widescreen atmospheric cinema showcase artwork, subtle crimson and cobalt rim lighting, no watermark'
  };

  const fullPrompt = `${cleanPrompt}. Style: ${styleMap[style] || styleMap.cinematic}.`;
  const imageApiKey = (process.env.IMAGE_GENERATION_API_KEY || '').trim();
  const imageApiUrl = (
    process.env.IMAGE_GENERATION_API_URL || 'https://api.openai.com/v1/images/generations'
  ).trim();
  const imageModel = (process.env.IMAGE_GENERATION_MODEL || '').trim() || 'dall-e-3';
  const geminiKey = (process.env.GEMINI_API_KEY || '').trim();

  // 1. Modular OpenAI-compatible Image API (when IMAGE_GENERATION_API_KEY is set)
  if (imageApiKey) {
    try {
      const size =
        aspectRatio === '16:9'
          ? '1792x1024'
          : aspectRatio === '1:1'
            ? '1024x1024'
            : '1024x1792';
      const resp = await fetch(imageApiUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${imageApiKey}`
        },
        body: JSON.stringify({
          model: imageModel,
          prompt: fullPrompt,
          n: 1,
          size,
          response_format: 'b64_json'
        })
      });

      const payload = (await resp.json().catch(() => ({}))) as any;
      if (!resp.ok) {
        return {
          status: resp.status === 429 ? 429 : 502,
          body: {
            ok: false,
            error: 'IMAGE_API_ERROR',
            message: payload?.error?.message || `Image provider returned HTTP ${resp.status}.`
          }
        };
      }

      const b64 = payload?.data?.[0]?.b64_json;
      const directUrl = payload?.data?.[0]?.url;
      const resolvedUrl = b64 ? `data:image/png;base64,${b64}` : directUrl;

      if (!resolvedUrl) {
        return {
          status: 502,
          body: {
            ok: false,
            error: 'IMAGE_EMPTY_RESPONSE',
            message: 'Image provider responded without image data.'
          }
        };
      }

      return {
        status: 200,
        body: {
          ok: true,
          provider: `Modular Image API (${imageModel})`,
          imageUrl: resolvedUrl,
          prompt: fullPrompt,
          style,
          aspectRatio,
          dimensions: aspectRatio === '2:3' ? { width: 600, height: 900 } : { width: 1024, height: 576 },
          copyrightNotice: 'AI-generated movie-inspired poster artwork. Not an official studio release.'
        }
      };
    } catch (err: any) {
      return {
        status: 502,
        body: {
          ok: false,
          error: 'IMAGE_NETWORK_ERROR',
          message: err?.message || 'Failed to connect to configured image generation service.'
        }
      };
    }
  }

  // 2. Gemini Image Generation fallback (only when GEMINI_API_KEY is configured)
  if (geminiKey) {
    try {
      const ai = new GoogleGenAI({ apiKey: geminiKey });
      const geminiAspect =
        aspectRatio === '2:3' ? '2:3' : aspectRatio === '9:16' ? '9:16' : aspectRatio === '1:1' ? '1:1' : '16:9';
      const geminiRes = await ai.models.generateContent({
        model: 'gemini-2.5-flash-image',
        contents: fullPrompt,
        config: {
          responseModalities: ['IMAGE'],
          imageConfig: { aspectRatio: geminiAspect as any }
        }
      });

      const parts = geminiRes.candidates?.[0]?.content?.parts || [];
      const imgPart = parts.find((p: any) => p.inlineData?.data);
      if (imgPart?.inlineData?.data) {
        const mime = imgPart.inlineData.mimeType || 'image/png';
        return {
          status: 200,
          body: {
            ok: true,
            provider: 'Gemini Image Studio',
            imageUrl: `data:${mime};base64,${imgPart.inlineData.data}`,
            prompt: fullPrompt,
            style,
            aspectRatio,
            dimensions: aspectRatio === '2:3' ? { width: 600, height: 900 } : { width: 1024, height: 576 },
            copyrightNotice: 'AI-generated movie-inspired poster artwork. Not an official studio release.'
          }
        };
      }
      return {
        status: 502,
        body: {
          ok: false,
          error: 'IMAGE_EMPTY_RESPONSE',
          message: 'Gemini Image Studio did not return image bytes for this prompt.'
        }
      };
    } catch (err: any) {
      return {
        status: 502,
        body: {
          ok: false,
          error: 'IMAGE_API_ERROR',
          message: err?.message || 'Gemini image generation failed.'
        }
      };
    }
  }

  // 3. Not configured — be explicit and never pretend a poster was generated
  return {
    status: 503,
    body: {
      ok: false,
      error: 'IMAGE_PROVIDER_NOT_CONFIGURED',
      message:
        'Image generation service is not configured. Add IMAGE_GENERATION_API_KEY (and optional IMAGE_GENERATION_MODEL) or GEMINI_API_KEY to your server/Netlify environment variables.'
    }
  };
}

export async function handleGroqConfig(authorizationHeader?: string): Promise<ApiHandlerResponse> {
  const authResult = await verifyAdminBearerToken(authorizationHeader);
  if (!authResult.authorized) {
    return {
      status: authResult.status,
      body: { error: authResult.error, message: authResult.message }
    };
  }

  const groqKey = (process.env.GROQ_API_KEY || '').trim();
  const configuredModel = resolveConfiguredGroqModel();

  return {
    status: 200,
    body: {
      ok: true,
      engine: 'GROQ V.5 ENGINE',
      hasGroqKey: Boolean(groqKey),
      configuredModel,
      availableModels: getAvailableGroqModels(),
      imageStudio: getImageStudioStatus(),
      researchMode: 'Independent Web Research (Wikipedia, Wikidata, DuckDuckGo — Zero TMDB/TVMaze/IMDb/OMDb)',
      quota: latestQuotaMetrics
    }
  };
}

export async function handleAiGenerateImage(
  authorizationHeader: string | undefined,
  body: Record<string, any>
): Promise<ApiHandlerResponse> {
  const authResult = await verifyAdminBearerToken(authorizationHeader);
  if (!authResult.authorized) {
    return {
      status: authResult.status,
      body: { ok: false, error: authResult.error, message: authResult.message }
    };
  }

  const prompt = typeof body?.prompt === 'string' ? body.prompt : '';
  const style = typeof body?.style === 'string' ? body.style : 'cinematic';
  const aspectRatio = typeof body?.aspectRatio === 'string' ? body.aspectRatio : '2:3';
  return generateModularPosterArtwork(prompt, style, aspectRatio);
}

export async function handleGroqToolExecute(
  authorizationHeader: string | undefined,
  body: Record<string, any>
): Promise<ApiHandlerResponse> {
  const authResult = await verifyAdminBearerToken(authorizationHeader);
  if (!authResult.authorized) {
    return {
      status: authResult.status,
      body: { ok: false, error: authResult.error, message: authResult.message }
    };
  }

  const toolName = typeof body?.toolName === 'string' ? body.toolName.trim() : '';
  const parameters = body?.parameters || {};

  if (!toolName) {
    return {
      status: 400,
      body: { ok: false, error: 'MISSING_TOOL', message: 'toolName parameter is required.' }
    };
  }

  try {
    if (toolName === 'independent_movie_research') {
      const query = typeof parameters?.query === 'string' ? parameters.query.trim() : '';
      const type = parameters?.type === 'tv' ? 'tv' : parameters?.type === 'movie' ? 'movie' : 'all';
      if (!query) {
        return {
          status: 400,
          body: { ok: false, error: 'MISSING_QUERY', message: 'Query parameter is required.' }
        };
      }
      const research = await performIndependentWebResearch(query, type);
      return {
        status: 200,
        body: {
          ok: true,
          toolName,
          status: 'success',
          data: { verifiedResults: [research], ...research },
          message: `Retrieved independent web research for "${research.title}".`
        }
      };
    }

    const catalog = await getPublishedCatalog();
    const fbConfig = getFirebaseProjectConfig();
    const executionResult = await executeGroqTool(toolName, parameters, {
      projectId: fbConfig.projectId,
      databaseId: fbConfig.firestoreDatabaseId,
      catalog
    });

    return {
      status: 200,
      body: {
        ok: true,
        toolName,
        status: executionResult.status,
        data: executionResult.data,
        message: executionResult.message
      }
    };
  } catch (err: any) {
    return {
      status: 500,
      body: {
        ok: false,
        toolName,
        status: 'error',
        message: err?.message || 'Tool execution encountered an internal error.'
      }
    };
  }
}

export async function handleGroqChat(
  authorizationHeader: string | undefined,
  body: Record<string, any>
): Promise<ApiHandlerResponse> {
  const authResult = await verifyAdminBearerToken(authorizationHeader);
  if (!authResult.authorized) {
    return {
      status: authResult.status,
      body: { ok: false, error: authResult.error, message: authResult.message }
    };
  }

  const rawMessages = Array.isArray(body?.messages) ? body.messages : [];
  if (rawMessages.length === 0) {
    return {
      status: 400,
      body: { ok: false, error: 'EMPTY_MESSAGES', message: 'Chat messages array is required.' }
    };
  }

  const groqApiKey = (process.env.GROQ_API_KEY || '').trim();
  const model = resolveConfiguredGroqModel(typeof body?.model === 'string' ? body.model : undefined);

  if (!groqApiKey) {
    return {
      status: 503,
      body: {
        ok: false,
        error: 'GROQ_KEY_MISSING',
        hasGroqKey: false,
        message:
          'GROQ_API_KEY is not configured on the backend server. Add GROQ_API_KEY in Netlify Environment Variables (Site configuration -> Environment variables) or your server .env file, then redeploy/restart.',
        quota: latestQuotaMetrics
      }
    };
  }

  const catalog = await getPublishedCatalog();
  const fbConfig = getFirebaseProjectConfig();

  const systemPrompt = `You are GROQ V.5 ENGINE, the Admin-only AI Assistant inside the CINEVERSE Admin Panel.
Capabilities & Tools:
- independent_movie_research: Independently research any movie, drama, or TV series via Wikipedia, Wikidata, and DuckDuckGo web search (NO TMDB, TVMaze, IMDb, or OMDb).
- search_movies / find_missing_posters / find_duplicate_entries / get_website_analytics: Audit and inspect the live CINEVERSE catalog.
- search_entertainment_news: Retrieve country entertainment headlines.
- generate_image: Trigger modular server-side AI poster generation (only succeeds when image provider keys are configured).

Strict Rules:
1. NEVER invent cast, ratings, release dates, box office numbers, or poster URLs. If unknown, clearly mark them as not verified.
2. When asked to research a movie/series/drama, ALWAYS call independent_movie_research and cite retrieved source URLs.
3. NEVER claim an image or database action succeeded unless the tool returned status "success".
4. Keep responses crisp, structured, and accurate.`;

  const sanitizedMessages = rawMessages
    .filter((m: any) => m && typeof m.content === 'string' && m.role)
    .slice(-14)
    .map((m: any) => ({
      role: m.role === 'system' || m.role === 'assistant' || m.role === 'user' || m.role === 'tool' ? m.role : 'user',
      content: m.content
    }));

  const groqMessages: any[] = [{ role: 'system', content: systemPrompt }, ...sanitizedMessages];

  const callGroq = async (payload: Record<string, any>) => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 25000);
    try {
      return await fetch(GROQ_CHAT_COMPLETIONS_URL, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${groqApiKey}`
        },
        signal: controller.signal,
        body: JSON.stringify(payload)
      });
    } finally {
      clearTimeout(timer);
    }
  };

  try {
    const initialResp = await callGroq({
      model,
      messages: groqMessages,
      tools: GROQ_TOOL_DEFINITIONS,
      tool_choice: 'auto',
      temperature: 0.35,
      max_tokens: 1500
    });

    if (initialResp.status === 429) {
      const errJson = (await initialResp.json().catch(() => ({}))) as any;
      const errMsg = errJson?.error?.message || 'Groq API rate limit or spending limit exceeded.';
      const isSpending = /spend|billing|budget|credit|organization/i.test(errMsg);
      appSessionRequests += 1;
      latestQuotaMetrics = buildQuotaMetricsFromResponse({
        headers: initialResp.headers,
        appSessionRequests,
        appSessionTokens,
        isRateLimited: true,
        limitType: isSpending ? 'spending_limit' : 'rate_limit',
        retryAfterHeader: initialResp.headers.get('retry-after'),
        previous: latestQuotaMetrics
      });

      return {
        status: 429,
        body: {
          ok: false,
          error: isSpending ? 'SPENDING_LIMIT' : 'RATE_LIMITED',
          message: `Groq API HTTP 429 (${isSpending ? 'Spending / Billing Limit' : 'Rate Limit'}): ${errMsg}`,
          retryAfterSeconds: latestQuotaMetrics.retryAfterSeconds,
          quota: latestQuotaMetrics
        }
      };
    }

    if (!initialResp.ok) {
      const errJson = (await initialResp.json().catch(() => ({}))) as any;
      const errMsg = errJson?.error?.message || `Groq API returned HTTP ${initialResp.status}.`;
      const isAuthErr = initialResp.status === 401 || initialResp.status === 403;
      if (isAuthErr) {
        latestQuotaMetrics = {
          ...latestQuotaMetrics,
          limitType: 'auth_error',
          lastUpdatedAt: new Date().toISOString()
        };
      }
      return {
        status: isAuthErr ? 401 : 502,
        body: {
          ok: false,
          error: isAuthErr ? 'GROQ_AUTH_ERROR' : 'GROQ_API_ERROR',
          message: errMsg,
          quota: latestQuotaMetrics
        }
      };
    }

    const completion = (await initialResp.json()) as any;
    const choice = completion?.choices?.[0]?.message;
    const firstUsageTokens = Number(completion?.usage?.total_tokens || 0);
    appSessionRequests += 1;
    appSessionTokens += firstUsageTokens;
    latestQuotaMetrics = buildQuotaMetricsFromResponse({
      headers: initialResp.headers,
      usageTokens: firstUsageTokens || null,
      appSessionRequests,
      appSessionTokens,
      isRateLimited: false,
      limitType: 'none',
      previous: latestQuotaMetrics
    });

    const toolExecutions: any[] = [];
    let researchData: IndependentResearchOutput | undefined;

    if (Array.isArray(choice?.tool_calls) && choice.tool_calls.length > 0) {
      const followUpMessages = [...groqMessages, choice];

      for (const call of choice.tool_calls) {
        const name = call?.function?.name || '';
        let parsedArgs: Record<string, any> = {};
        try {
          parsedArgs = JSON.parse(call?.function?.arguments || '{}');
        } catch {
          parsedArgs = {};
        }

        let execResult: any;
        if (name === 'independent_movie_research') {
          const research = await performIndependentWebResearch(
            String(parsedArgs.query || ''),
            parsedArgs.type === 'tv' ? 'tv' : parsedArgs.type === 'movie' ? 'movie' : 'all'
          );
          researchData = research;
          execResult = {
            toolName: name,
            status: 'success',
            data: research,
            message: `Retrieved open web research for "${research.title}".`
          };
        } else if (name === 'generate_image') {
          const imgRes = await generateModularPosterArtwork(
            String(parsedArgs.prompt || ''),
            String(parsedArgs.style || 'cinematic'),
            String(parsedArgs.aspectRatio || '2:3')
          );
          execResult = {
            toolName: name,
            status: imgRes.body.ok ? 'success' : 'error',
            data: imgRes.body.ok ? imgRes.body : null,
            message: imgRes.body.ok
              ? 'Generated poster artwork successfully.'
              : imgRes.body.message || 'Image generation failed.'
          };
        } else {
          execResult = await executeGroqTool(name, parsedArgs, {
            projectId: fbConfig.projectId,
            databaseId: fbConfig.firestoreDatabaseId,
            catalog
          });
        }

        toolExecutions.push({
          toolCallId: call.id,
          toolName: name,
          arguments: parsedArgs,
          result: execResult
        });

        followUpMessages.push({
          role: 'tool',
          tool_call_id: call.id,
          content: JSON.stringify(execResult)
        });
      }

      const secondResp = await callGroq({
        model,
        messages: followUpMessages,
        temperature: 0.35,
        max_tokens: 1400
      });

      if (secondResp.ok) {
        const secondData = (await secondResp.json()) as any;
        const secondUsage = Number(secondData?.usage?.total_tokens || 0);
        appSessionRequests += 1;
        appSessionTokens += secondUsage;
        latestQuotaMetrics = buildQuotaMetricsFromResponse({
          headers: secondResp.headers,
          usageTokens: (firstUsageTokens + secondUsage) || null,
          appSessionRequests,
          appSessionTokens,
          isRateLimited: false,
          limitType: 'none',
          previous: latestQuotaMetrics
        });

        return {
          status: 200,
          body: {
            ok: true,
            provider: 'groq',
            model,
            hasGroqKey: true,
            message: {
              role: 'assistant',
              content: secondData?.choices?.[0]?.message?.content || 'Completed.'
            },
            toolExecutions,
            researchData,
            quota: latestQuotaMetrics
          }
        };
      }
    }

    return {
      status: 200,
      body: {
        ok: true,
        provider: 'groq',
        model,
        hasGroqKey: true,
        message: {
          role: 'assistant',
          content: choice?.content || 'Completed.'
        },
        toolExecutions,
        researchData,
        quota: latestQuotaMetrics
      }
    };
  } catch (err: any) {
    const isTimeout = err?.name === 'AbortError';
    return {
      status: isTimeout ? 504 : 502,
      body: {
        ok: false,
        error: isTimeout ? 'GROQ_TIMEOUT' : 'GROQ_NETWORK_ERROR',
        message: isTimeout
          ? 'Groq API request timed out. Please retry.'
          : err?.message || 'Failed to communicate with Groq API.',
        quota: latestQuotaMetrics
      }
    };
  }
}

export async function handleAiCommand(
  authorizationHeader: string | undefined,
  body: Record<string, any>
): Promise<ApiHandlerResponse> {
  const authResult = await verifyAdminBearerToken(authorizationHeader);
  if (!authResult.authorized) {
    return {
      status: authResult.status,
      body: { ok: false, error: authResult.error, message: authResult.message }
    };
  }

  const rawModule = typeof body?.module === 'string' ? body.module.trim() : 'ask';
  const prompt = typeof body?.prompt === 'string' ? body.prompt.trim() : '';
  const context = body?.context || {};

  if (!prompt) {
    return {
      status: 400,
      body: { ok: false, error: 'MISSING_PROMPT', message: 'Prompt or title input is required.' }
    };
  }

  const chatResult = await handleGroqChat(authorizationHeader, {
    messages: [
      {
        role: 'user',
        content: `[Module: ${rawModule}]\nContext: ${JSON.stringify(context)}\nRequest: ${prompt}`
      }
    ]
  });

  if (chatResult.status !== 200) {
    return chatResult;
  }

  return {
    status: 200,
    body: {
      ok: true,
      provider: 'groq',
      model: chatResult.body.model,
      content: chatResult.body.message?.content || '',
      hasGroqKey: true,
      quota: chatResult.body.quota
    }
  };
}
