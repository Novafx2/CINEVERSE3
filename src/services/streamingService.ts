import { doc, getDoc, setDoc, deleteDoc } from 'firebase/firestore';
import { db, auth } from '../lib/firebase';
import {
  MovieItem,
  StreamingConfig,
  EpisodeStreamingConfig,
  QualitySource,
  SubtitleTrack,
  StreamType
} from '../types/movie';

const STREAMING_COLLECTION = 'streamingConfigs';

const TERABOX_DOMAINS = [
  'terabox.com',
  '1024terabox.com',
  'teraboxapp.com',
  'teraboxlink.com',
  'nephobox.com',
  'freeterabox.com',
  '4funbox.com',
  'mirrobox.com',
  'momerybox.com',
  'tibibox.com',
  'teraboxshare.com',
  'terasharelink.com',
  'dubox.com'
];

function stripUndefined<T>(value: T): T {
  if (Array.isArray(value)) {
    return value.map(item => stripUndefined(item)) as unknown as T;
  }
  if (value !== null && typeof value === 'object') {
    const cleaned: Record<string, any> = {};
    for (const [k, v] of Object.entries(value)) {
      if (v !== undefined) {
        cleaned[k] = stripUndefined(v);
      }
    }
    return cleaned as T;
  }
  return value;
}

export function getEpisodeConfigKey(seasonNumber: number, episodeNumber: number): string {
  return `s${seasonNumber}_e${episodeNumber}`;
}

export function isTeraBoxHostname(hostname: string): boolean {
  const lower = hostname.toLowerCase();
  return TERABOX_DOMAINS.some(domain => lower === domain || lower.endsWith(`.${domain}`));
}

export interface PlaybackLinkClassification {
  valid: boolean;
  mode?: 'direct' | 'terabox_share';
  type?: StreamType;
  normalizedUrl?: string;
  isTeraBox?: boolean;
  error?: string;
}

/**
 * Classifies a TeraBox sharing link or direct MP4 / HLS (.m3u8) streaming URL.
 * Standard TeraBox share pages cannot be streamed directly inside HTML5 <video>
 * because they serve an HTML viewer page rather than raw media; they are routed
 * cleanly to an "Open in TeraBox" action instead of faking in-player playback.
 */
export function classifyPlaybackLink(rawUrl: string): PlaybackLinkClassification {
  const trimmed = (rawUrl || '').trim();
  if (!trimmed) {
    return { valid: false, error: 'Please enter a TeraBox or streaming link.' };
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { valid: false, error: 'Invalid URL format. Please enter a full https:// or http:// link.' };
  }

  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    return { valid: false, error: 'Only HTTP or HTTPS links are allowed.' };
  }

  const lowerPath = parsed.pathname.toLowerCase();
  const lowerFull = trimmed.toLowerCase();
  const isTeraBox = isTeraBoxHostname(parsed.hostname);

  if (lowerPath.includes('.m3u8') || lowerFull.includes('.m3u8')) {
    return {
      valid: true,
      mode: 'direct',
      type: 'hls',
      normalizedUrl: parsed.toString(),
      isTeraBox
    };
  }

  if (/\.(mp4|webm|mov|m4v)(\?|$)/i.test(lowerPath)) {
    return {
      valid: true,
      mode: 'direct',
      type: 'mp4',
      normalizedUrl: parsed.toString(),
      isTeraBox
    };
  }

  if (isTeraBox) {
    return {
      valid: true,
      mode: 'terabox_share',
      type: 'terabox_share',
      normalizedUrl: parsed.toString(),
      isTeraBox: true
    };
  }

  return {
    valid: true,
    mode: 'direct',
    type: 'mp4',
    normalizedUrl: parsed.toString(),
    isTeraBox: false
  };
}

/**
 * Validates a TeraBox sharing link or authorized playback URL (HTTP/HTTPS).
 */
export function validateStreamUrl(rawUrl: string): {
  valid: boolean;
  mode?: 'direct' | 'terabox_share';
  type?: StreamType;
  normalizedUrl?: string;
  isTeraBox?: boolean;
  error?: string;
} {
  return classifyPlaybackLink(rawUrl);
}

/**
 * Validates a subtitle URL (must be http/https or safe relative path ending in .vtt/.srt).
 */
export function validateSubtitleUrl(rawUrl: string): boolean {
  const trimmed = (rawUrl || '').trim();
  if (!trimmed) return false;
  if (trimmed.startsWith('/subtitles/')) return true;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

/**
 * Safely parses a YouTube watch/short/embed URL to a privacy-enhanced embed URL.
 */
export function parseYoutubeEmbedUrl(rawUrl?: string): string | null {
  if (!rawUrl) return null;
  try {
    const parsed = new URL(rawUrl.trim());
    let videoId = '';

    if (parsed.hostname.includes('youtube.com')) {
      if (parsed.pathname.startsWith('/embed/')) {
        videoId = parsed.pathname.split('/embed/')[1]?.split('/')[0] || '';
      } else {
        videoId = parsed.searchParams.get('v') || '';
      }
    } else if (parsed.hostname === 'youtu.be') {
      videoId = parsed.pathname.replace('/', '').split('/')[0] || '';
    }

    if (/^[a-zA-Z0-9_-]{6,20}$/.test(videoId)) {
      return `https://www.youtube-nocookie.com/embed/${videoId}?autoplay=1&rel=0`;
    }
    return null;
  } catch {
    return null;
  }
}

/**
 * Converts SRT subtitle text to WebVTT format for native HTML5 <track> playback.
 */
export function convertSrtToVtt(srtText: string): string {
  const normalized = srtText
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .trim();

  if (normalized.startsWith('WEBVTT')) {
    return normalized;
  }

  // Convert SRT timestamps (00:00:01,500 --> 00:00:04,000) to VTT (00:00:01.500 --> 00:00:04.000)
  const vttBody = normalized.replace(
    /(\d{2}:\d{2}:\d{2}),(\d{3})/g,
    '$1.$2'
  );

  return `WEBVTT\n\n${vttBody}\n`;
}

/**
 * Fetches the separate streaming configuration for a movie or TV series from Firestore.
 * Returns null if none exists or if caller is not permitted to read unpublished config.
 */
export async function getStreamingConfig(movieId: string): Promise<StreamingConfig | null> {
  if (!movieId) return null;
  try {
    const configRef = doc(db, STREAMING_COLLECTION, movieId);
    const snap = await getDoc(configRef);
    if (!snap.exists()) return null;
    return { id: snap.id, ...snap.data() } as StreamingConfig;
  } catch {
    return null;
  }
}

/**
 * Saves or updates a movie's TeraBox or direct streaming configuration in Firestore `streamingConfigs/{movieId}`,
 * keeping link details separated from public `movies/{movieId}` metadata.
 */
export async function saveMovieStreamingConfig(
  movie: MovieItem,
  payload: {
    providerName?: string;
    streamUrl: string;
    qualities?: QualitySource[];
    subtitles?: SubtitleTrack[];
    enabled?: boolean;
  }
): Promise<StreamingConfig> {
  const urlCheck = classifyPlaybackLink(payload.streamUrl);
  const validQualities = (payload.qualities || []).filter(q => classifyPlaybackLink(q.url).valid);

  const primaryUrl = urlCheck.valid
    ? urlCheck.normalizedUrl!
    : validQualities[0]?.url || '';

  if (!primaryUrl) {
    throw new Error('Please enter a valid TeraBox sharing link or direct MP4/HLS playback URL.');
  }

  const classified = classifyPlaybackLink(primaryUrl);
  const streamType: StreamType = classified.type || 'mp4';
  const streamingMode: 'direct' | 'terabox_share' = classified.mode === 'terabox_share' ? 'terabox_share' : 'direct';
  const now = new Date().toISOString();

  const existing = await getStreamingConfig(movie.id);

  const defaultProvider = classified.isTeraBox ? 'TeraBox' : 'Direct Stream';
  const providerName = (payload.providerName || '').trim() || defaultProvider;

  const configDoc: StreamingConfig = stripUndefined({
    id: movie.id,
    movieId: movie.id,
    contentType: movie.type,
    providerName,
    streamUrl: primaryUrl,
    streamType,
    qualities: validQualities,
    subtitles: payload.subtitles || [],
    episodes: existing?.episodes || {},
    enabled: payload.enabled !== false,
    updatedAt: now,
    updatedBy: auth.currentUser?.email || 'admin'
  });

  await setDoc(doc(db, STREAMING_COLLECTION, movie.id), configDoc, { merge: false });

  // Update only non-sensitive public indicators on `movies/{movieId}`
  await setDoc(
    doc(db, 'movies', movie.id),
    {
      hasStreamingSource: configDoc.enabled && Boolean(configDoc.streamUrl || configDoc.qualities.length > 0),
      streamingMode,
      streamUrl: '',
      videoSources: [],
      updatedAt: now
    },
    { merge: true }
  );

  return configDoc;
}

/**
 * Saves or updates an individual TV episode's TeraBox or direct streaming configuration inside `streamingConfigs/{seriesId}`.
 */
export async function saveEpisodeStreamingConfig(
  series: MovieItem,
  episodePayload: EpisodeStreamingConfig
): Promise<StreamingConfig> {
  const urlCheck = classifyPlaybackLink(episodePayload.streamUrl);
  const validQualities = (episodePayload.qualities || []).filter(q => classifyPlaybackLink(q.url).valid);

  const primaryUrl = urlCheck.valid
    ? urlCheck.normalizedUrl!
    : validQualities[0]?.url || '';

  if (!primaryUrl) {
    throw new Error('Please enter a valid TeraBox link or MP4/HLS URL for this episode.');
  }

  const classified = classifyPlaybackLink(primaryUrl);
  const existing = await getStreamingConfig(series.id);
  const key = getEpisodeConfigKey(episodePayload.seasonNumber, episodePayload.episodeNumber);
  const now = new Date().toISOString();

  const epProvider = episodePayload.providerName.trim() || (classified.isTeraBox ? 'TeraBox' : 'Direct Stream');

  const episodesMap: Record<string, EpisodeStreamingConfig> = {
    ...(existing?.episodes || {}),
    [key]: stripUndefined({
      ...episodePayload,
      providerName: epProvider,
      streamUrl: primaryUrl,
      streamType: classified.type || 'mp4',
      qualities: validQualities,
      subtitles: episodePayload.subtitles || [],
      updatedAt: now
    })
  };

  const activeEpisodeKeys = Object.entries(episodesMap)
    .filter(([, ep]) => Boolean(ep?.streamUrl || ep?.qualities?.length))
    .map(([k]) => k);

  const configDoc: StreamingConfig = stripUndefined({
    id: series.id,
    movieId: series.id,
    contentType: 'tv',
    providerName: existing?.providerName || epProvider,
    streamUrl: existing?.streamUrl || '',
    streamType: existing?.streamType || 'mp4',
    qualities: existing?.qualities || [],
    subtitles: existing?.subtitles || [],
    episodes: episodesMap,
    enabled: true,
    updatedAt: now,
    updatedBy: auth.currentUser?.email || 'admin'
  });

  await setDoc(doc(db, STREAMING_COLLECTION, series.id), configDoc, { merge: false });

  await setDoc(
    doc(db, 'movies', series.id),
    {
      hasStreamingSource: activeEpisodeKeys.length > 0,
      streamingEpisodeKeys: activeEpisodeKeys,
      updatedAt: now
    },
    { merge: true }
  );

  return configDoc;
}

/**
 * Removes a movie's streaming source or a specific TV episode's streaming source.
 */
export async function removeStreamingSource(
  movie: MovieItem,
  episodeTarget?: { seasonNumber: number; episodeNumber: number }
): Promise<StreamingConfig | null> {
  const now = new Date().toISOString();

  if (episodeTarget) {
    const existing = await getStreamingConfig(movie.id);
    if (!existing) return null;

    const key = getEpisodeConfigKey(episodeTarget.seasonNumber, episodeTarget.episodeNumber);
    const updatedEpisodes = { ...(existing.episodes || {}) };
    delete updatedEpisodes[key];

    const activeEpisodeKeys = Object.entries(updatedEpisodes)
      .filter(([, ep]) => Boolean(ep?.streamUrl || ep?.qualities?.length))
      .map(([k]) => k);

    const updatedDoc: StreamingConfig = stripUndefined({
      ...existing,
      episodes: updatedEpisodes,
      updatedAt: now,
      updatedBy: auth.currentUser?.email || 'admin'
    });

    await setDoc(doc(db, STREAMING_COLLECTION, movie.id), updatedDoc, { merge: false });
    await setDoc(
      doc(db, 'movies', movie.id),
      {
        hasStreamingSource: activeEpisodeKeys.length > 0,
        streamingEpisodeKeys: activeEpisodeKeys,
        updatedAt: now
      },
      { merge: true }
    );

    return updatedDoc;
  }

  // Delete entire movie streaming config
  await deleteDoc(doc(db, STREAMING_COLLECTION, movie.id)).catch(() => {});
  await setDoc(
    doc(db, 'movies', movie.id),
    {
      hasStreamingSource: false,
      streamingMode: null,
      streamingEpisodeKeys: [],
      streamUrl: '',
      videoSources: [],
      updatedAt: now
    },
    { merge: true }
  );

  return null;
}

export interface ResolvedPlaybackTarget {
  hasSource: boolean;
  mode: 'direct' | 'terabox_share' | 'none';
  streamType?: StreamType;
  isTeraBox?: boolean;
  providerName?: string;
  streamUrl?: string;
  qualities: QualitySource[];
  subtitles: SubtitleTrack[];
}

/**
 * Resolves the effective playback config for a movie or specific TV episode,
 * checking `streamingConfigs` first and classifying whether the target is a
 * direct video/HLS stream or a TeraBox share page link.
 */
export function resolvePlaybackTarget(
  movie: MovieItem,
  config: StreamingConfig | null,
  seasonNumber?: number,
  episodeNumber?: number
): ResolvedPlaybackTarget {
  const finalize = (
    url: string,
    providerName?: string,
    qualities: QualitySource[] = [],
    subtitles: SubtitleTrack[] = [],
    explicitType?: StreamType
  ): ResolvedPlaybackTarget => {
    const classified = classifyPlaybackLink(url);
    const isShare = explicitType === 'terabox_share' || classified.mode === 'terabox_share';
    return {
      hasSource: true,
      mode: isShare ? 'terabox_share' : 'direct',
      streamType: isShare ? 'terabox_share' : classified.type || 'mp4',
      isTeraBox: classified.isTeraBox || isShare,
      providerName: providerName || (classified.isTeraBox ? 'TeraBox' : 'Direct Stream'),
      streamUrl: classified.normalizedUrl || url,
      qualities: isShare ? [] : qualities,
      subtitles: isShare ? [] : subtitles
    };
  };

  if (movie.type === 'tv' && seasonNumber !== undefined && episodeNumber !== undefined) {
    const key = getEpisodeConfigKey(seasonNumber, episodeNumber);
    const epCfg = config?.episodes?.[key];
    if (epCfg && (epCfg.streamUrl || epCfg.qualities?.length > 0)) {
      const targetUrl = epCfg.streamUrl || epCfg.qualities[0]?.url || '';
      return finalize(targetUrl, epCfg.providerName, epCfg.qualities || [], epCfg.subtitles || [], epCfg.streamType);
    }

    const seasonObj = movie.seasons?.find(s => s.seasonNumber === seasonNumber);
    const epObj = seasonObj?.episodes?.find(e => e.episodeNumber === episodeNumber);
    if (epObj?.streamUrl) {
      return finalize(epObj.streamUrl);
    }

    return { hasSource: false, mode: 'none', qualities: [], subtitles: [] };
  }

  // Movie playback resolution
  if (config && config.enabled !== false && (config.streamUrl || config.qualities?.length > 0)) {
    const targetUrl = config.streamUrl || config.qualities[0]?.url || '';
    return finalize(targetUrl, config.providerName, config.qualities || [], config.subtitles || [], config.streamType);
  }

  // Legacy fallback if older movie doc still has streamUrl / videoSources
  const legacyQualities: QualitySource[] = (movie.videoSources || [])
    .map(entry => {
      if (entry.includes('|')) {
        const [label, ...rest] = entry.split('|');
        return { label: label.trim(), url: rest.join('|').trim() };
      }
      return { label: 'HD', url: entry.trim() };
    })
    .filter(q => Boolean(q.url));

  const legacyUrl = movie.streamUrl || legacyQualities[0]?.url;
  if (legacyUrl) {
    return finalize(legacyUrl, undefined, legacyQualities);
  }

  return { hasSource: false, mode: 'none', qualities: [], subtitles: [] };
}
