/* eslint-disable no-undef */
/* Cinverse Movies (CINEVERSE) — Web Push & Firebase Cloud Messaging Service Worker */

const CINEVERSE_FIREBASE_CONFIG = {
  apiKey: 'AIzaSyC78QQtEkvyg0dULaULAqOpQfARqIwSUjM',
  authDomain: 'gen-lang-client-0770324240.firebaseapp.com',
  projectId: 'gen-lang-client-0770324240',
  storageBucket: 'gen-lang-client-0770324240.firebasestorage.app',
  messagingSenderId: '788293041100',
  appId: '1:788293041100:web:1e7a0e47128f7cd77abb69'
};

let firebaseMessagingInitialized = false;
const recentNotificationTags = new Map();

function sanitizePath(rawUrl) {
  if (typeof rawUrl === 'string' && rawUrl.startsWith('/')) {
    return rawUrl;
  }
  return '/';
}

function sanitizeImage(rawUrl) {
  if (typeof rawUrl === 'string' && /^https:\/\//i.test(rawUrl.trim())) {
    return rawUrl.trim();
  }
  return undefined;
}

function showCineverseNotification(payload) {
  const data = (payload && payload.data) || {};
  const notif = (payload && payload.notification) || {};

  const title = notif.title || data.title || '🔔 ✨ Cinverse Movies Update';
  const body =
    notif.body ||
    data.message ||
    'New movies, series, and live updates are streaming now on Cinverse Movies.';
  const safePath = sanitizePath(data.url);
  const posterImage = sanitizeImage(notif.image || data.posterUrl);
  const tag = data.dedupKey || `cineverse-${Date.now()}`;

  const now = Date.now();
  const prevShown = recentNotificationTags.get(tag);
  if (prevShown && now - prevShown < 10000) {
    return Promise.resolve();
  }
  recentNotificationTags.set(tag, now);
  for (const [k, ts] of recentNotificationTags.entries()) {
    if (now - ts > 60000) recentNotificationTags.delete(k);
  }

  const options = {
    body,
    icon: '/icon-192.png',
    badge: '/icon-192.png',
    tag,
    renotify: false,
    requireInteraction: false,
    vibrate: [120, 40, 120],
    actions: [
      {
        action: 'open',
        title: 'Watch / Open'
      }
    ],
    data: {
      url: safePath,
      movieId: data.movieId || '',
      contentType: data.contentType || 'movie',
      title,
      message: body,
      posterUrl: posterImage || '',
      dedupKey: tag
    }
  };

  if (posterImage) {
    options.image = posterImage;
  }

  // Notify any open client windows so in-app bell feed stays synchronized
  const notifyOpenWindows = self.clients
    .matchAll({ type: 'window', includeUncontrolled: true })
    .then((windowClients) => {
      windowClients.forEach((client) => {
        client.postMessage({
          type: 'CINEVERSE_PUSH_RECEIVED',
          notification: {
            id: tag,
            title,
            message: body,
            contentType: data.contentType || 'movie',
            movieId: data.movieId || '',
            url: safePath,
            posterUrl: posterImage || '',
            createdAt: new Date().toISOString()
          }
        });
      });
    })
    .catch(() => undefined);

  return Promise.all([
    self.registration.showNotification(title, options),
    notifyOpenWindows
  ]);
}

self.addEventListener('install', () => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim());
});

try {
  importScripts('https://www.gstatic.com/firebasejs/10.14.1/firebase-app-compat.js');
  importScripts('https://www.gstatic.com/firebasejs/10.14.1/firebase-messaging-compat.js');

  if (typeof firebase !== 'undefined') {
    if (!firebase.apps.length) {
      firebase.initializeApp(CINEVERSE_FIREBASE_CONFIG);
    }
    const messaging = firebase.messaging();
    firebaseMessagingInitialized = true;

    messaging.onBackgroundMessage((payload) => {
      if (payload && payload.data && payload.data.source === 'cineverse-webpush') {
        return Promise.resolve();
      }
      return showCineverseNotification(payload);
    });
  }
} catch {
  // Standard W3C Web Push handler below handles all push events cleanly on every browser
}

self.addEventListener('push', (event) => {
  if (!event.data) return;

  let payload = {};
  try {
    payload = event.data.json();
  } catch {
    const text = event.data.text();
    payload = { data: { source: 'cineverse-webpush', title: '🔔 Cinverse Movies', message: text, url: '/' } };
  }

  const isWebPushSource = Boolean(payload && payload.data && payload.data.source === 'cineverse-webpush');
  const isFcmCompatOwned =
    !isWebPushSource &&
    firebaseMessagingInitialized &&
    Boolean(payload && (payload.fcmMessageId || payload.from));

  if (isFcmCompatOwned) return;

  event.waitUntil(showCineverseNotification(payload));
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const safePath = sanitizePath(event.notification && event.notification.data && event.notification.data.url);
  const targetUrl = new URL(safePath, self.location.origin).href;

  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((windowClients) => {
      for (const client of windowClients) {
        if ('focus' in client) {
          return client.focus().then((focused) => {
            const active = focused || client;
            active.postMessage({
              type: 'CINEVERSE_NOTIFICATION_NAVIGATE',
              url: safePath
            });
            return active;
          });
        }
      }
      if (self.clients.openWindow) {
        return self.clients.openWindow(targetUrl);
      }
      return undefined;
    })
  );
});

self.addEventListener('pushsubscriptionchange', (event) => {
  event.waitUntil(
    (async () => {
      try {
        const cfgResp = await fetch('/api/notifications/config');
        if (!cfgResp.ok) return;
        const cfg = await cfgResp.json();
        const publicKey = cfg && cfg.vapidPublicKey;
        if (!publicKey) return;

        const padding = '='.repeat((4 - (publicKey.length % 4)) % 4);
        const base64 = (publicKey + padding).replace(/-/g, '+').replace(/_/g, '/');
        const rawData = atob(base64);
        const keyBytes = new Uint8Array(rawData.length);
        for (let i = 0; i < rawData.length; i++) {
          keyBytes[i] = rawData.charCodeAt(i);
        }

        const newSub = await self.registration.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: keyBytes
        });
        const subJson = newSub.toJSON();
        const prevEndpoint = event.oldSubscription ? event.oldSubscription.endpoint : '';

        await fetch('/api/notifications/subscribe', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            subscriptionId: `sw_${Date.now().toString(36)}`,
            installId: `sw_${Date.now().toString(36)}`,
            previousEndpoint: prevEndpoint,
            pushSubscription: {
              endpoint: subJson.endpoint,
              keys: subJson.keys
            },
            pushMode: 'webpush'
          })
        });
      } catch {
        // Subscription refresh will sync cleanly on next page visit
      }
    })()
  );
});
