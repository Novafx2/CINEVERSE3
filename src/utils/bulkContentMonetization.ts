import type { MovieItem, StreamingConfig } from '../types/movie';
import type {
  ContentAccessTier,
  ContentMonetizationConfig,
  DownloadAccessMode,
  MegaUnlockConfig,
  SubscriptionPlan
} from '../types/membership';
import {
  FREE_MEMBERSHIP_STATE,
  hasAnyQualityOrEpisodeRestrictions,
  normalizeContentMonetization,
  normalizeMegaUnlockConfig,
  redactStreamingConfigForAccess,
  resolveContentMonetizationTier
} from './membershipPermissions';

export type ContentAccessSelectionMode =
  | 'free'
  | 'standard'
  | 'premium'
  | 'plans'
  | 'mega_unlock'
  | 'admin_only'
  | 'inherit';

export type BulkAccessTargetMode = 'free' | 'standard' | 'premium' | 'mega_unlock' | 'admin_only';

export interface BulkItemFailure {
  id: string;
  title: string;
  type: 'movie' | 'tv';
  error: string;
  stage: 'monetization_config' | 'mirror_sync';
}

export interface BulkAssignmentResult {
  ok: boolean;
  targetMode: BulkAccessTargetMode;
  totalRequested: number;
  succeededIds: string[];
  failedItems: BulkItemFailure[];
  nextMonetization: ContentMonetizationConfig;
  nextMegaUnlock: MegaUnlockConfig;
  configSaved: boolean;
  errorSummary?: string;
}

export interface BulkAssignmentDeps {
  saveMonetization: (config: ContentMonetizationConfig) => Promise<void>;
  saveMegaUnlock: (config: MegaUnlockConfig) => Promise<MegaUnlockConfig | void>;
  getStreamingConfig: (movieId: string) => Promise<StreamingConfig | null>;
  updateMovieMirror: (
    movieId: string,
    patch: { accessTier: ContentAccessTier; hasQualityLocks: boolean }
  ) => Promise<void>;
  savePublicStreamingConfig: (movieId: string, redactedConfig: StreamingConfig) => Promise<void>;
  formatError?: (err: unknown, context: { operation: string; path: string }) => string;
}

export function formatBulkTargetLabel(mode: BulkAccessTargetMode): string {
  switch (mode) {
    case 'free':
      return 'FREE BROWSING (PKR 0)';
    case 'standard':
      return 'STANDARD PLAN (PKR 350 / 30 Days)';
    case 'premium':
      return 'UNIVERSAL PREMIUM (PKR 600 / 30 Days)';
    case 'mega_unlock':
      return 'MEGA UNLOCK';
    case 'admin_only':
      return 'ADMIN ONLY';
  }
}

export function formatBulkTargetShortLabel(mode: BulkAccessTargetMode): string {
  switch (mode) {
    case 'free':
      return 'FREE';
    case 'standard':
      return 'STANDARD';
    case 'premium':
      return 'PREMIUM';
    case 'mega_unlock':
      return 'MEGA UNLOCK';
    case 'admin_only':
      return 'ADMIN ONLY';
  }
}

/**
 * Pure helper applying a target access mode cleanly across all mutually exclusive tier maps
 * for a single movie or series without touching unrelated titles or fields.
 */
export function applyModeToItemMonetization(
  base: ContentMonetizationConfig,
  item: Pick<MovieItem, 'id' | 'type'>,
  mode: ContentAccessSelectionMode,
  activePlans: ReadonlyArray<SubscriptionPlan> = []
): ContentMonetizationConfig {
  const isMovie = item.type === 'movie';
  const currentPlans = isMovie
    ? base.moviePlanAccess[item.id] || []
    : base.seriesPlanAccess[item.id] || [];

  const explicitFree = { ...(isMovie ? base.explicitFreeMovies : base.explicitFreeSeries) };
  const standardMap = { ...(isMovie ? base.standardMovies : base.standardSeries) };
  const premiumMap = { ...(isMovie ? base.premiumMovies : base.premiumSeries) };
  const adminOnlyMap = { ...(isMovie ? base.adminOnlyMovies : base.adminOnlySeries) };
  const planAccessMap = { ...(isMovie ? base.moviePlanAccess : base.seriesPlanAccess) };
  const megaMap = { ...(isMovie ? base.megaUnlockMovies : base.megaUnlockSeries) };

  // Clear every mutually exclusive flag first to guarantee no duplicate/conflicting records
  delete explicitFree[item.id];
  delete standardMap[item.id];
  delete premiumMap[item.id];
  delete adminOnlyMap[item.id];
  delete planAccessMap[item.id];
  delete megaMap[item.id];

  if (mode === 'free') {
    explicitFree[item.id] = true;
  } else if (mode === 'standard') {
    standardMap[item.id] = true;
  } else if (mode === 'premium') {
    premiumMap[item.id] = true;
  } else if (mode === 'plans') {
    premiumMap[item.id] = true;
    planAccessMap[item.id] =
      currentPlans.length > 0
        ? currentPlans
        : activePlans
            .filter((p) => p.id !== 'free_browsing')
            .slice(0, 1)
            .map((p) => p.id);
  } else if (mode === 'mega_unlock') {
    premiumMap[item.id] = true;
    megaMap[item.id] = true;
  } else if (mode === 'admin_only') {
    adminOnlyMap[item.id] = true;
  }

  return normalizeContentMonetization(
    isMovie
      ? {
          ...base,
          explicitFreeMovies: explicitFree,
          standardMovies: standardMap,
          premiumMovies: premiumMap,
          adminOnlyMovies: adminOnlyMap,
          moviePlanAccess: planAccessMap,
          megaUnlockMovies: megaMap
        }
      : {
          ...base,
          explicitFreeSeries: explicitFree,
          standardSeries: standardMap,
          premiumSeries: premiumMap,
          adminOnlySeries: adminOnlyMap,
          seriesPlanAccess: planAccessMap,
          megaUnlockSeries: megaMap
        }
  );
}

/**
 * Keeps global `megaUnlock` config synchronized so removing an item from Mega Unlock
 * (by setting it to FREE, STANDARD, or PREMIUM) clears stale `megaUnlock.movieIds`/`seriesIds`.
 */
export function applyModeToMegaUnlock(
  baseMega: MegaUnlockConfig,
  item: Pick<MovieItem, 'id' | 'type'>,
  mode: ContentAccessSelectionMode
): MegaUnlockConfig {
  const isMovie = item.type === 'movie';
  if (mode === 'mega_unlock') {
    const idList = isMovie ? baseMega.movieIds : baseMega.seriesIds;
    if (baseMega.enabled && idList.includes(item.id)) {
      return baseMega;
    }
    return normalizeMegaUnlockConfig({
      ...baseMega,
      enabled: true,
      ...(isMovie
        ? { movieIds: Array.from(new Set([...baseMega.movieIds, item.id])) }
        : { seriesIds: Array.from(new Set([...baseMega.seriesIds, item.id])) })
    });
  }

  const hasId = isMovie
    ? baseMega.movieIds.includes(item.id)
    : baseMega.seriesIds.includes(item.id);
  if (!hasId) {
    return baseMega;
  }

  return normalizeMegaUnlockConfig({
    ...baseMega,
    ...(isMovie
      ? { movieIds: baseMega.movieIds.filter((id) => id !== item.id) }
      : { seriesIds: baseMega.seriesIds.filter((id) => id !== item.id) })
  });
}

export function buildBulkMonetizationPatch(input: {
  selectedItems: ReadonlyArray<MovieItem>;
  targetMode: BulkAccessTargetMode;
  downloadMode: DownloadAccessMode | 'keep';
  monetization: ContentMonetizationConfig;
  megaUnlock: MegaUnlockConfig;
  activePlans?: ReadonlyArray<SubscriptionPlan>;
}): {
  nextMonetization: ContentMonetizationConfig;
  nextMegaUnlock: MegaUnlockConfig;
  megaChanged: boolean;
} {
  const {
    selectedItems,
    targetMode,
    downloadMode,
    monetization,
    megaUnlock,
    activePlans = []
  } = input;

  let nextMonetization = monetization;
  let nextMegaUnlock = megaUnlock;

  // Deduplicate selectedItems by id while preserving order
  const seenIds = new Set<string>();
  const uniqueItems: MovieItem[] = [];
  for (const item of selectedItems) {
    if (!seenIds.has(item.id)) {
      seenIds.add(item.id);
      uniqueItems.push(item);
    }
  }

  for (const item of uniqueItems) {
    nextMonetization = applyModeToItemMonetization(nextMonetization, item, targetMode, activePlans);
    nextMegaUnlock = applyModeToMegaUnlock(nextMegaUnlock, item, targetMode);

    if (downloadMode !== 'keep') {
      if (item.type === 'movie') {
        nextMonetization = normalizeContentMonetization({
          ...nextMonetization,
          movieDownloadRules: {
            ...(nextMonetization.movieDownloadRules || {}),
            [item.id]: downloadMode
          }
        });
      } else {
        nextMonetization = normalizeContentMonetization({
          ...nextMonetization,
          seriesDownloadRules: {
            ...(nextMonetization.seriesDownloadRules || {}),
            [item.id]: downloadMode
          }
        });
      }
    }
  }

  return {
    nextMonetization,
    nextMegaUnlock,
    megaChanged: nextMegaUnlock !== megaUnlock
  };
}

function defaultFormatError(err: unknown): string {
  if (err instanceof Error && err.message.trim()) {
    return err.message.trim();
  }
  return 'Unexpected Firestore error during update.';
}

/**
 * Safely executes bulk content plan assignment:
 * 1. Persists unified `membershipConfig/monetization` (and `membershipConfig/megaUnlock` if changed).
 *    If that fails, aborts safely without touching individual movies and marks all items failed for retry.
 * 2. Updates ONLY the selected movies' non-destructive mirror fields (`accessTier`, `hasQualityLocks`)
 *    and redacted `publicStreamingConfigs/{id}`, isolating per-item errors so partial failures are
 *    accurately reported and individually retryable.
 */
export async function executeBulkAccessAssignment(input: {
  selectedItems: ReadonlyArray<MovieItem>;
  targetMode: BulkAccessTargetMode;
  downloadMode: DownloadAccessMode | 'keep';
  monetization: ContentMonetizationConfig;
  megaUnlock: MegaUnlockConfig;
  streamingCache?: Record<string, StreamingConfig | null | undefined>;
  activePlans?: ReadonlyArray<SubscriptionPlan>;
  deps: BulkAssignmentDeps;
}): Promise<BulkAssignmentResult> {
  const {
    selectedItems,
    targetMode,
    downloadMode,
    monetization,
    megaUnlock,
    streamingCache = {},
    activePlans = [],
    deps
  } = input;

  const uniqueItems: MovieItem[] = [];
  const seen = new Set<string>();
  for (const item of selectedItems) {
    if (!seen.has(item.id)) {
      seen.add(item.id);
      uniqueItems.push(item);
    }
  }

  if (uniqueItems.length === 0) {
    return {
      ok: true,
      targetMode,
      totalRequested: 0,
      succeededIds: [],
      failedItems: [],
      nextMonetization: monetization,
      nextMegaUnlock: megaUnlock,
      configSaved: false
    };
  }

  const formatError = deps.formatError || ((err) => defaultFormatError(err));

  const { nextMonetization, nextMegaUnlock, megaChanged } = buildBulkMonetizationPatch({
    selectedItems: uniqueItems,
    targetMode,
    downloadMode,
    monetization,
    megaUnlock,
    activePlans
  });

  // Step 1: Save primary monetization config (and Mega Unlock list if modified)
  try {
    await deps.saveMonetization(nextMonetization);
    if (megaChanged) {
      await deps.saveMegaUnlock(nextMegaUnlock);
    }
  } catch (err) {
    const message = formatError(err, {
      operation: 'update',
      path: 'membershipConfig/monetization'
    });
    return {
      ok: false,
      targetMode,
      totalRequested: uniqueItems.length,
      succeededIds: [],
      failedItems: uniqueItems.map((item) => ({
        id: item.id,
        title: item.title,
        type: item.type,
        error: message,
        stage: 'monetization_config'
      })),
      nextMonetization: monetization,
      nextMegaUnlock: megaUnlock,
      configSaved: false,
      errorSummary: message
    };
  }

  // Step 2: Safely update only the selected movies' mirror metadata & redacted streaming config
  const succeededIds: string[] = [];
  const failedItems: BulkItemFailure[] = [];

  // Process in bounded concurrent batches of 8 to avoid overwhelming browser/Firestore sockets
  const BATCH_SIZE = 8;
  for (let i = 0; i < uniqueItems.length; i += BATCH_SIZE) {
    const chunk = uniqueItems.slice(i, i + BATCH_SIZE);
    const results = await Promise.all(
      chunk.map(async (item): Promise<{ ok: true; id: string } | { ok: false; failure: BulkItemFailure }> => {
        try {
          const resolvedTier = resolveContentMonetizationTier(item, nextMonetization, nextMegaUnlock);
          const effectiveTier: ContentAccessTier =
            resolvedTier === 'unconfigured' ? 'free' : resolvedTier;
          const restricted =
            hasAnyQualityOrEpisodeRestrictions(item.id, nextMonetization) ||
            effectiveTier !== 'free';

          await deps.updateMovieMirror(item.id, {
            accessTier: effectiveTier,
            hasQualityLocks: restricted
          });

          const cached = streamingCache[item.id];
          const fullConfig =
            cached !== undefined ? cached : await deps.getStreamingConfig(item.id).catch(() => null);

          if (fullConfig) {
            const redacted = redactStreamingConfigForAccess({
              config: fullConfig,
              movieId: item.id,
              contentType: item.type,
              genres: item.genres,
              movieAccessTierMirror: effectiveTier,
              monetization: nextMonetization,
              membership: FREE_MEMBERSHIP_STATE,
              megaUnlock: nextMegaUnlock,
              userGrants: []
            });
            if (redacted.config) {
              await deps.savePublicStreamingConfig(item.id, redacted.config);
            }
          }

          return { ok: true, id: item.id };
        } catch (err) {
          return {
            ok: false,
            failure: {
              id: item.id,
              title: item.title,
              type: item.type,
              error: formatError(err, {
                operation: 'update',
                path: `movies/${item.id}`
              }),
              stage: 'mirror_sync'
            }
          };
        }
      })
    );

    for (const r of results) {
      if (r.ok) {
        succeededIds.push(r.id);
      } else {
        failedItems.push(r.failure);
      }
    }
  }

  return {
    ok: failedItems.length === 0,
    targetMode,
    totalRequested: uniqueItems.length,
    succeededIds,
    failedItems,
    nextMonetization,
    nextMegaUnlock,
    configSaved: true,
    errorSummary:
      failedItems.length > 0
        ? `${failedItems.length} of ${uniqueItems.length} title(s) failed mirror sync and can be retried.`
        : undefined
  };
}
