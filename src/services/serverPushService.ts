import { getApps as getFirebaseAdminApps } from 'firebase-admin/app';
import { getMessaging as getFirebaseAdminMessaging } from 'firebase-admin/messaging';

export interface StoredPushSubscription {
  subscriptionId: string;
  installId: string;
  token: string;
  userId?: string | null;
  topics: string[];
  enabled: boolean;
  updatedAt: string;
}

export interface ServerPushSendInput {
  title: string;
  message: string;
  contentType: 'movie' | 'tv' | 'episode';
  movieId?: string;
  url: string;
  posterUrl?: string;
  isTest?: boolean;
  dedupKey?: string;
}

export interface ServerPushSendResponse {
  ok: boolean;
  sentCount: number;
  failedCount: number;
  tokenCount: number;
  invalidRemoved: number;
  statusMessage: string;
  warning?: string;
}

const serverSubscriptions = new Map<string, StoredPushSubscription>();
const recentDedupKeys = new Map<string, number>();

export function registerServerPushSubscription(input: {
  subscriptionId: string;
  installId: string;
  token?: string;
  userId?: string | null;
  topics?: string[];
}): StoredPushSubscription {
  const cleanId = input.subscriptionId.trim().slice(0, 128);
  const cleanInstall = input.installId.trim().slice(0, 128);
  const cleanToken = typeof input.token === 'string' ? input.token.trim().slice(0, 512) : '';
  const cleanTopics = Array.isArray(input.topics)
    ? input.topics.filter((t) => typeof t === 'string').slice(0, 10)
    : ['movies', 'tv', 'web-series', 'episodes'];

  const entry: StoredPushSubscription = {
    subscriptionId: cleanId,
    installId: cleanInstall,
    token: cleanToken,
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
      enabled: false,
      updatedAt: new Date().toISOString()
    });
  }
}

function isDuplicateSend(dedupKey?: string): boolean {
  if (!dedupKey) return false;
  const now = Date.now();
  // Clean entries older than 60 seconds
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

async function fetchActiveTokensFromFirestoreRest(
  projectId: string,
  databaseId: string,
  adminBearerToken: string
): Promise<string[]> {
  if (!projectId || !adminBearerToken) return [];
  const dbId = databaseId || '(default)';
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
    const tokens: string[] = [];
    for (const row of rows) {
      const tok = row?.document?.fields?.token?.stringValue;
      if (typeof tok === 'string' && tok.trim().length > 20) {
        tokens.push(tok.trim());
      }
    }
    return tokens;
  } catch {
    return [];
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
      invalidRemoved: 0,
      statusMessage: 'Duplicate notification skipped within deduplication window.'
    };
  }

  const safePath =
    typeof input.url === 'string' && input.url.startsWith('/') ? input.url : '/';

  // Collect tokens from both in-memory registry & Firestore pushSubscriptions
  const firestoreTokens = await fetchActiveTokensFromFirestoreRest(
    options.projectId,
    options.databaseId,
    options.adminBearerToken
  );

  const memoryTokens = Array.from(serverSubscriptions.values())
    .filter((sub) => {
      if (!sub.enabled || !sub.token || sub.token.length < 20) return false;
      if (input.isTest && options.adminUid && sub.userId && sub.userId !== options.adminUid) {
        return false;
      }
      return true;
    })
    .map((sub) => sub.token);

  const uniqueTokens = Array.from(new Set([...firestoreTokens, ...memoryTokens]));

  if (uniqueTokens.length === 0) {
    const hasVapid = Boolean((process.env.VITE_FIREBASE_VAPID_KEY || '').trim());
    return {
      ok: true,
      sentCount: 0,
      failedCount: 0,
      tokenCount: 0,
      invalidRemoved: 0,
      statusMessage: hasVapid
        ? 'No active FCM device tokens registered yet. Visitors who click "Enable Notifications" will appear here.'
        : 'Notification saved and previewed locally. Add VITE_FIREBASE_VAPID_KEY to activate remote FCM device registration.',
      warning: hasVapid
        ? undefined
        : 'VITE_FIREBASE_VAPID_KEY is not configured yet for remote browser FCM token issuance.'
    };
  }

  if (getFirebaseAdminApps().length === 0) {
    return {
      ok: false,
      sentCount: 0,
      failedCount: uniqueTokens.length,
      tokenCount: uniqueTokens.length,
      invalidRemoved: 0,
      statusMessage: 'Firebase Admin SDK is not initialized for FCM sending.'
    };
  }

  try {
    const messaging = getFirebaseAdminMessaging();
    const cleanPoster =
      typeof input.posterUrl === 'string' && /^https:\/\//i.test(input.posterUrl)
        ? input.posterUrl
        : undefined;

    const batchResp = await messaging.sendEachForMulticast({
      tokens: uniqueTokens.slice(0, 500),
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
        dedupKey: input.dedupKey || `cv_${Date.now()}`
      },
      webpush: {
        fcmOptions: {
          link: safePath
        },
        notification: {
          icon: '/icon-192.png',
          badge: '/icon-192.png',
          ...(cleanPoster ? { image: cleanPoster } : {})
        }
      }
    });

    let invalidRemoved = 0;
    batchResp.responses.forEach((resp, idx) => {
      if (!resp.success) {
        const code = resp.error?.code || '';
        if (
          code === 'messaging/registration-token-not-registered' ||
          code === 'messaging/invalid-registration-token'
        ) {
          const badTok = uniqueTokens[idx];
          for (const [subId, sub] of serverSubscriptions.entries()) {
            if (sub.token === badTok) {
              unregisterServerPushSubscription(subId);
              invalidRemoved++;
            }
          }
        }
      }
    });

    return {
      ok: batchResp.successCount > 0 || batchResp.failureCount === 0,
      sentCount: batchResp.successCount,
      failedCount: batchResp.failureCount,
      tokenCount: uniqueTokens.length,
      invalidRemoved,
      statusMessage: `FCM dispatch completed: ${batchResp.successCount} sent, ${batchResp.failureCount} failed.`
    };
  } catch (err: any) {
    return {
      ok: false,
      sentCount: 0,
      failedCount: uniqueTokens.length,
      tokenCount: uniqueTokens.length,
      invalidRemoved: 0,
      statusMessage:
        err?.message ||
        'Server FCM dispatch failed (verify Firebase Cloud Messaging Admin credentials/IAM in your cloud project).',
      warning:
        'Ensure Google Cloud ADC or Firebase service account credentials with Firebase Cloud Messaging Admin permission are available for server broadcasts.'
    };
  }
}
