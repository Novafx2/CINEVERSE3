import type {
  AccessCheckResult,
  BasicBadgeStyle,
  BasicPlanAvailability,
  ContentAccessTier,
  ContentMonetizationConfig,
  EarlyAccessFeatureDefinition,
  EarlyAccessFeatureId,
  EffectiveMembershipState,
  EpisodeAccessOverride,
  ExclusiveSectionDefinition,
  ExclusiveSectionId,
  FeatureAccessMode,
  MegaUnlockConfig,
  MembershipConfig,
  MembershipCurrency,
  MembershipEntitlement,
  MembershipPaymentRecord,
  MembershipStatsSummary,
  MembershipStatus,
  MembershipTier,
  MovieAdMode,
  PaymentMethodConfig,
  PaymentMethodKind,
  PaymentSettings,
  PublicMemberBadgeRecord,
  QualityAccessMode,
  QualityAccessRule,
  QualityLockDescriptor,
  ResolvedContentAccessTier,
  SubscriptionPlan,
  SubscriptionPlansConfig,
  UserContentGrant,
  UserGrantTargetKind,
  WatchAccessCheckResult,
  DownloadAccessMode,
  DownloadAccessCheckResult
} from '../types/membership';
import type { MovieItem, QualitySource, StreamingConfig } from '../types/movie';

export const EXCLUSIVE_SECTION_IDS: ReadonlyArray<ExclusiveSectionId> = [
  'collections',
  'early_trailers',
  'world_spotlights',
  'member_lounge'
];

export const EARLY_ACCESS_FEATURE_IDS: ReadonlyArray<EarlyAccessFeatureId> = [
  'enhanced_member_card',
  'smart_watchlist_filters',
  'beta_discovery_hub'
];

export const VALID_BADGE_STYLES: ReadonlyArray<BasicBadgeStyle> = [
  'purple_glow',
  'obsidian_crown',
  'minimal_pill',
  'gold_standard',
  'diamond_premium'
];

export const EXCLUSIVE_SECTION_CATALOG: ReadonlyArray<ExclusiveSectionDefinition> = [
  {
    id: 'collections',
    title: 'Curated Collections',
    description: 'Themed director marathons, festival roundups, and mood-based watchlists.',
    previewSummary: 'Browse handpicked cinema collections organized by genre, era, and mood.'
  },
  {
    id: 'early_trailers',
    title: 'Insider Previews',
    description: 'Editorial spotlights on upcoming releases, teasers, and production notes.',
    previewSummary: 'Preview curated upcoming release highlights and seasonal cinema calendars.'
  },
  {
    id: 'world_spotlights',
    title: 'Global Cinema Spotlights',
    description: 'Deep-dive regional film highlights celebrating international storytellers.',
    previewSummary: 'Explore featured regional spotlights from world cinema archives.'
  },
  {
    id: 'member_lounge',
    title: 'Members Lounge',
    description: 'Dedicated CINEVERSE hub with plan perks, curated drops, and member updates.',
    previewSummary: 'Access your member lounge announcements, drops, and upcoming perks.'
  }
];

export const EARLY_ACCESS_FEATURE_CATALOG: ReadonlyArray<EarlyAccessFeatureDefinition> = [
  {
    id: 'enhanced_member_card',
    title: 'Enhanced Member Card Styling',
    description: 'Elevated CINEVERSE PREMIUM badge and crown accent across your member card.',
    previewSummary: 'Displays the upgraded CINEVERSE PREMIUM crown badge on your header and profile card.'
  },
  {
    id: 'smart_watchlist_filters',
    title: 'Smart Watchlist Filters',
    description: 'Filter your saved watchlist quickly by movies, TV series, and quick search.',
    previewSummary: 'Quickly filter and search large personal watchlists by format or title.'
  },
  {
    id: 'beta_discovery_hub',
    title: 'Beta Discovery Preview',
    description: 'First look at experimental discovery layouts before public release.',
    previewSummary: 'Try early discovery improvements and upcoming browsing refinements.'
  }
];

export const DEFAULT_FREE_WATCHLIST_LIMIT = 25;
export const DEFAULT_BASIC_WATCHLIST_LIMIT = 200;
export const MIN_WATCHLIST_LIMIT = 1;
export const MAX_FREE_WATCHLIST_LIMIT = 500;
export const MAX_BASIC_WATCHLIST_LIMIT = 2000;
export const DEFAULT_BADGE_LABEL = 'PREMIUM';
export const DEFAULT_PREMIUM_PLAN_NAME = 'CINEVERSE PREMIUM ACCESS';
export const DEFAULT_PREMIUM_PRICE_PKR = 1500;
export const DEFAULT_PREMIUM_DURATION_DAYS = 30;

export const DEFAULT_JAZZCASH_LOGO_URL = '/assets/payments/jazzcash-mark.png';
export const DEFAULT_EASYPAISA_LOGO_URL = '/assets/payments/easypaisa-mark.svg';

export const DEFAULT_CONTENT_MONETIZATION: ContentMonetizationConfig = {
  id: 'monetization',
  explicitFreeMovies: {},
  explicitFreeSeries: {},
  standardMovies: {},
  standardSeries: {},
  adminOnlyMovies: {},
  adminOnlySeries: {},
  premiumMovies: {},
  premiumSeries: {},
  episodeOverrides: {},
  premiumCategories: {},
  moviePlanAccess: {},
  seriesPlanAccess: {},
  episodePlanAccess: {},
  categoryPlanAccess: {},
  sectionPlanAccess: {},
  megaUnlockMovies: {},
  megaUnlockSeries: {},
  megaUnlockEpisodes: {},
  movieQualityRules: {},
  episodeQualityRules: {},
  movieDownloadRules: {},
  seriesDownloadRules: {},
  episodeDownloadRules: {},
  defaultNewContentAccess: 'standard',
  defaultNewContentDownload: 'disabled',
  movieAdSettings: {},
  globalAdsEnabled: true
};

export const VALID_CURRENCIES: ReadonlyArray<MembershipCurrency> = [
  'USD',
  'EUR',
  'GBP',
  'PKR',
  'INR',
  'AED'
];

export const VALID_PLAN_AVAILABILITIES: ReadonlyArray<BasicPlanAvailability> = [
  'coming_soon',
  'available',
  'paused'
];

export const DEFAULT_BASIC_PLAN_DURATION_DAYS = 30;
export const MIN_PLAN_DURATION_DAYS = 1;
export const MAX_PLAN_DURATION_DAYS = 366;
export const MAX_PLAN_PRICE = 99999;
export const MAX_PLAN_BENEFITS = 8;
export const MAX_BENEFIT_LENGTH = 120;

export const DEFAULT_BASIC_PLAN_BENEFITS: ReadonlyArray<string> = [
  'Movie & Series Download Access',
  'AFTER DARK 18+ Section Access',
  '30 Days Full Premium Validity',
  'Exclusive CINEVERSE PREMIUM Member Badge'
];

export const DEFAULT_MEGA_UNLOCK_CONFIG: MegaUnlockConfig = {
  id: 'megaUnlock',
  enabled: false,
  label: 'Mega Unlock',
  description: 'Special entitlement pack covering admin-selected titles and high-resolution streams.',
  qualities: [],
  movieIds: [],
  seriesIds: [],
  episodeKeys: [],
  autoIncludedPlanIds: []
};

export const DEFAULT_PAYMENT_METHODS: ReadonlyArray<PaymentMethodConfig> = [
  {
    id: 'jazzcash',
    name: 'JazzCash',
    kind: 'qr',
    logoUrl: DEFAULT_JAZZCASH_LOGO_URL,
    qrUrl: '',
    recipientName: '',
    accountNumber: '',
    instructions:
      'Send the exact plan amount using JazzCash, then submit your Transaction ID and account details below. Never share your MPIN, OTP, or password.',
    currency: 'PKR',
    enabled: true,
    order: 0
  },
  {
    id: 'easypaisa',
    name: 'Easypaisa',
    kind: 'qr',
    logoUrl: DEFAULT_EASYPAISA_LOGO_URL,
    qrUrl: '',
    recipientName: '',
    accountNumber: '',
    instructions:
      'Send the exact plan amount using Easypaisa, then submit your Transaction ID and account details below. Never share your PIN, OTP, or password.',
    currency: 'PKR',
    enabled: true,
    order: 1
  }
];

export const DEFAULT_PAYMENT_SETTINGS: PaymentSettings = {
  id: 'global',
  jazzcashEnabled: true,
  jazzcashRecipientName: '',
  jazzcashAccountNumber: '',
  jazzcashQrUrl: '',
  jazzcashInstructions:
    'Send the exact plan amount using JazzCash, then submit your Transaction ID and account details below. Never share your MPIN, OTP, or password.',
  easypaisaEnabled: true,
  easypaisaRecipientName: '',
  easypaisaAccountNumber: '',
  easypaisaQrUrl: '',
  easypaisaInstructions:
    'Send the exact plan amount using Easypaisa, then submit your Transaction ID and account details below. Never share your PIN, OTP, or password.',
  methods: DEFAULT_PAYMENT_METHODS.map((m) => ({ ...m }))
};

export const DEFAULT_MEMBERSHIP_CONFIG: MembershipConfig = {
  id: 'global',
  exclusiveSectionsEnabled: false,
  exclusiveSections: {
    collections: false,
    early_trailers: false,
    world_spotlights: false,
    member_lounge: false
  },
  earlyAccessFeatures: {
    enhanced_member_card: 'public',
    smart_watchlist_filters: 'public',
    beta_discovery_hub: 'public'
  },
  freeWatchlistLimit: DEFAULT_FREE_WATCHLIST_LIMIT,
  basicWatchlistLimit: DEFAULT_BASIC_WATCHLIST_LIMIT,
  badgeEnabled: true,
  badgeStyle: 'purple_glow',
  badgeGlow: true,
  badgeLabel: DEFAULT_BADGE_LABEL,
  basicPlanEnabled: true,
  basicPlanDurationDays: DEFAULT_BASIC_PLAN_DURATION_DAYS,
  basicPlanPrice: DEFAULT_PREMIUM_PRICE_PKR,
  basicPlanCurrency: 'PKR',
  basicPlanBenefits: [...DEFAULT_BASIC_PLAN_BENEFITS],
  basicPlanAvailability: 'available',
  premiumPlanName: DEFAULT_PREMIUM_PLAN_NAME
};

export const FREE_MEMBERSHIP_STATE: EffectiveMembershipState = {
  tier: 'free',
  tierLevel: 'free',
  status: 'none',
  isBasic: false,
  isStandard: false,
  isUniversalPremium: false,
  hasDownloadAccess: false,
  hasAfterDarkAccess: false,
  isCancelled: false,
  isExpired: false,
  planId: 'free_browsing',
  planName: 'FREE ACCESS',
  startedAt: null,
  expiresAt: null,
  autoRenew: false,
  renewalInfo:
    'Regular streaming is free on CINEVERSE. Upgrade to CINEVERSE PREMIUM ACCESS (PKR 1,500 / 30 Days) to unlock Downloads and After Dark 18+.',
  source: 'default',
  verifiedByServer: false,
  devTestOverrideActive: false
};

export function clampWatchlistLimit(value: unknown, fallback: number, min: number, max: number): number {
  const numeric = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(numeric)) return fallback;
  return Math.max(min, Math.min(max, Math.round(numeric)));
}

export function normalizeBadgeLabel(raw: unknown): string {
  if (typeof raw !== 'string') return DEFAULT_BADGE_LABEL;
  const cleaned = raw.trim().replace(/\s+/g, ' ').slice(0, 20);
  if (!cleaned || cleaned.toUpperCase() === 'BASIC') return DEFAULT_BADGE_LABEL;
  return cleaned;
}

export function normalizePremiumPlanName(raw: unknown): string {
  if (typeof raw !== 'string') return DEFAULT_PREMIUM_PLAN_NAME;
  const cleaned = raw
    .trim()
    .replace(/\s+/g, ' ')
    .replace(/\bBASIC\b/gi, 'PREMIUM')
    .slice(0, 60);
  return cleaned || DEFAULT_PREMIUM_PLAN_NAME;
}

export function normalizeCategoryKey(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 64);
}

export function normalizeQualityKey(raw: string): string {
  return raw.trim().toLowerCase().replace(/\s+/g, '').slice(0, 32);
}

export function normalizePlanId(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  return raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 64);
}

export function normalizePaymentMethodId(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  return raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 40);
}

export function buildEpisodeOverrideKey(
  seriesId: string,
  seasonNumber: number,
  episodeNumber: number
): string {
  const safeSeries = seriesId.trim().slice(0, 128);
  const s = Math.max(0, Math.floor(Number.isFinite(seasonNumber) ? seasonNumber : 0));
  const e = Math.max(0, Math.floor(Number.isFinite(episodeNumber) ? episodeNumber : 0));
  return `${safeSeries}__s${s}_e${e}`;
}

export function isTitleWebSeries(movie: Pick<MovieItem, 'type' | 'contentFormat' | 'genres' | 'filmIndustry'>): boolean {
  if (movie.contentFormat === 'web_series') return true;
  if (movie.type !== 'tv') return false;
  const genresHit = (movie.genres || []).some((g) => g.toLowerCase().includes('web series'));
  const industryHit = (movie.filmIndustry || '').toLowerCase().includes('web series');
  return genresHit || industryHit;
}

export function sanitizeHttpsImageUrl(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  const trimmed = raw.trim();
  if (!trimmed) return '';
  if (trimmed.startsWith('/assets/payments/') && trimmed.length <= 250) {
    return trimmed;
  }
  if (/^data:image\/(?:jpeg|png|webp|svg\+xml);base64,[A-Za-z0-9+/=]+$/.test(trimmed)) {
    return trimmed.length <= 250_000 ? trimmed : '';
  }
  if (trimmed.length > 1000) return '';
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' ? parsed.toString() : '';
  } catch {
    return '';
  }
}

export function sanitizeHttpsExternalUrl(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  const trimmed = raw.trim().slice(0, 1000);
  if (!trimmed) return '';
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' ? parsed.toString() : '';
  } catch {
    return '';
  }
}

export function getRecommendedQualityTierForLabel(label: string): 'free' | 'standard' | 'premium' {
  const key = normalizeQualityKey(label);
  if (key.includes('360') || key.includes('240') || key.includes('144')) return 'free';
  if (key.includes('480')) return 'standard';
  if (
    key.includes('720') ||
    key.includes('1080') ||
    key.includes('1440') ||
    key.includes('2160') ||
    key.includes('4k') ||
    key.includes('uhd')
  ) {
    return 'premium';
  }
  return 'premium';
}

export function getRecommendedQualityRuleForLabel(
  label: string,
  source: 'ai' | 'manual' | 'default' = 'default'
): QualityAccessRule {
  const tier = getRecommendedQualityTierForLabel(label);
  if (tier === 'free') {
    return {
      mode: 'free',
      planIds: [],
      allowMegaUnlock: false,
      downloadEnabled: false,
      enabled: true,
      manualOverride: false,
      source,
      requiredTier: 'free'
    };
  }
  if (tier === 'standard') {
    return {
      mode: 'plans',
      planIds: ['standard_monthly', 'premium_monthly'],
      allowMegaUnlock: true,
      downloadEnabled: false,
      enabled: true,
      manualOverride: false,
      source,
      requiredTier: 'standard'
    };
  }
  return {
    mode: 'plans',
    planIds: ['premium_monthly'],
    allowMegaUnlock: true,
    downloadEnabled: false,
    enabled: true,
    manualOverride: false,
    source,
    requiredTier: 'premium'
  };
}

export function resolveQualityRuleTier(rule: QualityAccessRule | undefined): 'free' | 'standard' | 'premium' {
  if (!rule) return 'free';
  if (rule.requiredTier === 'free' || rule.requiredTier === 'standard' || rule.requiredTier === 'premium') {
    return rule.requiredTier;
  }
  if (rule.mode === 'free') return 'free';
  if (rule.mode === 'plans' && rule.planIds.includes('standard_monthly')) return 'standard';
  return 'premium';
}

export function normalizeQualityAccessRule(raw: unknown): QualityAccessRule | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const obj = raw as Record<string, unknown>;
  const mode: QualityAccessMode =
    obj.mode === 'plans' || obj.mode === 'mega_unlock' || obj.mode === 'grant_only'
      ? obj.mode
      : 'free';
  const planIds = Array.isArray(obj.planIds)
    ? Array.from(
        new Set(
          obj.planIds
            .map((p) => normalizePlanId(p))
            .filter((p) => p.length > 0)
        )
      ).slice(0, 30)
    : [];
  const allowMegaUnlock = obj.allowMegaUnlock === true || mode === 'mega_unlock';
  const out: QualityAccessRule = { mode, planIds, allowMegaUnlock };
  if (typeof obj.downloadEnabled === 'boolean') out.downloadEnabled = obj.downloadEnabled;
  if (typeof obj.enabled === 'boolean') out.enabled = obj.enabled;
  if (typeof obj.manualOverride === 'boolean') out.manualOverride = obj.manualOverride;
  if (obj.source === 'ai' || obj.source === 'manual' || obj.source === 'default') out.source = obj.source;
  if (obj.requiredTier === 'free' || obj.requiredTier === 'standard' || obj.requiredTier === 'premium') {
    out.requiredTier = obj.requiredTier;
  }
  return out;
}

export function normalizeContentMonetization(raw: unknown): ContentMonetizationConfig {
  const input = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};

  const normalizeBoolMap = (src: unknown): Record<string, boolean> => {
    const out: Record<string, boolean> = {};
    if (!src || typeof src !== 'object' || Array.isArray(src)) return out;
    for (const [key, val] of Object.entries(src as Record<string, unknown>)) {
      const cleanKey = key.trim().slice(0, 160);
      if (cleanKey && val === true) {
        out[cleanKey] = true;
      }
    }
    return out;
  };

  const normalizePlanAccessMap = (
    src: unknown,
    keyNormalizer?: (k: string) => string
  ): Record<string, string[]> => {
    const out: Record<string, string[]> = {};
    if (!src || typeof src !== 'object' || Array.isArray(src)) return out;
    for (const [key, val] of Object.entries(src as Record<string, unknown>)) {
      const cleanKey = keyNormalizer ? keyNormalizer(key) : key.trim().slice(0, 180);
      if (!cleanKey || !Array.isArray(val)) continue;
      const cleanPlans = Array.from(
        new Set(val.map((p) => normalizePlanId(p)).filter((p) => p.length > 0))
      ).slice(0, 30);
      if (cleanPlans.length > 0) {
        out[cleanKey] = cleanPlans;
      }
    }
    return out;
  };

  const normalizeQualityRulesMap = (
    src: unknown
  ): Record<string, Record<string, QualityAccessRule>> => {
    const out: Record<string, Record<string, QualityAccessRule>> = {};
    if (!src || typeof src !== 'object' || Array.isArray(src)) return out;
    for (const [targetKey, rulesObj] of Object.entries(src as Record<string, unknown>)) {
      const cleanTarget = targetKey.trim().slice(0, 180);
      if (!cleanTarget || !rulesObj || typeof rulesObj !== 'object' || Array.isArray(rulesObj)) {
        continue;
      }
      const perQuality: Record<string, QualityAccessRule> = {};
      for (const [qKey, ruleVal] of Object.entries(rulesObj as Record<string, unknown>)) {
        const cleanQKey = normalizeQualityKey(qKey);
        const parsedRule = normalizeQualityAccessRule(ruleVal);
        if (
          cleanQKey &&
          parsedRule &&
          (parsedRule.mode !== 'free' ||
            parsedRule.allowMegaUnlock ||
            typeof parsedRule.downloadEnabled === 'boolean' ||
            parsedRule.enabled === false ||
            parsedRule.manualOverride === true ||
            parsedRule.source === 'manual' ||
            parsedRule.source === 'ai')
        ) {
          perQuality[cleanQKey] = parsedRule;
        }
      }
      if (Object.keys(perQuality).length > 0) {
        out[cleanTarget] = perQuality;
      }
    }
    return out;
  };

  const rawCategories =
    input.premiumCategories && typeof input.premiumCategories === 'object' && !Array.isArray(input.premiumCategories)
      ? (input.premiumCategories as Record<string, unknown>)
      : {};
  const premiumCategories: Record<string, boolean> = {};
  for (const [key, val] of Object.entries(rawCategories)) {
    const cleanKey = normalizeCategoryKey(key);
    if (cleanKey && val === true) {
      premiumCategories[cleanKey] = true;
    }
  }

  const rawOverrides =
    input.episodeOverrides && typeof input.episodeOverrides === 'object' && !Array.isArray(input.episodeOverrides)
      ? (input.episodeOverrides as Record<string, unknown>)
      : {};
  const episodeOverrides: Record<string, ContentAccessTier> = {};
  for (const [key, val] of Object.entries(rawOverrides)) {
    const cleanKey = key.trim().slice(0, 180);
    if (cleanKey && (val === 'free' || val === 'standard' || val === 'premium' || val === 'admin_only')) {
      episodeOverrides[cleanKey] = val;
    }
  }

  const rawAdSettings =
    input.movieAdSettings && typeof input.movieAdSettings === 'object' && !Array.isArray(input.movieAdSettings)
      ? (input.movieAdSettings as Record<string, unknown>)
      : {};
  const movieAdSettings: Record<string, MovieAdMode> = {};
  for (const [key, val] of Object.entries(rawAdSettings)) {
    const cleanKey = key.trim().slice(0, 160);
    if (cleanKey && (val === 'enabled' || val === 'disabled')) {
      movieAdSettings[cleanKey] = val;
    }
  }

  const normalizeDownloadRulesMap = (src: unknown): Record<string, DownloadAccessMode> => {
    const out: Record<string, DownloadAccessMode> = {};
    if (!src || typeof src !== 'object' || Array.isArray(src)) return out;
    for (const [key, val] of Object.entries(src as Record<string, unknown>)) {
      const cleanKey = key.trim().slice(0, 180);
      if (cleanKey && (val === 'free' || val === 'standard' || val === 'premium' || val === 'disabled')) {
        out[cleanKey] = val;
      }
    }
    return out;
  };

  return {
    id: 'monetization',
    explicitFreeMovies: normalizeBoolMap(input.explicitFreeMovies),
    explicitFreeSeries: normalizeBoolMap(input.explicitFreeSeries),
    standardMovies: normalizeBoolMap(input.standardMovies),
    standardSeries: normalizeBoolMap(input.standardSeries),
    adminOnlyMovies: normalizeBoolMap(input.adminOnlyMovies),
    adminOnlySeries: normalizeBoolMap(input.adminOnlySeries),
    premiumMovies: normalizeBoolMap(input.premiumMovies),
    premiumSeries: normalizeBoolMap(input.premiumSeries),
    episodeOverrides,
    premiumCategories,
    moviePlanAccess: normalizePlanAccessMap(input.moviePlanAccess),
    seriesPlanAccess: normalizePlanAccessMap(input.seriesPlanAccess),
    episodePlanAccess: normalizePlanAccessMap(input.episodePlanAccess),
    categoryPlanAccess: normalizePlanAccessMap(input.categoryPlanAccess, normalizeCategoryKey),
    sectionPlanAccess: normalizePlanAccessMap(input.sectionPlanAccess),
    megaUnlockMovies: normalizeBoolMap(input.megaUnlockMovies),
    megaUnlockSeries: normalizeBoolMap(input.megaUnlockSeries),
    megaUnlockEpisodes: normalizeBoolMap(input.megaUnlockEpisodes),
    movieQualityRules: normalizeQualityRulesMap(input.movieQualityRules),
    episodeQualityRules: normalizeQualityRulesMap(input.episodeQualityRules),
    movieDownloadRules: normalizeDownloadRulesMap(input.movieDownloadRules),
    seriesDownloadRules: normalizeDownloadRulesMap(input.seriesDownloadRules),
    episodeDownloadRules: normalizeDownloadRulesMap(input.episodeDownloadRules),
    defaultNewContentAccess:
      input.defaultNewContentAccess === 'free' ||
      input.defaultNewContentAccess === 'standard' ||
      input.defaultNewContentAccess === 'premium' ||
      input.defaultNewContentAccess === 'admin_only' ||
      input.defaultNewContentAccess === 'unconfigured'
        ? input.defaultNewContentAccess
        : 'standard',
    defaultNewContentDownload:
      input.defaultNewContentDownload === 'free' ||
      input.defaultNewContentDownload === 'standard' ||
      input.defaultNewContentDownload === 'premium' ||
      input.defaultNewContentDownload === 'disabled'
        ? input.defaultNewContentDownload
        : 'disabled',
    movieAdSettings,
    globalAdsEnabled: input.globalAdsEnabled !== false,
    updatedAt: typeof input.updatedAt === 'string' ? input.updatedAt : undefined
  };
}

export function normalizeTransactionRefKey(raw: string): string {
  return raw.trim().toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 80);
}

export function normalizePaymentMethodConfig(raw: unknown, fallbackOrder = 0): PaymentMethodConfig | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const obj = raw as Record<string, unknown>;
  const id = normalizePaymentMethodId(obj.id);
  const name = typeof obj.name === 'string' ? obj.name.trim().replace(/\s+/g, ' ').slice(0, 80) : '';
  if (!id || !name) return null;

  const kind: PaymentMethodKind =
    obj.kind === 'link' || obj.kind === 'qr' || obj.kind === 'other' ? obj.kind : 'qr';
  const defaultLogo =
    id === 'jazzcash'
      ? DEFAULT_JAZZCASH_LOGO_URL
      : id === 'easypaisa'
        ? DEFAULT_EASYPAISA_LOGO_URL
        : '';

  return {
    id,
    name,
    kind,
    otherTypeLabel:
      typeof obj.otherTypeLabel === 'string'
        ? obj.otherTypeLabel.trim().slice(0, 60)
        : undefined,
    logoUrl: sanitizeHttpsImageUrl(obj.logoUrl) || defaultLogo,
    externalUrl: sanitizeHttpsExternalUrl(obj.externalUrl),
    qrUrl: sanitizeHttpsImageUrl(obj.qrUrl),
    recipientName: typeof obj.recipientName === 'string' ? obj.recipientName.trim().slice(0, 120) : '',
    accountNumber: typeof obj.accountNumber === 'string' ? obj.accountNumber.trim().slice(0, 80) : '',
    accountDetails:
      typeof obj.accountDetails === 'string' ? obj.accountDetails.trim().slice(0, 500) : '',
    referenceLabel:
      typeof obj.referenceLabel === 'string' && obj.referenceLabel.trim()
        ? obj.referenceLabel.trim().slice(0, 80)
        : undefined,
    instructions:
      typeof obj.instructions === 'string' && obj.instructions.trim()
        ? obj.instructions.trim().slice(0, 800)
        : `Complete payment via ${name}, then enter your reference details below for verification.`,
    currency:
      typeof obj.currency === 'string' && obj.currency.trim()
        ? obj.currency.trim().toUpperCase().slice(0, 12)
        : undefined,
    enabled: obj.enabled !== false,
    order:
      typeof obj.order === 'number' && Number.isFinite(obj.order)
        ? Math.max(0, Math.round(obj.order))
        : fallbackOrder
  };
}

export function normalizePaymentSettings(raw: unknown): PaymentSettings {
  const input = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};

  const legacyJazzcash: PaymentMethodConfig = {
    id: 'jazzcash',
    name: 'JazzCash',
    kind: 'qr',
    logoUrl: DEFAULT_JAZZCASH_LOGO_URL,
    qrUrl: sanitizeHttpsImageUrl(input.jazzcashQrUrl),
    recipientName:
      typeof input.jazzcashRecipientName === 'string'
        ? input.jazzcashRecipientName.trim().slice(0, 120)
        : '',
    accountNumber:
      typeof input.jazzcashAccountNumber === 'string'
        ? input.jazzcashAccountNumber.trim().slice(0, 40)
        : '',
    instructions:
      typeof input.jazzcashInstructions === 'string' && input.jazzcashInstructions.trim()
        ? input.jazzcashInstructions.trim().slice(0, 600)
        : DEFAULT_PAYMENT_SETTINGS.jazzcashInstructions,
    currency: 'PKR',
    enabled: input.jazzcashEnabled !== false,
    order: 0
  };

  const legacyEasypaisa: PaymentMethodConfig = {
    id: 'easypaisa',
    name: 'Easypaisa',
    kind: 'qr',
    logoUrl: DEFAULT_EASYPAISA_LOGO_URL,
    qrUrl: sanitizeHttpsImageUrl(input.easypaisaQrUrl),
    recipientName:
      typeof input.easypaisaRecipientName === 'string'
        ? input.easypaisaRecipientName.trim().slice(0, 120)
        : '',
    accountNumber:
      typeof input.easypaisaAccountNumber === 'string'
        ? input.easypaisaAccountNumber.trim().slice(0, 40)
        : '',
    instructions:
      typeof input.easypaisaInstructions === 'string' && input.easypaisaInstructions.trim()
        ? input.easypaisaInstructions.trim().slice(0, 600)
        : DEFAULT_PAYMENT_SETTINGS.easypaisaInstructions,
    currency: 'PKR',
    enabled: input.easypaisaEnabled !== false,
    order: 1
  };

  let methods: PaymentMethodConfig[] = [];
  if (Array.isArray(input.methods) && input.methods.length > 0) {
    const seen = new Set<string>();
    input.methods.forEach((m, idx) => {
      const parsed = normalizePaymentMethodConfig(m, idx);
      if (parsed && !seen.has(parsed.id)) {
        seen.add(parsed.id);
        methods.push(parsed);
      }
    });
  }

  if (methods.length === 0) {
    methods = [legacyJazzcash, legacyEasypaisa];
  } else {
    methods.sort((a, b) => a.order - b.order);
  }

  const jcFromList = methods.find((m) => m.id === 'jazzcash');
  const epFromList = methods.find((m) => m.id === 'easypaisa');

  return {
    id: 'global',
    jazzcashEnabled: jcFromList ? jcFromList.enabled : legacyJazzcash.enabled,
    jazzcashRecipientName: jcFromList ? jcFromList.recipientName || '' : legacyJazzcash.recipientName || '',
    jazzcashAccountNumber: jcFromList ? jcFromList.accountNumber || '' : legacyJazzcash.accountNumber || '',
    jazzcashQrUrl: jcFromList ? jcFromList.qrUrl || '' : legacyJazzcash.qrUrl || '',
    jazzcashInstructions: jcFromList ? jcFromList.instructions : legacyJazzcash.instructions,
    easypaisaEnabled: epFromList ? epFromList.enabled : legacyEasypaisa.enabled,
    easypaisaRecipientName: epFromList ? epFromList.recipientName || '' : legacyEasypaisa.recipientName || '',
    easypaisaAccountNumber: epFromList ? epFromList.accountNumber || '' : legacyEasypaisa.accountNumber || '',
    easypaisaQrUrl: epFromList ? epFromList.qrUrl || '' : legacyEasypaisa.qrUrl || '',
    easypaisaInstructions: epFromList ? epFromList.instructions : legacyEasypaisa.instructions,
    methods,
    updatedAt: typeof input.updatedAt === 'string' ? input.updatedAt : undefined
  };
}

export function normalizeBadgeStyle(raw: unknown): BasicBadgeStyle {
  return VALID_BADGE_STYLES.includes(raw as BasicBadgeStyle)
    ? (raw as BasicBadgeStyle)
    : 'purple_glow';
}

export function normalizePlanCurrency(raw: unknown): MembershipCurrency {
  return VALID_CURRENCIES.includes(raw as MembershipCurrency)
    ? (raw as MembershipCurrency)
    : 'USD';
}

export function normalizePlanAvailability(raw: unknown): BasicPlanAvailability {
  return VALID_PLAN_AVAILABILITIES.includes(raw as BasicPlanAvailability)
    ? (raw as BasicPlanAvailability)
    : 'coming_soon';
}

export function normalizePlanPrice(raw: unknown): number | null {
  if (raw === null || raw === undefined || raw === '') return null;
  const numeric = typeof raw === 'number' ? raw : Number(raw);
  if (!Number.isFinite(numeric) || numeric < 0 || numeric > MAX_PLAN_PRICE) return null;
  return Math.round(numeric * 100) / 100;
}

export function normalizePlanDurationDays(raw: unknown): number {
  return clampWatchlistLimit(
    raw,
    DEFAULT_BASIC_PLAN_DURATION_DAYS,
    MIN_PLAN_DURATION_DAYS,
    MAX_PLAN_DURATION_DAYS
  );
}

export function normalizeBasicPlanBenefits(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [...DEFAULT_BASIC_PLAN_BENEFITS];
  const cleaned = raw
    .filter((entry): entry is string => typeof entry === 'string')
    .map((entry) =>
      entry
        .trim()
        .replace(/\s+/g, ' ')
        .replace(/\bCINEVERSE BASIC\b/gi, 'CINEVERSE PREMIUM')
        .slice(0, MAX_BENEFIT_LENGTH)
    )
    .filter((entry) => entry.length > 0)
    .slice(0, MAX_PLAN_BENEFITS);
  return cleaned.length > 0 ? cleaned : [...DEFAULT_BASIC_PLAN_BENEFITS];
}

export const OFFICIAL_TIER_FREE: SubscriptionPlan = {
  id: 'free_browsing',
  slug: 'free-browsing',
  name: 'FREE BROWSING',
  subtitle: 'Free Forever',
  price: 0,
  currency: 'PKR',
  durationDays: 0,
  availability: 'available',
  enabled: true,
  archived: false,
  popularBadge: null,
  featured: false,
  order: 0,
  tierLevel: 'free',
  downloadAllowed: false,
  allowedQualities: ['360p', '480p'],
  watchlistLimit: DEFAULT_FREE_WATCHLIST_LIMIT,
  includesBadge: false,
  includesMegaUnlock: false,
  benefits: [
    'Browse the CINEVERSE movie and series catalog',
    'View movie details and available trailers',
    'Access content specifically marked FREE by Admin',
    'Restricted playback quality according to content permissions',
    'Watchlist access if enabled',
    'Continue Watching if enabled'
  ],
  restrictions: [
    'No access to Standard-only content',
    'No access to Premium-only content',
    'ALL movie, series and episode downloads require a paid eligible plan',
    'No access to Premium-only qualities',
    'No automatic access to Mega Unlock content'
  ]
};

export const OFFICIAL_TIER_STANDARD: SubscriptionPlan = {
  id: 'standard_monthly',
  slug: 'standard-plan',
  name: 'STANDARD PLAN',
  subtitle: 'Gold Level Access',
  price: 350,
  currency: 'PKR',
  durationDays: 30,
  availability: 'available',
  enabled: true,
  archived: false,
  popularBadge: 'GOLD LEVEL',
  featured: false,
  order: 1,
  tierLevel: 'standard',
  downloadAllowed: true,
  allowedQualities: ['360p', '480p'],
  watchlistLimit: 50,
  includesBadge: true,
  includesMegaUnlock: false,
  benefits: [
    'Access to Selected Movies & TV Series',
    'Available Video Qualities from 360p to 480p',
    'Watch Selected Free & Standard Content',
    'Access to Selected Episodes',
    'Smooth Streaming on Supported Devices',
    'Personal Watchlist Access',
    'Continue Watching Feature'
  ],
  restrictions: [
    'No automatic access to Universal Premium-only movies',
    'No automatic access to Premium-only episodes',
    'No access to 720p and higher qualities unless Admin explicitly allows it',
    'No access to Mega Unlock-exclusive content unless separately granted',
    'Downloads only when Admin enables Standard download permission for that content'
  ]
};

export const OFFICIAL_TIER_UNIVERSAL_PREMIUM: SubscriptionPlan = {
  id: 'premium_monthly',
  slug: 'cineverse-premium-access',
  name: 'CINEVERSE PREMIUM ACCESS',
  subtitle: 'Download & After Dark 18+ Pass',
  price: DEFAULT_PREMIUM_PRICE_PKR,
  currency: 'PKR',
  durationDays: DEFAULT_PREMIUM_DURATION_DAYS,
  availability: 'available',
  enabled: true,
  archived: false,
  popularBadge: 'PREMIUM PASS',
  featured: true,
  order: 0,
  tierLevel: 'premium',
  downloadAllowed: true,
  allowedQualities: ['360p', '480p', '720p', '1080p', '1440p', '4K'],
  watchlistLimit: DEFAULT_BASIC_WATCHLIST_LIMIT,
  includesBadge: true,
  includesMegaUnlock: true,
  benefits: [...DEFAULT_BASIC_PLAN_BENEFITS],
  restrictions: [
    'Regular movie & series streaming stays 100% free for all visitors',
    'Unlocks Movie & Series Download Access and AFTER DARK 18+ Section together',
    'AFTER DARK 18+ still requires 18+ age verification confirmation'
  ]
};

export function buildDefaultSubscriptionPlans(
  legacyConfig: MembershipConfig = DEFAULT_MEMBERSHIP_CONFIG
): SubscriptionPlan[] {
  return [
    {
      ...OFFICIAL_TIER_UNIVERSAL_PREMIUM,
      name: normalizePremiumPlanName(legacyConfig.premiumPlanName || OFFICIAL_TIER_UNIVERSAL_PREMIUM.name),
      price:
        typeof legacyConfig.basicPlanPrice === 'number' && legacyConfig.basicPlanPrice > 0
          ? legacyConfig.basicPlanPrice
          : DEFAULT_PREMIUM_PRICE_PKR,
      currency: 'PKR',
      durationDays:
        typeof legacyConfig.basicPlanDurationDays === 'number' && legacyConfig.basicPlanDurationDays > 0
          ? legacyConfig.basicPlanDurationDays
          : DEFAULT_PREMIUM_DURATION_DAYS,
      enabled: legacyConfig.basicPlanEnabled !== false,
      availability:
        legacyConfig.basicPlanAvailability === 'paused' ? 'paused' : 'available',
      benefits:
        legacyConfig.basicPlanBenefits && legacyConfig.basicPlanBenefits.length > 0
          ? [...legacyConfig.basicPlanBenefits]
          : [...DEFAULT_BASIC_PLAN_BENEFITS]
    }
  ];
}

export function normalizeSubscriptionPlan(raw: unknown, fallbackOrder = 0): SubscriptionPlan | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const obj = raw as Record<string, unknown>;
  const id = normalizePlanId(obj.id);
  const name = typeof obj.name === 'string' ? obj.name.trim().replace(/\s+/g, ' ').slice(0, 60) : '';
  if (!id || !name) return null;

  const allowedQualities = Array.isArray(obj.allowedQualities)
    ? Array.from(
        new Set(
          obj.allowedQualities
            .filter((q): q is string => typeof q === 'string' && q.trim().length > 0)
            .map((q) => q.trim().slice(0, 24))
        )
      ).slice(0, 12)
    : id === 'standard_monthly'
      ? ['360p', '480p']
      : id === 'free_browsing'
        ? ['360p', '480p']
        : ['360p', '480p', '720p', '1080p', '4K'];

  const restrictions = Array.isArray(obj.restrictions)
    ? obj.restrictions
        .filter((r): r is string => typeof r === 'string' && r.trim().length > 0)
        .map((r) => r.trim().slice(0, 140))
        .slice(0, 10)
    : id === 'standard_monthly'
      ? [...OFFICIAL_TIER_STANDARD.restrictions!]
      : id === 'free_browsing'
        ? [...OFFICIAL_TIER_FREE.restrictions!]
        : [...OFFICIAL_TIER_UNIVERSAL_PREMIUM.restrictions!];

  const tierLevel: 'free' | 'standard' | 'premium' =
    obj.tierLevel === 'free' || id === 'free_browsing'
      ? 'free'
      : obj.tierLevel === 'standard' || id === 'standard_monthly'
        ? 'standard'
        : 'premium';

  return {
    id,
    slug: normalizePlanId(obj.slug) || id.replace(/_/g, '-'),
    name,
    subtitle: typeof obj.subtitle === 'string' ? obj.subtitle.trim().slice(0, 80) : undefined,
    price: id === 'free_browsing' ? 0 : normalizePlanPrice(obj.price),
    currency: normalizePlanCurrency(obj.currency || 'PKR'),
    durationDays: id === 'free_browsing' ? 0 : normalizePlanDurationDays(obj.durationDays),
    availability: normalizePlanAvailability(obj.availability),
    enabled: obj.enabled !== false,
    archived: obj.archived === true,
    popularBadge:
      typeof obj.popularBadge === 'string' && obj.popularBadge.trim()
        ? obj.popularBadge.trim().slice(0, 28)
        : id === 'premium_monthly'
          ? 'MOST POPULAR'
          : id === 'standard_monthly'
            ? 'GOLD LEVEL'
            : null,
    featured: obj.featured === true || id === 'premium_monthly',
    order:
      typeof obj.order === 'number' && Number.isFinite(obj.order)
        ? Math.max(0, Math.round(obj.order))
        : fallbackOrder,
    benefits: normalizeBasicPlanBenefits(obj.benefits),
    restrictions,
    watchlistLimit: clampWatchlistLimit(
      obj.watchlistLimit,
      id === 'free_browsing' ? DEFAULT_FREE_WATCHLIST_LIMIT : DEFAULT_BASIC_WATCHLIST_LIMIT,
      MIN_WATCHLIST_LIMIT,
      MAX_BASIC_WATCHLIST_LIMIT
    ),
    includesBadge: id !== 'free_browsing' && obj.includesBadge !== false,
    includesMegaUnlock: obj.includesMegaUnlock === true,
    allowedQualities,
    tierLevel,
    downloadAllowed: id !== 'free_browsing'
  };
}

export function normalizeSubscriptionPlansConfig(
  raw: unknown,
  legacyConfig: MembershipConfig = DEFAULT_MEMBERSHIP_CONFIG
): SubscriptionPlansConfig {
  const input = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const list: SubscriptionPlan[] = [];
  const seen = new Set<string>();

  if (Array.isArray(input.plans)) {
    input.plans.forEach((entry, idx) => {
      const parsed = normalizeSubscriptionPlan(entry, idx);
      if (parsed && !seen.has(parsed.id)) {
        seen.add(parsed.id);
        list.push(parsed);
      }
    });
  }

  if (list.length === 0) {
    return {
      id: 'plans',
      plans: buildDefaultSubscriptionPlans(legacyConfig),
      updatedAt: typeof input.updatedAt === 'string' ? input.updatedAt : undefined
    };
  }

  list.sort((a, b) => a.order - b.order);

  return {
    id: 'plans',
    plans: list,
    updatedAt: typeof input.updatedAt === 'string' ? input.updatedAt : undefined
  };
}

export function normalizeMegaUnlockConfig(raw: unknown): MegaUnlockConfig {
  const input = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const cleanStrArr = (src: unknown, maxItems = 250, maxLen = 160, lower = false): string[] => {
    if (!Array.isArray(src)) return [];
    const out = new Set<string>();
    for (const item of src) {
      if (typeof item !== 'string') continue;
      const cleaned = (lower ? normalizeQualityKey(item) : item.trim()).slice(0, maxLen);
      if (cleaned) out.add(cleaned);
      if (out.size >= maxItems) break;
    }
    return Array.from(out);
  };

  return {
    id: 'megaUnlock',
    enabled: input.enabled === true,
    label:
      typeof input.label === 'string' && input.label.trim()
        ? input.label.trim().slice(0, 60)
        : DEFAULT_MEGA_UNLOCK_CONFIG.label,
    description:
      typeof input.description === 'string' && input.description.trim()
        ? input.description.trim().slice(0, 300)
        : DEFAULT_MEGA_UNLOCK_CONFIG.description,
    qualities: cleanStrArr(input.qualities, 20, 32, true),
    movieIds: cleanStrArr(input.movieIds, 500, 160),
    seriesIds: cleanStrArr(input.seriesIds, 500, 160),
    episodeKeys: cleanStrArr(input.episodeKeys, 1000, 180),
    autoIncludedPlanIds: cleanStrArr(input.autoIncludedPlanIds, 30, 64).map((p) => normalizePlanId(p)).filter(Boolean),
    updatedAt: typeof input.updatedAt === 'string' ? input.updatedAt : undefined
  };
}

export function normalizeUserContentGrant(id: string, raw: unknown): UserContentGrant | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const obj = raw as Record<string, unknown>;
  const userId = typeof obj.userId === 'string' ? obj.userId.trim().slice(0, 128) : '';
  const targetKind: UserGrantTargetKind =
    obj.targetKind === 'movie' ||
    obj.targetKind === 'series' ||
    obj.targetKind === 'episode' ||
    obj.targetKind === 'mega_unlock'
      ? obj.targetKind
      : 'movie';
  const contentId = typeof obj.contentId === 'string' ? obj.contentId.trim().slice(0, 160) : '';
  if (!userId || !contentId) return null;

  const qualities = Array.isArray(obj.qualities)
    ? Array.from(
        new Set(
          obj.qualities
            .filter((q): q is string => typeof q === 'string' && q.trim().length > 0)
            .map((q) => (q.trim() === '*' ? '*' : normalizeQualityKey(q)))
        )
      ).slice(0, 20)
    : ['*'];

  return {
    id,
    userId,
    userEmail: typeof obj.userEmail === 'string' ? obj.userEmail.trim().slice(0, 180) : '',
    userName: typeof obj.userName === 'string' ? obj.userName.trim().slice(0, 120) : '',
    targetKind,
    contentId,
    contentTitle: typeof obj.contentTitle === 'string' ? obj.contentTitle.trim().slice(0, 180) : contentId,
    seasonNumber:
      typeof obj.seasonNumber === 'number' && Number.isFinite(obj.seasonNumber)
        ? Math.max(0, Math.floor(obj.seasonNumber))
        : null,
    episodeNumber:
      typeof obj.episodeNumber === 'number' && Number.isFinite(obj.episodeNumber)
        ? Math.max(0, Math.floor(obj.episodeNumber))
        : null,
    qualities: qualities.length > 0 ? qualities : ['*'],
    permanent: obj.permanent === true || !obj.expiresAt,
    expiresAt: typeof obj.expiresAt === 'string' && obj.expiresAt.trim() ? obj.expiresAt.trim() : null,
    reason: typeof obj.reason === 'string' ? obj.reason.trim().slice(0, 240) : '',
    grantedByUid: typeof obj.grantedByUid === 'string' ? obj.grantedByUid.trim().slice(0, 128) : '',
    grantedByEmail: typeof obj.grantedByEmail === 'string' ? obj.grantedByEmail.trim().slice(0, 180) : '',
    grantedAt: typeof obj.grantedAt === 'string' ? obj.grantedAt : new Date().toISOString(),
    revokedAt: typeof obj.revokedAt === 'string' ? obj.revokedAt : null,
    revokedByUid: typeof obj.revokedByUid === 'string' ? obj.revokedByUid : null,
    status: obj.status === 'revoked' ? 'revoked' : 'active',
    updatedAt: typeof obj.updatedAt === 'string' ? obj.updatedAt : undefined
  };
}

export function isUserGrantActiveAt(grant: UserContentGrant, nowMs: number = Date.now()): boolean {
  if (grant.status === 'revoked') return false;
  if (grant.permanent || !grant.expiresAt) return true;
  const expiryMs = Date.parse(grant.expiresAt);
  if (!Number.isFinite(expiryMs)) return false;
  return expiryMs > nowMs;
}

export function formatPlanPrice(
  price: number | null,
  currency: MembershipCurrency,
  availability: BasicPlanAvailability
): string {
  if (availability === 'coming_soon' || price === null || !Number.isFinite(price)) {
    return 'Coming Soon';
  }
  const symbols: Record<MembershipCurrency, string> = {
    USD: '$',
    EUR: '€',
    GBP: '£',
    PKR: 'PKR ',
    INR: '₹',
    AED: 'AED '
  };
  const formattedAmount = Number.isInteger(price) ? String(price) : price.toFixed(2);
  return `${symbols[currency] || `${currency} `}${formattedAmount}`;
}

export function normalizeMembershipStatus(raw: unknown): MembershipStatus {
  if (
    raw === 'active' ||
    raw === 'cancelled' ||
    raw === 'expired' ||
    raw === 'pending' ||
    raw === 'suspended' ||
    raw === 'revoked'
  ) {
    return raw;
  }
  return 'none';
}

export function normalizeMembershipConfig(raw: unknown): MembershipConfig {
  const input = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const rawSections =
    input.exclusiveSections && typeof input.exclusiveSections === 'object'
      ? (input.exclusiveSections as Record<string, unknown>)
      : {};
  const rawFeatures =
    input.earlyAccessFeatures && typeof input.earlyAccessFeatures === 'object'
      ? (input.earlyAccessFeatures as Record<string, unknown>)
      : {};

  const freeWatchlistLimit = clampWatchlistLimit(
    input.freeWatchlistLimit,
    DEFAULT_FREE_WATCHLIST_LIMIT,
    MIN_WATCHLIST_LIMIT,
    MAX_FREE_WATCHLIST_LIMIT
  );
  const rawBasicLimit = clampWatchlistLimit(
    input.basicWatchlistLimit,
    DEFAULT_BASIC_WATCHLIST_LIMIT,
    MIN_WATCHLIST_LIMIT,
    MAX_BASIC_WATCHLIST_LIMIT
  );
  const basicWatchlistLimit = Math.max(freeWatchlistLimit, rawBasicLimit);

  const normalizeFeature = (key: EarlyAccessFeatureId): FeatureAccessMode =>
    rawFeatures[key] === 'basic_early_access' ? 'basic_early_access' : 'public';

  return {
    id: 'global',
    exclusiveSectionsEnabled: input.exclusiveSectionsEnabled === true,
    exclusiveSections: {
      collections: rawSections.collections === true,
      early_trailers: rawSections.early_trailers === true,
      world_spotlights: rawSections.world_spotlights === true,
      member_lounge: rawSections.member_lounge === true
    },
    earlyAccessFeatures: {
      enhanced_member_card: normalizeFeature('enhanced_member_card'),
      smart_watchlist_filters: normalizeFeature('smart_watchlist_filters'),
      beta_discovery_hub: normalizeFeature('beta_discovery_hub')
    },
    freeWatchlistLimit,
    basicWatchlistLimit,
    badgeEnabled: input.badgeEnabled !== false,
    badgeStyle: normalizeBadgeStyle(input.badgeStyle),
    badgeGlow: input.badgeGlow !== false,
    badgeLabel: normalizeBadgeLabel(input.badgeLabel),
    basicPlanEnabled: input.basicPlanEnabled !== false,
    basicPlanDurationDays: normalizePlanDurationDays(input.basicPlanDurationDays),
    basicPlanPrice: normalizePlanPrice(input.basicPlanPrice),
    basicPlanCurrency: normalizePlanCurrency(input.basicPlanCurrency),
    basicPlanBenefits: normalizeBasicPlanBenefits(input.basicPlanBenefits),
    basicPlanAvailability: normalizePlanAvailability(input.basicPlanAvailability),
    premiumPlanName: normalizePremiumPlanName(input.premiumPlanName),
    updatedAt: typeof input.updatedAt === 'string' ? input.updatedAt : undefined
  };
}

export function isExclusiveSectionId(value: unknown): value is ExclusiveSectionId {
  return typeof value === 'string' && EXCLUSIVE_SECTION_IDS.includes(value as ExclusiveSectionId);
}

export function isEarlyAccessFeatureId(value: unknown): value is EarlyAccessFeatureId {
  return typeof value === 'string' && EARLY_ACCESS_FEATURE_IDS.includes(value as EarlyAccessFeatureId);
}

export function formatMembershipDate(iso: string | null | undefined): string {
  if (!iso) return '—';
  const parsed = Date.parse(iso);
  if (!Number.isFinite(parsed)) return '—';
  return new Date(parsed).toLocaleDateString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric'
  });
}

function parseIsoTimestamp(raw: unknown): { iso: string | null; ms: number; valid: boolean } {
  if (typeof raw !== 'string' || !raw.trim()) {
    return { iso: null, ms: Number.NaN, valid: false };
  }
  const ms = Date.parse(raw.trim());
  if (!Number.isFinite(ms)) {
    return { iso: null, ms: Number.NaN, valid: false };
  }
  return { iso: new Date(ms).toISOString(), ms, valid: true };
}

/**
 * Evaluates the effective membership tier and badge eligibility from an authoritative record.
 * Preserves planId & planName for multi-plan checks while mapping legacy tier='basic' cleanly
 * to 'premium_monthly'.
 */
export function evaluateEffectiveMembership(
  entitlement: Partial<MembershipEntitlement> | null | undefined,
  nowMs: number = Date.now(),
  options?: { verifiedByServer?: boolean; devTestOverrideActive?: boolean }
): EffectiveMembershipState {
  const verifiedByServer = options?.verifiedByServer === true;
  const devTestOverrideActive = options?.devTestOverrideActive === true;

  const rawPlanId =
    typeof entitlement?.planId === 'string' && entitlement.planId.trim()
      ? normalizePlanId(entitlement.planId)
      : null;

  const isStandardTier =
    rawPlanId === 'standard_monthly' || entitlement?.tier === 'standard';

  const recordPlanId =
    rawPlanId ||
    (isStandardTier
      ? 'standard_monthly'
      : entitlement?.tier === 'basic' || entitlement?.tier === 'premium'
        ? 'premium_monthly'
        : 'free_browsing');

  const recordPlanName =
    typeof entitlement?.planName === 'string' && entitlement.planName.trim()
      ? entitlement.planName.trim().slice(0, 80)
      : recordPlanId === 'standard_monthly'
        ? 'STANDARD PLAN'
        : recordPlanId === 'free_browsing'
          ? 'FREE BROWSING'
          : DEFAULT_PREMIUM_PLAN_NAME;

  if (
    entitlement?.status === 'pending' ||
    entitlement?.status === 'suspended' ||
    entitlement?.status === 'revoked'
  ) {
    const started = parseIsoTimestamp(entitlement.startedAt);
    const expires = parseIsoTimestamp(entitlement.expiresAt);
    const isPending = entitlement.status === 'pending';
    const isRevoked = entitlement.status === 'revoked';
    return {
      tier: 'free',
      tierLevel: 'free',
      status: entitlement.status,
      isBasic: false,
      isStandard: false,
      isUniversalPremium: false,
      hasDownloadAccess: false,
      hasAfterDarkAccess: false,
      isCancelled: false,
      isExpired: false,
      planId: recordPlanId,
      planName: recordPlanName,
      startedAt: started.iso,
      expiresAt: expires.iso,
      autoRenew: false,
      renewalInfo:
        typeof entitlement.renewalInfo === 'string' && entitlement.renewalInfo.trim()
          ? entitlement.renewalInfo.trim().slice(0, 160)
          : isRevoked
            ? 'Premium access has been revoked by administrator.'
            : isPending
              ? 'Pending verification — Premium unlocks only after admin approval and access activation.'
              : 'Membership suspended by administrator.',
      source:
        entitlement.source === 'payment_verified' ||
        entitlement.source === 'admin_grant' ||
        entitlement.source === 'dev_test'
          ? entitlement.source
          : 'default',
      verifiedByServer,
      devTestOverrideActive
    };
  }

  const isPaidTier =
    entitlement?.tier === 'basic' ||
    entitlement?.tier === 'standard' ||
    entitlement?.tier === 'premium' ||
    (rawPlanId !== null && rawPlanId !== 'free_browsing');

  if (!entitlement || !isPaidTier) {
    const isExpired = entitlement?.status === 'expired';
    const isCancelled = entitlement?.status === 'cancelled';
    const started = parseIsoTimestamp(entitlement?.startedAt);
    const expires = parseIsoTimestamp(entitlement?.expiresAt);
    return {
      tier: 'free',
      tierLevel: 'free',
      status: isExpired ? 'expired' : isCancelled ? 'cancelled' : 'none',
      isBasic: false,
      isStandard: false,
      isUniversalPremium: false,
      hasDownloadAccess: false,
      hasAfterDarkAccess: false,
      isCancelled,
      isExpired,
      planId: 'free_browsing',
      planName: 'FREE ACCESS',
      startedAt: started.iso,
      expiresAt: expires.iso,
      autoRenew: false,
      renewalInfo:
        typeof entitlement?.renewalInfo === 'string' && entitlement.renewalInfo.trim()
          ? entitlement.renewalInfo.trim().slice(0, 160)
          : isExpired
            ? 'CINEVERSE PREMIUM ACCESS expired — renew to unlock Downloads and After Dark 18+.'
            : FREE_MEMBERSHIP_STATE.renewalInfo,
      source:
        entitlement?.source === 'payment_verified' ||
        entitlement?.source === 'admin_grant' ||
        entitlement?.source === 'dev_test'
          ? entitlement.source
          : 'default',
      verifiedByServer,
      devTestOverrideActive
    };
  }

  const started = parseIsoTimestamp(entitlement.startedAt);
  const rawExpiresStr = typeof entitlement.expiresAt === 'string' ? entitlement.expiresAt.trim() : '';
  const expires = parseIsoTimestamp(rawExpiresStr);
  const hasInvalidExpiry = rawExpiresStr.length > 0 && !expires.valid;
  const expiredByTime = expires.valid && expires.ms <= nowMs;
  const expiredByStatus = entitlement.status === 'expired';
  const isCancelled = entitlement.status === 'cancelled';
  const cancelledMissingExpiry = isCancelled && !expires.valid;
  const safeSource =
    entitlement.source === 'payment_verified' ||
    entitlement.source === 'admin_grant' ||
    entitlement.source === 'dev_test'
      ? entitlement.source
      : 'admin_grant';

  // When a paid membership expires, automatically revert the user's entitlement to Free
  if (expiredByTime || expiredByStatus || hasInvalidExpiry || cancelledMissingExpiry) {
    return {
      tier: 'free',
      tierLevel: 'free',
      status: 'expired',
      isBasic: false,
      isStandard: false,
      isUniversalPremium: false,
      hasDownloadAccess: false,
      hasAfterDarkAccess: false,
      isCancelled,
      isExpired: true,
      planId: 'free_browsing',
      planName: 'FREE ACCESS',
      startedAt: started.iso,
      expiresAt: expires.iso,
      autoRenew: false,
      renewalInfo: expires.iso
        ? `CINEVERSE PREMIUM ACCESS expired on ${formatMembershipDate(expires.iso)}. Renew to restore Downloads & After Dark 18+.`
        : 'CINEVERSE PREMIUM ACCESS expired — renew to restore Downloads & After Dark 18+.',
      source: safeSource,
      verifiedByServer,
      devTestOverrideActive
    };
  }

  if (entitlement.status === 'active' || (isCancelled && expires.valid && expires.ms > nowMs)) {
    const autoRenew = entitlement.status === 'active' && entitlement.autoRenew !== false;
    const planLabel = recordPlanName || DEFAULT_PREMIUM_PLAN_NAME;
    const defaultRenewalInfo = isCancelled
      ? `Cancelled — access remains active until ${formatMembershipDate(expires.iso)}.`
      : expires.iso
        ? `Active through ${formatMembershipDate(expires.iso)}.`
        : `Active ${planLabel}.`;

    const activeTier: MembershipTier = isStandardTier ? 'standard' : 'premium';
    const activeTierLevel: 'standard' | 'premium' = isStandardTier ? 'standard' : 'premium';
    const allowDownloads = entitlement.downloadAccess !== false;
    const allowAfterDark = entitlement.afterDarkAccess !== false;

    return {
      tier: activeTier,
      tierLevel: activeTierLevel,
      status: isCancelled ? 'cancelled' : 'active',
      isBasic: true,
      isStandard: isStandardTier,
      isUniversalPremium: !isStandardTier,
      hasDownloadAccess: allowDownloads,
      hasAfterDarkAccess: allowAfterDark,
      isCancelled,
      isExpired: false,
      planId: recordPlanId,
      planName: planLabel,
      startedAt: started.iso,
      expiresAt: expires.iso,
      autoRenew,
      renewalInfo:
        typeof entitlement.renewalInfo === 'string' && entitlement.renewalInfo.trim()
          ? entitlement.renewalInfo.trim().slice(0, 160)
          : defaultRenewalInfo,
      source: safeSource,
      verifiedByServer,
      devTestOverrideActive
    };
  }

  return {
    ...FREE_MEMBERSHIP_STATE,
    verifiedByServer,
    devTestOverrideActive
  };
}

export function shouldShowBasicBadge(
  membership: Pick<EffectiveMembershipState, 'isBasic' | 'planId'>,
  config: Pick<MembershipConfig, 'badgeEnabled'>,
  plans?: ReadonlyArray<SubscriptionPlan>
): boolean {
  if (!membership.isBasic || !config.badgeEnabled) return false;
  if (plans && membership.planId) {
    const matchedPlan = plans.find((p) => p.id === membership.planId);
    if (matchedPlan && matchedPlan.includesBadge === false) return false;
  }
  return true;
}

export function isPublicBadgeActive(
  record: Partial<PublicMemberBadgeRecord> | null | undefined,
  config: Pick<MembershipConfig, 'badgeEnabled'>,
  nowMs: number = Date.now()
): boolean {
  if (!config.badgeEnabled || !record) return false;
  const evaluated = evaluateEffectiveMembership(
    {
      userId: record.userId || '',
      tier:
        record.tier === 'standard'
          ? 'standard'
          : record.tier === 'premium'
            ? 'premium'
            : record.tier === 'basic'
              ? 'basic'
              : 'free',
      status: normalizeMembershipStatus(record.status),
      planId: record.planId ?? null,
      expiresAt: record.expiresAt ?? null
    },
    nowMs
  );
  return evaluated.isBasic;
}

export function computeMembershipStats(
  records: ReadonlyArray<Partial<MembershipEntitlement>>,
  payments: ReadonlyArray<MembershipPaymentRecord>,
  nowMs: number = Date.now(),
  totalUsersCount?: number
): MembershipStatsSummary {
  let activeBasicCount = 0;
  let standardCount = 0;
  let premiumCount = 0;
  let recordFreeCount = 0;
  let expiredCount = 0;
  let cancelledCount = 0;
  let pendingCount = 0;
  let suspendedCount = 0;

  for (const record of records) {
    if (record.status === 'pending') {
      pendingCount += 1;
      continue;
    }
    if (record.status === 'suspended') {
      suspendedCount += 1;
      continue;
    }
    const evaluated = evaluateEffectiveMembership(record, nowMs);
    if (evaluated.isBasic) {
      activeBasicCount += 1;
      if (evaluated.isStandard) {
        standardCount += 1;
      } else {
        premiumCount += 1;
      }
      if (evaluated.isCancelled) {
        cancelledCount += 1;
      }
    } else {
      recordFreeCount += 1;
      if (evaluated.isExpired) {
        expiredCount += 1;
      } else if (evaluated.isCancelled) {
        cancelledCount += 1;
      }
    }
  }

  const verifiedRevenueByCurrency: Record<string, number> = {};
  let verifiedPaymentCount = 0;

  for (const payment of payments) {
    if (
      payment.verifiedByGateway !== true ||
      payment.status !== 'paid' ||
      !Number.isFinite(payment.amount) ||
      payment.amount <= 0
    ) {
      continue;
    }
    const currency = normalizePlanCurrency(payment.currency);
    verifiedRevenueByCurrency[currency] =
      Math.round(((verifiedRevenueByCurrency[currency] || 0) + payment.amount) * 100) / 100;
    verifiedPaymentCount += 1;
  }

  const effectiveTotalUsers =
    typeof totalUsersCount === 'number' && Number.isFinite(totalUsersCount)
      ? Math.max(totalUsersCount, records.length)
      : records.length;
  const freeCount =
    typeof totalUsersCount === 'number' && Number.isFinite(totalUsersCount)
      ? Math.max(0, effectiveTotalUsers - activeBasicCount)
      : recordFreeCount;

  return {
    totalUsersCount: effectiveTotalUsers,
    freeCount,
    standardCount,
    premiumCount,
    activeBasicCount,
    expiredCount,
    cancelledCount,
    pendingCount,
    suspendedCount,
    verifiedRevenueByCurrency,
    verifiedPaymentCount
  };
}

export function isSectionLocked(
  config: MembershipConfig,
  sectionId: ExclusiveSectionId,
  monetization?: ContentMonetizationConfig | null
): boolean {
  const planRestricted = (monetization?.sectionPlanAccess?.[sectionId]?.length || 0) > 0;
  return Boolean(
    planRestricted || (config.exclusiveSectionsEnabled && config.exclusiveSections[sectionId] === true)
  );
}

export function isEarlyAccessBasicOnly(
  config: MembershipConfig,
  featureId: EarlyAccessFeatureId
): boolean {
  return config.earlyAccessFeatures[featureId] === 'basic_early_access';
}

export function getWatchlistLimit(
  tier: MembershipTier,
  config: MembershipConfig,
  activePlan?: SubscriptionPlan | null
): number {
  if (tier === 'free') return config.freeWatchlistLimit;
  if (activePlan && Number.isFinite(activePlan.watchlistLimit)) {
    return Math.max(config.freeWatchlistLimit, activePlan.watchlistLimit);
  }
  if (tier === 'standard') {
    return Math.max(config.freeWatchlistLimit, OFFICIAL_TIER_STANDARD.watchlistLimit);
  }
  return config.basicWatchlistLimit;
}

export function canAccessSection(
  membership: Pick<EffectiveMembershipState, 'tier' | 'status' | 'isBasic' | 'isExpired' | 'planId' | 'isUniversalPremium'>,
  config: MembershipConfig,
  sectionId: ExclusiveSectionId,
  monetization?: ContentMonetizationConfig | null
): AccessCheckResult {
  const requiredPlanIds = monetization?.sectionPlanAccess?.[sectionId] || [];
  const locked = isSectionLocked(config, sectionId, monetization);
  if (!locked) {
    return {
      allowed: true,
      tier: membership.tier,
      status: membership.status,
      isBasic: membership.isBasic,
      isExpired: membership.isExpired,
      reason: 'allowed',
      message: 'Access granted.'
    };
  }

  if (membership.isBasic) {
    if (requiredPlanIds.length === 0) {
      return {
        allowed: true,
        tier: membership.tier,
        status: membership.status,
        isBasic: true,
        isExpired: false,
        reason: 'allowed',
        message: 'Access granted.'
      };
    }
    if (doesPlanSatisfyRequirement(membership, requiredPlanIds, 'standard')) {
      return {
        allowed: true,
        tier: membership.tier,
        status: membership.status,
        isBasic: true,
        isExpired: false,
        reason: 'allowed',
        message: 'Access granted.'
      };
    }
  }

  return {
    allowed: false,
    tier: membership.tier,
    status: membership.status,
    isBasic: membership.isBasic,
    isExpired: membership.isExpired,
    reason: membership.isExpired ? 'expired_membership' : 'requires_basic',
    requiredPlanIds: requiredPlanIds.length > 0 ? requiredPlanIds : undefined,
    message: membership.isExpired
      ? 'Your CINEVERSE membership has expired. Renew to regain access to this exclusive section.'
      : 'This exclusive section requires an eligible CINEVERSE paid membership plan.'
  };
}

export function canAccessEarlyAccessFeature(
  membership: Pick<EffectiveMembershipState, 'tier' | 'status' | 'isBasic' | 'isExpired'>,
  config: MembershipConfig,
  featureId: EarlyAccessFeatureId
): AccessCheckResult {
  const basicOnly = isEarlyAccessBasicOnly(config, featureId);
  if (!basicOnly || membership.isBasic) {
    return {
      allowed: true,
      tier: membership.tier,
      status: membership.status,
      isBasic: membership.isBasic,
      isExpired: membership.isExpired,
      reason: 'allowed',
      message: 'Access granted.'
    };
  }

  return {
    allowed: false,
    tier: membership.tier,
    status: membership.status,
    isBasic: false,
    isExpired: membership.isExpired,
    reason: membership.isExpired ? 'expired_membership' : 'requires_basic',
    message: membership.isExpired
      ? 'Your CINEVERSE PREMIUM membership has expired. Upgrade to regain early access to this feature.'
      : 'This feature is currently in Premium Early Access for CINEVERSE PREMIUM members.'
  };
}

export function canAddToWatchlist(
  membership: Pick<EffectiveMembershipState, 'tier' | 'status' | 'isBasic' | 'isExpired' | 'planId'>,
  config: MembershipConfig,
  currentCount: number,
  activePlan?: SubscriptionPlan | null
): AccessCheckResult {
  const safeCount = Number.isFinite(currentCount) ? Math.max(0, Math.floor(currentCount)) : 0;
  const limit = getWatchlistLimit(membership.tier, config, activePlan);

  if (safeCount < limit) {
    return {
      allowed: true,
      tier: membership.tier,
      status: membership.status,
      isBasic: membership.isBasic,
      isExpired: membership.isExpired,
      reason: 'allowed',
      limit,
      currentCount: safeCount,
      message: `Watchlist slot available (${safeCount}/${limit}).`
    };
  }

  const isPaidMember = membership.isBasic && membership.tier !== 'free';
  const tierDisplayName =
    membership.tier === 'standard' ? 'STANDARD PLAN' : DEFAULT_PREMIUM_PLAN_NAME;

  return {
    allowed: false,
    tier: membership.tier,
    status: membership.status,
    isBasic: membership.isBasic,
    isExpired: membership.isExpired,
    reason: membership.isExpired ? 'expired_membership' : 'watchlist_limit_reached',
    limit,
    currentCount: safeCount,
    message: membership.isExpired
      ? `Your existing watchlist items are safely kept (${safeCount}/${limit}). Your Free limit is ${limit} titles — remove items or renew to save more.`
      : `You reached your ${isPaidMember ? tierDisplayName : 'Free'} watchlist limit (${safeCount}/${limit}). ${
          isPaidMember
            ? 'Remove a title or upgrade your plan to make room for another.'
            : 'Upgrade to Standard or CINEVERSE UNIVERSAL PREMIUM for an extended watchlist.'
        }`
  };
}

export function isCategoryLocked(
  monetization: ContentMonetizationConfig | null | undefined,
  category: string | null | undefined
): boolean {
  if (!monetization || !category) return false;
  const key = normalizeCategoryKey(category);
  if (!key) return false;
  return (
    monetization.premiumCategories[key] === true ||
    (monetization.categoryPlanAccess?.[key]?.length || 0) > 0
  );
}

export function getEpisodeOverrideTier(
  monetization: ContentMonetizationConfig | null | undefined,
  seriesId: string,
  seasonNumber?: number,
  episodeNumber?: number
): EpisodeAccessOverride {
  if (!monetization || seasonNumber === undefined || episodeNumber === undefined) {
    return 'inherit';
  }
  const key = buildEpisodeOverrideKey(seriesId, seasonNumber, episodeNumber);
  const val = monetization.episodeOverrides[key];
  if (val === 'admin_only') return 'admin_only';
  const epPlanIds = monetization.episodePlanAccess?.[key] || [];
  const epMegaRestricted = monetization.megaUnlockEpisodes?.[key] === true;
  if (epMegaRestricted) return 'premium';
  if (epPlanIds.length > 0) {
    if (epPlanIds.length === 1 && epPlanIds[0] === 'standard_monthly') return 'standard';
    return 'premium';
  }
  return val === 'free' || val === 'standard' || val === 'premium' ? val : 'inherit';
}

/**
 * Resolves the explicit monetization classification of a movie/series for Admin CMS & badges.
 * Returns 'unconfigured' when neither monetization nor movie.accessTier explicitly classifies
 * a legacy/existing item so Admin CMS never silently marks unconfigured titles as FREE.
 */
export function resolveContentMonetizationTier(
  movie: { id: string; type: 'movie' | 'tv'; genres?: string[]; accessTier?: ContentAccessTier },
  monetization: ContentMonetizationConfig | null | undefined,
  megaUnlock?: MegaUnlockConfig | null
): ResolvedContentAccessTier {
  if (monetization) {
    const isTv = movie.type === 'tv';
    if (
      (isTv ? monetization.adminOnlySeries?.[movie.id] : monetization.adminOnlyMovies?.[movie.id]) === true
    ) {
      return 'admin_only';
    }

    const megaCovered =
      (isTv ? monetization.megaUnlockSeries?.[movie.id] : monetization.megaUnlockMovies?.[movie.id]) === true ||
      Boolean(
        megaUnlock?.enabled &&
          (isTv ? megaUnlock.seriesIds.includes(movie.id) : megaUnlock.movieIds.includes(movie.id))
      );

    const planIds = (isTv ? monetization.seriesPlanAccess?.[movie.id] : monetization.moviePlanAccess?.[movie.id]) || [];
    const explicitlyPremium =
      (isTv ? monetization.premiumSeries[movie.id] : monetization.premiumMovies[movie.id]) === true;

    if (explicitlyPremium || megaCovered || planIds.some((p) => p !== 'standard_monthly')) {
      return 'premium';
    }

    const explicitlyStandard =
      (isTv ? monetization.standardSeries?.[movie.id] : monetization.standardMovies?.[movie.id]) === true ||
      planIds.includes('standard_monthly');

    if (explicitlyStandard) {
      return 'standard';
    }

    const explicitlyFree =
      (isTv ? monetization.explicitFreeSeries?.[movie.id] : monetization.explicitFreeMovies?.[movie.id]) === true;

    if (explicitlyFree) {
      return 'free';
    }

    if (movie.genres?.some((g) => isCategoryLocked(monetization, g))) {
      const catStandardOnly = movie.genres.every((g) => {
        if (!isCategoryLocked(monetization, g)) return true;
        const plans = monetization.categoryPlanAccess?.[normalizeCategoryKey(g)] || [];
        return plans.length === 1 && plans[0] === 'standard_monthly';
      });
      return catStandardOnly ? 'standard' : 'premium';
    }

    if (movie.accessTier === 'admin_only' || movie.accessTier === 'premium' || movie.accessTier === 'standard') {
      return movie.accessTier;
    }
    return 'unconfigured';
  }

  return movie.accessTier || 'unconfigured';
}

export function getContentRequiredTier(
  movie: { id: string; type: 'movie' | 'tv'; genres?: string[]; accessTier?: ContentAccessTier },
  monetization: ContentMonetizationConfig | null | undefined,
  megaUnlock?: MegaUnlockConfig | null
): ContentAccessTier {
  const resolved = resolveContentMonetizationTier(movie, monetization, megaUnlock);
  return resolved === 'unconfigured' ? 'free' : resolved;
}

export function isContentMarkedPremium(
  movie: { id: string; type: 'movie' | 'tv'; genres?: string[]; accessTier?: ContentAccessTier },
  monetization: ContentMonetizationConfig | null | undefined
): boolean {
  const tier = getContentRequiredTier(movie, monetization);
  return tier !== 'free';
}

export function resolvePlanNames(
  planIds: ReadonlyArray<string>,
  plans?: ReadonlyArray<SubscriptionPlan>
): string[] {
  if (!planIds.length) return [DEFAULT_PREMIUM_PLAN_NAME];
  return planIds.map((pid) => {
    const found = plans?.find((p) => p.id === pid);
    return found?.name || (pid === 'premium_monthly' ? DEFAULT_PREMIUM_PLAN_NAME : pid);
  });
}

function doesGrantMatchQuality(grant: UserContentGrant, qualityLabel?: string): boolean {
  if (!qualityLabel) return true;
  if (!grant.qualities.length || grant.qualities.includes('*')) return true;
  const qKey = normalizeQualityKey(qualityLabel);
  return grant.qualities.some((q) => normalizeQualityKey(q) === qKey);
}

export function findMatchingUserGrant(input: {
  grants?: ReadonlyArray<UserContentGrant>;
  userId?: string;
  movieId: string;
  contentType: 'movie' | 'tv';
  seasonNumber?: number;
  episodeNumber?: number;
  qualityLabel?: string;
  nowMs?: number;
}): UserContentGrant | null {
  const { grants, userId, movieId, contentType, seasonNumber, episodeNumber, qualityLabel, nowMs = Date.now() } =
    input;
  if (!grants || grants.length === 0) return null;

  for (const grant of grants) {
    if (userId !== undefined && grant.userId !== userId) continue;
    if (!isUserGrantActiveAt(grant, nowMs)) continue;
    if (!doesGrantMatchQuality(grant, qualityLabel)) continue;

    if (grant.targetKind === 'movie' && grant.contentId === movieId && contentType === 'movie') {
      return grant;
    }
    if (grant.targetKind === 'series' && grant.contentId === movieId && contentType === 'tv') {
      return grant;
    }
    if (
      grant.targetKind === 'episode' &&
      grant.contentId === movieId &&
      contentType === 'tv' &&
      seasonNumber !== undefined &&
      episodeNumber !== undefined &&
      grant.seasonNumber === seasonNumber &&
      grant.episodeNumber === episodeNumber
    ) {
      return grant;
    }
  }
  return null;
}

export function userHasMegaUnlockEntitlement(input: {
  membership: Pick<EffectiveMembershipState, 'isBasic' | 'planId'> & { userId?: string };
  megaUnlock?: MegaUnlockConfig | null;
  grants?: ReadonlyArray<UserContentGrant>;
  plans?: ReadonlyArray<SubscriptionPlan>;
  nowMs?: number;
}): boolean {
  const { membership, megaUnlock, grants, plans, nowMs = Date.now() } = input;

  // Individual user grant targeting mega_unlock (works even without enabled global auto-inclusion)
  if (
    grants?.some(
      (g) =>
        (membership.userId === undefined || g.userId === membership.userId) &&
        g.targetKind === 'mega_unlock' &&
        isUserGrantActiveAt(g, nowMs)
    )
  ) {
    return true;
  }

  if (!megaUnlock?.enabled || !membership.isBasic) return false;
  const activePlanId = membership.planId || 'premium_monthly';
  if (megaUnlock.autoIncludedPlanIds.includes(activePlanId)) return true;

  const planObj = plans?.find((p) => p.id === activePlanId);
  return Boolean(planObj?.includesMegaUnlock);
}

export function isItemCoveredByMegaUnlock(input: {
  megaUnlock?: MegaUnlockConfig | null;
  movieId: string;
  contentType: 'movie' | 'tv';
  seasonNumber?: number;
  episodeNumber?: number;
  qualityLabel?: string;
}): boolean {
  const { megaUnlock, movieId, contentType, seasonNumber, episodeNumber, qualityLabel } = input;
  if (!megaUnlock || !megaUnlock.enabled) return false;

  const epKey =
    contentType === 'tv' && seasonNumber !== undefined && episodeNumber !== undefined
      ? buildEpisodeOverrideKey(movieId, seasonNumber, episodeNumber)
      : null;

  const contentMatch =
    (contentType === 'movie' && megaUnlock.movieIds.includes(movieId)) ||
    (contentType === 'tv' && megaUnlock.seriesIds.includes(movieId)) ||
    (epKey !== null && megaUnlock.episodeKeys.includes(epKey));

  if (qualityLabel) {
    const qKey = normalizeQualityKey(qualityLabel);
    const qualityMatch = megaUnlock.qualities.length === 0 || megaUnlock.qualities.includes(qKey);
    // For quality checks: covered if item explicitly included OR megaUnlock explicitly unlocks that quality on covered items;
    // Note NEVER auto-unlock entire catalog unless item matches OR megaUnlock explicitly lists movie/series/episode.
    if (megaUnlock.movieIds.length > 0 || megaUnlock.seriesIds.length > 0 || megaUnlock.episodeKeys.length > 0) {
      return contentMatch && qualityMatch;
    }
    return false;
  }

  return contentMatch;
}

function parseQualityScore(label: string): number {
  if (!label || typeof label !== 'string') return 0;
  const match = label.match(/(\d+)\s*p?/i);
  if (match) return parseInt(match[1], 10);
  if (/4k|uhd/i.test(label)) return 2160;
  if (/1080|fhd/i.test(label)) return 1080;
  if (/720|hd/i.test(label)) return 720;
  if (/480|sd/i.test(label)) return 480;
  if (/360/i.test(label)) return 360;
  return 0;
}

function doesPlanSatisfyRequirement(
  membership: { isBasic?: boolean; isStandard?: boolean; isUniversalPremium?: boolean; planId?: string | null; tier?: string },
  requiredPlanIds: ReadonlyArray<string>,
  requiredTier: ContentAccessTier = 'premium'
): boolean {
  if (!membership?.isBasic) return false;
  const isUniversal =
    membership.isUniversalPremium === true ||
    membership.tier === 'premium' ||
    membership.tier === 'basic' ||
    membership.planId === 'premium_monthly';

  // Universal Premium satisfies both Standard and Universal Premium requirements
  if (isUniversal) {
    if (requiredPlanIds.length === 0) return true;
    const effectivePlanId = membership.planId || 'premium_monthly';
    return effectivePlanId === 'premium_monthly' || requiredPlanIds.includes(effectivePlanId);
  }

  const isStandardUser =
    membership.isStandard === true ||
    membership.tier === 'standard' ||
    membership.planId === 'standard_monthly';

  if (isStandardUser) {
    if (requiredTier === 'standard') {
      return requiredPlanIds.length === 0 || requiredPlanIds.includes('standard_monthly');
    }
    // Standard users CANNOT watch Premium-only content unless Admin explicitly added 'standard_monthly' to requiredPlanIds
    return requiredPlanIds.includes('standard_monthly');
  }

  if (requiredPlanIds.length === 0) return false;
  const effectivePlanId = membership.planId || '';
  return Boolean(effectivePlanId && requiredPlanIds.includes(effectivePlanId));
}

/**
 * Authoritative download access evaluator.
 * Global Download Restrictions:
 * - Free users: ALL movie, series and episode downloads require a paid eligible plan unless Admin explicitly grants or sets download mode to 'free'.
 * - Standard users: Only download content where Standard (or Free) download permission is enabled.
 * - Universal Premium users: Download content where Universal Premium or Standard download permission is enabled.
 * - Mega Unlock: Downloads permitted when entitlement covers the title (unless disabled).
 */
export function evaluateDownloadAccess(input: {
  movie: { id: string; title: string; type: 'movie' | 'tv'; accessTier?: ContentAccessTier };
  seasonNumber?: number;
  episodeNumber?: number;
  qualityLabel?: string;
  membership: Pick<EffectiveMembershipState, 'isBasic' | 'isStandard' | 'isUniversalPremium' | 'tier' | 'tierLevel' | 'planId'> & {
    userId?: string;
  };
  monetization?: ContentMonetizationConfig | null;
  grants?: ReadonlyArray<UserContentGrant>;
  megaUnlock?: MegaUnlockConfig | null;
  plans?: ReadonlyArray<SubscriptionPlan>;
  nowMs?: number;
}): DownloadAccessCheckResult {
  const {
    movie,
    seasonNumber,
    episodeNumber,
    qualityLabel,
    membership,
    monetization,
    grants,
    megaUnlock,
    plans,
    nowMs = Date.now()
  } = input;

  const userTier: 'free' | 'standard' | 'premium' =
    membership.isUniversalPremium || membership.tier === 'premium' || membership.tier === 'basic'
      ? 'premium'
      : membership.isStandard || membership.tier === 'standard'
        ? 'standard'
        : 'free';

  // 1. Direct active individual user grant
  const directGrant = findMatchingUserGrant({
    grants,
    userId: membership.userId,
    movieId: movie.id,
    contentType: movie.type,
    seasonNumber,
    episodeNumber,
    qualityLabel,
    nowMs
  });
  if (directGrant) {
    return {
      allowed: true,
      requiredTier: 'free',
      userTier,
      reason: 'allowed',
      message: 'Download permitted via individual administrator unlock.'
    };
  }

  // 2. Resolve configured download access mode for this content (and optional specific quality)
  const epKey =
    movie.type === 'tv' && seasonNumber !== undefined && episodeNumber !== undefined
      ? buildEpisodeOverrideKey(movie.id, seasonNumber, episodeNumber)
      : null;

  if (qualityLabel) {
    const qKey = normalizeQualityKey(qualityLabel);
    const qRule: QualityAccessRule | undefined =
      (epKey ? monetization?.episodeQualityRules?.[epKey]?.[qKey] : undefined) ||
      monetization?.movieQualityRules?.[movie.id]?.[qKey];
    if (qRule) {
      if (qRule.enabled === false) {
        return {
          allowed: false,
          requiredTier: 'disabled',
          userTier,
          reason: 'disabled',
          message: `${qualityLabel} is disabled by administrator.`
        };
      }
      if (qRule.downloadEnabled === false) {
        return {
          allowed: false,
          requiredTier: 'disabled',
          userTier,
          reason: 'disabled',
          message: `Downloads are disabled for ${qualityLabel} by administrator.`
        };
      }
      if (qRule.downloadEnabled === true) {
        const qTier = resolveQualityRuleTier(qRule);
        if (qTier === 'free') {
          return {
            allowed: true,
            requiredTier: 'free',
            userTier,
            reason: 'allowed',
            message: `${qualityLabel} download enabled by administrator.`
          };
        }
        if (qTier === 'standard') {
          if (userTier === 'standard' || userTier === 'premium') {
            return {
              allowed: true,
              requiredTier: 'standard',
              userTier,
              reason: 'allowed',
              message: `${qualityLabel} download permitted under your membership plan.`
            };
          }
          return {
            allowed: false,
            requiredTier: 'standard',
            userTier: 'free',
            reason: 'requires_standard',
            message: `Downloading ${qualityLabel} requires Standard Plan (PKR 350) or higher.`
          };
        }
        // qTier === 'premium'
        if (userTier === 'premium') {
          return {
            allowed: true,
            requiredTier: 'premium',
            userTier,
            reason: 'allowed',
            message: `${qualityLabel} download permitted under CINEVERSE UNIVERSAL PREMIUM.`
          };
        }
        return {
          allowed: false,
          requiredTier: 'premium',
          userTier,
          reason: 'requires_universal_premium',
          message: `Downloading ${qualityLabel} requires CINEVERSE UNIVERSAL PREMIUM (PKR 600).`
        };
      }
    }
  }

  let downloadRule: DownloadAccessMode = 'premium';
  let explicitFreeDownload = false;
  if (epKey && monetization?.episodeDownloadRules?.[epKey]) {
    downloadRule = monetization.episodeDownloadRules[epKey];
    explicitFreeDownload = downloadRule === 'free';
  } else if (movie.type === 'tv' && monetization?.seriesDownloadRules?.[movie.id]) {
    downloadRule = monetization.seriesDownloadRules[movie.id];
    explicitFreeDownload = downloadRule === 'free';
  } else if (monetization?.movieDownloadRules?.[movie.id]) {
    downloadRule = monetization.movieDownloadRules[movie.id];
    explicitFreeDownload = downloadRule === 'free';
  } else {
    downloadRule = monetization?.defaultNewContentDownload || 'disabled';
    if (downloadRule === 'disabled') {
      downloadRule = 'disabled';
    } else if (downloadRule === 'free') {
      // Never bypass Free user download lock unless explicit per-item rule allows 'free'
      downloadRule = 'premium';
    }
  }

  // 3. Disabled download
  if (downloadRule === 'disabled') {
    return {
      allowed: false,
      requiredTier: 'disabled',
      userTier,
      reason: 'disabled',
      message: 'Downloads are disabled for this title by administrator.'
    };
  }

  // 4. Mega Unlock coverage on downloads (when enabled & entitled)
  const hasMegaEntitlement = userHasMegaUnlockEntitlement({
    membership,
    megaUnlock,
    grants,
    plans,
    nowMs
  });
  const megaCoversTarget = isItemCoveredByMegaUnlock({
    megaUnlock,
    movieId: movie.id,
    contentType: movie.type,
    seasonNumber,
    episodeNumber
  });
  if (hasMegaEntitlement && megaCoversTarget) {
    return {
      allowed: true,
      requiredTier: downloadRule,
      userTier,
      reason: 'allowed',
      message: `Download permitted via ${megaUnlock?.label || 'Mega Unlock'}.`
    };
  }

  // 5. Explicit Admin 'free' download rule for this specific movie/series/episode
  if (explicitFreeDownload) {
    return {
      allowed: true,
      requiredTier: 'free',
      userTier,
      reason: 'allowed',
      message: 'Free download enabled by administrator.'
    };
  }

  // 6. Free user restriction: ALL movie, series and episode downloads require an eligible paid plan
  if (!membership.isBasic) {
    return {
      allowed: false,
      requiredTier: downloadRule,
      userTier: 'free',
      reason: 'requires_paid_plan',
      message:
        'Downloading movies, series, and episodes requires a paid membership plan (Standard or CINEVERSE UNIVERSAL PREMIUM).'
    };
  }

  // 7. Standard tier permissions
  if (downloadRule === 'standard' || downloadRule === 'free') {
    return {
      allowed: true,
      requiredTier: downloadRule,
      userTier,
      reason: 'allowed',
      message: 'Download permitted under your membership plan.'
    };
  }

  // 8. Universal Premium download tier
  if (downloadRule === 'premium') {
    if (userTier === 'premium') {
      return {
        allowed: true,
        requiredTier: 'premium',
        userTier,
        reason: 'allowed',
        message: 'Download permitted under CINEVERSE UNIVERSAL PREMIUM.'
      };
    }

    return {
      allowed: false,
      requiredTier: 'premium',
      userTier: 'standard',
      reason: 'requires_universal_premium',
      message: 'Downloading this title requires CINEVERSE UNIVERSAL PREMIUM.'
    };
  }

  return {
    allowed: false,
    requiredTier: 'disabled',
    userTier,
    reason: 'disabled',
    message: 'Downloads are not permitted for this title.'
  };
}

/**
 * Authoritative content & quality monetization evaluator.
 * Order of precedence:
 *   1. Active Individual User Content Grant (not expired, not revoked) matching title/episode/quality
 *   2. Mega Unlock (explicitly covered item/episode + quality, NEVER entire catalog)
 *   3. Episode override (Free OR Plan-restricted) -> Movie / Series -> Category/Genre
 *   4. Per-quality rule (Free | Plans | Mega Unlock | Grant Only)
 */
export function evaluateContentWatchAccess(input: {
  movieId: string;
  contentType: 'movie' | 'tv';
  seasonNumber?: number;
  episodeNumber?: number;
  qualityLabel?: string;
  genres?: string[];
  category?: string;
  movieAccessTierMirror?: ContentAccessTier;
  availableQualities?: ReadonlyArray<string | QualitySource>;
  isAdmin?: boolean;
  monetization: ContentMonetizationConfig | null | undefined;
  membership: Pick<
    EffectiveMembershipState,
    'tier' | 'status' | 'isBasic' | 'isExpired' | 'planId' | 'isStandard' | 'isUniversalPremium'
  > & {
    userId?: string;
    planName?: string | null;
  };
  plans?: ReadonlyArray<SubscriptionPlan>;
  megaUnlock?: MegaUnlockConfig | null;
  userGrants?: ReadonlyArray<UserContentGrant>;
  nowMs?: number;
}): WatchAccessCheckResult {
  const {
    movieId,
    contentType,
    seasonNumber,
    episodeNumber,
    qualityLabel,
    genres,
    category,
    movieAccessTierMirror,
    availableQualities,
    isAdmin = false,
    monetization,
    membership,
    plans,
    megaUnlock,
    userGrants,
    nowMs = Date.now()
  } = input;

  if (!movieId || typeof movieId !== 'string') {
    return {
      allowed: false,
      requiredTier: 'free',
      tier: membership.tier,
      status: membership.status,
      isBasic: false,
      isExpired: membership.isExpired,
      reason: 'invalid_request',
      sourceRule: 'free',
      message: 'Valid content identifier is required.'
    };
  }

  // 1. Active Individual User Grant (explicit title/episode/quality)
  const directGrant = findMatchingUserGrant({
    grants: userGrants,
    userId: membership.userId,
    movieId,
    contentType,
    seasonNumber,
    episodeNumber,
    qualityLabel,
    nowMs
  });
  if (directGrant) {
    return {
      allowed: true,
      requiredTier: 'premium',
      tier: membership.tier,
      status: membership.status,
      isBasic: membership.isBasic,
      isExpired: membership.isExpired,
      grantedVia: 'individual_grant',
      reason: 'allowed_grant',
      sourceRule: 'grant',
      message: 'Access granted via individual administrator unlock.'
    };
  }

  // 2. Check Mega Unlock entitlement (strictly scoped to configured titles/episodes/qualities)
  const hasMegaEntitlement = userHasMegaUnlockEntitlement({
    membership,
    megaUnlock,
    grants: userGrants,
    plans,
    nowMs
  });
  const megaCoversTarget = isItemCoveredByMegaUnlock({
    megaUnlock,
    movieId,
    contentType,
    seasonNumber,
    episodeNumber,
    qualityLabel
  });

  // Evaluate title / episode / category requirement first
  let requiredTier: ContentAccessTier = 'free';
  let requiredPlanIds: string[] = [];
  let sourceRule: WatchAccessCheckResult['sourceRule'] = 'free';
  let lockedReason: WatchAccessCheckResult['reason'] = 'allowed_free';
  let megaOnlyTarget = false;

  if (contentType === 'tv' && seasonNumber !== undefined && episodeNumber !== undefined) {
    const epKey = buildEpisodeOverrideKey(movieId, seasonNumber, episodeNumber);
    const epPlanIds = monetization?.episodePlanAccess?.[epKey] || [];
    const epMegaOnly = monetization?.megaUnlockEpisodes?.[epKey] === true;
    const epOverride = getEpisodeOverrideTier(monetization, movieId, seasonNumber, episodeNumber);

    if (epOverride === 'admin_only') {
      requiredTier = 'admin_only';
      sourceRule = 'admin_only';
      lockedReason = 'admin_only_content';
    } else if (epOverride === 'free' && epPlanIds.length === 0 && !epMegaOnly) {
      requiredTier = 'free';
      sourceRule = 'episode_override';
    } else if (epOverride === 'standard') {
      requiredTier = 'standard';
      requiredPlanIds = epPlanIds.length > 0 ? epPlanIds : ['standard_monthly'];
      sourceRule = 'episode_override';
      lockedReason = epPlanIds.length > 0 ? 'requires_specific_plan' : 'requires_standard_episode';
    } else if (epOverride === 'premium' || epPlanIds.length > 0 || epMegaOnly) {
      requiredTier = 'premium';
      requiredPlanIds = epPlanIds;
      megaOnlyTarget = epMegaOnly;
      sourceRule = 'episode_override';
      lockedReason = epMegaOnly
        ? 'requires_mega_unlock'
        : epPlanIds.length > 0
          ? 'requires_specific_plan'
          : 'requires_premium_episode';
    }
  }

  const epForcedFree =
    contentType === 'tv' &&
    seasonNumber !== undefined &&
    episodeNumber !== undefined &&
    getEpisodeOverrideTier(monetization, movieId, seasonNumber, episodeNumber) === 'free' &&
    !(monetization?.episodePlanAccess?.[buildEpisodeOverrideKey(movieId, seasonNumber, episodeNumber)]?.length) &&
    monetization?.megaUnlockEpisodes?.[buildEpisodeOverrideKey(movieId, seasonNumber, episodeNumber)] !== true;

  if (requiredTier === 'free' && !epForcedFree) {
    const isTv = contentType === 'tv';
    const moviePlans = monetization?.moviePlanAccess?.[movieId] || [];
    const seriesPlans = monetization?.seriesPlanAccess?.[movieId] || [];
    const activePlansForItem = isTv ? seriesPlans : moviePlans;

    const adminOnlyMovie = !isTv && (monetization?.adminOnlyMovies?.[movieId] === true || (!monetization && movieAccessTierMirror === 'admin_only'));
    const adminOnlySeries = isTv && (monetization?.adminOnlySeries?.[movieId] === true || (!monetization && movieAccessTierMirror === 'admin_only'));

    const megaOnlyMovie = !isTv && (monetization?.megaUnlockMovies?.[movieId] === true || Boolean(megaUnlock?.enabled && megaUnlock.movieIds.includes(movieId)));
    const megaOnlySeries = isTv && (monetization?.megaUnlockSeries?.[movieId] === true || Boolean(megaUnlock?.enabled && megaUnlock.seriesIds.includes(movieId)));

    const explicitlyPremiumMovie =
      !isTv &&
      (monetization?.premiumMovies[movieId] === true ||
        megaOnlyMovie ||
        moviePlans.some((p) => p !== 'standard_monthly') ||
        (!monetization && movieAccessTierMirror === 'premium'));
    const explicitlyPremiumSeries =
      isTv &&
      (monetization?.premiumSeries[movieId] === true ||
        megaOnlySeries ||
        seriesPlans.some((p) => p !== 'standard_monthly') ||
        (!monetization && movieAccessTierMirror === 'premium'));

    const explicitlyStandardMovie =
      !isTv &&
      (monetization?.standardMovies?.[movieId] === true ||
        moviePlans.includes('standard_monthly') ||
        (!monetization && movieAccessTierMirror === 'standard'));
    const explicitlyStandardSeries =
      isTv &&
      (monetization?.standardSeries?.[movieId] === true ||
        seriesPlans.includes('standard_monthly') ||
        (!monetization && movieAccessTierMirror === 'standard'));

    const explicitlyFreeItem =
      isTv ? monetization?.explicitFreeSeries?.[movieId] === true : monetization?.explicitFreeMovies?.[movieId] === true;

    if (adminOnlyMovie || adminOnlySeries) {
      requiredTier = 'admin_only';
      sourceRule = 'admin_only';
      lockedReason = 'admin_only_content';
    } else if (explicitlyPremiumMovie) {
      requiredTier = 'premium';
      requiredPlanIds = moviePlans;
      megaOnlyTarget = megaOnlyMovie;
      sourceRule = 'movie';
      lockedReason = megaOnlyMovie
        ? 'requires_mega_unlock'
        : moviePlans.length > 0
          ? 'requires_specific_plan'
          : 'requires_premium_movie';
    } else if (explicitlyPremiumSeries) {
      requiredTier = 'premium';
      requiredPlanIds = seriesPlans;
      megaOnlyTarget = megaOnlySeries;
      sourceRule = 'series';
      lockedReason = megaOnlySeries
        ? 'requires_mega_unlock'
        : seriesPlans.length > 0
          ? 'requires_specific_plan'
          : 'requires_premium_series';
    } else if (explicitlyStandardMovie) {
      requiredTier = 'standard';
      requiredPlanIds = activePlansForItem.length > 0 ? activePlansForItem : ['standard_monthly'];
      sourceRule = 'standard';
      lockedReason = 'requires_standard_movie';
    } else if (explicitlyStandardSeries) {
      requiredTier = 'standard';
      requiredPlanIds = activePlansForItem.length > 0 ? activePlansForItem : ['standard_monthly'];
      sourceRule = 'standard';
      lockedReason = 'requires_standard_series';
    } else if (!explicitlyFreeItem) {
      const candidateCategories = [
        ...(Array.isArray(genres) ? genres : []),
        ...(category ? [category] : [])
      ];
      const matchedCatPlans: string[] = [];
      let anyCatLocked = false;
      for (const cat of candidateCategories) {
        if (isCategoryLocked(monetization, cat)) {
          anyCatLocked = true;
          const catPlans = monetization?.categoryPlanAccess?.[normalizeCategoryKey(cat)] || [];
          catPlans.forEach((p) => {
            if (!matchedCatPlans.includes(p)) matchedCatPlans.push(p);
          });
        }
      }
      if (anyCatLocked) {
        const standardOnlyCat = matchedCatPlans.length === 1 && matchedCatPlans[0] === 'standard_monthly';
        requiredTier = standardOnlyCat ? 'standard' : 'premium';
        requiredPlanIds = matchedCatPlans;
        sourceRule = 'category';
        lockedReason = matchedCatPlans.length > 0 ? 'requires_specific_plan' : 'requires_premium_category';
      }
    }
  }

  // Admin-only content blocks all public non-admin users unless explicitly granted individually
  if (requiredTier === 'admin_only') {
    if (isAdmin) {
      return {
        allowed: true,
        requiredTier: 'admin_only',
        tier: membership.tier,
        status: membership.status,
        isBasic: membership.isBasic,
        isExpired: false,
        grantedVia: 'admin',
        reason: 'allowed_admin',
        sourceRule: 'admin_only',
        message: 'Administrator access verified.'
      };
    }
    return {
      allowed: false,
      requiredTier: 'admin_only',
      tier: membership.tier,
      status: membership.status,
      isBasic: membership.isBasic,
      isExpired: membership.isExpired,
      reason: 'admin_only_content',
      sourceRule: 'admin_only',
      message: 'This title is restricted to authorized administrators only.'
    };
  }

  // Title-level entitlement satisfaction
  const titleSatisfiedByPlan =
    requiredTier === 'free' ||
    (megaOnlyTarget
      ? requiredPlanIds.length > 0 && doesPlanSatisfyRequirement(membership, requiredPlanIds, requiredTier)
      : doesPlanSatisfyRequirement(membership, requiredPlanIds, requiredTier));
  const titleSatisfiedByMega = hasMegaEntitlement && (megaCoversTarget || megaOnlyTarget);

  if (requiredTier !== 'free' && !titleSatisfiedByPlan && !titleSatisfiedByMega && !isAdmin) {
    const planNames =
      requiredTier === 'standard'
        ? ['STANDARD PLAN', 'CINEVERSE UNIVERSAL PREMIUM']
        : resolvePlanNames(requiredPlanIds, plans);
    const targetWord =
      sourceRule === 'episode_override'
        ? 'this episode'
        : sourceRule === 'series'
          ? 'this series'
          : sourceRule === 'category'
            ? 'this category'
            : 'this movie';
    const megaLabel = megaUnlock?.label || 'Mega Unlock';
    const planDesc =
      megaOnlyTarget && requiredPlanIds.length === 0
        ? megaLabel
        : requiredTier === 'standard'
          ? 'Standard Plan (PKR 350) or Universal Premium (PKR 600)'
          : requiredPlanIds.length > 0
            ? planNames.join(' or ')
            : 'CINEVERSE UNIVERSAL PREMIUM';

    return {
      allowed: false,
      requiredTier,
      tier: membership.tier,
      status: membership.status,
      isBasic: membership.isBasic,
      isExpired: membership.isExpired,
      requiredPlanIds:
        requiredPlanIds.length > 0
          ? requiredPlanIds
          : requiredTier === 'standard'
            ? ['standard_monthly', 'premium_monthly']
            : ['premium_monthly'],
      requiresMegaUnlock: megaCoversTarget || megaOnlyTarget,
      reason: membership.isExpired ? 'expired_membership' : lockedReason,
      sourceRule,
      message: membership.isExpired
        ? `Your membership has expired. Renew ${planDesc} to watch ${targetWord}.`
        : `${targetWord.charAt(0).toUpperCase() + targetWord.slice(1)} requires ${planDesc}${
            (megaCoversTarget || megaOnlyTarget) && !(megaOnlyTarget && requiredPlanIds.length === 0)
              ? ` or ${megaLabel}`
              : ''
          }.`
    };
  }

  // 3. Per-Quality Permission Rule (if a specific qualityLabel is being evaluated)
  if (qualityLabel && !isAdmin) {
    const qKey = normalizeQualityKey(qualityLabel);
    const epKey =
      contentType === 'tv' && seasonNumber !== undefined && episodeNumber !== undefined
        ? buildEpisodeOverrideKey(movieId, seasonNumber, episodeNumber)
        : null;
    const rule: QualityAccessRule | undefined =
      (epKey ? monetization?.episodeQualityRules?.[epKey]?.[qKey] : undefined) ||
      monetization?.movieQualityRules?.[movieId]?.[qKey];

    if (rule && rule.enabled === false) {
      return {
        allowed: false,
        requiredTier: 'free',
        tier: membership.tier,
        status: membership.status,
        isBasic: membership.isBasic,
        isExpired: membership.isExpired,
        reason: 'disabled_quality',
        sourceRule: 'quality',
        message: `${qualityLabel} quality is currently disabled by administrator.`
      };
    }

    if (rule && rule.mode !== 'free') {
      const ruleMegaCovers =
        rule.allowMegaUnlock &&
        hasMegaEntitlement &&
        (megaCoversTarget || megaUnlock?.qualities.includes(qKey));

      if (ruleMegaCovers) {
        return {
          allowed: true,
          requiredTier: 'premium',
          tier: membership.tier,
          status: membership.status,
          isBasic: membership.isBasic,
          isExpired: false,
          grantedVia: 'mega_unlock',
          reason: 'allowed_mega_unlock',
          sourceRule: 'quality',
          message: `${qualityLabel} unlocked via ${megaUnlock?.label || 'Mega Unlock'}.`
        };
      }

      if (rule.mode === 'grant_only') {
        return {
          allowed: false,
          requiredTier: 'premium',
          tier: membership.tier,
          status: membership.status,
          isBasic: membership.isBasic,
          isExpired: membership.isExpired,
          requiresMegaUnlock: rule.allowMegaUnlock,
          reason: 'requires_individual_grant',
          sourceRule: 'quality',
          message: `${qualityLabel} requires individual administrator unlock${rule.allowMegaUnlock ? ` or ${megaUnlock?.label || 'Mega Unlock'}` : ''}.`
        };
      }

      if (rule.mode === 'mega_unlock') {
        return {
          allowed: false,
          requiredTier: 'premium',
          tier: membership.tier,
          status: membership.status,
          isBasic: membership.isBasic,
          isExpired: membership.isExpired,
          requiresMegaUnlock: true,
          reason: 'requires_mega_unlock',
          sourceRule: 'quality',
          message: `${qualityLabel} requires ${megaUnlock?.label || 'Mega Unlock'}.`
        };
      }

      // rule.mode === 'plans'
      const ruleRequiresTier: ContentAccessTier =
        rule.planIds.includes('standard_monthly') ? 'standard' : 'premium';
      if (!doesPlanSatisfyRequirement(membership, rule.planIds, ruleRequiresTier)) {
        const planNames = resolvePlanNames(rule.planIds, plans);
        return {
          allowed: false,
          requiredTier: ruleRequiresTier,
          tier: membership.tier,
          status: membership.status,
          isBasic: membership.isBasic,
          isExpired: membership.isExpired,
          requiredPlanIds: rule.planIds.length > 0 ? rule.planIds : ['premium_monthly'],
          requiresMegaUnlock: rule.allowMegaUnlock,
          reason: membership.isExpired
            ? 'expired_membership'
            : rule.planIds.length > 0
              ? 'requires_specific_plan'
              : 'requires_premium_quality',
          sourceRule: 'quality',
          message: `${qualityLabel} quality requires ${planNames.join(' or ')}${rule.allowMegaUnlock ? ` or ${megaUnlock?.label || 'Mega Unlock'}` : ''}.`
        };
      }

      return {
        allowed: true,
        requiredTier: ruleRequiresTier,
        tier: membership.tier,
        status: membership.status,
        isBasic: true,
        isExpired: false,
        grantedVia: 'plan',
        reason: ruleRequiresTier === 'standard' ? 'allowed_standard' : 'allowed_premium',
        sourceRule: 'quality',
        message: `${qualityLabel} quality access verified.`
      };
    }

    // Inherent quality policy on controllable streams:
    // - Standard users: 360p & 480p allowed; 720p+ requires Universal Premium unless Admin explicitly allowed 'free' or 'standard_monthly'.
    // - Free users: when a multi-quality controllable stream offers <720p fallback (e.g. 360p/480p alongside 720p/1080p), 720p+ requires Universal Premium.
    const qScore = parseQualityScore(qualityLabel);
    if (qScore >= 720 && (!rule || rule.mode !== 'free')) {
      const isStandardUser =
        membership.isBasic &&
        (membership.isStandard || membership.tier === 'standard' || membership.planId === 'standard_monthly') &&
        !membership.isUniversalPremium;
      const isFreeUser = !membership.isBasic;

      if (isStandardUser) {
        return {
          allowed: false,
          requiredTier: 'premium',
          tier: membership.tier,
          status: membership.status,
          isBasic: true,
          isExpired: false,
          requiredPlanIds: ['premium_monthly'],
          reason: 'requires_premium_quality',
          sourceRule: 'quality',
          message: `${qualityLabel} quality requires CINEVERSE UNIVERSAL PREMIUM. Standard Plan includes 360p to 480p.`
        };
      }

      const hasLowerQualityFallback = Array.isArray(availableQualities)
        ? availableQualities.some((q) => {
            if (typeof q === 'string') {
              const s = parseQualityScore(q);
              return s > 0 && s < 720;
            }
            if (!q || q.enabled === false) return false;
            const s = parseQualityScore(q.label);
            return s > 0 && s < 720;
          })
        : false;

      if (isFreeUser && hasLowerQualityFallback) {
        return {
          allowed: false,
          requiredTier: 'premium',
          tier: membership.tier,
          status: membership.status,
          isBasic: false,
          isExpired: membership.isExpired,
          requiredPlanIds: ['premium_monthly'],
          reason: 'requires_premium_quality',
          sourceRule: 'quality',
          message: `${qualityLabel} quality requires CINEVERSE UNIVERSAL PREMIUM. Free Browsing supports up to 480p on multi-quality streams.`
        };
      }
    }
  }

  if (requiredTier === 'free') {
    return {
      allowed: true,
      requiredTier: 'free',
      tier: membership.tier,
      status: membership.status,
      isBasic: membership.isBasic,
      isExpired: membership.isExpired,
      grantedVia: 'free',
      reason: 'allowed_free',
      sourceRule,
      message: 'Free access granted.'
    };
  }

  if (isAdmin && !titleSatisfiedByPlan && !titleSatisfiedByMega) {
    return {
      allowed: true,
      requiredTier,
      tier: membership.tier,
      status: membership.status,
      isBasic: membership.isBasic,
      isExpired: false,
      grantedVia: 'admin',
      reason: 'allowed_admin',
      sourceRule,
      message: 'Administrator access verified.'
    };
  }

  if (titleSatisfiedByMega && !titleSatisfiedByPlan) {
    return {
      allowed: true,
      requiredTier,
      tier: membership.tier,
      status: membership.status,
      isBasic: membership.isBasic,
      isExpired: false,
      grantedVia: 'mega_unlock',
      reason: 'allowed_mega_unlock',
      sourceRule: 'mega_unlock',
      message: `Access granted via ${megaUnlock?.label || 'Mega Unlock'}.`
    };
  }

  return {
    allowed: true,
    requiredTier,
    tier: membership.tier,
    status: membership.status,
    isBasic: true,
    isExpired: false,
    grantedVia: 'plan',
    reason: requiredTier === 'standard' ? 'allowed_standard' : 'allowed_premium',
    sourceRule,
    message: `${membership.planName || DEFAULT_PREMIUM_PLAN_NAME} access verified.`
  };
}

/**
 * Evaluates ONLY actual configured QualitySource entries (never fabricates missing resolutions).
 */
export function evaluateSourceQualities(input: {
  qualities: ReadonlyArray<QualitySource>;
  movieId: string;
  contentType: 'movie' | 'tv';
  seasonNumber?: number;
  episodeNumber?: number;
  genres?: string[];
  category?: string;
  movieAccessTierMirror?: ContentAccessTier;
  isAdmin?: boolean;
  monetization: ContentMonetizationConfig | null | undefined;
  membership: Pick<
    EffectiveMembershipState,
    'tier' | 'status' | 'isBasic' | 'isExpired' | 'planId' | 'isStandard' | 'isUniversalPremium'
  > & {
    userId?: string;
    planName?: string | null;
  };
  plans?: ReadonlyArray<SubscriptionPlan>;
  megaUnlock?: MegaUnlockConfig | null;
  userGrants?: ReadonlyArray<UserContentGrant>;
  nowMs?: number;
}): Record<string, QualityLockDescriptor> {
  const map: Record<string, QualityLockDescriptor> = {};
  for (const q of input.qualities) {
    const qKey = normalizeQualityKey(q.label);
    if (!qKey) continue;
    const epKey =
      input.contentType === 'tv' && input.seasonNumber !== undefined && input.episodeNumber !== undefined
        ? buildEpisodeOverrideKey(input.movieId, input.seasonNumber, input.episodeNumber)
        : null;
    const rule: QualityAccessRule | undefined =
      (epKey ? input.monetization?.episodeQualityRules?.[epKey]?.[qKey] : undefined) ||
      input.monetization?.movieQualityRules?.[input.movieId]?.[qKey];

    if (q.enabled === false || rule?.enabled === false) {
      const requiredPlanIds = rule?.planIds || [];
      map[qKey] = {
        label: q.label,
        qualityKey: qKey,
        allowed: false,
        enabled: false,
        downloadEnabled: false,
        requiredTier: resolveQualityRuleTier(rule),
        mode: rule?.mode || 'free',
        requiredPlanIds,
        requiredPlanNames: resolvePlanNames(requiredPlanIds, input.plans),
        requiresMegaUnlock: Boolean(rule?.allowMegaUnlock),
        requiresIndividualGrant: false,
        grantedVia: null,
        message: `${q.label} is currently disabled by administrator.`
      };
      continue;
    }

    const evalResult = evaluateContentWatchAccess({
      ...input,
      availableQualities: input.qualities,
      qualityLabel: q.label
    });
    const requiredPlanIds = evalResult.requiredPlanIds || rule?.planIds || [];
    map[qKey] = {
      label: q.label,
      qualityKey: qKey,
      allowed: evalResult.allowed,
      enabled: true,
      downloadEnabled: rule?.downloadEnabled === true,
      requiredTier: rule ? resolveQualityRuleTier(rule) : evalResult.requiredTier === 'standard' ? 'standard' : evalResult.requiredTier === 'premium' ? 'premium' : 'free',
      mode: rule?.mode || (evalResult.allowed ? 'free' : 'plans'),
      requiredPlanIds,
      requiredPlanNames: resolvePlanNames(requiredPlanIds, input.plans),
      requiresMegaUnlock: Boolean(evalResult.requiresMegaUnlock || rule?.allowMegaUnlock),
      requiresIndividualGrant: evalResult.reason === 'requires_individual_grant',
      grantedVia: evalResult.grantedVia === 'admin' ? 'plan' : evalResult.grantedVia || null,
      message: evalResult.message
    };
  }
  return map;
}

/**
 * Redacts restricted stream/embed/quality URLs from a StreamingConfig when the caller
 * is not authorized to view them. Preserves safe metadata + exact QualityLockDescriptors
 * so UI can show clean upgrade prompts without leaking protected URLs.
 */
function stripUndefinedDeep<T>(value: T): T {
  if (Array.isArray(value)) {
    return value
      .filter((item) => item !== undefined)
      .map((item) => stripUndefinedDeep(item)) as unknown as T;
  }
  if (value && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [key, entry] of Object.entries(value as Record<string, unknown>)) {
      if (entry === undefined) continue;
      out[key] = stripUndefinedDeep(entry);
    }
    return out as T;
  }
  return value;
}

export function redactStreamingConfigForAccess(input: {
  config: StreamingConfig | null;
  movieId: string;
  contentType: 'movie' | 'tv';
  genres?: string[];
  movieAccessTierMirror?: ContentAccessTier;
  isAdmin?: boolean;
  monetization: ContentMonetizationConfig | null | undefined;
  membership: EffectiveMembershipState;
  plans?: ReadonlyArray<SubscriptionPlan>;
  megaUnlock?: MegaUnlockConfig | null;
  userGrants?: ReadonlyArray<UserContentGrant>;
  nowMs?: number;
}): {
  config: StreamingConfig | null;
  movieWatchAccess: WatchAccessCheckResult;
  qualityLocks: Record<string, QualityLockDescriptor>;
  episodeAccess: Record<string, WatchAccessCheckResult>;
  episodeQualityLocks: Record<string, Record<string, QualityLockDescriptor>>;
} {
  const {
    config,
    movieId,
    contentType,
    genres,
    movieAccessTierMirror,
    isAdmin = false,
    monetization,
    membership,
    plans,
    megaUnlock,
    userGrants,
    nowMs
  } = input;

  const movieWatchAccess = evaluateContentWatchAccess({
    movieId,
    contentType,
    genres,
    movieAccessTierMirror,
    isAdmin,
    monetization,
    membership,
    plans,
    megaUnlock,
    userGrants,
    nowMs
  });

  if (!config) {
    return {
      config: null,
      movieWatchAccess,
      qualityLocks: {},
      episodeAccess: {},
      episodeQualityLocks: {}
    };
  }

  const qualityLocks = evaluateSourceQualities({
    qualities: config.qualities || [],
    movieId,
    contentType,
    genres,
    movieAccessTierMirror,
    isAdmin,
    monetization,
    membership,
    plans,
    megaUnlock,
    userGrants,
    nowMs
  });

  const redactedQualities: QualitySource[] = (config.qualities || []).map((q) => {
    const qKey = normalizeQualityKey(q.label);
    const allowed = q.enabled !== false && qualityLocks[qKey]?.allowed !== false && movieWatchAccess.allowed;
    return allowed
      ? q
      : {
          label: q.label,
          url: '',
          ...(q.enabled === false ? { enabled: false } : {})
        };
  });

  const firstAllowedQualityUrl = redactedQualities.find((q) => Boolean(q.url) && q.enabled !== false)?.url || '';
  const hasPerQualityRestrictions = Object.values(qualityLocks).some((d) => !d.allowed);
  const moviePrimaryAllowed = movieWatchAccess.allowed && !hasPerQualityRestrictions;

  const sanitizedEpisodes: StreamingConfig['episodes'] = {};
  const episodeAccess: Record<string, WatchAccessCheckResult> = {};
  const episodeQualityLocks: Record<string, Record<string, QualityLockDescriptor>> = {};

  if (config.episodes) {
    for (const [epMapKey, epCfg] of Object.entries(config.episodes)) {
      const epEval = evaluateContentWatchAccess({
        movieId,
        contentType: 'tv',
        seasonNumber: epCfg.seasonNumber,
        episodeNumber: epCfg.episodeNumber,
        genres,
        movieAccessTierMirror,
        isAdmin,
        monetization,
        membership,
        plans,
        megaUnlock,
        userGrants,
        nowMs
      });
      episodeAccess[epMapKey] = epEval;

      const epQLocks = evaluateSourceQualities({
        qualities: epCfg.qualities || [],
        movieId,
        contentType: 'tv',
        seasonNumber: epCfg.seasonNumber,
        episodeNumber: epCfg.episodeNumber,
        genres,
        movieAccessTierMirror,
        isAdmin,
        monetization,
        membership,
        plans,
        megaUnlock,
        userGrants,
        nowMs
      });
      episodeQualityLocks[epMapKey] = epQLocks;

      const epRedactedQualities = (epCfg.qualities || []).map((q) => {
        const qKey = normalizeQualityKey(q.label);
        const allowed = q.enabled !== false && epQLocks[qKey]?.allowed !== false && epEval.allowed;
        return allowed
          ? q
          : {
              label: q.label,
              url: '',
              ...(q.enabled === false ? { enabled: false } : {})
            };
      });
      const epHasRestrictedQuality = Object.values(epQLocks).some((d) => !d.allowed);
      const epPrimaryAllowed = epEval.allowed && !epHasRestrictedQuality;
      const epFallbackAllowedUrl =
        epRedactedQualities.find((q) => Boolean(q.url) && q.enabled !== false)?.url || '';

      sanitizedEpisodes[epMapKey] = epPrimaryAllowed
        ? stripUndefinedDeep({ ...epCfg, qualities: epRedactedQualities })
        : (() => {
            const {
              originalStreamUrl: _o,
              externalFileId: _e,
              embedUrl: _em,
              backupStreamUrl: _b,
              ...safeEpRest
            } = epCfg;
            return stripUndefinedDeep({
              ...safeEpRest,
              streamUrl: epFallbackAllowedUrl,
              ...(epFallbackAllowedUrl ? { originalStreamUrl: epFallbackAllowedUrl } : {}),
              qualities: epRedactedQualities
            });
          })();
    }
  }

  const sanitizedConfig: StreamingConfig = moviePrimaryAllowed
    ? stripUndefinedDeep({
        ...config,
        qualities: redactedQualities,
        ...(config.episodes ? { episodes: sanitizedEpisodes } : {})
      })
    : (() => {
        const {
          originalStreamUrl: _o,
          externalFileId: _e,
          embedUrl: _em,
          backupStreamUrl: _b,
          episodes: _eps,
          ...safeCfgRest
        } = config;
        return stripUndefinedDeep({
          ...safeCfgRest,
          streamUrl: firstAllowedQualityUrl,
          ...(firstAllowedQualityUrl ? { originalStreamUrl: firstAllowedQualityUrl } : {}),
          qualities: redactedQualities,
          ...(config.episodes ? { episodes: sanitizedEpisodes } : {})
        });
      })();

  return {
    config: sanitizedConfig,
    movieWatchAccess,
    qualityLocks,
    episodeAccess,
    episodeQualityLocks
  };
}

export function evaluateMovieAdDisplay(
  movieId: string | null | undefined,
  monetization: ContentMonetizationConfig | null | undefined
): boolean {
  if (!monetization) return false;
  const mode: MovieAdMode = (movieId && monetization.movieAdSettings?.[movieId]) || 'global';
  if (mode === 'enabled') return true;
  if (mode === 'disabled') return false;
  return monetization.globalAdsEnabled === true;
}

export function hasAnyQualityOrEpisodeRestrictions(
  movieId: string,
  monetization: ContentMonetizationConfig | null | undefined
): boolean {
  if (!monetization) return false;
  if (
    monetization.megaUnlockMovies?.[movieId] === true ||
    monetization.megaUnlockSeries?.[movieId] === true ||
    Object.keys(monetization.movieQualityRules?.[movieId] || {}).length > 0
  ) {
    return true;
  }
  const epPrefix = `${movieId}__`;
  if (
    Object.keys(monetization.megaUnlockEpisodes || {}).some(
      (k) => k.startsWith(epPrefix) && monetization.megaUnlockEpisodes?.[k] === true
    ) ||
    Object.keys(monetization.episodeQualityRules || {}).some((k) => k.startsWith(epPrefix)) ||
    Object.keys(monetization.episodePlanAccess || {}).some((k) => k.startsWith(epPrefix)) ||
    Object.entries(monetization.episodeOverrides || {}).some(
      ([k, val]) => k.startsWith(epPrefix) && val === 'premium'
    )
  ) {
    return true;
  }
  return false;
}
