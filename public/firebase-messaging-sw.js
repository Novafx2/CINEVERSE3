/* eslint-disable no-undef */
/* CINEVERSE Firebase Cloud Messaging & Web Push Service Worker */

const CINEVERSE_FIREBASE_CONFIG = {
  apiKey: 'AIzaSyC78QQtEkvyg0dULaULAqOpQfARqIwSUjM',
  authDomain: 'gen-lang-client-0770324240.firebaseapp.com',
  projectId: 'gen-lang-client-0770324240',
  storageBucket: 'gen-lang-client-0770324240.firebasestorage.app',
  messagingSenderId: '788293041100',
  appId: '1:788293041100:web:1e7a0e47128f7cd77abb69'
};

let firebaseMessagingInitialized = false;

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
      const data = payload?.data || {};
      const notif = payload?.notification || {};
      const title = notif.title || data.title || 'New on CINEVERSE';
      const body = notif.body || data.message || 'Check out the latest arrival on CINEVERSE.';
      const targetUrl = data.url || '/';
      const posterUrl = notif.image || data.posterUrl || '/icon-512.png';

      return self.registration.showNotification(title, {
        body,
        icon: '/icon-192.png',
        badge: '/icon-192.png',
        image: posterUrl,
        tag: data.dedupKey || `cineverse-${Date.now()}`,
        renotify: false,
        data: {
          url: targetUrl,
          movieId: data.movieId || '',
          contentType: data.contentType || 'movie'
        }
      });
    });
  }
} catch {
  // Fallback native Web Push handlers below continue operating if external scripts are unavailable
}

self.addEventListener('push', (event) => {
  // Avoid duplicate display when FCM compat already handles background payload
  if (firebaseMessagingInitialized) return;
  if (!event.data) return;

  let payload = {};
  try {
    payload = event.data.json();
  } catch {
    payload = { notification: { title: 'CINEVERSE Update', body: event.data.text() } };
  }

  const data = payload?.data || {};
  const notif = payload?.notification || {};
  const title = notif.title || data.title || 'New on CINEVERSE';
  const body = notif.body || data.message || 'Watch now on CINEVERSE.';
  const targetUrl = data.url || '/';

  event.waitUntil(
    self.registration.showNotification(title, {
      body,
      icon: '/icon-192.png',
      badge: '/icon-192.png',
      image: notif.image || data.posterUrl || undefined,
      tag: data.dedupKey || `cineverse-${Date.now()}`,
      data: {
        url: targetUrl,
        movieId: data.movieId || '',
        contentType: data.contentType || 'movie'
      }
    })
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const rawUrl = event.notification?.data?.url || '/';
  const safePath = typeof rawUrl === 'string' && rawUrl.startsWith('/') ? rawUrl : '/';
  const targetUrl = new URL(safePath, self.location.origin).href;

  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((windowClients) => {
      for (const client of windowClients) {
        if ('focus' in client) {
          client.focus();
          client.postMessage({
            type: 'CINEVERSE_NOTIFICATION_NAVIGATE',
            url: safePath
          });
          return client;
        }
      }
      if (self.clients.openWindow) {
        return self.clients.openWindow(targetUrl);
      }
      return undefined;
    })
  );
});
