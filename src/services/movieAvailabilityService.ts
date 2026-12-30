import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  where,
  writeBatch
} from 'firebase/firestore';
import { User } from 'firebase/auth';
import { db } from '../lib/firebase';
import { MovieItem } from '../types/movie';
import { UserNotificationRecord } from '../types/membership';
import { getWatchCanonicalPath } from '../data/seoKeywords';
import { handleFirestoreError, OperationType } from './watchProgressService';

export const MOVIE_SUBSCRIPTIONS_COLLECTION = 'movieNotificationSubscriptions';
export const USER_NOTIFICATIONS_COLLECTION = 'userNotifications';

export const NOTIFY_SUBSCRIBED_CONFIRMATION =
  "You're subscribed! We'll notify you as soon as this movie is available on CINEVERSE.";

export interface MovieNotificationSubscription {
  id: string;
  movieId: string;
  userId: string;
  userEmail?: string | null;
  movieTitle: string;
  moviePoster?: string | null;
  status: 'subscribed' | 'notified';
  notifiedReleaseEventId?: string | null;
  notifiedAt?: string | null;
  createdAt: string;
  updatedAt?: unknown;
}

export interface MovieAvailabilityDispatchResult {
  releaseEventId: string;
  totalSubscribers: number;
  notifiedCount: number;
  skippedCount: number;
  failedCount: number;
}

/**
 * Returns true if a URL string is a trimmed, non-empty http(s) playback link.
 */
export function hasUsablePlaybackUrl(value: unknown): boolean {
  if (typeof value !== 'string') return false;
  const trimmed = value.trim();
  return trimmed.length > 0 && /^https?:\/\//i.test(trimmed);
}

/**
 * Checks every real playback-source field on a movie/series document and optional
 * loaded streaming configuration to determine whether a usable playback source exists.
 *
 * Fields checked on MovieItem:
 *  - `streamUrl`, `originalStreamUrl`
 *  - `videoSources[]`
 *  - `externalFileId`
 *  - `hasStreamingSource === true`
 *  - `streamingEpisodeKeys[]`
 *  - `seasons[].episodes[]` (`streamUrl`, `originalStreamUrl`, `externalFileId`)
 *
 * Fields checked on StreamingConfig (when provided):
 *  - `enabled !== false`
 *  - `streamUrl`, `originalStreamUrl`, `embedUrl`, `externalFileId`
 *  - `qualities[]` (`enabled !== false && usable url`)
 *  - `episodes{}` (`streamUrl`, `originalStreamUrl`, `embedUrl`, `externalFileId`, `qualities[]`)
 */
export function hasConfiguredPlaybackSource(
  movie?: Partial<MovieItem> | null,
  streamingConfig?: {
    enabled?: boolean;
    streamUrl?: string;
    originalStreamUrl?: string;
    embedUrl?: string;
    externalFileId?: string;
    qualities?: Array<{ url?: string; enabled?: boolean }>;
    episodes?: Record<
      string,
      {
        streamUrl?: string;
        originalStreamUrl?: string;
        embedUrl?: string;
        externalFileId?: string;
        qualities?: Array<{ url?: string; enabled?: boolean }>;
      }
    >;
  } | null
): boolean {
  if (!movie) return false;

  const hasConfigObject = streamingConfig !== undefined && streamingConfig !== null;
  if (hasConfigObject) {
    if (streamingConfig.enabled === false) return false;
    const cfgDirect =
      hasUsablePlaybackUrl(streamingConfig.streamUrl) ||
      hasUsablePlaybackUrl(streamingConfig.originalStreamUrl) ||
      hasUsablePlaybackUrl(streamingConfig.embedUrl) ||
      (typeof streamingConfig.externalFileId === 'string' &&
        streamingConfig.externalFileId.trim().length > 0);
    const cfgQualities =
      Array.isArray(streamingConfig.qualities) &&
      streamingConfig.qualities.some((q) => q && q.enabled !== false && hasUsablePlaybackUrl(q.url));
    const cfgEpisodes =
      Boolean(streamingConfig.episodes) &&
      Object.values(streamingConfig.episodes || {}).some(
        (ep) =>
          ep &&
          (hasUsablePlaybackUrl(ep.streamUrl) ||
            hasUsablePlaybackUrl(ep.originalStreamUrl) ||
            hasUsablePlaybackUrl(ep.embedUrl) ||
            (typeof ep.externalFileId === 'string' && ep.externalFileId.trim().length > 0) ||
            (Array.isArray(ep.qualities) &&
              ep.qualities.some((q) => q && q.enabled !== false && hasUsablePlaybackUrl(q.url))))
      );
    if (cfgDirect || cfgQualities || cfgEpisodes) {
      return true;
    }
  }

  const hasMovieDirect =
    hasUsablePlaybackUrl(movie.streamUrl) ||
    hasUsablePlaybackUrl(movie.originalStreamUrl) ||
    (Array.isArray(movie.videoSources) && movie.videoSources.some(hasUsablePlaybackUrl)) ||
    (typeof movie.externalFileId === 'string' && movie.externalFileId.trim().length > 0);

  if (hasMovieDirect) return true;

  const hasMovieEpisodeSource =
    Array.isArray(movie.seasons) &&
    movie.seasons.some(
      (s) =>
        Array.isArray(s?.episodes) &&
        s.episodes.some(
          (ep) =>
            hasUsablePlaybackUrl(ep?.streamUrl) ||
            hasUsablePlaybackUrl(ep?.originalStreamUrl) ||
            (typeof ep?.externalFileId === 'string' && ep.externalFileId.trim().length > 0)
        )
    );

  if (hasMovieEpisodeSource) return true;

  // For TV series where publicStreamingConfigs may hold blank episode placeholders while
  // episode links live on the movie doc or streamingEpisodeKeys mirror.
  if (
    movie.hasStreamingSource === true ||
    (Array.isArray(movie.streamingEpisodeKeys) && movie.streamingEpisodeKeys.length > 0)
  ) {
    // Only trust hasStreamingSource when streamingConfig wasn't explicitly returned empty for a movie.
    if (!hasConfigObject || movie.type === 'tv') {
      return true;
    }
  }

  return false;
}

/**
 * Automatically determines whether a title should show "Notify Me When Available"
 * instead of "Watch Now" / "Download Now".
 *
 * Returns `true` if:
 *  - Admin explicitly marked `releaseStatus === 'unreleased'`, OR
 *  - The movie has NO configured, usable playback source (including existing movies
 *    uploaded before this feature was added).
 */
export function isMovieUnreleased(
  movie?: Partial<MovieItem> | null,
  streamingConfig?: Parameters<typeof hasConfiguredPlaybackSource>[1]
): boolean {
  if (!movie) return false;
  if (movie.releaseStatus === 'unreleased') return true;
  return !hasConfiguredPlaybackSource(movie, streamingConfig);
}

function stableHash(input: string): string {
  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b9;
  for (let i = 0; i < input.length; i += 1) {
    const ch = input.charCodeAt(i);
    h1 ^= ch;
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= ch + i;
    h2 = Math.imul(h2, 0x85ebca6b);
  }
  const p1 = (h1 >>> 0).toString(36).padStart(7, '0');
  const p2 = (h2 >>> 0).toString(36).padStart(7, '0');
  return `${p1}${p2}`.slice(0, 12);
}

function sanitizeSlugSegment(input: string, maxLen = 14): string {
  const cleaned = String(input || '').replace(/[^a-zA-Z0-9]/g, '').slice(0, maxLen);
  return cleaned || 'x';
}

/**
 * Deterministic subscription ID matching `^sub_[a-zA-Z0-9_\-]+$` (len 10..128).
 * Guarantees one subscription document per (movieId, userId).
 */
export function buildMovieSubId(movieId: string, userId: string): string {
  return `sub_${sanitizeSlugSegment(movieId, 12)}_${stableHash(movieId)}_${sanitizeSlugSegment(userId, 12)}_${stableHash(userId)}`;
}

/**
 * Deterministic notification ID matching `^notif_[a-zA-Z0-9_\-]+$` (len 10..80).
 * Guarantees strictly one release notification per (movieId, userId, releaseEventId).
 */
export function buildMovieAvailNotifId(
  movieId: string,
  userId: string,
  releaseEventId: string
): string {
  return `notif_mv_${stableHash(movieId)}_${stableHash(userId)}_${stableHash(releaseEventId)}`;
}

/** Generates a compact unique release event ID for a movie transition to available. */
export function createReleaseEventId(movieId: string): string {
  const ts = Date.now().toString(36);
  return `rel_${stableHash(movieId).slice(0, 8)}_${ts}`.slice(0, 80);
}

/**
 * Subscribes a signed-in user to be notified when an unreleased movie becomes available.
 * Idempotent: returns `alreadySubscribed: true` if an active subscription already exists.
 */
export async function subscribeToMovieAvailability(
  movie: MovieItem,
  user: User
): Promise<{ alreadySubscribed: boolean; subscription: MovieNotificationSubscription }> {
  const subId = buildMovieSubId(movie.id, user.uid);
  const path = `${MOVIE_SUBSCRIPTIONS_COLLECTION}/${subId}`;
  const ref = doc(db, MOVIE_SUBSCRIPTIONS_COLLECTION, subId);

  try {
    const existing = await getDoc(ref);
    if (existing.exists()) {
      const data = existing.data() as MovieNotificationSubscription;
      if (data.status === 'subscribed') {
        return { alreadySubscribed: true, subscription: data };
      }
      // If previously notified from an earlier event and user re-subscribes after movie was re-marked unreleased,
      // remove the stale record first so create rule passes cleanly.
      await deleteDoc(ref);
    }

    const nowIso = new Date().toISOString();
    const cleanTitle = (movie.title || '').trim().slice(0, 200) || 'Untitled Movie';
    const trimmedPoster = (movie.posterUrl || '').trim();
    const cleanPoster = trimmedPoster ? trimmedPoster.slice(0, 1000) : null;
    const trimmedEmail = (user.email || '').trim();
    const cleanEmail = trimmedEmail ? trimmedEmail.slice(0, 160) : null;

    const record: MovieNotificationSubscription = {
      id: subId,
      movieId: movie.id,
      userId: user.uid,
      userEmail: cleanEmail,
      movieTitle: cleanTitle,
      moviePoster: cleanPoster,
      status: 'subscribed',
      notifiedReleaseEventId: null,
      notifiedAt: null,
      createdAt: nowIso
    };

    await setDoc(ref, {
      ...record,
      updatedAt: serverTimestamp()
    });

    return { alreadySubscribed: false, subscription: record };
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
    throw err;
  }
}

/** Cancels a signed-in user's release alert subscription for a movie. */
export async function unsubscribeFromMovieAvailability(
  movieId: string,
  userId: string
): Promise<void> {
  const subId = buildMovieSubId(movieId, userId);
  const path = `${MOVIE_SUBSCRIPTIONS_COLLECTION}/${subId}`;
  try {
    await deleteDoc(doc(db, MOVIE_SUBSCRIPTIONS_COLLECTION, subId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
    throw err;
  }
}

/** Checks whether the signed-in user is actively subscribed to a specific movie. */
export async function getUserMovieSubscription(
  movieId: string,
  userId: string
): Promise<MovieNotificationSubscription | null> {
  const subId = buildMovieSubId(movieId, userId);
  const path = `${MOVIE_SUBSCRIPTIONS_COLLECTION}/${subId}`;
  try {
    const snap = await getDoc(doc(db, MOVIE_SUBSCRIPTIONS_COLLECTION, subId));
    if (!snap.exists()) return null;
    return snap.data() as MovieNotificationSubscription;
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, path);
    return null;
  }
}

/**
 * Single real-time listener per signed-in user returning all movie IDs with active release alerts.
 * Quota-efficient: one query powers every Notify Me button across the catalog.
 */
export function subscribeUserMovieNotificationIds(
  userId: string,
  onUpdate: (movieIds: Set<string>) => void,
  onError?: (err: Error) => void
): () => void {
  const q = query(
    collection(db, MOVIE_SUBSCRIPTIONS_COLLECTION),
    where('userId', '==', userId)
  );
  return onSnapshot(
    q,
    (snap) => {
      const ids = new Set<string>();
      for (const d of snap.docs) {
        const data = d.data() as Partial<MovieNotificationSubscription>;
        if (data.status === 'subscribed' && typeof data.movieId === 'string' && data.movieId) {
          ids.add(data.movieId);
        }
      }
      onUpdate(ids);
    },
    (err) => {
      handleFirestoreError(err, OperationType.LIST, MOVIE_SUBSCRIPTIONS_COLLECTION);
      onError?.(err);
    }
  );
}

/**
 * Admin-only: fetches all active subscribers for a given movie and dispatches
 * deduplicated `movie_available` in-app notifications in `userNotifications`.
 */
export async function dispatchMovieAvailableNotifications(
  movie: MovieItem,
  releaseEventIdInput?: string
): Promise<MovieAvailabilityDispatchResult> {
  const releaseEventId = (releaseEventIdInput || createReleaseEventId(movie.id)).slice(0, 80);
  const result: MovieAvailabilityDispatchResult = {
    releaseEventId,
    totalSubscribers: 0,
    notifiedCount: 0,
    skippedCount: 0,
    failedCount: 0
  };

  try {
    const q = query(
      collection(db, MOVIE_SUBSCRIPTIONS_COLLECTION),
      where('movieId', '==', movie.id)
    );
    const snap = await getDocs(q);
    result.totalSubscribers = snap.size;
    if (snap.empty) return result;

    const nowIso = new Date().toISOString();
    const cleanTitle = (movie.title || 'Movie').trim().slice(0, 200);
    const message = `${cleanTitle} is now available to watch on CINEVERSE!`.slice(0, 500);
    const poster = movie.posterUrl ? movie.posterUrl.trim().slice(0, 1000) : null;
    const actionUrl = getWatchCanonicalPath(movie).slice(0, 500);

    const eligible: Array<{
      subId: string;
      userId: string;
      notifId: string;
    }> = [];

    for (const d of snap.docs) {
      const data = d.data() as Partial<MovieNotificationSubscription>;
      if (!data.userId || typeof data.userId !== 'string') {
        result.skippedCount += 1;
        continue;
      }
      if (data.status === 'notified' && data.notifiedReleaseEventId === releaseEventId) {
        result.skippedCount += 1;
        continue;
      }
      const notifId = buildMovieAvailNotifId(movie.id, data.userId, releaseEventId);
      eligible.push({ subId: d.id, userId: data.userId, notifId });
    }

    // Batch in chunks of 200 pairs (400 writes, safely under Firestore's 500-op batch limit).
    const CHUNK_SIZE = 200;
    for (let i = 0; i < eligible.length; i += CHUNK_SIZE) {
      const chunk = eligible.slice(i, i + CHUNK_SIZE);
      const batch = writeBatch(db);
      let pendingInBatch = 0;

      for (const item of chunk) {
        const notifRef = doc(db, USER_NOTIFICATIONS_COLLECTION, item.notifId);
        // Check once to keep re-dispatches idempotent against immutable userNotifications create rule.
        const existingNotif = await getDoc(notifRef).catch(() => null);
        if (!existingNotif?.exists()) {
          batch.set(notifRef, {
            id: item.notifId,
            userId: item.userId,
            type: 'movie_available',
            title: 'Movie Now Available!',
            message,
            relatedRequestId: null,
            movieId: movie.id.slice(0, 128),
            movieTitle: cleanTitle,
            moviePoster: poster,
            actionUrl,
            releaseEventId,
            read: false,
            readAt: null,
            createdAt: nowIso,
            updatedAt: serverTimestamp()
          });
          pendingInBatch += 1;
        }

        const subRef = doc(db, MOVIE_SUBSCRIPTIONS_COLLECTION, item.subId);
        batch.update(subRef, {
          status: 'notified',
          notifiedReleaseEventId: releaseEventId,
          notifiedAt: nowIso,
          updatedAt: serverTimestamp()
        });
        pendingInBatch += 1;
      }

      if (pendingInBatch > 0) {
        try {
          await batch.commit();
          result.notifiedCount += chunk.length;
        } catch (batchErr) {
          handleFirestoreError(batchErr, OperationType.WRITE, USER_NOTIFICATIONS_COLLECTION);
          result.failedCount += chunk.length;
        }
      }
    }

    return result;
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, MOVIE_SUBSCRIPTIONS_COLLECTION);
    throw err;
  }
}

/** Optional browser push permission prompt invoked cleanly on user click when supported. */
export async function requestBrowserNotificationPermissionSafely(): Promise<void> {
  try {
    if (typeof window === 'undefined' || !('Notification' in window)) return;
    if (Notification.permission === 'default') {
      await Notification.requestPermission().catch(() => undefined);
    }
  } catch {
    // Browser push is strictly optional
  }
}

/** Fires an optional local browser notification when permission is already granted. */
export function showBrowserReleaseNotification(notification: UserNotificationRecord): void {
  try {
    if (typeof window === 'undefined' || !('Notification' in window)) return;
    if (Notification.permission !== 'granted') return;
    if (notification.type !== 'movie_available') return;

    const browserNotif = new Notification(notification.title || 'Movie Now Available!', {
      body: notification.message,
      icon: notification.moviePoster || undefined,
      tag: notification.id
    });
    browserNotif.onclick = () => {
      try {
        window.focus();
        if (notification.actionUrl) {
          window.location.assign(notification.actionUrl);
        }
        browserNotif.close();
      } catch {
        // Non-fatal
      }
    };
  } catch {
    // Non-fatal if browser blocks Notification constructor
  }
}
