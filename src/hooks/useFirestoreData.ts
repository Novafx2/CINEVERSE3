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

export function useFirestoreData() {
  const { isAdmin, isLoading: authLoading } = useAuth();
  const [movies, setMovies] = useState<MovieItem[]>(initialWorldwideMovies);
  const [isLoading, setIsLoading] = useState(true);
  const [isConnected, setIsConnected] = useState(false);
  const [syncError, setSyncError] = useState<string | null>(null);
  const [catalogVersion, setCatalogVersion] = useState(0);
  const [refreshTick, setRefreshTick] = useState(0);

  const reloadMovies = useCallback(() => {
    clearSearchCache();
    setRefreshTick(prev => prev + 1);
  }, []);

  useEffect(() => {
    if (authLoading) return;

    let isMounted = true;
    let latestFirestoreMovies: MovieItem[] | null = null;
    let deletedSeedIds = new Set<string>();

    setIsLoading(true);
    setSyncError(null);

    void testConnection().then(connected => {
      if (isMounted) setIsConnected(connected);
    });

    const recomputeCatalog = () => {
      if (!isMounted || latestFirestoreMovies === null) return;
      clearSearchCache();
      const visibleFallbacks = initialWorldwideMovies.filter(m => !deletedSeedIds.has(m.id));
      if (latestFirestoreMovies.length > 0) {
        const existingIds = new Set(latestFirestoreMovies.map(m => m.id));
        const existingTitles = new Set(latestFirestoreMovies.map(m => m.title.toLowerCase().trim()));
        const merged = [
          ...latestFirestoreMovies,
          ...visibleFallbacks.filter(
            m => !existingIds.has(m.id) && !existingTitles.has(m.title.toLowerCase().trim())
          )
        ];
        setMovies(merged);
      } else {
        setMovies(visibleFallbacks);
      }
      setIsConnected(true);
      setSyncError(null);
      setCatalogVersion(v => v + 1);
      setIsLoading(false);
    };

    const deletedSeedsUnsub = onSnapshot(
      doc(db, DELETED_SEED_DOC_COLLECTION, DELETED_SEED_DOC_ID),
      docSnap => {
        if (!isMounted) return;
        const rawIds = docSnap.exists() ? docSnap.data()?.ids : [];
        deletedSeedIds = new Set(Array.isArray(rawIds) ? rawIds.filter((x): x is string => typeof x === 'string') : []);
        recomputeCatalog();
      },
      () => {
        // Non-fatal if doc hasn't been created yet
      }
    );

    // Admins listen to the full catalog (published + drafts); visitors only query published items
    const moviesQuery = isAdmin
      ? collection(db, 'movies')
      : query(collection(db, 'movies'), where('status', '==', 'published'));

    const unsubscribe = onSnapshot(
      moviesQuery,
      snapshot => {
        if (!isMounted) return;
        const firestoreMovies: MovieItem[] = [];
        snapshot.forEach(docSnap => {
          firestoreMovies.push({ id: docSnap.id, ...(docSnap.data() as Omit<MovieItem, 'id'>) });
        });
        latestFirestoreMovies = firestoreMovies;
        recomputeCatalog();
      },
      err => {
        if (!isMounted) return;
        logFirestoreError(err, OperationType.GET, 'movies');
        setSyncError('Live catalog sync unavailable. Showing local catalog.');
        setMovies(initialWorldwideMovies.filter(m => !deletedSeedIds.has(m.id)));
        setIsLoading(false);
      }
    );

    return () => {
      isMounted = false;
      deletedSeedsUnsub();
      unsubscribe();
    };
  }, [isAdmin, authLoading, refreshTick]);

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

  // Add or update movie/series with automatic normalized search indexing
  const saveMovie = async (movie: MovieItem) => {
    try {
      const movieRef = doc(db, 'movies', movie.id);
      const now = new Date().toISOString();
      const status = movie.status || 'published';
      const payload = stripUndefined({
        ...movie,
        titleLower: (movie.title || '').trim().toLowerCase(),
        searchKeywords: buildSearchKeywords(movie),
        updatedAt: now,
        createdAt: movie.createdAt || now,
        status,
        publishingStatus: movie.publishingStatus || status
      });
      await setDoc(movieRef, payload, { merge: true });
      clearSearchCache();
      setCatalogVersion(v => v + 1);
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
