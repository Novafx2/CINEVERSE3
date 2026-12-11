import { getApp } from 'firebase/app';
import { deleteToken, getMessaging, getToken, isSupported, onMessage, Messaging } from 'firebase/messaging';
import { doc, getDoc, serverTimestamp, setDoc } from 'firebase/firestore';
import { auth, db } from '../lib/firebase';
import { MovieItem } from '../types/movie';
import { getMovieCanonicalPath } from '../data/seoKeywords';

export type NotificationCategory = 'movies' | 'tv' | 'web-series' | 'episodes';

export interface NotificationItem {
  id: string;
  title: string;
  message: string;
  contentType: 'movie' | 'tv' | 'episode';
  movieId?: string;
  url: string;
  posterUrl?: string;
  createdAt: string;
  read: boolean;
}

export interface PushSubscriptionState {
  supported: boolean;
  permission: NotificationPermission | 'unsupported';
  subscribed: boolean;
  fcmToken: string | null;
  hasVapidKey: boolean;
  installId: string;
  topics: NotificationCategory[];
  updatedAt?: string;
  statusMessage?: string;
}

export interface AdminBroadcastPayload {
  title: string;
  message: string;
  contentType: 'movie' | 'tv' | 'episode';
  movieId?: string;
  url: string;
  posterUrl?: string;
  isTest?: boolean;
  dedupKey?: string;
}

export interface BroadcastResult {
  ok: boolean;
  sentCount: number;
  failedCount: number;
  tokenCount: number;
  invalidRemoved?: number;
  localPreviewTriggered: boolean;
  statusMessage: string;
  warning?: string;
}

const INSTALL_ID_KEY = 'cineverse_push_install_id_v1';
const SUBSCRIPTION_STATE_KEY = 'cineverse_push_subscription_v1';
const PROMPT_DISMISSED_KEY = 'cineverse_push_prompt_dismissed_v1';
const NOTIFICATIONS_FEED_KEY = 'cineverse_notifications_feed_v1';
const AUTO_NOTIFY_LOCAL_KEY = 'cineverse_auto_notify_publish_v1';

export const NOTIFICATION_EVENTS = {
  STATE_CHANGED: 'cineverse:push-state-changed',
  FEED_UPDATED: 'cineverse:notifications-feed-updated',
  TOAST_RECEIVED: 'cineverse:notification-toast',
  NAVIGATE: 'cineverse:notification-navigate'
} as const;

let cachedMessaging: Messaging | null = null;
let foregroundListenerAttached = false;

function generateInstallId(): string {
  const randomPart = Math.random().toString(36).slice(2, 12);
  const timePart = Date.now().toString(36);
  return `cv_${timePart}_${randomPart}`;
}

export function getOrCreateInstallId(): string {
  if (typeof window === 'undefined') return 'cv_server_default';
  try {
    const existing = window.localStorage.getItem(INSTALL_ID_KEY);
    if (existing && /^[a-zA-Z0-9_-]{8,128}$/.test(existing)) {
      return existing;
    }
    const created = generateInstallId();
    window.localStorage.setItem(INSTALL_ID_KEY, created);
    return created;
  } catch {
    return generateInstallId();
  }
}

export function hasDismissedPushPrompt(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.localStorage.getItem(PROMPT_DISMISSED_KEY) === 'true';
  } catch {
    return false;
  }
}

export function markPushPromptDismissed(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(PROMPT_DISMISSED_KEY, 'true');
  } catch {
    // Ignore storage errors
  }
}

export function getBrowserNotificationPermission(): NotificationPermission | 'unsupported' {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  return Notification.permission;
}

function getStoredLocalSubscription(): {
  subscribed: boolean;
  fcmToken: string | null;
  topics: NotificationCategory[];
  updatedAt?: string;
} {
  if (typeof window === 'undefined') {
    return { subscribed: false, fcmToken: null, topics: ['movies', 'tv', 'web-series', 'episodes'] };
  }
  try {
    const raw = window.localStorage.getItem(SUBSCRIPTION_STATE_KEY);
    if (!raw) {
      return { subscribed: false, fcmToken: null, topics: ['movies', 'tv', 'web-series', 'episodes'] };
    }
    const parsed = JSON.parse(raw);
    return {
      subscribed: Boolean(parsed.subscribed),
      fcmToken: typeof parsed.fcmToken === 'string' ? parsed.fcmToken : null,
      topics: Array.isArray(parsed.topics) && parsed.topics.length > 0
        ? parsed.topics
        : ['movies', 'tv', 'web-series', 'episodes'],
      updatedAt: typeof parsed.updatedAt === 'string' ? parsed.updatedAt : undefined
    };
  } catch {
    return { subscribed: false, fcmToken: null, topics: ['movies', 'tv', 'web-series', 'episodes'] };
  }
}

function saveStoredLocalSubscription(state: {
  subscribed: boolean;
  fcmToken: string | null;
  topics: NotificationCategory[];
  updatedAt?: string;
}): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(SUBSCRIPTION_STATE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota errors
  }
}

export async function getResolvedVapidKey(): Promise<string> {
  const buildEnvKey = (import.meta.env.VITE_FIREBASE_VAPID_KEY || '').trim();
  if (buildEnvKey) return buildEnvKey;

  try {
    const resp = await fetch('/api/notifications/config');
    if (resp.ok) {
      const data = await resp.json();
      if (typeof data?.vapidKey === 'string' && data.vapidKey.trim()) {
        return data.vapidKey.trim();
      }
    }
  } catch {
    // Fallback cleanly when offline
  }
  return '';
}

export async function getPushSubscriptionState(): Promise<PushSubscriptionState> {
  const installId = getOrCreateInstallId();
  const permission = getBrowserNotificationPermission();
  const local = getStoredLocalSubscription();
  const envVapidKey = (import.meta.env.VITE_FIREBASE_VAPID_KEY || '').trim();
  const messagingSupported = await isSupported().catch(() => false);
  const swSupported = typeof navigator !== 'undefined' && 'serviceWorker' in navigator;

  const subscribed =
    local.subscribed && permission === 'granted';

  return {
    supported: permission !== 'unsupported' && swSupported && messagingSupported,
    permission,
    subscribed,
    fcmToken: subscribed ? local.fcmToken : null,
    hasVapidKey: Boolean(envVapidKey),
    installId,
    topics: local.topics,
    updatedAt: local.updatedAt
  };
}

function emitStateChanged(): void {
  if (typeof window === 'undefined') return;
  void getPushSubscriptionState().then((state) => {
    window.dispatchEvent(new CustomEvent(NOTIFICATION_EVENTS.STATE_CHANGED, { detail: state }));
  });
}

export function getNotificationsFeed(): NotificationItem[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(NOTIFICATIONS_FEED_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function pushToNotificationsFeed(item: Omit<NotificationItem, 'read'> & { read?: boolean }): NotificationItem[] {
  const existing = getNotificationsFeed();
  const duplicate = existing.find((n) => n.id === item.id || (n.title === item.title && n.message === item.message && Date.now() - Date.parse(n.createdAt) < 15000));
  if (duplicate) return existing;

  const entry: NotificationItem = {
    ...item,
    read: Boolean(item.read)
  };
  const updated = [entry, ...existing].slice(0, 20);
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(NOTIFICATIONS_FEED_KEY, JSON.stringify(updated));
      window.dispatchEvent(new CustomEvent(NOTIFICATION_EVENTS.FEED_UPDATED, { detail: updated }));
      window.dispatchEvent(new CustomEvent(NOTIFICATION_EVENTS.TOAST_RECEIVED, { detail: entry }));
    } catch {
      // Ignore storage errors
    }
  }
  return updated;
}

export function markAllNotificationsRead(): NotificationItem[] {
  const updated = getNotificationsFeed().map((n) => ({ ...n, read: true }));
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(NOTIFICATIONS_FEED_KEY, JSON.stringify(updated));
      window.dispatchEvent(new CustomEvent(NOTIFICATION_EVENTS.FEED_UPDATED, { detail: updated }));
    } catch {
      // Ignore storage errors
    }
  }
  return updated;
}

async function getFirebaseMessagingInstance(): Promise<Messaging | null> {
  if (cachedMessaging) return cachedMessaging;
  const supported = await isSupported().catch(() => false);
  if (!supported) return null;
  try {
    cachedMessaging = getMessaging(getApp());
    return cachedMessaging;
  } catch {
    return null;
  }
}

async function registerMessagingServiceWorker(): Promise<ServiceWorkerRegistration | undefined> {
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return undefined;
  try {
    const reg = await navigator.serviceWorker.register('/firebase-messaging-sw.js', { scope: '/' });
    await navigator.serviceWorker.ready;
    return reg;
  } catch (err) {
    console.warn('Service worker registration notice:', err);
    return undefined;
  }
}

export async function attachForegroundPushListener(): Promise<void> {
  if (foregroundListenerAttached || typeof window === 'undefined') return;
  if (getBrowserNotificationPermission() !== 'granted') return;

  const messaging = await getFirebaseMessagingInstance();
  if (!messaging) return;

  foregroundListenerAttached = true;
  onMessage(messaging, (payload) => {
    const data = payload.data || {};
    const notif = payload.notification || {};
    const title = notif.title || data.title || 'New on CINEVERSE';
    const message = notif.body || data.message || 'Check out the latest arrival on CINEVERSE.';
    const url = typeof data.url === 'string' && data.url.startsWith('/') ? data.url : '/';
    const contentType =
      data.contentType === 'tv' || data.contentType === 'episode' ? data.contentType : 'movie';

    pushToNotificationsFeed({
      id: data.dedupKey || `fcm_${Date.now()}`,
      title,
      message,
      contentType,
      movieId: data.movieId,
      url,
      posterUrl: notif.image || data.posterUrl,
      createdAt: new Date().toISOString()
    });
  });
}

/**
 * Explicitly user-initiated Push Notification opt-in.
 * NEVER called automatically on page load.
 */
export async function enablePushNotifications(
  topics: NotificationCategory[] = ['movies', 'tv', 'web-series', 'episodes']
): Promise<PushSubscriptionState> {
  const installId = getOrCreateInstallId();

  if (typeof window === 'undefined' || !('Notification' in window)) {
    return {
      supported: false,
      permission: 'unsupported',
      subscribed: false,
      fcmToken: null,
      hasVapidKey: false,
      installId,
      topics,
      statusMessage: 'Your browser does not support Web Push notifications.'
    };
  }

  let permission = Notification.permission;
  if (permission === 'default') {
    permission = await Notification.requestPermission();
  }

  if (permission !== 'granted') {
    markPushPromptDismissed();
    saveStoredLocalSubscription({
      subscribed: false,
      fcmToken: null,
      topics,
      updatedAt: new Date().toISOString()
    });
    emitStateChanged();
    return {
      supported: true,
      permission,
      subscribed: false,
      fcmToken: null,
      hasVapidKey: Boolean(await getResolvedVapidKey()),
      installId,
      topics,
      statusMessage:
        permission === 'denied'
          ? 'Notifications are blocked in your browser settings. You can enable them anytime from site permissions.'
          : 'Notification permission was dismissed.'
    };
  }

  const swReg = await registerMessagingServiceWorker();
  const vapidKey = await getResolvedVapidKey();
  let fcmToken: string | null = null;
  let tokenWarning = '';

  if (vapidKey) {
    try {
      const messaging = await getFirebaseMessagingInstance();
      if (messaging) {
        fcmToken = await getToken(messaging, {
          vapidKey,
          serviceWorkerRegistration: swReg
        });
      }
    } catch (err: any) {
      tokenWarning = err?.message || 'Unable to retrieve FCM token; browser notification alerts remain active locally.';
    }
  } else {
    tokenWarning =
      'Notifications enabled for this browser. Configure VITE_FIREBASE_VAPID_KEY in Firebase Console -> Cloud Messaging for remote background FCM delivery.';
  }

  const updatedAt = new Date().toISOString();
  saveStoredLocalSubscription({
    subscribed: true,
    fcmToken,
    topics,
    updatedAt
  });

  // Persist safely to Firestore (best-effort; also synced to backend server registry)
  try {
    const uid = auth.currentUser?.uid || null;
    await setDoc(
      doc(db, 'pushSubscriptions', installId),
      {
        subscriptionId: installId,
        installId,
        token: fcmToken || '',
        userId: uid,
        enabled: true,
        topics,
        platform: typeof navigator !== 'undefined' ? (navigator.platform || 'web').slice(0, 50) : 'web',
        createdAt: updatedAt,
        updatedAt
      },
      { merge: true }
    );
  } catch {
    // Ignore Firestore write rule mismatch when switching accounts; API sync below still persists
  }

  try {
    const idToken = auth.currentUser ? await auth.currentUser.getIdToken() : '';
    await fetch('/api/notifications/subscribe', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(idToken ? { Authorization: `Bearer ${idToken}` } : {})
      },
      body: JSON.stringify({
        subscriptionId: installId,
        installId,
        token: fcmToken || '',
        topics
      })
    });
  } catch {
    // Non-blocking sync
  }

  await attachForegroundPushListener();
  markPushPromptDismissed();
  emitStateChanged();

  return {
    supported: true,
    permission: 'granted',
    subscribed: true,
    fcmToken,
    hasVapidKey: Boolean(vapidKey),
    installId,
    topics,
    updatedAt,
    statusMessage: fcmToken
      ? 'Push notifications enabled! You will be alerted when new movies and series arrive on CINEVERSE.'
      : tokenWarning
  };
}

export async function updateNotificationTopics(
  topics: NotificationCategory[]
): Promise<PushSubscriptionState> {
  const current = await getPushSubscriptionState();
  const nextTopics = topics.length > 0 ? topics : (['movies'] as NotificationCategory[]);
  const updatedAt = new Date().toISOString();

  saveStoredLocalSubscription({
    subscribed: current.subscribed,
    fcmToken: current.fcmToken,
    topics: nextTopics,
    updatedAt
  });

  if (current.subscribed) {
    try {
      await setDoc(
        doc(db, 'pushSubscriptions', current.installId),
        {
          subscriptionId: current.installId,
          installId: current.installId,
          topics: nextTopics,
          enabled: true,
          updatedAt
        },
        { merge: true }
      );
    } catch {
      // Non-blocking
    }
  }

  emitStateChanged();
  return { ...current, topics: nextTopics, updatedAt };
}

export async function unsubscribeFromNotifications(): Promise<PushSubscriptionState> {
  const installId = getOrCreateInstallId();
  const local = getStoredLocalSubscription();

  try {
    const messaging = await getFirebaseMessagingInstance();
    if (messaging && local.fcmToken) {
      await deleteToken(messaging).catch(() => false);
    }
  } catch {
    // Continue cleaning local & backend state
  }

  const updatedAt = new Date().toISOString();
  saveStoredLocalSubscription({
    subscribed: false,
    fcmToken: null,
    topics: local.topics,
    updatedAt
  });

  try {
    await setDoc(
      doc(db, 'pushSubscriptions', installId),
      {
        subscriptionId: installId,
        installId,
        token: '',
        enabled: false,
        updatedAt
      },
      { merge: true }
    );
  } catch {
    // Non-blocking
  }

  try {
    await fetch('/api/notifications/unsubscribe', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ subscriptionId: installId, installId })
    });
  } catch {
    // Non-blocking
  }

  emitStateChanged();
  return getPushSubscriptionState();
}

export async function showLocalBrowserOrServiceWorkerNotification(
  payload: AdminBroadcastPayload
): Promise<boolean> {
  if (typeof window === 'undefined') return false;

  // Always add to live CINEVERSE notification center + in-app toast
  pushToNotificationsFeed({
    id: payload.dedupKey || `notif_${Date.now()}`,
    title: payload.title,
    message: payload.message,
    contentType: payload.contentType,
    movieId: payload.movieId,
    url: payload.url || '/',
    posterUrl: payload.posterUrl,
    createdAt: new Date().toISOString()
  });

  if (!('Notification' in window) || Notification.permission !== 'granted') {
    return false;
  }

  try {
    if ('serviceWorker' in navigator) {
      const reg = await navigator.serviceWorker.getRegistration('/');
      if (reg) {
        const swOptions: NotificationOptions & { image?: string } = {
          body: payload.message,
          icon: '/icon-192.png',
          badge: '/icon-192.png',
          image: payload.posterUrl || undefined,
          tag: payload.dedupKey || `cv-local-${Date.now()}`,
          data: {
            url: payload.url || '/',
            movieId: payload.movieId || '',
            contentType: payload.contentType
          }
        };
        await reg.showNotification(payload.title, swOptions);
        return true;
      }
    }

    const notif = new Notification(payload.title, {
      body: payload.message,
      icon: '/icon-192.png',
      tag: payload.dedupKey || `cv-local-${Date.now()}`
    });
    notif.onclick = () => {
      window.focus();
      window.dispatchEvent(
        new CustomEvent(NOTIFICATION_EVENTS.NAVIGATE, { detail: { url: payload.url || '/' } })
      );
      notif.close();
    };
    return true;
  } catch {
    return false;
  }
}

export async function sendAdminPushBroadcast(
  payload: AdminBroadcastPayload
): Promise<BroadcastResult> {
  const token = auth.currentUser ? await auth.currentUser.getIdToken() : '';
  if (!token) {
    return {
      ok: false,
      sentCount: 0,
      failedCount: 0,
      tokenCount: 0,
      localPreviewTriggered: false,
      statusMessage: 'Admin sign-in is required to dispatch notifications.'
    };
  }

  let serverData: any = null;
  let serverError = '';

  try {
    const resp = await fetch('/api/notifications/send', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`
      },
      body: JSON.stringify(payload)
    });
    serverData = await resp.json();
    if (!resp.ok) {
      serverError = serverData?.message || `Server returned ${resp.status}`;
    }
  } catch (err: any) {
    serverError = err?.message || 'Network request to /api/notifications/send failed.';
  }

  const localDisplayed = await showLocalBrowserOrServiceWorkerNotification(payload);

  // Save broadcast log in Firestore for Admin history visibility
  try {
    const logId = `log_${Date.now()}`;
    await setDoc(doc(db, 'notificationLogs', logId), {
      id: logId,
      title: payload.title,
      message: payload.message,
      contentType: payload.contentType,
      movieId: payload.movieId || '',
      url: payload.url || '/',
      posterUrl: payload.posterUrl || '',
      sentCount: Number(serverData?.sentCount || 0),
      failedCount: Number(serverData?.failedCount || 0),
      status: serverError ? 'local_only' : serverData?.sentCount > 0 ? 'delivered' : 'queued',
      createdAt: new Date().toISOString()
    });
  } catch {
    // Log write non-fatal
  }

  if (serverError) {
    return {
      ok: localDisplayed,
      sentCount: 0,
      failedCount: 0,
      tokenCount: 0,
      localPreviewTriggered: localDisplayed,
      statusMessage: serverError,
      warning: localDisplayed
        ? 'Triggered live CINEVERSE notification preview locally.'
        : undefined
    };
  }

  return {
    ok: true,
    sentCount: Number(serverData?.sentCount || 0),
    failedCount: Number(serverData?.failedCount || 0),
    tokenCount: Number(serverData?.tokenCount || 0),
    invalidRemoved: Number(serverData?.invalidRemoved || 0),
    localPreviewTriggered: localDisplayed,
    statusMessage:
      serverData?.statusMessage ||
      `Broadcast processed (${serverData?.sentCount || 0} remote FCM delivered).`,
    warning: serverData?.warning
  };
}

export async function getAutoNotifyOnPublishSetting(): Promise<boolean> {
  try {
    const snap = await getDoc(doc(db, 'notificationSettings', 'global'));
    if (snap.exists() && typeof snap.data()?.autoNotifyOnPublish === 'boolean') {
      const val = Boolean(snap.data()?.autoNotifyOnPublish);
      if (typeof window !== 'undefined') {
        window.localStorage.setItem(AUTO_NOTIFY_LOCAL_KEY, String(val));
      }
      return val;
    }
  } catch {
    // Fallback to localStorage setting
  }
  if (typeof window !== 'undefined') {
    const local = window.localStorage.getItem(AUTO_NOTIFY_LOCAL_KEY);
    if (local !== null) return local === 'true';
  }
  return true;
}

export async function setAutoNotifyOnPublishSetting(enabled: boolean): Promise<void> {
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(AUTO_NOTIFY_LOCAL_KEY, String(enabled));
    } catch {
      // Ignore storage errors
    }
  }
  try {
    await setDoc(doc(db, 'notificationSettings', 'global'), {
      autoNotifyOnPublish: enabled,
      updatedAt: new Date().toISOString()
    });
  } catch {
    // Non-blocking if user isn't admin or offline
  }
}

export async function triggerAutoPublishNotificationIfEnabled(
  item: MovieItem,
  contentLabel: 'movie' | 'tv' | 'episode' = item.type === 'tv' ? 'tv' : 'movie'
): Promise<BroadcastResult | null> {
  const autoEnabled = await getAutoNotifyOnPublishSetting();
  if (!autoEnabled) return null;

  const isSeries = contentLabel === 'tv';
  const title =
    contentLabel === 'episode'
      ? `📺 New Episode Added: ${item.title}`
      : isSeries
        ? `📺 New TV Series Added: ${item.title}`
        : `🎬 New Movie Added: ${item.title}`;

  const message =
    contentLabel === 'episode'
      ? `Watch the latest episode of ${item.title} now on CINEVERSE!`
      : `Watch ${item.title}${item.releaseYear ? ` (${item.releaseYear})` : ''} now on CINEVERSE!`;

  return sendAdminPushBroadcast({
    title,
    message,
    contentType: contentLabel,
    movieId: item.id,
    url: getMovieCanonicalPath(item),
    posterUrl: item.posterUrl || item.backdropUrl || '',
    dedupKey: `auto_${contentLabel}_${item.id}`
  });
}

export function clearUnusedFirestoreHelpersReference(): void {
  void serverTimestamp;
}
