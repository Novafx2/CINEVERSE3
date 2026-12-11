import { GoogleGenAI } from '@google/genai';

const GEMINI_TEXT_MODEL = 'gemini-4-hydrogen';

export interface GroundingSourceLink {
  title: string;
  url: string;
}

export interface GeneratedMovieDetailsResult {
  title: string;
  contentType: 'movie' | 'tv' | 'web_series';
  releaseYear: number | null;
  overview: string;
  genres: string[];
  language: string | null;
  runtime: string | null;
  director: string | null;
  cast: Array<{ name: string; role: string }>;
  imdbRating: number | null;
  imdbRatingStatus: 'verified' | 'unavailable';
  seoTitle: string;
  seoDescription: string;
  keywords: string[];
  unavailableFields: string[];
  sources: GroundingSourceLink[];
}

export interface GeneratedPosterBriefResult {
  movieName: string;
  visualStyle: string;
  conceptSummary: string;
  focalComposition: string;
  colorPalette: string[];
  typographyDirection: string;
  lightingAndMood: string;
}

export interface GeneratedResearchPostResult {
  topic: string;
  seoTitle: string;
  introduction: string;
  movieInfo: string;
  storyOverview: string;
  castAndProduction: string;
  interestingFacts: string[];
  conclusion: string;
  seoDescription: string;
  keywords: string[];
  unavailableNotes: string[];
  sources: GroundingSourceLink[];
}

function getGeminiClient(): GoogleGenAI {
  const apiKey = (process.env.GEMINI_API_KEY || '').trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    throw new Error('GEMINI_API_KEY is not configured on the server.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } }
  });
}

function extractGroundingSources(response: any): GroundingSourceLink[] {
  const chunks = response?.candidates?.[0]?.groundingMetadata?.groundingChunks;
  if (!Array.isArray(chunks)) return [];
  const seen = new Set<string>();
  const sources: GroundingSourceLink[] = [];

  for (const chunk of chunks) {
    const uri = typeof chunk?.web?.uri === 'string' ? chunk.web.uri.trim() : '';
    const title = typeof chunk?.web?.title === 'string' ? chunk.web.title.trim() : '';
    if (!uri || !/^https?:\/\//i.test(uri) || seen.has(uri)) continue;
    seen.add(uri);
    sources.push({
      title: title || new URL(uri).hostname,
      url: uri
    });
    if (sources.length >= 12) break;
  }
  return sources;
}

function parseJsonFromGeminiText<T>(rawText: string | undefined): T {
  const text = (rawText || '').trim();
  if (!text) {
    throw new Error('Gemini returned an empty response.');
  }

  // Strip optional markdown code fences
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
    throw new Error('Unable to parse structured output from Gemini response.');
  }
}

function cleanNullableString(val: unknown): string | null {
  if (typeof val !== 'string') return null;
  const trimmed = val.trim();
  if (!trimmed || /^(unavailable|unknown|n\/a|none|null)$/i.test(trimmed)) {
    return null;
  }
  return trimmed;
}

export async function generateMovieDetailsWithGemini(input: {
  query: string;
  contentType?: 'movie' | 'tv' | 'web_series';
  languageHint?: string;
}): Promise<GeneratedMovieDetailsResult> {
  const ai = getGeminiClient();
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

  const prompt = `You are a factual film and television editor for CINEVERSE.
Use Google Search to verify accurate, factual information about the ${typeLabel} titled "${queryText}".${langClause}

STRICT ACCURACY RULES:
- Never guess or invent facts, release years, directors, cast names, runtimes, or IMDb scores.
- If a field cannot be reliably verified from search results, set it to null (or empty array) and include its field name in "unavailableFields".
- Set "imdbRating" ONLY if an explicit IMDb rating is verified in search results; otherwise set "imdbRating": null and "imdbRatingStatus": "unavailable".
- Write original, concise editorial copy for "overview", "seoTitle", and "seoDescription" (do not copy verbatim copyrighted paragraphs).

Return ONLY a valid JSON object (no markdown commentary before or after) matching this exact structure:
{
  "title": "Verified official title",
  "releaseYear": 2024,
  "overview": "Original 2-3 sentence synopsis based strictly on verified plot info.",
  "genres": ["Drama", "Thriller"],
  "language": "Hindi",
  "runtime": "2h 15m",
  "director": "Verified director or creator name, or null",
  "cast": [
    { "name": "Actor Name", "role": "Character or Cast" }
  ],
  "imdbRating": 7.8,
  "imdbRatingStatus": "verified",
  "seoTitle": "Title (Year) - Watch Info, Cast & Overview | CINEVERSE",
  "seoDescription": "130-155 character SEO meta description summarizing verified details.",
  "keywords": ["keyword 1", "keyword 2"],
  "unavailableFields": []
}`;

  const response = await ai.models.generateContent({
    model: GEMINI_TEXT_MODEL,
    contents: prompt,
    config: {
      tools: [{ googleSearch: {} }]
    }
  });

  const parsed = parseJsonFromGeminiText<Record<string, any>>(response.text);
  const sources = extractGroundingSources(response);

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

  return {
    title: cleanNullableString(parsed.title) || queryText,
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
      `${cleanNullableString(parsed.title) || queryText}${releaseYear ? ` (${releaseYear})` : ''} | CINEVERSE`,
    seoDescription:
      cleanNullableString(parsed.seoDescription) ||
      `Explore ${cleanNullableString(parsed.title) || queryText} cast, overview, genres, and watch details on CINEVERSE.`,
    keywords: Array.isArray(parsed.keywords)
      ? parsed.keywords.filter((k): k is string => typeof k === 'string' && k.trim().length > 0).slice(0, 12)
      : [],
    unavailableFields: Array.from(new Set(unavailable)),
    sources
  };
}

export async function generatePosterBriefWithGemini(input: {
  movieName: string;
  description: string;
  visualStyle?: string;
}): Promise<GeneratedPosterBriefResult> {
  const ai = getGeminiClient();
  const movieName = input.movieName.trim();
  const description = input.description.trim();
  const visualStyle = (input.visualStyle || 'Cinematic Dramatic').trim();

  const prompt = `Create an original, copyright-safe vertical 2:3 cinematic poster art-direction brief for a title named "${movieName}".
Story/concept notes: "${description || 'Feature film drama'}"
Preferred visual style: "${visualStyle}"

Do NOT reference or copy any copyrighted official film poster artwork. Describe original lighting, focal silhouette/composition, typography mood, and color hex codes.
Return ONLY valid JSON matching:
{
  "conceptSummary": "2 sentences describing the original poster scene.",
  "focalComposition": "Specific framing and foreground/background composition for 2:3 vertical poster.",
  "colorPalette": ["#0B0C14", "#E50935", "#F5B041"],
  "typographyDirection": "Title placement and font treatment recommendation.",
  "lightingAndMood": "Atmosphere and lighting setup."
}`;

  const response = await ai.models.generateContent({
    model: GEMINI_TEXT_MODEL,
    contents: prompt
  });

  const parsed = parseJsonFromGeminiText<Record<string, any>>(response.text);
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

export async function generateResearchPostWithGemini(input: {
  topicOrMovie: string;
  focusAngle?: string;
}): Promise<GeneratedResearchPostResult> {
  const ai = getGeminiClient();
  const topic = input.topicOrMovie.trim();
  const angleNote = input.focusAngle?.trim()
    ? ` Editorial angle: ${input.focusAngle.trim()}.`
    : '';

  const prompt = `You are a film & entertainment researcher writing an original editorial research article for CINEVERSE.
Use Google Search to gather verified facts about "${topic}".${angleNote}

STRICT RULES:
- Rely on verified facts from search results only.
- NEVER invent box office figures, release dates, awards, actor names, or source URLs.
- If a sub-detail (such as budget, exact box office, or release date) cannot be verified, explicitly mark that detail as unavailable in "unavailableNotes" rather than guessing.
- Write engaging, original prose suitable for a movie editorial blog/guide.

Return ONLY a valid JSON object matching this exact schema:
{
  "seoTitle": "Compelling SEO headline (50-65 chars)",
  "introduction": "Engaging 1-2 paragraph opening hook.",
  "movieInfo": "Concise verified fact-sheet paragraph (release year, language, format, genre, runtime/episodes, creator/director).",
  "storyOverview": "Clear, spoiler-safe overview of the premise and central themes.",
  "castAndProduction": "Verified cast highlights, director, music/cinematography, and production background.",
  "interestingFacts": [
    "Verified fact 1",
    "Verified fact 2",
    "Verified fact 3"
  ],
  "conclusion": "Closing editorial takeaway for viewers.",
  "seoDescription": "135-155 character SEO meta description.",
  "keywords": ["keyword 1", "keyword 2", "keyword 3"],
  "unavailableNotes": ["List any specific unverified details marked unavailable, or leave empty"]
}`;

  const response = await ai.models.generateContent({
    model: GEMINI_TEXT_MODEL,
    contents: prompt,
    config: {
      tools: [{ googleSearch: {} }]
    }
  });

  const parsed = parseJsonFromGeminiText<Record<string, any>>(response.text);
  const sources = extractGroundingSources(response);

  return {
    topic,
    seoTitle: cleanNullableString(parsed.seoTitle) || `${topic}: Complete Overview, Cast & Facts`,
    introduction: cleanNullableString(parsed.introduction) || 'Editorial introduction unavailable.',
    movieInfo: cleanNullableString(parsed.movieInfo) || 'Verified fact summary unavailable.',
    storyOverview: cleanNullableString(parsed.storyOverview) || 'Verified story overview unavailable.',
    castAndProduction: cleanNullableString(parsed.castAndProduction) || 'Verified cast and production credits unavailable.',
    interestingFacts: Array.isArray(parsed.interestingFacts)
      ? parsed.interestingFacts.filter((f): f is string => typeof f === 'string' && f.trim().length > 0).slice(0, 8)
      : [],
    conclusion: cleanNullableString(parsed.conclusion) || 'Explore more curated cinema insights on CINEVERSE.',
    seoDescription:
      cleanNullableString(parsed.seoDescription) ||
      `Read verified facts, cast highlights, and story overview for ${topic} on CINEVERSE.`,
    keywords: Array.isArray(parsed.keywords)
      ? parsed.keywords.filter((k): k is string => typeof k === 'string' && k.trim().length > 0).slice(0, 14)
      : [],
    unavailableNotes: Array.isArray(parsed.unavailableNotes)
      ? parsed.unavailableNotes.filter((n): n is string => typeof n === 'string' && n.trim().length > 0).slice(0, 8)
      : [],
    sources
  };
}
