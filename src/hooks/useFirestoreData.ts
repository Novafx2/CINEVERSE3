import { useState, useEffect, useCallback } from 'react';
import {
  collection,
  onSnapshot,
  doc,
  setDoc,
  deleteDoc,
  writeBatch,
  query,
  where,
  arrayUnion
} from 'firebase/firestore';
import { auth, db, testConnection } from '../lib/firebase';
import { useAuth } from '../context/AuthContext';
import { initialWorldwideMovies, mockMovies } from '../data/mockMovies';
import { MovieItem } from '../types/movie';
import { buildSearchKeywords, clearSearchCache } from '../services/searchService';
import {
  buildUniqueMovieMetaDescription,
  getMovieCanonicalPath,
  slugifyText
} from '../data/seoKeywords';
import { triggerPermanentAutoIndexing } from '../services/gscService';

const DELETED_SEED_DOC_COLLECTION = 'categories';
const DELETED_SEED_DOC_ID = 'deleted_bundled_catalog_meta';
const BUNDLED_MOVIE_IDS = new Set(initialWorldwideMovies.map(m => m.id));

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

function logFirestoreError(error: unknown, operationType: OperationType, path: string | null): FirestoreErrorInfo {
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
        auth.currentUser?.providerData?.map(provider => ({
          providerId: provider.providerId,
          email: provider.email
        })) || []
    }
  };
  console.error('Firestore Error:', JSON.stringify(errInfo));
  return errInfo;
}

function stripUndefined<T>(value: T): T {
  if (Array.isArray(value)) {
    return value.map(item => stripUndefined(item)) as unknown as T;
  }
  if (value !== null && typeof value === 'object') {
    const cleaned: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value)) {
      if (v !== undefined) {
        cleaned[k] = stripUndefined(v);
      }
    }
    return cleaned as T;
  }
  return value;
}

interface SharedCatalogState {
  movies: MovieItem[];
  isLoading: boolean;
  isConnected: boolean;
  syncError: string | null;
  catalogVersion: number;
}

interface SharedCatalogChannel {
  scope: 'admin' | 'public';
  state: SharedCatalogState;
  listeners: Set<(next: SharedCatalogState) => void>;
  cleanup: () => void;
  start: () => void;
  forceRefresh: () => void;
}

const catalogChannels = new Map<'admin' | 'public', SharedCatalogChannel>();
let sharedConnectionChecked = false;
let sharedConnectionOk = false;

function getOrCreateCatalogChannel(scope: 'admin' | 'public'): SharedCatalogChannel {
  const existing = catalogChannels.get(scope);
  if (existing) return existing;

  let active = false;
  let unsubDeletedSeeds: (() => void) | null = null;
  let unsubMovies: (() => void) | null = null;
  let latestFirestoreMovies: MovieItem[] | null = null;
  let deletedSeedIds = new Set<string>();

  const channel: SharedCatalogChannel = {
    scope,
    state: {
      movies: initialWorldwideMovies,
      isLoading: true,
      isConnected: sharedConnectionOk,
      syncError: null,
      catalogVersion: 0
    },
    listeners: new Set(),
    cleanup: () => {
      active = false;
      if (unsubDeletedSeeds) {
        unsubDeletedSeeds();
        unsubDeletedSeeds = null;
      }
      if (unsubMovies) {
        unsubMovies();
        unsubMovies = null;
      }
      latestFirestoreMovies = null;
    },
    start: () => {
      if (active) return;
      active = true;

      channel.state = {
        ...channel.state,
        isLoading: true,
        syncError: null
      };
      channel.listeners.forEach(cb => cb(channel.state));

      if (!sharedConnectionChecked) {
        sharedConnectionChecked = true;
        void testConnection().then(connected => {
          sharedConnectionOk = connected;
          if (!active) return;
          channel.state = { ...channel.state, isConnected: connected };
          channel.listeners.forEach(cb => cb(channel.state));
        });
      }

      const recomputeCatalog = () => {
        if (!active || latestFirestoreMovies === null) return;
        clearSearchCache();
        const visibleFallbacks = initialWorldwideMovies.filter(m => !deletedSeedIds.has(m.id));
        let nextMovies: MovieItem[];
        if (latestFirestoreMovies.length > 0) {
          const existingIds = new Set(latestFirestoreMovies.map(m => m.id));
          const existingTitles = new Set(latestFirestoreMovies.map(m => m.title.toLowerCase().trim()));
          nextMovies = [
            ...latestFirestoreMovies,
            ...visibleFallbacks.filter(
              m => !existingIds.has(m.id) && !existingTitles.has(m.title.toLowerCase().trim())
            )
          ];
        } else {
          nextMovies = visibleFallbacks;
        }
        sharedConnectionOk = true;
        channel.state = {
          movies: nextMovies,
          isConnected: true,
          syncError: null,
          catalogVersion: channel.state.catalogVersion + 1,
          isLoading: false
        };
        channel.listeners.forEach(cb => cb(channel.state));
      };

      unsubDeletedSeeds = onSnapshot(
        doc(db, DELETED_SEED_DOC_COLLECTION, DELETED_SEED_DOC_ID),
        docSnap => {
          if (!active) return;
          const rawIds = docSnap.exists() ? docSnap.data()?.ids : [];
          deletedSeedIds = new Set(
            Array.isArray(rawIds) ? rawIds.filter((x): x is string => typeof x === 'string') : []
          );
          recomputeCatalog();
        },
        () => {
          // Non-fatal if doc hasn't been created yet
        }
      );

      const moviesQuery =
        scope === 'admin'
          ? collection(db, 'movies')
          : query(collection(db, 'movies'), where('status', '==', 'published'));

      unsubMovies = onSnapshot(
        moviesQuery,
        snapshot => {
          if (!active) return;
          const firestoreMovies: MovieItem[] = [];
          snapshot.forEach(docSnap => {
            firestoreMovies.push({ id: docSnap.id, ...(docSnap.data() as Omit<MovieItem, 'id'>) });
          });
          latestFirestoreMovies = firestoreMovies;
          recomputeCatalog();
        },
        err => {
          if (!active) return;
          logFirestoreError(err, OperationType.GET, 'movies');
          channel.state = {
            ...channel.state,
            isConnected: false,
            syncError: 'Live catalog sync unavailable. Showing local catalog.',
            movies: initialWorldwideMovies.filter(m => !deletedSeedIds.has(m.id)),
            isLoading: false
          };
          channel.listeners.forEach(cb => cb(channel.state));
        }
      );
    },
    forceRefresh: () => {
      channel.cleanup();
      if (channel.listeners.size > 0) {
        channel.start();
      }
    }
  };

  catalogChannels.set(scope, channel);
  return channel;
}

export function useFirestoreData() {
  const { isAdmin, isLoading: authLoading } = useAuth();
  const scope: 'admin' | 'public' = isAdmin ? 'admin' : 'public';

  const [catalogState, setCatalogState] = useState<SharedCatalogState>(() => {
    const existing = catalogChannels.get(scope);
    return (
      existing?.state || {
        movies: initialWorldwideMovies,
        isLoading: true,
        isConnected: false,
        syncError: null,
        catalogVersion: 0
      }
    );
  });

  const { movies, isLoading, isConnected, syncError, catalogVersion } = catalogState;

  const setMovies = useCallback((updater: MovieItem[] | ((prev: MovieItem[]) => MovieItem[])) => {
    setCatalogState(prev => {
      const nextMovies = typeof updater === 'function' ? updater(prev.movies) : updater;
      return { ...prev, movies: nextMovies };
    });
  }, []);

  const setCatalogVersion = useCallback((updater: number | ((prev: number) => number)) => {
    setCatalogState(prev => {
      const nextVersion = typeof updater === 'function' ? updater(prev.catalogVersion) : updater;
      return { ...prev, catalogVersion: nextVersion };
    });
  }, []);

  const reloadMovies = useCallback(() => {
    clearSearchCache();
    const channel = catalogChannels.get(scope);
    if (channel) {
      channel.forceRefresh();
    }
  }, [scope]);

  useEffect(() => {
    if (authLoading) return;

    const channel = getOrCreateCatalogChannel(scope);
    const handleUpdate = (next: SharedCatalogState) => {
      setCatalogState(next);
    };

    channel.listeners.add(handleUpdate);
    if (channel.listeners.size === 1) {
      channel.start();
    } else {
      setCatalogState(channel.state);
    }

    return () => {
      channel.listeners.delete(handleUpdate);
      if (channel.listeners.size === 0) {
        channel.cleanup();
      }
    };
  }, [scope, authLoading]);

  // Seed initial content into Firestore with indexed search metadata
  const seedInitialData = async () => {
    try {
      const batch = writeBatch(db);
      for (const movie of mockMovies) {
        const movieRef = doc(db, 'movies', movie.id);
        batch.set(movieRef, {
          ...movie,
          titleLower: movie.title.trim().toLowerCase(),
          searchKeywords: buildSearchKeywords(movie),
          status: 'published',
          publishingStatus: 'published',
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString()
        });
      }
      await batch.commit();
      clearSearchCache();
      setCatalogVersion(v => v + 1);
      return true;
    } catch (error) {
      const info = logFirestoreError(error, OperationType.WRITE, 'movies');
      throw new Error(JSON.stringify(info));
    }
  };

  // Add or update movie/series with automatic normalized search indexing & permanent SEO auto-indexing
  const saveMovie = async (movie: MovieItem) => {
    try {
      const movieRef = doc(db, 'movies', movie.id);
      const now = new Date().toISOString();
      const status = movie.status || 'published';
      const existingMatch = movies.find(m => m.id === movie.id);

      // Protect existing indexed URLs: never overwrite an existing slug if already set
      const preservedSlug =
        movie.slug?.trim() ||
        existingMatch?.slug?.trim() ||
        slugifyText(movie.title || movie.id) ||
        slugifyText(movie.id);

      const enrichedMovie: MovieItem = {
        ...movie,
        slug: preservedSlug,
        status,
        publishingStatus: movie.publishingStatus || status
      };

      const mediaLabel = enrichedMovie.type === 'tv' ? 'TV Series' : 'Movie';
      const yearPart = enrichedMovie.releaseYear ? ` (${enrichedMovie.releaseYear})` : '';
      if (!enrichedMovie.seoTitle && enrichedMovie.title) {
        enrichedMovie.seoTitle = `${enrichedMovie.title}${yearPart} – ${mediaLabel} Details & Where to Watch | CINEVERSE`;
      }
      if (!enrichedMovie.seoDescription && enrichedMovie.title) {
        enrichedMovie.seoDescription = buildUniqueMovieMetaDescription(enrichedMovie);
      }
      if ((!enrichedMovie.seoKeywords || enrichedMovie.seoKeywords.length === 0) && enrichedMovie.title) {
        enrichedMovie.seoKeywords = Array.from(
          new Set([
            enrichedMovie.title,
            ...(enrichedMovie.genres || []),
            mediaLabel,
            ...(enrichedMovie.releaseYear ? [String(enrichedMovie.releaseYear)] : []),
            'CINEVERSE'
          ])
        );
      }

      const payload = stripUndefined({
        ...enrichedMovie,
        titleLower: (enrichedMovie.title || '').trim().toLowerCase(),
        searchKeywords: buildSearchKeywords(enrichedMovie),
        updatedAt: now,
        createdAt: enrichedMovie.createdAt || now
      });

      let writeTimer: ReturnType<typeof setTimeout> | undefined;
      try {
        await Promise.race([
          setDoc(movieRef, payload, { merge: true }),
          new Promise<never>((_, reject) => {
            writeTimer = setTimeout(() => {
              reject(
                new Error(
                  'Firestore write timed out after 20s. Please verify your network connection and signed-in admin session.'
                )
              );
            }, 20000);
          })
        ]);
      } finally {
        if (writeTimer) clearTimeout(writeTimer);
      }

      clearSearchCache();
      setCatalogVersion(v => v + 1);

      if (status === 'published') {
        void triggerPermanentAutoIndexing({
          action: existingMatch ? 'update' : 'publish',
          title: enrichedMovie.title,
          targetId: enrichedMovie.id,
          canonicalPath: getMovieCanonicalPath(enrichedMovie)
        });
      }

      return true;
    } catch (error) {
      const info = logFirestoreError(error, OperationType.WRITE, `movies/${movie.id}`);
      throw new Error(JSON.stringify(info));
    }
  };

  // Delete ONLY the selected movie or series record (and its exclusive streamingConfig doc),
  // preserving all other records and shared media assets.
  const removeMovie = async (movieId: string) => {
    if (!movieId) throw new Error('Invalid content ID');
    const targetMovie = movies.find(m => m.id === movieId);
    try {
      await deleteDoc(doc(db, 'movies', movieId));
      await deleteDoc(doc(db, 'streamingConfigs', movieId)).catch(() => {});

      if (BUNDLED_MOVIE_IDS.has(movieId)) {
        await setDoc(
          doc(db, DELETED_SEED_DOC_COLLECTION, DELETED_SEED_DOC_ID),
          {
            ids: arrayUnion(movieId),
            updatedAt: new Date().toISOString()
          },
          { merge: true }
        );
      }

      clearSearchCache();
      setMovies(prev => prev.filter(m => m.id !== movieId));
      setCatalogVersion(v => v + 1);

      void triggerPermanentAutoIndexing({
        action: 'delete',
        title: targetMovie?.title || movieId,
        targetId: movieId,
        canonicalPath: targetMovie ? getMovieCanonicalPath(targetMovie) : undefined
      });

      return true;
    } catch (error) {
      const info = logFirestoreError(error, OperationType.DELETE, `movies/${movieId}`);
      throw new Error(JSON.stringify(info));
    }
  };

  return {
    movies,
    isLoading,
    isConnected,
    syncError,
    catalogVersion,
    reloadMovies,
    saveMovie,
    removeMovie,
    seedInitialData
  };
}
