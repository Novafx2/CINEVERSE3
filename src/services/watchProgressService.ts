import { MovieItem } from '../types/movie';
import { auth } from '../lib/firebase';
import { isPublishedContent } from './searchService';
import {
  safeLocalStorageGetItem,
  safeLocalStorageRemoveItem,
  safeLocalStorageSetItem
} from '../utils/safeBrowser';

export const GUEST_WATCH_PROGRESS_KEY = 'cineverse_guest_watch_progress';
export const MAX_STORED_PROGRESS_ITEMS = 60;
export const COMPLETION_RATIO_THRESHOLD = 0.95;
export const MIN_DURATION_FOR_RATIO_COMPLETION = 30;
export const MIN_ACTIVE_POSITION_SECONDS = 1;

export interface WatchProgressItem {
  progressKey: string;
  movieId: string;
  contentType: 'movie' | 'tv';
  seasonIdx: number;
  episodeIdx: number;
  position: number;
  duration: number;
  percent: number;
  completed: boolean;
  updatedAt: string;
}

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write'
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId: string | undefined;
    email: string | null | undefined;
    emailVerified: boolean | undefined;
    isAnonymous: boolean | undefined;
    providerInfo: Array<{
      providerId: string;
      displayName: string | null;
      email: string | null;
      photoUrl: string | null;
    }>;
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): FirestoreErrorInfo {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    operationType,
    path,
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      providerInfo:
        auth.currentUser?.providerData.map(provider => ({
          providerId: provider.providerId,
          displayName: provider.displayName,
          email: provider.email,
          photoUrl: provider.photoURL
        })) || []
    }
  };
  console.error('Firestore Operation Error:', JSON.stringify(errInfo));
  return errInfo;
}

/**
 * Generates deterministic Firestore document key & lookup key per movie or TV episode.
 */
export function buildProgressKey(
  movieId: string,
  seasonIdx = 0,
  episodeIdx = 0,
  isTv = false
): string {
  const cleanId = (movieId || '').trim();
  if (!isTv) return cleanId;
  return `${cleanId}_s${Math.max(0, Math.floor(seasonIdx))}_e${Math.max(0, Math.floor(episodeIdx))}`;
}

/**
 * Extracts base movieId and optional season/episode indices from either explicit fields or legacy key.
 */
export function parseProgressKeyMetadata(
  rawKey: string,
  explicitMovieId?: string,
  explicitSeasonIdx?: number,
  explicitEpisodeIdx?: number,
  explicitContentType?: string
): {
  progressKey: string;
  movieId: string;
  contentType: 'movie' | 'tv';
  seasonIdx: number;
  episodeIdx: number;
} {
  const safeKey = (rawKey || explicitMovieId || '').trim();
  const episodeMatch = safeKey.match(/^(.*)_s(\d+)_e(\d+)$/);
  const explicitMatch =
    typeof explicitMovieId === 'string' ? explicitMovieId.match(/^(.*)_s(\d+)_e(\d+)$/) : null;

  const isTv =
    explicitContentType === 'tv' || Boolean(episodeMatch) || Boolean(explicitMatch);

  const baseMovieId = episodeMatch
    ? episodeMatch[1]
    : explicitMatch
      ? explicitMatch[1]
      : (explicitMovieId || safeKey).trim();

  const seasonIdx =
    typeof explicitSeasonIdx === 'number' && Number.isFinite(explicitSeasonIdx)
      ? Math.max(0, Math.floor(explicitSeasonIdx))
      : episodeMatch
        ? parseInt(episodeMatch[2], 10)
        : explicitMatch
          ? parseInt(explicitMatch[2], 10)
          : 0;

  const episodeIdx =
    typeof explicitEpisodeIdx === 'number' && Number.isFinite(explicitEpisodeIdx)
      ? Math.max(0, Math.floor(explicitEpisodeIdx))
      : episodeMatch
        ? parseInt(episodeMatch[3], 10)
        : explicitMatch
          ? parseInt(explicitMatch[3], 10)
          : 0;

  const normalizedKey = isTv ? `${baseMovieId}_s${seasonIdx}_e${episodeIdx}` : baseMovieId;

  return {
    progressKey: safeKey || normalizedKey,
    movieId: baseMovieId,
    contentType: isTv ? 'tv' : 'movie',
    seasonIdx,
    episodeIdx
  };
}

export function computeProgressPercent(
  position: number,
  duration: number,
  completed = false
): number {
  if (completed) return 100;
  if (!Number.isFinite(duration) || duration <= 0 || !Number.isFinite(position) || position <= 0) {
    return 0;
  }
  const raw = Math.round((position / duration) * 100);
  if (raw <= 0 && position >= MIN_ACTIVE_POSITION_SECONDS) return 1;
  return Math.min(100, Math.max(0, raw));
}

export function isProgressCompleted(
  position: number,
  duration: number,
  explicitCompleted = false
): boolean {
  if (explicitCompleted) return true;
  if (!Number.isFinite(duration) || duration < MIN_DURATION_FOR_RATIO_COMPLETION) {
    return false;
  }
  if (!Number.isFinite(position) || position <= 0) return false;
  return position / duration >= COMPLETION_RATIO_THRESHOLD;
}

export function normalizeWatchProgressItem(
  docId: string,
  raw: Record<string, any>
): WatchProgressItem | null {
  if (!raw || typeof raw !== 'object') return null;

  const meta = parseProgressKeyMetadata(
    typeof raw.progressKey === 'string' && raw.progressKey.trim() ? raw.progressKey : docId,
    typeof raw.movieId === 'string' ? raw.movieId : undefined,
    typeof raw.seasonIdx === 'number' ? raw.seasonIdx : undefined,
    typeof raw.episodeIdx === 'number' ? raw.episodeIdx : undefined,
    typeof raw.contentType === 'string' ? raw.contentType : undefined
  );

  if (!meta.progressKey || !meta.movieId) return null;

  const rawDuration = Number(raw.duration);
  const rawPosition = Number(raw.position);
  if (!Number.isFinite(rawDuration) || rawDuration <= 0) return null;

  const clampedDuration = Math.min(86400, Math.max(1, rawDuration));
  const clampedPosition = Number.isFinite(rawPosition)
    ? Math.min(clampedDuration, Math.max(0, rawPosition))
    : 0;

  const completed = isProgressCompleted(
    clampedPosition,
    clampedDuration,
    Boolean(raw.completed)
  );
  const finalPosition = completed ? clampedDuration : clampedPosition;
  const percent = computeProgressPercent(finalPosition, clampedDuration, completed);

  const updatedAt =
    typeof raw.updatedAt === 'string' && !Number.isNaN(Date.parse(raw.updatedAt))
      ? raw.updatedAt
      : new Date().toISOString();

  return {
    progressKey: meta.progressKey,
    movieId: meta.movieId,
    contentType: meta.contentType,
    seasonIdx: meta.seasonIdx,
    episodeIdx: meta.episodeIdx,
    position: Math.round(finalPosition * 100) / 100,
    duration: Math.round(clampedDuration * 100) / 100,
    percent,
    completed,
    updatedAt
  };
}

export function createWatchProgressRecord(input: {
  progressKey: string;
  movieId?: string;
  contentType?: 'movie' | 'tv';
  seasonIdx?: number;
  episodeIdx?: number;
  position: number;
  duration: number;
  completed?: boolean;
  updatedAt?: string;
}): WatchProgressItem | null {
  return normalizeWatchProgressItem(input.progressKey, {
    progressKey: input.progressKey,
    movieId: input.movieId,
    contentType: input.contentType,
    seasonIdx: input.seasonIdx,
    episodeIdx: input.episodeIdx,
    position: input.position,
    duration: input.duration,
    completed: input.completed,
    updatedAt: input.updatedAt || new Date().toISOString()
  });
}

/**
 * Parses typical runtime strings ("2h 18m", "135 min", "45m", "01:42:30") to seconds.
 */
export function parseRuntimeToSeconds(rawRuntime?: string): number {
  const value = (rawRuntime || '').trim().toLowerCase();
  if (!value) return 5400;

  // HH:MM:SS or MM:SS
  const colonMatch = value.match(/^(\d{1,2}):(\d{1,2})(?::(\d{1,2}))?$/);
  if (colonMatch) {
    if (colonMatch[3] !== undefined) {
      const h = parseInt(colonMatch[1], 10);
      const m = parseInt(colonMatch[2], 10);
      const s = parseInt(colonMatch[3], 10);
      const total = h * 3600 + m * 60 + s;
      if (total > 0) return total;
    } else {
      const m = parseInt(colonMatch[1], 10);
      const s = parseInt(colonMatch[2], 10);
      const total = m * 60 + s;
      if (total > 0) return total;
    }
  }

  let totalSeconds = 0;
  const hrs = value.match(/(\d+(?:\.\d+)?)\s*(?:h|hr|hrs|hour|hours)\b/);
  const mins = value.match(/(\d+(?:\.\d+)?)\s*(?:m|min|mins|minute|minutes)\b/);
  const secs = value.match(/(\d+(?:\.\d+)?)\s*(?:s|sec|secs|second|seconds)\b/);

  if (hrs) totalSeconds += Math.round(parseFloat(hrs[1]) * 3600);
  if (mins) totalSeconds += Math.round(parseFloat(mins[1]) * 60);
  if (secs) totalSeconds += Math.round(parseFloat(secs[1]));

  if (totalSeconds > 0) return totalSeconds;

  const bareNumber = value.match(/^(\d{1,3})$/);
  if (bareNumber) {
    const num = parseInt(bareNumber[1], 10);
    if (num > 0) return num * 60;
  }

  return 5400;
}

export function trimProgressMap(
  map: Record<string, WatchProgressItem>,
  maxItems = MAX_STORED_PROGRESS_ITEMS
): Record<string, WatchProgressItem> {
  const entries = Object.entries(map);
  if (entries.length <= maxItems) return map;

  entries.sort((a, b) => {
    const tsA = Date.parse(a[1].updatedAt) || 0;
    const tsB = Date.parse(b[1].updatedAt) || 0;
    return tsB - tsA;
  });

  return Object.fromEntries(entries.slice(0, maxItems));
}

export function upsertProgressMap(
  prev: Record<string, WatchProgressItem>,
  item: WatchProgressItem
): Record<string, WatchProgressItem> {
  const next = {
    ...prev,
    [item.progressKey]: item
  };
  return trimProgressMap(next);
}

export function readGuestWatchProgress(): Record<string, WatchProgressItem> {
  try {
    const raw = safeLocalStorageGetItem(GUEST_WATCH_PROGRESS_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return {};

    const result: Record<string, WatchProgressItem> = {};
    for (const [k, v] of Object.entries(parsed)) {
      const normalized = normalizeWatchProgressItem(k, v as Record<string, any>);
      if (normalized) {
        result[normalized.progressKey] = normalized;
      }
    }
    return trimProgressMap(result);
  } catch {
    return {};
  }
}

export function writeGuestWatchProgress(map: Record<string, WatchProgressItem>): void {
  try {
    const trimmed = trimProgressMap(map);
    safeLocalStorageSetItem(GUEST_WATCH_PROGRESS_KEY, JSON.stringify(trimmed));
  } catch {
    // Ignore localStorage quota or private mode failures
  }
}

export function clearGuestWatchProgress(): void {
  safeLocalStorageRemoveItem(GUEST_WATCH_PROGRESS_KEY);
}

/**
 * Safely merges guest progress into remote Firestore progress using newest `updatedAt`
 * so logging in never overwrites newer remote checkpoints or creates duplicates.
 */
export function mergeGuestAndRemoteProgress(
  guestMap: Record<string, WatchProgressItem>,
  remoteMap: Record<string, WatchProgressItem>
): {
  mergedMap: Record<string, WatchProgressItem>;
  itemsToUpload: WatchProgressItem[];
} {
  const mergedMap: Record<string, WatchProgressItem> = { ...remoteMap };
  const itemsToUpload: WatchProgressItem[] = [];

  for (const [key, guestItem] of Object.entries(guestMap)) {
    const remoteItem = remoteMap[key];
    if (!remoteItem) {
      mergedMap[key] = guestItem;
      itemsToUpload.push(guestItem);
      continue;
    }
    const guestTs = Date.parse(guestItem.updatedAt) || 0;
    const remoteTs = Date.parse(remoteItem.updatedAt) || 0;
    if (guestTs > remoteTs) {
      mergedMap[key] = guestItem;
      itemsToUpload.push(guestItem);
    }
  }

  return {
    mergedMap: trimProgressMap(mergedMap),
    itemsToUpload
  };
}

/**
 * Returns the most recent active (non-completed) progress entry for a given movie/series ID.
 */
export function getLatestMovieProgress(
  movieId: string,
  progressMap: Record<string, WatchProgressItem>
): WatchProgressItem | undefined {
  let latest: WatchProgressItem | undefined;
  let latestTs = -1;

  for (const entry of Object.values(progressMap)) {
    if (!entry || entry.completed) continue;
    if (entry.position < MIN_ACTIVE_POSITION_SECONDS && entry.percent <= 0) continue;
    if (entry.movieId !== movieId && !entry.progressKey.startsWith(`${movieId}_s`)) {
      continue;
    }
    const ts = Date.parse(entry.updatedAt) || 0;
    if (ts > latestTs) {
      latestTs = ts;
      latest = entry;
    }
  }

  return latest;
}

export interface ContinueWatchingEntry {
  movie: MovieItem;
  progress: WatchProgressItem;
}

/**
 * Resolves deduplicated, active Continue Watching entries sorted most-recently-watched first.
 */
export function getActiveContinueWatchingEntries(
  movies: MovieItem[],
  progressMap: Record<string, WatchProgressItem>
): ContinueWatchingEntry[] {
  const published = movies.filter(isPublishedContent);
  const byMovie = new Map<string, ContinueWatchingEntry>();

  for (const movie of published) {
    const latest = getLatestMovieProgress(movie.id, progressMap);
    if (!latest) continue;
    byMovie.set(movie.id, { movie, progress: latest });
  }

  return Array.from(byMovie.values()).sort((a, b) => {
    const tsA = Date.parse(a.progress.updatedAt) || 0;
    const tsB = Date.parse(b.progress.updatedAt) || 0;
    return tsB - tsA;
  });
}
