import { generateVAPIDKeys, sendNotification, setVapidDetails } from 'web-push';
import { getApps as getFirebaseAdminApps } from 'firebase-admin/app';
import { getMessaging as getFirebaseAdminMessaging } from 'firebase-admin/messaging';
import type { PushContentType } from '../utils/notificationContent';

export interface WebPushSubscriptionKeys {
  p256dh: string;
  auth: string;
}

export interface WebPushSubscriptionPayload {
  endpoint: string;
  keys: WebPushSubscriptionKeys;
}

export interface StoredPushSubscription {
  subscriptionId: string;
  installId: string;
  token: string;
  pushEndpoint?: string;
  pushP256dh?: string;
  pushAuth?: string;
  pushMode?: 'webpush' | 'fcm' | 'hybrid';
  browser?: string;
  platform?: string;
  userId?: string | null;
  topics: string[];
  enabled: boolean;
  updatedAt: string;
}

export interface ServerPushSendInput {
  title: string;
  message: string;
  contentType: PushContentType;
  topic?: string;
  movieId?: string;
  url: string;
  posterUrl?: string;
  isTest?: boolean;
  dedupKey?: string;
  targetSubscription?: WebPushSubscriptionPayload;
}

export interface ServerPushSendResponse {
  ok: boolean;
  sentCount: number;
  failedCount: number;
  tokenCount: number;
  webPushCount: number;
  invalidRemoved: number;
  statusMessage: string;
  warning?: string;
}

export interface ServerPushPublicConfig {
  vapidPublicKey: string;
  vapidPersistedInEnv: boolean;
  firebaseVapidKey: string;
  hasFirebaseVapidKey: boolean;
}

const serverSubscriptions = new Map<string, StoredPushSubscription>();
const recentDedupKeys = new Map<string, number>();

let runtimeVapidKeys: {
  publicKey: string;
  privateKey: string;
  persistedInEnv: boolean;
  subject: string;
} | null = null;

function isValidUrlBase64VapidKey(key: string): boolean {
  return /^[A-Za-z0-9_-]{60,120}$/.test(key.trim());
}

const DEFAULT_VAPID_SUBJECT = 'mailto:novafx22007@gmail.com';

export function normalizeVapidSubject(raw?: string): string {
  const unquoted = (raw || '')
    .trim()
    .replace(/^['"]+|['"]+$/g, '')
    .trim();
  if (!unquoted) return DEFAULT_VAPID_SUBJECT;

  // Handle "mailto: <email@domain>" or "mailto: Name <email@domain>" or "mailto: email@domain"
  const mailtoEmailMatch = unquoted.match(/^mailto:\s*(?:[^<]*<)?([^\s<>'"]+@[^\s<>'"]+\.[^\s<>'"]+)>?$/i);
  if (mailtoEmailMatch?.[1]) {
    return `mailto:${mailtoEmailMatch[1].trim()}`;
  }

  // Handle bare email without "mailto:" scheme
  const bareEmailMatch = unquoted.match(/^<?([^\s<>'"]+@[^\s<>'"]+\.[^\s<>'"]+)>?$/);
  if (bareEmailMatch?.[1]) {
    return `mailto:${bareEmailMatch[1].trim()}`;
  }

  // Validate http(s) URLs cleanly
  try {
    const parsed = new URL(unquoted);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
  } catch {
    // Fall through to safe default
  }

  return DEFAULT_VAPID_SUBJECT;
}

export function getOrInitializeVapidConfig(): ServerPushPublicConfig {
  const envPublic = (process.env.VAPID_PUBLIC_KEY || '').trim();
  const envPrivate = (process.env.VAPID_PRIVATE_KEY || '').trim();
  const firebaseVapidKey = (process.env.VITE_FIREBASE_VAPID_KEY || '').trim();
  const subject = normalizeVapidSubject(process.env.VAPID_SUBJECT);

  if (!runtimeVapidKeys) {
    if (envPublic && envPrivate && isValidUrlBase64VapidKey(envPublic)) {
      runtimeVapidKeys = {
        publicKey: envPublic,
        privateKey: envPrivate,
        persistedInEnv: true,
        subject
      };
    } else {
      const generated = generateVAPIDKeys();
      runtimeVapidKeys = {
        publicKey: generated.publicKey,
        privateKey: generated.privateKey,
        persistedInEnv: false,
        subject
      };
    }

    try {
      setVapidDetails(
        runtimeVapidKeys.subject,
        runtimeVapidKeys.publicKey,
        runtimeVapidKeys.privateKey
      );
    } catch {
      runtimeVapidKeys.subject = DEFAULT_VAPID_SUBJECT;
      try {
        setVapidDetails(
          runtimeVapidKeys.subject,
          runtimeVapidKeys.publicKey,
          runtimeVapidKeys.privateKey
        );
      } catch {
        const generated = generateVAPIDKeys();
        runtimeVapidKeys = {
          publicKey: generated.publicKey,
          privateKey: generated.privateKey,
          persistedInEnv: false,
          subject: DEFAULT_VAPID_SUBJECT
        };
        setVapidDetails(
          runtimeVapidKeys.subject,
          runtimeVapidKeys.publicKey,
          runtimeVapidKeys.privateKey
        );
      }
    }
  }

  return {
    vapidPublicKey: runtimeVapidKeys.publicKey,
    vapidPersistedInEnv: runtimeVapidKeys.persistedInEnv,
    firebaseVapidKey,
    hasFirebaseVapidKey: Boolean(firebaseVapidKey)
  };
}

function isSafePushEndpoint(endpoint: unknown): endpoint is string {
  if (typeof endpoint !== 'string') return false;
  const trimmed = endpoint.trim();
  if (!trimmed || trimmed.length > 1000) return false;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || (parsed.protocol === 'http:' && (parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1'));
  } catch {
    return false;
  }
}

export function registerServerPushSubscription(input: {
  subscriptionId: string;
  installId: string;
  token?: string;
  pushSubscription?: Partial<WebPushSubscriptionPayload>;
  previousEndpoint?: string;
  pushMode?: 'webpush' | 'fcm' | 'hybrid';
  browser?: string;
  platform?: string;
  userId?: string | null;
  topics?: string[];
}): StoredPushSubscription {
  const cleanId = input.subscriptionId.trim().slice(0, 128);
  const cleanInstall = input.installId.trim().slice(0, 128);
  const cleanToken = typeof input.token === 'string' ? input.token.trim().slice(0, 512) : '';

  const endpoint = isSafePushEndpoint(input.pushSubscription?.endpoint)
    ? input.pushSubscription.endpoint.trim()
    : '';
  const p256dh =
    typeof input.pushSubscription?.keys?.p256dh === 'string'
      ? input.pushSubscription.keys.p256dh.trim().slice(0, 300)
      : '';
  const authSecret =
    typeof input.pushSubscription?.keys?.auth === 'string'
      ? input.pushSubscription.keys.auth.trim().slice(0, 200)
      : '';

  const cleanTopics = Array.isArray(input.topics)
    ? input.topics.filter((t) => typeof t === 'string').slice(0, 12)
    : ['movies', 'tv', 'web-series', 'episodes', 'tv-channels', 'news', 'announcements'];

  if (input.previousEndpoint) {
    for (const [k, existing] of serverSubscriptions.entries()) {
      if (existing.pushEndpoint === input.previousEndpoint && k !== cleanId) {
        serverSubscriptions.delete(k);
      }
    }
  }

  // Deduplicate if the same browser endpoint already exists under a different subscriptionId
  if (endpoint) {
    for (const [k, existing] of serverSubscriptions.entries()) {
      if (existing.pushEndpoint === endpoint && k !== cleanId) {
        serverSubscriptions.delete(k);
      }
    }
  }

  const resolvedMode: 'webpush' | 'fcm' | 'hybrid' =
    endpoint && p256dh && authSecret
      ? cleanToken
        ? 'hybrid'
        : 'webpush'
      : input.pushMode || 'fcm';

  const entry: StoredPushSubscription = {
    subscriptionId: cleanId,
    installId: cleanInstall,
    token: cleanToken,
    pushEndpoint: endpoint || undefined,
    pushP256dh: p256dh || undefined,
    pushAuth: authSecret || undefined,
    pushMode: resolvedMode,
    browser: typeof input.browser === 'string' ? input.browser.trim().slice(0, 60) : undefined,
    platform: typeof input.platform === 'string' ? input.platform.trim().slice(0, 60) : undefined,
    userId: input.userId || null,
    topics: cleanTopics,
    enabled: true,
    updatedAt: new Date().toISOString()
  };

  serverSubscriptions.set(cleanId, entry);
  return entry;
}

export function unregisterServerPushSubscription(subscriptionId: string): void {
  const existing = serverSubscriptions.get(subscriptionId);
  if (existing) {
    serverSubscriptions.set(subscriptionId, {
      ...existing,
      token: '',
      pushEndpoint: undefined,
      pushP256dh: undefined,
      pushAuth: undefined,
      enabled: false,
      updatedAt: new Date().toISOString()
    });
  }
}

export function getInMemorySubscriberStats(): {
  activeCount: number;
  webPushCount: number;
  browsers: Record<string, number>;
} {
  let activeCount = 0;
  let webPushCount = 0;
  const browsers: Record<string, number> = {};

  for (const sub of serverSubscriptions.values()) {
    if (!sub.enabled) continue;
    activeCount++;
    if (sub.pushEndpoint && sub.pushP256dh && sub.pushAuth) {
      webPushCount++;
    }
    const label = sub.browser || sub.platform || 'Web Browser';
    browsers[label] = (browsers[label] || 0) + 1;
  }

  return { activeCount, webPushCount, browsers };
}

function isDuplicateSend(dedupKey?: string): boolean {
  if (!dedupKey) return false;
  const now = Date.now();
  for (const [k, ts] of recentDedupKeys.entries()) {
    if (now - ts > 60_000) recentDedupKeys.delete(k);
  }
  const prev = recentDedupKeys.get(dedupKey);
  if (prev && now - prev < 30_000) {
    return true;
  }
  recentDedupKeys.set(dedupKey, now);
  return false;
}

async function fetchActiveSubscriptionsFromFirestoreRest(
  projectId: string,
  databaseId: string,
  adminBearerToken: string
): Promise<StoredPushSubscription[]> {
  if (!projectId || !adminBearerToken) return [];
  const dbId = databaseId || 'ai-studio-cineverse-3f134967-5e9f-46c9-a48b-ceeffbb9e0be';
  const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
    projectId
  )}/databases/${encodeURIComponent(dbId)}/documents:runQuery`;

  try {
    const resp = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminBearerToken}`
      },
      body: JSON.stringify({
        structuredQuery: {
          from: [{ collectionId: 'pushSubscriptions' }],
          where: {
            fieldFilter: {
              field: { fieldPath: 'enabled' },
              op: 'EQUAL',
              value: { booleanValue: true }
            }
          },
          limit: 500
        }
      })
    });

    if (!resp.ok) return [];
    const rows = (await resp.json()) as any[];
    const list: StoredPushSubscription[] = [];

    for (const row of rows) {
      const fields = row?.document?.fields;
      if (!fields) continue;

      const docName = String(row.document.name || '');
      const docId = docName.split('/').pop() || '';
      const subscriptionId = fields.subscriptionId?.stringValue || docId;
      const installId = fields.installId?.stringValue || docId;
      const token = (fields.token?.stringValue || '').trim();
      const pushEndpoint = (fields.pushEndpoint?.stringValue || '').trim();
      const pushP256dh = (fields.pushP256dh?.stringValue || '').trim();
      const pushAuth = (fields.pushAuth?.stringValue || '').trim();
      const browser = (fields.browser?.stringValue || '').trim();
      const platform = (fields.platform?.stringValue || '').trim();
      const userId = fields.userId?.stringValue || null;
      const updatedAt = fields.updatedAt?.stringValue || new Date().toISOString();
      const topicsRaw = fields.topics?.arrayValue?.values;
      const topics = Array.isArray(topicsRaw)
        ? topicsRaw.map((v: any) => v?.stringValue).filter((s: unknown): s is string => typeof s === 'string')
        : ['movies', 'tv', 'web-series', 'episodes', 'tv-channels', 'news', 'announcements'];

      if (subscriptionId) {
        list.push({
          subscriptionId,
          installId,
          token,
          pushEndpoint: isSafePushEndpoint(pushEndpoint) ? pushEndpoint : undefined,
          pushP256dh: pushP256dh || undefined,
          pushAuth: pushAuth || undefined,
          browser: browser || undefined,
          platform: platform || undefined,
          userId,
          topics,
          enabled: true,
          updatedAt
        });
      }
    }
    return list;
  } catch {
    return [];
  }
}

async function disableExpiredFirestoreSubscription(
  projectId: string,
  databaseId: string,
  adminBearerToken: string,
  subscriptionId: string
): Promise<void> {
  if (!projectId || !adminBearerToken || !subscriptionId) return;
  const dbId = databaseId || 'ai-studio-cineverse-3f134967-5e9f-46c9-a48b-ceeffbb9e0be';
  const docUrl = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
    projectId
  )}/databases/${encodeURIComponent(dbId)}/documents/pushSubscriptions/${encodeURIComponent(
    subscriptionId
  )}?updateMask.fieldPaths=enabled&updateMask.fieldPaths=updatedAt`;

  try {
    await fetch(docUrl, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminBearerToken}`
      },
      body: JSON.stringify({
        fields: {
          enabled: { booleanValue: false },
          updatedAt: { stringValue: new Date().toISOString() }
        }
      })
    });
  } catch {
    // Non-fatal cleanup attempt
  }
}

export async function dispatchPushNotificationBroadcast(
  input: ServerPushSendInput,
  options: {
    projectId: string;
    databaseId: string;
    adminBearerToken: string;
    adminUid: string;
  }
): Promise<ServerPushSendResponse> {
  if (!input.isTest && isDuplicateSend(input.dedupKey)) {
    return {
      ok: true,
      sentCount: 0,
      failedCount: 0,
      tokenCount: 0,
      webPushCount: 0,
      invalidRemoved: 0,
      statusMessage: 'Duplicate notification skipped within deduplication window.'
    };
  }

  // Ensure VAPID details are configured before webpush.sendNotification
  const vapidConfig = getOrInitializeVapidConfig();

  const safePath =
    typeof input.url === 'string' && input.url.startsWith('/') ? input.url : '/';

  const cleanPoster =
    typeof input.posterUrl === 'string' && /^https:\/\//i.test(input.posterUrl)
      ? input.posterUrl
      : undefined;

  // Merge active subscriptions from Firestore and in-memory registry
  const firestoreSubs = await fetchActiveSubscriptionsFromFirestoreRest(
    options.projectId,
    options.databaseId,
    options.adminBearerToken
  );

  const mergedByEndpointOrId = new Map<string, StoredPushSubscription>();
  const addMerged = (sub: StoredPushSubscription) => {
    if (!sub.enabled) return;
    const key = sub.pushEndpoint || sub.token || sub.subscriptionId;
    if (!key) return;
    const prev = mergedByEndpointOrId.get(key);
    if (!prev || Date.parse(sub.updatedAt) >= Date.parse(prev.updatedAt)) {
      mergedByEndpointOrId.set(key, sub);
    }
  };

  firestoreSubs.forEach(addMerged);
  for (const sub of serverSubscriptions.values()) {
    addMerged(sub);
  }

  let candidates = Array.from(mergedByEndpointOrId.values());

  // On "Send Test Notification", prioritize caller's explicit subscription or admin's active devices
  if (input.isTest) {
    if (
      input.targetSubscription &&
      isSafePushEndpoint(input.targetSubscription.endpoint) &&
      input.targetSubscription.keys?.p256dh &&
      input.targetSubscription.keys?.auth
    ) {
      const targetEndpoint = input.targetSubscription.endpoint.trim();
      const existingMatch = candidates.find((c) => c.pushEndpoint === targetEndpoint);
      candidates = [
        existingMatch || {
          subscriptionId: `test_${Date.now().toString(36)}`,
          installId: 'admin_test_device',
          token: '',
          pushEndpoint: targetEndpoint,
          pushP256dh: input.targetSubscription.keys.p256dh,
          pushAuth: input.targetSubscription.keys.auth,
          topics: ['movies', 'tv', 'web-series', 'episodes', 'tv-channels', 'news', 'announcements'],
          enabled: true,
          updatedAt: new Date().toISOString()
        }
      ];
    } else if (options.adminUid) {
      const adminSubs = candidates.filter((c) => c.userId === options.adminUid);
      if (adminSubs.length > 0) {
        candidates = adminSubs;
      }
    }
  } else if (input.topic) {
    // Respect visitor topic preferences when a specific topic is supplied
    const wanted = input.topic.toLowerCase();
    candidates = candidates.filter(
      (c) =>
        !Array.isArray(c.topics) ||
        c.topics.length === 0 ||
        c.topics.some((t) => t.toLowerCase() === wanted)
    );
  }

  const webPushTargets = candidates.filter(
    (c) => Boolean(c.pushEndpoint && c.pushP256dh && c.pushAuth)
  );
  const fcmOnlyTokens = Array.from(
    new Set(
      candidates
        .filter((c) => !(c.pushEndpoint && c.pushP256dh && c.pushAuth) && c.token && c.token.length > 20)
        .map((c) => c.token)
    )
  );

  if (webPushTargets.length === 0 && fcmOnlyTokens.length === 0) {
    return {
      ok: true,
      sentCount: 0,
      failedCount: 0,
      tokenCount: 0,
      webPushCount: 0,
      invalidRemoved: 0,
      statusMessage:
        'No subscribed devices found yet. Visitors must click "Enable Notifications" to receive OS push alerts.',
      warning: vapidConfig.vapidPersistedInEnv
        ? undefined
        : 'Using runtime session VAPID keys. Add persistent VAPID_PUBLIC_KEY & VAPID_PRIVATE_KEY to environment secrets so subscriptions survive server restarts.'
    };
  }

  const dedupTag = input.dedupKey || `cv_${Date.now()}`;
  const webPushPayload = JSON.stringify({
    cineversePush: true,
    data: {
      source: 'cineverse-webpush',
      title: input.title.slice(0, 140),
      message: input.message.slice(0, 320),
      icon: '/icon-192.png',
      badge: '/icon-192.png',
      contentType: input.contentType,
      movieId: input.movieId || '',
      url: safePath,
      posterUrl: cleanPoster || '',
      dedupKey: dedupTag
    }
  });

  let sentCount = 0;
  let failedCount = 0;
  let invalidRemoved = 0;
  const deliveryWarnings: string[] = [];

  // 1) Primary Free-Tier Delivery: Standard W3C Web Push (VAPID) -> Chrome, Edge, Firefox, Safari
  if (webPushTargets.length > 0) {
    const results = await Promise.allSettled(
      webPushTargets.slice(0, 500).map(async (sub) => {
        try {
          await sendNotification(
            {
              endpoint: sub.pushEndpoint!,
              keys: {
                p256dh: sub.pushP256dh!,
                auth: sub.pushAuth!
              }
            },
            webPushPayload,
            {
              TTL: 86_400,
              urgency: input.contentType === 'news' || input.isTest ? 'high' : 'normal'
            }
          );
          return { ok: true as const };
        } catch (err: any) {
          const statusCode = Number(err?.statusCode || 0);
          if (statusCode === 404 || statusCode === 410) {
            unregisterServerPushSubscription(sub.subscriptionId);
            await disableExpiredFirestoreSubscription(
              options.projectId,
              options.databaseId,
              options.adminBearerToken,
              sub.subscriptionId
            );
            return { ok: false as const, expired: true, reason: `HTTP ${statusCode}` };
          }
          return {
            ok: false as const,
            expired: false,
            reason: err?.body || err?.message || `HTTP ${statusCode || 'error'}`
          };
        }
      })
    );

    results.forEach((res) => {
      if (res.status === 'fulfilled') {
        if (res.value.ok) {
          sentCount++;
        } else {
          failedCount++;
          if (res.value.expired) {
            invalidRemoved++;
          } else if (deliveryWarnings.length < 2) {
            deliveryWarnings.push(String(res.value.reason));
          }
        }
      } else {
        failedCount++;
      }
    });
  }

  // 2) Legacy FCM-only fallback (for older registrations that lack Web Push keys)
  if (fcmOnlyTokens.length > 0 && getFirebaseAdminApps().length > 0) {
    try {
      const messaging = getFirebaseAdminMessaging();
      const batchResp = await messaging.sendEachForMulticast({
        tokens: fcmOnlyTokens.slice(0, 500),
        notification: {
          title: input.title.slice(0, 140),
          body: input.message.slice(0, 320),
          ...(cleanPoster ? { imageUrl: cleanPoster } : {})
        },
        data: {
          title: input.title.slice(0, 140),
          message: input.message.slice(0, 320),
          contentType: input.contentType,
          movieId: input.movieId || '',
          url: safePath,
          posterUrl: cleanPoster || '',
          dedupKey: dedupTag
        },
        webpush: {
          fcmOptions: { link: safePath },
          notification: {
            icon: '/icon-192.png',
            badge: '/icon-192.png',
            ...(cleanPoster ? { image: cleanPoster } : {})
          }
        }
      });

      sentCount += batchResp.successCount;
      failedCount += batchResp.failureCount;

      batchResp.responses.forEach((resp, idx) => {
        if (!resp.success) {
          const code = resp.error?.code || '';
          if (
            code === 'messaging/registration-token-not-registered' ||
            code === 'messaging/invalid-registration-token'
          ) {
            const badTok = fcmOnlyTokens[idx];
            for (const [subId, sub] of serverSubscriptions.entries()) {
              if (sub.token === badTok) {
                unregisterServerPushSubscription(subId);
                invalidRemoved++;
              }
            }
          }
        }
      });
    } catch (err: any) {
      failedCount += fcmOnlyTokens.length;
      if (webPushTargets.length === 0) {
        deliveryWarnings.push(
          err?.message ||
            'Legacy FCM tokens require Firebase Admin credentials; new Web Push subscriptions deliver directly.'
        );
      }
    }
  }

  const totalTargets = webPushTargets.length + fcmOnlyTokens.length;
  const warningMsg =
    deliveryWarnings.length > 0
      ? deliveryWarnings.join(' | ')
      : !vapidConfig.vapidPersistedInEnv
        ? 'Dispatched using runtime VAPID keys. Add persistent VAPID_PUBLIC_KEY & VAPID_PRIVATE_KEY env secrets before restarting server.'
        : undefined;

  return {
    ok: sentCount > 0 || failedCount === 0,
    sentCount,
    failedCount,
    tokenCount: totalTargets,
    webPushCount: webPushTargets.length,
    invalidRemoved,
    statusMessage:
      sentCount > 0
        ? `Push delivered to ${sentCount} device${sentCount === 1 ? '' : 's'}${failedCount > 0 ? ` (${failedCount} failed${invalidRemoved > 0 ? `, ${invalidRemoved} expired cleaned up` : ''})` : ''}.`
        : `Push attempt completed: 0 delivered, ${failedCount} failed${invalidRemoved > 0 ? ` (${invalidRemoved} expired subscriptions removed)` : ''}.`,
    warning: warningMsg
  };
}
