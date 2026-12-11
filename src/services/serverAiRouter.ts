import {
  generateMovieDetailsWithGemini,
  generatePosterBriefWithGemini,
  generateResearchPostWithGemini,
  type GeneratedMovieDetailsResult,
  type GeneratedPosterBriefResult,
  type GeneratedResearchPostResult
} from './serverGeminiAssistant';
import {
  generateMovieDetailsWithGroq,
  generatePosterBriefWithGroq,
  generateResearchPostWithGroq,
  getGroqConfig
} from './serverGroqAssistant';
import { getCloudflarePosterStatus } from './serverCloudflarePoster';

export function isGeminiConfigured(): boolean {
  const rawKey = (process.env.GEMINI_API_KEY || '').trim();
  return Boolean(rawKey && rawKey !== 'MY_GEMINI_API_KEY');
}

export interface ServerAssistantCapabilities {
  groqConfigured: boolean;
  geminiConfigured: boolean;
  textProvider: 'groq' | 'gemini' | 'none';
  textModel: string;
  posterGeneration: {
    available: boolean;
    provider: 'cloudflare';
    model: string;
    requiresPaidKey: boolean;
    reason: string;
  };
}

export function getServerAssistantCapabilities(): ServerAssistantCapabilities {
  const groq = getGroqConfig();
  const geminiConfigured = isGeminiConfigured();
  const cfStatus = getCloudflarePosterStatus();

  const textProvider: 'groq' | 'gemini' | 'none' = groq.configured
    ? 'groq'
    : geminiConfigured
      ? 'gemini'
      : 'none';

  const textModel = groq.configured ? groq.model : 'gemini-4-hydrogen';

  return {
    groqConfigured: groq.configured,
    geminiConfigured,
    textProvider,
    textModel,
    posterGeneration: {
      available: cfStatus.configured,
      provider: 'cloudflare',
      model: cfStatus.model,
      requiresPaidKey: false,
      reason: cfStatus.configured
        ? `Cloudflare Workers AI (${cfStatus.model}) connected with Cloudinary auto-upload.`
        : 'Configure CLOUDFLARE_ACCOUNT_ID and CLOUDFLARE_API_TOKEN in server environment variables to enable AI poster rendering.'
    }
  };
}

function createMissingProviderError(): Error & { statusCode: number; code: string } {
  const err = new Error(
    'No AI text provider is configured on the server. Set GROQ_API_KEY (recommended) or GEMINI_API_KEY in server / Netlify environment variables.'
  ) as Error & { statusCode: number; code: string };
  err.statusCode = 503;
  err.code = 'AI_NOT_CONFIGURED';
  return err;
}

export async function generateMovieDetailsSmart(input: {
  query: string;
  contentType?: 'movie' | 'tv' | 'web_series';
  languageHint?: string;
}): Promise<GeneratedMovieDetailsResult> {
  const groq = getGroqConfig();
  if (groq.configured) {
    return generateMovieDetailsWithGroq(input);
  }
  if (isGeminiConfigured()) {
    return generateMovieDetailsWithGemini(input);
  }
  throw createMissingProviderError();
}

export async function generatePosterBriefSmart(input: {
  movieName: string;
  description: string;
  visualStyle?: string;
}): Promise<GeneratedPosterBriefResult> {
  const groq = getGroqConfig();
  if (groq.configured) {
    return generatePosterBriefWithGroq(input);
  }
  if (isGeminiConfigured()) {
    return generatePosterBriefWithGemini(input);
  }
  throw createMissingProviderError();
}

export async function generateResearchPostSmart(input: {
  topicOrMovie: string;
  focusAngle?: string;
}): Promise<GeneratedResearchPostResult> {
  const groq = getGroqConfig();
  if (groq.configured) {
    return generateResearchPostWithGroq(input);
  }
  if (isGeminiConfigured()) {
    return generateResearchPostWithGemini(input);
  }
  throw createMissingProviderError();
}
