import { getApp } from 'firebase/app';
import { deleteToken, getMessaging, getToken, isSupported, onMessage, Messaging } from 'firebase/messaging';
import { doc, getDoc, setDoc } from 'firebase/firestore';
import { auth, db } from '../lib/firebase';
import { MovieItem } from '../types/movie';
import { TvChannel, TvCountry } from '../types/tvChannel';
import { CountryContentItem } from '../types/countryContent';
import {
  buildCountryContentNotification,
  buildMovieOrSeriesNotification,
  buildTvChannelNotification,
  DEFAULT_NOTIFICATION_TOPICS,
  NotificationCategory,
  PushContentType
} from '../utils/notificationContent';
import {
  getSafeNotificationPermission,
  getSafeServiceWorker,
  isPushManagerAvailable,
  requestSafeNotificationPermission
} from '../utils/safeBrowser';

export type { NotificationCategory, PushContentType };

export interface NotificationItem {
  id: string;
  title: string;
  message: string;
  contentType: PushContentType;
  movieId?: string;
  url: string;
  posterUrl?: string;
  createdAt: string;
  read: boolean;
}

export interface BrowserPushCapabilities {
  browserName: string;
  platformName: string;
  isIos: boolean;
  isStandalonePwa: boolean;
  requiresPwaInstallForPush: boolean;
  pushApiSupported: boolean;
  limitationNote?: string;
}

export interface PushSubscriptionState {
  supported: boolean;
  permission: NotificationPermission | 'unsupported';
  subscribed: boolean;
  fcmToken: string | null;
  pushEndpoint: string | null;
  pushMode: 'webpush' | 'fcm' | 'hybrid' | 'none';
  hasVapidKey: boolean;
  installId: string;
  topics: NotificationCategory[];
  capabilities: BrowserPushCapabilities;
  updatedAt?: string;
  statusMessage?: string;
}

export interface AdminBroadcastPayload {
  title: string;
  message: string;
  contentType: PushContentType;
  topic?: NotificationCategory;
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
  webPushCount?: number;
  invalidRemoved?: number;
  localPreviewTriggered: boolean;
  statusMessage: string;
  warning?: string;
}

interface ServerPushConfigResponse {
  vapidPublicKey: string;
  vapidPersistedInEnv: boolean;
  hasFirebaseVapidKey: boolean;
  vapidKey: string;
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
let swMessageListenerAttached = false;

export function detectBrowserPushCapabilities(): BrowserPushCapabilities {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') {
    return {
      browserName: 'Server',
      platformName: 'Node',
      isIos: false,
      isStandalonePwa: false,
      requiresPwaInstallForPush: false,
      pushApiSupported: false
    };
  }

  const ua = navigator.userAgent || '';
  const platform = navigator.platform || '';

  const isIos =
    /iPhone|iPad|iPod/i.test(ua) ||
    (platform === 'MacIntel' && typeof navigator.maxTouchPoints === 'number' && navigator.maxTouchPoints > 1);

  const isStandalonePwa =
    window.matchMedia?.('(display-mode: standalone)').matches === true ||
    Boolean((navigator as any).standalone);

  let browserName = 'Browser';
  if (/Edg\//i.test(ua)) browserName = 'Edge';
  else if (/Firefox\//i.test(ua)) browserName = 'Firefox';
  else if (/OPR\//i.test(ua)) browserName = 'Opera';
  else if (/Chrome\//i.test(ua) || /CriOS\//i.test(ua)) browserName = 'Chrome';
  else if (/Safari\//i.test(ua)) browserName = 'Safari';

  let platformName = 'Desktop';
  if (isIos) platformName = 'iOS / iPadOS';
  else if (/Android/i.test(ua)) platformName = 'Android';
  else if (/Win/i.test(platform) || /Windows/i.test(ua)) platformName = 'Windows';
  else if (/Mac/i.test(platform) || /Macintosh/i.test(ua)) platformName = 'macOS';
  else if (/Linux/i.test(platform)) platformName = 'Linux';

  const requiresPwaInstallForPush = isIos && !isStandalonePwa;
  const pushApiSupported = isPushManagerAvailable() && !requiresPwaInstallForPush;

  let limitationNote: string | undefined;
  if (requiresPwaInstallForPush) {
    limitationNote =
      'On iPhone/iPad Safari, tap Share -> Add to Home Screen first, then open Cinverse Movies from your Home Screen icon to receive iOS push notifications.';
  } else if (browserName === 'Firefox') {
    limitationNote =
      'Firefox displays full OS title, message, icon, and click navigation (large poster banner images are Chromium-only).';
  } else if (browserName === 'Safari') {
    limitationNote =
      'Safari 16+ displays native OS notifications (large poster banner images are Chromium-only).';
  }

  return {
    browserName,
    platformName,
    isIos,
    isStandalonePwa,
    requiresPwaInstallForPush,
    pushApiSupported,
    limitationNote
  };
}

function urlBase64ToUint8Array(base64String: string): Uint8Array<ArrayBuffer> {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = window.atob(base64);
  const buffer = new ArrayBuffer(rawData.length);
  const outputArray = new Uint8Array(buffer);
  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

function uint8ArraysEqual(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) {
    if (a[i] !== b[i]) return false;
  }
  return true;
}

function encodeKeyToBase64Url(buffer: ArrayBuffer | null): string {
  if (!buffer) return '';
  const bytes = new Uint8Array(buffer);
  let binary = '';
  for (let i = 0; i < bytes.byteLength; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return window.btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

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
  return getSafeNotificationPermission();
}

interface LocalStoredSub {
  subscribed: boolean;
  fcmToken: string | null;
  pushEndpoint: string | null;
  pushMode: 'webpush' | 'fcm' | 'hybrid' | 'none';
  topics: NotificationCategory[];
  updatedAt?: string;
}

function getStoredLocalSubscription(): LocalStoredSub {
  if (typeof window === 'undefined') {
    return {
      subscribed: false,
      fcmToken: null,
      pushEndpoint: null,
      pushMode: 'none',
      topics: [...DEFAULT_NOTIFICATION_TOPICS]
    };
  }
  try {
    const raw = window.localStorage.getItem(SUBSCRIPTION_STATE_KEY);
    if (!raw) {
      return {
        subscribed: false,
        fcmToken: null,
        pushEndpoint: null,
        pushMode: 'none',
        topics: [...DEFAULT_NOTIFICATION_TOPICS]
      };
    }
    const parsed = JSON.parse(raw);
    return {
      subscribed: Boolean(parsed.subscribed),
      fcmToken: typeof parsed.fcmToken === 'string' ? parsed.fcmToken : null,
      pushEndpoint: typeof parsed.pushEndpoint === 'string' ? parsed.pushEndpoint : null,
      pushMode:
        parsed.pushMode === 'webpush' || parsed.pushMode === 'fcm' || parsed.pushMode === 'hybrid'
          ? parsed.pushMode
          : 'none',
      topics:
        Array.isArray(parsed.topics) && parsed.topics.length > 0
          ? parsed.topics
          : [...DEFAULT_NOTIFICATION_TOPICS],
      updatedAt: typeof parsed.updatedAt === 'string' ? parsed.updatedAt : undefined
    };
  } catch {
    return {
      subscribed: false,
      fcmToken: null,
      pushEndpoint: null,
      pushMode: 'none',
      topics: [...DEFAULT_NOTIFICATION_TOPICS]
    };
  }
}

function saveStoredLocalSubscription(state: LocalStoredSub): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(SUBSCRIPTION_STATE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota errors
  }
}

async function fetchServerNotificationConfig(): Promise<ServerPushConfigResponse> {
  const buildFcmVapidKey = (import.meta.env.VITE_FIREBASE_VAPID_KEY || '').trim();
  try {
    const resp = await fetch('/api/notifications/config');
    if (resp.ok) {
      const data = await resp.json();
      return {
        vapidPublicKey: typeof data?.vapidPublicKey === 'string' ? data.vapidPublicKey.trim() : '',
        vapidPersistedInEnv: Boolean(data?.vapidPersistedInEnv),
        hasFirebaseVapidKey: Boolean(data?.hasFirebaseVapidKey || buildFcmVapidKey),
        vapidKey:
          (typeof data?.vapidKey === 'string' && data.vapidKey.trim()) || buildFcmVapidKey
      };
    }
  } catch {
    // Offline fallback
  }
  return {
    vapidPublicKey: buildFcmVapidKey,
    vapidPersistedInEnv: Boolean(buildFcmVapidKey),
    hasFirebaseVapidKey: Boolean(buildFcmVapidKey),
    vapidKey: buildFcmVapidKey
  };
}

export async function getResolvedVapidKey(): Promise<string> {
  const cfg = await fetchServerNotificationConfig();
  return cfg.vapidPublicKey || cfg.vapidKey || '';
}

export async function getPushSubscriptionState(): Promise<PushSubscriptionState> {
  const installId = getOrCreateInstallId();
  const permission = getBrowserNotificationPermission();
  const local = getStoredLocalSubscription();
  const capabilities = detectBrowserPushCapabilities();

  let activeEndpoint = local.pushEndpoint;
  const swContainer = permission === 'granted' ? getSafeServiceWorker() : null;
  if (swContainer) {
    try {
      const reg = await swContainer.getRegistration('/');
      const sub = await reg?.pushManager?.getSubscription();
      if (sub?.endpoint) {
        activeEndpoint = sub.endpoint;
      }
    } catch {
      // Keep stored state
    }
  }

  const subscribed = local.subscribed && permission === 'granted' && (Boolean(activeEndpoint) || Boolean(local.fcmToken));

  return {
    supported: capabilities.pushApiSupported || (permission !== 'unsupported' && capabilities.isStandalonePwa),
    permission,
    subscribed,
    fcmToken: subscribed ? local.fcmToken : null,
    pushEndpoint: subscribed ? activeEndpoint : null,
    pushMode: subscribed ? local.pushMode : 'none',
    hasVapidKey: Boolean(activeEndpoint || (import.meta.env.VITE_FIREBASE_VAPID_KEY || '').trim()),
    installId,
    topics: local.topics,
    capabilities,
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

export function pushToNotificationsFeed(
  item: Omit<NotificationItem, 'read'> & { read?: boolean }
): NotificationItem[] {
  const existing = getNotificationsFeed();
  const duplicate = existing.find(
    (n) =>
      n.id === item.id ||
      (n.title === item.title &&
        n.message === item.message &&
        Date.now() - Date.parse(n.createdAt) < 15000)
  );
  if (duplicate) return existing;

  const entry: NotificationItem = {
    ...item,
    read: Boolean(item.read)
  };
  const updated = [entry, ...existing].slice(0, 25);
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
  const swContainer = getSafeServiceWorker();
  if (!swContainer) return undefined;
  try {
    const reg = await swContainer.register('/firebase-messaging-sw.js', { scope: '/' });
    await swContainer.ready;
    return reg;
  } catch (err) {
    console.warn('Service worker registration notice:', err);
    return undefined;
  }
}

async function subscribeViaWebPushManager(
  swReg: ServiceWorkerRegistration,
  vapidPublicKey: string
): Promise<{
  endpoint: string;
  p256dh: string;
  auth: string;
} | null> {
  if (!swReg.pushManager || !vapidPublicKey) return null;

  const desiredAppKey = urlBase64ToUint8Array(vapidPublicKey);
  let subscription = await swReg.pushManager.getSubscription();

  if (subscription?.options?.applicationServerKey) {
    const existingBytes = new Uint8Array(subscription.options.applicationServerKey);
    if (!uint8ArraysEqual(existingBytes, desiredAppKey)) {
      await subscription.unsubscribe().catch(() => false);
      subscription = null;
    }
  }

  if (!subscription) {
    subscription = await swReg.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: desiredAppKey
    });
  }

  const subJson = subscription.toJSON();
  const endpoint = subJson.endpoint || subscription.endpoint;
  const p256dh = subJson.keys?.p256dh || encodeKeyToBase64Url(subscription.getKey('p256dh'));
  const authSecret = subJson.keys?.auth || encodeKeyToBase64Url(subscription.getKey('auth'));

  if (!endpoint || !p256dh || !authSecret) return null;
  return { endpoint, p256dh, auth: authSecret };
}

export async function attachForegroundPushListener(): Promise<void> {
  if (typeof window === 'undefined') return;

  const swContainer = getSafeServiceWorker();
  if (!swMessageListenerAttached && swContainer) {
    try {
      swMessageListenerAttached = true;
      swContainer.addEventListener('message', (event: MessageEvent) => {
        if (event.data?.type === 'CINEVERSE_PUSH_RECEIVED' && event.data?.notification) {
          const n = event.data.notification;
          pushToNotificationsFeed({
            id: n.id || `sw_${Date.now()}`,
            title: n.title || '🔔 Cinverse Movies',
            message: n.message || '',
            contentType: n.contentType || 'movie',
            movieId: n.movieId,
            url: typeof n.url === 'string' && n.url.startsWith('/') ? n.url : '/',
            posterUrl: n.posterUrl,
            createdAt: n.createdAt || new Date().toISOString()
          });
        }
      });
    } catch {
      // Ignore service worker restrictions in cross-origin previews
    }
  }

  if (foregroundListenerAttached || getBrowserNotificationPermission() !== 'granted') return;

  const messaging = await getFirebaseMessagingInstance();
  if (!messaging) return;

  foregroundListenerAttached = true;
  onMessage(messaging, (payload) => {
    const data = payload.data || {};
    const notif = payload.notification || {};
    const title = notif.title || data.title || '🔔 Cinverse Movies';
    const message = notif.body || data.message || 'Check out the latest arrival on Cinverse Movies.';
    const url = typeof data.url === 'string' && data.url.startsWith('/') ? data.url : '/';
    const rawType = data.contentType;
    const contentType: PushContentType =
      rawType === 'tv' ||
      rawType === 'episode' ||
      rawType === 'tv_channel' ||
      rawType === 'news' ||
      rawType === 'announcement'
        ? rawType
        : 'movie';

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

async function persistSubscriptionToBackendAndFirestore(params: {
  installId: string;
  topics: NotificationCategory[];
  fcmToken: string | null;
  webPushSub: { endpoint: string; p256dh: string; auth: string } | null;
  capabilities: BrowserPushCapabilities;
  updatedAt: string;
}): Promise<void> {
  const pushMode: 'webpush' | 'fcm' | 'hybrid' =
    params.webPushSub && params.fcmToken
      ? 'hybrid'
      : params.webPushSub
        ? 'webpush'
        : 'fcm';

  try {
    const uid = auth.currentUser?.uid || null;
    await setDoc(
      doc(db, 'pushSubscriptions', params.installId),
      {
        subscriptionId: params.installId,
        installId: params.installId,
        token: params.fcmToken || '',
        pushEndpoint: params.webPushSub?.endpoint || '',
        pushP256dh: params.webPushSub?.p256dh || '',
        pushAuth: params.webPushSub?.auth || '',
        pushMode,
        browser: params.capabilities.browserName.slice(0, 60),
        platform: params.capabilities.platformName.slice(0, 60),
        userId: uid,
        enabled: true,
        topics: params.topics,
        createdAt: params.updatedAt,
        updatedAt: params.updatedAt
      },
      { merge: true }
    );
  } catch {
    // Non-blocking; server endpoint below still stores the device subscription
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
        subscriptionId: params.installId,
        installId: params.installId,
        token: params.fcmToken || '',
        pushSubscription: params.webPushSub
          ? {
              endpoint: params.webPushSub.endpoint,
              keys: {
                p256dh: params.webPushSub.p256dh,
                auth: params.webPushSub.auth
              }
            }
          : undefined,
        pushMode,
        browser: params.capabilities.browserName,
        platform: params.capabilities.platformName,
        topics: params.topics
      })
    });
  } catch {
    // Non-blocking sync
  }
}

/**
 * Silent sync when visitor returns with permission already granted
 * (never prompts for permission).
 */
export async function syncExistingPushSubscription(): Promise<void> {
  if (getSafeNotificationPermission() !== 'granted') return;

  const local = getStoredLocalSubscription();
  if (!local.subscribed) return;

  const capabilities = detectBrowserPushCapabilities();
  if (!capabilities.pushApiSupported) return;

  const swReg = await registerMessagingServiceWorker();
  if (!swReg) return;

  const cfg = await fetchServerNotificationConfig();
  if (!cfg.vapidPublicKey) return;

  try {
    const webPushSub = await subscribeViaWebPushManager(swReg, cfg.vapidPublicKey);
    if (!webPushSub) return;

    const installId = getOrCreateInstallId();
    const updatedAt = new Date().toISOString();

    saveStoredLocalSubscription({
      subscribed: true,
      fcmToken: local.fcmToken,
      pushEndpoint: webPushSub.endpoint,
      pushMode: local.fcmToken ? 'hybrid' : 'webpush',
      topics: local.topics,
      updatedAt
    });

    await persistSubscriptionToBackendAndFirestore({
      installId,
      topics: local.topics,
      fcmToken: local.fcmToken,
      webPushSub,
      capabilities,
      updatedAt
    });
    emitStateChanged();
  } catch {
    // Non-fatal background sync
  }
}

/**
 * Explicitly user-initiated Push Notification opt-in.
 * Works for all visitors — NO login or signup required.
 */
export async function enablePushNotifications(
  topics: NotificationCategory[] = DEFAULT_NOTIFICATION_TOPICS
): Promise<PushSubscriptionState> {
  const installId = getOrCreateInstallId();
  const capabilities = detectBrowserPushCapabilities();

  if (capabilities.requiresPwaInstallForPush) {
    return {
      supported: false,
      permission: getBrowserNotificationPermission(),
      subscribed: false,
      fcmToken: null,
      pushEndpoint: null,
      pushMode: 'none',
      hasVapidKey: false,
      installId,
      topics,
      capabilities,
      statusMessage: capabilities.limitationNote
    };
  }

  if (!isPushManagerAvailable()) {
    return {
      supported: false,
      permission: 'unsupported',
      subscribed: false,
      fcmToken: null,
      pushEndpoint: null,
      pushMode: 'none',
      hasVapidKey: false,
      installId,
      topics,
      capabilities,
      statusMessage: 'Your browser does not support standard Web Push notifications.'
    };
  }

  let permission = getSafeNotificationPermission();
  if (permission === 'default') {
    permission = await requestSafeNotificationPermission();
  }

  if (permission !== 'granted') {
    markPushPromptDismissed();
    saveStoredLocalSubscription({
      subscribed: false,
      fcmToken: null,
      pushEndpoint: null,
      pushMode: 'none',
      topics,
      updatedAt: new Date().toISOString()
    });
    emitStateChanged();
    return {
      supported: true,
      permission,
      subscribed: false,
      fcmToken: null,
      pushEndpoint: null,
      pushMode: 'none',
      hasVapidKey: false,
      installId,
      topics,
      capabilities,
      statusMessage:
        permission === 'denied'
          ? 'Notifications are blocked in your browser site permissions. Allow notifications in browser settings to receive release alerts.'
          : 'Notification permission prompt was dismissed.'
    };
  }

  const swReg = await registerMessagingServiceWorker();
  if (!swReg) {
    return {
      supported: false,
      permission: 'granted',
      subscribed: false,
      fcmToken: null,
      pushEndpoint: null,
      pushMode: 'none',
      hasVapidKey: false,
      installId,
      topics,
      capabilities,
      statusMessage: 'Service Worker could not be registered for background OS push delivery.'
    };
  }

  const cfg = await fetchServerNotificationConfig();
  let webPushSub: { endpoint: string; p256dh: string; auth: string } | null = null;
  let webPushError = '';

  if (cfg.vapidPublicKey) {
    try {
      webPushSub = await subscribeViaWebPushManager(swReg, cfg.vapidPublicKey);
    } catch (err: any) {
      webPushError = err?.message || 'PushManager subscription could not be completed.';
    }
  }

  let fcmToken: string | null = null;
  const fcmVapidKey = (import.meta.env.VITE_FIREBASE_VAPID_KEY || '').trim();
  const sameApplicationServerKey =
    Boolean(fcmVapidKey) && (!cfg.vapidPublicKey || cfg.vapidPublicKey === fcmVapidKey);

  // Only invoke Firebase getToken when not conflicting with a distinct W3C Web Push applicationServerKey
  if (sameApplicationServerKey || !webPushSub) {
    if (cfg.hasFirebaseVapidKey && fcmVapidKey) {
      try {
        const messaging = await getFirebaseMessagingInstance();
        if (messaging) {
          fcmToken = await getToken(messaging, {
            vapidKey: fcmVapidKey,
            serviceWorkerRegistration: swReg
          });
        }
      } catch {
        // Standard Web Push already provides full cross-browser OS delivery
      }
    }
  }

  if (!webPushSub && !fcmToken) {
    return {
      supported: true,
      permission: 'granted',
      subscribed: false,
      fcmToken: null,
      pushEndpoint: null,
      pushMode: 'none',
      hasVapidKey: Boolean(cfg.vapidPublicKey),
      installId,
      topics,
      capabilities,
      statusMessage:
        webPushError ||
        'Permission was granted, but your browser could not create a push endpoint. Try reloading the page on HTTPS.'
    };
  }

  const pushMode: 'webpush' | 'fcm' | 'hybrid' =
    webPushSub && fcmToken ? 'hybrid' : webPushSub ? 'webpush' : 'fcm';

  const updatedAt = new Date().toISOString();
  saveStoredLocalSubscription({
    subscribed: true,
    fcmToken,
    pushEndpoint: webPushSub?.endpoint || null,
    pushMode,
    topics,
    updatedAt
  });

  await persistSubscriptionToBackendAndFirestore({
    installId,
    topics,
    fcmToken,
    webPushSub,
    capabilities,
    updatedAt
  });

  await attachForegroundPushListener();
  markPushPromptDismissed();
  emitStateChanged();

  return {
    supported: true,
    permission: 'granted',
    subscribed: true,
    fcmToken,
    pushEndpoint: webPushSub?.endpoint || null,
    pushMode,
    hasVapidKey: true,
    installId,
    topics,
    capabilities,
    updatedAt,
    statusMessage: `Real push notifications enabled on ${capabilities.browserName} (${capabilities.platformName})!${
      capabilities.limitationNote ? ` ${capabilities.limitationNote}` : ''
    }`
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
    pushEndpoint: current.pushEndpoint,
    pushMode: current.pushMode,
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

    try {
      const swContainer = getSafeServiceWorker();
      const reg = await swContainer?.getRegistration('/');
      const sub = await reg?.pushManager?.getSubscription();
      const subJson = sub?.toJSON();
      await fetch('/api/notifications/subscribe', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          subscriptionId: current.installId,
          installId: current.installId,
          token: current.fcmToken || '',
          pushSubscription: subJson?.endpoint && subJson?.keys
            ? { endpoint: subJson.endpoint, keys: subJson.keys }
            : undefined,
          pushMode: current.pushMode === 'none' ? 'webpush' : current.pushMode,
          topics: nextTopics
        })
      });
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
    const swContainer = getSafeServiceWorker();
    if (swContainer) {
      const reg = await swContainer.getRegistration('/');
      const sub = await reg?.pushManager?.getSubscription();
      if (sub) {
        await sub.unsubscribe().catch(() => false);
      }
    }
  } catch {
    // Continue cleanup
  }

  try {
    const messaging = await getFirebaseMessagingInstance();
    if (messaging && local.fcmToken) {
      await deleteToken(messaging).catch(() => false);
    }
  } catch {
    // Continue cleanup
  }

  const updatedAt = new Date().toISOString();
  saveStoredLocalSubscription({
    subscribed: false,
    fcmToken: null,
    pushEndpoint: null,
    pushMode: 'none',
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
        pushEndpoint: '',
        pushP256dh: '',
        pushAuth: '',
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
  payload: AdminBroadcastPayload,
  options?: { feedOnly?: boolean }
): Promise<boolean> {
  if (typeof window === 'undefined') return false;

  const dedupId = payload.dedupKey || `notif_${Date.now()}`;
  pushToNotificationsFeed({
    id: dedupId,
    title: payload.title,
    message: payload.message,
    contentType: payload.contentType,
    movieId: payload.movieId,
    url: payload.url || '/',
    posterUrl: payload.posterUrl,
    createdAt: new Date().toISOString()
  });

  if (options?.feedOnly) return false;
  if (getSafeNotificationPermission() !== 'granted') {
    return false;
  }

  try {
    const swContainer = getSafeServiceWorker();
    if (swContainer) {
      const reg = await swContainer.getRegistration('/');
      if (reg) {
        const swOptions: NotificationOptions & { image?: string } = {
          body: payload.message,
          icon: '/icon-192.png',
          badge: '/icon-192.png',
          image: payload.posterUrl || undefined,
          tag: dedupId,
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
      tag: dedupId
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

  const dedupKey = payload.dedupKey || `cv_${Date.now()}`;
  let targetSubscription: { endpoint: string; keys: { p256dh: string; auth: string } } | undefined;

  const broadcastSw = payload.isTest ? getSafeServiceWorker() : null;
  if (broadcastSw) {
    try {
      const reg = await broadcastSw.getRegistration('/');
      const sub = await reg?.pushManager?.getSubscription();
      const subJson = sub?.toJSON();
      if (subJson?.endpoint && subJson?.keys?.p256dh && subJson?.keys?.auth) {
        targetSubscription = {
          endpoint: subJson.endpoint,
          keys: {
            p256dh: subJson.keys.p256dh,
            auth: subJson.keys.auth
          }
        };
      }
    } catch {
      // Fallback to server database query
    }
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
      body: JSON.stringify({
        ...payload,
        dedupKey,
        ...(targetSubscription ? { targetSubscription } : {})
      })
    });
    serverData = await resp.json();
    if (!resp.ok) {
      serverError = serverData?.message || `Server returned ${resp.status}`;
    }
  } catch (err: any) {
    serverError = err?.message || 'Network request to /api/notifications/send failed.';
  }

  const sentCount = Number(serverData?.sentCount || 0);
  const currentDeviceIsWebPushSubscribed = Boolean(targetSubscription) || Boolean(getStoredLocalSubscription().pushEndpoint);

  // If real Web Push already delivered to this device, update in-app bell feed only (OS push arrives via SW).
  // Otherwise, trigger a local Service Worker notification preview for the Admin if permission was granted.
  const localDisplayed = await showLocalBrowserOrServiceWorkerNotification(
    { ...payload, dedupKey },
    { feedOnly: sentCount > 0 && currentDeviceIsWebPushSubscribed }
  );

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
      sentCount,
      failedCount: Number(serverData?.failedCount || 0),
      status: serverError ? 'local_only' : sentCount > 0 ? 'delivered' : 'queued',
      createdAt: new Date().toISOString()
    });
  } catch {
    // Non-fatal log save
  }

  if (serverError) {
    return {
      ok: localDisplayed,
      sentCount: 0,
      failedCount: 0,
      tokenCount: 0,
      localPreviewTriggered: localDisplayed,
      statusMessage: serverError,
      warning: localDisplayed ? 'Triggered notification preview locally.' : undefined
    };
  }

  return {
    ok: Boolean(serverData?.ok),
    sentCount,
    failedCount: Number(serverData?.failedCount || 0),
    tokenCount: Number(serverData?.tokenCount || 0),
    webPushCount: Number(serverData?.webPushCount || 0),
    invalidRemoved: Number(serverData?.invalidRemoved || 0),
    localPreviewTriggered: localDisplayed,
    statusMessage:
      serverData?.statusMessage || `Broadcast processed (${sentCount} delivered).`,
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

  const built = buildMovieOrSeriesNotification(item, contentLabel);
  return sendAdminPushBroadcast(built);
}

export async function triggerAutoPublishTvChannelNotificationIfEnabled(
  channel: TvChannel,
  country?: TvCountry
): Promise<BroadcastResult | null> {
  if (!channel.enabled) return null;
  const autoEnabled = await getAutoNotifyOnPublishSetting();
  if (!autoEnabled) return null;

  const built = buildTvChannelNotification(channel, country);
  return sendAdminPushBroadcast(built);
}

export async function triggerAutoPublishCountryContentNotificationIfEnabled(
  item: CountryContentItem,
  countrySlug: string,
  countryName: string
): Promise<BroadcastResult | null> {
  if (item.status !== 'published') return null;
  const autoEnabled = await getAutoNotifyOnPublishSetting();
  if (!autoEnabled) return null;

  const built = buildCountryContentNotification(item, countrySlug, countryName);
  return sendAdminPushBroadcast(built);
}
