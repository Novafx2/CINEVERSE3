import assert from 'node:assert/strict';
import type { MovieItem, StreamingConfig } from '../src/types/movie';
import type { ContentMonetizationConfig, MegaUnlockConfig } from '../src/types/membership';
import {
  DEFAULT_CONTENT_MONETIZATION,
  DEFAULT_MEGA_UNLOCK_CONFIG,
  normalizeContentMonetization,
  normalizeMegaUnlockConfig,
  resolveContentMonetizationTier
} from '../src/utils/membershipPermissions';
import {
  buildBulkMonetizationPatch,
  executeBulkAccessAssignment
} from '../src/utils/bulkContentMonetization';

const makeMovie = (id: string, title: string, type: 'movie' | 'tv' = 'movie'): MovieItem => ({
  id,
  title,
  type,
  synopsis: `Synopsis for ${title}`,
  posterUrl: `https://example.com/${id}.jpg`,
  backdropUrl: `https://example.com/${id}-bg.jpg`,
  releaseYear: 2024,
  genres: ['Action', 'Sci-Fi'],
  rating: 'PG-13',
  imdbRating: 8.5,
  matchScore: 95,
  duration: type === 'tv' ? '2 Seasons' : '2h 15m',
  cast: [],
  director: 'Director Name',
  reviews: [],
  streamUrl: `https://cdn.example.com/${id}.mp4`,
  accessTier: 'free'
});

async function run() {
  const m1 = makeMovie('m1', 'Dune Part Two');
  const m2 = makeMovie('m2', 'Interstellar');
  const m3 = makeMovie('m3', 'The Batman');
  const s1 = makeMovie('s1', 'Severance', 'tv');
  const mUnselected = makeMovie('m4', 'Untouched Classic');

  const initialMon: ContentMonetizationConfig = normalizeContentMonetization({
    ...DEFAULT_CONTENT_MONETIZATION,
    megaUnlockMovies: { m1: true },
    moviePlanAccess: { m2: ['premium_monthly'] },
    premiumMovies: { m1: true, m2: true },
    explicitFreeMovies: { m3: true, m4: true },
    standardSeries: { s1: true },
    movieDownloadRules: { m1: 'premium', m4: 'disabled' }
  });

  const initialMega: MegaUnlockConfig = normalizeMegaUnlockConfig({
    ...DEFAULT_MEGA_UNLOCK_CONFIG,
    enabled: true,
    movieIds: ['m1'],
    seriesIds: []
  });

  // 1. Mutually exclusive bulk switch to STANDARD removes megaUnlock + explicitFree + premium + planAccess
  //    while leaving m4 completely untouched and preserving download rules when downloadMode === 'keep'.
  const patch1 = buildBulkMonetizationPatch({
    selectedItems: [m1, m2, m3, s1],
    targetMode: 'standard',
    downloadMode: 'keep',
    monetization: initialMon,
    megaUnlock: initialMega
  });

  assert.equal(resolveContentMonetizationTier(m1, patch1.nextMonetization, patch1.nextMegaUnlock), 'standard');
  assert.equal(resolveContentMonetizationTier(m2, patch1.nextMonetization, patch1.nextMegaUnlock), 'standard');
  assert.equal(resolveContentMonetizationTier(m3, patch1.nextMonetization, patch1.nextMegaUnlock), 'standard');
  assert.equal(resolveContentMonetizationTier(s1, patch1.nextMonetization, patch1.nextMegaUnlock), 'standard');
  assert.equal(resolveContentMonetizationTier(mUnselected, patch1.nextMonetization, patch1.nextMegaUnlock), 'free');

  // Verify conflicting flags cleared
  assert.equal(patch1.nextMonetization.explicitFreeMovies?.m3, undefined);
  assert.equal(patch1.nextMonetization.premiumMovies.m1, undefined);
  assert.equal(patch1.nextMonetization.premiumMovies.m2, undefined);
  assert.equal(patch1.nextMonetization.megaUnlockMovies?.m1, undefined);
  assert.equal(patch1.nextMonetization.moviePlanAccess.m2, undefined);
  assert.equal(patch1.nextMegaUnlock.movieIds.includes('m1'), false);

  // Preserved unrelated movie & existing download rule
  assert.equal(patch1.nextMonetization.explicitFreeMovies?.m4, true);
  assert.equal(patch1.nextMonetization.movieDownloadRules?.m1, 'premium');
  assert.equal(patch1.nextMonetization.movieDownloadRules?.m4, 'disabled');

  // 2. Partial failure tracking & retry for only failed movies
  const mirrorCalls: Record<string, { accessTier: string; hasQualityLocks: boolean }> = {};
  const publicStreamCalls: string[] = [];
  let failM2Once = true;

  const sampleStream: StreamingConfig = {
    id: 'm1',
    movieId: 'm1',
    contentType: 'movie',
    enabled: true,
    providerName: 'CDN Direct',
    streamUrl: 'https://cdn.example.com/m1.mp4',
    streamType: 'mp4',
    qualities: [],
    subtitles: [],
    updatedAt: '2026-01-01T00:00:00.000Z'
  };

  const resPartial = await executeBulkAccessAssignment({
    selectedItems: [m1, m2, m3],
    targetMode: 'premium',
    downloadMode: 'keep',
    monetization: patch1.nextMonetization,
    megaUnlock: patch1.nextMegaUnlock,
    streamingCache: { m1: sampleStream, m2: null, m3: null },
    deps: {
      saveMonetization: async () => undefined,
      saveMegaUnlock: async () => undefined,
      getStreamingConfig: async () => null,
      updateMovieMirror: async (id, patch) => {
        if (id === 'm2' && failM2Once) {
          failM2Once = false;
          throw new Error('Simulated Firestore transient network error');
        }
        mirrorCalls[id] = patch;
      },
      savePublicStreamingConfig: async (id) => {
        publicStreamCalls.push(id);
      }
    }
  });

  assert.equal(resPartial.ok, false);
  assert.equal(resPartial.configSaved, true);
  assert.deepEqual(resPartial.succeededIds.sort(), ['m1', 'm3']);
  assert.equal(resPartial.failedItems.length, 1);
  assert.equal(resPartial.failedItems[0].id, 'm2');
  assert.equal(mirrorCalls.m1.accessTier, 'premium');
  assert.equal(mirrorCalls.m3.accessTier, 'premium');
  assert.equal(mirrorCalls.m4, undefined); // Unselected never touched
  assert.deepEqual(publicStreamCalls, ['m1']);

  // Retry failed item m2
  const resRetry = await executeBulkAccessAssignment({
    selectedItems: [m2],
    targetMode: 'premium',
    downloadMode: 'keep',
    monetization: resPartial.nextMonetization,
    megaUnlock: resPartial.nextMegaUnlock,
    streamingCache: { m2: null },
    deps: {
      saveMonetization: async () => undefined,
      saveMegaUnlock: async () => undefined,
      getStreamingConfig: async () => null,
      updateMovieMirror: async (id, patch) => {
        mirrorCalls[id] = patch;
      },
      savePublicStreamingConfig: async (id) => {
        publicStreamCalls.push(id);
      }
    }
  });

  assert.equal(resRetry.ok, true);
  assert.deepEqual(resRetry.succeededIds, ['m2']);
  assert.equal(resRetry.failedItems.length, 0);
  assert.equal(mirrorCalls.m2.accessTier, 'premium');

  // 3. Config save failure safely preserves prior state and marks all items failed for retry
  const resConfigFail = await executeBulkAccessAssignment({
    selectedItems: [m1, m3],
    targetMode: 'free',
    downloadMode: 'keep',
    monetization: resRetry.nextMonetization,
    megaUnlock: resRetry.nextMegaUnlock,
    deps: {
      saveMonetization: async () => {
        throw new Error('Missing or insufficient permissions');
      },
      saveMegaUnlock: async () => undefined,
      getStreamingConfig: async () => null,
      updateMovieMirror: async () => {
        throw new Error('Should not be called when monetization config save fails');
      },
      savePublicStreamingConfig: async () => undefined
    }
  });

  assert.equal(resConfigFail.ok, false);
  assert.equal(resConfigFail.configSaved, false);
  assert.equal(resConfigFail.succeededIds.length, 0);
  assert.equal(resConfigFail.failedItems.length, 2);
  assert.equal(resolveContentMonetizationTier(m1, resConfigFail.nextMonetization, resConfigFail.nextMegaUnlock), 'premium');

  console.log('ALL BULK MONETIZATION VERIFICATION CHECKS PASSED (3 scenarios, 0 errors)');
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
