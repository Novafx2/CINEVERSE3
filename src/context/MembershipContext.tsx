import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { doc, onSnapshot } from 'firebase/firestore';
import { auth, db } from '../lib/firebase';
import { useAuth } from './AuthContext';
import type {
  AccessCheckRequest,
  AccessCheckResult,
  ContentAccessTier,
  ContentMonetizationConfig,
  DevTestTierChoice,
  DownloadAccessCheckResult,
  EarlyAccessFeatureId,
  EffectiveMembershipState,
  ExclusiveSectionId,
  MegaUnlockConfig,
  MembershipConfig,
  MembershipEntitlement,
  PaymentRequestRecord,
  PaymentSettings,
  PublicMemberBadgeRecord,
  QualityLockDescriptor,
  ResolvedContentAccessTier,
  SubscriptionPlan,
  UserContentGrant,
  UserNotificationRecord,
  WatchAccessCheckRequest,
  WatchAccessCheckResult
} from '../types/membership';
import type { QualitySource } from '../types/movie';
import {
  DEFAULT_CONTENT_MONETIZATION,
  DEFAULT_MEGA_UNLOCK_CONFIG,
  DEFAULT_MEMBERSHIP_CONFIG,
  DEFAULT_PAYMENT_SETTINGS,
  DEFAULT_PREMIUM_PLAN_NAME,
  FREE_MEMBERSHIP_STATE,
  buildDefaultSubscriptionPlans,
  evaluateEffectiveMembership,
  formatMembershipDate,
  formatPlanPrice,
  normalizeMembershipStatus
} from '../utils/membershipPermissions';
import {
  checkDownloadAccessOnServer,
  fetchVerifiedMembershipStatus,
  subscribeMembershipConfig,
  subscribePublicMemberBadges,
  subscribeSubscriptionPlans,
  updateDevTestMembershipState
} from '../services/membershipService';
import {
  markUserNotificationRead,
  subscribePaymentSettings,
  subscribeUserNotifications,
  subscribeUserPaymentRequests
} from '../services/paymentService';
import { showBrowserReleaseNotification } from '../services/movieAvailabilityService';

export type PremiumModalReason = 'download' | 'after_dark' | 'general';

export interface OpenPremiumModalOptions {
  reason?: PremiumModalReason;
  startAtForm?: boolean;
  plan?: SubscriptionPlan | null;
}

interface MembershipContextValue {
  membership: EffectiveMembershipState;
  config: MembershipConfig;
  plans: SubscriptionPlan[];
  activePlans: SubscriptionPlan[];
  activePlan: SubscriptionPlan | null;
  megaUnlock: MegaUnlockConfig;
  userGrants: UserContentGrant[];
  monetization: ContentMonetizationConfig;
  publicBadges: Record<string, PublicMemberBadgeRecord>;
  paymentSettings: PaymentSettings;
  paymentRequests: PaymentRequestRecord[];
  userNotifications: UserNotificationRecord[];
  unreadUserNotificationsCount: number;
  markNotificationRead: (notificationId: string) => Promise<void>;
  isLoading: boolean;
  isBasic: boolean;
  isStandard: boolean;
  isUniversalPremium: boolean;
  tierLevel: 'free' | 'standard' | 'premium';
  isCancelled: boolean;
  isExpired: boolean;
  showBasicBadge: boolean;
  watchlistLimit: number;
  isDevTestAvailable: boolean;
  watchlistNotice: { message: string; reason: 'watchlist_limit_reached' | 'expired_membership' | 'error' } | null;
  clearWatchlistNotice: () => void;
  isUserBasicBadgeActive: (uid: string | null | undefined) => boolean;
  isCategoryPremium: (category: string | null | undefined) => boolean;
  isTitlePremium: (movie: { id: string; type: 'movie' | 'tv'; genres?: string[]; accessTier?: ContentAccessTier }) => boolean;
  resolveMovieAccessTier: (movie: { id: string; type: 'movie' | 'tv'; genres?: string[]; accessTier?: ContentAccessTier }) => ResolvedContentAccessTier;
  getMovieRequiredTier: (movie: { id: string; type: 'movie' | 'tv'; genres?: string[]; accessTier?: ContentAccessTier }) => ContentAccessTier;
  shouldShowAdsForMovie: (movieId: string | null | undefined) => boolean;
  checkSectionAccess: (sectionId: ExclusiveSectionId) => AccessCheckResult;
  checkEarlyAccess: (featureId: EarlyAccessFeatureId) => AccessCheckResult;
  checkWatchlistAddAccess: (currentCount: number) => AccessCheckResult;
  checkContentWatchAccess: (request: WatchAccessCheckRequest & { movieAccessTierMirror?: ContentAccessTier }) => WatchAccessCheckResult;
  checkDownloadAccess: (params: {
    movie: { id: string; title: string; type: 'movie' | 'tv'; accessTier?: ContentAccessTier };
    seasonNumber?: number;
    episodeNumber?: number;
    qualityLabel?: string;
  }) => DownloadAccessCheckResult;
  evaluateQualitiesForSource: (params: {
    qualities: ReadonlyArray<QualitySource>;
    movieId: string;
    contentType: 'movie' | 'tv';
    seasonNumber?: number;
    episodeNumber?: number;
    genres?: string[];
    category?: string;
    movieAccessTierMirror?: ContentAccessTier;
  }) => Record<string, QualityLockDescriptor>;
  verifyAccessServerSide: (request: AccessCheckRequest) => Promise<AccessCheckResult>;
  verifyWatchAccessServerSide: (request: WatchAccessCheckRequest & { movieAccessTierMirror?: ContentAccessTier }) => Promise<WatchAccessCheckResult>;
  verifyDownloadAccessServerSide: (params: {
    movie: { id: string; title: string; type: 'movie' | 'tv'; accessTier?: ContentAccessTier };
    seasonNumber?: number;
    episodeNumber?: number;
    qualityLabel?: string;
  }) => Promise<DownloadAccessCheckResult>;
  refreshMembership: () => Promise<void>;
  setDevTestState: (choice: DevTestTierChoice) => Promise<{ ok: boolean; message?: string }>;
  premiumModalOpen: boolean;
  premiumModalReason: PremiumModalReason;
  premiumModalStartAtForm: boolean;
  premiumModalPlan: SubscriptionPlan | null;
  openPremiumModal: (options?: OpenPremiumModalOptions) => void;
  closePremiumModal: () => void;
}

const UNLIMITED_WATCHLIST = 999999;

const OPEN_ACCESS_RESULT: AccessCheckResult = {
  allowed: true,
  tier: 'free',
  status: 'none',
  isBasic: false,
  isExpired: false,
  reason: 'allowed',
  message: 'Free public access enabled on CINEVERSE.'
};

const OPEN_WATCH_ACCESS_RESULT: WatchAccessCheckResult = {
  allowed: true,
  requiredTier: 'free',
  tier: 'free',
  status: 'none',
  isBasic: false,
  isExpired: false,
  grantedVia: 'free',
  reason: 'allowed_free',
  sourceRule: 'free',
  message: 'All published regular titles are free to stream on CINEVERSE.'
};

const OPEN_RESOLVED_TIER: ResolvedContentAccessTier = 'free';

const FREE_STREAMING_MONETIZATION: ContentMonetizationConfig = {
  ...DEFAULT_CONTENT_MONETIZATION,
  defaultNewContentAccess: 'free',
  defaultNewContentDownload: 'premium',
  globalAdsEnabled: true
};

const MembershipContext = createContext<MembershipContextValue | undefined>(undefined);

export const MembershipProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { firebaseUser, isAdmin, setWatchlistAddGuard } = useAuth();

  const [config, setConfig] = useState<MembershipConfig>(DEFAULT_MEMBERSHIP_CONFIG);
  const [plans, setPlans] = useState<SubscriptionPlan[]>(() =>
    buildDefaultSubscriptionPlans(DEFAULT_MEMBERSHIP_CONFIG)
  );
  const [paymentSettings, setPaymentSettings] = useState<PaymentSettings>(DEFAULT_PAYMENT_SETTINGS);
  const [publicBadges, setPublicBadges] = useState<Record<string, PublicMemberBadgeRecord>>({});
  const [membership, setMembership] = useState<EffectiveMembershipState>(FREE_MEMBERSHIP_STATE);
  const [paymentRequests, setPaymentRequests] = useState<PaymentRequestRecord[]>([]);
  const [userNotifications, setUserNotifications] = useState<UserNotificationRecord[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isDevTestAvailable, setIsDevTestAvailable] = useState<boolean>(false);

  const [premiumModalOpen, setPremiumModalOpen] = useState<boolean>(false);
  const [premiumModalReason, setPremiumModalReason] = useState<PremiumModalReason>('general');
  const [premiumModalStartAtForm, setPremiumModalStartAtForm] = useState<boolean>(false);
  const [premiumModalPlan, setPremiumModalPlan] = useState<SubscriptionPlan | null>(null);

  useEffect(() => {
    setWatchlistAddGuard(null);
  }, [setWatchlistAddGuard]);

  // Global config, single Premium plan & payment settings listeners
  useEffect(() => {
    const unsubConfig = subscribeMembershipConfig((nextCfg) => {
      setConfig(nextCfg);
    });
    const unsubPaymentSettings = subscribePaymentSettings((nextSettings) => {
      setPaymentSettings(nextSettings);
    });
    const unsubBadges = subscribePublicMemberBadges((badges) => {
      setPublicBadges(badges);
    });
    return () => {
      unsubConfig();
      unsubPaymentSettings();
      unsubBadges();
    };
  }, []);

  useEffect(() => {
    const unsubPlans = subscribeSubscriptionPlans(config, (nextPlans) => {
      // Strictly keep the single CINEVERSE PREMIUM ACCESS plan active in UI
      const single = nextPlans.filter((p) => p.id === 'premium_monthly');
      if (single.length > 0) {
        setPlans(single);
      } else if (nextPlans.length > 0) {
        setPlans([nextPlans[0]]);
      } else {
        setPlans(buildDefaultSubscriptionPlans(config));
      }
    });
    return unsubPlans;
  }, [config]);

  const refreshMembership = useCallback(async () => {
    const fbUser = auth.currentUser;
    if (!fbUser) {
      setMembership(FREE_MEMBERSHIP_STATE);
      setIsDevTestAvailable(false);
      setIsLoading(false);
      return;
    }
    try {
      const idToken = await fbUser.getIdToken();
      const verified = await fetchVerifiedMembershipStatus(idToken);
      if (verified) {
        setMembership(verified.membership);
        setConfig(verified.config);
        setIsDevTestAvailable(verified.devTestAllowed);
      }
    } catch {
      // Live Firestore doc listener remains active as fallback
    } finally {
      setIsLoading(false);
    }
  }, []);

  // User-scoped live Firestore listeners + server status sync
  useEffect(() => {
    if (!firebaseUser?.uid) {
      setMembership(FREE_MEMBERSHIP_STATE);
      setPaymentRequests([]);
      setUserNotifications([]);
      setIsDevTestAvailable(false);
      setIsLoading(false);
      return;
    }

    setIsLoading(true);
    const uid = firebaseUser.uid;

    const unsubEntitlement = onSnapshot(
      doc(db, 'memberships', uid),
      (snap) => {
        if (!snap.exists()) {
          setMembership(FREE_MEMBERSHIP_STATE);
        } else {
          const data = snap.data() as Record<string, unknown>;
          const entitlement: Partial<MembershipEntitlement> = {
            userId: uid,
            tier:
              data.tier === 'premium' || data.tier === 'basic'
                ? data.tier
                : data.tier === 'standard'
                  ? 'standard'
                  : 'free',
            status: normalizeMembershipStatus(data.status),
            planId: typeof data.planId === 'string' ? data.planId : null,
            planName: typeof data.planName === 'string' ? data.planName : null,
            downloadAccess: typeof data.downloadAccess === 'boolean' ? data.downloadAccess : undefined,
            afterDarkAccess: typeof data.afterDarkAccess === 'boolean' ? data.afterDarkAccess : undefined,
            grantedRequestId:
              typeof data.grantedRequestId === 'string' ? data.grantedRequestId : null,
            startedAt: typeof data.startedAt === 'string' ? data.startedAt : null,
            expiresAt: typeof data.expiresAt === 'string' ? data.expiresAt : null,
            autoRenew: data.autoRenew === true,
            renewalInfo: typeof data.renewalInfo === 'string' ? data.renewalInfo : undefined,
            source:
              data.source === 'payment_verified' ||
              data.source === 'admin_grant' ||
              data.source === 'dev_test'
                ? data.source
                : 'admin_grant'
          };
          setMembership(evaluateEffectiveMembership(entitlement));
        }
        setIsLoading(false);
      },
      () => {
        setIsLoading(false);
      }
    );

    const unsubRequests = subscribeUserPaymentRequests(uid, setPaymentRequests);
    let initialNotifsLoaded = false;
    const seenNotifIds = new Set<string>();
    const unsubNotifications = subscribeUserNotifications(uid, (items) => {
      setUserNotifications(items);
      if (!initialNotifsLoaded) {
        items.forEach((n) => seenNotifIds.add(n.id));
        initialNotifsLoaded = true;
        return;
      }
      for (const n of items) {
        if (!seenNotifIds.has(n.id)) {
          seenNotifIds.add(n.id);
          if (!n.read && n.type === 'movie_available') {
            showBrowserReleaseNotification(n);
          }
        }
      }
    });

    void refreshMembership();

    return () => {
      unsubEntitlement();
      unsubRequests();
      unsubNotifications();
    };
  }, [firebaseUser?.uid, refreshMembership]);

  const activePlans = useMemo(
    () => plans.filter((p) => !p.archived && p.enabled && p.availability !== 'coming_soon'),
    [plans]
  );

  const activePlan = useMemo(
    () => activePlans[0] || plans[0] || buildDefaultSubscriptionPlans(config)[0],
    [activePlans, plans, config]
  );

  const hasActivePremiumEntitlement = useMemo(
    () =>
      isAdmin ||
      (membership.isUniversalPremium &&
        membership.hasDownloadAccess &&
        membership.hasAfterDarkAccess &&
        !membership.isExpired &&
        (membership.status === 'active' || membership.status === 'cancelled')),
    [isAdmin, membership]
  );

  const effectiveMembership = useMemo<EffectiveMembershipState>(() => {
    if (!firebaseUser) return FREE_MEMBERSHIP_STATE;
    if (isAdmin && !membership.isUniversalPremium) {
      return {
        ...membership,
        tier: 'premium',
        tierLevel: 'premium',
        status: 'active',
        isBasic: true,
        isUniversalPremium: true,
        hasDownloadAccess: true,
        hasAfterDarkAccess: true,
        planId: 'premium_monthly',
        planName: DEFAULT_PREMIUM_PLAN_NAME,
        renewalInfo: 'Administrator full platform access.'
      };
    }
    return membership;
  }, [firebaseUser, isAdmin, membership]);

  const unreadUserNotificationsCount = useMemo(
    () => userNotifications.filter((n) => !n.read).length,
    [userNotifications]
  );

  const markNotificationRead = useCallback(async (notificationId: string) => {
    await markUserNotificationRead(notificationId);
  }, []);

  const clearWatchlistNotice = useCallback(() => {}, []);

  const isUserBasicBadgeActive = useCallback(
    (uid: string | null | undefined) => {
      if (!uid || !config.badgeEnabled) return false;
      if (firebaseUser?.uid === uid) return hasActivePremiumEntitlement;
      const badge = publicBadges[uid];
      if (!badge) return false;
      if (badge.status !== 'active' && badge.status !== 'cancelled') return false;
      if (badge.expiresAt) {
        const expMs = Date.parse(badge.expiresAt);
        if (Number.isFinite(expMs) && expMs <= Date.now()) return false;
      }
      return badge.tier === 'premium' || badge.tier === 'basic';
    },
    [config.badgeEnabled, firebaseUser?.uid, hasActivePremiumEntitlement, publicBadges]
  );

  // Regular movies / TV / web series streaming stays 100% open and ad-supported for everyone
  const isCategoryPremium = useCallback(() => false, []);
  const isTitlePremium = useCallback(() => false, []);
  const resolveMovieAccessTier = useCallback(() => OPEN_RESOLVED_TIER, []);
  const getMovieRequiredTier = useCallback((): ContentAccessTier => 'free', []);
  const shouldShowAdsForMovie = useCallback(() => true, []);
  const checkSectionAccess = useCallback(() => OPEN_ACCESS_RESULT, []);
  const checkEarlyAccess = useCallback(() => OPEN_ACCESS_RESULT, []);
  const checkWatchlistAddAccess = useCallback(() => OPEN_ACCESS_RESULT, []);
  const checkContentWatchAccess = useCallback(() => OPEN_WATCH_ACCESS_RESULT, []);
  const evaluateQualitiesForSource = useCallback(
    (): Record<string, QualityLockDescriptor> => ({}),
    []
  );
  const verifyAccessServerSide = useCallback(async () => OPEN_ACCESS_RESULT, []);
  const verifyWatchAccessServerSide = useCallback(async () => OPEN_WATCH_ACCESS_RESULT, []);

  const checkDownloadAccess = useCallback(
    (params: {
      movie: { id: string; title: string; type: 'movie' | 'tv'; accessTier?: ContentAccessTier };
    }): DownloadAccessCheckResult => {
      if (hasActivePremiumEntitlement) {
        return {
          allowed: true,
          requiredTier: 'premium',
          userTier: 'premium',
          reason: 'allowed',
          message: `Download unlocked via ${activePlan?.name || DEFAULT_PREMIUM_PLAN_NAME}.`
        };
      }
      const priceLabel = formatPlanPrice(
        activePlan?.price ?? 1500,
        activePlan?.currency ?? 'PKR',
        'available'
      );
      return {
        allowed: false,
        requiredTier: 'premium',
        userTier: 'free',
        reason: 'requires_universal_premium',
        message: `${
          params.movie.title
        } downloads require ${activePlan?.name || DEFAULT_PREMIUM_PLAN_NAME} (${priceLabel} / ${
          activePlan?.durationDays ?? 30
        } Days).`
      };
    },
    [activePlan, hasActivePremiumEntitlement]
  );

  const verifyDownloadAccessServerSide = useCallback(
    async (params: {
      movie: { id: string; title: string; type: 'movie' | 'tv'; accessTier?: ContentAccessTier };
      seasonNumber?: number;
      episodeNumber?: number;
      qualityLabel?: string;
    }): Promise<DownloadAccessCheckResult> => {
      if (!auth.currentUser) {
        return checkDownloadAccess(params);
      }
      const idToken = await auth.currentUser.getIdToken().catch(() => null);
      const serverRes = await checkDownloadAccessOnServer(
        {
          movieId: params.movie.id,
          title: params.movie.title,
          contentType: params.movie.type,
          seasonNumber: params.seasonNumber,
          episodeNumber: params.episodeNumber,
          qualityLabel: params.qualityLabel,
          accessTier: params.movie.accessTier
        },
        idToken
      );
      return serverRes || checkDownloadAccess(params);
    },
    [checkDownloadAccess]
  );

  const setDevTestState = useCallback(
    async (choice: DevTestTierChoice): Promise<{ ok: boolean; message?: string }> => {
      if (!auth.currentUser) {
        return { ok: false, message: 'Sign in required.' };
      }
      const idToken = await auth.currentUser.getIdToken();
      const res = await updateDevTestMembershipState(choice, idToken);
      if (res.ok) {
        setMembership(res.membership);
      }
      return { ok: res.ok, message: res.ok ? undefined : res.message };
    },
    []
  );

  const openPremiumModal = useCallback(
    (options?: OpenPremiumModalOptions) => {
      setPremiumModalReason(options?.reason || 'general');
      setPremiumModalStartAtForm(Boolean(options?.startAtForm));
      setPremiumModalPlan(options?.plan || null);
      setPremiumModalOpen(true);
    },
    []
  );

  const closePremiumModal = useCallback(() => {
    setPremiumModalOpen(false);
    setPremiumModalStartAtForm(false);
  }, []);

  const emptyGrants = useMemo<UserContentGrant[]>(() => [], []);

  const value = useMemo<MembershipContextValue>(
    () => ({
      membership: effectiveMembership,
      config,
      plans,
      activePlans,
      activePlan,
      megaUnlock: DEFAULT_MEGA_UNLOCK_CONFIG,
      userGrants: emptyGrants,
      monetization: FREE_STREAMING_MONETIZATION,
      publicBadges,
      paymentSettings,
      paymentRequests,
      userNotifications,
      unreadUserNotificationsCount,
      markNotificationRead,
      isLoading,
      isBasic: hasActivePremiumEntitlement,
      isStandard: false,
      isUniversalPremium: hasActivePremiumEntitlement,
      tierLevel: hasActivePremiumEntitlement ? 'premium' : 'free',
      isCancelled: effectiveMembership.isCancelled,
      isExpired: effectiveMembership.isExpired,
      showBasicBadge: hasActivePremiumEntitlement && config.badgeEnabled,
      watchlistLimit: UNLIMITED_WATCHLIST,
      isDevTestAvailable,
      watchlistNotice: null,
      clearWatchlistNotice,
      isUserBasicBadgeActive,
      isCategoryPremium,
      isTitlePremium,
      resolveMovieAccessTier,
      getMovieRequiredTier,
      shouldShowAdsForMovie,
      checkSectionAccess,
      checkEarlyAccess,
      checkWatchlistAddAccess,
      checkContentWatchAccess,
      checkDownloadAccess,
      evaluateQualitiesForSource,
      verifyAccessServerSide,
      verifyWatchAccessServerSide,
      verifyDownloadAccessServerSide,
      refreshMembership,
      setDevTestState,
      premiumModalOpen,
      premiumModalReason,
      premiumModalStartAtForm,
      premiumModalPlan,
      openPremiumModal,
      closePremiumModal
    }),
    [
      effectiveMembership,
      config,
      plans,
      activePlans,
      activePlan,
      emptyGrants,
      publicBadges,
      paymentSettings,
      paymentRequests,
      userNotifications,
      unreadUserNotificationsCount,
      markNotificationRead,
      isLoading,
      hasActivePremiumEntitlement,
      isDevTestAvailable,
      clearWatchlistNotice,
      isUserBasicBadgeActive,
      isCategoryPremium,
      isTitlePremium,
      resolveMovieAccessTier,
      getMovieRequiredTier,
      shouldShowAdsForMovie,
      checkSectionAccess,
      checkEarlyAccess,
      checkWatchlistAddAccess,
      checkContentWatchAccess,
      checkDownloadAccess,
      evaluateQualitiesForSource,
      verifyAccessServerSide,
      verifyWatchAccessServerSide,
      verifyDownloadAccessServerSide,
      refreshMembership,
      setDevTestState,
      premiumModalOpen,
      premiumModalReason,
      premiumModalStartAtForm,
      premiumModalPlan,
      openPremiumModal,
      closePremiumModal
    ]
  );

  // Silence unused import warning for formatMembershipDate if referenced by consumers later
  void formatMembershipDate;

  return <MembershipContext.Provider value={value}>{children}</MembershipContext.Provider>;
};

export function useMembership(): MembershipContextValue {
  const ctx = useContext(MembershipContext);
  if (!ctx) {
    throw new Error('useMembership must be used within MembershipProvider');
  }
  return ctx;
}
