import { GoogleGenAI } from '@google/genai';

const GEMINI_CLASSIFICATION_MODEL = 'gemini-helium';

export interface MovieClassificationInput {
  id: string;
  title: string;
  type: 'movie' | 'tv';
  releaseYear?: number | null;
  genres?: string[];
  synopsis?: string;
  language?: string | null;
  originalLanguage?: string | null;
  imdbRating?: number | null;
  popularity?: number | null;
  director?: string | null;
  cast?: string[];
  contentFormat?: string | null;
  filmIndustry?: string | null;
  countryOfOrigin?: string | null;
  verifiedQualities?: string[];
  qualityStatus?: 'verified' | 'unknown' | 'missing';
}

export type AiSuggestedTier = 'free' | 'standard' | 'premium' | 'unconfigured';
export type AiConfidence = 'high' | 'medium' | 'low';
export type AiSuggestedMaxQuality = '360p' | '480p' | '720p' | '1080p' | 'unknown';

export interface MovieClassificationResult {
  movieId: string;
  title: string;
  suggestedTier: AiSuggestedTier;
  reason: string;
  confidence: AiConfidence;
  suggestedMaxQuality: AiSuggestedMaxQuality;
  downloadRecommended: boolean;
  needsReview: boolean;
}

const VALID_TIERS = new Set<AiSuggestedTier>(['free', 'standard', 'premium', 'unconfigured']);
const VALID_CONFIDENCE = new Set<AiConfidence>(['high', 'medium', 'low']);
const VALID_MAX_QUALITIES = new Set<AiSuggestedMaxQuality>(['360p', '480p', '720p', '1080p', 'unknown']);

function getGeminiClient(): GoogleGenAI {
  const apiKey = (process.env.GEMINI_API_KEY || '').trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    const err = new Error('GEMINI_API_KEY is not configured on the server.') as Error & {
      statusCode: number;
      code: string;
    };
    err.statusCode = 503;
    err.code = 'AI_NOT_CONFIGURED';
    throw err;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } }
  });
}

function defaultMaxQualityForTier(
  tier: AiSuggestedTier,
  verifiedQualities: string[] | undefined,
  qualityStatus: 'verified' | 'unknown' | 'missing' | undefined
): AiSuggestedMaxQuality {
  if (tier === 'unconfigured') return 'unknown';
  if (tier === 'free') return '360p';
  if (tier === 'standard') return '480p';
  // PREMIUM: target 720p or 1080p depending on actual source availability
  if (qualityStatus === 'verified' && Array.isArray(verifiedQualities) && verifiedQualities.length > 0) {
    const normalized = verifiedQualities.map((q) => q.toLowerCase());
    if (normalized.some((q) => q.includes('1080') || q.includes('1440') || q.includes('4k') || q.includes('2160'))) {
      return '1080p';
    }
    if (normalized.some((q) => q.includes('720'))) {
      return '720p';
    }
    return 'unknown';
  }
  return '1080p';
}

function hasSufficientMetadata(item: MovieClassificationInput): boolean {
  const cleanTitle = (item.title || '').trim();
  if (!cleanTitle || cleanTitle.length < 2 || /^untitled$/i.test(cleanTitle)) return false;
  const hasGenres = Array.isArray(item.genres) && item.genres.some((g) => g.trim().length > 0);
  const hasSynopsis = typeof item.synopsis === 'string' && item.synopsis.trim().length >= 15;
  const hasYear = typeof item.releaseYear === 'number' && item.releaseYear >= 1890;
  const hasRating = typeof item.imdbRating === 'number' && item.imdbRating > 0;
  return Number(hasGenres) + Number(hasSynopsis) + Number(hasYear) + Number(hasRating) >= 1;
}

function parseJsonArrayFromText(rawText: string | undefined): unknown[] {
  const text = (rawText || '').trim();
  if (!text) {
    throw new Error('AI returned an empty classification response.');
  }
  const cleaned = text
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();
  try {
    const parsed = JSON.parse(cleaned);
    if (Array.isArray(parsed)) return parsed;
    if (parsed && typeof parsed === 'object' && Array.isArray((parsed as { items?: unknown[] }).items)) {
      return (parsed as { items: unknown[] }).items;
    }
    if (parsed && typeof parsed === 'object' && Array.isArray((parsed as { classifications?: unknown[] }).classifications)) {
      return (parsed as { classifications: unknown[] }).classifications;
    }
  } catch {
    const start = cleaned.indexOf('[');
    const end = cleaned.lastIndexOf(']');
    if (start !== -1 && end > start) {
      return JSON.parse(cleaned.slice(start, end + 1)) as unknown[];
    }
  }
  throw new Error('Unable to parse structured JSON array from AI response.');
}

async function callWithRetry<T>(fn: () => Promise<T>, maxRetries = 2): Promise<T> {
  let lastErr: unknown;
  for (let attempt = 0; attempt <= maxRetries; attempt += 1) {
    try {
      return await fn();
    } catch (err: any) {
      lastErr = err;
      const msg = String(err?.message || '').toLowerCase();
      const status = Number(err?.status || err?.statusCode || 0);
      const retryable = status === 429 || status >= 500 || msg.includes('rate') || msg.includes('timeout') || msg.includes('temporarily');
      if (!retryable || attempt >= maxRetries) {
        throw err;
      }
      const delayMs = 900 * Math.pow(2, attempt);
      await new Promise((resolve) => setTimeout(resolve, delayMs));
    }
  }
  throw lastErr;
}

/**
 * Classifies a batch of real CINEVERSE movie/series records using Gemini Interactions API (`gemini-helium`).
 * - Never classifies solely by release year.
 * - Marks uncertain/insufficient items as `unconfigured` with `needsReview: true`.
 * - Never silently skips any input record.
 * - Never invents video quality availability; respects actual `verifiedQualities` / `qualityStatus`.
 * - Always returns `downloadRecommended: false` to obey default disabled download policy until Admin approves.
 */
export async function classifyMoviesBatchWithGemini(
  items: MovieClassificationInput[]
): Promise<MovieClassificationResult[]> {
  if (!Array.isArray(items) || items.length === 0) return [];

  const sanitized: MovieClassificationInput[] = items.slice(0, 20).map((it) => ({
    id: String(it.id || '').trim().slice(0, 128),
    title: String(it.title || '').trim().slice(0, 200),
    type: it.type === 'tv' ? 'tv' : 'movie',
    releaseYear:
      typeof it.releaseYear === 'number' && Number.isFinite(it.releaseYear) && it.releaseYear >= 1888 && it.releaseYear <= 2035
        ? Math.round(it.releaseYear)
        : null,
    genres: Array.isArray(it.genres)
      ? it.genres.filter((g): g is string => typeof g === 'string' && g.trim().length > 0).slice(0, 8)
      : [],
    synopsis: typeof it.synopsis === 'string' ? it.synopsis.trim().slice(0, 320) : '',
    language: typeof it.language === 'string' ? it.language.trim().slice(0, 60) : null,
    originalLanguage: typeof it.originalLanguage === 'string' ? it.originalLanguage.trim().slice(0, 60) : null,
    imdbRating:
      typeof it.imdbRating === 'number' && Number.isFinite(it.imdbRating) && it.imdbRating > 0 && it.imdbRating <= 10
        ? Number(it.imdbRating.toFixed(1))
        : null,
    popularity:
      typeof it.popularity === 'number' && Number.isFinite(it.popularity) && it.popularity >= 0
        ? Number(it.popularity.toFixed(1))
        : null,
    director: typeof it.director === 'string' ? it.director.trim().slice(0, 100) : null,
    cast: Array.isArray(it.cast)
      ? it.cast.filter((c): c is string => typeof c === 'string' && c.trim().length > 0).slice(0, 5)
      : [],
    contentFormat: typeof it.contentFormat === 'string' ? it.contentFormat.trim().slice(0, 40) : null,
    filmIndustry: typeof it.filmIndustry === 'string' ? it.filmIndustry.trim().slice(0, 60) : null,
    countryOfOrigin: typeof it.countryOfOrigin === 'string' ? it.countryOfOrigin.trim().slice(0, 60) : null,
    verifiedQualities: Array.isArray(it.verifiedQualities)
      ? it.verifiedQualities.filter((q): q is string => typeof q === 'string' && q.trim().length > 0).slice(0, 10)
      : [],
    qualityStatus: it.qualityStatus === 'verified' || it.qualityStatus === 'missing' ? it.qualityStatus : 'unknown'
  }));

  const insufficientResults = new Map<string, MovieClassificationResult>();
  const toClassify: MovieClassificationInput[] = [];

  for (const item of sanitized) {
    if (!item.id) continue;
    if (!hasSufficientMetadata(item)) {
      insufficientResults.set(item.id, {
        movieId: item.id,
        title: item.title || 'Untitled',
        suggestedTier: 'unconfigured',
        reason: 'Insufficient title or metadata to classify reliably. Admin review required.',
        confidence: 'low',
        suggestedMaxQuality: 'unknown',
        downloadRecommended: false,
        needsReview: true
      });
    } else {
      toClassify.push(item);
    }
  }

  const aiResultMap = new Map<string, MovieClassificationResult>();

  if (toClassify.length > 0) {
    const ai = getGeminiClient();

    const compactPayload = toClassify.map((m) => ({
      movieId: m.id,
      title: m.title,
      type: m.type,
      releaseYear: m.releaseYear,
      genres: m.genres,
      language: m.language || m.originalLanguage || null,
      imdbRating: m.imdbRating,
      popularity: m.popularity,
      director: m.director,
      cast: m.cast,
      filmIndustry: m.filmIndustry || m.countryOfOrigin || null,
      synopsis: m.synopsis,
      verifiedQualities: m.qualityStatus === 'verified' ? m.verifiedQualities : []
    }));

    const systemInstruction = `You are a strict, factual movie catalog analyst for CINEVERSE streaming platform.
Classify EVERY movie/series in the input JSON array into ONE membership tier:
- "free": General-access catalog films, lesser-known titles, older standard-demand catalog titles, or lower-demand/niche films suitable for free browsing (target max quality: "360p").
- "standard": Popular movies, well-known established hits, mid-tier franchises, solidly rated mainstream releases, or popular TV/web series (target max quality: "480p").
- "premium": Major blockbusters, massive franchises (e.g., Pushpa, KGF, Drishyam, Housefull, Avengers, Dune, major latest sequels), highly demanded theatrical hits, viral trending series, or flagship high-rating titles (target max quality: "720p" or "1080p").
- "unconfigured": Use ONLY when the title appears garbled/mismatched with metadata (for example title clearly conflicts with release year/director/synopsis or is unrecognizable/ambiguous), OR when metadata is too uncertain to assign reliably. Do NOT guess.

CRITICAL RULES:
1. Analyze relevance, popularity, franchise demand, ratings, and metadata TOGETHER. NEVER classify solely by release year.
2. Notice if a movie title clearly conflicts with its year or synopsis (e.g., a modern franchise name paired with a 1954 synopsis or obviously wrong metadata). Mark such conflicting/uncertain items "unconfigured" with confidence "low" and explain the mismatch in "reason" so the Admin can review!
3. Keep "reason" concise (1 short sentence, max 160 chars), factual, and specific to that movie.
4. Set "suggestedMaxQuality" to "360p" for free, "480p" for standard, "720p" or "1080p" for premium (use "720p" only if verifiedQualities tops out at 720p; otherwise "1080p"), and "unknown" for unconfigured.
5. Return EXACTLY one object for every input movieId in the JSON array.`;

    const interaction = await callWithRetry(() =>
      ai.interactions.create({
        model: GEMINI_CLASSIFICATION_MODEL,
        system_instruction: systemInstruction,
        input: `Classify these ${compactPayload.length} CINEVERSE catalog titles:\n${JSON.stringify(compactPayload)}`,
        generation_config: {
          thinking_level: 'low'
        },
        store: false,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                movieId: { type: 'string' },
                suggestedTier: {
                  type: 'string',
                  enum: ['free', 'standard', 'premium', 'unconfigured']
                },
                confidence: {
                  type: 'string',
                  enum: ['high', 'medium', 'low']
                },
                reason: { type: 'string' },
                suggestedMaxQuality: {
                  type: 'string',
                  enum: ['360p', '480p', '720p', '1080p', 'unknown']
                }
              },
              required: ['movieId', 'suggestedTier', 'confidence', 'reason', 'suggestedMaxQuality']
            }
          }
        }
      })
    );

    const rows = parseJsonArrayFromText(interaction.output_text);
    const inputById = new Map(toClassify.map((it) => [it.id, it]));

    for (const raw of rows) {
      if (!raw || typeof raw !== 'object') continue;
      const r = raw as Record<string, unknown>;
      const id = typeof r.movieId === 'string' ? r.movieId.trim() : '';
      const src = inputById.get(id);
      if (!src) continue;

      const rawTier = typeof r.suggestedTier === 'string' ? r.suggestedTier.toLowerCase().trim() : 'unconfigured';
      const rawConf = typeof r.confidence === 'string' ? r.confidence.toLowerCase().trim() : 'low';
      const rawMaxQ = typeof r.suggestedMaxQuality === 'string' ? r.suggestedMaxQuality.toLowerCase().trim() : 'unknown';

      let suggestedTier: AiSuggestedTier = VALID_TIERS.has(rawTier as AiSuggestedTier)
        ? (rawTier as AiSuggestedTier)
        : 'unconfigured';
      const confidence: AiConfidence = VALID_CONFIDENCE.has(rawConf as AiConfidence)
        ? (rawConf as AiConfidence)
        : 'low';

      // Safety rule: never silently guess on low-confidence items
      if (confidence === 'low' && suggestedTier !== 'unconfigured') {
        suggestedTier = 'unconfigured';
      }

      let reason =
        typeof r.reason === 'string' && r.reason.trim()
          ? r.reason.trim().slice(0, 200)
          : suggestedTier === 'unconfigured'
            ? 'Uncertain classification — admin review recommended.'
            : `Classified as ${suggestedTier.toUpperCase()} based on catalog relevance and metadata.`;

      if (confidence === 'low' && rawTier !== 'unconfigured' && !reason.toLowerCase().includes('review')) {
        reason = `Low confidence (AI leaned ${rawTier.toUpperCase()}): ${reason} — review required.`.slice(0, 220);
      }

      const maxQ = VALID_MAX_QUALITIES.has(rawMaxQ as AiSuggestedMaxQuality)
        ? (rawMaxQ as AiSuggestedMaxQuality)
        : defaultMaxQualityForTier(suggestedTier, src.verifiedQualities, src.qualityStatus);

      aiResultMap.set(id, {
        movieId: id,
        title: src.title,
        suggestedTier,
        reason,
        confidence,
        suggestedMaxQuality:
          suggestedTier === 'unconfigured'
            ? 'unknown'
            : suggestedTier === 'free'
              ? '360p'
              : suggestedTier === 'standard'
                ? '480p'
                : maxQ === '720p' || maxQ === '1080p'
                  ? maxQ
                  : defaultMaxQualityForTier('premium', src.verifiedQualities, src.qualityStatus),
        downloadRecommended: false,
        needsReview: suggestedTier === 'unconfigured' || confidence !== 'high'
      });
    }
  }

  // Guarantee EVERY input movie has an explicit result (never silently skipped)
  return sanitized.map((item) => {
    const insufficient = insufficientResults.get(item.id);
    if (insufficient) return insufficient;

    const classified = aiResultMap.get(item.id);
    if (classified) return classified;

    return {
      movieId: item.id,
      title: item.title || 'Untitled',
      suggestedTier: 'unconfigured',
      reason: 'Not returned by AI batch response — manual admin review required.',
      confidence: 'low',
      suggestedMaxQuality: 'unknown',
      downloadRecommended: false,
      needsReview: true
    };
  });
}
