export interface CountryDefinition {
  code: string; // ISO 3166-1 alpha-2, uppercase (e.g. 'PK', 'IN', 'FR', 'KR', 'JP', 'US')
  slug: string; // URL slug (e.g. 'pakistan', 'india', 'france', 'south-korea', 'japan')
  name: string; // English name (e.g. 'South Korea')
  nativeName: string; // Native name (e.g. '대한민국')
  flagEmoji: string; // Emoji flag (e.g. '🇰🇷')
  filmIndustry: string; // Industry title (e.g. 'K-Drama & Korean Cinema')
  industryAliases: string[]; // e.g. ['Hallyu', 'Chungmuro', 'K-Drama']
  primaryLanguage: string; // e.g. 'Korean'
  primaryLanguageNative: string; // e.g. '한국어'
  primaryLanguageCode: string; // e.g. 'ko'
  supportedLanguages: string[]; // e.g. ['Korean', 'English']
  region: 'Asia' | 'Europe' | 'Americas' | 'Middle East' | 'Africa' | 'Oceania';
  tagline: string; // Short tagline for hero
  description: string; // Rich cinematic overview
  keyGenres: string[];
  prominentDirectors?: string[];
  prominentCast?: string[];
  bannerUrl?: string;
  badgeText?: string;
  enabled: boolean;
  featuredOnHome: boolean;
  priorityOrder: number;
}

export interface CountryCatalogStats {
  totalTitles: number;
  moviesCount: number;
  seriesCount: number;
  publicDomainCount: number;
  playableCount: number;
}

export type WorldwideRegion = 'Asia' | 'Europe' | 'Americas' | 'Middle East' | 'Africa' | 'Oceania';
