import {
  collection,
  documentId,
  getDocs,
  limit,
  orderBy,
  query,
  startAfter,
  type DocumentData,
  type Query,
  type QueryDocumentSnapshot,
  type QuerySnapshot
} from 'firebase/firestore';
import { db } from '../lib/firebase';
import type { MovieItem, StreamingConfig } from '../types/movie';
import type {
  ContentMonetizationConfig,
  DownloadAccessMode,
  MegaUnlockConfig,
  ResolvedContentAccessTier
} from '../types/membership';
import { resolveContentMonetizationTier } from './membershipPermissions';

export type VerifiedQualityStatus = 'verified' | 'unknown' | 'missing';

export interface MovieSourceInspection {
  sourceKind: 'google_drive' | 'direct_multi_quality' | 'direct_single' | 'embed_other' | 'missing';
  verifiedQualityStatus: VerifiedQualityStatus;
  verifiedQualities: string[];
  qualityEnforceable: boolean;
  hasWatchLink: boolean;
  hasDownloadableSource: boolean;
  downloadSourceReason: string;
  watchUrlPreview?: string;
}

export interface ScannedMovieRecord {
  item: MovieItem;
  status: 'published' | 'draft' | 'archived' | 'unpublished' | 'unknown';
  currentResolvedTier: ResolvedContentAccessTier;
  hasExplicitAdminDecision: boolean;
  currentDownloadMode: DownloadAccessMode;
  inspection: MovieSourceInspection;
  issues: string[];
  isDuplicateTitleYear: boolean;
}

export interface CatalogScanReport {
  scannedAt: string;
  pagesFetched: number;
  totalFound: number;
  totalScanned: number;
  publishedCount: number;
  unpublishedCount: number;
  duplicateDocIdCount: number;
  duplicateTitleYearCount: number;
  incompleteCount: number;
  malformedCount: number;
  verifiedQualityCount: number;
  unknownQualityCount: number;
  missingSourceCount: number;
  downloadableSourceCount: number;
  records: ScannedMovieRecord[];
  inaccessibleErrors: string[];
}

function isGoogleDriveUrl(url: string | undefined): boolean {
  if (!url) return false;
  return /drive\.google\.com|docs\.google\.com\/file/i.test(url);
}

function isSafeHttpUrl(url: string | undefined): boolean {
  if (!url || typeof url !== 'string') return false;
  try {
    const parsed = new URL(url.trim());
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

/**
 * Strictly inspects a movie's actual database source/watch link & streamingConfig.
 * - NEVER assumes Google Drive videos have 360p, 480p, 720p, or 1080p.
 * - Marks unverifiable/adaptive sources as `unknown` with `qualityEnforceable: false`.
 * - Reports exact verified quality labels ONLY when explicit multi-quality URLs exist.
 */
export function inspectMovieSourceQuality(
  movie: MovieItem,
  streamCfg?: StreamingConfig | null
): MovieSourceInspection {
  const primaryUrl = (streamCfg?.streamUrl || movie.streamUrl || movie.originalStreamUrl || '').trim();
  const externalFileId = (streamCfg?.externalFileId || movie.externalFileId || '').trim();
  const explicitQualities = Array.isArray(streamCfg?.qualities)
    ? streamCfg!.qualities.filter((q) => q && q.label && q.url && isSafeHttpUrl(q.url))
    : [];

  const hasVideoSources =
    Array.isArray(movie.videoSources) && movie.videoSources.some((s) => typeof s === 'string' && isSafeHttpUrl(s));
  const hasEpisodeLinks =
    Array.isArray(movie.seasons) &&
    movie.seasons.some((s) => Array.isArray(s.episodes) && s.episodes.some((ep) => isSafeHttpUrl(ep.streamUrl) || Boolean(ep.externalFileId)));
  const hasStreamCfgEpisodes =
    streamCfg?.episodes &&
    Object.values(streamCfg.episodes).some((ep) => isSafeHttpUrl(ep.streamUrl) || (ep.qualities?.length || 0) > 0);

  const hasWatchLink = Boolean(
    isSafeHttpUrl(primaryUrl) || externalFileId || explicitQualities.length > 0 || hasVideoSources || hasEpisodeLinks || hasStreamCfgEpisodes
  );

  // Case 1: Explicit multi-quality direct/controllable sources
  if (explicitQualities.length > 0) {
    const labels = Array.from(new Set(explicitQualities.map((q) => q.label.trim())));
    const allDrive = explicitQualities.every((q) => isGoogleDriveUrl(q.url));
    if (allDrive) {
      return {
        sourceKind: 'google_drive',
        verifiedQualityStatus: 'unknown',
        verifiedQualities: [],
        qualityEnforceable: false,
        hasWatchLink: true,
        hasDownloadableSource: true,
        downloadSourceReason: 'Google Drive link available (quality adaptive inside Drive player).',
        watchUrlPreview: primaryUrl || explicitQualities[0]?.url
      };
    }
    return {
      sourceKind: 'direct_multi_quality',
      verifiedQualityStatus: 'verified',
      verifiedQualities: labels,
      qualityEnforceable: true,
      hasWatchLink: true,
      hasDownloadableSource: explicitQualities.some((q) => isSafeHttpUrl(q.url)),
      downloadSourceReason: `Verified ${labels.length} direct quality source(s): ${labels.join(', ')}.`,
      watchUrlPreview: explicitQualities[0]?.url || primaryUrl
    };
  }

  // Case 2: Google Drive single embed / fileId (adaptive player — NEVER invent resolutions!)
  if (externalFileId || isGoogleDriveUrl(primaryUrl) || (movie.streamingMode === 'embed' && isGoogleDriveUrl(movie.originalStreamUrl))) {
    return {
      sourceKind: 'google_drive',
      verifiedQualityStatus: 'unknown',
      verifiedQualities: [],
      qualityEnforceable: false,
      hasWatchLink: true,
      hasDownloadableSource: Boolean(externalFileId || isSafeHttpUrl(primaryUrl)),
      downloadSourceReason: 'Google Drive file present. Adaptive resolutions inside Drive cannot be pre-verified.',
      watchUrlPreview: primaryUrl || (externalFileId ? `gdrive:${externalFileId}` : undefined)
    };
  }

  // Case 3: Direct MP4/HLS single stream link
  if (isSafeHttpUrl(primaryUrl)) {
    const isEmbed = /youtube\.com|youtu\.be|vimeo\.com|dailymotion\.com|terabox|embed/i.test(primaryUrl);
    if (isEmbed) {
      return {
        sourceKind: 'embed_other',
        verifiedQualityStatus: 'unknown',
        verifiedQualities: [],
        qualityEnforceable: false,
        hasWatchLink: true,
        hasDownloadableSource: false,
        downloadSourceReason: 'Third-party embed link does not expose a direct downloadable file.',
        watchUrlPreview: primaryUrl
      };
    }
    const labelMatch = primaryUrl.match(/\b(360p|480p|720p|1080p|1440p|2160p|4k)\b/i);
    if (labelMatch && streamCfg?.primaryQualityLabel) {
      return {
        sourceKind: 'direct_single',
        verifiedQualityStatus: 'verified',
        verifiedQualities: [streamCfg.primaryQualityLabel],
        qualityEnforceable: false,
        hasWatchLink: true,
        hasDownloadableSource: true,
        downloadSourceReason: `Direct stream URL verified (${streamCfg.primaryQualityLabel}).`,
        watchUrlPreview: primaryUrl
      };
    }
    return {
      sourceKind: 'direct_single',
      verifiedQualityStatus: 'unknown',
      verifiedQualities: [],
      qualityEnforceable: false,
      hasWatchLink: true,
      hasDownloadableSource: true,
      downloadSourceReason: 'Direct stream URL present, but exact video resolution is unverified.',
      watchUrlPreview: primaryUrl
    };
  }

  // Case 4: Has episode or videoSources metadata without primary streamUrl on movie doc
  if (hasVideoSources || hasEpisodeLinks || hasStreamCfgEpisodes) {
    return {
      sourceKind: 'direct_single',
      verifiedQualityStatus: 'unknown',
      verifiedQualities: [],
      qualityEnforceable: false,
      hasWatchLink: true,
      hasDownloadableSource: hasVideoSources,
      downloadSourceReason: hasVideoSources
        ? 'Alternative video source present; resolution not pre-verified.'
        : 'Episode links present; inspect per-episode streams for downloadable files.'
    };
  }

  return {
    sourceKind: 'missing',
    verifiedQualityStatus: 'missing',
    verifiedQualities: [],
    qualityEnforceable: false,
    hasWatchLink: false,
    hasDownloadableSource: false,
    downloadSourceReason: 'No valid watch or downloadable source URL configured on this title.'
  };
}

/**
 * Real paginated Firestore scanner covering ALL documents in `movies`
 * (published, draft, archived, unpublished) using `orderBy(documentId())` + `startAfter`.
 * Requires Admin authentication so Firestore security rules return unpublished docs too.
 */
export async function scanAllCatalogMoviesPaginated(input: {
  monetization: ContentMonetizationConfig;
  megaUnlock: MegaUnlockConfig;
  streamingCache?: Record<string, StreamingConfig | null | undefined>;
  pageSize?: number;
  onProgress?: (progress: { pagesFetched: number; scannedSoFar: number }) => void;
}): Promise<CatalogScanReport> {
  const { monetization, megaUnlock, streamingCache = {}, onProgress } = input;
  const pageSize = Math.max(25, Math.min(200, input.pageSize || 100));

  const seenIds = new Set<string>();
  const rawDocs: Array<{ id: string; data: Record<string, unknown> }> = [];
  const inaccessibleErrors: string[] = [];
  let duplicateDocIdCount = 0;
  let pagesFetched = 0;
  let lastDoc: QueryDocumentSnapshot | null = null;

  try {
    while (true) {
      const q: Query<DocumentData> = lastDoc
        ? query(collection(db, 'movies'), orderBy(documentId()), startAfter(lastDoc), limit(pageSize))
        : query(collection(db, 'movies'), orderBy(documentId()), limit(pageSize));

      const snap: QuerySnapshot<DocumentData> = await getDocs(q);
      pagesFetched += 1;

      if (snap.empty) break;

      for (const docSnap of snap.docs) {
        if (seenIds.has(docSnap.id)) {
          duplicateDocIdCount += 1;
          continue;
        }
        seenIds.add(docSnap.id);
        rawDocs.push({
          id: docSnap.id,
          data: (docSnap.data() || {}) as Record<string, unknown>
        });
      }

      onProgress?.({ pagesFetched, scannedSoFar: rawDocs.length });

      if (snap.docs.length < pageSize) break;
      lastDoc = snap.docs[snap.docs.length - 1];
      if (pagesFetched >= 50) {
        // Hard safety cap of 5,000 documents per browser scan
        inaccessibleErrors.push('Stopped after 50 pages (5,000 documents safety limit).');
        break;
      }
    }
  } catch (err) {
    inaccessibleErrors.push(
      err instanceof Error ? err.message : 'Unable to scan movies collection from Firestore.'
    );
  }

  // Detect potential duplicate title + releaseYear pairs (without duplicating entries)
  const titleYearCounts = new Map<string, number>();
  for (const entry of rawDocs) {
    const t = typeof entry.data.title === 'string' ? entry.data.title.trim().toLowerCase() : '';
    const y = typeof entry.data.releaseYear === 'number' ? String(entry.data.releaseYear) : '';
    if (t) {
      const key = `${t}::${y}`;
      titleYearCounts.set(key, (titleYearCounts.get(key) || 0) + 1);
    }
  }

  let publishedCount = 0;
  let unpublishedCount = 0;
  let duplicateTitleYearCount = 0;
  let incompleteCount = 0;
  let malformedCount = 0;
  let verifiedQualityCount = 0;
  let unknownQualityCount = 0;
  let missingSourceCount = 0;
  let downloadableSourceCount = 0;

  const records: ScannedMovieRecord[] = rawDocs.map(({ id, data }) => {
    const issues: string[] = [];
    const rawTitle = typeof data.title === 'string' ? data.title.trim() : '';
    const rawType = data.type === 'tv' ? 'tv' : data.type === 'movie' ? 'movie' : null;
    if (!rawTitle) issues.push('Missing title');
    if (!rawType) issues.push('Missing/invalid content type (defaulted to movie)');
    if (!Array.isArray(data.genres) || data.genres.length === 0) issues.push('Missing genres');
    if (typeof data.synopsis !== 'string' || data.synopsis.trim().length < 15) {
      issues.push('Short or missing synopsis');
    }

    const isMalformed = !rawTitle || !rawType;
    if (isMalformed) malformedCount += 1;
    else if (issues.length > 0) incompleteCount += 1;

    const rawStatus = typeof data.status === 'string' ? data.status.toLowerCase() : '';
    const status: ScannedMovieRecord['status'] =
      rawStatus === 'published'
        ? 'published'
        : rawStatus === 'draft'
          ? 'draft'
          : rawStatus === 'archived'
            ? 'archived'
            : rawStatus
              ? 'unpublished'
              : 'unknown';
    if (status === 'published') publishedCount += 1;
    else unpublishedCount += 1;

    const item: MovieItem = {
      ...(data as unknown as MovieItem),
      id,
      title: rawTitle || `Untitled (${id})`,
      type: rawType || 'movie'
    };

    const tyKey = `${rawTitle.toLowerCase()}::${typeof data.releaseYear === 'number' ? String(data.releaseYear) : ''}`;
    const isDuplicateTitleYear = Boolean(rawTitle && (titleYearCounts.get(tyKey) || 0) > 1);
    if (isDuplicateTitleYear) {
      duplicateTitleYearCount += 1;
      issues.push('Duplicate title & release year detected');
    }

    const currentResolvedTier = resolveContentMonetizationTier(item, monetization, megaUnlock);
    const hasExplicitAdminDecision =
      currentResolvedTier !== 'unconfigured' ||
      Boolean(
        item.type === 'tv'
          ? monetization.explicitFreeSeries?.[id] ||
              monetization.standardSeries?.[id] ||
              monetization.premiumSeries?.[id] ||
              monetization.adminOnlySeries?.[id] ||
              monetization.megaUnlockSeries?.[id]
          : monetization.explicitFreeMovies?.[id] ||
              monetization.standardMovies?.[id] ||
              monetization.premiumMovies?.[id] ||
              monetization.adminOnlyMovies?.[id] ||
              monetization.megaUnlockMovies?.[id]
      );

    const currentDownloadMode: DownloadAccessMode =
      (item.type === 'tv'
        ? monetization.seriesDownloadRules?.[id]
        : monetization.movieDownloadRules?.[id]) ||
      monetization.defaultNewContentDownload ||
      'disabled';

    const inspection = inspectMovieSourceQuality(item, streamingCache[id] ?? null);
    if (inspection.verifiedQualityStatus === 'verified') verifiedQualityCount += 1;
    else if (inspection.verifiedQualityStatus === 'missing') missingSourceCount += 1;
    else unknownQualityCount += 1;
    if (inspection.hasDownloadableSource) downloadableSourceCount += 1;

    return {
      item,
      status,
      currentResolvedTier,
      hasExplicitAdminDecision,
      currentDownloadMode,
      inspection,
      issues,
      isDuplicateTitleYear
    };
  });

  records.sort((a, b) => a.item.title.localeCompare(b.item.title));

  return {
    scannedAt: new Date().toISOString(),
    pagesFetched,
    totalFound: rawDocs.length + duplicateDocIdCount,
    totalScanned: records.length,
    publishedCount,
    unpublishedCount,
    duplicateDocIdCount,
    duplicateTitleYearCount,
    incompleteCount,
    malformedCount,
    verifiedQualityCount,
    unknownQualityCount,
    missingSourceCount,
    downloadableSourceCount,
    records,
    inaccessibleErrors
  };
}

/**
 * Generates a safe JSON backup snapshot of existing movie access tiers & monetization config
 * before running bulk AI classification updates. Never exports secrets or auth tokens.
 */
export function buildAccessMetadataBackupPayload(input: {
  catalog: ReadonlyArray<MovieItem>;
  monetization: ContentMonetizationConfig;
  megaUnlock: MegaUnlockConfig;
}): string {
  const backup = {
    schemaVersion: 1,
    exportedAt: new Date().toISOString(),
    totalCatalogItems: input.catalog.length,
    movieAccessSnapshot: input.catalog.map((m) => ({
      id: m.id,
      title: m.title,
      type: m.type,
      status: m.status || 'unknown',
      accessTier: m.accessTier || null,
      hasQualityLocks: Boolean((m as { hasQualityLocks?: boolean }).hasQualityLocks),
      resolvedTier: resolveContentMonetizationTier(m, input.monetization, input.megaUnlock),
      downloadRule:
        (m.type === 'tv'
          ? input.monetization.seriesDownloadRules?.[m.id]
          : input.monetization.movieDownloadRules?.[m.id]) || null
    })),
    monetizationConfig: input.monetization,
    megaUnlockConfig: input.megaUnlock
  };
  return JSON.stringify(backup, null, 2);
}

export function triggerJsonBackupDownload(jsonText: string, filenamePrefix = 'cineverse-access-backup'): void {
  const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
  const blob = new Blob([jsonText], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = `${filenamePrefix}-${stamp}.json`;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
