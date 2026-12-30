import { getMovieCanonicalPath } from '../data/seoKeywords';
import { MovieItem } from '../types/movie';
import { TvChannel, TvCountry } from '../types/tvChannel';
import { CountryContentItem } from '../types/countryContent';

export type PushContentType =
  | 'movie'
  | 'tv'
  | 'episode'
  | 'tv_channel'
  | 'news'
  | 'announcement';

export type NotificationCategory =
  | 'movies'
  | 'tv'
  | 'web-series'
  | 'episodes'
  | 'tv-channels'
  | 'news'
  | 'announcements';

export const DEFAULT_NOTIFICATION_TOPICS: NotificationCategory[] = [
  'movies',
  'tv',
  'web-series',
  'episodes',
  'tv-channels',
  'news',
  'announcements'
];

export const NOTIFICATION_TOPIC_LABELS: readonly {
  id: NotificationCategory;
  label: string;
}[] = [
  { id: 'movies', label: 'Movies' },
  { id: 'tv', label: 'TV Series' },
  { id: 'web-series', label: 'Web Series' },
  { id: 'episodes', label: 'Episodes' },
  { id: 'tv-channels', label: 'TV Channels' },
  { id: 'news', label: 'Entertainment News' },
  { id: 'announcements', label: 'Announcements' }
] as const;

export interface SmartNotificationPayload {
  title: string;
  message: string;
  contentType: PushContentType;
  topic: NotificationCategory;
  movieId?: string;
  url: string;
  posterUrl?: string;
  dedupKey?: string;
}

interface ThemeMatch {
  emojis: string;
  taglinePrefix: string;
}

function matchGenreOrTheme(
  contentType: PushContentType,
  genres: string[] = [],
  titleText = '',
  synopsisText = ''
): ThemeMatch {
  if (contentType === 'tv_channel') {
    return { emojis: '📺 📡', taglinePrefix: 'Live TV channel now streaming' };
  }
  if (contentType === 'news') {
    return { emojis: '📰 🚨', taglinePrefix: 'Entertainment update' };
  }
  if (contentType === 'announcement') {
    return { emojis: '🔔 ✨', taglinePrefix: 'New announcement on Cinverse Movies' };
  }

  const normalizedGenres = genres.map((g) => g.trim().toLowerCase()).filter(Boolean);
  const combinedText = `${normalizedGenres.join(' ')} ${titleText.toLowerCase()} ${synopsisText.toLowerCase()}`;

  const hasGenre = (keywords: string[]) =>
    normalizedGenres.some((g) => keywords.some((k) => g.includes(k)));
  const hasKeyword = (keywords: string[]) =>
    keywords.some((k) => combinedText.includes(k));

  if (hasGenre(['horror']) || (!normalizedGenres.length && hasKeyword(['horror', 'haunted', 'demon', 'ghost', 'zombie']))) {
    return { emojis: '👻 💀 🩸', taglinePrefix: 'Spine-chilling horror release' };
  }
  if (hasGenre(['animation', 'anime', 'family']) || (!normalizedGenres.length && hasKeyword(['animated', 'animation', 'cartoon', 'anime']))) {
    return { emojis: '🧸 ✨ 🎨', taglinePrefix: 'Fresh animated feature' };
  }
  if (hasGenre(['thriller', 'mystery']) || (!normalizedGenres.length && hasKeyword(['thriller', 'suspense', 'murder mystery']))) {
    return { emojis: '🔪 😱 🎭', taglinePrefix: 'Edge-of-your-seat thriller' };
  }
  if (hasGenre(['romance']) || (!normalizedGenres.length && hasKeyword(['romance', 'romantic', 'love story']))) {
    return { emojis: '❤️ 🌹 💕', taglinePrefix: 'Heartfelt romance release' };
  }
  if (hasGenre(['comedy']) || (!normalizedGenres.length && hasKeyword(['comedy', 'hilarious', 'sitcom']))) {
    return { emojis: '😂 🍿', taglinePrefix: 'Laugh-out-loud comedy' };
  }
  if (hasGenre(['action', 'adventure']) || (!normalizedGenres.length && hasKeyword(['action', 'mission', 'heist', 'battle']))) {
    return { emojis: '🔥 💥 🎬', taglinePrefix: 'High-octane action premiere' };
  }
  if (hasGenre(['sci-fi', 'fantasy'])) {
    return { emojis: '🚀 ✨ 🎬', taglinePrefix: 'Sci-fi & fantasy premiere' };
  }
  if (hasGenre(['crime'])) {
    return { emojis: '🕵️ 🚨 🎬', taglinePrefix: 'Gripping crime release' };
  }
  if (hasGenre(['documentary'])) {
    return { emojis: '🎥 🌍', taglinePrefix: 'Featured documentary' };
  }
  if (hasGenre(['drama'])) {
    return { emojis: '🎭 🎬', taglinePrefix: 'Acclaimed drama premiere' };
  }

  if (contentType === 'episode') {
    return { emojis: '📺 ✨', taglinePrefix: 'New episode just dropped' };
  }
  if (contentType === 'tv') {
    return { emojis: '📺 🎬', taglinePrefix: 'Now streaming series' };
  }
  return { emojis: '🎬 ✨', taglinePrefix: 'Now streaming' };
}

export function resolveTopicForContentType(
  contentType: PushContentType,
  isWebSeries = false
): NotificationCategory {
  switch (contentType) {
    case 'tv':
      return isWebSeries ? 'web-series' : 'tv';
    case 'episode':
      return 'episodes';
    case 'tv_channel':
      return 'tv-channels';
    case 'news':
      return 'news';
    case 'announcement':
      return 'announcements';
    default:
      return 'movies';
  }
}

function trimShortDescription(text: string | undefined, maxLen = 115): string {
  const clean = (text || '').replace(/\s+/g, ' ').trim();
  if (!clean) return '';
  if (clean.length <= maxLen) return clean;
  return `${clean.slice(0, maxLen - 1).trimEnd()}…`;
}

export function buildMovieOrSeriesNotification(
  item: MovieItem,
  contentType: 'movie' | 'tv' | 'episode' = item.type === 'tv' ? 'tv' : 'movie'
): SmartNotificationPayload {
  const theme = matchGenreOrTheme(
    contentType,
    item.genres || [],
    item.title,
    item.synopsis
  );
  const yearTag = item.releaseYear ? ` (${item.releaseYear})` : '';
  const genreLabel = (item.genres || []).slice(0, 2).join(' · ');
  const isWebSeries =
    item.contentFormat === 'web_series' ||
    (item.genres || []).some((g) => g.toLowerCase().includes('web series'));

  let title = '';
  if (contentType === 'episode') {
    title = `${theme.emojis} New Episode: ${item.title}`;
  } else if (contentType === 'tv') {
    title = `${theme.emojis} ${item.title}${yearTag} — New ${isWebSeries ? 'Web Series' : 'TV Series'}`;
  } else {
    title = `${theme.emojis} ${item.title}${yearTag}`;
  }

  const shortSynopsis = trimShortDescription(item.synopsis, 110);
  const message = shortSynopsis
    ? `${theme.taglinePrefix}${genreLabel ? ` (${genreLabel})` : ''}. ${shortSynopsis}`
    : `${theme.taglinePrefix}${genreLabel ? ` • ${genreLabel}` : ''}. Watch now on Cinverse Movies!`;

  return {
    title: title.slice(0, 140),
    message: message.slice(0, 320),
    contentType,
    topic: resolveTopicForContentType(contentType, isWebSeries),
    movieId: item.id,
    url: getMovieCanonicalPath(item),
    posterUrl: item.posterUrl || item.backdropUrl || '',
    dedupKey: `auto_${contentType}_${item.id}`
  };
}

export function buildTvChannelNotification(
  channel: TvChannel,
  country?: TvCountry
): SmartNotificationPayload {
  const countryLabel = country?.name ? `${country.name} ` : '';
  const categoryPart = channel.category ? ` (${channel.category})` : '';
  const title = `📺 📡 Live TV Added: ${channel.name}${categoryPart}`;
  const shortDesc = trimShortDescription(channel.description, 110);
  const message = shortDesc
    ? `${countryLabel}TV channel now live on Cinverse Movies — ${shortDesc}`
    : `Watch ${countryLabel}${channel.name} live stream and broadcasts on Cinverse Movies.`;

  return {
    title: title.slice(0, 140),
    message: message.slice(0, 320),
    contentType: 'tv_channel',
    topic: 'tv-channels',
    movieId: channel.id,
    url: country?.slug ? `/country/${country.slug}` : '/world-cinema/tv-channels',
    posterUrl: channel.logoUrl || country?.flagUrl || '',
    dedupKey: `auto_tv_channel_${channel.id}`
  };
}

export function buildCountryContentNotification(
  item: CountryContentItem,
  countrySlug: string,
  countryName: string
): SmartNotificationPayload {
  const isNews = item.category === 'live_news';
  const contentType: PushContentType = isNews ? 'news' : 'tv';
  const emojis = isNews ? '📰 🚨' : '📺 🎬';
  const label = isNews ? `${countryName} Entertainment News` : `${countryName} Drama Update`;
  const shortDesc = trimShortDescription(item.description, 115);

  return {
    title: `${emojis} ${item.title}`.slice(0, 140),
    message: (shortDesc ? `${label}: ${shortDesc}` : `${label} — Read and watch now on Cinverse Movies.`).slice(0, 320),
    contentType,
    topic: isNews ? 'news' : 'tv',
    movieId: item.id,
    url: `/country/${countrySlug}`,
    posterUrl: item.thumbnailUrl || '',
    dedupKey: `auto_country_${item.id}`
  };
}

export function buildManualNotificationTemplate(
  contentType: PushContentType,
  subject = ''
): { title: string; message: string; url: string } {
  const cleanSubject = subject.trim();
  switch (contentType) {
    case 'tv_channel':
      return {
        title: `📺 📡 ${cleanSubject || 'New Live TV Channel Now Streaming!'}`,
        message: 'Tune in to newly added international live TV broadcasts on Cinverse Movies.',
        url: '/world-cinema/tv-channels'
      };
    case 'news':
      return {
        title: `📰 🚨 ${cleanSubject || 'Breaking Entertainment News Update!'}`,
        message: 'Catch the latest cinema updates, releases, and entertainment headlines on Cinverse Movies.',
        url: '/trending'
      };
    case 'announcement':
      return {
        title: `🔔 ✨ ${cleanSubject || 'Important Cinverse Movies Announcement!'}`,
        message: 'Check out the latest platform updates, featured collections, and new arrivals on Cinverse Movies.',
        url: '/'
      };
    case 'tv':
      return {
        title: `📺 🎬 ${cleanSubject || 'New TV Series Added on Cinverse Movies!'}`,
        message: 'Binge the latest TV series & web series episodes streaming now on Cinverse Movies.',
        url: '/tv-series'
      };
    case 'episode':
      return {
        title: `📺 ✨ ${cleanSubject || 'New Episode Dropped on Cinverse Movies!'}`,
        message: 'A brand-new episode is ready to watch now on Cinverse Movies.',
        url: '/tv-series'
      };
    default:
      return {
        title: `🔥 💥 🎬 ${cleanSubject || 'New Movie Added on Cinverse Movies!'}`,
        message: 'Stream the latest blockbuster arrival now on Cinverse Movies.',
        url: '/movies'
      };
  }
}
