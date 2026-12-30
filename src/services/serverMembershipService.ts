import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { initializeApp as initFirebaseAdminApp, getApps as getFirebaseAdminApps } from 'firebase-admin/app';
import { getAuth as getFirebaseAdminAuth } from 'firebase-admin/auth';
import type {
  AccessCheckRequest,
  AccessCheckResult,
  ContentAccessTier,
  ContentMonetizationConfig,
  DevTestTierChoice,
  DownloadAccessCheckResult,
  EffectiveMembershipState,
  MegaUnlockConfig,
  MembershipConfig,
  MembershipEntitlement,
  PaymentMethodKind,
  PaymentRequestRecord,
  QualityLockDescriptor,
  SubscriptionPlan,
  UserContentGrant,
  UserGrantTargetKind,
  WatchAccessCheckRequest,
  WatchAccessCheckResult
} from '../types/membership';
import type { AfterDarkItem } from '../types/afterDark';
import type { StreamingConfig } from '../types/movie';
import {
  DEFAULT_CONTENT_MONETIZATION,
  DEFAULT_MEGA_UNLOCK_CONFIG,
  DEFAULT_MEMBERSHIP_CONFIG,
  DEFAULT_PREMIUM_PLAN_NAME,
  FREE_MEMBERSHIP_STATE,
  buildDefaultSubscriptionPlans,
  canAccessEarlyAccessFeature,
  canAccessSection,
  canAddToWatchlist,
  evaluateContentWatchAccess,
  evaluateDownloadAccess,
  evaluateEffectiveMembership,
  formatMembershipDate,
  isEarlyAccessFeatureId,
  isExclusiveSectionId,
  normalizeContentMonetization,
  normalizeMegaUnlockConfig,
  normalizeMembershipConfig,
  normalizeMembershipStatus,
  normalizePaymentMethodId,
  normalizePlanId,
  normalizeQualityKey,
  normalizeSubscriptionPlansConfig,
  normalizeUserContentGrant,
  redactStreamingConfigForAccess
} from '../utils/membershipPermissions';
import {
  classifyPlaybackLink,
  extractGoogleDriveInfo,
  isDisallowedHost
} from '../utils/videoLinkClassifier';

const PRIMARY_OWNER_ADMIN_EMAIL = 'novafx22007@gmail.com';
const VALID_MEMBER_ID_RE = /^[a-zA-Z0-9_-]{8,128}$/;
const VALID_GRANT_ID_RE = /^grant_[a-zA-Z0-9_-]{6,80}$/;

export interface FirebaseConfigSubset {
  projectId?: string;
  firestoreDatabaseId?: string;
}

const DEFAULT_DB_ID = 'ai-studio-cineverse-3f134967-5e9f-46c9-a48b-ceeffbb9e0be';

/**
 * In-memory ONLY development override store.
 * Completely disabled when NODE_ENV === 'production'.
 * Never persisted to Firestore or localStorage and never simulates real payments.
 */
const devTestOverrides = new Map<string, Partial<MembershipEntitlement>>();

export function isDevTestModeAllowed(): boolean {
  return process.env.NODE_ENV !== 'production';
}

export function loadFirebaseConfigForMembership(): FirebaseConfigSubset {
  try {
    const configPath = path.join(process.cwd(), 'firebase-applet-config.json');
    if (fs.existsSync(configPath)) {
      const parsed = JSON.parse(fs.readFileSync(configPath, 'utf-8')) as FirebaseConfigSubset;
      return {
        projectId: parsed.projectId || process.env.VITE_FIREBASE_PROJECT_ID,
        firestoreDatabaseId: parsed.firestoreDatabaseId || DEFAULT_DB_ID
      };
    }
  } catch {
    // Fallback to environment variables below
  }
  return {
    projectId: process.env.FIREBASE_PROJECT_ID || process.env.VITE_FIREBASE_PROJECT_ID,
    firestoreDatabaseId: process.env.FIRESTORE_DATABASE_ID || DEFAULT_DB_ID
  };
}

function parseFirestoreValue(value: Record<string, unknown> | undefined): unknown {
  if (!value) return undefined;
  if ('booleanValue' in value) return value.booleanValue;
  if ('stringValue' in value) return value.stringValue;
  if ('integerValue' in value) return Number(value.integerValue);
  if ('doubleValue' in value) return Number(value.doubleValue);
  if ('timestampValue' in value) return value.timestampValue;
  if ('nullValue' in value) return null;
  if ('mapValue' in value) {
    const mapObj = value.mapValue as { fields?: Record<string, Record<string, unknown>> } | undefined;
    const out: Record<string, unknown> = {};
    if (mapObj?.fields) {
      for (const [k, v] of Object.entries(mapObj.fields)) {
        out[k] = parseFirestoreValue(v);
      }
    }
    return out;
  }
  if ('arrayValue' in value) {
    const arrObj = value.arrayValue as { values?: Record<string, unknown>[] } | undefined;
    return Array.isArray(arrObj?.values) ? arrObj.values.map((v) => parseFirestoreValue(v)) : [];
  }
  return undefined;
}

function parseFirestoreDocument(docJson: unknown): Record<string, unknown> | null {
  if (!docJson || typeof docJson !== 'object') return null;
  const fields = (docJson as { fields?: Record<string, Record<string, unknown>> }).fields;
  if (!fields || typeof fields !== 'object') return null;
  const out: Record<string, unknown> = {};
  for (const [key, val] of Object.entries(fields)) {
    out[key] = parseFirestoreValue(val);
  }
  return out;
}

function extractDocIdFromName(name: unknown): string {
  if (typeof name !== 'string') return '';
  const parts = name.split('/');
  return parts[parts.length - 1] || '';
}

export async function verifyUserBearerToken(
  authHeader: string | null | undefined,
  fbConfig: FirebaseConfigSubset
): Promise<
  | { ok: true; uid: string; email: string; name?: string; emailVerified: boolean; token: string }
  | { ok: false; status: number; error: string; message: string }
> {
  const match = (authHeader || '').match(/^Bearer\s+(.+)$/i);
  if (!match?.[1]) {
    return {
      ok: false,
      status: 401,
      error: 'UNAUTHORIZED',
      message: 'Authentication required.'
    };
  }

  if (!fbConfig.projectId) {
    return {
      ok: false,
      status: 503,
      error: 'CONFIG_UNAVAILABLE',
      message: 'Authentication service is not configured.'
    };
  }

  try {
    if (getFirebaseAdminApps().length === 0) {
      initFirebaseAdminApp({ projectId: fbConfig.projectId });
    }
    const decoded = await getFirebaseAdminAuth().verifyIdToken(match[1]);
    return {
      ok: true,
      uid: decoded.uid,
      email: decoded.email || '',
      name: typeof decoded.name === 'string' ? decoded.name : undefined,
      emailVerified: decoded.email_verified === true,
      token: match[1]
    };
  } catch {
    return {
      ok: false,
      status: 401,
      error: 'INVALID_TOKEN',
      message: 'Invalid or expired authentication session.'
    };
  }
}

export async function verifyAdminBearerToken(
  authHeader: string | null | undefined,
  fbConfig: FirebaseConfigSubset
): Promise<
  | { ok: true; uid: string; email: string; token: string }
  | { ok: false; status: number; error: string; message: string }
> {
  const userAuth = await verifyUserBearerToken(authHeader, fbConfig);
  if (!userAuth.ok) return userAuth;

  let isAuthorizedAdmin =
    userAuth.email.toLowerCase() === PRIMARY_OWNER_ADMIN_EMAIL && userAuth.emailVerified;

  if (!isAuthorizedAdmin && fbConfig.projectId) {
    const dbId = fbConfig.firestoreDatabaseId || DEFAULT_DB_ID;
    const adminDocUrl = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
      fbConfig.projectId
    )}/databases/${encodeURIComponent(dbId)}/documents/admins/${encodeURIComponent(userAuth.uid)}`;
    try {
      const resp = await fetch(adminDocUrl, {
        headers: { Authorization: `Bearer ${userAuth.token}` },
        signal: AbortSignal.timeout(6000)
      });
      isAuthorizedAdmin = resp.ok;
    } catch {
      isAuthorizedAdmin = false;
    }
  }

  if (!isAuthorizedAdmin) {
    return {
      ok: false,
      status: 403,
      error: 'FORBIDDEN',
      message: 'Administrator access is required to manage memberships.'
    };
  }

  return {
    ok: true,
    uid: userAuth.uid,
    email: userAuth.email || PRIMARY_OWNER_ADMIN_EMAIL,
    token: userAuth.token
  };
}

export async function checkUserIsAdminOnServer(
  userAuth: { uid: string; email: string; emailVerified: boolean; token: string },
  fbConfig: FirebaseConfigSubset
): Promise<boolean> {
  if (userAuth.email.toLowerCase() === PRIMARY_OWNER_ADMIN_EMAIL && userAuth.emailVerified) {
    return true;
  }
  if (!fbConfig.projectId) return false;
  const dbId = fbConfig.firestoreDatabaseId || DEFAULT_DB_ID;
  const adminDocUrl = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
    fbConfig.projectId
  )}/databases/${encodeURIComponent(dbId)}/documents/admins/${encodeURIComponent(userAuth.uid)}`;
  try {
    const resp = await fetch(adminDocUrl, {
      headers: { Authorization: `Bearer ${userAuth.token}` },
      signal: AbortSignal.timeout(5000)
    });
    return resp.ok;
  } catch {
    return false;
  }
}

export async function fetchMembershipConfigFromFirestore(
  fbConfig: FirebaseConfigSubset
): Promise<MembershipConfig> {
  if (!fbConfig.projectId) return DEFAULT_MEMBERSHIP_CONFIG;
  const dbId = fbConfig.firestoreDatabaseId || DEFAULT_DB_ID;
  const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
    fbConfig.projectId
  )}/databases/${encodeURIComponent(dbId)}/documents/membershipConfig/global`;

  try {
    const resp = await fetch(url, { signal: AbortSignal.timeout(6000) });
    if (!resp.ok) return DEFAULT_MEMBERSHIP_CONFIG;
    const json = await resp.json();
    const parsed = parseFirestoreDocument(json);
    if (!parsed) return DEFAULT_MEMBERSHIP_CONFIG;
    return normalizeMembershipConfig(parsed);
  } catch {
    return DEFAULT_MEMBERSHIP_CONFIG;
  }
}

export async function fetchSubscriptionPlansFromFirestore(
  fbConfig: FirebaseConfigSubset,
  legacyConfig?: MembershipConfig
): Promise<SubscriptionPlan[]> {
  const fallbackLegacy = legacyConfig || (await fetchMembershipConfigFromFirestore(fbConfig));
  if (!fbConfig.projectId) return buildDefaultSubscriptionPlans(fallbackLegacy);
  const dbId = fbConfig.firestoreDatabaseId || DEFAULT_DB_ID;
  const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
    fbConfig.projectId
  )}/databases/${encodeURIComponent(dbId)}/documents/membershipConfig/plans`;

  try {
    const resp = await fetch(url, { signal: AbortSignal.timeout(6000) });
    if (!resp.ok) return buildDefaultSubscriptionPlans(fallbackLegacy);
    const json = await resp.json();
    const parsed = parseFirestoreDocument(json);
    if (!parsed) return buildDefaultSubscriptionPlans(fallbackLegacy);
    return normalizeSubscriptionPlansConfig(parsed, fallbackLegacy).plans;
  } catch {
    return buildDefaultSubscriptionPlans(fallbackLegacy);
  }
}

export async function fetchMegaUnlockFromFirestore(
  fbConfig: FirebaseConfigSubset
): Promise<MegaUnlockConfig> {
  if (!fbConfig.projectId) return DEFAULT_MEGA_UNLOCK_CONFIG;
  const dbId = fbConfig.firestoreDatabaseId || DEFAULT_DB_ID;
  const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
    fbConfig.projectId
  )}/databases/${encodeURIComponent(dbId)}/documents/membershipConfig/megaUnlock`;

  try {
    const resp = await fetch(url, { signal: AbortSignal.timeout(6000) });
    if (!resp.ok) return DEFAULT_MEGA_UNLOCK_CONFIG;
    const json = await resp.json();
    const parsed = parseFirestoreDocument(json);
    if (!parsed) return DEFAULT_MEGA_UNLOCK_CONFIG;
    return normalizeMegaUnlockConfig(parsed);
  } catch {
    return DEFAULT_MEGA_UNLOCK_CONFIG;
  }
}

export async function fetchUserContentGrantsFromFirestore(
  uid: string,
  callerToken: string,
  fbConfig: FirebaseConfigSubset
): Promise<UserContentGrant[]> {
  if (!fbConfig.projectId || !uid || !callerToken) return [];
  const dbId = fbConfig.firestoreDatabaseId || DEFAULT_DB_ID;
  const runQueryUrl = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
    fbConfig.projectId
  )}/databases/${encodeURIComponent(dbId)}/documents:runQuery`;

  try {
    const resp = await fetch(runQueryUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${callerToken}`
      },
      body: JSON.stringify({
        structuredQuery: {
          from: [{ collectionId: 'userContentGrants' }],
          where: {
            fieldFilter: {
              field: { fieldPath: 'userId' },
              op: 'EQUAL',
              value: { stringValue: uid }
            }
          },
          limit: 100
        }
      }),
      signal: AbortSignal.timeout(6000)
    });
    if (!resp.ok) return [];
    const json = (await resp.json()) as Array<{ document?: { name?: string; fields?: Record<string, Record<string, unknown>> } }>;
    if (!Array.isArray(json)) return [];

    const out: UserContentGrant[] = [];
    for (const row of json) {
      if (!row.document) continue;
      const docId = extractDocIdFromName(row.document.name);
      const parsed = parseFirestoreDocument(row.document);
      if (docId && parsed) {
        const grant = normalizeUserContentGrant(docId, parsed);
        if (grant) out.push(grant);
      }
    }
    return out;
  } catch {
    return [];
  }
}

export async function fetchUserEntitlementFromFirestore(
  uid: string,
  callerToken: string,
  fbConfig: FirebaseConfigSubset
): Promise<Partial<MembershipEntitlement> | null> {
  if (!fbConfig.projectId || !uid || !callerToken) return null;
  const dbId = fbConfig.firestoreDatabaseId || DEFAULT_DB_ID;
  const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
    fbConfig.projectId
  )}/databases/${encodeURIComponent(dbId)}/documents/memberships/${encodeURIComponent(uid)}`;

  try {
    const resp = await fetch(url, {
      headers: { Authorization: `Bearer ${callerToken}` },
      signal: AbortSignal.timeout(6000)
    });
    if (!resp.ok) return null;
    const json = await resp.json();
    const parsed = parseFirestoreDocument(json);
    if (!parsed) return null;
    return {
      userId: uid,
      tier:
        parsed.tier === 'standard'
          ? 'standard'
          : parsed.tier === 'premium'
            ? 'premium'
            : parsed.tier === 'basic'
              ? 'basic'
              : 'free',
      status: normalizeMembershipStatus(parsed.status),
      planId: typeof parsed.planId === 'string' ? normalizePlanId(parsed.planId) : null,
      planName: typeof parsed.planName === 'string' ? parsed.planName.slice(0, 80) : null,
      downloadAccess: typeof parsed.downloadAccess === 'boolean' ? parsed.downloadAccess : undefined,
      afterDarkAccess: typeof parsed.afterDarkAccess === 'boolean' ? parsed.afterDarkAccess : undefined,
      startedAt: typeof parsed.startedAt === 'string' ? parsed.startedAt : null,
      expiresAt: typeof parsed.expiresAt === 'string' ? parsed.expiresAt : null,
      autoRenew: parsed.autoRenew === true,
      renewalInfo: typeof parsed.renewalInfo === 'string' ? parsed.renewalInfo.slice(0, 160) : undefined,
      grantedRequestId: typeof parsed.grantedRequestId === 'string' ? parsed.grantedRequestId : null,
      grantedByUid: typeof parsed.grantedByUid === 'string' ? parsed.grantedByUid : null,
      source:
        parsed.source === 'payment_verified' || parsed.source === 'admin_grant' || parsed.source === 'dev_test'
          ? parsed.source
          : 'admin_grant',
      updatedAt: typeof parsed.updatedAt === 'string' ? parsed.updatedAt : undefined
    };
  } catch {
    return null;
  }
}

export type AdminMemberAction =
  | 'suspend'
  | 'revoke'
  | 'assign_free'
  | 'assign_standard'
  | 'assign_premium'
  | 'extend'
  | 'restore';

export async function adminUpdateMemberStatusOnServer(input: {
  targetUserId: string;
  action: AdminMemberAction;
  durationDays?: number;
  startedAt?: string;
  expiresAt?: string;
  reason?: string;
  admin: { uid: string; email: string; token: string };
  fbConfig: FirebaseConfigSubset;
}): Promise<
  | { ok: true; status: string; updatedAt: string }
  | { ok: false; status: number; error: string; message: string }
> {
  const { targetUserId, action, admin, fbConfig } = input;
  if (!VALID_MEMBER_ID_RE.test(targetUserId)) {
    return {
      ok: false,
      status: 400,
      error: 'INVALID_USER_ID',
      message: 'A valid target member ID is required.'
    };
  }

  const validActions: AdminMemberAction[] = [
    'suspend',
    'revoke',
    'assign_free',
    'assign_standard',
    'assign_premium',
    'extend',
    'restore'
  ];

  if (!validActions.includes(action)) {
    return {
      ok: false,
      status: 400,
      error: 'INVALID_ACTION',
      message: `Supported admin membership actions are: ${validActions.join(', ')}`
    };
  }

  if (!fbConfig.projectId) {
    return {
      ok: false,
      status: 503,
      error: 'CONFIG_UNAVAILABLE',
      message: 'Firestore configuration is unavailable.'
    };
  }

  const dbId = fbConfig.firestoreDatabaseId || DEFAULT_DB_ID;
  const baseDocPath = `projects/${fbConfig.projectId}/databases/${dbId}/documents`;
  const now = new Date();
  const nowIso = now.toISOString();
  const days = typeof input.durationDays === 'number' && input.durationDays > 0 ? input.durationDays : 30;
  const cleanNote = (input.reason || '').trim().replace(/\s+/g, ' ').slice(0, 100);

  const [existing, globalConfig] = await Promise.all([
    fetchUserEntitlementFromFirestore(targetUserId, admin.token, fbConfig),
    fetchMembershipConfigFromFirestore(fbConfig)
  ]);
  const premiumPlanLabel = globalConfig.premiumPlanName || DEFAULT_PREMIUM_PLAN_NAME;

  let nextTier: 'free' | 'standard' | 'premium' = 'free';
  let nextStatus: 'active' | 'suspended' | 'expired' | 'revoked' | 'none' = 'none';
  let nextPlanId: string | null = 'free_browsing';
  let nextPlanName: string | null = 'FREE BROWSING';
  let nextDownloadAccess = false;
  let nextAfterDarkAccess = false;
  let nextStartedAt = existing?.startedAt || nowIso;
  let nextExpiresAt: string | null = null;
  let summaryText = '';
  let renewalInfo = '';
  let badgeStyle = 'minimal_pill';
  let badgeLabel = 'FREE';
  let notifPayload: { type: string; title: string; message: string } | null = null;

  if (action === 'assign_free') {
    nextTier = 'free';
    nextStatus = 'none';
    nextPlanId = 'free_browsing';
    nextPlanName = 'FREE BROWSING';
    nextStartedAt = input.startedAt || nowIso;
    nextExpiresAt = null;
    renewalInfo = 'Free Membership (PKR 0 Forever).';
    summaryText = `Assigned Free Browsing to user ${targetUserId.slice(0, 24)}`;
    badgeLabel = 'FREE';
  } else if (action === 'assign_standard') {
    nextTier = 'premium';
    nextStatus = 'active';
    nextPlanId = 'premium_monthly';
    nextPlanName = premiumPlanLabel;
    nextDownloadAccess = true;
    nextAfterDarkAccess = true;
    nextStartedAt = input.startedAt || nowIso;
    const expDate = input.expiresAt ? new Date(input.expiresAt) : new Date(now.getTime() + days * 86400000);
    nextExpiresAt = expDate.toISOString();
    renewalInfo = `Active ${premiumPlanLabel} through ${formatMembershipDate(nextExpiresAt)}.`;
    summaryText = `Assigned ${premiumPlanLabel} to user ${targetUserId.slice(0, 24)} (expires ${formatMembershipDate(nextExpiresAt)})`;
    badgeStyle = 'diamond_premium';
    badgeLabel = 'PREMIUM';
  } else if (action === 'assign_premium') {
    nextTier = 'premium';
    nextStatus = 'active';
    nextPlanId = 'premium_monthly';
    nextPlanName = premiumPlanLabel;
    nextDownloadAccess = true;
    nextAfterDarkAccess = true;
    nextStartedAt = input.startedAt || nowIso;
    const expDate = input.expiresAt ? new Date(input.expiresAt) : new Date(now.getTime() + days * 86400000);
    nextExpiresAt = expDate.toISOString();
    renewalInfo = `Active ${premiumPlanLabel} through ${formatMembershipDate(nextExpiresAt)}.`;
    summaryText = `Assigned ${premiumPlanLabel} to user ${targetUserId.slice(0, 24)} (expires ${formatMembershipDate(nextExpiresAt)})`;
    badgeStyle = 'diamond_premium';
    badgeLabel = 'PREMIUM';
    notifPayload = {
      type: 'premium_activated',
      title: 'CINEVERSE PREMIUM ACCESS Activated!',
      message: `Your ${premiumPlanLabel} (Downloads + After Dark 18+) is active until ${formatMembershipDate(nextExpiresAt)}.`
    };
  } else if (action === 'extend') {
    const currentExpMs = existing?.expiresAt ? Date.parse(existing.expiresAt) : Number.NaN;
    const baseMs = Number.isFinite(currentExpMs) && currentExpMs > now.getTime() ? currentExpMs : now.getTime();
    nextExpiresAt = new Date(baseMs + days * 86400000).toISOString();
    nextStatus = 'active';
    nextTier = 'premium';
    nextPlanId = 'premium_monthly';
    nextPlanName = premiumPlanLabel;
    nextDownloadAccess = true;
    nextAfterDarkAccess = true;
    renewalInfo = `Extended by ${days} days through ${formatMembershipDate(nextExpiresAt)}.`;
    summaryText = `Extended ${premiumPlanLabel} for user ${targetUserId.slice(0, 24)} by ${days} days`;
    badgeStyle = 'diamond_premium';
    badgeLabel = 'PREMIUM';
    notifPayload = {
      type: 'premium_extended',
      title: 'Premium Access Extended',
      message: `Your ${premiumPlanLabel} has been extended by ${days} days (new expiry: ${formatMembershipDate(nextExpiresAt)}).`
    };
  } else if (action === 'restore') {
    nextStatus = 'active';
    nextTier = 'premium';
    nextPlanId = 'premium_monthly';
    nextPlanName = premiumPlanLabel;
    nextDownloadAccess = true;
    nextAfterDarkAccess = true;
    const currentExpMs = existing?.expiresAt ? Date.parse(existing.expiresAt) : Number.NaN;
    nextExpiresAt =
      Number.isFinite(currentExpMs) && currentExpMs > now.getTime()
        ? existing!.expiresAt!
        : new Date(now.getTime() + 30 * 86400000).toISOString();
    renewalInfo = `Restored active ${premiumPlanLabel} through ${formatMembershipDate(nextExpiresAt)}.`;
    summaryText = `Restored ${premiumPlanLabel} for user ${targetUserId.slice(0, 24)}`;
    badgeStyle = 'diamond_premium';
    badgeLabel = 'PREMIUM';
  } else if (action === 'suspend') {
    nextStatus = 'suspended';
    nextTier = 'free';
    nextPlanId = existing?.planId || null;
    nextPlanName = existing?.planName || null;
    nextExpiresAt = existing?.expiresAt || nowIso;
    renewalInfo = cleanNote ? `Suspended by admin: ${cleanNote}` : 'Membership suspended by administrator.';
    summaryText = `Suspended membership for user ${targetUserId.slice(0, 24)}${cleanNote ? ` — ${cleanNote}` : ''}`;
    badgeLabel = 'SUSPENDED';
  } else {
    // revoke -> mark revoked and lock both Downloads & After Dark immediately
    nextStatus = 'revoked';
    nextTier = 'free';
    nextPlanId = 'free_browsing';
    nextPlanName = 'FREE BROWSING';
    nextExpiresAt = nowIso;
    renewalInfo = cleanNote ? `Revoked by admin: ${cleanNote}` : 'Premium access revoked by administrator.';
    summaryText = `Revoked Premium access for user ${targetUserId.slice(0, 24)}${cleanNote ? ` — ${cleanNote}` : ''}`;
    badgeLabel = 'REVOKED';
    notifPayload = {
      type: 'access_revoked',
      title: 'Premium Access Revoked',
      message: cleanNote
        ? `Your ${premiumPlanLabel} was revoked by an administrator (${cleanNote}).`
        : `Your ${premiumPlanLabel} was revoked by an administrator.`
    };
  }

  const entitlementFields: Record<string, unknown> = {
    userId: { stringValue: targetUserId },
    tier: { stringValue: nextTier },
    status: { stringValue: nextStatus },
    planId: { stringValue: nextPlanId || 'free_browsing' },
    planName: { stringValue: nextPlanName || 'FREE BROWSING' },
    downloadAccess: { booleanValue: nextDownloadAccess },
    afterDarkAccess: { booleanValue: nextAfterDarkAccess },
    startedAt: { stringValue: nextStartedAt },
    autoRenew: { booleanValue: false },
    renewalInfo: { stringValue: renewalInfo.slice(0, 160) },
    source: { stringValue: 'admin_grant' }
  };
  if (nextExpiresAt) {
    entitlementFields.expiresAt = { stringValue: nextExpiresAt };
  }

  // publicMemberBadges is publicly readable and strictly allows badge display fields only;
  // authoritative downloadAccess & afterDarkAccess live solely in memberships/{uid}.
  const badgeFields: Record<string, unknown> = {
    userId: { stringValue: targetUserId },
    tier: { stringValue: nextTier },
    status: { stringValue: nextStatus },
    planId: { stringValue: nextPlanId || 'free_browsing' },
    planName: { stringValue: (nextPlanName || 'FREE BROWSING').slice(0, 80) },
    badgeStyle: { stringValue: badgeStyle },
    badgeLabel: { stringValue: badgeLabel }
  };
  if (nextExpiresAt) {
    badgeFields.expiresAt = { stringValue: nextExpiresAt };
  }

  const activityId = `act_${Date.now()}_${Math.floor(Math.random() * 10000)}`;

  const activityFields: Record<string, unknown> = {
    id: { stringValue: activityId },
    action: { stringValue: `membership_${action}` },
    category: { stringValue: 'membership' },
    summary: { stringValue: summaryText.slice(0, 300) },
    targetId: { stringValue: targetUserId.slice(0, 128) },
    actorUid: { stringValue: admin.uid },
    actorEmail: { stringValue: admin.email.slice(0, 200) },
    createdAt: { stringValue: nowIso }
  };

  const commitWrites: Array<Record<string, unknown>> = [
    {
      update: {
        name: `${baseDocPath}/memberships/${targetUserId}`,
        fields: entitlementFields
      },
      updateTransforms: [
        { fieldPath: 'updatedAt', setToServerValue: 'REQUEST_TIME' }
      ]
    },
    {
      update: {
        name: `${baseDocPath}/publicMemberBadges/${targetUserId}`,
        fields: badgeFields
      },
      updateTransforms: [
        { fieldPath: 'updatedAt', setToServerValue: 'REQUEST_TIME' }
      ]
    },
    {
      update: {
        name: `${baseDocPath}/adminActivity/${activityId}`,
        fields: activityFields
      }
    }
  ];

  if (notifPayload) {
    const notifId = `notif_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`;
    commitWrites.push({
      update: {
        name: `${baseDocPath}/userNotifications/${notifId}`,
        fields: {
          id: { stringValue: notifId },
          userId: { stringValue: targetUserId },
          type: { stringValue: notifPayload.type },
          title: { stringValue: notifPayload.title.slice(0, 140) },
          message: { stringValue: notifPayload.message.slice(0, 500) },
          relatedRequestId: { nullValue: null },
          read: { booleanValue: false },
          readAt: { nullValue: null },
          createdAt: { stringValue: nowIso }
        }
      },
      currentDocument: { exists: false },
      updateTransforms: [{ fieldPath: 'updatedAt', setToServerValue: 'REQUEST_TIME' }]
    });
  }

  const commitUrl = `https://firestore.googleapis.com/v1/${baseDocPath}:commit`;
  const commitBody = {
    writes: commitWrites
  };

  try {
    const resp = await fetch(commitUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${admin.token}`
      },
      body: JSON.stringify(commitBody),
      signal: AbortSignal.timeout(8000)
    });

    if (!resp.ok) {
      const errText = await resp.text().catch(() => '');
      console.error('[membership/admin/update] Firestore commit failed:', {
        status: resp.status,
        action,
        targetUserId,
        body: errText.slice(0, 600)
      });
      return {
        ok: false,
        status: resp.status === 403 ? 403 : 502,
        error: 'COMMIT_FAILED',
        message:
          resp.status === 403
            ? 'Firestore rejected the membership update due to database security rules or insufficient administrator permissions.'
            : 'Unable to update membership record at this time.'
      };
    }

    return { ok: true, status: nextStatus, updatedAt: nowIso };
  } catch {
    return {
      ok: false,
      status: 502,
      error: 'NETWORK_ERROR',
      message: 'Network error while committing the verified membership update.'
    };
  }
}

export async function adminGrantUserContentAccessOnServer(input: {
  rawBody: Record<string, unknown>;
  admin: { uid: string; email: string; token: string };
  fbConfig: FirebaseConfigSubset;
}): Promise<
  | { ok: true; grant: UserContentGrant }
  | { ok: false; status: number; error: string; message: string }
> {
  const { rawBody, admin, fbConfig } = input;
  if (!fbConfig.projectId) {
    return {
      ok: false,
      status: 503,
      error: 'CONFIG_UNAVAILABLE',
      message: 'Firestore configuration is unavailable.'
    };
  }

  const userId = typeof rawBody.userId === 'string' ? rawBody.userId.trim() : '';
  if (!VALID_MEMBER_ID_RE.test(userId)) {
    return {
      ok: false,
      status: 400,
      error: 'INVALID_USER_ID',
      message: 'Select a valid CINEVERSE user.'
    };
  }

  const targetKind: UserGrantTargetKind | null =
    rawBody.targetKind === 'movie' ||
    rawBody.targetKind === 'series' ||
    rawBody.targetKind === 'episode' ||
    rawBody.targetKind === 'mega_unlock'
      ? rawBody.targetKind
      : null;

  if (!targetKind) {
    return {
      ok: false,
      status: 400,
      error: 'INVALID_TARGET_KIND',
      message: 'Specify a valid access grant target (movie, series, episode, or mega_unlock).'
    };
  }

  const contentId =
    targetKind === 'mega_unlock'
      ? 'mega_unlock'
      : typeof rawBody.contentId === 'string'
        ? rawBody.contentId.trim().slice(0, 128)
        : '';
  if (!contentId || !/^[a-zA-Z0-9_-]{2,128}$/.test(contentId)) {
    return {
      ok: false,
      status: 400,
      error: 'INVALID_CONTENT_ID',
      message: 'Select a valid movie, series, or episode.'
    };
  }

  const seasonNumber =
    targetKind === 'episode' && typeof rawBody.seasonNumber === 'number' && Number.isFinite(rawBody.seasonNumber)
      ? Math.max(0, Math.floor(rawBody.seasonNumber))
      : null;
  const episodeNumber =
    targetKind === 'episode' && typeof rawBody.episodeNumber === 'number' && Number.isFinite(rawBody.episodeNumber)
      ? Math.max(0, Math.floor(rawBody.episodeNumber))
      : null;
  if (targetKind === 'episode' && (seasonNumber === null || episodeNumber === null)) {
    return {
      ok: false,
      status: 400,
      error: 'INVALID_EPISODE',
      message: 'Season and episode numbers are required for episode grants.'
    };
  }

  const rawQualities = Array.isArray(rawBody.qualities) ? rawBody.qualities : ['*'];
  const qualities = Array.from(
    new Set(
      rawQualities
        .filter((q): q is string => typeof q === 'string' && q.trim().length > 0)
        .map((q) => (q.trim() === '*' ? '*' : normalizeQualityKey(q)))
    )
  ).slice(0, 15);
  if (qualities.length === 0) qualities.push('*');

  const permanent = rawBody.permanent === true || !rawBody.expiresAt;
  let expiresAt: string | null = null;
  if (!permanent && typeof rawBody.expiresAt === 'string' && rawBody.expiresAt.trim()) {
    const ms = Date.parse(rawBody.expiresAt.trim());
    if (!Number.isFinite(ms) || ms <= Date.now()) {
      return {
        ok: false,
        status: 400,
        error: 'INVALID_EXPIRY',
        message: 'Choose an expiry date/time in the future, or select Permanent.'
      };
    }
    expiresAt = new Date(ms).toISOString();
  }

  const userEmail = typeof rawBody.userEmail === 'string' ? rawBody.userEmail.trim().slice(0, 180) : '';
  const userName = typeof rawBody.userName === 'string' ? rawBody.userName.trim().slice(0, 120) : '';
  const contentTitle =
    typeof rawBody.contentTitle === 'string' && rawBody.contentTitle.trim()
      ? rawBody.contentTitle.trim().slice(0, 180)
      : targetKind === 'mega_unlock'
        ? 'Mega Unlock Entitlement'
        : contentId;
  const reason = typeof rawBody.reason === 'string' ? rawBody.reason.trim().replace(/\s+/g, ' ').slice(0, 240) : '';

  const grantId = `grant_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`;
  const grantedAt = new Date().toISOString();

  const dbId = fbConfig.firestoreDatabaseId || DEFAULT_DB_ID;
  const baseDocPath = `projects/${fbConfig.projectId}/databases/${dbId}/documents`;
  const indexId = `${userId}__${contentId}`.slice(0, 128);
  const activityId = `act_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`;

  const grant: UserContentGrant = {
    id: grantId,
    userId,
    userEmail,
    userName,
    targetKind,
    contentId,
    contentTitle,
    seasonNumber,
    episodeNumber,
    qualities,
    permanent,
    expiresAt,
    reason,
    grantedByUid: admin.uid,
    grantedByEmail: admin.email,
    grantedAt,
    revokedAt: null,
    revokedByUid: null,
    status: 'active'
  };

  const fields: Record<string, unknown> = {
    id: { stringValue: grantId },
    userId: { stringValue: userId },
    userEmail: { stringValue: userEmail },
    userName: { stringValue: userName },
    targetKind: { stringValue: targetKind },
    contentId: { stringValue: contentId },
    contentTitle: { stringValue: contentTitle },
    seasonNumber: seasonNumber !== null ? { integerValue: String(seasonNumber) } : { nullValue: null },
    episodeNumber: episodeNumber !== null ? { integerValue: String(episodeNumber) } : { nullValue: null },
    qualities: {
      arrayValue: {
        values: qualities.map((q) => ({ stringValue: q }))
      }
    },
    permanent: { booleanValue: permanent },
    expiresAt: expiresAt ? { stringValue: expiresAt } : { nullValue: null },
    reason: { stringValue: reason },
    grantedByUid: { stringValue: admin.uid },
    grantedByEmail: { stringValue: admin.email.slice(0, 180) },
    grantedAt: { stringValue: grantedAt },
    revokedAt: { nullValue: null },
    revokedByUid: { nullValue: null },
    status: { stringValue: 'active' }
  };

  const writes: Array<Record<string, unknown>> = [
    {
      update: {
        name: `${baseDocPath}/userContentGrants/${grantId}`,
        fields
      },
      currentDocument: { exists: false },
      updateTransforms: [{ fieldPath: 'updatedAt', setToServerValue: 'REQUEST_TIME' }]
    },
    {
      update: {
        name: `${baseDocPath}/userGrantIndex/${indexId}`,
        fields: {
          userId: { stringValue: userId },
          contentId: { stringValue: contentId },
          latestGrantId: { stringValue: grantId },
          status: { stringValue: 'active' },
          permanent: { booleanValue: permanent },
          expiresAt: expiresAt ? { stringValue: expiresAt } : { nullValue: null }
        }
      },
      updateTransforms: [{ fieldPath: 'updatedAt', setToServerValue: 'REQUEST_TIME' }]
    },
    {
      update: {
        name: `${baseDocPath}/adminActivity/${activityId}`,
        fields: {
          id: { stringValue: activityId },
          action: { stringValue: 'membership_grant_content' },
          category: { stringValue: 'membership' },
          summary: {
            stringValue: `Granted ${targetKind} access (${contentTitle}) [${qualities.join(',')}] to ${userEmail || userId}${reason ? ` — ${reason}` : ''}`.slice(
              0,
              300
            )
          },
          targetId: { stringValue: grantId },
          actorUid: { stringValue: admin.uid },
          actorEmail: { stringValue: admin.email.slice(0, 200) },
          createdAt: { stringValue: grantedAt }
        }
      }
    }
  ];

  try {
    const resp = await fetch(`https://firestore.googleapis.com/v1/${baseDocPath}:commit`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${admin.token}`
      },
      body: JSON.stringify({ writes }),
      signal: AbortSignal.timeout(8000)
    });

    if (!resp.ok) {
      return {
        ok: false,
        status: resp.status === 403 ? 403 : 502,
        error: 'COMMIT_FAILED',
        message:
          resp.status === 403
            ? 'Insufficient administrator permissions to create content grant.'
            : 'Unable to save content grant right now.'
      };
    }

    return { ok: true, grant };
  } catch {
    return {
      ok: false,
      status: 502,
      error: 'NETWORK_ERROR',
      message: 'Network error while saving individual user grant.'
    };
  }
}

export async function adminRevokeUserContentGrantOnServer(input: {
  grantId: string;
  admin: { uid: string; email: string; token: string };
  fbConfig: FirebaseConfigSubset;
}): Promise<
  | { ok: true; grantId: string }
  | { ok: false; status: number; error: string; message: string }
> {
  const { grantId, admin, fbConfig } = input;
  if (!VALID_GRANT_ID_RE.test(grantId)) {
    return {
      ok: false,
      status: 400,
      error: 'INVALID_GRANT_ID',
      message: 'Invalid content grant identifier.'
    };
  }
  if (!fbConfig.projectId) {
    return {
      ok: false,
      status: 503,
      error: 'CONFIG_UNAVAILABLE',
      message: 'Firestore configuration is unavailable.'
    };
  }

  const dbId = fbConfig.firestoreDatabaseId || DEFAULT_DB_ID;
  const baseDocPath = `projects/${fbConfig.projectId}/databases/${dbId}/documents`;

  let grantData: Record<string, unknown> | null = null;
  try {
    const resp = await fetch(
      `https://firestore.googleapis.com/v1/${baseDocPath}/userContentGrants/${encodeURIComponent(grantId)}`,
      {
        headers: { Authorization: `Bearer ${admin.token}` },
        signal: AbortSignal.timeout(6000)
      }
    );
    if (resp.status === 404) {
      return { ok: false, status: 404, error: 'NOT_FOUND', message: 'Grant record not found.' };
    }
    if (!resp.ok) {
      return { ok: false, status: resp.status === 403 ? 403 : 502, error: 'READ_FAILED', message: 'Unable to load grant.' };
    }
    grantData = parseFirestoreDocument(await resp.json());
  } catch {
    return { ok: false, status: 502, error: 'NETWORK_ERROR', message: 'Network error reading grant.' };
  }

  if (!grantData) {
    return { ok: false, status: 404, error: 'NOT_FOUND', message: 'Grant record missing.' };
  }

  const targetUid = typeof grantData.userId === 'string' ? grantData.userId : '';
  const targetContentId = typeof grantData.contentId === 'string' ? grantData.contentId : '';
  const revokedAt = new Date().toISOString();
  const activityId = `act_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`;

  const writes: Array<Record<string, unknown>> = [
    {
      update: {
        name: `${baseDocPath}/userContentGrants/${grantId}`,
        fields: {
          status: { stringValue: 'revoked' },
          revokedAt: { stringValue: revokedAt },
          revokedByUid: { stringValue: admin.uid }
        }
      },
      updateMask: { fieldPaths: ['status', 'revokedAt', 'revokedByUid'] },
      updateTransforms: [{ fieldPath: 'updatedAt', setToServerValue: 'REQUEST_TIME' }]
    },
    {
      update: {
        name: `${baseDocPath}/adminActivity/${activityId}`,
        fields: {
          id: { stringValue: activityId },
          action: { stringValue: 'membership_revoke_grant' },
          category: { stringValue: 'membership' },
          summary: {
            stringValue: `Revoked content access grant ${grantId} (${String(grantData.contentTitle || targetContentId)})`.slice(0, 300)
          },
          targetId: { stringValue: grantId },
          actorUid: { stringValue: admin.uid },
          actorEmail: { stringValue: admin.email.slice(0, 200) },
          createdAt: { stringValue: revokedAt }
        }
      }
    }
  ];

  if (targetUid && targetContentId) {
    const indexId = `${targetUid}__${targetContentId}`.slice(0, 128);
    writes.push({
      update: {
        name: `${baseDocPath}/userGrantIndex/${indexId}`,
        fields: {
          userId: { stringValue: targetUid },
          contentId: { stringValue: targetContentId },
          latestGrantId: { stringValue: grantId },
          status: { stringValue: 'revoked' },
          permanent: { booleanValue: false },
          expiresAt: { stringValue: revokedAt }
        }
      },
      updateTransforms: [{ fieldPath: 'updatedAt', setToServerValue: 'REQUEST_TIME' }]
    });
  }

  try {
    const resp = await fetch(`https://firestore.googleapis.com/v1/${baseDocPath}:commit`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${admin.token}`
      },
      body: JSON.stringify({ writes }),
      signal: AbortSignal.timeout(8000)
    });
    if (!resp.ok) {
      return {
        ok: false,
        status: resp.status === 403 ? 403 : 502,
        error: 'COMMIT_FAILED',
        message: 'Unable to revoke content access grant.'
      };
    }
    return { ok: true, grantId };
  } catch {
    return {
      ok: false,
      status: 502,
      error: 'NETWORK_ERROR',
      message: 'Network error while revoking content access grant.'
    };
  }
}

export async function resolveEffectiveMembershipOnServer(
  uid: string,
  callerToken: string,
  fbConfig: FirebaseConfigSubset
): Promise<EffectiveMembershipState> {
  if (isDevTestModeAllowed() && devTestOverrides.has(uid)) {
    const override = devTestOverrides.get(uid);
    return evaluateEffectiveMembership(override, Date.now(), {
      verifiedByServer: true,
      devTestOverrideActive: true
    });
  }

  const entitlement = await fetchUserEntitlementFromFirestore(uid, callerToken, fbConfig);
  return evaluateEffectiveMembership(entitlement, Date.now(), {
    verifiedByServer: true,
    devTestOverrideActive: false
  });
}

export function setDevTestOverrideForUser(
  uid: string,
  choice: DevTestTierChoice
): { allowed: true; choice: DevTestTierChoice } | { allowed: false; message: string } {
  if (!isDevTestModeAllowed()) {
    return {
      allowed: false,
      message: 'Development test mode is disabled in production.'
    };
  }

  if (choice === 'reset') {
    devTestOverrides.delete(uid);
    return { allowed: true, choice };
  }

  if (choice === 'free') {
    devTestOverrides.set(uid, {
      userId: uid,
      tier: 'free',
      status: 'none',
      expiresAt: null,
      source: 'dev_test'
    });
    return { allowed: true, choice };
  }

  if (choice === 'standard') {
    const oneDayMs = 24 * 60 * 60 * 1000;
    const now = Date.now();
    devTestOverrides.set(uid, {
      userId: uid,
      tier: 'standard',
      status: 'active',
      planId: 'standard_monthly',
      planName: 'STANDARD PLAN',
      startedAt: new Date(now - 2 * oneDayMs).toISOString(),
      expiresAt: new Date(now + 28 * oneDayMs).toISOString(),
      autoRenew: true,
      renewalInfo: 'Dev-only test state — Standard Plan preview enabled.',
      source: 'dev_test'
    });
    return { allowed: true, choice };
  }

  if (choice === 'premium' || choice === 'basic') {
    const oneDayMs = 24 * 60 * 60 * 1000;
    const now = Date.now();
    devTestOverrides.set(uid, {
      userId: uid,
      tier: 'premium',
      status: 'active',
      planId: 'premium_monthly',
      planName: 'CINEVERSE UNIVERSAL PREMIUM',
      startedAt: new Date(now - 5 * oneDayMs).toISOString(),
      expiresAt: new Date(now + 25 * oneDayMs).toISOString(),
      autoRenew: true,
      renewalInfo: 'Dev-only test state — Universal Premium preview enabled.',
      source: 'dev_test'
    });
    return { allowed: true, choice };
  }

  if (choice === 'cancelled_active') {
    const oneDayMs = 24 * 60 * 60 * 1000;
    const now = Date.now();
    devTestOverrides.set(uid, {
      userId: uid,
      tier: 'basic',
      status: 'cancelled',
      planId: 'premium_monthly',
      startedAt: new Date(now - 20 * oneDayMs).toISOString(),
      expiresAt: new Date(now + 10 * oneDayMs).toISOString(),
      autoRenew: false,
      source: 'dev_test'
    });
    return { allowed: true, choice };
  }

  if (choice === 'expired') {
    const oneDayMs = 24 * 60 * 60 * 1000;
    const now = Date.now();
    devTestOverrides.set(uid, {
      userId: uid,
      tier: 'basic',
      status: 'expired',
      planId: 'premium_monthly',
      startedAt: new Date(now - 35 * oneDayMs).toISOString(),
      expiresAt: new Date(now - 60 * 60 * 1000).toISOString(),
      autoRenew: false,
      source: 'dev_test'
    });
    return { allowed: true, choice };
  }

  return {
    allowed: false,
    message: 'Invalid dev test state.'
  };
}

export function clearDevTestOverridesForTests(): void {
  devTestOverrides.clear();
}

export async function verifyMembershipAccessOnServer(
  request: AccessCheckRequest,
  membership: EffectiveMembershipState,
  config: MembershipConfig,
  monetization?: ContentMonetizationConfig | null,
  activePlan?: SubscriptionPlan | null
): Promise<AccessCheckResult> {
  if (request.targetType === 'section') {
    if (!isExclusiveSectionId(request.targetId)) {
      return {
        allowed: false,
        tier: membership.tier,
        status: membership.status,
        isBasic: membership.isBasic,
        isExpired: membership.isExpired,
        reason: 'invalid_request',
        message: 'Unknown exclusive section identifier.'
      };
    }
    return canAccessSection(membership, config, request.targetId, monetization);
  }

  if (request.targetType === 'early_access') {
    if (!isEarlyAccessFeatureId(request.targetId)) {
      return {
        allowed: false,
        tier: membership.tier,
        status: membership.status,
        isBasic: membership.isBasic,
        isExpired: membership.isExpired,
        reason: 'invalid_request',
        message: 'Unknown early-access feature identifier.'
      };
    }
    return canAccessEarlyAccessFeature(membership, config, request.targetId);
  }

  if (request.targetType === 'watchlist_add') {
    const safeCount =
      typeof request.currentCount === 'number' && Number.isFinite(request.currentCount)
        ? Math.max(0, Math.floor(request.currentCount))
        : 0;
    return canAddToWatchlist(membership, config, safeCount, activePlan);
  }

  return {
    allowed: false,
    tier: FREE_MEMBERSHIP_STATE.tier,
    status: FREE_MEMBERSHIP_STATE.status,
    isBasic: false,
    isExpired: false,
    reason: 'invalid_request',
    message: 'Invalid access check target.'
  };
}

export async function fetchContentMonetizationFromFirestore(
  fbConfig: FirebaseConfigSubset
): Promise<ContentMonetizationConfig> {
  if (!fbConfig.projectId) return DEFAULT_CONTENT_MONETIZATION;
  const dbId = fbConfig.firestoreDatabaseId || DEFAULT_DB_ID;
  const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
    fbConfig.projectId
  )}/databases/${encodeURIComponent(dbId)}/documents/membershipConfig/monetization`;

  try {
    const resp = await fetch(url, { signal: AbortSignal.timeout(6000) });
    if (!resp.ok) return DEFAULT_CONTENT_MONETIZATION;
    const json = await resp.json();
    const parsed = parseFirestoreDocument(json);
    if (!parsed) return DEFAULT_CONTENT_MONETIZATION;
    return normalizeContentMonetization(parsed);
  } catch {
    return DEFAULT_CONTENT_MONETIZATION;
  }
}

export async function fetchMovieMetaForAccessCheck(
  movieId: string,
  fbConfig: FirebaseConfigSubset
): Promise<{
  type: 'movie' | 'tv';
  genres: string[];
  accessTier?: ContentAccessTier;
  hasQualityLocks?: boolean;
} | null> {
  if (!fbConfig.projectId || !movieId || !/^[a-zA-Z0-9_-]{2,128}$/.test(movieId)) return null;
  const dbId = fbConfig.firestoreDatabaseId || DEFAULT_DB_ID;
  const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
    fbConfig.projectId
  )}/databases/${encodeURIComponent(dbId)}/documents/movies/${encodeURIComponent(movieId)}`;

  try {
    const resp = await fetch(url, { signal: AbortSignal.timeout(6000) });
    if (!resp.ok) return null;
    const json = await resp.json();
    const parsed = parseFirestoreDocument(json);
    if (!parsed) return null;
    return {
      type: parsed.type === 'tv' ? 'tv' : 'movie',
      genres: Array.isArray(parsed.genres)
        ? parsed.genres.filter((g): g is string => typeof g === 'string' && g.trim().length > 0)
        : [],
      accessTier:
        parsed.accessTier === 'free' ||
        parsed.accessTier === 'standard' ||
        parsed.accessTier === 'premium' ||
        parsed.accessTier === 'admin_only'
          ? parsed.accessTier
          : undefined,
      hasQualityLocks: parsed.hasQualityLocks === true
    };
  } catch {
    return null;
  }
}

export async function fetchRawStreamingConfigFromFirestore(
  movieId: string,
  callerToken: string | null,
  fbConfig: FirebaseConfigSubset
): Promise<{ config: StreamingConfig | null; source: 'primary' | 'public_mirror' | 'none' }> {
  if (!fbConfig.projectId || !movieId || !/^[a-zA-Z0-9_-]{2,128}$/.test(movieId)) {
    return { config: null, source: 'none' };
  }
  const dbId = fbConfig.firestoreDatabaseId || DEFAULT_DB_ID;
  const baseDocPath = `projects/${encodeURIComponent(fbConfig.projectId)}/databases/${encodeURIComponent(dbId)}/documents`;
  const headers: Record<string, string> = callerToken ? { Authorization: `Bearer ${callerToken}` } : {};

  try {
    const resp = await fetch(
      `https://firestore.googleapis.com/v1/${baseDocPath}/streamingConfigs/${encodeURIComponent(movieId)}`,
      { headers, signal: AbortSignal.timeout(6000) }
    );
    if (resp.ok) {
      const parsed = parseFirestoreDocument(await resp.json());
      if (parsed) {
        return { config: { id: movieId, ...parsed } as unknown as StreamingConfig, source: 'primary' };
      }
    }
  } catch {
    // Fall back to redacted public mirror
  }

  try {
    const mirrorResp = await fetch(
      `https://firestore.googleapis.com/v1/${baseDocPath}/publicStreamingConfigs/${encodeURIComponent(movieId)}`,
      { headers, signal: AbortSignal.timeout(6000) }
    );
    if (mirrorResp.ok) {
      const parsed = parseFirestoreDocument(await mirrorResp.json());
      if (parsed) {
        return { config: { id: movieId, ...parsed } as unknown as StreamingConfig, source: 'public_mirror' };
      }
    }
  } catch {
    // Not present
  }

  return { config: null, source: 'none' };
}

export async function verifyWatchAccessOnServer(
  request: WatchAccessCheckRequest,
  authHeader: string | null | undefined,
  fbConfig: FirebaseConfigSubset
): Promise<{ httpStatus: number; result: WatchAccessCheckResult }> {
  const cleanMovieId = typeof request.movieId === 'string' ? request.movieId.trim() : '';
  if (!cleanMovieId || cleanMovieId.length > 128) {
    return {
      httpStatus: 400,
      result: {
        allowed: false,
        requiredTier: 'free',
        tier: 'free',
        status: 'none',
        isBasic: false,
        isExpired: false,
        reason: 'invalid_request',
        sourceRule: 'free',
        message: 'A valid content ID is required.'
      }
    };
  }

  let membership: EffectiveMembershipState = FREE_MEMBERSHIP_STATE;
  let userGrants: UserContentGrant[] = [];
  let callerToken: string | null = null;
  let isAdmin = false;
  if (authHeader) {
    const authResult = await verifyUserBearerToken(authHeader, fbConfig);
    if (authResult.ok) {
      callerToken = authResult.token;
      const [resolvedMembership, fetchedGrants, adminFlag] = await Promise.all([
        resolveEffectiveMembershipOnServer(authResult.uid, authResult.token, fbConfig),
        fetchUserContentGrantsFromFirestore(authResult.uid, authResult.token, fbConfig),
        checkUserIsAdminOnServer(authResult, fbConfig)
      ]);
      membership = resolvedMembership;
      userGrants = fetchedGrants;
      isAdmin = adminFlag;
    }
  }

  const requestedQualityLabel =
    typeof request.qualityLabel === 'string' ? request.qualityLabel.trim() : '';

  const [monetization, movieMeta, plans, megaUnlock, streamRes] = await Promise.all([
    fetchContentMonetizationFromFirestore(fbConfig),
    fetchMovieMetaForAccessCheck(cleanMovieId, fbConfig),
    fetchSubscriptionPlansFromFirestore(fbConfig),
    fetchMegaUnlockFromFirestore(fbConfig),
    requestedQualityLabel
      ? fetchRawStreamingConfigFromFirestore(cleanMovieId, callerToken, fbConfig)
      : Promise.resolve({ config: null, source: 'none' as const })
  ]);

  const effectiveType = movieMeta?.type || (request.contentType === 'tv' ? 'tv' : 'movie');
  const effectiveGenres =
    movieMeta?.genres && movieMeta.genres.length > 0
      ? movieMeta.genres
      : Array.isArray(request.genres)
        ? request.genres.filter((g): g is string => typeof g === 'string')
        : [];

  const seasonNumber =
    typeof request.seasonNumber === 'number' && Number.isFinite(request.seasonNumber)
      ? request.seasonNumber
      : undefined;
  const episodeNumber =
    typeof request.episodeNumber === 'number' && Number.isFinite(request.episodeNumber)
      ? request.episodeNumber
      : undefined;

  const epKeyForQualities =
    effectiveType === 'tv' && seasonNumber !== undefined && episodeNumber !== undefined
      ? `s${seasonNumber}_e${episodeNumber}`
      : null;
  const availableQualities = epKeyForQualities
    ? streamRes.config?.episodes?.[epKeyForQualities]?.qualities
    : streamRes.config?.qualities;

  const result = evaluateContentWatchAccess({
    movieId: cleanMovieId,
    contentType: effectiveType,
    seasonNumber,
    episodeNumber,
    qualityLabel: requestedQualityLabel || undefined,
    availableQualities,
    genres: effectiveGenres,
    category: typeof request.category === 'string' ? request.category.trim() : undefined,
    movieAccessTierMirror: movieMeta?.accessTier,
    isAdmin,
    monetization,
    membership,
    plans,
    megaUnlock,
    userGrants
  });

  if (result.allowed && requestedQualityLabel && streamRes.config) {
    const reqKey = normalizeQualityKey(requestedQualityLabel);
    const epKey =
      effectiveType === 'tv' && seasonNumber !== undefined && episodeNumber !== undefined
        ? `s${seasonNumber}_e${episodeNumber}`
        : null;
    const targetQualities = epKey
      ? streamRes.config.episodes?.[epKey]?.qualities || []
      : streamRes.config.qualities || [];
    const matchedQuality = targetQualities.find((q) => normalizeQualityKey(q.label) === reqKey);
    if (matchedQuality && matchedQuality.enabled === false) {
      return {
        httpStatus: 403,
        result: {
          ...result,
          allowed: false,
          grantedVia: undefined,
          reason: 'disabled_quality',
          sourceRule: 'quality',
          message: `${requestedQualityLabel} quality is currently disabled by administrator.`
        }
      };
    }
  }

  return {
    httpStatus: result.allowed ? 200 : 403,
    result
  };
}

export async function getAuthorizedStreamingConfigOnServer(
  movieId: string,
  authHeader: string | null | undefined,
  fbConfig: FirebaseConfigSubset
): Promise<{
  httpStatus: number;
  config: StreamingConfig | null;
  movieWatchAccess: WatchAccessCheckResult;
  qualityLocks: Record<string, QualityLockDescriptor>;
  episodeAccess: Record<string, WatchAccessCheckResult>;
  episodeQualityLocks: Record<string, Record<string, QualityLockDescriptor>>;
}> {
  let membership: EffectiveMembershipState = FREE_MEMBERSHIP_STATE;
  let userGrants: UserContentGrant[] = [];
  let callerToken: string | null = null;
  let isAdmin = false;

  if (authHeader) {
    const authResult = await verifyUserBearerToken(authHeader, fbConfig);
    if (authResult.ok) {
      callerToken = authResult.token;
      const [m, g, adminFlag] = await Promise.all([
        resolveEffectiveMembershipOnServer(authResult.uid, authResult.token, fbConfig),
        fetchUserContentGrantsFromFirestore(authResult.uid, authResult.token, fbConfig),
        checkUserIsAdminOnServer(authResult, fbConfig)
      ]);
      membership = m;
      userGrants = g;
      isAdmin = adminFlag;
    }
  }

  const [monetization, movieMeta, plans, megaUnlock, rawStreamResult] = await Promise.all([
    fetchContentMonetizationFromFirestore(fbConfig),
    fetchMovieMetaForAccessCheck(movieId, fbConfig),
    fetchSubscriptionPlansFromFirestore(fbConfig),
    fetchMegaUnlockFromFirestore(fbConfig),
    fetchRawStreamingConfigFromFirestore(movieId, callerToken, fbConfig)
  ]);

  const effectiveType = movieMeta?.type || (rawStreamResult.config?.contentType === 'tv' ? 'tv' : 'movie');

  const redacted = redactStreamingConfigForAccess({
    config: rawStreamResult.config,
    movieId,
    contentType: effectiveType,
    genres: movieMeta?.genres || [],
    movieAccessTierMirror: movieMeta?.accessTier,
    isAdmin,
    monetization,
    membership,
    plans,
    megaUnlock,
    userGrants
  });

  return {
    httpStatus: 200,
    ...redacted
  };
}

export async function verifyDownloadAccessOnServer(
  request: {
    movieId: string;
    title?: string;
    contentType?: 'movie' | 'tv';
    seasonNumber?: number;
    episodeNumber?: number;
    qualityLabel?: string;
    accessTier?: ContentAccessTier;
  },
  authHeader: string | null | undefined,
  fbConfig: FirebaseConfigSubset
): Promise<{ httpStatus: number; result: DownloadAccessCheckResult }> {
  const cleanMovieId = typeof request.movieId === 'string' ? request.movieId.trim() : '';
  if (!cleanMovieId || cleanMovieId.length > 128) {
    return {
      httpStatus: 400,
      result: {
        allowed: false,
        requiredTier: 'premium',
        userTier: 'free',
        reason: 'invalid_request',
        message: 'A valid content ID is required to verify download permissions.'
      }
    };
  }

  let membership: EffectiveMembershipState = FREE_MEMBERSHIP_STATE;
  let userGrants: UserContentGrant[] = [];

  if (authHeader) {
    const authResult = await verifyUserBearerToken(authHeader, fbConfig);
    if (authResult.ok) {
      const [resolvedMembership, fetchedGrants] = await Promise.all([
        resolveEffectiveMembershipOnServer(authResult.uid, authResult.token, fbConfig),
        fetchUserContentGrantsFromFirestore(authResult.uid, authResult.token, fbConfig)
      ]);
      membership = resolvedMembership;
      userGrants = fetchedGrants;
    }
  }

  const [monetization, movieMeta, megaUnlock, plans] = await Promise.all([
    fetchContentMonetizationFromFirestore(fbConfig),
    fetchMovieMetaForAccessCheck(cleanMovieId, fbConfig),
    fetchMegaUnlockFromFirestore(fbConfig),
    fetchSubscriptionPlansFromFirestore(fbConfig)
  ]);

  const effectiveType = movieMeta?.type || (request.contentType === 'tv' ? 'tv' : 'movie');
  const title = request.title || cleanMovieId;
  const accessTier = movieMeta?.accessTier || request.accessTier;
  const cleanQualityLabel =
    typeof request.qualityLabel === 'string' && request.qualityLabel.trim()
      ? request.qualityLabel.trim().slice(0, 40)
      : undefined;

  const result = evaluateDownloadAccess({
    movie: {
      id: cleanMovieId,
      title,
      type: effectiveType,
      accessTier
    },
    seasonNumber: request.seasonNumber,
    episodeNumber: request.episodeNumber,
    qualityLabel: cleanQualityLabel,
    membership,
    monetization,
    grants: userGrants,
    megaUnlock,
    plans
  });

  return {
    httpStatus: result.allowed ? 200 : 403,
    result
  };
}

export async function adminGiveFullAccessOnServer(input: {
  targetUserId: string;
  paymentRequestId: string;
  admin: { uid: string; email: string; token: string };
  fbConfig: FirebaseConfigSubset;
}): Promise<
  | {
      ok: true;
      userId: string;
      paymentRequestId: string;
      planName: string;
      startedAt: string;
      expiresAt: string;
      durationDays: number;
      grantedEntitlements: string[];
    }
  | { ok: false; status: number; error: string; message: string }
> {
  const { targetUserId, paymentRequestId, admin, fbConfig } = input;
  if (!VALID_MEMBER_ID_RE.test(targetUserId)) {
    return {
      ok: false,
      status: 400,
      error: 'INVALID_USER_ID',
      message: 'A valid target CINEVERSE user ID is required.'
    };
  }
  if (!/^pr_[a-zA-Z0-9_-]{4,80}$/.test(paymentRequestId)) {
    return {
      ok: false,
      status: 400,
      error: 'INVALID_REQUEST_ID',
      message: 'An approved payment request ID is required before granting full access.'
    };
  }
  if (!fbConfig.projectId) {
    return {
      ok: false,
      status: 503,
      error: 'CONFIG_UNAVAILABLE',
      message: 'Firestore configuration is unavailable.'
    };
  }

  const dbId = fbConfig.firestoreDatabaseId || DEFAULT_DB_ID;
  const baseDocPath = `projects/${fbConfig.projectId}/databases/${dbId}/documents`;

  let reqData: Record<string, unknown> | null = null;
  let reqUpdateTime: string | undefined;
  try {
    const reqResp = await fetch(
      `https://firestore.googleapis.com/v1/${baseDocPath}/paymentRequests/${encodeURIComponent(paymentRequestId)}`,
      {
        headers: { Authorization: `Bearer ${admin.token}` },
        signal: AbortSignal.timeout(6000)
      }
    );
    if (reqResp.status === 404) {
      return {
        ok: false,
        status: 404,
        error: 'REQUEST_NOT_FOUND',
        message: 'Approved payment request was not found.'
      };
    }
    if (!reqResp.ok) {
      const readErr = await reqResp.text().catch(() => '');
      console.error('[membership/give-full-access] Failed to read payment request:', {
        status: reqResp.status,
        paymentRequestId,
        body: readErr.slice(0, 400)
      });
      return {
        ok: false,
        status: reqResp.status === 403 ? 403 : 502,
        error: 'READ_FAILED',
        message: 'Unable to verify payment request record.'
      };
    }
    const reqJson = (await reqResp.json()) as { updateTime?: unknown } & Record<string, unknown>;
    reqUpdateTime = typeof reqJson.updateTime === 'string' ? reqJson.updateTime : undefined;
    reqData = parseFirestoreDocument(reqJson);
  } catch (readNetErr) {
    console.error('[membership/give-full-access] Network error reading payment request:', readNetErr);
    return {
      ok: false,
      status: 502,
      error: 'NETWORK_ERROR',
      message: 'Network error while reading payment request.'
    };
  }

  if (!reqData) {
    return {
      ok: false,
      status: 404,
      error: 'REQUEST_NOT_FOUND',
      message: 'Payment request data is missing.'
    };
  }
  if (reqData.userId !== targetUserId) {
    return {
      ok: false,
      status: 400,
      error: 'USER_MISMATCH',
      message: 'This payment request belongs to a different user account.'
    };
  }
  if (reqData.status !== 'approved') {
    return {
      ok: false,
      status: 409,
      error: 'PAYMENT_NOT_APPROVED',
      message: 'Payment must be approved in Payment Requests before granting access.'
    };
  }
  if (reqData.accessGranted === true) {
    return {
      ok: false,
      status: 409,
      error: 'ACCESS_ALREADY_GRANTED',
      message: 'Full access has already been granted for this payment request.'
    };
  }

  const [existingEntitlement, globalConfig] = await Promise.all([
    fetchUserEntitlementFromFirestore(targetUserId, admin.token, fbConfig),
    fetchMembershipConfigFromFirestore(fbConfig)
  ]);

  if (existingEntitlement?.grantedRequestId === paymentRequestId) {
    return {
      ok: false,
      status: 409,
      error: 'ACCESS_ALREADY_GRANTED',
      message: 'This payment request has already been activated on this user account.'
    };
  }

  const plans = await fetchSubscriptionPlansFromFirestore(fbConfig, globalConfig);
  const premiumPlan = plans.find((p) => p.id === 'premium_monthly') || plans[0];

  const planName =
    typeof reqData.planName === 'string' && reqData.planName.trim()
      ? reqData.planName.trim().slice(0, 80)
      : premiumPlan?.name || globalConfig.premiumPlanName || DEFAULT_PREMIUM_PLAN_NAME;
  const reqDays =
    typeof reqData.durationDays === 'number' && Number.isFinite(reqData.durationDays)
      ? Math.max(1, Math.min(366, Math.round(reqData.durationDays)))
      : Math.max(1, Math.min(366, Math.round(premiumPlan?.durationDays || globalConfig.basicPlanDurationDays || 30)));

  const nowMs = Date.now();
  const nowIso = new Date(nowMs).toISOString();
  const existingExpMs = existingEntitlement?.expiresAt ? Date.parse(existingEntitlement.expiresAt) : Number.NaN;
  const hasActiveUnexpired =
    existingEntitlement?.status === 'active' && Number.isFinite(existingExpMs) && existingExpMs > nowMs;
  const startedAt = hasActiveUnexpired && existingEntitlement?.startedAt ? existingEntitlement.startedAt : nowIso;
  const baseExpiryMs = hasActiveUnexpired ? existingExpMs : nowMs;
  const expiresAt = new Date(baseExpiryMs + reqDays * 86400000).toISOString();

  const activityId = `act_${nowMs}_${crypto.randomBytes(3).toString('hex')}`;
  const notifId = `notif_${nowMs}_${crypto.randomBytes(4).toString('hex')}`;
  const targetEmail = typeof reqData.userEmail === 'string' ? reqData.userEmail.slice(0, 180) : '';
  const targetName = typeof reqData.profileName === 'string' ? reqData.profileName.slice(0, 120) : targetUserId;
  const renewalInfoText = `Active ${planName} (Movie & Series Downloads + After Dark 18+) through ${formatMembershipDate(expiresAt)}.`.slice(
    0,
    160
  );

  const writes: Array<Record<string, unknown>> = [
    {
      update: {
        name: `${baseDocPath}/memberships/${targetUserId}`,
        fields: {
          userId: { stringValue: targetUserId },
          tier: { stringValue: 'premium' },
          status: { stringValue: 'active' },
          planId: { stringValue: 'premium_monthly' },
          planName: { stringValue: planName },
          downloadAccess: { booleanValue: true },
          afterDarkAccess: { booleanValue: true },
          startedAt: { stringValue: startedAt },
          expiresAt: { stringValue: expiresAt },
          autoRenew: { booleanValue: false },
          renewalInfo: { stringValue: renewalInfoText },
          grantedRequestId: { stringValue: paymentRequestId },
          grantedByUid: { stringValue: admin.uid },
          source: { stringValue: 'payment_verified' }
        }
      },
      updateTransforms: [{ fieldPath: 'updatedAt', setToServerValue: 'REQUEST_TIME' }]
    },
    {
      // publicMemberBadges is publicly readable and stores badge display fields only;
      // downloadAccess & afterDarkAccess live strictly in memberships/{uid}.
      update: {
        name: `${baseDocPath}/publicMemberBadges/${targetUserId}`,
        fields: {
          userId: { stringValue: targetUserId },
          tier: { stringValue: 'premium' },
          status: { stringValue: 'active' },
          planId: { stringValue: 'premium_monthly' },
          planName: { stringValue: planName },
          expiresAt: { stringValue: expiresAt },
          badgeStyle: { stringValue: 'diamond_premium' },
          badgeLabel: { stringValue: 'PREMIUM' }
        }
      },
      updateTransforms: [{ fieldPath: 'updatedAt', setToServerValue: 'REQUEST_TIME' }]
    },
    {
      update: {
        name: `${baseDocPath}/paymentRequests/${paymentRequestId}`,
        fields: {
          accessGranted: { booleanValue: true },
          accessGrantedAt: { stringValue: nowIso },
          accessGrantedByUid: { stringValue: admin.uid }
        }
      },
      currentDocument: reqUpdateTime ? { updateTime: reqUpdateTime } : { exists: true },
      updateMask: {
        fieldPaths: ['accessGranted', 'accessGrantedAt', 'accessGrantedByUid']
      },
      updateTransforms: [{ fieldPath: 'updatedAt', setToServerValue: 'REQUEST_TIME' }]
    },
    {
      update: {
        name: `${baseDocPath}/userNotifications/${notifId}`,
        fields: {
          id: { stringValue: notifId },
          userId: { stringValue: targetUserId },
          type: { stringValue: 'premium_activated' },
          title: { stringValue: 'CINEVERSE PREMIUM ACCESS Activated!' },
          message: {
            stringValue: `Your ${planName} (Movie & Series Downloads + After Dark 18+ Section) is now active until ${formatMembershipDate(expiresAt)}.`.slice(
              0,
              500
            )
          },
          relatedRequestId: { stringValue: paymentRequestId },
          read: { booleanValue: false },
          readAt: { nullValue: null },
          createdAt: { stringValue: nowIso }
        }
      },
      currentDocument: { exists: false },
      updateTransforms: [{ fieldPath: 'updatedAt', setToServerValue: 'REQUEST_TIME' }]
    },
    {
      update: {
        name: `${baseDocPath}/adminActivity/${activityId}`,
        fields: {
          id: { stringValue: activityId },
          action: { stringValue: 'membership_give_full_access' },
          category: { stringValue: 'membership' },
          summary: {
            stringValue: `Granted Full ${planName} (${reqDays}d, until ${formatMembershipDate(expiresAt)}) to ${targetName}${targetEmail ? ` (${targetEmail})` : ''} via request ${paymentRequestId}`.slice(
              0,
              300
            )
          },
          targetId: { stringValue: targetUserId.slice(0, 128) },
          actorUid: { stringValue: admin.uid },
          actorEmail: { stringValue: admin.email.slice(0, 200) },
          createdAt: { stringValue: nowIso }
        }
      }
    }
  ];

  try {
    const resp = await fetch(`https://firestore.googleapis.com/v1/${baseDocPath}:commit`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${admin.token}`
      },
      body: JSON.stringify({ writes }),
      signal: AbortSignal.timeout(10000)
    });

    if (!resp.ok) {
      const errText = await resp.text().catch(() => '');
      console.error('[membership/give-full-access] Firestore commit failed:', {
        status: resp.status,
        targetUserId,
        paymentRequestId,
        adminUid: admin.uid,
        body: errText.slice(0, 800)
      });

      const isConflict =
        resp.status === 409 ||
        errText.includes('ABORTED') ||
        errText.includes('ALREADY_EXISTS') ||
        (errText.includes('FAILED_PRECONDITION') && /version|updateTime|exist|precondition/i.test(errText));

      if (isConflict) {
        return {
          ok: false,
          status: 409,
          error: 'ACCESS_ALREADY_GRANTED',
          message: 'This payment request was already updated or activated. Please refresh the list.'
        };
      }
      if (resp.status === 403 || errText.includes('PERMISSION_DENIED')) {
        return {
          ok: false,
          status: 403,
          error: 'PERMISSION_DENIED',
          message: 'Database security rules rejected the activation request. Verify Admin permissions and retry.'
        };
      }
      if (resp.status === 400 || errText.includes('INVALID_ARGUMENT')) {
        return {
          ok: false,
          status: 400,
          error: 'VALIDATION_FAILED',
          message: 'Membership activation payload failed validation. Check user profile and payment request fields.'
        };
      }

      return {
        ok: false,
        status: 502,
        error: 'COMMIT_FAILED',
        message: 'Unable to activate Premium access at this time.'
      };
    }

    return {
      ok: true,
      userId: targetUserId,
      paymentRequestId,
      planName,
      startedAt,
      expiresAt,
      durationDays: reqDays,
      grantedEntitlements: ['Movie & Series Downloads', 'AFTER DARK 18+ Section']
    };
  } catch (commitErr) {
    console.error('[membership/give-full-access] Network error during commit:', commitErr);
    return {
      ok: false,
      status: 502,
      error: 'NETWORK_ERROR',
      message: 'Network error while granting full Premium access.'
    };
  }
}

export interface AdminUserLookupEntry {
  uid: string;
  profileName: string;
  email: string;
  photoURL: string;
  membership: EffectiveMembershipState;
  latestPaymentRequest: PaymentRequestRecord | null;
  approvedUngrantedRequest: PaymentRequestRecord | null;
}

function parsePaymentRequestFromFirestoreDoc(
  id: string,
  parsed: Record<string, unknown>
): PaymentRequestRecord {
  const status =
    parsed.status === 'approved' || parsed.status === 'rejected'
      ? parsed.status
      : 'pending_verification';
  const kind: PaymentMethodKind | undefined =
    parsed.paymentMethodKind === 'link' ||
    parsed.paymentMethodKind === 'qr' ||
    parsed.paymentMethodKind === 'other'
      ? parsed.paymentMethodKind
      : undefined;

  return {
    id,
    userId: typeof parsed.userId === 'string' ? parsed.userId : '',
    userEmail: typeof parsed.userEmail === 'string' ? parsed.userEmail : '',
    profileName: typeof parsed.profileName === 'string' ? parsed.profileName : '',
    planId: typeof parsed.planId === 'string' ? parsed.planId : 'premium_monthly',
    planName: typeof parsed.planName === 'string' ? parsed.planName : DEFAULT_PREMIUM_PLAN_NAME,
    amount: typeof parsed.amount === 'number' ? parsed.amount : 0,
    currency: (typeof parsed.currency === 'string' ? parsed.currency : 'PKR') as 'PKR' | 'USD',
    durationDays: typeof parsed.durationDays === 'number' ? parsed.durationDays : 30,
    paymentMethod: normalizePaymentMethodId(parsed.paymentMethod) || 'jazzcash',
    paymentMethodLabel:
      typeof parsed.paymentMethodLabel === 'string' ? parsed.paymentMethodLabel : undefined,
    paymentMethodKind: kind,
    senderAccountNumber:
      typeof parsed.senderAccountNumber === 'string' ? parsed.senderAccountNumber : '',
    senderAccountName:
      typeof parsed.senderAccountName === 'string' ? parsed.senderAccountName : '',
    transactionRef: typeof parsed.transactionRef === 'string' ? parsed.transactionRef : '',
    transactionRefKey:
      typeof parsed.transactionRefKey === 'string' ? parsed.transactionRefKey : '',
    paymentDate: typeof parsed.paymentDate === 'string' ? parsed.paymentDate : '',
    hasScreenshot: parsed.hasScreenshot === true,
    status,
    accessGranted: parsed.accessGranted === true,
    accessGrantedAt:
      typeof parsed.accessGrantedAt === 'string' ? parsed.accessGrantedAt : null,
    accessGrantedByUid:
      typeof parsed.accessGrantedByUid === 'string' ? parsed.accessGrantedByUid : null,
    rejectionReason:
      typeof parsed.rejectionReason === 'string' ? parsed.rejectionReason : null,
    reviewedByUid: typeof parsed.reviewedByUid === 'string' ? parsed.reviewedByUid : null,
    reviewedByEmail: typeof parsed.reviewedByEmail === 'string' ? parsed.reviewedByEmail : null,
    reviewedAt: typeof parsed.reviewedAt === 'string' ? parsed.reviewedAt : null,
    submittedAt: typeof parsed.submittedAt === 'string' ? parsed.submittedAt : '',
    createdAt: typeof parsed.createdAt === 'string' ? parsed.createdAt : null,
    updatedAt: typeof parsed.updatedAt === 'string' ? parsed.updatedAt : null
  };
}

export async function adminLookupUsersForGiveAccessOnServer(input: {
  queryText: string;
  adminToken: string;
  fbConfig: FirebaseConfigSubset;
}): Promise<
  | { ok: true; users: AdminUserLookupEntry[] }
  | { ok: false; status: number; error: string; message: string }
> {
  const { queryText, adminToken, fbConfig } = input;
  if (!fbConfig.projectId) {
    return {
      ok: false,
      status: 503,
      error: 'CONFIG_UNAVAILABLE',
      message: 'Firestore configuration is unavailable.'
    };
  }

  const dbId = fbConfig.firestoreDatabaseId || DEFAULT_DB_ID;
  const runQueryUrl = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
    fbConfig.projectId
  )}/databases/${encodeURIComponent(dbId)}/documents:runQuery`;

  async function queryCollection(collectionId: string, limitNum: number) {
    const resp = await fetch(runQueryUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`
      },
      body: JSON.stringify({
        structuredQuery: {
          from: [{ collectionId }],
          limit: limitNum
        }
      }),
      signal: AbortSignal.timeout(8000)
    });
    if (!resp.ok) return [];
    const rows = (await resp.json()) as Array<{
      document?: { name?: string; fields?: Record<string, Record<string, unknown>> };
    }>;
    return Array.isArray(rows) ? rows : [];
  }

  try {
    const [userRows, membershipRows, requestRows] = await Promise.all([
      queryCollection('users', 250),
      queryCollection('memberships', 250),
      queryCollection('paymentRequests', 250)
    ]);

    const directory = new Map<
      string,
      {
        uid: string;
        profileName: string;
        email: string;
        photoURL: string;
        entitlement: Partial<MembershipEntitlement> | null;
        requests: PaymentRequestRecord[];
      }
    >();

    const ensureEntry = (uid: string) => {
      let cur = directory.get(uid);
      if (!cur) {
        cur = {
          uid,
          profileName: '',
          email: '',
          photoURL: '',
          entitlement: null,
          requests: []
        };
        directory.set(uid, cur);
      }
      return cur;
    };

    for (const row of userRows) {
      if (!row.document) continue;
      const uid = extractDocIdFromName(row.document.name);
      const parsed = parseFirestoreDocument(row.document);
      if (!uid || !parsed) continue;
      const entry = ensureEntry(uid);
      const nameCandidate =
        typeof parsed.name === 'string' && parsed.name.trim()
          ? parsed.name.trim()
          : typeof parsed.displayName === 'string' && parsed.displayName.trim()
            ? parsed.displayName.trim()
            : '';
      if (nameCandidate) entry.profileName = nameCandidate.slice(0, 120);
      if (typeof parsed.email === 'string' && parsed.email.trim()) {
        entry.email = parsed.email.trim().slice(0, 180);
      }
      if (typeof parsed.photoURL === 'string') {
        entry.photoURL = parsed.photoURL;
      }
    }

    for (const row of membershipRows) {
      if (!row.document) continue;
      const uid = extractDocIdFromName(row.document.name);
      const parsed = parseFirestoreDocument(row.document);
      if (!uid || !parsed) continue;
      const entry = ensureEntry(uid);
      entry.entitlement = {
        userId: uid,
        tier:
          parsed.tier === 'standard'
            ? 'standard'
            : parsed.tier === 'premium'
              ? 'premium'
              : parsed.tier === 'basic'
                ? 'basic'
                : 'free',
        status: normalizeMembershipStatus(parsed.status),
        planId: typeof parsed.planId === 'string' ? parsed.planId : null,
        planName: typeof parsed.planName === 'string' ? parsed.planName : null,
        downloadAccess: parsed.downloadAccess === true,
        afterDarkAccess: parsed.afterDarkAccess === true,
        startedAt: typeof parsed.startedAt === 'string' ? parsed.startedAt : null,
        expiresAt: typeof parsed.expiresAt === 'string' ? parsed.expiresAt : null,
        autoRenew: parsed.autoRenew === true,
        renewalInfo: typeof parsed.renewalInfo === 'string' ? parsed.renewalInfo : undefined,
        grantedRequestId: typeof parsed.grantedRequestId === 'string' ? parsed.grantedRequestId : null,
        grantedByUid: typeof parsed.grantedByUid === 'string' ? parsed.grantedByUid : null,
        source:
          parsed.source === 'payment_verified' ||
          parsed.source === 'admin_grant' ||
          parsed.source === 'dev_test'
            ? parsed.source
            : 'admin_grant'
      };
    }

    for (const row of requestRows) {
      if (!row.document) continue;
      const reqId = extractDocIdFromName(row.document.name);
      const parsed = parseFirestoreDocument(row.document);
      if (!reqId || !parsed) continue;
      const rec = parsePaymentRequestFromFirestoreDoc(reqId, parsed);
      if (!rec.userId) continue;
      const entry = ensureEntry(rec.userId);
      if (!entry.profileName && rec.profileName) entry.profileName = rec.profileName;
      if (!entry.email && rec.userEmail) entry.email = rec.userEmail;
      entry.requests.push(rec);
    }

    const q = queryText.trim().toLowerCase();
    const nowMs = Date.now();
    const entries: AdminUserLookupEntry[] = [];

    for (const raw of directory.values()) {
      const display = raw.profileName || (raw.email ? raw.email.split('@')[0] : raw.uid);
      if (q) {
        const hay = `${display} ${raw.email} ${raw.uid}`.toLowerCase();
        if (!hay.includes(q)) continue;
      }

      raw.requests.sort((a, b) => (b.submittedAt || '').localeCompare(a.submittedAt || ''));
      const latestPaymentRequest = raw.requests[0] || null;
      const approvedUngrantedRequest =
        raw.requests.find((r) => r.status === 'approved' && r.accessGranted !== true) || null;
      const membership = evaluateEffectiveMembership(raw.entitlement, nowMs, {
        verifiedByServer: true
      });

      entries.push({
        uid: raw.uid,
        profileName: display,
        email: raw.email,
        photoURL: raw.photoURL,
        membership,
        latestPaymentRequest,
        approvedUngrantedRequest
      });
    }

    entries.sort((a, b) => {
      const score = (e: AdminUserLookupEntry) =>
        e.approvedUngrantedRequest
          ? 4
          : e.latestPaymentRequest?.status === 'pending_verification'
            ? 3
            : e.membership.isUniversalPremium
              ? 2
              : e.latestPaymentRequest
                ? 1
                : 0;
      const diff = score(b) - score(a);
      if (diff !== 0) return diff;
      return (b.latestPaymentRequest?.submittedAt || '').localeCompare(
        a.latestPaymentRequest?.submittedAt || ''
      );
    });

    return {
      ok: true,
      users: entries.slice(0, 35)
    };
  } catch {
    return {
      ok: false,
      status: 502,
      error: 'LOOKUP_FAILED',
      message: 'Unable to search users from Firestore.'
    };
  }
}

const DIRECT_DL_TYPES = new Set(['mp4', 'webm', 'mov', 'm4v']);

function isSafeDownloadHttpUrlServer(rawUrl: unknown): string | null {
  const trimmed = typeof rawUrl === 'string' ? rawUrl.trim() : '';
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return null;
    if (isDisallowedHost(parsed.hostname)) return null;
    return parsed.toString();
  } catch {
    return null;
  }
}

function qualityScoreServer(label: string): number {
  const match = (label || '').match(/(\d{3,4})\s*p/i);
  if (match?.[1]) return Number.parseInt(match[1], 10);
  if (/4k|uhd/i.test(label || '')) return 2160;
  if (/fhd|full\s*hd/i.test(label || '')) return 1080;
  if (/hd/i.test(label || '')) return 720;
  return 0;
}

function buildDownloadFilenameServer(
  title: string,
  contentType: 'movie' | 'tv',
  releaseYear: number | undefined,
  episodeNumber: number | undefined,
  streamType?: string,
  url?: string
): string {
  const safeBase = (title || 'cineverse-video')
    .replace(/[<>:"/\\|?*\x00-\x1F]+/g, '')
    .trim()
    .replace(/\s+/g, '-');
  const parts = [safeBase || 'cineverse-video'];
  if (contentType === 'tv' && typeof episodeNumber === 'number' && Number.isFinite(episodeNumber)) {
    parts.push(`E${String(Math.max(1, Math.floor(episodeNumber))).padStart(2, '0')}`);
  } else if (releaseYear) {
    parts.push(String(releaseYear));
  }
  let ext = streamType === 'webm' ? 'webm' : 'mp4';
  if (url) {
    try {
      const p = new URL(url).pathname.toLowerCase();
      if (p.endsWith('.webm')) ext = 'webm';
      else if (p.endsWith('.mov')) ext = 'mov';
      else if (p.endsWith('.m4v')) ext = 'm4v';
      else if (p.endsWith('.mkv')) ext = 'mkv';
    } catch {
      // keep default
    }
  }
  return `${parts.join('-')}.${ext}`;
}

export async function authorizeDownloadOnServer(input: {
  movieId: string;
  seasonNumber?: number;
  episodeNumber?: number;
  qualityLabel?: string;
  authHeader: string | null | undefined;
  fbConfig: FirebaseConfigSubset;
}): Promise<{
  httpStatus: number;
  payload: Record<string, unknown>;
}> {
  const { movieId, seasonNumber, episodeNumber, qualityLabel, authHeader, fbConfig } = input;
  const cleanMovieId = (movieId || '').trim();
  if (!cleanMovieId || !/^[a-zA-Z0-9_-]{2,128}$/.test(cleanMovieId)) {
    return {
      httpStatus: 400,
      payload: {
        ok: false,
        allowed: false,
        error: 'INVALID_MOVIE_ID',
        message: 'A valid content ID is required.'
      }
    };
  }

  const userAuth = await verifyUserBearerToken(authHeader, fbConfig);
  if (!userAuth.ok) {
    return {
      httpStatus: 401,
      payload: {
        ok: false,
        allowed: false,
        error: 'AUTH_REQUIRED',
        code: 'PREMIUM_REQUIRED',
        message: 'Sign in and subscribe to CINEVERSE PREMIUM ACCESS to download titles.'
      }
    };
  }

  const [membership, isAdmin] = await Promise.all([
    resolveEffectiveMembershipOnServer(userAuth.uid, userAuth.token, fbConfig),
    checkUserIsAdminOnServer(userAuth, fbConfig)
  ]);

  if (!isAdmin && !membership.hasDownloadAccess) {
    return {
      httpStatus: 403,
      payload: {
        ok: false,
        allowed: false,
        error: 'PREMIUM_REQUIRED',
        code: 'PREMIUM_REQUIRED',
        status: membership.status,
        message:
          membership.status === 'expired'
            ? 'Your CINEVERSE PREMIUM ACCESS has expired. Renew to download movies and series.'
            : membership.status === 'revoked'
              ? 'Your CINEVERSE PREMIUM ACCESS has been revoked.'
              : 'Upgrade to CINEVERSE PREMIUM ACCESS (PKR 1,500 / 30 Days) to download movies and series.'
      }
    };
  }

  if (!fbConfig.projectId) {
    return {
      httpStatus: 503,
      payload: {
        ok: false,
        allowed: true,
        supported: false,
        error: 'CONFIG_UNAVAILABLE',
        message: 'Content configuration is unavailable.'
      }
    };
  }

  const dbId = fbConfig.firestoreDatabaseId || DEFAULT_DB_ID;
  const baseDocPath = `projects/${encodeURIComponent(fbConfig.projectId)}/databases/${encodeURIComponent(dbId)}/documents`;

  const [movieDoc, streamRes] = await Promise.all([
    fetch(`https://firestore.googleapis.com/v1/${baseDocPath}/movies/${encodeURIComponent(cleanMovieId)}`, {
      headers: { Authorization: `Bearer ${userAuth.token}` },
      signal: AbortSignal.timeout(6000)
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => (j ? parseFirestoreDocument(j) : null))
      .catch(() => null),
    fetchRawStreamingConfigFromFirestore(cleanMovieId, userAuth.token, fbConfig)
  ]);

  const title = typeof movieDoc?.title === 'string' && movieDoc.title.trim() ? movieDoc.title.trim() : cleanMovieId;
  const contentType: 'movie' | 'tv' = movieDoc?.type === 'tv' ? 'tv' : 'movie';
  const releaseYear = typeof movieDoc?.releaseYear === 'number' ? movieDoc.releaseYear : undefined;
  const streamCfg = streamRes.config;

  const epKey =
    contentType === 'tv' &&
    typeof seasonNumber === 'number' &&
    Number.isFinite(seasonNumber) &&
    typeof episodeNumber === 'number' &&
    Number.isFinite(episodeNumber)
      ? `s${Math.floor(seasonNumber)}_e${Math.floor(episodeNumber)}`
      : null;

  const epCfg = epKey && streamCfg?.episodes ? streamCfg.episodes[epKey] : undefined;
  const qualities = epCfg?.qualities || streamCfg?.qualities || [];
  const candidateUrls: Array<{ url: string; label?: string }> = [];

  if (Array.isArray(qualities) && qualities.length > 0) {
    const reqKey = qualityLabel ? normalizeQualityKey(qualityLabel) : '';
    const sorted = [...qualities]
      .filter((q) => q && typeof q.url === 'string' && q.url.trim() && q.enabled !== false)
      .sort((a, b) => {
        if (reqKey) {
          const aMatch = normalizeQualityKey(a.label) === reqKey ? 1 : 0;
          const bMatch = normalizeQualityKey(b.label) === reqKey ? 1 : 0;
          if (aMatch !== bMatch) return bMatch - aMatch;
        }
        return qualityScoreServer(b.label) - qualityScoreServer(a.label);
      });
    for (const q of sorted) {
      candidateUrls.push({ url: q.url, label: q.label });
    }
  }

  const rawPrimaryUrls = [
    epCfg?.originalStreamUrl,
    epCfg?.streamUrl,
    epCfg?.backupStreamUrl,
    streamCfg?.originalStreamUrl,
    streamCfg?.streamUrl,
    streamCfg?.backupStreamUrl,
    typeof movieDoc?.streamUrl === 'string' ? movieDoc.streamUrl : undefined
  ];
  for (const u of rawPrimaryUrls) {
    if (typeof u === 'string' && u.trim()) {
      candidateUrls.push({ url: u });
    }
  }

  if (contentType === 'tv' && Array.isArray(movieDoc?.seasons) && typeof seasonNumber === 'number' && typeof episodeNumber === 'number') {
    const seasonObj = movieDoc.seasons.find(
      (s): s is Record<string, unknown> =>
        Boolean(s && typeof s === 'object' && (s as Record<string, unknown>).seasonNumber === seasonNumber)
    );
    const episodesArr = Array.isArray(seasonObj?.episodes) ? seasonObj.episodes : [];
    const epObj = episodesArr.find(
      (e): e is Record<string, unknown> =>
        Boolean(e && typeof e === 'object' && (e as Record<string, unknown>).episodeNumber === episodeNumber)
    );
    if (typeof epObj?.streamUrl === 'string' && epObj.streamUrl.trim()) {
      candidateUrls.push({ url: epObj.streamUrl });
    }
  }

  for (const candidate of candidateUrls) {
    const safeUrl = isSafeDownloadHttpUrlServer(candidate.url);
    if (!safeUrl) continue;
    const classified = classifyPlaybackLink(safeUrl);
    if (classified.providerKey === 'google_drive') {
      const driveId = classified.externalFileId || extractGoogleDriveInfo(safeUrl).fileId;
      if (driveId && /^[a-zA-Z0-9_-]{10,128}$/.test(driveId)) {
        return {
          httpStatus: 200,
          payload: {
            ok: true,
            allowed: true,
            supported: true,
            method: 'google_drive',
            downloadUrl: `https://drive.usercontent.google.com/download?id=${encodeURIComponent(driveId)}&export=download&confirm=t`,
            filename: buildDownloadFilenameServer(title, contentType, releaseYear, episodeNumber, 'mp4'),
            providerName: 'Google Drive',
            qualityLabel: candidate.label
          }
        };
      }
    }
    if (classified.valid && classified.mode === 'direct' && DIRECT_DL_TYPES.has(classified.type)) {
      return {
        httpStatus: 200,
        payload: {
          ok: true,
          allowed: true,
          supported: true,
          method: 'direct',
          downloadUrl: safeUrl,
          filename: buildDownloadFilenameServer(title, contentType, releaseYear, episodeNumber, classified.type, safeUrl),
          providerName: classified.providerName || 'Direct File',
          qualityLabel: candidate.label
        }
      };
    }
  }

  return {
    httpStatus: 200,
    payload: {
      ok: true,
      allowed: true,
      supported: false,
      method: 'none',
      filename: buildDownloadFilenameServer(title, contentType, releaseYear, episodeNumber, 'mp4'),
      reason: 'Direct file download is not available for this title’s current video source format.'
    }
  };
}

export async function fetchAfterDarkCatalogOnServer(input: {
  includeDrafts?: boolean;
  authHeader: string | null | undefined;
  fbConfig: FirebaseConfigSubset;
}): Promise<{
  httpStatus: number;
  payload: Record<string, unknown>;
}> {
  const { includeDrafts = false, authHeader, fbConfig } = input;
  const userAuth = await verifyUserBearerToken(authHeader, fbConfig);
  if (!userAuth.ok) {
    return {
      httpStatus: 401,
      payload: {
        ok: false,
        error: 'AUTH_REQUIRED',
        code: 'PREMIUM_REQUIRED',
        message: 'Sign in with CINEVERSE PREMIUM ACCESS to open After Dark 18+.'
      }
    };
  }

  const [membership, isAdmin] = await Promise.all([
    resolveEffectiveMembershipOnServer(userAuth.uid, userAuth.token, fbConfig),
    checkUserIsAdminOnServer(userAuth, fbConfig)
  ]);

  if (!isAdmin && !membership.hasAfterDarkAccess) {
    return {
      httpStatus: 403,
      payload: {
        ok: false,
        error: 'PREMIUM_REQUIRED',
        code: 'PREMIUM_REQUIRED',
        status: membership.status,
        message:
          membership.status === 'expired'
            ? 'Your CINEVERSE PREMIUM ACCESS has expired. Renew to unlock After Dark 18+.'
            : membership.status === 'revoked'
              ? 'Your CINEVERSE PREMIUM ACCESS has been revoked.'
              : 'CINEVERSE PREMIUM ACCESS (PKR 1,500 / 30 Days) is required to access After Dark 18+.'
      }
    };
  }

  if (!fbConfig.projectId) {
    return {
      httpStatus: 503,
      payload: {
        ok: false,
        error: 'CONFIG_UNAVAILABLE',
        message: 'Firestore configuration is unavailable.'
      }
    };
  }

  const dbId = fbConfig.firestoreDatabaseId || DEFAULT_DB_ID;
  const runQueryUrl = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
    fbConfig.projectId
  )}/databases/${encodeURIComponent(dbId)}/documents:runQuery`;

  const requirePublishedFilter = !isAdmin || !includeDrafts;
  const structuredQuery: Record<string, unknown> = {
    from: [{ collectionId: 'afterDarkContent' }],
    limit: 200
  };
  // Firestore rules are NOT filters: non-admin allow list strictly requires
  // resource.data.status == 'published', so the query must include this filter.
  if (requirePublishedFilter) {
    structuredQuery.where = {
      fieldFilter: {
        field: { fieldPath: 'status' },
        op: 'EQUAL',
        value: { stringValue: 'published' }
      }
    };
  }

  try {
    const resp = await fetch(runQueryUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${userAuth.token}`
      },
      body: JSON.stringify({ structuredQuery }),
      signal: AbortSignal.timeout(8000)
    });

    if (!resp.ok) {
      const errText = await resp.text().catch(() => '');
      let firestoreStatus = '';
      let firestoreMessage = '';
      try {
        const parsedErr = JSON.parse(errText) as
          | { error?: { status?: string; message?: string } }
          | Array<{ error?: { status?: string; message?: string } }>;
        const errObj = Array.isArray(parsedErr) ? parsedErr[0]?.error : parsedErr?.error;
        if (errObj) {
          firestoreStatus = typeof errObj.status === 'string' ? errObj.status : '';
          firestoreMessage = typeof errObj.message === 'string' ? errObj.message : '';
        }
      } catch {
        firestoreMessage = errText.slice(0, 240);
      }

      console.error('[after-dark/catalog] Firestore runQuery failed:', {
        uid: userAuth.uid,
        isAdmin,
        tier: membership.tier,
        membershipStatus: membership.status,
        hasAfterDarkAccess: membership.hasAfterDarkAccess,
        filterPublished: requirePublishedFilter,
        httpStatus: resp.status,
        firestoreStatus: firestoreStatus || 'UNKNOWN',
        firestoreMessage: firestoreMessage || 'No details returned.'
      });

      const isPermissionDenied = resp.status === 403 || firestoreStatus === 'PERMISSION_DENIED';
      return {
        httpStatus: isPermissionDenied ? 403 : 502,
        payload: {
          ok: false,
          error: isPermissionDenied ? 'CATALOG_FORBIDDEN' : 'CATALOG_UNAVAILABLE',
          code: isPermissionDenied ? 'CATALOG_FORBIDDEN' : 'CATALOG_UNAVAILABLE',
          message: isPermissionDenied
            ? 'Your membership is verified, but the After Dark 18+ catalog query was denied by database permissions. Please retry or contact support.'
            : 'After Dark 18+ catalog is temporarily unavailable. Please retry in a moment.'
        }
      };
    }

    const rows = (await resp.json()) as Array<{
      document?: { name?: string; fields?: Record<string, Record<string, unknown>> };
    }>;

    const items: AfterDarkItem[] = [];
    for (const row of Array.isArray(rows) ? rows : []) {
      if (!row.document) continue;
      const docId = extractDocIdFromName(row.document.name);
      const parsed = parseFirestoreDocument(row.document);
      if (!docId || !parsed) continue;
      const status = parsed.status === 'draft' ? 'draft' : 'published';
      if (!isAdmin || !includeDrafts) {
        if (status !== 'published') continue;
      }
      const videoSourceType: 'hls' | 'embed' | 'mp4' =
        parsed.videoSourceType === 'hls'
          ? 'hls'
          : parsed.videoSourceType === 'embed' || parsed.videoSourceType === 'external'
            ? 'embed'
            : 'mp4';

      items.push({
        id: docId,
        title: typeof parsed.title === 'string' ? parsed.title : 'Untitled',
        poster: typeof parsed.poster === 'string' ? parsed.poster : '',
        thumbnailUrl: typeof parsed.thumbnailUrl === 'string' ? parsed.thumbnailUrl : (typeof parsed.poster === 'string' ? parsed.poster : ''),
        originalFileHostUrl: typeof parsed.originalFileHostUrl === 'string' ? parsed.originalFileHostUrl : '',
        convertedEmbedUrl: typeof parsed.convertedEmbedUrl === 'string' ? parsed.convertedEmbedUrl : (typeof parsed.videoUrl === 'string' ? parsed.videoUrl : ''),
        releaseYear: typeof parsed.releaseYear === 'number' ? parsed.releaseYear : new Date().getFullYear(),
        genre: Array.isArray(parsed.genre)
          ? parsed.genre.filter((g): g is string => typeof g === 'string')
          : [],
        country: typeof parsed.country === 'string' ? parsed.country : 'International',
        language: typeof parsed.language === 'string' ? parsed.language : 'English',
        rating: '18+',
        duration: typeof parsed.duration === 'string' ? parsed.duration : '90 min',
        description: typeof parsed.description === 'string' ? parsed.description : '',
        videoSourceType,
        videoUrl: typeof parsed.videoUrl === 'string' ? parsed.videoUrl : '',
        featured: parsed.featured === true,
        status,
        createdAt: typeof parsed.createdAt === 'string' ? parsed.createdAt : new Date().toISOString(),
        updatedAt: typeof parsed.updatedAt === 'string' ? parsed.updatedAt : new Date().toISOString()
      });
    }

    items.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

    return {
      httpStatus: 200,
      payload: {
        ok: true,
        items
      }
    };
  } catch (err) {
    console.error('[after-dark/catalog] Network/exception error:', {
      uid: userAuth.uid,
      isAdmin,
      tier: membership.tier,
      membershipStatus: membership.status,
      hasAfterDarkAccess: membership.hasAfterDarkAccess,
      error: err instanceof Error ? err.message : String(err)
    });
    return {
      httpStatus: 502,
      payload: {
        ok: false,
        error: 'NETWORK_ERROR',
        code: 'NETWORK_ERROR',
        message: 'Network error loading After Dark 18+ catalog. Please retry.'
      }
    };
  }
}

