import { useState, useEffect, useCallback } from 'react';
import {
  collection,
  onSnapshot,
  doc,
  setDoc,
  deleteDoc,
  writeBatch,
  query,
  where
} from 'firebase/firestore';
import { auth, db, testConnection } from '../lib/firebase';
import { useAuth } from '../context/AuthContext';
import { mockMovies } from '../data/mockMovies';
import { MovieItem } from '../types/movie';
import { buildSearchKeywords, clearSearchCache } from '../services/searchService';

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
  const [movies, setMovies] = useState<MovieItem[]>(mockMovies);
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
    setIsLoading(true);
    setSyncError(null);

    void testConnection().then(connected => {
      if (isMounted) setIsConnected(connected);
    });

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

        clearSearchCache();
        if (firestoreMovies.length > 0) {
          setMovies(firestoreMovies);
        } else {
          setMovies(isAdmin ? [] : mockMovies);
        }

        setIsConnected(true);
        setSyncError(null);
        setCatalogVersion(v => v + 1);
        setIsLoading(false);
      },
      err => {
        if (!isMounted) return;
        logFirestoreError(err, OperationType.GET, 'movies');
        setSyncError('Live catalog sync unavailable. Showing local catalog.');
        setMovies(mockMovies);
        setIsLoading(false);
      }
    );

    return () => {
      isMounted = false;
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

  // Delete movie or series
  const removeMovie = async (movieId: string) => {
    try {
      await deleteDoc(doc(db, 'movies', movieId));
      clearSearchCache();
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
