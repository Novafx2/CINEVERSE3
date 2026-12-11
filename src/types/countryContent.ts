export type CountryCategory =
  | 'drama'
  | 'news'
  | 'live_news'
  | 'playlist'
  | 'episode';

export type CountryItemStatus = 'published' | 'pending' | 'rejected';

export interface CountryContentItem {
  id: string;
  countryCode: string; // ISO 2-letter uppercase, e.g. 'PK', 'IN', 'KR', 'JP', 'TR', 'FR', 'US', 'GB'
  category: 'drama' | 'news' | 'live_news' | 'playlist' | 'episode';
  title: string;
  originalTitle?: string;
  description: string;
  thumbnailUrl: string;
  thumbnailPublicId?: string;
  streamUrl?: string; // Direct video stream, YouTube watch/embed URL, or trailer link
  sourceUrl?: string; // External source link or publication URL
  sourceName?: string; // e.g. 'Geo News Entertainment', 'Soompi', 'Bollywood Hungama'
  status: CountryItemStatus; // 'published' | 'pending' | 'rejected'
  isAutomated?: boolean;
  autoSourceId?: string;
  publishedAt: string; // ISO date string
  rating?: number; // e.g. 8.9
  episodeNumber?: number;
  seasonNumber?: number;
  seriesTitle?: string; // e.g. 'Kabhi Main Kabhi Tum'
  duration?: string; // e.g. '42m' or '12 Episodes'
  playlistVideoCount?: number;
  tags?: string[];
  createdAt: string;
  updatedAt: string;
}

export interface CountryTopicItem {
  id: string;
  countryCode: string;
  topic: string; // e.g. '#KabhiMainKabhiTum'
  volume: string; // e.g. '340K posts'
  category: string; // e.g. 'Dramas', 'Box Office', 'Stars', 'Music'
  trendDirection: 'up' | 'stable' | 'down';
  updatedAt: string;
}

export interface CountryFeedSource {
  id: string;
  countryCode: string;
  name: string; // e.g. 'Dawn Images Entertainment Feed'
  type: 'rss' | 'api' | 'youtube_playlist';
  feedUrl: string;
  category: 'news' | 'drama' | 'playlist' | 'episode';
  enabled: boolean;
  autoApprove: boolean; // if true, ingested content is published immediately; otherwise pending
  refreshIntervalMinutes: number;
  lastSyncAt?: string;
  itemCount?: number;
  createdAt: string;
}
