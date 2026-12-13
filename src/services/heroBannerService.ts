import {
  arrayUnion,
  collection,
  deleteDoc,
  deleteField,
  doc,
  getDoc,
  limit,
  onSnapshot,
  query,
  setDoc,
  writeBatch
} from 'firebase/firestore';
import { auth, db } from '../lib/firebase';
import {
  HeroBannerMigrationState,
  HeroBannerRecord,
  parseGenreText,
  resolveLanguageLabel,
  sanitizeHeroRuntimeText
} from '../types/heroBanner';
import { MovieItem } from '../types/movie';
import { WebFontFormat } from '../utils/heroFonts';

const HERO_BANNERS_COLLECTION = 'featuredContent';
const HERO_STATE_COLLECTION = 'categories';
const FONT_DOC_PREFIX = 'font_';
export const HERO_MIGRATION_DOC_ID = 'hero_banner_state_meta';
const LEGACY_HERO_MIGRATION_DOC_ID = 'hero_seed_state_meta';
export const MAX_HERO_BANNER_SLIDES = 8;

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
    providerInfo: Array<{
      providerId?: string | null;
      email?: string | null;
    }>;
  };
}

function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    operationType,
    path,
    authInfo: {
      userId: auth.currentUser?.uid ?? null,
      email: auth.currentUser?.email ?? null,
      emailVerified: auth.currentUser?.emailVerified ?? null,
      isAnonymous: auth.currentUser?.isAnonymous ?? null,
      tenantId: auth.currentUser?.tenantId ?? null,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email
        })) || []
    }
  };
  console.error('Firestore Error:', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export function isReservedFirestoreDocId(id: string): boolean {
  const trimmed = id.trim();
  return !trimmed || /^__.*__$/.test(trimmed) || trimmed.includes('/');
}

function isInternalHeroDocId(id: string): boolean {
  const trimmed = id.trim();
  return (
    trimmed === HERO_MIGRATION_DOC_ID ||
    trimmed === LEGACY_HERO_MIGRATION_DOC_ID ||
    trimmed.startsWith(FONT_DOC_PREFIX) ||
    isReservedFirestoreDocId(trimmed)
  );
}

export function generateUniqueHeroBannerId(): string {
  const rand = Math.random().toString(36).slice(2, 7);
  return `hero_${Date.now()}_${rand}`;
}

function resolveValidHeroBannerId(rawId?: string, forceNew = false): string {
  if (forceNew) {
    return generateUniqueHeroBannerId();
  }
  const candidate = (rawId || '').trim();
  if (!candidate || isInternalHeroDocId(candidate)) {
    return generateUniqueHeroBannerId();
  }
  return candidate;
}

function getTimestampValue(value?: string): number {
  if (!value) return 0;
  const parsed = Date.parse(value);
  return Number.isNaN(parsed) ? 0 : parsed;
}

function hasValidHeroArtwork(item?: MovieItem | null): item is MovieItem {
  return Boolean(
    item &&
      ((typeof item.heroBannerUrl === 'string' && item.heroBannerUrl.trim().length > 0) ||
        (typeof item.backdropUrl === 'string' && item.backdropUrl.trim().length > 0) ||
        (typeof item.posterUrl === 'string' && item.posterUrl.trim().length > 0))
  );
}

function isPublishedCatalogItem(item: MovieItem): boolean {
  return (
    item.status !== 'draft' &&
    item.status !== 'archived' &&
    item.publishingStatus !== 'draft' &&
    item.publishingStatus !== 'archived'
  );
}

function normalizeBannerRecord(id: string, raw: Record<string, unknown>): HeroBannerRecord | null {
  if (
    isInternalHeroDocId(id) ||
    raw.recordKind === 'migration_state' ||
    raw.recordKind === 'custom_font'
  ) {
    return null;
  }

  const title = typeof raw.title === 'string' ? raw.title.trim() : '';
  const heroBannerUrl = typeof raw.heroBannerUrl === 'string' ? raw.heroBannerUrl.trim() : '';
  if (!title || !heroBannerUrl) return null;

  const rawGenres = Array.isArray(raw.genres)
    ? raw.genres.filter((g): g is string => typeof g === 'string' && g.trim().length > 0).map((g) => g.trim())
    : [];
  const genreText =
    typeof raw.genreText === 'string' && raw.genreText.trim().length > 0
      ? raw.genreText.trim()
      : rawGenres.join(', ');
  const genres = rawGenres.length > 0 ? rawGenres : parseGenreText(genreText);

  const status: 'published' | 'draft' = raw.status === 'draft' ? 'draft' : 'published';
  const order = typeof raw.order === 'number' && Number.isFinite(raw.order) ? raw.order : 0;
  const createdAt = typeof raw.createdAt === 'string' ? raw.createdAt : '';
  const updatedAt = typeof raw.updatedAt === 'string' ? raw.updatedAt : createdAt;

  const customFontFormat: WebFontFormat | undefined =
    raw.customFontFormat === 'woff2' || raw.customFontFormat === 'woff' || raw.customFontFormat === 'ttf'
      ? raw.customFontFormat
      : undefined;

  const releaseYear =
    typeof raw.releaseYear === 'number' && Number.isFinite(raw.releaseYear) && raw.releaseYear > 1800
      ? Math.trunc(raw.releaseYear)
      : undefined;

  const imdbRating =
    typeof raw.imdbRating === 'number' && Number.isFinite(raw.imdbRating) && raw.imdbRating > 0
      ? Math.min(10, Math.round(raw.imdbRating * 10) / 10)
      : undefined;

  const contentType: 'movie' | 'tv' | undefined =
    raw.contentType === 'tv' ? 'tv' : raw.contentType === 'movie' ? 'movie' : undefined;

  return {
    id,
    title,
    language: typeof raw.language === 'string' ? raw.language.trim() : '',
    description: typeof raw.description === 'string' ? raw.description : undefined,
    releaseYear,
    imdbRating,
    ageRating: typeof raw.ageRating === 'string' && raw.ageRating.trim() ? raw.ageRating.trim() : undefined,
    runtimeDisplay:
      typeof raw.runtimeDisplay === 'string' && raw.runtimeDisplay.trim()
        ? sanitizeHeroRuntimeText(raw.runtimeDisplay)
        : undefined,
    genres,
    genreText,
    heroBannerUrl,
    heroBannerPublicId:
      typeof raw.heroBannerPublicId === 'string' && raw.heroBannerPublicId.trim()
        ? raw.heroBannerPublicId.trim()
        : undefined,
    posterUrl:
      typeof raw.posterUrl === 'string' && raw.posterUrl.trim() ? raw.posterUrl.trim() : undefined,
    backdropUrl:
      typeof raw.backdropUrl === 'string' && raw.backdropUrl.trim() ? raw.backdropUrl.trim() : undefined,
    watchUrl: typeof raw.watchUrl === 'string' && raw.watchUrl.trim() ? raw.watchUrl.trim() : undefined,
    moreInfoUrl:
      typeof raw.moreInfoUrl === 'string' && raw.moreInfoUrl.trim() ? raw.moreInfoUrl.trim() : undefined,
    sourceMovieId:
      typeof raw.sourceMovieId === 'string' && raw.sourceMovieId.trim()
        ? raw.sourceMovieId.trim()
        : undefined,
    contentType,
    fontId:
      typeof raw.fontId === 'string' && raw.fontId.trim()
        ? raw.fontId.trim()
        : 'default',
    fontFamily:
      typeof raw.fontFamily === 'string' && raw.fontFamily.trim()
        ? raw.fontFamily.trim()
        : undefined,
    fontLabel:
      typeof raw.fontLabel === 'string' && raw.fontLabel.trim()
        ? raw.fontLabel.trim()
        : undefined,
    customFontUrl:
      typeof raw.customFontUrl === 'string' && raw.customFontUrl.trim()
        ? raw.customFontUrl.trim()
        : undefined,
    customFontFormat,
    status,
    linkedMovieId:
      typeof raw.linkedMovieId === 'string' && raw.linkedMovieId.trim()
        ? raw.linkedMovieId.trim()
        : undefined,
    order,
    createdAt,
    updatedAt
  };
}

function sortHeroBanners(items: HeroBannerRecord[]): HeroBannerRecord[] {
  return [...items].sort((a, b) => {
    if (a.order !== b.order) return a.order - b.order;
    return (b.updatedAt || b.createdAt).localeCompare(a.updatedAt || a.createdAt);
  });
}

export function subscribeHeroBanners(
  includeDrafts: boolean,
  onData: (banners: HeroBannerRecord[]) => void,
  onError?: (err: Error) => void
): () => void {
  const q = query(collection(db, HERO_BANNERS_COLLECTION), limit(80));

  const unsubscribe = onSnapshot(
    q,
    (snapshot) => {
      const items: HeroBannerRecord[] = [];
      snapshot.forEach((docSnap) => {
        const parsed = normalizeBannerRecord(docSnap.id, docSnap.data() as Record<string, unknown>);
        if (!parsed) return;
        if (!includeDrafts && parsed.status !== 'published') return;
        items.push(parsed);
      });
      onData(sortHeroBanners(items));
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, HERO_BANNERS_COLLECTION);
      } catch (wrapped) {
        onError?.(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );

  return unsubscribe;
}

export function subscribeHeroBannerMigrationState(
  onData: (state: HeroBannerMigrationState) => void,
  onError?: (err: Error) => void
): () => void {
  const ref = doc(db, HERO_STATE_COLLECTION, HERO_MIGRATION_DOC_ID);
  return onSnapshot(
    ref,
    (snap) => {
      if (!snap.exists()) {
        onData({
          managed: false,
          migratedMovieIds: [],
          dismissedMovieIds: [],
          updatedAt: ''
        });
        return;
      }
      const data = snap.data() as Record<string, unknown>;
      onData({
        managed: Boolean(data.managed),
        migratedMovieIds: Array.isArray(data.migratedMovieIds)
          ? data.migratedMovieIds.filter((id): id is string => typeof id === 'string')
          : [],
        dismissedMovieIds: Array.isArray(data.dismissedMovieIds)
          ? data.dismissedMovieIds.filter((id): id is string => typeof id === 'string')
          : [],
        updatedAt: typeof data.updatedAt === 'string' ? data.updatedAt : ''
      });
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.GET, `${HERO_STATE_COLLECTION}/${HERO_MIGRATION_DOC_ID}`);
      } catch (wrapped) {
        onError?.(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );
}

export function detectExistingPublicHeroMovies(
  movies: MovieItem[],
  existingBanners: HeroBannerRecord[] = [],
  dismissedMovieIds: string[] = []
): MovieItem[] {
  const dismissedSet = new Set(dismissedMovieIds);
  const coveredMovieIds = new Set<string>();
  const coveredTitles = new Set<string>();

  for (const banner of existingBanners) {
    if (banner.linkedMovieId) coveredMovieIds.add(banner.linkedMovieId);
    if (banner.sourceMovieId) coveredMovieIds.add(banner.sourceMovieId);
    if (banner.title.trim()) coveredTitles.add(banner.title.trim().toLowerCase());
  }

  const seenIds = new Set<string>();
  const eligibleCatalog: MovieItem[] = [];

  for (const item of movies) {
    if (!item || seenIds.has(item.id)) continue;
    if (dismissedSet.has(item.id) || coveredMovieIds.has(item.id)) continue;
    if (coveredTitles.has((item.title || '').trim().toLowerCase())) continue;
    if (!isPublishedCatalogItem(item) || !hasValidHeroArtwork(item)) continue;
    seenIds.add(item.id);
    eligibleCatalog.push(item);
  }

  const getTier = (item: MovieItem): number => {
    const url = (item.heroBannerUrl || item.backdropUrl || item.posterUrl || '').trim();
    const isCloudinary = url.includes('res.cloudinary.com');
    const isLocalPoster = url.startsWith('/src/') || url.startsWith('/');
    let tier = 0;
    if (item.heroBannerUrl) tier += 5000;
    if (item.heroFeatured) tier += 4000;
    if (item.backdropUrl) tier += 1200;
    if (isCloudinary) tier += 3000;
    else if (isLocalPoster) tier += 2000;
    if (item.type === 'movie') tier += 500;
    if (item.featured) tier += 250;
    if (item.trending) tier += 100;
    return tier;
  };

  const sortedCatalog = [...eligibleCatalog].sort((a, b) => {
    const tierDiff = getTier(b) - getTier(a);
    if (tierDiff !== 0) return tierDiff;
    const freshDiff =
      Math.max(getTimestampValue(b.updatedAt), getTimestampValue(b.createdAt)) -
      Math.max(getTimestampValue(a.updatedAt), getTimestampValue(a.createdAt));
    if (freshDiff !== 0) return freshDiff;
    return (b.popularity || 0) - (a.popularity || 0);
  });

  const existingPublishedCount = existingBanners.filter((b) => b.status === 'published').length;
  const remainingSlots = Math.max(0, MAX_HERO_BANNER_SLIDES - existingPublishedCount);
  return sortedCatalog.slice(0, remainingSlots);
}

export async function autoImportExistingHeroBanners(
  movies: MovieItem[],
  existingBanners: HeroBannerRecord[],
  migrationState?: HeroBannerMigrationState | null
): Promise<number> {
  if (!auth.currentUser) return 0;
  if (migrationState?.managed) return 0;

  const stateRef = doc(db, HERO_STATE_COLLECTION, HERO_MIGRATION_DOC_ID);
  const existingStateSnap = await getDoc(stateRef).catch(() => null);
  const remoteData = existingStateSnap?.exists()
    ? (existingStateSnap.data() as Record<string, unknown>)
    : null;
  if (remoteData?.managed) {
    return 0;
  }

  // Respect any legacy state marker without modifying or deleting featuredContent docs
  const legacySnap = await getDoc(
    doc(db, HERO_BANNERS_COLLECTION, LEGACY_HERO_MIGRATION_DOC_ID)
  ).catch(() => null);
  const legacyData = legacySnap?.exists()
    ? (legacySnap.data() as Record<string, unknown>)
    : null;

  const remoteDismissed = Array.isArray(remoteData?.dismissedMovieIds)
    ? remoteData.dismissedMovieIds.filter((id): id is string => typeof id === 'string')
    : [];
  const legacyDismissed = Array.isArray(legacyData?.dismissedMovieIds)
    ? legacyData.dismissedMovieIds.filter((id): id is string => typeof id === 'string')
    : [];
  const mergedDismissed = Array.from(
    new Set([...(migrationState?.dismissedMovieIds || []), ...remoteDismissed, ...legacyDismissed])
  );

  const existingDocIds = new Set(existingBanners.map((b) => b.id));
  const moviesToImport = detectExistingPublicHeroMovies(movies, existingBanners, mergedDismissed);
  const now = new Date().toISOString();
  const baseOrder =
    existingBanners.length > 0
      ? Math.max(...existingBanners.map((b) => (Number.isFinite(b.order) ? b.order : 0))) + 1
      : 0;

  const batch = writeBatch(db);
  const migratedIds = new Set<string>(migrationState?.migratedMovieIds || []);
  let addedCount = 0;

  // Never overwrite existing featuredContent records when legacy marker already ran
  if (!legacyData?.managed) {
    moviesToImport.forEach((movie, index) => {
      const safeMovieId = movie.id.replace(/[^a-zA-Z0-9_-]/g, '_');
      const docId = resolveValidHeroBannerId(`hero_auto_${safeMovieId}`);
      if (existingDocIds.has(docId)) return;

      const primaryArtwork = (movie.heroBannerUrl || movie.backdropUrl || movie.posterUrl || '').trim();
      if (!primaryArtwork) return;

      const bannerRef = doc(db, HERO_BANNERS_COLLECTION, docId);
      const genres = Array.isArray(movie.genres)
        ? movie.genres.filter((g) => typeof g === 'string' && g.trim().length > 0).map((g) => g.trim())
        : [];
      const genreText = genres.join(', ');
      const language = resolveLanguageLabel(movie.language, movie.originalLanguage);
      const description = (movie.synopsis || movie.tagline || '').trim();
      const runtimeDisplay = sanitizeHeroRuntimeText(movie.runtime, movie.duration);

      const payload: Record<string, unknown> = {
        id: docId,
        recordKind: 'hero_banner',
        title: movie.title.trim(),
        language,
        description,
        genres,
        genreText,
        heroBannerUrl: primaryArtwork,
        status: 'published',
        linkedMovieId: movie.id,
        sourceMovieId: movie.id,
        contentType: movie.type === 'tv' ? 'tv' : 'movie',
        order: baseOrder + index,
        createdAt: movie.createdAt || now,
        updatedAt: now
      };

      const pubId = movie.heroBannerPublicId || movie.backdropPublicId || movie.posterPublicId;
      if (pubId && pubId.trim()) payload.heroBannerPublicId = pubId.trim();
      if (movie.posterUrl?.trim()) payload.posterUrl = movie.posterUrl.trim();
      if (movie.backdropUrl?.trim()) payload.backdropUrl = movie.backdropUrl.trim();
      if (movie.releaseYear && movie.releaseYear > 1800) payload.releaseYear = Math.trunc(movie.releaseYear);
      if (typeof movie.imdbRating === 'number' && movie.imdbRating > 0) {
        payload.imdbRating = Math.round(movie.imdbRating * 10) / 10;
      }
      if (movie.rating?.trim()) payload.ageRating = movie.rating.trim();
      if (runtimeDisplay) payload.runtimeDisplay = runtimeDisplay;

      batch.set(bannerRef, payload, { merge: false });
      migratedIds.add(movie.id);
      addedCount += 1;
    });
  }

  batch.set(
    stateRef,
    {
      id: HERO_MIGRATION_DOC_ID,
      recordKind: 'migration_state',
      managed: true,
      migratedMovieIds: Array.from(migratedIds),
      dismissedMovieIds: mergedDismissed,
      updatedAt: now
    },
    { merge: true }
  );

  try {
    await batch.commit();
    return addedCount;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, HERO_BANNERS_COLLECTION);
  }
}

export async function saveHeroBanner(
  banner: HeroBannerRecord,
  options?: { isNew?: boolean }
): Promise<HeroBannerRecord> {
  if (!auth.currentUser) {
    throw new Error('Administrator sign-in is required to save Hero Banners.');
  }

  const cleanTitle = banner.title.trim();
  const cleanBannerUrl = banner.heroBannerUrl.trim();
  const cleanLanguage = banner.language.trim();
  const cleanGenreText = banner.genreText.trim();
  const parsedGenres = parseGenreText(cleanGenreText);
  const cleanDescription = typeof banner.description === 'string' ? banner.description.trim() : '';
  const cleanAgeRating = banner.ageRating?.trim() || undefined;
  const cleanWatchUrl = banner.watchUrl?.trim() || undefined;
  const cleanMoreInfoUrl = banner.moreInfoUrl?.trim() || undefined;
  const cleanReleaseYear =
    typeof banner.releaseYear === 'number' && Number.isFinite(banner.releaseYear) && banner.releaseYear > 1800
      ? Math.trunc(banner.releaseYear)
      : undefined;
  const cleanImdbRating =
    typeof banner.imdbRating === 'number' && Number.isFinite(banner.imdbRating) && banner.imdbRating > 0
      ? Math.min(10, Math.round(banner.imdbRating * 10) / 10)
      : undefined;

  if (!cleanBannerUrl) {
    throw new Error('Please upload a Poster / Hero Banner image before saving.');
  }
  if (!cleanTitle) {
    throw new Error('Please enter the Banner / Movie Name.');
  }
  if (!cleanLanguage) {
    throw new Error('Please select a Language for this Hero Banner.');
  }

  const now = new Date().toISOString();
  const isCreate = Boolean(options?.isNew);
  const docId = resolveValidHeroBannerId(banner.id, isCreate);
  const path = `${HERO_BANNERS_COLLECTION}/${docId}`;
  const fontId = (banner.fontId || 'default').trim() || 'default';

  const basePayload: Record<string, unknown> = {
    id: docId,
    recordKind: 'hero_banner',
    title: cleanTitle,
    language: cleanLanguage,
    description: cleanDescription,
    genres: parsedGenres,
    genreText: cleanGenreText,
    heroBannerUrl: cleanBannerUrl,
    fontId,
    status: banner.status === 'draft' ? 'draft' : 'published',
    order: typeof banner.order === 'number' && Number.isFinite(banner.order) ? banner.order : 0,
    createdAt: banner.createdAt || now,
    updatedAt: now
  };

  if (banner.heroBannerPublicId && banner.heroBannerPublicId.trim()) {
    basePayload.heroBannerPublicId = banner.heroBannerPublicId.trim();
  } else if (!isCreate) {
    basePayload.heroBannerPublicId = deleteField();
  }

  if (banner.posterUrl && banner.posterUrl.trim()) {
    basePayload.posterUrl = banner.posterUrl.trim();
  }
  if (banner.backdropUrl && banner.backdropUrl.trim()) {
    basePayload.backdropUrl = banner.backdropUrl.trim();
  }

  if (cleanReleaseYear !== undefined) {
    basePayload.releaseYear = cleanReleaseYear;
  } else if (!isCreate) {
    basePayload.releaseYear = deleteField();
  }

  if (cleanImdbRating !== undefined) {
    basePayload.imdbRating = cleanImdbRating;
  } else if (!isCreate) {
    basePayload.imdbRating = deleteField();
  }

  if (cleanAgeRating) {
    basePayload.ageRating = cleanAgeRating;
  } else if (!isCreate) {
    basePayload.ageRating = deleteField();
  }

  if (banner.runtimeDisplay && banner.runtimeDisplay.trim()) {
    basePayload.runtimeDisplay = sanitizeHeroRuntimeText(banner.runtimeDisplay);
  }

  if (cleanWatchUrl) {
    basePayload.watchUrl = cleanWatchUrl;
  } else if (!isCreate) {
    basePayload.watchUrl = deleteField();
  }

  if (cleanMoreInfoUrl) {
    basePayload.moreInfoUrl = cleanMoreInfoUrl;
  } else if (!isCreate) {
    basePayload.moreInfoUrl = deleteField();
  }

  if (banner.sourceMovieId && banner.sourceMovieId.trim()) {
    basePayload.sourceMovieId = banner.sourceMovieId.trim();
  }
  if (banner.contentType) {
    basePayload.contentType = banner.contentType;
  }
  if (banner.fontFamily && banner.fontFamily.trim()) {
    basePayload.fontFamily = banner.fontFamily.trim();
  }
  if (banner.fontLabel && banner.fontLabel.trim()) {
    basePayload.fontLabel = banner.fontLabel.trim();
  }
  if (banner.customFontUrl && banner.customFontUrl.trim()) {
    basePayload.customFontUrl = banner.customFontUrl.trim();
  }
  if (banner.customFontFormat) {
    basePayload.customFontFormat = banner.customFontFormat;
  }

  if (banner.linkedMovieId && banner.linkedMovieId.trim()) {
    basePayload.linkedMovieId = banner.linkedMovieId.trim();
  } else if (!isCreate) {
    basePayload.linkedMovieId = deleteField();
  }

  try {
    // Use merge: true on update so unrelated existing fields on legacy featuredContent docs remain preserved
    await setDoc(doc(db, HERO_BANNERS_COLLECTION, docId), basePayload, { merge: !isCreate });
    return {
      id: docId,
      title: cleanTitle,
      language: cleanLanguage,
      description: cleanDescription,
      releaseYear: cleanReleaseYear,
      imdbRating: cleanImdbRating,
      ageRating: cleanAgeRating,
      runtimeDisplay: banner.runtimeDisplay ? sanitizeHeroRuntimeText(banner.runtimeDisplay) : undefined,
      genres: parsedGenres,
      genreText: cleanGenreText,
      heroBannerUrl: cleanBannerUrl,
      heroBannerPublicId: banner.heroBannerPublicId?.trim() || undefined,
      posterUrl: banner.posterUrl?.trim() || undefined,
      backdropUrl: banner.backdropUrl?.trim() || undefined,
      watchUrl: cleanWatchUrl,
      moreInfoUrl: cleanMoreInfoUrl,
      sourceMovieId: banner.sourceMovieId?.trim() || undefined,
      contentType: banner.contentType,
      fontId,
      fontFamily: banner.fontFamily?.trim() || undefined,
      fontLabel: banner.fontLabel?.trim() || undefined,
      customFontUrl: banner.customFontUrl?.trim() || undefined,
      customFontFormat: banner.customFontFormat,
      status: banner.status === 'draft' ? 'draft' : 'published',
      linkedMovieId: banner.linkedMovieId?.trim() || undefined,
      order: typeof banner.order === 'number' && Number.isFinite(banner.order) ? banner.order : 0,
      createdAt: banner.createdAt || now,
      updatedAt: now
    };
  } catch (error) {
    handleFirestoreError(error, isCreate ? OperationType.CREATE : OperationType.UPDATE, path);
  }
}

export async function removeHeroBanner(
  bannerOrId: string | Pick<HeroBannerRecord, 'id' | 'sourceMovieId' | 'linkedMovieId'>
): Promise<void> {
  if (!auth.currentUser) {
    throw new Error('Administrator sign-in is required to remove Hero Banners.');
  }

  const bannerId = (typeof bannerOrId === 'string' ? bannerOrId : bannerOrId.id).trim();
  if (!bannerId || isInternalHeroDocId(bannerId)) {
    throw new Error('Invalid Hero Banner ID');
  }
  const path = `${HERO_BANNERS_COLLECTION}/${bannerId}`;

  const trackMovieIds =
    typeof bannerOrId === 'string'
      ? []
      : [bannerOrId.sourceMovieId, bannerOrId.linkedMovieId].filter(
          (v): v is string => typeof v === 'string' && v.trim().length > 0
        );

  try {
    await deleteDoc(doc(db, HERO_BANNERS_COLLECTION, bannerId));

    if (trackMovieIds.length > 0) {
      await setDoc(
        doc(db, HERO_STATE_COLLECTION, HERO_MIGRATION_DOC_ID),
        {
          id: HERO_MIGRATION_DOC_ID,
          recordKind: 'migration_state',
          managed: true,
          dismissedMovieIds: arrayUnion(...trackMovieIds),
          updatedAt: new Date().toISOString()
        },
        { merge: true }
      );
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function reorderHeroBanners(orderedBanners: HeroBannerRecord[]): Promise<void> {
  if (!auth.currentUser) {
    throw new Error('Administrator sign-in is required to reorder Hero Banners.');
  }

  const now = new Date().toISOString();
  const batch = writeBatch(db);
  let hasChanges = false;

  orderedBanners.forEach((banner, idx) => {
    if (!banner.id || isInternalHeroDocId(banner.id)) return;
    if (banner.order !== idx) {
      hasChanges = true;
      batch.set(
        doc(db, HERO_BANNERS_COLLECTION, banner.id),
        {
          order: idx,
          updatedAt: now
        },
        { merge: true }
      );
    }
  });

  if (!hasChanges) return;

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, HERO_BANNERS_COLLECTION);
  }
}
