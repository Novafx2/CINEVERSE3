import assert from 'node:assert/strict';
import type { MovieItem, StreamingConfig } from '../src/types/movie';
import type { ContentMonetizationConfig, EffectiveMembershipState } from '../src/types/membership';
import {
  DEFAULT_CONTENT_MONETIZATION,
  FREE_MEMBERSHIP_STATE,
  evaluateContentWatchAccess,
  evaluateDownloadAccess,
  evaluateEffectiveMembership,
  evaluateSourceQualities,
  getRecommendedQualityRuleForLabel,
  getRecommendedQualityTierForLabel,
  normalizeContentMonetization,
  redactStreamingConfigForAccess,
  resolveQualityRuleTier
} from '../src/utils/membershipPermissions';
import { inspectMovieSourceQuality } from '../src/utils/catalogAiScanner';

const sampleMovie: MovieItem = {
  id: 'movie_mt_1',
  title: 'Test Multi-Tier Film',
  type: 'movie',
  releaseYear: 2026,
  genres: ['Sci-Fi'],
  synopsis: 'Fixture movie verifying multi-tier per-quality membership access and download controls.',
  posterUrl: 'https://example.com/poster.jpg',
  backdropUrl: 'https://example.com/backdrop.jpg',
  rating: '8.4',
  imdbRating: 8.4,
  matchScore: 95,
  duration: '2h 05m',
  director: 'Director Fixture',
  cast: [],
  reviews: [],
  accessTier: 'free'
};

const sampleStreamConfig: StreamingConfig = {
  id: 'movie_mt_1',
  movieId: 'movie_mt_1',
  contentType: 'movie',
  providerName: 'Direct',
  streamType: 'mp4',
  subtitles: [],
  enabled: true,
  updatedAt: '2026-12-22T00:00:00.000Z',
  streamUrl: 'https://cdn.example.com/movie-360p.mp4',
  qualities: [
    { label: '360p', url: 'https://cdn.example.com/movie-360p.mp4', enabled: true },
    { label: '480p', url: 'https://cdn.example.com/movie-480p.mp4', enabled: true },
    { label: '720p', url: 'https://cdn.example.com/movie-720p.mp4', enabled: true },
    { label: '1080p', url: 'https://cdn.example.com/movie-1080p.mp4', enabled: true }
  ]
};

const STANDARD_MEMBER: EffectiveMembershipState = {
  ...FREE_MEMBERSHIP_STATE,
  tier: 'standard',
  tierLevel: 'standard',
  status: 'active',
  isBasic: true,
  isStandard: true,
  isUniversalPremium: false,
  planId: 'standard_monthly',
  planName: 'STANDARD'
};

const PREMIUM_MEMBER: EffectiveMembershipState = {
  ...FREE_MEMBERSHIP_STATE,
  tier: 'premium',
  tierLevel: 'premium',
  status: 'active',
  isBasic: true,
  isStandard: false,
  isUniversalPremium: true,
  planId: 'premium_monthly',
  planName: 'CINEVERSE UNIVERSAL PREMIUM'
};

// 1. Default recommended tiers & downloads OFF
assert.equal(getRecommendedQualityTierForLabel('360p'), 'free');
assert.equal(getRecommendedQualityTierForLabel('480p'), 'standard');
assert.equal(getRecommendedQualityTierForLabel('720p'), 'premium');
assert.equal(getRecommendedQualityTierForLabel('1080p'), 'premium');

const rule360 = getRecommendedQualityRuleForLabel('360p', 'default');
const rule480 = getRecommendedQualityRuleForLabel('480p', 'default');
const rule720 = getRecommendedQualityRuleForLabel('720p', 'default');
const rule1080 = getRecommendedQualityRuleForLabel('1080p', 'default');
assert.equal(rule360.downloadEnabled, false);
assert.equal(rule480.downloadEnabled, false);
assert.equal(rule720.downloadEnabled, false);
assert.equal(rule1080.downloadEnabled, false);
assert.equal(resolveQualityRuleTier(rule360), 'free');
assert.equal(resolveQualityRuleTier(rule480), 'standard');
assert.equal(resolveQualityRuleTier(rule720), 'premium');
assert.equal(resolveQualityRuleTier(rule1080), 'premium');

// 2. normalizeContentMonetization preserves FREE rules that carry metadata
const rawMonetization: ContentMonetizationConfig = {
  ...DEFAULT_CONTENT_MONETIZATION,
  explicitFreeMovies: { [sampleMovie.id]: true },
  movieQualityRules: {
    [sampleMovie.id]: {
      '360p': { ...rule360, manualOverride: true, source: 'manual', downloadEnabled: false },
      '480p': { ...rule480, downloadEnabled: true },
      '720p': { ...rule720, downloadEnabled: false },
      '1080p': { ...rule1080, downloadEnabled: true }
    }
  }
};
const normalized = normalizeContentMonetization(rawMonetization);
assert.ok(normalized.movieQualityRules[sampleMovie.id]?.['360p'], '360p FREE rule with manualOverride must be preserved');
assert.equal(normalized.movieQualityRules[sampleMovie.id]['360p'].manualOverride, true);
assert.equal(normalized.movieQualityRules[sampleMovie.id]['360p'].source, 'manual');
assert.equal(normalized.movieQualityRules[sampleMovie.id]['480p'].downloadEnabled, true);
assert.equal(normalized.movieQualityRules[sampleMovie.id]['1080p'].downloadEnabled, true);

// 3. Access matrix across FREE / STANDARD / PREMIUM / EXPIRED
const check = (membership: EffectiveMembershipState, qualityLabel: string) =>
  evaluateContentWatchAccess({
    movieId: sampleMovie.id,
    contentType: 'movie',
    qualityLabel,
    availableQualities: sampleStreamConfig.qualities,
    movieAccessTierMirror: 'free',
    monetization: normalized,
    membership
  });

assert.equal(check(FREE_MEMBERSHIP_STATE, '360p').allowed, true);
assert.equal(check(FREE_MEMBERSHIP_STATE, '480p').allowed, false);
assert.equal(check(FREE_MEMBERSHIP_STATE, '720p').allowed, false);
assert.equal(check(FREE_MEMBERSHIP_STATE, '1080p').allowed, false);

assert.equal(check(STANDARD_MEMBER, '360p').allowed, true);
assert.equal(check(STANDARD_MEMBER, '480p').allowed, true);
assert.equal(check(STANDARD_MEMBER, '720p').allowed, false);
assert.equal(check(STANDARD_MEMBER, '1080p').allowed, false);

assert.equal(check(PREMIUM_MEMBER, '360p').allowed, true);
assert.equal(check(PREMIUM_MEMBER, '480p').allowed, true);
assert.equal(check(PREMIUM_MEMBER, '720p').allowed, true);
assert.equal(check(PREMIUM_MEMBER, '1080p').allowed, true);

// Expired paid user must drop back to FREE
const expiredMember = evaluateEffectiveMembership(
  {
    userId: 'u_exp',
    tier: 'premium',
    status: 'active',
    planId: 'premium_monthly',
    expiresAt: new Date(Date.now() - 60_000).toISOString(),
    source: 'payment_verified'
  },
  Date.now()
);
assert.equal(expiredMember.tier, 'free');
assert.equal(check(expiredMember, '360p').allowed, true);
assert.equal(check(expiredMember, '480p').allowed, false);
assert.equal(check(expiredMember, '1080p').allowed, false);

// 4. URL redaction never leaks unauthorized quality URLs
const redactedForFree = redactStreamingConfigForAccess({
  config: sampleStreamConfig,
  movieId: sampleMovie.id,
  contentType: 'movie',
  movieAccessTierMirror: 'free',
  monetization: normalized,
  membership: FREE_MEMBERSHIP_STATE
});
const freeUrlsByLabel = Object.fromEntries(
  (redactedForFree.config?.qualities || []).map((q) => [q.label, q.url])
);
assert.equal(freeUrlsByLabel['360p'], 'https://cdn.example.com/movie-360p.mp4');
assert.equal(freeUrlsByLabel['480p'], '');
assert.equal(freeUrlsByLabel['720p'], '');
assert.equal(freeUrlsByLabel['1080p'], '');

const redactedForStd = redactStreamingConfigForAccess({
  config: sampleStreamConfig,
  movieId: sampleMovie.id,
  contentType: 'movie',
  movieAccessTierMirror: 'free',
  monetization: normalized,
  membership: STANDARD_MEMBER
});
const stdUrlsByLabel = Object.fromEntries(
  (redactedForStd.config?.qualities || []).map((q) => [q.label, q.url])
);
assert.equal(stdUrlsByLabel['360p'], 'https://cdn.example.com/movie-360p.mp4');
assert.equal(stdUrlsByLabel['480p'], 'https://cdn.example.com/movie-480p.mp4');
assert.equal(stdUrlsByLabel['720p'], '');
assert.equal(stdUrlsByLabel['1080p'], '');

const redactedForPrem = redactStreamingConfigForAccess({
  config: sampleStreamConfig,
  movieId: sampleMovie.id,
  contentType: 'movie',
  movieAccessTierMirror: 'free',
  monetization: normalized,
  membership: PREMIUM_MEMBER
});
assert.ok(redactedForPrem.config?.qualities?.every((q) => q.url.startsWith('https://')));

// 5. Disabled quality enforcement & requiredTier metadata
const disabledMon = normalizeContentMonetization({
  ...normalized,
  movieQualityRules: {
    [sampleMovie.id]: {
      ...normalized.movieQualityRules[sampleMovie.id],
      '720p': { ...rule720, enabled: false }
    }
  }
});
assert.equal(
  evaluateContentWatchAccess({
    movieId: sampleMovie.id,
    contentType: 'movie',
    qualityLabel: '720p',
    availableQualities: sampleStreamConfig.qualities,
    movieAccessTierMirror: 'free',
    monetization: disabledMon,
    membership: PREMIUM_MEMBER
  }).reason,
  'disabled_quality'
);

const locks = evaluateSourceQualities({
  qualities: sampleStreamConfig.qualities || [],
  movieId: sampleMovie.id,
  contentType: 'movie',
  movieAccessTierMirror: 'free',
  monetization: normalized,
  membership: FREE_MEMBERSHIP_STATE
});
assert.equal(locks['360p']?.requiredTier, 'free');
assert.equal(locks['480p']?.requiredTier, 'standard');
assert.equal(locks['480p']?.downloadEnabled, true);
assert.equal(locks['720p']?.requiredTier, 'premium');
assert.equal(locks['1080p']?.requiredTier, 'premium');

// 6. Per-quality download security
const dlCheck = (membership: EffectiveMembershipState, qualityLabel: string) =>
  evaluateDownloadAccess({
    movie: { id: sampleMovie.id, title: sampleMovie.title, type: 'movie', accessTier: 'free' },
    qualityLabel,
    membership,
    monetization: normalized
  });

assert.equal(dlCheck(FREE_MEMBERSHIP_STATE, '360p').allowed, false, '360p download OFF must block Free user');
assert.equal(dlCheck(FREE_MEMBERSHIP_STATE, '480p').allowed, false, 'Free user blocked from Standard 480p download');
assert.equal(dlCheck(STANDARD_MEMBER, '480p').allowed, true, 'Standard user allowed enabled Standard 480p download');
assert.equal(dlCheck(STANDARD_MEMBER, '720p').allowed, false, 'Standard user blocked from 720p download');
assert.equal(dlCheck(STANDARD_MEMBER, '1080p').allowed, false, 'Standard user blocked from Premium 1080p download');
assert.equal(dlCheck(PREMIUM_MEMBER, '720p').allowed, false, '720p download OFF must block even Premium user');
assert.equal(dlCheck(PREMIUM_MEMBER, '1080p').allowed, true, 'Premium user allowed enabled 1080p download');

// 7. Google Drive single embed strictly marked UNKNOWN / SOURCE LIMITATION (no fake resolutions)
const driveMovie: MovieItem = {
  ...sampleMovie,
  id: 'movie_drive_1',
  streamingMode: 'embed',
  streamUrl: 'https://drive.google.com/file/d/1ABC123XYZ/preview'
};
const driveInspection = inspectMovieSourceQuality(driveMovie, null);
assert.equal(driveInspection.sourceKind, 'google_drive');
assert.equal(driveInspection.verifiedQualityStatus, 'unknown');
assert.equal(driveInspection.verifiedQualities.length, 0);
assert.equal(driveInspection.qualityEnforceable, false);

// Direct multi-quality properly marked VERIFIED
const multiInspection = inspectMovieSourceQuality(sampleMovie, sampleStreamConfig);
assert.equal(multiInspection.verifiedQualityStatus, 'verified');
assert.deepEqual(multiInspection.verifiedQualities, ['360p', '480p', '720p', '1080p']);
assert.equal(multiInspection.qualityEnforceable, true);

// 8. Regression: redactStreamingConfigForAccess must NEVER leave `undefined` field values
// (Firestore setDoc throws on undefined fields such as backupStreamUrl, originalStreamUrl, embedUrl, externalFileId).
function assertNoUndefinedValues(obj: unknown, path = 'root'): void {
  if (obj === undefined) {
    assert.fail(`Found unsupported undefined value at ${path}`);
  }
  if (Array.isArray(obj)) {
    obj.forEach((v, i) => assertNoUndefinedValues(v, `${path}[${i}]`));
    return;
  }
  if (obj && typeof obj === 'object') {
    for (const [k, v] of Object.entries(obj as Record<string, unknown>)) {
      if (v === undefined) {
        assert.fail(`Found unsupported undefined field "${k}" at ${path}`);
      }
      assertNoUndefinedValues(v, `${path}.${k}`);
    }
  }
}

const configWithExtras: StreamingConfig = {
  ...sampleStreamConfig,
  originalStreamUrl: 'https://cdn.example.com/original.mp4',
  externalFileId: 'drive-id-123',
  embedUrl: 'https://drive.google.com/file/d/drive-id-123/preview',
  backupStreamUrl: 'https://cdn.example.com/backup.mp4',
  episodes: {
    s1_e1: {
      seasonNumber: 1,
      episodeNumber: 1,
      providerName: 'Direct',
      streamType: 'mp4',
      streamUrl: 'https://cdn.example.com/ep1.mp4',
      originalStreamUrl: 'https://cdn.example.com/ep1-orig.mp4',
      externalFileId: 'ep-drive-id',
      embedUrl: 'https://drive.google.com/file/d/ep-drive-id/preview',
      backupStreamUrl: 'https://cdn.example.com/ep1-bak.mp4',
      qualities: [{ label: '1080p', url: 'https://cdn.example.com/ep1-1080p.mp4', enabled: true }],
      subtitles: []
    }
  }
};
const lockedRedacted = redactStreamingConfigForAccess({
  config: configWithExtras,
  movieId: sampleMovie.id,
  contentType: 'movie',
  movieAccessTierMirror: 'premium',
  monetization: normalized,
  membership: FREE_MEMBERSHIP_STATE
});
assert.ok(lockedRedacted.config);
assertNoUndefinedValues(lockedRedacted.config);
assert.equal('backupStreamUrl' in lockedRedacted.config, false);
assert.equal('embedUrl' in lockedRedacted.config, false);
assert.equal('externalFileId' in lockedRedacted.config, false);
assert.equal(lockedRedacted.config.originalStreamUrl, 'https://cdn.example.com/movie-360p.mp4');
assert.equal('backupStreamUrl' in (lockedRedacted.config.episodes?.s1_e1 || {}), false);

console.log('ALL MULTI-TIER QUALITY, REDACTION, DOWNLOAD, AND SOURCE INSPECTION ASSERTIONS PASSED.');
