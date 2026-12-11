import type {
  GeneratedMovieDetailsResult,
  GeneratedPosterBriefResult,
  GeneratedResearchPostResult
} from './serverGeminiAssistant';

const GROQ_CHAT_COMPLETIONS_URL = 'https://api.groq.com/openai/v1/chat/completions';
const DEFAULT_GROQ_MODEL = 'llama-3.3-70b-versatile';
const GROQ_TIMEOUT_MS = 35_000;

export function getGroqConfig(): {
  apiKey: string;
  model: string;
  configured: boolean;
} {
  const apiKey = (process.env.GROQ_API_KEY || '').trim();
  const rawModel = (process.env.GROQ_MODEL || '').trim();
  const model = rawModel || DEFAULT_GROQ_MODEL;
  const configured = Boolean(apiKey && !/^your_|^my_groq/i.test(apiKey));
  return { apiKey, model, configured };
}

function sanitizeGroqError(raw: unknown): string {
  const text = typeof raw === 'string' ? raw : 'Groq AI request failed.';
  return text
    .replace(/Bearer\s+[A-Za-z0-9._\-]+/gi, 'Bearer [REDACTED]')
    .replace(/gsk_[A-Za-z0-9_\-]+/g, '[REDACTED_KEY]')
    .slice(0, 320);
}

function cleanNullableString(val: unknown): string | null {
  if (typeof val !== 'string') return null;
  const trimmed = val.trim();
  if (!trimmed || /^(unavailable|unknown|n\/a|none|null)$/i.test(trimmed)) {
    return null;
  }
  return trimmed;
}

function parseJsonFromAiText<T>(rawText: string | undefined): T {
  const text = (rawText || '').trim();
  if (!text) {
    throw new Error('Groq returned an empty response.');
  }

  const cleaned = text
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();

  try {
    return JSON.parse(cleaned) as T;
  } catch {
    const firstBrace = cleaned.indexOf('{');
    const lastBrace = cleaned.lastIndexOf('}');
    if (firstBrace !== -1 && lastBrace > firstBrace) {
      const slice = cleaned.slice(firstBrace, lastBrace + 1);
      return JSON.parse(slice) as T;
    }
    throw new Error('Unable to parse structured JSON output from Groq response.');
  }
}

interface GroqError extends Error {
  statusCode?: number;
  code?: string;
}

function makeGroqError(message: string, statusCode: number, code: string): GroqError {
  const err = new Error(sanitizeGroqError(message)) as GroqError;
  err.statusCode = statusCode;
  err.code = code;
  return err;
}

async function callGroqChatCompletion(options: {
  systemPrompt: string;
  userPrompt: string;
  temperature?: number;
  maxTokens?: number;
  jsonMode?: boolean;
}): Promise<string> {
  const { apiKey, model, configured } = getGroqConfig();
  if (!configured) {
    throw makeGroqError(
      'GROQ_API_KEY is not configured on the server.',
      503,
      'GROQ_NOT_CONFIGURED'
    );
  }

  const requestBody: Record<string, unknown> = {
    model,
    messages: [
      { role: 'system', content: options.systemPrompt },
      { role: 'user', content: options.userPrompt }
    ],
    temperature: options.temperature ?? 0.3,
    max_tokens: options.maxTokens ?? 2048
  };

  if (options.jsonMode) {
    requestBody.response_format = { type: 'json_object' };
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), GROQ_TIMEOUT_MS);

  let resp: Response;
  try {
    resp = await fetch(GROQ_CHAT_COMPLETIONS_URL, {
      method: 'POST',
      signal: controller.signal,
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(requestBody)
    });
  } catch (err: any) {
    clearTimeout(timer);
    if (err?.name === 'AbortError') {
      throw makeGroqError(
        'Groq AI request timed out. Please try again.',
        504,
        'GROQ_TIMEOUT'
      );
    }
    throw makeGroqError(
      'Unable to reach Groq API from the server.',
      502,
      'GROQ_NETWORK_ERROR'
    );
  } finally {
    clearTimeout(timer);
  }

  const data = (await resp.json().catch(() => null)) as Record<string, any> | null;

  if (!resp.ok) {
    const apiErrMsg =
      typeof data?.error?.message === 'string'
        ? data.error.message
        : `Groq API returned HTTP ${resp.status}`;

    // If custom model rejected json_object format, retry cleanly once without response_format
    if (
      options.jsonMode &&
      resp.status === 400 &&
      /response_format|json_object/i.test(apiErrMsg)
    ) {
      return callGroqChatCompletion({ ...options, jsonMode: false });
    }

    if (resp.status === 401 || resp.status === 403) {
      throw makeGroqError(
        'Groq API authentication failed. Check GROQ_API_KEY in server / Netlify environment variables.',
        502,
        'GROQ_AUTH_FAILED'
      );
    }
    if (resp.status === 404) {
      throw makeGroqError(
        `Groq model "${model}" was not found or is deprecated. Set GROQ_MODEL to "llama-3.3-70b-versatile".`,
        502,
        'GROQ_MODEL_NOT_FOUND'
      );
    }
    if (resp.status === 429) {
      throw makeGroqError(
        'Groq API rate limit reached. Please wait a moment and try again.',
        429,
        'GROQ_RATE_LIMITED'
      );
    }

    throw makeGroqError(apiErrMsg, resp.status >= 500 ? 502 : resp.status, 'GROQ_API_ERROR');
  }

  const content = data?.choices?.[0]?.message?.content;
  if (typeof content !== 'string' || !content.trim()) {
    throw makeGroqError(
      'Groq API returned an empty completion payload.',
      502,
      'GROQ_EMPTY_RESPONSE'
    );
  }

  return content.trim();
}

export async function generateMovieDetailsWithGroq(input: {
  query: string;
  contentType?: 'movie' | 'tv' | 'web_series';
  languageHint?: string;
}): Promise<GeneratedMovieDetailsResult> {
  const queryText = input.query.trim();
  const requestedType = input.contentType || 'movie';
  const typeLabel =
    requestedType === 'web_series'
      ? 'web series'
      : requestedType === 'tv'
        ? 'TV series'
        : 'movie';
  const langClause = input.languageHint?.trim()
    ? ` Language / region context: ${input.languageHint.trim()}.`
    : '';

  const systemPrompt =
    'You are a factual film and television editor for CINEVERSE. Respond ONLY with valid JSON matching the requested schema. Never fabricate IMDb scores or unverified credits; mark any uncertain field as null and list it in "unavailableFields".';

  const userPrompt = `Provide accurate editorial information for the ${typeLabel} titled "${queryText}".${langClause}

STRICT ACCURACY RULES:
- Never guess or invent facts, release years, directors, cast names, runtimes, or IMDb scores.
- If a field cannot be reliably recalled with high certainty, set it to null (or empty array) and include its field name in "unavailableFields".
- Set "imdbRating" ONLY if you are highly certain of a well-established score; otherwise set "imdbRating": null and "imdbRatingStatus": "unavailable".
- Write original, concise editorial copy for "overview", "seoTitle", and "seoDescription".

Return ONLY a valid JSON object matching this exact structure:
{
  "title": "Official title",
  "releaseYear": 2024,
  "overview": "Original 2-3 sentence synopsis.",
  "genres": ["Drama", "Thriller"],
  "language": "Hindi",
  "runtime": "2h 15m",
  "director": "Director or creator name, or null",
  "cast": [
    { "name": "Actor Name", "role": "Character or Cast" }
  ],
  "imdbRating": null,
  "imdbRatingStatus": "unavailable",
  "seoTitle": "Title (Year) - Watch Info, Cast & Overview | CINEVERSE",
  "seoDescription": "130-155 character SEO meta description summarizing details.",
  "keywords": ["keyword 1", "keyword 2"],
  "unavailableFields": []
}`;

  const rawText = await callGroqChatCompletion({
    systemPrompt,
    userPrompt,
    temperature: 0.2,
    maxTokens: 1600,
    jsonMode: true
  });

  const parsed = parseJsonFromAiText<Record<string, any>>(rawText);

  const releaseYear =
    typeof parsed.releaseYear === 'number' && parsed.releaseYear >= 1890 && parsed.releaseYear <= 2035
      ? Math.round(parsed.releaseYear)
      : null;

  const rawRating =
    typeof parsed.imdbRating === 'number' && parsed.imdbRating >= 1 && parsed.imdbRating <= 10
      ? Number(parsed.imdbRating.toFixed(1))
      : null;

  const genres = Array.isArray(parsed.genres)
    ? parsed.genres.filter((g): g is string => typeof g === 'string' && g.trim().length > 0).slice(0, 6)
    : [];

  const cast = Array.isArray(parsed.cast)
    ? parsed.cast
        .filter((c) => c && typeof c.name === 'string' && c.name.trim().length > 0)
        .slice(0, 8)
        .map((c) => ({
          name: c.name.trim(),
          role: typeof c.role === 'string' && c.role.trim() ? c.role.trim() : 'Cast'
        }))
    : [];

  const unavailable = Array.isArray(parsed.unavailableFields)
    ? parsed.unavailableFields.filter((f): f is string => typeof f === 'string')
    : [];

  const language = cleanNullableString(parsed.language);
  const runtime = cleanNullableString(parsed.runtime);
  const director = cleanNullableString(parsed.director);

  if (!releaseYear && !unavailable.includes('releaseYear')) unavailable.push('releaseYear');
  if (!language && !unavailable.includes('language')) unavailable.push('language');
  if (!runtime && !unavailable.includes('runtime')) unavailable.push('runtime');
  if (!director && !unavailable.includes('director')) unavailable.push('director');
  if (rawRating === null && !unavailable.includes('imdbRating')) unavailable.push('imdbRating');

  const resolvedTitle = cleanNullableString(parsed.title) || queryText;

  return {
    title: resolvedTitle,
    contentType: requestedType,
    releaseYear,
    overview: cleanNullableString(parsed.overview) || 'Verified overview unavailable for this title.',
    genres: genres.length > 0 ? genres : ['Drama'],
    language,
    runtime,
    director,
    cast,
    imdbRating: rawRating,
    imdbRatingStatus: rawRating !== null ? 'verified' : 'unavailable',
    seoTitle:
      cleanNullableString(parsed.seoTitle) ||
      `${resolvedTitle}${releaseYear ? ` (${releaseYear})` : ''} | CINEVERSE`,
    seoDescription:
      cleanNullableString(parsed.seoDescription) ||
      `Explore ${resolvedTitle} cast, overview, genres, and watch details on CINEVERSE.`,
    keywords: Array.isArray(parsed.keywords)
      ? parsed.keywords.filter((k): k is string => typeof k === 'string' && k.trim().length > 0).slice(0, 12)
      : [],
    unavailableFields: Array.from(new Set(unavailable)),
    sources: []
  };
}

export async function generatePosterBriefWithGroq(input: {
  movieName: string;
  description: string;
  visualStyle?: string;
}): Promise<GeneratedPosterBriefResult> {
  const movieName = input.movieName.trim();
  const description = input.description.trim();
  const visualStyle = (input.visualStyle || 'Cinematic Dramatic').trim();

  const systemPrompt =
    'You are an editorial poster art director for CINEVERSE. Respond ONLY with valid JSON. Never reference copyrighted film posters.';

  const userPrompt = `Create an original, copyright-safe vertical 2:3 cinematic poster art-direction brief for a title named "${movieName}".
Story/concept notes: "${description || 'Feature film drama'}"
Preferred visual style: "${visualStyle}"

Return ONLY valid JSON matching:
{
  "conceptSummary": "2 sentences describing the original poster scene.",
  "focalComposition": "Specific framing and foreground/background composition for 2:3 vertical poster.",
  "colorPalette": ["#0B0C14", "#E50935", "#F5B041"],
  "typographyDirection": "Title placement and font treatment recommendation.",
  "lightingAndMood": "Atmosphere and lighting setup."
}`;

  const rawText = await callGroqChatCompletion({
    systemPrompt,
    userPrompt,
    temperature: 0.5,
    maxTokens: 900,
    jsonMode: true
  });

  const parsed = parseJsonFromAiText<Record<string, any>>(rawText);

  return {
    movieName,
    visualStyle,
    conceptSummary: cleanNullableString(parsed.conceptSummary) || 'Original minimalist vertical key-art framing.',
    focalComposition: cleanNullableString(parsed.focalComposition) || 'Centered silhouette with atmospheric horizon depth.',
    colorPalette: Array.isArray(parsed.colorPalette)
      ? parsed.colorPalette.filter((c): c is string => typeof c === 'string').slice(0, 5)
      : ['#09090D', '#E50935', '#E2E8F0'],
    typographyDirection: cleanNullableString(parsed.typographyDirection) || 'Bold high-contrast serif display title at lower third.',
    lightingAndMood: cleanNullableString(parsed.lightingAndMood) || 'Moody rim-lighting with deep theatrical shadows.'
  };
}

export async function generateResearchPostWithGroq(input: {
  topicOrMovie: string;
  focusAngle?: string;
}): Promise<GeneratedResearchPostResult> {
  const topic = input.topicOrMovie.trim();
  const angleNote = input.focusAngle?.trim()
    ? ` Editorial angle: ${input.focusAngle.trim()}.`
    : '';

  const systemPrompt =
    'You are a film and entertainment researcher writing original editorial articles for CINEVERSE. Respond ONLY with valid JSON matching the requested schema. Never invent box office figures, source URLs, or unverified claims.';

  const userPrompt = `Write an original editorial research post about "${topic}".${angleNote}

STRICT RULES:
- Rely on well-established facts only.
- NEVER invent box office figures, exact release dates, awards, actor names, or source URLs.
- If a sub-detail (such as budget, exact box office, or release date) is uncertain, list that detail in "unavailableNotes" rather than guessing.
- Write engaging, original prose suitable for a movie editorial guide.

Return ONLY a valid JSON object matching this exact schema:
{
  "seoTitle": "Compelling SEO headline (50-65 chars)",
  "introduction": "Engaging 1-2 paragraph opening hook.",
  "movieInfo": "Concise fact-sheet paragraph (release year, language, format, genre, runtime/episodes, creator/director).",
  "storyOverview": "Clear, spoiler-safe overview of the premise and central themes.",
  "castAndProduction": "Cast highlights, director, music/cinematography, and production background.",
  "interestingFacts": [
    "Fact 1",
    "Fact 2",
    "Fact 3"
  ],
  "conclusion": "Closing editorial takeaway for viewers.",
  "seoDescription": "135-155 character SEO meta description.",
  "keywords": ["keyword 1", "keyword 2", "keyword 3"],
  "unavailableNotes": ["List any uncertain details omitted, or leave empty"]
}`;

  const rawText = await callGroqChatCompletion({
    systemPrompt,
    userPrompt,
    temperature: 0.4,
    maxTokens: 2200,
    jsonMode: true
  });

  const parsed = parseJsonFromAiText<Record<string, any>>(rawText);

  return {
    topic,
    seoTitle: cleanNullableString(parsed.seoTitle) || `${topic}: Complete Overview, Cast & Facts`,
    introduction: cleanNullableString(parsed.introduction) || 'Editorial introduction unavailable.',
    movieInfo: cleanNullableString(parsed.movieInfo) || 'Fact summary unavailable.',
    storyOverview: cleanNullableString(parsed.storyOverview) || 'Story overview unavailable.',
    castAndProduction: cleanNullableString(parsed.castAndProduction) || 'Cast and production credits unavailable.',
    interestingFacts: Array.isArray(parsed.interestingFacts)
      ? parsed.interestingFacts.filter((f): f is string => typeof f === 'string' && f.trim().length > 0).slice(0, 8)
      : [],
    conclusion: cleanNullableString(parsed.conclusion) || 'Explore more curated cinema insights on CINEVERSE.',
    seoDescription:
      cleanNullableString(parsed.seoDescription) ||
      `Read key facts, cast highlights, and story overview for ${topic} on CINEVERSE.`,
    keywords: Array.isArray(parsed.keywords)
      ? parsed.keywords.filter((k): k is string => typeof k === 'string' && k.trim().length > 0).slice(0, 14)
      : [],
    unavailableNotes: Array.isArray(parsed.unavailableNotes)
      ? parsed.unavailableNotes.filter((n): n is string => typeof n === 'string' && n.trim().length > 0).slice(0, 8)
      : [],
    sources: []
  };
}
