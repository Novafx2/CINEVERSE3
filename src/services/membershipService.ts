import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch
} from 'firebase/firestore';
import { auth, db } from '../lib/firebase';
import type {
  AccessCheckRequest,
  AccessCheckResult,
  BasicBadgeStyle,
  ContentAccessTier,
  ContentMonetizationConfig,
  DevTestTierChoice,
  DownloadAccessCheckResult,
  DownloadAccessMode,
  EffectiveMembershipState,
  MegaUnlockConfig,
  MembershipConfig,
  MembershipEntitlement,
  MembershipPaymentRecord,
  MembershipPaymentStatus,
  PublicMemberBadgeRecord,
  QualityAccessRule,
  SubscriptionPlan,
  UserContentGrant,
  WatchAccessCheckRequest,
  WatchAccessCheckResult
} from '../types/membership';
import type { MovieItem, QualitySource, StreamingConfig } from '../types/movie';
import {
  DEFAULT_CONTENT_MONETIZATION,
  DEFAULT_MEGA_UNLOCK_CONFIG,
  DEFAULT_MEMBERSHIP_CONFIG,
  DEFAULT_PREMIUM_PLAN_NAME,
  FREE_MEMBERSHIP_STATE,
  buildDefaultSubscriptionPlans,
  evaluateEffectiveMembership,
  hasAnyQualityOrEpisodeRestrictions,
  normalizeContentMonetization,
  normalizeMegaUnlockConfig,
  normalizeMembershipConfig,
  normalizeMembershipStatus,
  normalizePlanCurrency,
  normalizePremiumPlanName,
  normalizeQualityKey,
  normalizeSubscriptionPlansConfig,
  normalizeUserContentGrant,
  redactStreamingConfigForAccess,
  resolveContentMonetizationTier,
  resolveQualityRuleTier
} from '../utils/membershipPermissions';
import {
  executeBulkAccessAssignment,
  type BulkAccessTargetMode,
  type BulkAssignmentResult
} from '../utils/bulkContentMonetization';

const MEMBERSHIP_CONFIG_DOC = () => doc(db, 'membershipConfig', 'global');
const CONTENT_MONETIZATION_DOC = () => doc(db, 'membershipConfig', 'monetization');
const PLANS_CONFIG_DOC = () => doc(db, 'membershipConfig', 'plans');
const MEGA_UNLOCK_DOC = () => doc(db, 'membershipConfig', 'megaUnlock');
const PUBLIC_BADGES_COL = () => collection(db, 'publicMemberBadges');
const MEMBERSHIPS_COL = () => collection(db, 'memberships');
const PAYMENTS_COL = () => collection(db, 'membershipPayments');
const USER_CONTENT_GRANTS_COL = () => collection(db, 'userContentGrants');

function sanitizeForFirestore<T>(value: T): T {
  if (Array.isArray(value)) {
    return value
      .filter((item) => item !== undefined)
      .map((item) => sanitizeForFirestore(item)) as unknown as T;
  }
  if (value && typeof value === 'object') {
    const proto = Object.getPrototypeOf(value);
    if (proto !== Object.prototype && proto !== null) {
      return value;
    }
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (v === undefined) continue;
      out[k] = sanitizeForFirestore(v);
    }
    return out as T;
  }
  return value;
}

function parseEffectiveMembershipPayload(raw: unknown): EffectiveMembershipState {
  const m = raw && typeof raw === 'object' ? (raw as Partial<EffectiveMembershipState>) : {};
  const status = normalizeMembershipStatus(m.status);
  const tier = m.tier === 'standard' ? 'standard' : m.tier === 'premium' ? 'premium' : m.tier === 'basic' ? 'basic' : 'free';
  const tierLevel = m.tierLevel === 'standard' ? 'standard' : m.tierLevel === 'premium' ? 'premium' : tier === 'free' ? 'free' : 'premium';
  const isStandard = tier === 'standard' || tierLevel === 'standard';
  const isUniversalPremium = tier === 'premium' || tierLevel === 'premium' || tier === 'basic';
  const isActiveEntitled =
    (tier === 'basic' || isStandard || isUniversalPremium) &&
    (status === 'active' || status === 'cancelled') &&
    m.isBasic !== false;
  return {
    tier,
    tierLevel,
    status,
    isBasic: isActiveEntitled,
    isStandard,
    isUniversalPremium,
    hasDownloadAccess: typeof m.hasDownloadAccess === 'boolean' ? m.hasDownloadAccess : isActiveEntitled && isUniversalPremium,
    hasAfterDarkAccess: typeof m.hasAfterDarkAccess === 'boolean' ? m.hasAfterDarkAccess : isActiveEntitled && isUniversalPremium,
    isCancelled: m.isCancelled === true || status === 'cancelled',
    isExpired: m.isExpired === true || status === 'expired',
    planId: typeof m.planId === 'string' ? m.planId : isStandard ? 'standard_monthly' : tier === 'free' ? 'free_browsing' : 'premium_monthly',
    planName: typeof m.planName === 'string' ? m.planName : null,
    startedAt: typeof m.startedAt === 'string' ? m.startedAt : null,
    expiresAt: typeof m.expiresAt === 'string' ? m.expiresAt : null,
    autoRenew: m.autoRenew === true,
    renewalInfo:
      typeof m.renewalInfo === 'string' && m.renewalInfo.trim()
        ? m.renewalInfo
        : FREE_MEMBERSHIP_STATE.renewalInfo,
    source:
      m.source === 'payment_verified' || m.source === 'admin_grant' || m.source === 'dev_test'
        ? m.source
        : 'admin_grant',
    verifiedByServer: m.verifiedByServer === true,
    devTestOverrideActive: m.devTestOverrideActive === true
  };
}

export function subscribeMembershipConfig(
  onUpdate: (config: MembershipConfig) => void
): () => void {
  return onSnapshot(
    MEMBERSHIP_CONFIG_DOC(),
    (snapshot) => {
      if (!snapshot.exists()) {
        onUpdate(DEFAULT_MEMBERSHIP_CONFIG);
        return;
      }
      onUpdate(normalizeMembershipConfig(snapshot.data()));
    },
    () => {
      onUpdate(DEFAULT_MEMBERSHIP_CONFIG);
    }
  );
}

export function subscribeSubscriptionPlans(
  legacyConfig: MembershipConfig,
  onUpdate: (plans: SubscriptionPlan[]) => void
): () => void {
  return onSnapshot(
    PLANS_CONFIG_DOC(),
    (snapshot) => {
      if (!snapshot.exists()) {
        onUpdate(buildDefaultSubscriptionPlans(legacyConfig));
        return;
      }
      onUpdate(normalizeSubscriptionPlansConfig(snapshot.data(), legacyConfig).plans);
    },
    () => {
      onUpdate(buildDefaultSubscriptionPlans(legacyConfig));
    }
  );
}

export async function fetchSubscriptionPlans(
  legacyConfig: MembershipConfig = DEFAULT_MEMBERSHIP_CONFIG
): Promise<SubscriptionPlan[]> {
  try {
    const snap = await getDoc(PLANS_CONFIG_DOC());
    if (!snap.exists()) return buildDefaultSubscriptionPlans(legacyConfig);
    return normalizeSubscriptionPlansConfig(snap.data(), legacyConfig).plans;
  } catch {
    return buildDefaultSubscriptionPlans(legacyConfig);
  }
}

/**
 * Admin-only save for dynamic subscription plans.
 * Also syncs primary plan (`premium_monthly` or first active featured plan) back to `membershipConfig/global`
 * so legacy listeners and badge labels stay unified. Never deletes subscriber entitlement documents.
 */
export async function saveSubscriptionPlans(
  plans: SubscriptionPlan[],
  currentGlobalConfig: MembershipConfig
): Promise<SubscriptionPlan[]> {
  const normalized = normalizeSubscriptionPlansConfig({ plans }, currentGlobalConfig).plans;
  await setDoc(PLANS_CONFIG_DOC(), {
    id: 'plans',
    plans: normalized,
    updatedAt: serverTimestamp()
  });

  const primary =
    normalized.find((p) => p.id === 'premium_monthly') ||
    normalized.find((p) => !p.archived && p.enabled) ||
    normalized[0];

  if (primary) {
    await saveMembershipConfig({
      ...currentGlobalConfig,
      premiumPlanName: primary.name,
      basicPlanEnabled: primary.enabled && !primary.archived,
      basicPlanPrice: primary.price,
      basicPlanCurrency: primary.currency,
      basicPlanDurationDays: primary.durationDays,
      basicPlanAvailability: primary.availability,
      basicPlanBenefits: primary.benefits,
      basicWatchlistLimit: Math.max(currentGlobalConfig.freeWatchlistLimit, primary.watchlistLimit)
    });
  }

  return normalized;
}

export function subscribeMegaUnlockConfig(
  onUpdate: (mega: MegaUnlockConfig) => void
): () => void {
  return onSnapshot(
    MEGA_UNLOCK_DOC(),
    (snapshot) => {
      if (!snapshot.exists()) {
        onUpdate(DEFAULT_MEGA_UNLOCK_CONFIG);
        return;
      }
      onUpdate(normalizeMegaUnlockConfig(snapshot.data()));
    },
    () => {
      onUpdate(DEFAULT_MEGA_UNLOCK_CONFIG);
    }
  );
}

export async function fetchMegaUnlockConfig(): Promise<MegaUnlockConfig> {
  try {
    const snapshot = await getDoc(MEGA_UNLOCK_DOC());
    if (!snapshot.exists()) return DEFAULT_MEGA_UNLOCK_CONFIG;
    return normalizeMegaUnlockConfig(snapshot.data());
  } catch {
    return DEFAULT_MEGA_UNLOCK_CONFIG;
  }
}

export async function saveMegaUnlockConfig(config: MegaUnlockConfig): Promise<MegaUnlockConfig> {
  const normalized = normalizeMegaUnlockConfig(config);
  await setDoc(MEGA_UNLOCK_DOC(), {
    id: 'megaUnlock',
    enabled: normalized.enabled,
    label: normalized.label,
    description: normalized.description,
    qualities: normalized.qualities,
    movieIds: normalized.movieIds,
    seriesIds: normalized.seriesIds,
    episodeKeys: normalized.episodeKeys,
    autoIncludedPlanIds: normalized.autoIncludedPlanIds,
    updatedAt: serverTimestamp()
  });
  return normalized;
}

/**
 * Subscribes to the signed-in user's own active/historical individual content grants.
 */
export function subscribeUserContentGrantsForUser(
  userId: string,
  onUpdate: (grants: UserContentGrant[]) => void
): () => void {
  const q = query(USER_CONTENT_GRANTS_COL(), where('userId', '==', userId), limit(100));
  return onSnapshot(
    q,
    (snapshot) => {
      const grants: UserContentGrant[] = [];
      snapshot.forEach((docSnap) => {
        const parsed = normalizeUserContentGrant(docSnap.id, docSnap.data());
        if (parsed) grants.push(parsed);
      });
      grants.sort((a, b) => (b.grantedAt || '').localeCompare(a.grantedAt || ''));
      onUpdate(grants);
    },
    () => {
      onUpdate([]);
    }
  );
}

export async function listAllUserContentGrantsAdmin(): Promise<UserContentGrant[]> {
  try {
    const snapshot = await getDocs(query(USER_CONTENT_GRANTS_COL(), limit(250)));
    const rows: UserContentGrant[] = [];
    snapshot.forEach((docSnap) => {
      const parsed = normalizeUserContentGrant(docSnap.id, docSnap.data());
      if (parsed) rows.push(parsed);
    });
    return rows.sort((a, b) => (b.grantedAt || '').localeCompare(a.grantedAt || ''));
  } catch {
    return [];
  }
}

export interface GrantContentAccessInput {
  userId: string;
  userEmail: string;
  userName: string;
  targetKind: 'movie' | 'series' | 'episode' | 'mega_unlock';
  contentId: string;
  contentTitle: string;
  seasonNumber?: number | null;
  episodeNumber?: number | null;
  qualities: string[];
  permanent: boolean;
  expiresAt?: string | null;
  reason?: string;
}

export async function grantUserContentAccessViaServer(
  input: GrantContentAccessInput,
  idToken: string
): Promise<{ ok: true; grant: UserContentGrant } | { ok: false; message: string }> {
  try {
    const resp = await fetch('/api/membership/admin/grants', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${idToken}`
      },
      body: JSON.stringify(input),
      cache: 'no-store'
    });
    const json = (await resp.json().catch(() => ({}))) as {
      ok?: boolean;
      grant?: UserContentGrant;
      message?: string;
    };
    if (!resp.ok || !json.ok || !json.grant) {
      return {
        ok: false,
        message: json.message || 'Unable to grant user content access.'
      };
    }
    return { ok: true, grant: json.grant };
  } catch {
    return {
      ok: false,
      message: 'Network error while saving individual user grant.'
    };
  }
}

export async function revokeUserContentGrantViaServer(
  grantId: string,
  idToken: string
): Promise<{ ok: true } | { ok: false; message: string }> {
  try {
    const resp = await fetch(`/api/membership/admin/grants/${encodeURIComponent(grantId)}/revoke`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${idToken}`
      },
      cache: 'no-store'
    });
    const json = (await resp.json().catch(() => ({}))) as { ok?: boolean; message?: string };
    if (!resp.ok || !json.ok) {
      return {
        ok: false,
        message: json.message || 'Unable to revoke content access grant.'
      };
    }
    return { ok: true };
  } catch {
    return {
      ok: false,
      message: 'Network error while revoking content access grant.'
    };
  }
}

export function subscribePublicMemberBadges(
  onUpdate: (badges: Record<string, PublicMemberBadgeRecord>) => void
): () => void {
  return onSnapshot(
    PUBLIC_BADGES_COL(),
    (snapshot) => {
      const map: Record<string, PublicMemberBadgeRecord> = {};
      snapshot.forEach((docSnap) => {
        const data = docSnap.data();
        const status = normalizeMembershipStatus(data.status);
        const tier = data.tier === 'standard' ? 'standard' : data.tier === 'premium' ? 'premium' : data.tier === 'basic' ? 'basic' : 'free';
        map[docSnap.id] = {
          userId: docSnap.id,
          tier,
          status,
          planId: typeof data.planId === 'string' ? data.planId : null,
          expiresAt: typeof data.expiresAt === 'string' ? data.expiresAt : null,
          badgeStyle: (typeof data.badgeStyle === 'string' ? data.badgeStyle : tier === 'standard' ? 'gold_standard' : tier === 'premium' ? 'diamond_premium' : 'minimal_pill') as BasicBadgeStyle,
          badgeGlow: data.badgeGlow !== false,
          badgeLabel: typeof data.badgeLabel === 'string' ? data.badgeLabel : tier === 'standard' ? 'STANDARD' : tier === 'premium' ? 'PREMIUM' : 'FREE'
        };
      });
      onUpdate(map);
    },
    () => {
      onUpdate({});
    }
  );
}

export async function fetchMembershipConfig(): Promise<MembershipConfig> {
  try {
    const snapshot = await getDoc(MEMBERSHIP_CONFIG_DOC());
    if (!snapshot.exists()) return DEFAULT_MEMBERSHIP_CONFIG;
    return normalizeMembershipConfig(snapshot.data());
  } catch {
    return DEFAULT_MEMBERSHIP_CONFIG;
  }
}

export async function saveMembershipConfig(config: MembershipConfig): Promise<void> {
  const normalized = normalizeMembershipConfig(config);
  await setDoc(MEMBERSHIP_CONFIG_DOC(), {
    id: 'global',
    exclusiveSectionsEnabled: normalized.exclusiveSectionsEnabled,
    exclusiveSections: {
      collections: normalized.exclusiveSections.collections,
      early_trailers: normalized.exclusiveSections.early_trailers,
      world_spotlights: normalized.exclusiveSections.world_spotlights,
      member_lounge: normalized.exclusiveSections.member_lounge
    },
    earlyAccessFeatures: {
      enhanced_member_card: normalized.earlyAccessFeatures.enhanced_member_card,
      smart_watchlist_filters: normalized.earlyAccessFeatures.smart_watchlist_filters,
      beta_discovery_hub: normalized.earlyAccessFeatures.beta_discovery_hub
    },
    freeWatchlistLimit: normalized.freeWatchlistLimit,
    basicWatchlistLimit: normalized.basicWatchlistLimit,
    badgeEnabled: normalized.badgeEnabled,
    badgeStyle: normalized.badgeStyle,
    badgeGlow: normalized.badgeGlow,
    badgeLabel: normalized.badgeLabel,
    basicPlanEnabled: normalized.basicPlanEnabled,
    basicPlanDurationDays: normalized.basicPlanDurationDays,
    basicPlanPrice: normalized.basicPlanPrice,
    basicPlanCurrency: normalized.basicPlanCurrency,
    basicPlanBenefits: normalized.basicPlanBenefits,
    basicPlanAvailability: normalized.basicPlanAvailability,
    premiumPlanName: normalizePremiumPlanName(normalized.premiumPlanName || DEFAULT_PREMIUM_PLAN_NAME),
    updatedAt: serverTimestamp()
  });
}

export function subscribeContentMonetization(
  onUpdate: (monetization: ContentMonetizationConfig) => void
): () => void {
  return onSnapshot(
    CONTENT_MONETIZATION_DOC(),
    (snapshot) => {
      if (!snapshot.exists()) {
        onUpdate(DEFAULT_CONTENT_MONETIZATION);
        return;
      }
      onUpdate(normalizeContentMonetization(snapshot.data()));
    },
    () => {
      onUpdate(DEFAULT_CONTENT_MONETIZATION);
    }
  );
}

export async function fetchContentMonetization(): Promise<ContentMonetizationConfig> {
  try {
    const snapshot = await getDoc(CONTENT_MONETIZATION_DOC());
    if (!snapshot.exists()) return DEFAULT_CONTENT_MONETIZATION;
    return normalizeContentMonetization(snapshot.data());
  } catch {
    return DEFAULT_CONTENT_MONETIZATION;
  }
}

export async function saveContentMonetization(
  monetization: ContentMonetizationConfig
): Promise<void> {
  const normalized = normalizeContentMonetization(monetization);
  await setDoc(CONTENT_MONETIZATION_DOC(), {
    id: 'monetization',
    explicitFreeMovies: normalized.explicitFreeMovies || {},
    explicitFreeSeries: normalized.explicitFreeSeries || {},
    standardMovies: normalized.standardMovies || {},
    standardSeries: normalized.standardSeries || {},
    adminOnlyMovies: normalized.adminOnlyMovies || {},
    adminOnlySeries: normalized.adminOnlySeries || {},
    premiumMovies: normalized.premiumMovies,
    premiumSeries: normalized.premiumSeries,
    episodeOverrides: normalized.episodeOverrides,
    premiumCategories: normalized.premiumCategories,
    moviePlanAccess: normalized.moviePlanAccess,
    seriesPlanAccess: normalized.seriesPlanAccess,
    episodePlanAccess: normalized.episodePlanAccess,
    categoryPlanAccess: normalized.categoryPlanAccess,
    sectionPlanAccess: normalized.sectionPlanAccess,
    movieQualityRules: normalized.movieQualityRules,
    episodeQualityRules: normalized.episodeQualityRules,
    movieDownloadRules: normalized.movieDownloadRules || {},
    seriesDownloadRules: normalized.seriesDownloadRules || {},
    episodeDownloadRules: normalized.episodeDownloadRules || {},
    defaultNewContentAccess: normalized.defaultNewContentAccess || 'standard',
    defaultNewContentDownload: normalized.defaultNewContentDownload || 'disabled',
    megaUnlockMovies: normalized.megaUnlockMovies || {},
    megaUnlockSeries: normalized.megaUnlockSeries || {},
    megaUnlockEpisodes: normalized.megaUnlockEpisodes || {},
    movieAdSettings: normalized.movieAdSettings,
    globalAdsEnabled: normalized.globalAdsEnabled,
    updatedAt: serverTimestamp()
  });
}

export async function syncMovieAccessTierMirror(
  movieId: string,
  accessTier: ContentAccessTier,
  hasQualityLocks?: boolean
): Promise<void> {
  try {
    const patch: Record<string, unknown> = { accessTier };
    if (typeof hasQualityLocks === 'boolean') {
      patch.hasQualityLocks = hasQualityLocks;
    }
    await updateDoc(doc(db, 'movies', movieId), patch);
  } catch {
    // Non-fatal if doc doesn't exist in Firestore (e.g., draft/sample)
  }
}

/**
 * Syncs `publicStreamingConfigs/{movieId}` containing ONLY free/unlocked stream URLs
 * whenever an Admin saves streaming links or monetization/quality rules.
 * Ensures protected quality or episode URLs are stripped at database level for unprivileged clients.
 */
export async function syncPublicStreamingConfigRedacted(
  movie: Pick<MovieItem, 'id' | 'type' | 'genres' | 'accessTier'>,
  fullConfig: StreamingConfig | null,
  monetization: ContentMonetizationConfig,
  megaUnlock: MegaUnlockConfig = DEFAULT_MEGA_UNLOCK_CONFIG
): Promise<void> {
  try {
    const resolvedTier = resolveContentMonetizationTier(movie, monetization, megaUnlock);
    const restricted =
      hasAnyQualityOrEpisodeRestrictions(movie.id, monetization) ||
      (resolvedTier !== 'free' && resolvedTier !== 'unconfigured');

    if (resolvedTier !== 'unconfigured') {
      await syncMovieAccessTierMirror(movie.id, resolvedTier, restricted);
    }

    if (!fullConfig) return;

    const redacted = redactStreamingConfigForAccess({
      config: fullConfig,
      movieId: movie.id,
      contentType: movie.type,
      genres: movie.genres,
      movieAccessTierMirror: movie.accessTier,
      monetization,
      membership: FREE_MEMBERSHIP_STATE,
      megaUnlock,
      userGrants: []
    });

    if (redacted.config) {
      await setDoc(doc(db, 'publicStreamingConfigs', movie.id), sanitizeForFirestore(redacted.config), { merge: false });
    }
  } catch {
    // Non-fatal mirror sync
  }
}

enum FirestoreOperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write'
}

interface FirestoreErrorDiagnostic {
  error: string;
  operationType: FirestoreOperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: Array<{ providerId?: string | null; email?: string | null }>;
  };
}

function throwStructuredFirestoreError(
  error: unknown,
  operationType: FirestoreOperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorDiagnostic = {
    error: error instanceof Error ? error.message : String(error),
    operationType,
    path,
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
    }
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

function formatReadableFirestoreError(err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err || 'Firestore write failed.');
  if (raw.startsWith('{') && raw.includes('"operationType"')) {
    try {
      const parsed = JSON.parse(raw) as Partial<FirestoreErrorDiagnostic>;
      if (parsed.error) {
        if (parsed.error.toLowerCase().includes('permission')) {
          return `Missing or insufficient permissions updating ${parsed.path || 'Firestore document'}. Verify your Admin session and try again.`;
        }
        return `${parsed.error}${parsed.path ? ` (${parsed.path})` : ''}`;
      }
    } catch {
      // Fallback below
    }
  }
  return raw;
}

export async function bulkAssignContentAccessTier(input: {
  selectedItems: ReadonlyArray<MovieItem>;
  targetMode: BulkAccessTargetMode;
  downloadMode: DownloadAccessMode | 'keep';
  monetization: ContentMonetizationConfig;
  megaUnlock: MegaUnlockConfig;
  streamingCache?: Record<string, StreamingConfig | null | undefined>;
  activePlans?: ReadonlyArray<SubscriptionPlan>;
}): Promise<BulkAssignmentResult> {
  return executeBulkAccessAssignment({
    ...input,
    deps: {
      saveMonetization: async (config) => {
        try {
          await saveContentMonetization(config);
        } catch (err) {
          throwStructuredFirestoreError(err, FirestoreOperationType.WRITE, 'membershipConfig/monetization');
        }
      },
      saveMegaUnlock: async (config) => {
        try {
          return await saveMegaUnlockConfig(config);
        } catch (err) {
          throwStructuredFirestoreError(err, FirestoreOperationType.WRITE, 'membershipConfig/megaUnlock');
        }
      },
      getStreamingConfig: async (movieId) => {
        try {
          const snap = await getDoc(doc(db, 'streamingConfigs', movieId));
          return snap.exists() ? (snap.data() as StreamingConfig) : null;
        } catch {
          return null;
        }
      },
      updateMovieMirror: async (movieId, patch) => {
        try {
          await updateDoc(doc(db, 'movies', movieId), {
            accessTier: patch.accessTier,
            hasQualityLocks: patch.hasQualityLocks
          });
        } catch (err) {
          throwStructuredFirestoreError(err, FirestoreOperationType.UPDATE, `movies/${movieId}`);
        }
      },
      savePublicStreamingConfig: async (movieId, redactedConfig) => {
        try {
          await setDoc(doc(db, 'publicStreamingConfigs', movieId), sanitizeForFirestore(redactedConfig), { merge: false });
        } catch (err) {
          throwStructuredFirestoreError(err, FirestoreOperationType.WRITE, `publicStreamingConfigs/${movieId}`);
        }
      },
      formatError: (err) => formatReadableFirestoreError(err)
    }
  });
}

export interface AiMovieClassificationClientInput {
  id: string;
  title: string;
  type: 'movie' | 'tv';
  releaseYear?: number | null;
  genres?: string[];
  synopsis?: string;
  language?: string | null;
  originalLanguage?: string | null;
  imdbRating?: number | null;
  popularity?: number | null;
  director?: string | null;
  cast?: string[];
  contentFormat?: string | null;
  filmIndustry?: string | null;
  countryOfOrigin?: string | null;
  verifiedQualities?: string[];
  qualityStatus?: 'verified' | 'unknown' | 'missing';
}

export interface AiMovieClassificationClientResult {
  movieId: string;
  title: string;
  suggestedTier: 'free' | 'standard' | 'premium' | 'unconfigured';
  reason: string;
  confidence: 'high' | 'medium' | 'low';
  suggestedMaxQuality: '360p' | '480p' | '720p' | '1080p' | 'unknown';
  downloadRecommended: boolean;
  needsReview: boolean;
}

export async function classifyMoviesViaServer(
  items: AiMovieClassificationClientInput[],
  idToken: string
): Promise<
  | { ok: true; model: string; results: AiMovieClassificationClientResult[] }
  | { ok: false; message: string; status?: number }
> {
  try {
    const resp = await fetch('/api/membership/admin/ai-classify-movies', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${idToken}`
      },
      body: JSON.stringify({ items }),
      cache: 'no-store'
    });
    const json = (await resp.json().catch(() => ({}))) as {
      ok?: boolean;
      model?: string;
      results?: AiMovieClassificationClientResult[];
      message?: string;
    };
    if (!resp.ok || !json.ok || !Array.isArray(json.results)) {
      return {
        ok: false,
        status: resp.status,
        message: json.message || `AI classification request failed (${resp.status}).`
      };
    }
    return {
      ok: true,
      model: json.model || 'gemini-helium',
      results: json.results
    };
  } catch (err) {
    return {
      ok: false,
      message: err instanceof Error ? err.message : 'Network error calling AI classification endpoint.'
    };
  }
}

export interface PerItemClassificationAssignment {
  item: MovieItem;
  targetTier: 'free' | 'standard' | 'premium' | 'unconfigured';
  downloadMode: DownloadAccessMode;
  hasQualityLocks: boolean;
}

export interface VerifiedClassificationApplyResult {
  ok: boolean;
  configSaved: boolean;
  totalRequested: number;
  verifiedUpdatedIds: string[];
  skippedIds: string[];
  failedItems: Array<{ id: string; title: string; error: string; stage: 'config' | 'update' | 'verify_readback' }>;
  nextMonetization: ContentMonetizationConfig;
  nextMegaUnlock: MegaUnlockConfig;
  countsByTier: {
    free: number;
    standard: number;
    premium: number;
    unconfigured: number;
  };
  downloadsEnabledCount: number;
  downloadsDisabledCount: number;
}

/**
 * Safely applies per-movie AI-approved classifications & download rules to Firestore:
 * 1. Updates `membershipConfig/monetization` (and clears Mega Unlock collisions if moved to free/standard/premium).
 * 2. Performs targeted `updateDoc` on ONLY `accessTier` and `hasQualityLocks` for each selected movie (preserving all unrelated fields, posters, and watch links).
 * 3. Reads back each updated `movies/{id}` document from Firestore to verify persisted `accessTier` before counting it as verified.
 * 4. Isolates per-item errors so failed updates can be retried cleanly.
 */
export async function applyPerItemClassificationsWithVerification(input: {
  assignments: ReadonlyArray<PerItemClassificationAssignment>;
  monetization: ContentMonetizationConfig;
  megaUnlock: MegaUnlockConfig;
  streamingCache?: Record<string, StreamingConfig | null | undefined>;
  onProgress?: (progress: { completed: number; total: number; phase: 'config' | 'writing' | 'verifying' }) => void;
}): Promise<VerifiedClassificationApplyResult> {
  const { assignments, monetization, megaUnlock, streamingCache = {}, onProgress } = input;

  // Deduplicate by item.id
  const uniqueMap = new Map<string, PerItemClassificationAssignment>();
  for (const a of assignments) {
    uniqueMap.set(a.item.id, a);
  }
  const unique = Array.from(uniqueMap.values());

  const skippedIds: string[] = [];
  const toApply: PerItemClassificationAssignment[] = [];
  for (const a of unique) {
    if (a.targetTier === 'unconfigured') {
      skippedIds.push(a.item.id);
    } else {
      toApply.push(a);
    }
  }

  const countsByTier = { free: 0, standard: 0, premium: 0, unconfigured: skippedIds.length };
  let downloadsEnabledCount = 0;
  let downloadsDisabledCount = 0;

  if (toApply.length === 0) {
    return {
      ok: true,
      configSaved: false,
      totalRequested: unique.length,
      verifiedUpdatedIds: [],
      skippedIds,
      failedItems: [],
      nextMonetization: monetization,
      nextMegaUnlock: megaUnlock,
      countsByTier,
      downloadsEnabledCount: 0,
      downloadsDisabledCount: 0
    };
  }

  let nextMon = monetization;
  let nextMega = megaUnlock;

  for (const entry of toApply) {
    const isMovie = entry.item.type === 'movie';
    const explicitFree = { ...(isMovie ? nextMon.explicitFreeMovies : nextMon.explicitFreeSeries) };
    const standardMap = { ...(isMovie ? nextMon.standardMovies : nextMon.standardSeries) };
    const premiumMap = { ...(isMovie ? nextMon.premiumMovies : nextMon.premiumSeries) };
    const adminOnlyMap = { ...(isMovie ? nextMon.adminOnlyMovies : nextMon.adminOnlySeries) };
    const planAccessMap = { ...(isMovie ? nextMon.moviePlanAccess : nextMon.seriesPlanAccess) };
    const megaMap = { ...(isMovie ? nextMon.megaUnlockMovies : nextMon.megaUnlockSeries) };
    const dlMap = { ...(isMovie ? nextMon.movieDownloadRules : nextMon.seriesDownloadRules) };

    delete explicitFree[entry.item.id];
    delete standardMap[entry.item.id];
    delete premiumMap[entry.item.id];
    delete adminOnlyMap[entry.item.id];
    delete planAccessMap[entry.item.id];
    delete megaMap[entry.item.id];

    if (entry.targetTier === 'free') {
      explicitFree[entry.item.id] = true;
    } else if (entry.targetTier === 'standard') {
      standardMap[entry.item.id] = true;
    } else if (entry.targetTier === 'premium') {
      premiumMap[entry.item.id] = true;
    }

    dlMap[entry.item.id] = entry.downloadMode;

    nextMon = normalizeContentMonetization(
      isMovie
        ? {
            ...nextMon,
            explicitFreeMovies: explicitFree,
            standardMovies: standardMap,
            premiumMovies: premiumMap,
            adminOnlyMovies: adminOnlyMap,
            moviePlanAccess: planAccessMap,
            megaUnlockMovies: megaMap,
            movieDownloadRules: dlMap
          }
        : {
            ...nextMon,
            explicitFreeSeries: explicitFree,
            standardSeries: standardMap,
            premiumSeries: premiumMap,
            adminOnlySeries: adminOnlyMap,
            seriesPlanAccess: planAccessMap,
            megaUnlockSeries: megaMap,
            seriesDownloadRules: dlMap
          }
    );

    const hasInGlobalMega = isMovie
      ? nextMega.movieIds.includes(entry.item.id)
      : nextMega.seriesIds.includes(entry.item.id);
    if (hasInGlobalMega) {
      nextMega = normalizeMegaUnlockConfig({
        ...nextMega,
        ...(isMovie
          ? { movieIds: nextMega.movieIds.filter((id) => id !== entry.item.id) }
          : { seriesIds: nextMega.seriesIds.filter((id) => id !== entry.item.id) })
      });
    }
  }

  onProgress?.({ completed: 0, total: toApply.length, phase: 'config' });

  try {
    await saveContentMonetization(nextMon);
    if (nextMega !== megaUnlock) {
      await saveMegaUnlockConfig(nextMega);
    }
  } catch (err) {
    const message = formatReadableFirestoreError(err);
    return {
      ok: false,
      configSaved: false,
      totalRequested: unique.length,
      verifiedUpdatedIds: [],
      skippedIds,
      failedItems: toApply.map((e) => ({
        id: e.item.id,
        title: e.item.title,
        error: message,
        stage: 'config'
      })),
      nextMonetization: monetization,
      nextMegaUnlock: megaUnlock,
      countsByTier,
      downloadsEnabledCount: 0,
      downloadsDisabledCount: 0
    };
  }

  const verifiedUpdatedIds: string[] = [];
  const failedItems: VerifiedClassificationApplyResult['failedItems'] = [];
  let completed = 0;

  // Step 2: Safe chunked non-destructive writes (`updateDoc`) + read-back verification (`getDoc`)
  const BATCH_SIZE = 10;
  for (let i = 0; i < toApply.length; i += BATCH_SIZE) {
    const chunk = toApply.slice(i, i + BATCH_SIZE);
    onProgress?.({ completed, total: toApply.length, phase: 'writing' });

    const writtenChunk: PerItemClassificationAssignment[] = [];
    for (const entry of chunk) {
      try {
        await updateDoc(doc(db, 'movies', entry.item.id), {
          accessTier: entry.targetTier,
          hasQualityLocks: entry.hasQualityLocks
        });

        const streamCfg =
          streamingCache[entry.item.id] !== undefined
            ? streamingCache[entry.item.id]
            : await getDoc(doc(db, 'streamingConfigs', entry.item.id))
                .then((s) => (s.exists() ? (s.data() as StreamingConfig) : null))
                .catch(() => null);

        if (streamCfg) {
          const redacted = redactStreamingConfigForAccess({
            config: streamCfg,
            movieId: entry.item.id,
            contentType: entry.item.type,
            genres: entry.item.genres,
            movieAccessTierMirror: entry.targetTier === 'unconfigured' ? undefined : entry.targetTier,
            monetization: nextMon,
            membership: FREE_MEMBERSHIP_STATE,
            megaUnlock: nextMega,
            userGrants: []
          });
          if (redacted.config) {
            await setDoc(
              doc(db, 'publicStreamingConfigs', entry.item.id),
              sanitizeForFirestore(redacted.config),
              { merge: false }
            );
          }
        }
        writtenChunk.push(entry);
      } catch (err) {
        failedItems.push({
          id: entry.item.id,
          title: entry.item.title,
          error: formatReadableFirestoreError(err),
          stage: 'update'
        });
      }
    }

    onProgress?.({ completed, total: toApply.length, phase: 'verifying' });

    // Read-back verification from Firestore
    for (const entry of writtenChunk) {
      try {
        const snap = await getDoc(doc(db, 'movies', entry.item.id));
        const persistedTier = snap.exists() ? snap.data()?.accessTier : null;
        if (persistedTier === entry.targetTier) {
          verifiedUpdatedIds.push(entry.item.id);
          if (entry.targetTier === 'free') countsByTier.free += 1;
          else if (entry.targetTier === 'standard') countsByTier.standard += 1;
          else if (entry.targetTier === 'premium') countsByTier.premium += 1;
          if (entry.downloadMode === 'disabled') downloadsDisabledCount += 1;
          else downloadsEnabledCount += 1;
        } else {
          failedItems.push({
            id: entry.item.id,
            title: entry.item.title,
            error: `Read-back mismatch: expected "${entry.targetTier}", found "${String(persistedTier)}".`,
            stage: 'verify_readback'
          });
        }
      } catch (err) {
        failedItems.push({
          id: entry.item.id,
          title: entry.item.title,
          error: formatReadableFirestoreError(err),
          stage: 'verify_readback'
        });
      }
      completed += 1;
    }
    onProgress?.({ completed, total: toApply.length, phase: 'verifying' });
  }

  return {
    ok: failedItems.length === 0,
    configSaved: true,
    totalRequested: unique.length,
    verifiedUpdatedIds,
    skippedIds,
    failedItems,
    nextMonetization: nextMon,
    nextMegaUnlock: nextMega,
    countsByTier,
    downloadsEnabledCount,
    downloadsDisabledCount
  };
}

export interface SaveMultiTierMovieConfigInput {
  item: MovieItem;
  qualityRules: Record<string, QualityAccessRule>;
  monetization: ContentMonetizationConfig;
  megaUnlock?: MegaUnlockConfig;
  /** Optional updated verified quality sources to persist to streamingConfigs/{id} */
  updatedQualities?: QualitySource[];
  /** Override base tier explicitly, otherwise derived from lowest enabled quality tier */
  baseTierOverride?: 'free' | 'standard' | 'premium';
  /** Optional download mode for the movie overall (mirrors whether any quality or base allows downloads) */
  movieDownloadMode?: DownloadAccessMode;
}

export interface SaveMultiTierMovieConfigResult {
  ok: boolean;
  movieId: string;
  persistedBaseTier: 'free' | 'standard' | 'premium' | null;
  hasQualityLocks: boolean;
  nextMonetization: ContentMonetizationConfig;
  error?: string;
}

function tierRank(tier: 'free' | 'standard' | 'premium'): number {
  if (tier === 'free') return 0;
  if (tier === 'standard') return 1;
  return 2;
}

/**
 * Persists a movie's multi-tier per-quality configuration safely:
 * 1. Updates `membershipConfig/monetization.movieQualityRules[movieId]` (without storing protected URLs).
 * 2. Computes base `accessTier` as the lowest enabled quality tier (so Free users can open Watch Page to see locked HD qualities).
 * 3. Updates `movies/{movieId}` with ONLY `{ accessTier, hasQualityLocks }`.
 * 4. Syncs redacted `publicStreamingConfigs/{movieId}` when streaming config exists.
 * 5. Reads back `movies/{movieId}` to verify persisted `accessTier`.
 */
export async function saveMultiTierMovieConfig(
  input: SaveMultiTierMovieConfigInput
): Promise<SaveMultiTierMovieConfigResult> {
  const { item, qualityRules, monetization, megaUnlock, updatedQualities, baseTierOverride, movieDownloadMode } = input;
  const normalizedRules: Record<string, QualityAccessRule> = {};
  for (const [rawKey, rule] of Object.entries(qualityRules)) {
    const key = normalizeQualityKey(rawKey);
    if (!key) continue;
    normalizedRules[key] = rule;
  }

  const ruleEntries = Object.values(normalizedRules);
  const enabledRules = ruleEntries.filter((r) => r.enabled !== false);
  let derivedBaseTier: 'free' | 'standard' | 'premium' = 'free';
  if (baseTierOverride) {
    derivedBaseTier = baseTierOverride;
  } else if (enabledRules.length > 0) {
    let lowest: 'free' | 'standard' | 'premium' = 'premium';
    for (const r of enabledRules) {
      const rt = resolveQualityRuleTier(r);
      if (tierRank(rt) < tierRank(lowest)) lowest = rt;
    }
    derivedBaseTier = lowest;
  }

  const hasQualityLocks = ruleEntries.some((r) => r.mode !== 'free' || r.enabled === false || r.downloadEnabled === true || r.manualOverride === true);

  const isMovie = item.type === 'movie';
  const explicitFree = { ...(isMovie ? monetization.explicitFreeMovies : monetization.explicitFreeSeries) };
  const standardMap = { ...(isMovie ? monetization.standardMovies : monetization.standardSeries) };
  const premiumMap = { ...(isMovie ? monetization.premiumMovies : monetization.premiumSeries) };
  const adminOnlyMap = { ...(isMovie ? monetization.adminOnlyMovies : monetization.adminOnlySeries) };
  const planAccessMap = { ...(isMovie ? monetization.moviePlanAccess : monetization.seriesPlanAccess) };
  const megaMap = { ...(isMovie ? monetization.megaUnlockMovies : monetization.megaUnlockSeries) };
  const dlMap = { ...(isMovie ? monetization.movieDownloadRules : monetization.seriesDownloadRules) };

  delete explicitFree[item.id];
  delete standardMap[item.id];
  delete premiumMap[item.id];
  delete adminOnlyMap[item.id];
  delete planAccessMap[item.id];
  delete megaMap[item.id];

  if (derivedBaseTier === 'free') explicitFree[item.id] = true;
  else if (derivedBaseTier === 'standard') standardMap[item.id] = true;
  else premiumMap[item.id] = true;

  if (movieDownloadMode) {
    dlMap[item.id] = movieDownloadMode;
  } else if (ruleEntries.length > 0) {
    const anyDl = enabledRules.some((r) => r.downloadEnabled === true);
    if (!anyDl) {
      dlMap[item.id] = 'disabled';
    } else {
      const lowestDlTier = enabledRules
        .filter((r) => r.downloadEnabled === true)
        .map((r) => resolveQualityRuleTier(r))
        .reduce<'free' | 'standard' | 'premium'>((acc, cur) => (tierRank(cur) < tierRank(acc) ? cur : acc), 'premium');
      dlMap[item.id] = lowestDlTier === 'free' ? 'standard' : lowestDlTier;
    }
  }

  const nextMovieQualityRules = { ...(monetization.movieQualityRules || {}) };
  if (Object.keys(normalizedRules).length > 0) {
    nextMovieQualityRules[item.id] = normalizedRules;
  } else {
    delete nextMovieQualityRules[item.id];
  }

  const nextMon = normalizeContentMonetization(
    isMovie
      ? {
          ...monetization,
          explicitFreeMovies: explicitFree,
          standardMovies: standardMap,
          premiumMovies: premiumMap,
          adminOnlyMovies: adminOnlyMap,
          moviePlanAccess: planAccessMap,
          megaUnlockMovies: megaMap,
          movieDownloadRules: dlMap,
          movieQualityRules: nextMovieQualityRules
        }
      : {
          ...monetization,
          explicitFreeSeries: explicitFree,
          standardSeries: standardMap,
          premiumSeries: premiumMap,
          adminOnlySeries: adminOnlyMap,
          seriesPlanAccess: planAccessMap,
          megaUnlockSeries: megaMap,
          seriesDownloadRules: dlMap,
          movieQualityRules: nextMovieQualityRules
        }
  );

  try {
    let streamCfgForRedact: StreamingConfig | null = null;
    if (updatedQualities && updatedQualities.length > 0) {
      const { saveMovieQualitySources } = await import('./streamingService');
      streamCfgForRedact = await saveMovieQualitySources(item, updatedQualities);
    }

    await saveContentMonetization(nextMon);

    await updateDoc(doc(db, 'movies', item.id), {
      accessTier: derivedBaseTier,
      hasQualityLocks
    });

    if (!streamCfgForRedact) {
      const snapStream = await getDoc(doc(db, 'streamingConfigs', item.id)).catch(() => null);
      if (snapStream && snapStream.exists()) {
        streamCfgForRedact = snapStream.data() as StreamingConfig;
      }
    }

    if (streamCfgForRedact) {
      const redacted = redactStreamingConfigForAccess({
        config: streamCfgForRedact,
        movieId: item.id,
        contentType: item.type,
        genres: item.genres,
        movieAccessTierMirror: derivedBaseTier,
        monetization: nextMon,
        membership: FREE_MEMBERSHIP_STATE,
        megaUnlock: megaUnlock || DEFAULT_MEGA_UNLOCK_CONFIG,
        userGrants: []
      });
      if (redacted.config) {
        await setDoc(doc(db, 'publicStreamingConfigs', item.id), sanitizeForFirestore(redacted.config), { merge: false });
      }
    }

    const verifySnap = await getDoc(doc(db, 'movies', item.id));
    const persistedBaseTier = verifySnap.exists()
      ? (verifySnap.data()?.accessTier as 'free' | 'standard' | 'premium' | null)
      : null;

    if (persistedBaseTier !== derivedBaseTier) {
      return {
        ok: false,
        movieId: item.id,
        persistedBaseTier,
        hasQualityLocks,
        nextMonetization: nextMon,
        error: `Read-back mismatch: expected "${derivedBaseTier}", found "${String(persistedBaseTier)}".`
      };
    }

    return {
      ok: true,
      movieId: item.id,
      persistedBaseTier,
      hasQualityLocks,
      nextMonetization: nextMon
    };
  } catch (err) {
    return {
      ok: false,
      movieId: item.id,
      persistedBaseTier: null,
      hasQualityLocks,
      nextMonetization: monetization,
      error: formatReadableFirestoreError(err)
    };
  }
}

export async function listMembershipsForAdmin(): Promise<MembershipEntitlement[]> {
  const snapshot = await getDocs(MEMBERSHIPS_COL());
  const rows: MembershipEntitlement[] = [];
  snapshot.forEach((docSnap) => {
    const data = docSnap.data();
    rows.push({
      userId: docSnap.id,
      tier: data.tier === 'standard' ? 'standard' : data.tier === 'premium' ? 'premium' : data.tier === 'basic' ? 'basic' : 'free',
      status: normalizeMembershipStatus(data.status),
      planId: typeof data.planId === 'string' ? data.planId : null,
      planName: typeof data.planName === 'string' ? data.planName : null,
      startedAt: typeof data.startedAt === 'string' ? data.startedAt : null,
      expiresAt: typeof data.expiresAt === 'string' ? data.expiresAt : undefined,
      autoRenew: data.autoRenew === true,
      renewalInfo: typeof data.renewalInfo === 'string' ? data.renewalInfo : undefined,
      source:
        data.source === 'payment_verified' || data.source === 'admin_grant' || data.source === 'dev_test'
          ? data.source
          : 'admin_grant',
      updatedAt:
        typeof data.updatedAt?.toDate === 'function'
          ? data.updatedAt.toDate().toISOString()
          : typeof data.updatedAt === 'string'
            ? data.updatedAt
            : undefined
    });
  });
  return rows;
}

export async function listMembershipPaymentsForAdmin(): Promise<MembershipPaymentRecord[]> {
  try {
    const snapshot = await getDocs(PAYMENTS_COL());
    const rows: MembershipPaymentRecord[] = [];
    snapshot.forEach((docSnap) => {
      const data = docSnap.data();
      const rawStatus = data.status;
      const status: MembershipPaymentStatus =
        rawStatus === 'paid' || rawStatus === 'failed' || rawStatus === 'refunded'
          ? rawStatus
          : 'pending';
      rows.push({
        id: docSnap.id,
        userId: typeof data.userId === 'string' ? data.userId : '',
        amount: typeof data.amount === 'number' && Number.isFinite(data.amount) ? data.amount : 0,
        currency: normalizePlanCurrency(data.currency),
        status,
        reference: typeof data.reference === 'string' ? data.reference : docSnap.id,
        provider: typeof data.provider === 'string' ? data.provider : 'unconfigured',
        verifiedByGateway: data.verifiedByGateway === true,
        paidAt: typeof data.paidAt === 'string' ? data.paidAt : null,
        createdAt: typeof data.createdAt === 'string' ? data.createdAt : null
      });
    });
    return rows.sort((a, b) => {
      const aTime = Date.parse(a.paidAt || a.createdAt || '') || 0;
      const bTime = Date.parse(b.paidAt || b.createdAt || '') || 0;
      return bTime - aTime;
    });
  } catch {
    return [];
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

export async function updateMemberStatusViaServer(
  targetUserId: string,
  action: AdminMemberAction,
  idToken: string,
  options?: {
    durationDays?: number;
    customExpiresAt?: string;
    startedAt?: string;
    reason?: string;
  }
): Promise<{ ok: true; status: string } | { ok: false; message: string }> {
  try {
    const resp = await fetch('/api/membership/admin/update-status', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${idToken}`
      },
      body: JSON.stringify({
        userId: targetUserId,
        action,
        durationDays: options?.durationDays,
        customExpiresAt: options?.customExpiresAt,
        startedAt: options?.startedAt,
        reason: options?.reason
      }),
      cache: 'no-store'
    });
    const data = (await resp.json().catch(() => ({}))) as {
      ok?: boolean;
      status?: string;
      message?: string;
    };
    if (!resp.ok || !data.ok) {
      return {
        ok: false,
        message: data.message || 'Server rejected the membership status update.'
      };
    }
    return { ok: true, status: data.status || action };
  } catch {
    return {
      ok: false,
      message: 'Network error while reaching the membership verification server.'
    };
  }
}

export async function revokeMembershipAdmin(userId: string): Promise<void> {
  const nowIso = new Date().toISOString();
  const batch = writeBatch(db);
  const membershipRef = doc(db, 'memberships', userId);
  const badgeRef = doc(db, 'publicMemberBadges', userId);

  batch.set(
    membershipRef,
    {
      userId,
      tier: 'free',
      status: 'expired',
      expiresAt: nowIso,
      autoRenew: false,
      renewalInfo: 'Revoked by administrator.',
      source: 'admin_grant',
      updatedAt: serverTimestamp()
    },
    { merge: true }
  );

  batch.set(badgeRef, {
    userId,
    tier: 'free',
    status: 'expired',
    expiresAt: nowIso,
    updatedAt: serverTimestamp()
  });

  await batch.commit();
}

export interface ServerMembershipStatusResponse {
  membership: EffectiveMembershipState;
  config: MembershipConfig;
  devTestAllowed: boolean;
}

export async function fetchVerifiedMembershipStatus(
  idToken: string
): Promise<ServerMembershipStatusResponse | null> {
  try {
    const resp = await fetch('/api/membership/status', {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${idToken}`
      },
      cache: 'no-store'
    });
    if (!resp.ok) return null;
    const data = (await resp.json()) as {
      membership?: unknown;
      config?: unknown;
      devTestAllowed?: boolean;
    };
    return {
      membership: parseEffectiveMembershipPayload(data.membership),
      config: normalizeMembershipConfig(data.config),
      devTestAllowed: data.devTestAllowed === true
    };
  } catch {
    return null;
  }
}

export async function checkMembershipAccessOnServer(
  request: AccessCheckRequest,
  idToken: string | null
): Promise<AccessCheckResult | null> {
  try {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json'
    };
    if (idToken) {
      headers.Authorization = `Bearer ${idToken}`;
    }

    const resp = await fetch('/api/membership/check-access', {
      method: 'POST',
      headers,
      body: JSON.stringify(request),
      cache: 'no-store'
    });
    if (!resp.ok) return null;
    return (await resp.json()) as AccessCheckResult;
  } catch {
    return null;
  }
}

export async function checkWatchAccessOnServer(
  request: WatchAccessCheckRequest,
  idToken: string | null
): Promise<WatchAccessCheckResult | null> {
  try {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json'
    };
    if (idToken) {
      headers.Authorization = `Bearer ${idToken}`;
    }

    const resp = await fetch('/api/membership/check-watch-access', {
      method: 'POST',
      headers,
      body: JSON.stringify(request),
      cache: 'no-store'
    });
    if (!resp.ok) return null;
    return (await resp.json()) as WatchAccessCheckResult;
  } catch {
    return null;
  }
}

export async function checkDownloadAccessOnServer(
  request: {
    movieId: string;
    title?: string;
    contentType?: 'movie' | 'tv';
    seasonNumber?: number;
    episodeNumber?: number;
    qualityLabel?: string;
    accessTier?: ContentAccessTier;
  },
  idToken: string | null
): Promise<DownloadAccessCheckResult | null> {
  try {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json'
    };
    if (idToken) {
      headers.Authorization = `Bearer ${idToken}`;
    }

    const resp = await fetch('/api/membership/check-download-access', {
      method: 'POST',
      headers,
      body: JSON.stringify(request),
      cache: 'no-store'
    });
    if (!resp.ok && resp.status !== 403) return null;
    return (await resp.json()) as DownloadAccessCheckResult;
  } catch {
    return null;
  }
}

export async function updateDevTestMembershipState(
  choice: DevTestTierChoice,
  idToken: string
): Promise<{ ok: true; membership: EffectiveMembershipState } | { ok: false; message: string }> {
  try {
    const resp = await fetch('/api/membership/dev-test', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${idToken}`
      },
      body: JSON.stringify({ state: choice }),
      cache: 'no-store'
    });
    const data = (await resp.json().catch(() => ({}))) as {
      membership?: unknown;
      message?: string;
    };
    if (!resp.ok) {
      return {
        ok: false,
        message: data.message || 'Development test mode is unavailable.'
      };
    }
    return {
      ok: true,
      membership: parseEffectiveMembershipPayload(data.membership)
    };
  } catch {
    return {
      ok: false,
      message: 'Unable to reach membership verification server.'
    };
  }
}

export interface GiveFullAccessResponse {
  ok: true;
  userId: string;
  paymentRequestId: string;
  planName: string;
  startedAt: string;
  expiresAt: string;
  durationDays?: number;
  grantedEntitlements?: string[];
}

export async function giveFullAccessViaServer(
  targetUserId: string,
  paymentRequestId: string,
  idToken: string
): Promise<GiveFullAccessResponse | { ok: false; message: string }> {
  try {
    const resp = await fetch('/api/membership/admin/give-full-access', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${idToken}`
      },
      body: JSON.stringify({ userId: targetUserId, paymentRequestId }),
      cache: 'no-store'
    });
    const data = (await resp.json().catch(() => ({}))) as Record<string, unknown>;
    if (!resp.ok || data.ok !== true) {
      return {
        ok: false,
        message:
          typeof data.message === 'string' && data.message
            ? data.message
            : 'Unable to activate Premium access for this user.'
      };
    }
    return {
      ok: true,
      userId: String(data.userId || targetUserId),
      paymentRequestId: String(data.paymentRequestId || paymentRequestId),
      planName: String(data.planName || DEFAULT_PREMIUM_PLAN_NAME),
      startedAt: String(data.startedAt || ''),
      expiresAt: String(data.expiresAt || ''),
      durationDays: typeof data.durationDays === 'number' ? data.durationDays : undefined,
      grantedEntitlements: Array.isArray(data.grantedEntitlements)
        ? data.grantedEntitlements.filter((item): item is string => typeof item === 'string')
        : undefined
    };
  } catch {
    return {
      ok: false,
      message: 'Network error while granting full Premium access.'
    };
  }
}

export interface AdminUserLookupResultItem {
  uid: string;
  profileName: string;
  email: string;
  photoURL: string;
  membership: EffectiveMembershipState;
  latestPaymentRequest: import('../types/membership').PaymentRequestRecord | null;
  approvedUngrantedRequest: import('../types/membership').PaymentRequestRecord | null;
}

export async function lookupUsersForGiveAccessViaServer(
  queryText: string,
  idToken: string
): Promise<{ ok: true; users: AdminUserLookupResultItem[] } | { ok: false; message: string }> {
  try {
    const resp = await fetch(
      `/api/membership/admin/users-lookup?q=${encodeURIComponent(queryText.trim())}`,
      {
        method: 'GET',
        headers: {
          Authorization: `Bearer ${idToken}`
        },
        cache: 'no-store'
      }
    );
    const data = (await resp.json().catch(() => ({}))) as Record<string, unknown>;
    if (!resp.ok || data.ok !== true || !Array.isArray(data.users)) {
      return {
        ok: false,
        message:
          typeof data.message === 'string' && data.message
            ? data.message
            : 'Unable to search users.'
      };
    }
    const users = (data.users as Array<Record<string, unknown>>).map((u) => ({
      uid: String(u.uid || ''),
      profileName: String(u.profileName || ''),
      email: String(u.email || ''),
      photoURL: String(u.photoURL || ''),
      membership: parseEffectiveMembershipPayload(u.membership),
      latestPaymentRequest:
        (u.latestPaymentRequest as import('../types/membership').PaymentRequestRecord | null) || null,
      approvedUngrantedRequest:
        (u.approvedUngrantedRequest as import('../types/membership').PaymentRequestRecord | null) ||
        null
    }));
    return { ok: true, users };
  } catch {
    return {
      ok: false,
      message: 'Network error while searching users.'
    };
  }
}

export type ServerDownloadAuthorizationResult =
  | {
      ok: true;
      allowed: true;
      supported: boolean;
      method: 'direct' | 'google_drive' | 'none';
      downloadUrl?: string;
      filename: string;
      providerName?: string;
      qualityLabel?: string;
      reason?: string;
    }
  | {
      ok: false;
      allowed: false;
      code: string;
      status: number;
      message: string;
    };

export async function authorizeDownloadViaServer(
  params: {
    movieId: string;
    seasonNumber?: number;
    episodeNumber?: number;
    qualityLabel?: string;
  },
  idToken: string | null
): Promise<ServerDownloadAuthorizationResult> {
  if (!idToken) {
    return {
      ok: false,
      allowed: false,
      code: 'PREMIUM_REQUIRED',
      status: 401,
      message: 'Sign in and subscribe to CINEVERSE PREMIUM ACCESS (PKR 1,500 / 30 Days) to download.'
    };
  }
  try {
    const resp = await fetch('/api/download/authorize', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${idToken}`
      },
      body: JSON.stringify(params),
      cache: 'no-store'
    });
    const data = (await resp.json().catch(() => ({}))) as Record<string, unknown>;
    if (!resp.ok || data.allowed !== true) {
      return {
        ok: false,
        allowed: false,
        code: typeof data.code === 'string' ? data.code : 'PREMIUM_REQUIRED',
        status: resp.status,
        message:
          typeof data.message === 'string' && data.message
            ? data.message
            : 'CINEVERSE PREMIUM ACCESS is required for downloads.'
      };
    }
    return {
      ok: true,
      allowed: true,
      supported: data.supported === true,
      method:
        data.method === 'google_drive'
          ? 'google_drive'
          : data.method === 'direct'
            ? 'direct'
            : 'none',
      downloadUrl: typeof data.downloadUrl === 'string' ? data.downloadUrl : undefined,
      filename: typeof data.filename === 'string' ? data.filename : 'cineverse-video.mp4',
      providerName: typeof data.providerName === 'string' ? data.providerName : undefined,
      qualityLabel: typeof data.qualityLabel === 'string' ? data.qualityLabel : undefined,
      reason: typeof data.reason === 'string' ? data.reason : undefined
    };
  } catch {
    return {
      ok: false,
      allowed: false,
      code: 'NETWORK_ERROR',
      status: 0,
      message: 'Unable to reach download authorization server. Please try again.'
    };
  }
}

export { FREE_MEMBERSHIP_STATE, evaluateEffectiveMembership };
