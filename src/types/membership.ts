export type MembershipTier = 'free' | 'standard' | 'premium' | 'basic';

export type MembershipStatus =
  | 'none'
  | 'active'
  | 'cancelled'
  | 'expired'
  | 'pending'
  | 'suspended'
  | 'revoked';

export type BasicBadgeStyle =
  | 'purple_glow'
  | 'obsidian_crown'
  | 'minimal_pill'
  | 'gold_standard'
  | 'diamond_premium';

export type BasicPlanAvailability = 'coming_soon' | 'available' | 'paused';

export type MembershipCurrency = 'USD' | 'EUR' | 'GBP' | 'PKR' | 'INR' | 'AED';

export type MembershipPaymentStatus = 'pending' | 'paid' | 'failed' | 'refunded';

export type ExclusiveSectionId =
  | 'collections'
  | 'early_trailers'
  | 'world_spotlights'
  | 'member_lounge';

export type EarlyAccessFeatureId =
  | 'enhanced_member_card'
  | 'smart_watchlist_filters'
  | 'beta_discovery_hub';

export type FeatureAccessMode = 'public' | 'basic_early_access';

export interface ExclusiveSectionDefinition {
  id: ExclusiveSectionId;
  title: string;
  description: string;
  previewSummary: string;
}

export interface EarlyAccessFeatureDefinition {
  id: EarlyAccessFeatureId;
  title: string;
  description: string;
  previewSummary: string;
}

export interface MembershipConfig {
  id: 'global';
  exclusiveSectionsEnabled: boolean;
  exclusiveSections: Record<ExclusiveSectionId, boolean>;
  earlyAccessFeatures: Record<EarlyAccessFeatureId, FeatureAccessMode>;
  freeWatchlistLimit: number;
  basicWatchlistLimit: number;
  badgeEnabled: boolean;
  badgeStyle: BasicBadgeStyle;
  badgeGlow: boolean;
  badgeLabel: string;
  basicPlanEnabled: boolean;
  basicPlanDurationDays: number;
  basicPlanPrice: number | null;
  basicPlanCurrency: MembershipCurrency;
  basicPlanBenefits: string[];
  basicPlanAvailability: BasicPlanAvailability;
  premiumPlanName?: string;
  updatedAt?: string;
}

export interface SubscriptionPlan {
  id: string;
  slug: string;
  name: string;
  subtitle?: string;
  price: number | null;
  currency: MembershipCurrency;
  durationDays: number;
  availability: BasicPlanAvailability;
  enabled: boolean;
  archived?: boolean;
  popularBadge?: string | null;
  featured?: boolean;
  order: number;
  benefits: string[];
  restrictions?: string[];
  watchlistLimit: number;
  includesBadge: boolean;
  includesMegaUnlock: boolean;
  allowedQualities?: string[];
  tierLevel?: 'free' | 'standard' | 'premium';
  downloadAllowed?: boolean;
}

export interface SubscriptionPlansConfig {
  id: 'plans';
  plans: SubscriptionPlan[];
  updatedAt?: string;
}

export interface MegaUnlockConfig {
  id: 'megaUnlock';
  enabled: boolean;
  label: string;
  description: string;
  qualities: string[];
  movieIds: string[];
  seriesIds: string[];
  episodeKeys: string[];
  autoIncludedPlanIds: string[];
  updatedAt?: string;
}

export type UserGrantTargetKind = 'movie' | 'series' | 'episode' | 'mega_unlock';

export type UserGrantStatus = 'active' | 'revoked';

export interface UserContentGrant {
  id: string;
  userId: string;
  userEmail: string;
  userName: string;
  targetKind: UserGrantTargetKind;
  contentId: string;
  contentTitle: string;
  seasonNumber?: number | null;
  episodeNumber?: number | null;
  qualities: string[];
  permanent: boolean;
  expiresAt: string | null;
  reason: string;
  grantedByUid: string;
  grantedByEmail: string;
  grantedAt: string;
  revokedAt?: string | null;
  revokedByUid?: string | null;
  status: UserGrantStatus;
  updatedAt?: string;
}

export interface MembershipEntitlement {
  userId: string;
  tier: MembershipTier;
  status: MembershipStatus;
  planId?: string | null;
  planName?: string | null;
  downloadAccess?: boolean;
  afterDarkAccess?: boolean;
  grantedRequestId?: string | null;
  grantedByUid?: string | null;
  startedAt?: string | null;
  expiresAt?: string | null;
  autoRenew?: boolean;
  renewalInfo?: string;
  source?: 'payment_verified' | 'admin_grant' | 'dev_test';
  updatedAt?: string;
}

export interface PublicMemberBadgeRecord {
  userId: string;
  badgeStyle: BasicBadgeStyle;
  badgeGlow: boolean;
  badgeLabel: string;
  tier: MembershipTier;
  status: MembershipStatus;
  planId?: string | null;
  expiresAt?: string | null;
  updatedAt?: string;
}

export interface MembershipPaymentRecord {
  id: string;
  userId: string;
  amount: number;
  currency: MembershipCurrency;
  status: MembershipPaymentStatus;
  reference: string;
  provider: string;
  verifiedByGateway: boolean;
  paidAt: string | null;
  createdAt: string | null;
}

export interface MembershipStatsSummary {
  totalUsersCount?: number;
  freeCount?: number;
  standardCount?: number;
  premiumCount?: number;
  activeBasicCount: number;
  expiredCount: number;
  cancelledCount: number;
  pendingCount: number;
  suspendedCount: number;
  verifiedRevenueByCurrency: Record<string, number>;
  verifiedPaymentCount: number;
}

export interface EffectiveMembershipState {
  tier: MembershipTier;
  tierLevel: 'free' | 'standard' | 'premium';
  status: MembershipStatus;
  isBasic: boolean;
  isStandard: boolean;
  isUniversalPremium: boolean;
  hasDownloadAccess: boolean;
  hasAfterDarkAccess: boolean;
  isCancelled: boolean;
  isExpired: boolean;
  planId: string | null;
  planName: string | null;
  startedAt: string | null;
  expiresAt: string | null;
  autoRenew: boolean;
  renewalInfo: string;
  source: 'payment_verified' | 'admin_grant' | 'dev_test' | 'default';
  verifiedByServer: boolean;
  devTestOverrideActive: boolean;
}

export interface AccessCheckRequest {
  targetType: 'section' | 'early_access' | 'watchlist_add';
  targetId?: string;
  currentCount?: number;
}

export interface AccessCheckResult {
  allowed: boolean;
  tier: MembershipTier;
  status: MembershipStatus;
  isBasic: boolean;
  isExpired: boolean;
  reason: 'allowed' | 'requires_basic' | 'watchlist_limit_reached' | 'expired_membership' | 'invalid_request';
  limit?: number;
  currentCount?: number;
  requiredPlanIds?: string[];
  message: string;
}

export type DevTestTierChoice =
  | 'free'
  | 'standard'
  | 'premium'
  | 'basic'
  | 'cancelled_active'
  | 'expired'
  | 'reset';

export type ManualPaymentMethod = string;

export type PaymentMethodKind = 'link' | 'qr' | 'other';

export interface PaymentMethodConfig {
  id: string;
  name: string;
  kind: PaymentMethodKind;
  otherTypeLabel?: string;
  logoUrl: string;
  externalUrl?: string;
  qrUrl?: string;
  recipientName?: string;
  accountNumber?: string;
  accountDetails?: string;
  referenceLabel?: string;
  instructions: string;
  currency?: string;
  enabled: boolean;
  order: number;
}

export type ManualPaymentStatus = 'pending_verification' | 'approved' | 'rejected';

export interface PaymentSettings {
  id: 'global';
  jazzcashEnabled: boolean;
  jazzcashRecipientName: string;
  jazzcashAccountNumber: string;
  jazzcashQrUrl: string;
  jazzcashInstructions: string;
  easypaisaEnabled: boolean;
  easypaisaRecipientName: string;
  easypaisaAccountNumber: string;
  easypaisaQrUrl: string;
  easypaisaInstructions: string;
  methods: PaymentMethodConfig[];
  updatedAt?: string;
}

export interface PaymentRequestRecord {
  id: string;
  userId: string;
  userEmail: string;
  profileName: string;
  planId: string;
  planName: string;
  amount: number;
  currency: MembershipCurrency;
  durationDays: number;
  paymentMethod: ManualPaymentMethod;
  paymentMethodLabel?: string;
  paymentMethodKind?: PaymentMethodKind;
  senderAccountNumber: string;
  senderAccountName: string;
  transactionRef: string;
  transactionRefKey: string;
  paymentDate: string;
  hasScreenshot: boolean;
  status: ManualPaymentStatus;
  accessGranted?: boolean;
  accessGrantedAt?: string | null;
  accessGrantedByUid?: string | null;
  rejectionReason: string | null;
  reviewedByUid: string | null;
  reviewedByEmail: string | null;
  reviewedAt: string | null;
  submittedAt: string;
  createdAt?: string | null;
  updatedAt?: string | null;
}

export interface UserNotificationRecord {
  id: string;
  userId: string;
  type:
    | 'payment_approved'
    | 'payment_rejected'
    | 'premium_activated'
    | 'premium_extended'
    | 'access_revoked'
    | 'premium_revoked'
    | 'movie_available'
    | 'system';
  title: string;
  message: string;
  relatedRequestId?: string | null;
  movieId?: string | null;
  movieTitle?: string | null;
  moviePoster?: string | null;
  actionUrl?: string | null;
  releaseEventId?: string | null;
  read: boolean;
  readAt?: string | null;
  createdAt: string;
  updatedAt?: string | null;
}

export interface PaymentScreenshotRecord {
  requestId: string;
  userId: string;
  dataUrl: string;
  mimeType: 'image/jpeg' | 'image/png' | 'image/webp';
  byteSize: number;
}

export interface SubmitPaymentRequestInput {
  planId?: string;
  userEmail: string;
  profileName: string;
  paymentMethod: ManualPaymentMethod;
  senderAccountNumber: string;
  senderAccountName: string;
  transactionRef: string;
  paymentDate: string;
  screenshotDataUrl?: string | null;
}

export type ContentAccessTier = 'free' | 'standard' | 'premium' | 'admin_only';

export type ResolvedContentAccessTier = ContentAccessTier | 'unconfigured';

export type EpisodeAccessOverride = 'inherit' | ContentAccessTier;

export type QualityAccessMode = 'free' | 'plans' | 'mega_unlock' | 'grant_only';

export interface QualityAccessRule {
  mode: QualityAccessMode;
  planIds: string[];
  allowMegaUnlock: boolean;
  /** Default false — downloads stay OFF per quality until Admin enables them. */
  downloadEnabled?: boolean;
  /** Default true — allows Admin to temporarily disable an individual quality variant. */
  enabled?: boolean;
  /** True when explicitly edited by Admin; future AI scans must not overwrite it. */
  manualOverride?: boolean;
  /** Tracks origin of the rule so AI vs manual decisions remain transparent. */
  source?: 'ai' | 'manual' | 'default';
  /** Convenience normalized tier derived from mode/planIds for UI & reporting. */
  requiredTier?: 'free' | 'standard' | 'premium';
}

export type MovieAdMode = 'global' | 'enabled' | 'disabled';

export type DownloadAccessMode = 'free' | 'standard' | 'premium' | 'disabled';

export interface ContentMonetizationConfig {
  id: 'monetization';
  explicitFreeMovies?: Record<string, boolean>;
  explicitFreeSeries?: Record<string, boolean>;
  standardMovies?: Record<string, boolean>;
  standardSeries?: Record<string, boolean>;
  adminOnlyMovies?: Record<string, boolean>;
  adminOnlySeries?: Record<string, boolean>;
  premiumMovies: Record<string, boolean>;
  premiumSeries: Record<string, boolean>;
  episodeOverrides: Record<string, ContentAccessTier>;
  premiumCategories: Record<string, boolean>;
  moviePlanAccess: Record<string, string[]>;
  seriesPlanAccess: Record<string, string[]>;
  episodePlanAccess: Record<string, string[]>;
  categoryPlanAccess: Record<string, string[]>;
  sectionPlanAccess: Record<string, string[]>;
  megaUnlockMovies?: Record<string, boolean>;
  megaUnlockSeries?: Record<string, boolean>;
  megaUnlockEpisodes?: Record<string, boolean>;
  movieQualityRules: Record<string, Record<string, QualityAccessRule>>;
  episodeQualityRules: Record<string, Record<string, QualityAccessRule>>;
  movieDownloadRules?: Record<string, DownloadAccessMode>;
  seriesDownloadRules?: Record<string, DownloadAccessMode>;
  episodeDownloadRules?: Record<string, DownloadAccessMode>;
  defaultNewContentAccess?: ContentAccessTier | 'unconfigured';
  defaultNewContentDownload?: DownloadAccessMode;
  movieAdSettings: Record<string, MovieAdMode>;
  globalAdsEnabled: boolean;
  updatedAt?: string;
}

export interface WatchAccessCheckRequest {
  movieId: string;
  contentType: 'movie' | 'tv';
  seasonNumber?: number;
  episodeNumber?: number;
  qualityLabel?: string;
  genres?: string[];
  category?: string;
}

export interface WatchAccessCheckResult {
  allowed: boolean;
  requiredTier: ContentAccessTier;
  tier: MembershipTier;
  status: MembershipStatus;
  isBasic: boolean;
  isExpired: boolean;
  grantedVia?: 'free' | 'plan' | 'individual_grant' | 'mega_unlock' | 'admin' | null;
  requiredPlanIds?: string[];
  requiresMegaUnlock?: boolean;
  reason:
    | 'allowed_free'
    | 'allowed_standard'
    | 'allowed_premium'
    | 'allowed_grant'
    | 'allowed_mega_unlock'
    | 'allowed_admin'
    | 'requires_standard_movie'
    | 'requires_standard_series'
    | 'requires_standard_episode'
    | 'requires_premium_movie'
    | 'requires_premium_series'
    | 'requires_premium_episode'
    | 'requires_premium_category'
    | 'requires_premium_quality'
    | 'requires_specific_plan'
    | 'requires_mega_unlock'
    | 'requires_individual_grant'
    | 'admin_only_content'
    | 'disabled_quality'
    | 'expired_membership'
    | 'invalid_request';
  sourceRule?:
    | 'free'
    | 'standard'
    | 'movie'
    | 'series'
    | 'episode_override'
    | 'category'
    | 'quality'
    | 'grant'
    | 'mega_unlock'
    | 'admin_only';
  message: string;
}

export interface QualityLockDescriptor {
  label: string;
  qualityKey: string;
  allowed: boolean;
  enabled?: boolean;
  downloadEnabled?: boolean;
  requiredTier?: 'free' | 'standard' | 'premium';
  mode: QualityAccessMode;
  requiredPlanIds: string[];
  requiredPlanNames: string[];
  requiresMegaUnlock: boolean;
  requiresIndividualGrant: boolean;
  grantedVia?: 'free' | 'plan' | 'individual_grant' | 'mega_unlock' | null;
  message: string;
}

export interface DownloadAccessCheckResult {
  allowed: boolean;
  requiredTier: DownloadAccessMode;
  userTier: 'free' | 'standard' | 'premium';
  reason:
    | 'allowed'
    | 'requires_paid_plan'
    | 'requires_standard'
    | 'requires_universal_premium'
    | 'disabled'
    | 'invalid_request';
  message: string;
  downloadUrl?: string;
  filename?: string;
  providerName?: string;
}
