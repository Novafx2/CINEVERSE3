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
import {
  classifyPlaybackLink,
  extractGoogleDriveInfo,
  isTeraBoxHostname,
  refineClassificationWithHeaders,
  PlaybackLinkClassification
} from '../utils/videoLinkClassifier';

export {
  classifyPlaybackLink,
  extractGoogleDriveInfo,
  isTeraBoxHostname,
  refineClassificationWithHeaders
};
export type { PlaybackLinkClassification };

const STREAMING_COLLECTION = 'streamingConfigs';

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

/**
 * Validates a video/streaming link (direct stream, official embed, TeraBox share, or external share).
 */
export function validateStreamUrl(rawUrl: string): PlaybackLinkClassification {
  return classifyPlaybackLink(rawUrl);
}

/**
 * Validates a subtitle URL (must be http/https or safe relative path).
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
  const classified = classifyPlaybackLink(rawUrl);
  if (classified.valid && classified.mode === 'embed' && classified.providerName === 'YouTube' && classified.embedUrl) {
    return classified.embedUrl;
  }
  return null;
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

  const vttBody = normalized.replace(
    /(\d{2}:\d{2}:\d{2}),(\d{3})/g,
    '$1.$2'
  );

  return `WEBVTT\n\n${vttBody}\n`;
}

export interface ServerLinkInspectionResult {
  checkedOnServer: boolean;
  reachable: boolean;
  playable?: boolean;
  status: number | null;
  expiredOrNotFound: boolean;
  accessRestricted: boolean;
  quotaExceeded?: boolean;
  stillProcessing?: boolean;
  driveStatus?:
    | 'accessible'
    | 'restricted'
    | 'not_found'
    | 'processing'
    | 'quota_exceeded'
    | 'non_video'
    | 'unverified';
  externalFileId?: string;
  contentType: string;
  corsAllowed: boolean | null;
  acceptRanges: boolean;
  finalUrl: string;
  classification: PlaybackLinkClassification;
  message: string;
}

/**
 * Probes a URL through the authenticated `/api/video/inspect-link` backend endpoint
 * to verify reachability, detect expired (404/410) URLs, inspect MIME Content-Type
 * for extensionless CDN streams, and check CORS headers.
 * Gracefully falls back to client-side classification on static hosting.
 */
export async function inspectPlaybackLinkOnServer(rawUrl: string): Promise<ServerLinkInspectionResult> {
  const baseClassification = classifyPlaybackLink(rawUrl);

  if (!baseClassification.valid || !baseClassification.normalizedUrl) {
    return {
      checkedOnServer: false,
      reachable: false,
      playable: false,
      status: null,
      expiredOrNotFound: false,
      accessRestricted: false,
      externalFileId: baseClassification.externalFileId,
      contentType: '',
      corsAllowed: null,
      acceptRanges: false,
      finalUrl: rawUrl.trim(),
      classification: baseClassification,
      message: baseClassification.error || 'Invalid or unsupported link.'
    };
  }

  try {
    const idToken = await auth.currentUser?.getIdToken().catch(() => null);
    const headers: Record<string, string> = {
      'Content-Type': 'application/json'
    };
    if (idToken) {
      headers.Authorization = `Bearer ${idToken}`;
    }

    const response = await fetch('/api/video/inspect-link', {
      method: 'POST',
      headers,
      body: JSON.stringify({ url: baseClassification.normalizedUrl })
    });

    if (response.status === 404 || response.status === 405) {
      return {
        checkedOnServer: false,
        reachable: true,
        status: null,
        expiredOrNotFound: false,
        accessRestricted: false,
        contentType: '',
        corsAllowed: null,
        acceptRanges: false,
        finalUrl: baseClassification.normalizedUrl,
        classification: baseClassification,
        message: baseClassification.note || 'Classified locally using URL rules.'
      };
    }

    const data = await response.json();
    if (!response.ok) {
      return {
        checkedOnServer: false,
        reachable: true,
        status: response.status,
        expiredOrNotFound: false,
        accessRestricted: response.status === 401 || response.status === 403,
        contentType: '',
        corsAllowed: null,
        acceptRanges: false,
        finalUrl: baseClassification.normalizedUrl,
        classification: baseClassification,
        message: data?.message || baseClassification.note || 'Classified locally.'
      };
    }

    return data as ServerLinkInspectionResult;
  } catch {
    return {
      checkedOnServer: false,
      reachable: true,
      status: null,
      expiredOrNotFound: false,
      accessRestricted: false,
      contentType: '',
      corsAllowed: null,
      acceptRanges: false,
      finalUrl: baseClassification.normalizedUrl,
      classification: baseClassification,
      message: baseClassification.note || 'Classified locally using URL rules.'
    };
  }
}

/**
 * Fetches the separate streaming configuration for a movie or TV series from Firestore.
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

function resolveSaveFields(
  rawUrl: string,
  qualities: QualitySource[],
  explicitProvider?: string,
  explicitType?: StreamType
) {
  const check = classifyPlaybackLink(rawUrl);
  const validQualities = (qualities || []).filter(q => {
    const qc = classifyPlaybackLink(q.url);
    return qc.valid && qc.mode === 'direct';
  });

  const primaryUrl = check.valid
    ? check.normalizedUrl!
    : validQualities[0]?.url || '';

  if (!primaryUrl) {
    throw new Error(check.error || 'Please enter a valid video stream, embed link, or TeraBox share URL.');
  }

  const classified = classifyPlaybackLink(primaryUrl);
  const resolvedType: StreamType =
    explicitType && explicitType !== 'unsupported'
      ? explicitType
      : classified.type;

  const movieMode: 'direct' | 'embed' | 'terabox_share' | 'external_share' =
    resolvedType === 'terabox_share'
      ? 'terabox_share'
      : resolvedType === 'embed'
        ? 'embed'
        : resolvedType === 'external_share'
          ? 'external_share'
          : 'direct';

  const providerName = (explicitProvider || '').trim() || classified.providerName || 'Direct Stream';

  return {
    primaryUrl,
    originalStreamUrl: primaryUrl,
    externalFileId: classified.externalFileId,
    validQualities,
    resolvedType,
    embedUrl: resolvedType === 'embed' ? classified.embedUrl : undefined,
    movieMode,
    providerName
  };
}

function resolveOptionalBackupFields(
  rawBackupUrl?: string,
  explicitBackupType?: StreamType
): {
  backupStreamUrl?: string;
  backupStreamType?: StreamType;
  backupProviderName?: string;
} {
  const trimmed = (rawBackupUrl || '').trim();
  if (!trimmed) return {};
  const check = classifyPlaybackLink(trimmed);
  if (!check.valid || !check.normalizedUrl) {
    throw new Error(`Backup link invalid: ${check.error || 'Enter a valid http:// or https:// backup URL.'}`);
  }
  const typeToSave: StreamType =
    explicitBackupType && explicitBackupType !== 'unsupported'
      ? explicitBackupType
      : check.type;
  return {
    backupStreamUrl: check.normalizedUrl,
    backupStreamType: typeToSave,
    backupProviderName: check.providerName
  };
}

/**
 * Saves or updates a movie's streaming configuration in Firestore `streamingConfigs/{movieId}`,
 * keeping link details separated from public `movies/{movieId}` metadata.
 */
export async function saveMovieStreamingConfig(
  movie: MovieItem,
  payload: {
    providerName?: string;
    streamUrl: string;
    streamTypeOverride?: StreamType;
    backupStreamUrl?: string;
    backupStreamTypeOverride?: StreamType;
    qualities?: QualitySource[];
    subtitles?: SubtitleTrack[];
    enabled?: boolean;
  }
): Promise<StreamingConfig> {
  const primary = resolveSaveFields(
    payload.streamUrl,
    payload.qualities || [],
    payload.providerName,
    payload.streamTypeOverride
  );
  const backup = resolveOptionalBackupFields(payload.backupStreamUrl, payload.backupStreamTypeOverride);
  const now = new Date().toISOString();
  const existing = await getStreamingConfig(movie.id);

  const configDoc: StreamingConfig = stripUndefined({
    id: movie.id,
    movieId: movie.id,
    contentType: movie.type,
    providerName: primary.providerName,
    streamUrl: primary.primaryUrl,
    originalStreamUrl: primary.originalStreamUrl,
    externalFileId: primary.externalFileId,
    streamType: primary.resolvedType,
    embedUrl: primary.embedUrl,
    ...backup,
    qualities: primary.validQualities,
    subtitles: payload.subtitles || [],
    episodes: existing?.episodes || {},
    enabled: payload.enabled !== false,
    updatedAt: now,
    updatedBy: auth.currentUser?.email || 'admin'
  });

  await setDoc(doc(db, STREAMING_COLLECTION, movie.id), configDoc, { merge: false });

  const movieRef = doc(db, 'movies', movie.id);
  const movieSnap = await getDoc(movieRef).catch(() => null);
  const movieSyncPatch: Record<string, any> = {
    hasStreamingSource: configDoc.enabled && Boolean(configDoc.streamUrl || configDoc.qualities.length > 0),
    streamingMode: primary.movieMode,
    externalFileId: primary.externalFileId || null,
    streamUrl: '',
    videoSources: [],
    updatedAt: now
  };
  if (!movieSnap?.exists()) {
    movieSyncPatch.id = movie.id;
    movieSyncPatch.title = movie.title;
    movieSyncPatch.type = movie.type;
    movieSyncPatch.releaseYear = movie.releaseYear || new Date().getFullYear();
    movieSyncPatch.status = movie.status || 'published';
    movieSyncPatch.publishingStatus = movie.publishingStatus || movie.status || 'published';
  }
  await setDoc(movieRef, movieSyncPatch, { merge: true });

  return configDoc;
}

/**
 * Saves or updates an individual TV episode's streaming configuration inside `streamingConfigs/{seriesId}`.
 */
export async function saveEpisodeStreamingConfig(
  series: MovieItem,
  episodePayload: EpisodeStreamingConfig
): Promise<StreamingConfig> {
  const primary = resolveSaveFields(
    episodePayload.streamUrl,
    episodePayload.qualities || [],
    episodePayload.providerName,
    episodePayload.streamType !== 'unsupported' ? episodePayload.streamType : undefined
  );
  const backup = resolveOptionalBackupFields(
    episodePayload.backupStreamUrl,
    episodePayload.backupStreamType
  );

  const existing = await getStreamingConfig(series.id);
  const key = getEpisodeConfigKey(episodePayload.seasonNumber, episodePayload.episodeNumber);
  const now = new Date().toISOString();

  const episodesMap: Record<string, EpisodeStreamingConfig> = {
    ...(existing?.episodes || {}),
    [key]: stripUndefined({
      ...episodePayload,
      providerName: primary.providerName,
      streamUrl: primary.primaryUrl,
      originalStreamUrl: primary.originalStreamUrl,
      externalFileId: primary.externalFileId,
      streamType: primary.resolvedType,
      embedUrl: primary.embedUrl,
      backupStreamUrl: backup.backupStreamUrl,
      backupStreamType: backup.backupStreamType,
      backupProviderName: backup.backupProviderName,
      qualities: primary.validQualities,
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
    providerName: existing?.providerName || primary.providerName,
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

  const seriesRef = doc(db, 'movies', series.id);
  const seriesSnap = await getDoc(seriesRef).catch(() => null);
  const seriesSyncPatch: Record<string, any> = {
    hasStreamingSource: activeEpisodeKeys.length > 0,
    streamingEpisodeKeys: activeEpisodeKeys,
    updatedAt: now
  };
  if (!seriesSnap?.exists()) {
    seriesSyncPatch.id = series.id;
    seriesSyncPatch.title = series.title;
    seriesSyncPatch.type = series.type;
    seriesSyncPatch.releaseYear = series.releaseYear || new Date().getFullYear();
    seriesSyncPatch.status = series.status || 'published';
    seriesSyncPatch.publishingStatus = series.publishingStatus || series.status || 'published';
  }
  await setDoc(seriesRef, seriesSyncPatch, { merge: true });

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

export interface BackupPlaybackTarget {
  mode: 'direct' | 'embed' | 'terabox_share' | 'external_share';
  streamType: StreamType;
  streamUrl: string;
  originalUrl?: string;
  externalFileId?: string;
  isGoogleDrive?: boolean;
  embedUrl?: string;
  providerName: string;
  isTeraBox: boolean;
}

export interface ResolvedPlaybackTarget {
  hasSource: boolean;
  mode: 'direct' | 'embed' | 'terabox_share' | 'external_share' | 'none';
  streamType?: StreamType;
  isTeraBox?: boolean;
  isGoogleDrive?: boolean;
  externalFileId?: string;
  originalUrl?: string;
  providerName?: string;
  streamUrl?: string;
  embedUrl?: string;
  errorMessage?: string;
  backupTarget?: BackupPlaybackTarget | null;
  qualities: QualitySource[];
  subtitles: SubtitleTrack[];
}

function buildBackupTarget(
  backupUrl?: string,
  explicitType?: StreamType,
  explicitProvider?: string
): BackupPlaybackTarget | null {
  const trimmed = (backupUrl || '').trim();
  if (!trimmed) return null;
  const classified = classifyPlaybackLink(trimmed);
  if (!classified.valid || classified.mode === 'unsupported' || !classified.normalizedUrl) {
    return null;
  }
  const typeToUse: StreamType =
    explicitType && explicitType !== 'unsupported' ? explicitType : classified.type;
  const modeToUse: BackupPlaybackTarget['mode'] =
    typeToUse === 'terabox_share'
      ? 'terabox_share'
      : typeToUse === 'embed'
        ? 'embed'
        : typeToUse === 'external_share'
          ? 'external_share'
          : 'direct';
  const playbackUrl =
    classified.playbackProxyUrl ||
    (classified.externalFileId ? `/api/stream/drive?id=${classified.externalFileId}` : classified.normalizedUrl);
  return {
    mode: modeToUse,
    streamType: typeToUse,
    streamUrl: playbackUrl,
    originalUrl: classified.normalizedUrl,
    externalFileId: classified.externalFileId,
    isGoogleDrive: classified.providerKey === 'google_drive',
    embedUrl: modeToUse === 'embed' ? classified.embedUrl : undefined,
    providerName: explicitProvider || classified.providerName,
    isTeraBox: classified.isTeraBox || modeToUse === 'terabox_share'
  };
}

/**
 * Resolves the effective playback config for a movie or specific TV episode,
 * classifying direct streams (MP4/WebM/HLS/DASH), Google Drive via /api/stream/drive,
 * official embeds (YouTube/Vimeo/etc.), TeraBox share links, external share links, and backup failover links.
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
    explicitType?: StreamType,
    explicitEmbedUrl?: string,
    backupUrl?: string,
    backupExplicitType?: StreamType,
    backupExplicitProvider?: string,
    savedExternalFileId?: string
  ): ResolvedPlaybackTarget => {
    const classified = classifyPlaybackLink(url);
    const backupTarget = buildBackupTarget(backupUrl, backupExplicitType, backupExplicitProvider);
    const resolvedDriveId =
      classified.externalFileId ||
      (savedExternalFileId && /^[a-zA-Z0-9_-]{10,128}$/.test(savedExternalFileId)
        ? savedExternalFileId
        : undefined);
    const isGoogleDrive = classified.providerKey === 'google_drive' || Boolean(resolvedDriveId);

    if ((!classified.valid || classified.mode === 'unsupported') && !resolvedDriveId) {
      if (backupTarget) {
        return {
          hasSource: true,
          mode: backupTarget.mode,
          streamType: backupTarget.streamType,
          isTeraBox: backupTarget.isTeraBox,
          isGoogleDrive: backupTarget.isGoogleDrive,
          externalFileId: backupTarget.externalFileId,
          originalUrl: backupTarget.originalUrl,
          providerName: backupTarget.providerName,
          streamUrl: backupTarget.streamUrl,
          embedUrl: backupTarget.embedUrl,
          backupTarget: null,
          qualities: [],
          subtitles: backupTarget.mode === 'direct' ? subtitles : []
        };
      }
      return {
        hasSource: false,
        mode: 'none',
        streamType: 'unsupported',
        errorMessage: classified.error || 'The configured link format is unsupported.',
        qualities: [],
        subtitles: []
      };
    }

    // Determine effective streamType, allowing server-verified direct types on extensionless URLs
    const isDirectExplicit =
      explicitType === 'mp4' ||
      explicitType === 'webm' ||
      explicitType === 'hls' ||
      explicitType === 'dash';

    let effectiveMode: ResolvedPlaybackTarget['mode'];
    let effectiveType: StreamType;

    if (isGoogleDrive && resolvedDriveId) {
      effectiveMode = 'direct';
      effectiveType = 'mp4';
    } else if (classified.mode === 'terabox_share' || explicitType === 'terabox_share') {
      effectiveMode = 'terabox_share';
      effectiveType = 'terabox_share';
    } else if (classified.mode === 'embed' || explicitType === 'embed') {
      effectiveMode = 'embed';
      effectiveType = 'embed';
    } else if (isDirectExplicit || classified.mode === 'direct') {
      effectiveMode = 'direct';
      effectiveType = isDirectExplicit ? explicitType! : classified.type;
    } else {
      effectiveMode = 'external_share';
      effectiveType = 'external_share';
    }

    const canTrackInAppMedia = effectiveMode === 'direct';
    const effectivePlaybackUrl =
      isGoogleDrive && resolvedDriveId
        ? `/api/stream/drive?id=${encodeURIComponent(resolvedDriveId)}`
        : classified.normalizedUrl || url;

    return {
      hasSource: true,
      mode: effectiveMode,
      streamType: effectiveType,
      isTeraBox: classified.isTeraBox || effectiveMode === 'terabox_share',
      isGoogleDrive,
      externalFileId: resolvedDriveId,
      originalUrl: classified.normalizedUrl || url,
      providerName: providerName || classified.providerName,
      streamUrl: effectivePlaybackUrl,
      embedUrl: effectiveMode === 'embed' ? explicitEmbedUrl || classified.embedUrl : undefined,
      backupTarget,
      qualities: canTrackInAppMedia ? qualities : [],
      subtitles: canTrackInAppMedia ? subtitles : []
    };
  };

  if (movie.type === 'tv' && seasonNumber !== undefined && episodeNumber !== undefined) {
    const key = getEpisodeConfigKey(seasonNumber, episodeNumber);
    const epCfg = config?.episodes?.[key];
    if (epCfg && (epCfg.streamUrl || epCfg.qualities?.length > 0 || epCfg.backupStreamUrl || epCfg.externalFileId)) {
      const targetUrl = epCfg.originalStreamUrl || epCfg.streamUrl || epCfg.qualities[0]?.url || epCfg.backupStreamUrl || '';
      return finalize(
        targetUrl,
        epCfg.providerName,
        epCfg.qualities || [],
        epCfg.subtitles || [],
        epCfg.streamType,
        epCfg.embedUrl,
        epCfg.backupStreamUrl,
        epCfg.backupStreamType,
        epCfg.backupProviderName,
        epCfg.externalFileId
      );
    }

    const seasonObj = movie.seasons?.find(s => s.seasonNumber === seasonNumber);
    const epObj = seasonObj?.episodes?.find(e => e.episodeNumber === episodeNumber);
    if (epObj?.streamUrl || epObj?.externalFileId) {
      return finalize(
        epObj.originalStreamUrl || epObj.streamUrl || '',
        undefined,
        [],
        [],
        undefined,
        undefined,
        undefined,
        undefined,
        undefined,
        epObj.externalFileId
      );
    }

    return { hasSource: false, mode: 'none', qualities: [], subtitles: [] };
  }

  // Movie playback resolution
  if (
    config &&
    config.enabled !== false &&
    (config.streamUrl || config.qualities?.length > 0 || config.backupStreamUrl || config.externalFileId)
  ) {
    const targetUrl = config.originalStreamUrl || config.streamUrl || config.qualities[0]?.url || config.backupStreamUrl || '';
    return finalize(
      targetUrl,
      config.providerName,
      config.qualities || [],
      config.subtitles || [],
      config.streamType,
      config.embedUrl,
      config.backupStreamUrl,
      config.backupStreamType,
      config.backupProviderName,
      config.externalFileId
    );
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

  const legacyUrl = movie.originalStreamUrl || movie.streamUrl || legacyQualities[0]?.url;
  if (legacyUrl || movie.externalFileId) {
    return finalize(
      legacyUrl || '',
      undefined,
      legacyQualities,
      [],
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      movie.externalFileId
    );
  }

  return { hasSource: false, mode: 'none', qualities: [], subtitles: [] };
}
