export interface TvCountry {
  id: string;
  name: string;
  slug: string;
  countryCode?: string;
  subtitle?: string;
  flagUrl?: string;
  flagPublicId?: string;
  order: number;
  enabled: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface TvChannel {
  id: string;
  countryId: string;
  name: string;
  description: string;
  category?: string;
  logoUrl?: string;
  logoPublicId?: string;
  youtubeChannelUrl: string;
  youtubeLiveUrl?: string;
  liveVerified: boolean;
  liveCheckNote?: string;
  lastVerifiedAt?: string;
  order: number;
  enabled: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface LiveVerificationResult {
  verifiedLive: boolean;
  status: 'live' | 'not_live' | 'unverifiable' | 'invalid';
  embedUrl?: string;
  normalizedUrl?: string;
  reason: string;
  checkedAt: string;
}
