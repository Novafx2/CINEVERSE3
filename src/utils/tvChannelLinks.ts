import { TvChannel } from '../types/tvChannel';

export interface TvChannelDestination {
  kind: 'youtube_embed' | 'hls_or_video' | 'external_channel' | 'missing';
  canEmbedInApp: boolean;
  embedUrl?: string;
  directStreamType?: 'hls' | 'mp4';
  primaryExternalUrl?: string;
  youtubeChannelUrl?: string;
  youtubeLiveUrl?: string;
}

export function isSafeHttpUrl(raw?: string): boolean {
  if (!raw || typeof raw !== 'string') return false;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 2048) return false;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function sanitizeHttpUrl(raw?: string): string | undefined {
  if (!isSafeHttpUrl(raw)) return undefined;
  return raw!.trim();
}

export function extractYouTubeVideoId(rawUrl?: string): string | null {
  if (!isSafeHttpUrl(rawUrl)) return null;
  try {
    const parsed = new URL(rawUrl!.trim());
    const host = parsed.hostname.replace(/^www\./i, '').toLowerCase();

    if (host === 'youtu.be') {
      const seg = parsed.pathname.split('/').filter(Boolean)[0];
      return seg && /^[a-zA-Z0-9_-]{6,20}$/.test(seg) ? seg : null;
    }

    if (
      host === 'youtube.com' ||
      host === 'm.youtube.com' ||
      host === 'youtube-nocookie.com'
    ) {
      const v = parsed.searchParams.get('v');
      if (v && /^[a-zA-Z0-9_-]{6,20}$/.test(v)) return v;

      const parts = parsed.pathname.split('/').filter(Boolean);
      if (
        parts.length >= 2 &&
        (parts[0] === 'embed' || parts[0] === 'live' || parts[0] === 'shorts') &&
        parts[1] !== 'live_stream' &&
        /^[a-zA-Z0-9_-]{6,20}$/.test(parts[1])
      ) {
        return parts[1];
      }
    }
  } catch {
    return null;
  }
  return null;
}

export function extractYouTubeChannelId(rawUrl?: string): string | null {
  if (!isSafeHttpUrl(rawUrl)) return null;
  try {
    const parsed = new URL(rawUrl!.trim());
    const host = parsed.hostname.replace(/^www\./i, '').toLowerCase();
    if (
      host !== 'youtube.com' &&
      host !== 'm.youtube.com' &&
      host !== 'youtube-nocookie.com'
    ) {
      return null;
    }

    const qChannel = parsed.searchParams.get('channel');
    if (qChannel && /^UC[a-zA-Z0-9_-]{16,32}$/.test(qChannel)) {
      return qChannel;
    }

    const parts = parsed.pathname.split('/').filter(Boolean);
    if (parts.length >= 2 && parts[0] === 'channel' && /^UC[a-zA-Z0-9_-]{16,32}$/.test(parts[1])) {
      return parts[1];
    }
  } catch {
    return null;
  }
  return null;
}

export function isYouTubeHostUrl(rawUrl?: string): boolean {
  if (!isSafeHttpUrl(rawUrl)) return false;
  try {
    const host = new URL(rawUrl!.trim()).hostname.replace(/^www\./i, '').toLowerCase();
    return (
      host === 'youtube.com' ||
      host === 'm.youtube.com' ||
      host === 'youtu.be' ||
      host === 'youtube-nocookie.com'
    );
  } catch {
    return false;
  }
}

export function toYouTubeEmbedUrl(rawUrl?: string): string | undefined {
  if (!isSafeHttpUrl(rawUrl)) return undefined;
  const videoId = extractYouTubeVideoId(rawUrl);
  if (videoId) {
    return `https://www.youtube-nocookie.com/embed/${videoId}?autoplay=1&rel=0`;
  }

  try {
    const parsed = new URL(rawUrl!.trim());
    const channelId = extractYouTubeChannelId(rawUrl);
    const isChannelLive =
      parsed.pathname.toLowerCase().endsWith('/live') ||
      parsed.pathname.toLowerCase().includes('/embed/live_stream');

    if (channelId && isChannelLive) {
      return `https://www.youtube.com/embed/live_stream?channel=${encodeURIComponent(channelId)}&autoplay=1`;
    }
  } catch {
    return undefined;
  }

  return undefined;
}

export function isDirectHlsOrVideoUrl(rawUrl?: string): 'hls' | 'mp4' | null {
  if (!isSafeHttpUrl(rawUrl)) return null;
  try {
    const pathname = new URL(rawUrl!.trim()).pathname.toLowerCase();
    if (pathname.endsWith('.m3u8')) return 'hls';
    if (pathname.endsWith('.mp4') || pathname.endsWith('.webm')) return 'mp4';
  } catch {
    return null;
  }
  return null;
}

export function resolveTvChannelDestination(
  channel: Pick<TvChannel, 'youtubeChannelUrl' | 'youtubeLiveUrl' | 'liveVerified'>
): TvChannelDestination {
  const safeLiveUrl = sanitizeHttpUrl(channel.youtubeLiveUrl);
  const safeChannelUrl = sanitizeHttpUrl(channel.youtubeChannelUrl);

  const liveEmbed = toYouTubeEmbedUrl(safeLiveUrl);
  if (liveEmbed) {
    return {
      kind: 'youtube_embed',
      canEmbedInApp: true,
      embedUrl: liveEmbed,
      primaryExternalUrl: safeLiveUrl || safeChannelUrl,
      youtubeChannelUrl: safeChannelUrl,
      youtubeLiveUrl: safeLiveUrl
    };
  }

  const directLiveType = isDirectHlsOrVideoUrl(safeLiveUrl);
  if (directLiveType && safeLiveUrl) {
    return {
      kind: 'hls_or_video',
      canEmbedInApp: true,
      embedUrl: safeLiveUrl,
      directStreamType: directLiveType,
      primaryExternalUrl: safeChannelUrl || safeLiveUrl,
      youtubeChannelUrl: safeChannelUrl,
      youtubeLiveUrl: safeLiveUrl
    };
  }

  const channelEmbed = toYouTubeEmbedUrl(safeChannelUrl);
  if (channelEmbed) {
    return {
      kind: 'youtube_embed',
      canEmbedInApp: true,
      embedUrl: channelEmbed,
      primaryExternalUrl: safeLiveUrl || safeChannelUrl,
      youtubeChannelUrl: safeChannelUrl,
      youtubeLiveUrl: safeLiveUrl
    };
  }

  const fallbackUrl = safeLiveUrl || safeChannelUrl;
  if (fallbackUrl) {
    return {
      kind: 'external_channel',
      canEmbedInApp: false,
      primaryExternalUrl: fallbackUrl,
      youtubeChannelUrl: safeChannelUrl,
      youtubeLiveUrl: safeLiveUrl
    };
  }

  return {
    kind: 'missing',
    canEmbedInApp: false
  };
}

export function slugifyCountryName(value: string): string {
  return value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);
}
