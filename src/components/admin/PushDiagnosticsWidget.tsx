import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  Bell,
  CheckCircle2,
  Cpu,
  KeyRound,
  RefreshCw,
  Server,
  ShieldAlert,
  Users,
  ArrowUpRight
} from 'lucide-react';
import {
  collection,
  getCountFromServer,
  query,
  where
} from 'firebase/firestore';
import { auth, db } from '../../lib/firebase';
import {
  getSafeNotificationPermission,
  getSafeServiceWorker
} from '../../utils/safeBrowser';

enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write'
}

interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email
        })) || []
    },
    operationType,
    path
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

interface RegisteredWorkerInfo {
  scriptUrl: string;
  scriptPath: string;
  scope: string;
  state: 'activated' | 'waiting' | 'installing' | 'redundant' | 'unknown';
  hasPushSubscription: boolean;
}

interface PushDiagnosticsSnapshot {
  vapidConfigured: boolean;
  vapidPersistedInEnv: boolean;
  hasFirebaseVapidKey: boolean;
  maskedPublicKey: string;
  firestoreActiveCount: number | null;
  firestoreTotalCount: number | null;
  serverMemoryActiveCount: number;
  serverWebPushCount: number;
  browserBreakdown: Record<string, number>;
  serviceWorkerSupported: boolean;
  notificationPermission: NotificationPermission | 'unsupported';
  workers: RegisteredWorkerInfo[];
  checkedAt: string;
}

interface PushDiagnosticsWidgetProps {
  onOpenPushManager?: () => void;
}

function maskPublicKey(raw: string): string {
  const clean = (raw || '').trim();
  if (!clean) return 'Not configured';
  if (clean.length <= 16) return clean;
  return `${clean.slice(0, 8)}…${clean.slice(-8)}`;
}

function resolveWorkerState(reg: ServiceWorkerRegistration): RegisteredWorkerInfo['state'] {
  if (reg.active) return 'activated';
  if (reg.waiting) return 'waiting';
  if (reg.installing) return 'installing';
  return 'unknown';
}

function toRelativePath(rawUrl: string): string {
  try {
    const parsed = new URL(rawUrl);
    return parsed.pathname || rawUrl;
  } catch {
    return rawUrl;
  }
}

export const PushDiagnosticsWidget: React.FC<PushDiagnosticsWidgetProps> = ({
  onOpenPushManager
}) => {
  const [snapshot, setSnapshot] = useState<PushDiagnosticsSnapshot | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const loadDiagnostics = useCallback(async () => {
    setIsLoading(true);
    setErrorMessage(null);

    try {
      const idToken = auth.currentUser
        ? await auth.currentUser.getIdToken().catch(() => '')
        : '';

      const [configData, statsData] = await Promise.all([
        fetch('/api/notifications/config')
          .then((r) => (r.ok ? r.json() : null))
          .catch(() => null),
        idToken
          ? fetch('/api/notifications/stats', {
              headers: { Authorization: `Bearer ${idToken}` }
            })
              .then((r) => (r.ok ? r.json() : null))
              .catch(() => null)
          : Promise.resolve(null)
      ]);

      let firestoreActiveCount: number | null = null;
      let firestoreTotalCount: number | null = null;

      if (auth.currentUser) {
        try {
          const activeQuery = query(
            collection(db, 'pushSubscriptions'),
            where('enabled', '==', true)
          );
          const [activeSnap, totalSnap] = await Promise.all([
            getCountFromServer(activeQuery),
            getCountFromServer(collection(db, 'pushSubscriptions'))
          ]);
          firestoreActiveCount = activeSnap.data().count;
          firestoreTotalCount = totalSnap.data().count;
        } catch (err) {
          try {
            handleFirestoreError(err, OperationType.LIST, 'pushSubscriptions');
          } catch (wrappedErr: any) {
            setErrorMessage(
              'Unable to query Firestore pushSubscriptions count. Verify admin permissions or network connectivity.'
            );
            void wrappedErr;
          }
        }
      }

      const swContainer = getSafeServiceWorker();
      const serviceWorkerSupported = swContainer !== null;
      const notificationPermission = getSafeNotificationPermission();

      let workers: RegisteredWorkerInfo[] = [];
      if (swContainer) {
        try {
          const regs = await swContainer.getRegistrations();
          workers = await Promise.all(
            regs.map(async (reg) => {
              const sw = reg.active || reg.waiting || reg.installing;
              const scriptUrl = sw?.scriptURL || '';
              let hasPushSubscription = false;
              try {
                const sub = await reg.pushManager?.getSubscription();
                hasPushSubscription = Boolean(sub?.endpoint);
              } catch {
                hasPushSubscription = false;
              }
              return {
                scriptUrl,
                scriptPath: scriptUrl ? toRelativePath(scriptUrl) : '(pending script)',
                scope: reg.scope ? toRelativePath(reg.scope) : '/',
                state: resolveWorkerState(reg),
                hasPushSubscription
              };
            })
          );
        } catch {
          workers = [];
        }
      }

      const publicKey =
        (typeof configData?.vapidPublicKey === 'string' && configData.vapidPublicKey) ||
        (typeof statsData?.vapidPublicKey === 'string' && statsData.vapidPublicKey) ||
        '';

      setSnapshot({
        vapidConfigured: Boolean(configData?.hasVapidKey || publicKey),
        vapidPersistedInEnv: Boolean(
          configData?.vapidPersistedInEnv ?? statsData?.vapidPersistedInEnv
        ),
        hasFirebaseVapidKey: Boolean(
          configData?.hasFirebaseVapidKey ?? statsData?.hasFirebaseVapidKey
        ),
        maskedPublicKey: maskPublicKey(publicKey),
        firestoreActiveCount,
        firestoreTotalCount,
        serverMemoryActiveCount: Number(statsData?.memoryStats?.activeCount || 0),
        serverWebPushCount: Number(statsData?.memoryStats?.webPushCount || 0),
        browserBreakdown:
          statsData?.memoryStats?.browsers &&
          typeof statsData.memoryStats.browsers === 'object'
            ? statsData.memoryStats.browsers
            : {},
        serviceWorkerSupported,
        notificationPermission,
        workers,
        checkedAt: new Date().toISOString()
      });
    } catch (err: any) {
      setErrorMessage(err?.message || 'Failed to collect push notification diagnostics.');
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadDiagnostics();
  }, [loadDiagnostics]);

  const effectiveActiveCount =
    snapshot?.firestoreActiveCount !== null && snapshot?.firestoreActiveCount !== undefined
      ? Math.max(snapshot.firestoreActiveCount, snapshot.serverMemoryActiveCount)
      : snapshot?.serverMemoryActiveCount ?? 0;

  const vapidStatusLabel = !snapshot
    ? 'Checking'
    : snapshot.vapidPersistedInEnv
      ? 'Persistent Env Keys'
      : snapshot.vapidConfigured
        ? 'Session Runtime Keys'
        : 'Not Configured';

  return (
    <section
      aria-label="Web Push Diagnostics"
      className="p-6 rounded-3xl cv-admin-card flex flex-col gap-5"
    >
      {/* Header Row */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-white/10">
        <div className="flex items-start sm:items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-indigo-500/20 border border-indigo-500/30 flex items-center justify-center text-[#8B5CF6] shrink-0">
            <Bell className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-base font-bold cv-admin-text-main tracking-tight font-space-grotesk">
              Push Notification Diagnostics
            </h3>
            <p className="text-xs cv-admin-text-muted">
              Live VAPID key readiness, browser Service Worker registrations, and Firestore subscriber totals
              {snapshot?.checkedAt && (
                <>
                  {' '}
                  · Checked{' '}
                  <span className="font-mono tabular-nums cv-admin-text-main">
                    {new Date(snapshot.checkedAt).toLocaleTimeString()}
                  </span>
                </>
              )}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 self-start sm:self-auto">
          <button
            type="button"
            onClick={() => void loadDiagnostics()}
            disabled={isLoading}
            className="px-3.5 py-2 rounded-xl cv-admin-btn-secondary text-xs font-semibold flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 disabled:opacity-50 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>

          {onOpenPushManager && (
            <button
              type="button"
              onClick={onOpenPushManager}
              className="px-3.5 py-2 rounded-xl cv-admin-btn-primary text-xs font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <span>Push Manager</span>
              <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {errorMessage && (
        <div className="p-3.5 rounded-xl bg-amber-500/10 border border-amber-500/30 text-xs text-amber-500 flex items-center gap-2.5">
          <ShieldAlert className="w-4 h-4 text-amber-500 shrink-0" />
          <span>{errorMessage}</span>
        </div>
      )}

      {/* Three-Column Diagnostic Summary Strip */}
      {isLoading && !snapshot ? (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 py-2">
          {[0, 1, 2].map((idx) => (
            <div key={idx} className="flex flex-col gap-2 animate-pulse">
              <div className="h-3 w-32 rounded bg-white/10" />
              <div className="h-6 w-40 rounded bg-white/10" />
              <div className="h-3 w-48 rounded bg-white/5" />
            </div>
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 md:divide-x md:divide-white/10">
          {/* 1. VAPID Key Configuration Status */}
          <div className="flex flex-col gap-2">
            <div className="flex items-center justify-between text-xs cv-admin-text-muted">
              <span className="font-semibold">VAPID Key Configuration</span>
              <KeyRound className="w-4 h-4 cv-admin-text-muted" />
            </div>

            <div className="flex items-center gap-2">
              {snapshot?.vapidPersistedInEnv ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
              ) : snapshot?.vapidConfigured ? (
                <AlertTriangle className="w-4 h-4 text-amber-500 shrink-0" />
              ) : (
                <ShieldAlert className="w-4 h-4 text-red-500 shrink-0" />
              )}
              <span
                className={`text-sm font-bold ${
                  snapshot?.vapidPersistedInEnv
                    ? 'text-emerald-500'
                    : snapshot?.vapidConfigured
                      ? 'text-amber-500'
                      : 'text-red-500'
                }`}
              >
                {vapidStatusLabel}
              </span>
            </div>

            <div className="text-xs cv-admin-text-muted flex flex-col gap-1">
              <div>
                Public key:{' '}
                <span className="font-mono tabular-nums cv-admin-text-main">
                  {snapshot?.maskedPublicKey || 'Unavailable'}
                </span>
              </div>
              <div>
                FCM Web Push cert:{' '}
                <span className="cv-admin-text-main">
                  {snapshot?.hasFirebaseVapidKey ? 'Configured' : 'Not set'}
                </span>
                {' · '}
                Env secret:{' '}
                <span className="cv-admin-text-main">
                  {snapshot?.vapidPersistedInEnv ? 'Persisted' : 'Ephemeral'}
                </span>
              </div>
            </div>
          </div>

          {/* 2. Registered Service Workers */}
          <div className="flex flex-col gap-2 md:pl-6">
            <div className="flex items-center justify-between text-xs cv-admin-text-muted">
              <span className="font-semibold">Registered Service Workers</span>
              <Cpu className="w-4 h-4 cv-admin-text-muted" />
            </div>

            <div className="flex items-baseline gap-2">
              <span className="text-2xl font-extrabold cv-admin-text-main font-mono tabular-nums">
                {snapshot?.workers.length ?? 0}
              </span>
              <span className="text-xs cv-admin-text-muted">
                {snapshot?.serviceWorkerSupported
                  ? `in this browser · Permission: ${snapshot.notificationPermission}`
                  : 'Service Worker API unavailable'}
              </span>
            </div>

            <div className="text-xs cv-admin-text-muted">
              {snapshot && snapshot.workers.length > 0 ? (
                <span>
                  Primary worker:{' '}
                  <span className="font-mono cv-admin-text-main">
                    {snapshot.workers[0].scriptPath}
                  </span>
                  {' · '}
                  <span className="text-emerald-500 capitalize">{snapshot.workers[0].state}</span>
                </span>
              ) : (
                <span>No service workers registered on this origin yet.</span>
              )}
            </div>
          </div>

          {/* 3. Active Subscription Count */}
          <div className="flex flex-col gap-2 md:pl-6">
            <div className="flex items-center justify-between text-xs cv-admin-text-muted">
              <span className="font-semibold">Active Subscriptions</span>
              <Users className="w-4 h-4 cv-admin-text-muted" />
            </div>

            <div className="flex items-baseline gap-2">
              <span className="text-2xl font-extrabold cv-admin-text-main font-mono tabular-nums">
                {effectiveActiveCount}
              </span>
              <span className="text-xs cv-admin-text-muted">
                enabled device{effectiveActiveCount === 1 ? '' : 's'}
              </span>
            </div>

            <div className="text-xs cv-admin-text-muted flex flex-wrap items-center gap-x-2 gap-y-0.5">
              <span>
                Firestore active:{' '}
                <span className="font-mono tabular-nums cv-admin-text-main">
                  {snapshot?.firestoreActiveCount ?? '—'}
                </span>
              </span>
              <span aria-hidden="true">·</span>
              <span>
                Total stored:{' '}
                <span className="font-mono tabular-nums cv-admin-text-main">
                  {snapshot?.firestoreTotalCount ?? '—'}
                </span>
              </span>
              <span aria-hidden="true">·</span>
              <span>
                Server Web Push:{' '}
                <span className="font-mono tabular-nums cv-admin-text-main">
                  {snapshot?.serverWebPushCount ?? 0}
                </span>
              </span>
            </div>
          </div>
        </div>
      )}

      {/* Registered Service Workers Detail Table */}
      <div className="pt-4 border-t border-white/10 flex flex-col gap-3">
        <div className="flex items-center justify-between">
          <div className="text-xs font-semibold cv-admin-text-main flex items-center gap-2">
            <Server className="w-3.5 h-3.5 cv-admin-text-muted" />
            <span>Browser Service Worker Registrations</span>
          </div>
          {!snapshot?.vapidPersistedInEnv && snapshot?.vapidConfigured && (
            <span className="text-[11px] text-amber-500">
              Set VAPID_PUBLIC_KEY &amp; VAPID_PRIVATE_KEY in secrets to persist keys across restarts
            </span>
          )}
        </div>

        {snapshot && snapshot.workers.length > 0 ? (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="cv-admin-text-muted border-b border-white/10 text-[11px]">
                <tr>
                  <th className="pb-2.5 font-medium">Script</th>
                  <th className="pb-2.5 font-medium">Scope</th>
                  <th className="pb-2.5 font-medium">Lifecycle</th>
                  <th className="pb-2.5 font-medium text-right">Push Endpoint</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {snapshot.workers.map((worker, idx) => (
                  <tr key={`${worker.scriptUrl}-${worker.scope}-${idx}`} className="h-10">
                    <td className="py-2 font-mono cv-admin-text-main">{worker.scriptPath}</td>
                    <td className="py-2 font-mono cv-admin-text-muted">{worker.scope}</td>
                    <td className="py-2">
                      <span
                        className={`inline-flex items-center gap-1.5 font-medium capitalize ${
                          worker.state === 'activated'
                            ? 'text-emerald-500'
                            : worker.state === 'waiting' || worker.state === 'installing'
                              ? 'text-amber-500'
                              : 'cv-admin-text-muted'
                        }`}
                      >
                        {worker.state === 'activated' && (
                          <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                        )}
                        <span>{worker.state}</span>
                      </span>
                    </td>
                    <td className="py-2 text-right font-mono cv-admin-text-muted">
                      {worker.hasPushSubscription ? 'Subscribed' : 'Not subscribed'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="py-3 text-xs cv-admin-text-muted">
            {isLoading
              ? 'Scanning browser service workers…'
              : 'No service workers are currently registered in this browser session. Visitors register /firebase-messaging-sw.js when enabling notifications.'}
          </div>
        )}
      </div>
    </section>
  );
};
