import { doc, getDoc, getDocFromServer, setDoc, deleteDoc } from 'firebase/firestore';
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
  extractFileHostInfo,
  extractGoogleDriveInfo,
  isTeraBoxHostname,
  refineClassificationWithHeaders,
  PlaybackLinkClassification
} from '../utils/videoLinkClassifier';

import type {
  QualityLockDescriptor,
  WatchAccessCheckResult
} from '../types/membership';
import {
  createReleaseEventId,
  dispatchMovieAvailableNotifications,
  hasConfiguredPlaybackSource
} from './movieAvailabilityService';

export {
  classifyPlaybackLink,
  extractFileHostInfo,
  extractGoogleDriveInfo,
  isTeraBoxHostname,
  refineClassificationWithHeaders
};
export type { PlaybackLinkClassification };

const STREAMING_COLLECTION = 'streamingConfigs';
const PUBLIC_STREAMING_COLLECTION = 'publicStreamingConfigs';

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
  fileHostStatus?:
    | 'accessible'
    | 'not_found'
    | 'restricted'
    | 'signed_link_error'
    | 'processing'
    | 'embed_blocked'
    | 'non_video'
    | 'unverified';
  embedAllowed?: boolean | null;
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

export interface StreamingConfigFetchResult {
  config: StreamingConfig | null;
  error: string | null;
}

/**
 * Fetches the separate streaming configuration for a movie or TV series from Firestore,
 * returning any Firestore read error separately so the player never masks read failures.
 */
export async function fetchStreamingConfigResult(
  movieId: string
): Promise<StreamingConfigFetchResult> {
  if (!movieId) return { config: null, error: null };
  try {
    const configRef = doc(db, STREAMING_COLLECTION, movieId);
    let snap = await getDoc(configRef);
    if (!snap.exists() && snap.metadata.fromCache) {
      try {
        snap = await getDocFromServer(configRef);
      } catch {
        // Ignore offline/network server-retry error if cache didn't have doc
      }
    }
    if (!snap.exists()) return { config: null, error: null };
    return {
      config: { id: snap.id, ...snap.data() } as StreamingConfig,
      error: null
    };
  } catch (err: any) {
    const message = err?.message || 'Unable to load streaming configuration from Firestore.';
    console.warn(`[streamingService] Failed to read ${STREAMING_COLLECTION}/${movieId}:`, message);
    return { config: null, error: message };
  }
}

export interface AuthorizedStreamingConfigResult {
  config: StreamingConfig | null;
  movieWatchAccess: WatchAccessCheckResult | null;
  qualityLocks: Record<string, QualityLockDescriptor>;
  episodeAccess: Record<string, WatchAccessCheckResult>;
  episodeQualityLocks: Record<string, Record<string, QualityLockDescriptor>>;
  error: string | null;
}

/**
 * Fetches streaming configuration through `/api/stream/authorized-config/:contentId`
 * so locked episodes/qualities are redacted server-side before URLs reach unauthorized browsers.
 * Falls back cleanly to `publicStreamingConfigs/{movieId}` or client Firestore read on static hosting.
 */
export async function fetchAuthorizedStreamingConfigResult(
  movie: Pick<MovieItem, 'id' | 'type' | 'genres' | 'accessTier'>
): Promise<AuthorizedStreamingConfigResult> {
  if (!movie?.id) {
    return {
      config: null,
      movieWatchAccess: null,
      qualityLocks: {},
      episodeAccess: {},
      episodeQualityLocks: {},
      error: null
    };
  }

  // Try direct Firestore streamingConfigs/{movieId} first (fastest and unredacted for free access)
  const directRes = await fetchStreamingConfigResult(movie.id);
  if (directRes.config) {
    return {
      config: directRes.config,
      movieWatchAccess: null,
      qualityLocks: {},
      episodeAccess: {},
      episodeQualityLocks: {},
      error: null
    };
  }

  // Try server endpoint (useful when Firestore rules block direct reads of legacy streamingConfigs docs)
  try {
    const idToken = await auth.currentUser?.getIdToken().catch(() => null);
    const headers: Record<string, string> = {};
    if (idToken) {
      headers.Authorization = `Bearer ${idToken}`;
    }

    const resp = await fetch(`/api/stream/authorized-config/${encodeURIComponent(movie.id)}`, {
      method: 'GET',
      headers,
      cache: 'no-store'
    });

    if (resp.ok) {
      const json = (await resp.json()) as {
        config?: StreamingConfig | null;
      };
      if (json.config) {
        return {
          config: json.config,
          movieWatchAccess: null,
          qualityLocks: {},
          episodeAccess: {},
          episodeQualityLocks: {},
          error: null
        };
      }
    }
  } catch {
    // Fall back gracefully when offline or static preview
  }

  // Fallback to publicStreamingConfigs mirror without membership redaction
  try {
    const pubSnap = await getDoc(doc(db, PUBLIC_STREAMING_COLLECTION, movie.id));
    if (pubSnap.exists()) {
      const pubConfig = { id: pubSnap.id, ...pubSnap.data() } as StreamingConfig;
      return {
        config: pubConfig,
        movieWatchAccess: null,
        qualityLocks: {},
        episodeAccess: {},
        episodeQualityLocks: {},
        error: null
      };
    }
  } catch {
    // Ignore public fallback failure
  }

  return {
    config: null,
    movieWatchAccess: null,
    qualityLocks: {},
    episodeAccess: {},
    episodeQualityLocks: {},
    error: directRes.error
  };
}

/**
 * Fetches the separate streaming configuration for a movie or TV series from Firestore.
 */
export async function getStreamingConfig(movieId: string): Promise<StreamingConfig | null> {
  const { config } = await fetchStreamingConfigResult(movieId);
  return config;
}

function normalizeQualitySourcesStrict(qualities: QualitySource[]): QualitySource[] {
  const result: QualitySource[] = [];
  for (const q of qualities || []) {
    const label = (q.label || '').trim();
    const rawUrl = (q.url || '').trim();
    if (!label || !rawUrl) continue;
    const qc = classifyPlaybackLink(rawUrl);
    if (!qc.valid) {
      throw new Error(`Invalid URL for ${label}: ${qc.error || 'Enter a valid http:// or https:// direct video URL.'}`);
    }
    if (qc.mode !== 'direct') {
      throw new Error(
        `${label} quality source must be a direct video stream URL (.mp4, .webm, .m3u8, .mpd, or direct CDN stream), not ${qc.providerName || 'an embed/share link'}.`
      );
    }
    result.push({
      label,
      url: qc.normalizedUrl || rawUrl,
      ...(q.enabled === false ? { enabled: false } : {})
    });
  }
  return result;
}

function resolveSaveFields(
  rawUrl: string,
  qualities: QualitySource[],
  explicitProvider?: string,
  explicitType?: StreamType
) {
  const check = classifyPlaybackLink(rawUrl);
  const validQualities: QualitySource[] = [];
  for (const q of qualities || []) {
    const label = (q.label || '').trim();
    const rawQ = (q.url || '').trim();
    if (!label || !rawQ) continue;
    const qc = classifyPlaybackLink(rawQ);
    if (qc.valid && qc.mode === 'direct') {
      validQualities.push({
        label,
        url: qc.normalizedUrl || rawQ,
        ...(q.enabled === false ? { enabled: false } : {})
      });
    }
  }

  const firstEnabledQuality = validQualities.find((q) => q.enabled !== false) || validQualities[0];
  const primaryUrl = check.valid
    ? check.normalizedUrl!
    : firstEnabledQuality?.url || '';

  if (!primaryUrl) {
    throw new Error(check.error || 'Please enter a valid video stream, embed link, or TeraBox share URL.');
  }

  const classified = classifyPlaybackLink(primaryUrl);
  const resolvedType: StreamType =
    classified.providerKey === 'google_drive'
      ? 'embed'
      : explicitType && explicitType !== 'unsupported'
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
    check.providerKey === 'google_drive'
      ? 'embed'
      : explicitBackupType && explicitBackupType !== 'unsupported'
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
    primaryQualityLabel?: string;
    subtitles?: SubtitleTrack[];
    enabled?: boolean;
    /** Optional hint when caller already updated movies/{id} before saving streaming config. */
    previousReleaseStatus?: 'available' | 'unreleased';
    /** Optional hint telling whether the movie already had a usable playback source before this save. */
    previousHadPlaybackSource?: boolean;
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

  // Read existing movie record BEFORE writing so automatic availability detection
  // works reliably for ALL existing movies (even those without releaseStatus).
  const movieRef = doc(db, 'movies', movie.id);
  const movieSnap = await getDoc(movieRef).catch(() => null);
  const existingMovieData = movieSnap?.exists() ? (movieSnap.data() as Partial<MovieItem>) : null;

  const resolvedQualities =
    payload.qualities !== undefined ? primary.validQualities : existing?.qualities || [];
  const resolvedSubtitles =
    payload.subtitles !== undefined ? payload.subtitles : existing?.subtitles || [];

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
    primaryQualityLabel: payload.primaryQualityLabel !== undefined ? payload.primaryQualityLabel : existing?.primaryQualityLabel,
    qualities: resolvedQualities,
    subtitles: resolvedSubtitles,
    episodes: existing?.episodes || {},
    enabled: payload.enabled !== false,
    updatedAt: now,
    updatedBy: auth.currentUser?.email || 'admin'
  });

  await setDoc(doc(db, STREAMING_COLLECTION, movie.id), configDoc, { merge: false });

  const hasValidStream = configDoc.enabled && Boolean(configDoc.streamUrl || configDoc.qualities.length > 0);
  const previouslyHadSource =
    payload.previousHadPlaybackSource !== undefined
      ? payload.previousHadPlaybackSource
      : hasConfiguredPlaybackSource(existingMovieData || movie, existing);
  const wasMarkedUnreleased =
    payload.previousReleaseStatus === 'unreleased' ||
    existingMovieData?.releaseStatus === 'unreleased' ||
    movie.releaseStatus === 'unreleased';

  const shouldAutoRelease = hasValidStream && (wasMarkedUnreleased || !previouslyHadSource);
  const releaseEventId = shouldAutoRelease ? createReleaseEventId(movie.id) : undefined;

  const movieSyncPatch: Record<string, any> = {
    hasStreamingSource: hasValidStream,
    streamingMode: primary.movieMode,
    externalFileId: primary.externalFileId || null,
    streamUrl: '',
    videoSources: [],
    updatedAt: now
  };
  if (shouldAutoRelease && releaseEventId) {
    movieSyncPatch.releaseStatus = 'available';
    movieSyncPatch.releaseEventId = releaseEventId;
    movieSyncPatch.releasedAt = now;
  }
  if (!movieSnap?.exists()) {
    movieSyncPatch.id = movie.id;
    movieSyncPatch.title = movie.title;
    movieSyncPatch.type = movie.type;
    movieSyncPatch.releaseYear = movie.releaseYear || new Date().getFullYear();
    movieSyncPatch.status = movie.status || 'published';
    movieSyncPatch.publishingStatus = movie.publishingStatus || movie.status || 'published';
  }
  await setDoc(movieRef, movieSyncPatch, { merge: true });
  await setDoc(doc(db, PUBLIC_STREAMING_COLLECTION, movie.id), stripUndefined(configDoc));

  // Automatically notify all subscribed users when a previously unavailable movie receives a valid Watch Link.
  if (shouldAutoRelease && releaseEventId) {
    try {
      const mergedMovie: MovieItem = {
        ...movie,
        ...(existingMovieData || {}),
        id: movie.id,
        title: movie.title || existingMovieData?.title || 'Movie',
        posterUrl: movie.posterUrl || existingMovieData?.posterUrl || '',
        slug: movie.slug || existingMovieData?.slug,
        releaseStatus: 'available',
        releaseEventId,
        releasedAt: now,
        hasStreamingSource: true
      };
      await dispatchMovieAvailableNotifications(mergedMovie, releaseEventId);
    } catch (notifyErr) {
      console.error('Automatic movie release notification dispatch failed:', notifyErr);
    }
  }

  return configDoc;
}

/**
 * Updates video quality sources (and optional primary quality label) for a Movie inside `streamingConfigs/{movieId}`.
 */
export async function saveMovieQualitySources(
  movie: MovieItem,
  qualities: QualitySource[],
  options?: { primaryQualityLabel?: string }
): Promise<StreamingConfig> {
  const normalizedQualities = normalizeQualitySourcesStrict(qualities);
  const existing = await getStreamingConfig(movie.id);
  const firstEnabled = normalizedQualities.find((q) => q.enabled !== false) || normalizedQualities[0];
  const candidatePrimaryUrl =
    existing?.originalStreamUrl || existing?.streamUrl || firstEnabled?.url || '';

  if (!candidatePrimaryUrl) {
    throw new Error('Cannot save an empty streaming configuration without a primary stream or quality URL.');
  }

  const primaryCheck = classifyPlaybackLink(candidatePrimaryUrl);
  const resolvedType: StreamType =
    existing?.streamType && existing.streamType !== 'unsupported'
      ? existing.streamType
      : primaryCheck.providerKey === 'google_drive'
        ? 'embed'
        : primaryCheck.type;

  const now = new Date().toISOString();
  const nextPrimaryLabel =
    options?.primaryQualityLabel !== undefined
      ? options.primaryQualityLabel.trim() || undefined
      : existing?.primaryQualityLabel;

  const configDoc: StreamingConfig = stripUndefined({
    id: movie.id,
    movieId: movie.id,
    contentType: movie.type,
    providerName: existing?.providerName || primaryCheck.providerName || 'Direct Stream',
    streamUrl: existing?.streamUrl || candidatePrimaryUrl,
    originalStreamUrl: existing?.originalStreamUrl || candidatePrimaryUrl,
    externalFileId: existing?.externalFileId || primaryCheck.externalFileId,
    streamType: resolvedType,
    embedUrl: existing?.embedUrl || (resolvedType === 'embed' ? primaryCheck.embedUrl : undefined),
    backupStreamUrl: existing?.backupStreamUrl,
    backupStreamType: existing?.backupStreamType,
    backupProviderName: existing?.backupProviderName,
    primaryQualityLabel: nextPrimaryLabel,
    qualities: normalizedQualities,
    subtitles: existing?.subtitles || [],
    episodes: existing?.episodes || {},
    enabled: existing?.enabled !== false,
    updatedAt: now,
    updatedBy: auth.currentUser?.email || 'admin'
  });

  await setDoc(doc(db, STREAMING_COLLECTION, movie.id), configDoc, { merge: false });
  await setDoc(
    doc(db, 'movies', movie.id),
    {
      hasStreamingSource: configDoc.enabled && Boolean(configDoc.streamUrl || configDoc.qualities.length > 0),
      updatedAt: now
    },
    { merge: true }
  );

  await setDoc(doc(db, PUBLIC_STREAMING_COLLECTION, movie.id), stripUndefined(configDoc));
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
  const prevEp = existing?.episodes?.[key];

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
      primaryQualityLabel:
        episodePayload.primaryQualityLabel !== undefined
          ? episodePayload.primaryQualityLabel
          : prevEp?.primaryQualityLabel,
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
  const existingSeriesData = seriesSnap?.exists() ? (seriesSnap.data() as Partial<MovieItem>) : null;
  const previouslyHadSource = hasConfiguredPlaybackSource(existingSeriesData || series, existing);
  const wasMarkedUnreleased =
    existingSeriesData?.releaseStatus === 'unreleased' || series.releaseStatus === 'unreleased';
  const shouldAutoRelease =
    activeEpisodeKeys.length > 0 && (wasMarkedUnreleased || !previouslyHadSource);
  const releaseEventId = shouldAutoRelease ? createReleaseEventId(series.id) : undefined;

  const seriesSyncPatch: Record<string, any> = {
    hasStreamingSource: activeEpisodeKeys.length > 0,
    streamingEpisodeKeys: activeEpisodeKeys,
    updatedAt: now
  };
  if (shouldAutoRelease && releaseEventId) {
    seriesSyncPatch.releaseStatus = 'available';
    seriesSyncPatch.releaseEventId = releaseEventId;
    seriesSyncPatch.releasedAt = now;
  }
  if (!seriesSnap?.exists()) {
    seriesSyncPatch.id = series.id;
    seriesSyncPatch.title = series.title;
    seriesSyncPatch.type = series.type;
    seriesSyncPatch.releaseYear = series.releaseYear || new Date().getFullYear();
    seriesSyncPatch.status = series.status || 'published';
    seriesSyncPatch.publishingStatus = series.publishingStatus || series.status || 'published';
  }
  await setDoc(seriesRef, seriesSyncPatch, { merge: true });
  await setDoc(doc(db, PUBLIC_STREAMING_COLLECTION, series.id), stripUndefined(configDoc));

  if (shouldAutoRelease && releaseEventId) {
    try {
      const mergedSeries: MovieItem = {
        ...series,
        ...(existingSeriesData || {}),
        id: series.id,
        title: series.title || existingSeriesData?.title || 'Series',
        posterUrl: series.posterUrl || existingSeriesData?.posterUrl || '',
        slug: series.slug || existingSeriesData?.slug,
        releaseStatus: 'available',
        releaseEventId,
        releasedAt: now,
        hasStreamingSource: true
      };
      await dispatchMovieAvailableNotifications(mergedSeries, releaseEventId);
    } catch (notifyErr) {
      console.error('Automatic series release notification dispatch failed:', notifyErr);
    }
  }

  return configDoc;
}

/**
 * Updates video quality sources (and optional primary quality label) for a single Episode inside `streamingConfigs/{seriesId}`.
 */
export async function saveEpisodeQualitySources(
  series: MovieItem,
  seasonNumber: number,
  episodeNumber: number,
  qualities: QualitySource[],
  options?: { primaryQualityLabel?: string }
): Promise<StreamingConfig> {
  const normalizedQualities = normalizeQualitySourcesStrict(qualities);
  const existing = await getStreamingConfig(series.id);
  const key = getEpisodeConfigKey(seasonNumber, episodeNumber);
  const prevEp = existing?.episodes?.[key];
  const firstEnabled = normalizedQualities.find((q) => q.enabled !== false) || normalizedQualities[0];
  const candidatePrimaryUrl =
    prevEp?.originalStreamUrl || prevEp?.streamUrl || firstEnabled?.url || '';

  if (!candidatePrimaryUrl) {
    throw new Error('Cannot save episode qualities without an existing stream link or a valid video quality URL.');
  }

  const primaryCheck = classifyPlaybackLink(candidatePrimaryUrl);
  const resolvedType: StreamType =
    prevEp?.streamType && prevEp.streamType !== 'unsupported'
      ? prevEp.streamType
      : primaryCheck.providerKey === 'google_drive'
        ? 'embed'
        : primaryCheck.type;

  const now = new Date().toISOString();
  const nextPrimaryLabel =
    options?.primaryQualityLabel !== undefined
      ? options.primaryQualityLabel.trim() || undefined
      : prevEp?.primaryQualityLabel;

  const episodesMap: Record<string, EpisodeStreamingConfig> = {
    ...(existing?.episodes || {}),
    [key]: stripUndefined({
      seasonNumber,
      episodeNumber,
      providerName: prevEp?.providerName || primaryCheck.providerName || 'Direct Stream',
      streamUrl: prevEp?.streamUrl || candidatePrimaryUrl,
      originalStreamUrl: prevEp?.originalStreamUrl || candidatePrimaryUrl,
      externalFileId: prevEp?.externalFileId || primaryCheck.externalFileId,
      streamType: resolvedType,
      embedUrl: prevEp?.embedUrl || (resolvedType === 'embed' ? primaryCheck.embedUrl : undefined),
      backupStreamUrl: prevEp?.backupStreamUrl,
      backupStreamType: prevEp?.backupStreamType,
      backupProviderName: prevEp?.backupProviderName,
      primaryQualityLabel: nextPrimaryLabel,
      qualities: normalizedQualities,
      subtitles: prevEp?.subtitles || [],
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
    providerName: existing?.providerName || 'Direct Stream',
    streamUrl: existing?.streamUrl || '',
    streamType: existing?.streamType || 'mp4',
    qualities: existing?.qualities || [],
    subtitles: existing?.subtitles || [],
    episodes: episodesMap,
    enabled: existing?.enabled !== false,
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

  await setDoc(doc(db, PUBLIC_STREAMING_COLLECTION, series.id), stripUndefined(configDoc));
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
  isFileHost?: boolean;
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
  isFileHost?: boolean;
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
  const isDrive = classified.providerKey === 'google_drive';
  const typeToUse: StreamType =
    isDrive
      ? 'embed'
      : explicitType && explicitType !== 'unsupported'
        ? explicitType
        : classified.type;
  const modeToUse: BackupPlaybackTarget['mode'] =
    typeToUse === 'terabox_share'
      ? 'terabox_share'
      : typeToUse === 'embed'
        ? 'embed'
        : typeToUse === 'external_share'
          ? 'external_share'
          : 'direct';
  const playbackUrl = classified.normalizedUrl;
  return {
    mode: modeToUse,
    streamType: typeToUse,
    streamUrl: playbackUrl,
    originalUrl: classified.normalizedUrl,
    externalFileId: classified.externalFileId,
    isGoogleDrive: isDrive,
    isFileHost: classified.providerKey === 'filehost',
    embedUrl: modeToUse === 'embed' ? classified.embedUrl : undefined,
    providerName: explicitProvider || classified.providerName,
    isTeraBox: classified.isTeraBox || modeToUse === 'terabox_share'
  };
}

/**
 * Resolves the effective playback config for a movie or specific TV episode,
 * classifying direct streams (MP4/WebM/HLS/DASH), official embeds (YouTube/Vimeo/etc.),
 * TeraBox share links, external share links, and backup failover links,
 * while flagging Google Drive sharing links as incompatible instead of fake direct streams.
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
    const trimmedUrl = (url || '').trim();
    const classified = classifyPlaybackLink(trimmedUrl);
    const backupTarget = buildBackupTarget(backupUrl, backupExplicitType, backupExplicitProvider);
    const isGoogleDrive =
      classified.providerKey === 'google_drive' || (!trimmedUrl && Boolean(savedExternalFileId));

    if (isGoogleDrive) {
      const driveFileId = classified.externalFileId || savedExternalFileId;
      if (driveFileId && (classified.valid || !trimmedUrl)) {
        const driveEmbedUrl =
          classified.embedUrl || `https://drive.google.com/file/d/${driveFileId}/preview`;
        const driveOriginalUrl =
          classified.normalizedUrl || trimmedUrl || `https://drive.google.com/file/d/${driveFileId}/view`;
        return {
          hasSource: true,
          mode: 'embed',
          streamType: 'embed',
          isTeraBox: false,
          isGoogleDrive: true,
          externalFileId: driveFileId,
          originalUrl: driveOriginalUrl,
          providerName: providerName || 'Google Drive',
          streamUrl: driveOriginalUrl,
          embedUrl: driveEmbedUrl,
          backupTarget,
          qualities: [],
          subtitles: []
        };
      }
    }

    if (!classified.valid || classified.mode === 'unsupported') {
      if (backupTarget) {
        return {
          hasSource: true,
          mode: backupTarget.mode,
          streamType: backupTarget.streamType,
          isTeraBox: backupTarget.isTeraBox,
          isGoogleDrive: Boolean(backupTarget.isGoogleDrive),
          isFileHost: Boolean(backupTarget.isFileHost),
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
        isGoogleDrive,
        externalFileId: classified.externalFileId || savedExternalFileId,
        originalUrl: classified.normalizedUrl || trimmedUrl,
        providerName: isGoogleDrive ? 'Google Drive' : classified.providerName,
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

    if (classified.mode === 'terabox_share' || explicitType === 'terabox_share') {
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
    const effectivePlaybackUrl = classified.normalizedUrl || trimmedUrl;

    return {
      hasSource: true,
      mode: effectiveMode,
      streamType: effectiveType,
      isTeraBox: classified.isTeraBox || effectiveMode === 'terabox_share',
      isGoogleDrive: false,
      isFileHost: classified.providerKey === 'filehost',
      externalFileId: classified.externalFileId,
      originalUrl: effectivePlaybackUrl,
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
    if (
      epCfg &&
      (epCfg.originalStreamUrl ||
        epCfg.streamUrl ||
        epCfg.qualities?.length > 0 ||
        epCfg.backupStreamUrl ||
        epCfg.externalFileId)
    ) {
      const firstEnabledEpQuality = (epCfg.qualities || []).find((q) => q.enabled !== false && Boolean(q.url));
      const targetUrl =
        epCfg.originalStreamUrl ||
        epCfg.streamUrl ||
        firstEnabledEpQuality?.url ||
        epCfg.backupStreamUrl ||
        '';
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
    if (epObj?.originalStreamUrl || epObj?.streamUrl || epObj?.externalFileId) {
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
    (config.originalStreamUrl ||
      config.streamUrl ||
      config.qualities?.length > 0 ||
      config.backupStreamUrl ||
      config.externalFileId)
  ) {
    const firstEnabledMovieQuality = (config.qualities || []).find((q) => q.enabled !== false && Boolean(q.url));
    const targetUrl =
      config.originalStreamUrl ||
      config.streamUrl ||
      firstEnabledMovieQuality?.url ||
      config.backupStreamUrl ||
      '';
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
