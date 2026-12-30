export type ContentType = 'movie' | 'tv';

export interface CastMember {
  name: string;
  role: string;
  avatar: string;
}

export interface Review {
  id: string;
  author: string;
  rating: number;
  comment: string;
  date: string;
  avatar: string;
}

export interface Episode {
  episodeNumber: number;
  title: string;
  duration: string;
  synopsis: string;
  thumbnail: string;
  thumbnailPublicId?: string;
  streamUrl?: string;
  originalStreamUrl?: string;
  externalFileId?: string;
  airDate?: string;
}

export interface Season {
  seasonNumber: number;
  title: string;
  episodes: Episode[];
  overview?: string;
  posterPath?: string;
}

export interface MovieItem {
  id: string;
  title: string;
  type: ContentType;
  genres: string[];
  releaseYear: number;
  rating: string; // e.g. "PG-13", "R", "TV-MA"
  imdbRating: number; // e.g. 8.9
  matchScore: number; // e.g. 98
  duration: string; // e.g. "2h 35m" or "3 Seasons"
  synopsis: string;
  posterUrl: string;
  posterPublicId?: string;
  backdropUrl: string;
  backdropPublicId?: string;
  heroBannerUrl?: string;
  heroBannerPublicId?: string;
  cast: CastMember[];
  director: string;
  reviews: Review[];
  seasons?: Season[]; // For TV series
  trending?: boolean;
  featured?: boolean;
  heroFeatured?: boolean;
  streamUrl?: string;
  originalStreamUrl?: string;
  externalFileId?: string;
  language?: string;
  popularity?: number;
  slug?: string;
  status?: 'published' | 'draft' | 'archived';
  trailerUrl?: string;
  videoSources?: string[];
  releaseDate?: string;
  runtime?: string;
  createdAt?: string;
  updatedAt?: string;
  publishingStatus?: 'published' | 'draft' | 'archived';
  tagline?: string;
  voteCount?: number;
  originalLanguage?: string;

  // Worldwide Cinema & Open Data Source fields
  countryOfOrigin?: string; // ISO 2-letter code e.g. 'FR', 'JP', 'KR', 'PK', 'IN', 'US'
  productionCountries?: string[];
  originalTitle?: string; // Authentic local title (e.g. "기생충", "Les Misérables", "千と千尋の神隠し")
  filmIndustry?: string; // e.g. "French Cinema", "Anime / Japanese Cinema", "K-Drama"
  isPublicDomain?: boolean;
  dataSource?: {
    provider: 'streamx' | 'wikidata' | 'tvmaze' | 'archive_org' | 'curated' | 'admin' | string;
    sourceId?: string;
    license?: string;
    attribution?: string;
    permalink?: string;
  };
  imdbId?: string;

  // Search indexing metadata (populated automatically on save/sync)
  aliases?: string[];
  titleLower?: string;
  searchKeywords?: string[];

  // Non-sensitive public streaming status flags (actual URLs stored separately in streamingConfigs)
  hasStreamingSource?: boolean;
  streamingMode?: 'direct' | 'embed' | 'terabox_share' | 'external_share';
  streamingEpisodeKeys?: string[];

  // Optional monetization mirror for instant UI badges & Firestore streamingConfigs lock
  accessTier?: 'free' | 'standard' | 'premium' | 'admin_only';
  hasQualityLocks?: boolean;

  // Format classification & SEO overrides
  contentFormat?: 'movie' | 'tv_series' | 'web_series';
  seoTitle?: string;
  seoDescription?: string;
  seoKeywords?: string[];

  // Unreleased movie notification & automatic availability tracking
  releaseStatus?: 'available' | 'unreleased';
  releaseEventId?: string;
  releasedAt?: string;
}

export type StreamType =
  | 'mp4'
  | 'webm'
  | 'hls'
  | 'dash'
  | 'embed'
  | 'terabox_share'
  | 'external_share'
  | 'unsupported';

export interface QualitySource {
  label: string;
  url: string;
  enabled?: boolean;
}

export interface SubtitleTrack {
  id: string;
  language: string; // e.g. 'en', 'es', 'fr'
  label: string;    // e.g. 'English (CC)'
  format: 'vtt' | 'srt';
  url?: string;
  content?: string; // Inline SRT/VTT text if uploaded directly
}

export interface EpisodeStreamingConfig {
  seasonNumber: number;
  episodeNumber: number;
  providerName: string;
  streamUrl: string;
  originalStreamUrl?: string;
  externalFileId?: string;
  streamType: StreamType;
  embedUrl?: string;
  backupStreamUrl?: string;
  backupStreamType?: StreamType;
  backupProviderName?: string;
  primaryQualityLabel?: string;
  qualities: QualitySource[];
  subtitles: SubtitleTrack[];
  updatedAt?: string;
}

export interface StreamingConfig {
  id: string; // matches MovieItem.id
  movieId: string;
  contentType: ContentType;
  providerName: string;
  streamUrl: string;
  originalStreamUrl?: string;
  externalFileId?: string;
  streamType: StreamType;
  embedUrl?: string;
  backupStreamUrl?: string;
  backupStreamType?: StreamType;
  backupProviderName?: string;
  primaryQualityLabel?: string;
  qualities: QualitySource[];
  subtitles: SubtitleTrack[];
  episodes?: Record<string, EpisodeStreamingConfig>; // key: s{seasonNumber}_e{episodeNumber}
  enabled: boolean;
  updatedAt: string;
  updatedBy?: string;
}

export interface AdminUser {
  id: string;
  name: string;
  email: string;
  avatar: string;
  role: 'admin' | 'editor' | 'member';
  createdAt?: string;
  updatedAt?: string;
}

export interface ContentCategory {
  id: string;
  name: string;
  slug: string;
  description?: string;
}
