import { WebFontFormat } from '../utils/heroFonts';

export const HERO_BANNER_LANGUAGES = [
  'Hindi',
  'Urdu',
  'English',
  'Korean',
  'Japanese',
  'Chinese',
  'Arabic',
  'Spanish',
  'French',
  'Turkish',
  'Bengali',
  'Tamil',
  'Telugu',
  'Malayalam',
  'Punjabi',
  'Mandarin',
  'Cantonese',
  'German',
  'Italian',
  'Portuguese',
  'Russian',
  'Persian',
  'Thai',
  'Indonesian',
  'Marathi',
  'Gujarati',
  'Other'
] as const;

export const ISO_HERO_LANGUAGE_MAP: Record<string, string> = {
  en: 'English',
  hi: 'Hindi',
  ur: 'Urdu',
  ko: 'Korean',
  ja: 'Japanese',
  zh: 'Chinese',
  ar: 'Arabic',
  es: 'Spanish',
  fr: 'French',
  tr: 'Turkish',
  bn: 'Bengali',
  ta: 'Tamil',
  te: 'Telugu',
  ml: 'Malayalam',
  pa: 'Punjabi',
  de: 'German',
  it: 'Italian',
  pt: 'Portuguese',
  ru: 'Russian',
  fa: 'Persian',
  th: 'Thai',
  id: 'Indonesian',
  mr: 'Marathi',
  gu: 'Gujarati'
};

export interface HeroBannerMigrationState {
  managed: boolean;
  migratedMovieIds: string[];
  dismissedMovieIds: string[];
  updatedAt: string;
}

export interface HeroBannerRecord {
  id: string;
  title: string;
  language: string;
  description?: string;
  releaseYear?: number;
  imdbRating?: number;
  ageRating?: string;
  runtimeDisplay?: string;
  genres: string[];
  genreText: string;
  heroBannerUrl: string;
  heroBannerPublicId?: string;
  posterUrl?: string;
  backdropUrl?: string;
  watchUrl?: string;
  moreInfoUrl?: string;
  sourceMovieId?: string;
  contentType?: 'movie' | 'tv';
  fontId?: string;
  fontFamily?: string;
  fontLabel?: string;
  customFontUrl?: string;
  customFontFormat?: WebFontFormat;
  status: 'published' | 'draft';
  linkedMovieId?: string;
  order: number;
  createdAt: string;
  updatedAt: string;
}

export function parseGenreText(raw: string): string[] {
  return raw
    .split(',')
    .map((part) => part.trim())
    .filter(Boolean);
}

export function sanitizeHeroRuntimeText(runtime?: string, duration?: string): string {
  const candidates = [runtime, duration];
  for (const candidate of candidates) {
    const value = (candidate || '').trim();
    if (value && !/^feature\s*film$/i.test(value)) {
      return value;
    }
  }
  return '';
}

export function resolveLanguageLabel(language?: string, originalLanguage?: string): string {
  const explicit = (language || '').trim();
  if (explicit) return explicit;
  const orig = (originalLanguage || '').trim();
  if (!orig) return '';
  return ISO_HERO_LANGUAGE_MAP[orig.toLowerCase()] || orig;
}
