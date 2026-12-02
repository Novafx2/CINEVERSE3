import { useState, useEffect, useCallback } from 'react';
import { collection, getDocs, doc, setDoc, deleteDoc, writeBatch, query, where } from 'firebase/firestore';
import { db, testConnection } from '../lib/firebase';
import { useAuth } from '../context/AuthContext';
import { mockMovies } from '../data/mockMovies';
import { MovieItem } from '../types/movie';

export function useFirestoreData() {
  const { isAdmin, isLoading: authLoading } = useAuth();
  const [movies, setMovies] = useState<MovieItem[]>(mockMovies);
  const [isLoading, setIsLoading] = useState(true);
  const [isConnected, setIsConnected] = useState(false);

  const loadData = useCallback(async () => {
    setIsLoading(true);
    try {
      const connected = await testConnection();
      setIsConnected(connected);

      // Admins fetch all catalog records (including drafts/archived); public visitors only query published items
      const moviesQuery = isAdmin
        ? collection(db, 'movies')
        : query(collection(db, 'movies'), where('status', '==', 'published'));

      const moviesSnapshot = await getDocs(moviesQuery);
      if (!moviesSnapshot.empty) {
        const firestoreMovies: MovieItem[] = [];
        moviesSnapshot.forEach((docSnap: any) => {
          firestoreMovies.push({ id: docSnap.id, ...docSnap.data() } as MovieItem);
        });
        if (firestoreMovies.length > 0) {
          setMovies(firestoreMovies);
        }
      } else {
        // Keep local catalog only if Firestore has no matching records yet (never show drafts publicly)
        setMovies(isAdmin ? [] : mockMovies);
      }
    } catch (err) {
      console.warn('Using local fallback dataset due to Firestore fetch error:', err);
      setMovies(mockMovies);
    } finally {
      setIsLoading(false);
    }
  }, [isAdmin]);

  useEffect(() => {
    if (!authLoading) {
      loadData();
    }
  }, [loadData, authLoading]);

  // Seed initial content into Firestore if needed
  const seedInitialData = async () => {
    try {
      const batch = writeBatch(db);
      for (const movie of mockMovies) {
        const movieRef = doc(db, 'movies', movie.id);
        batch.set(movieRef, {
          ...movie,
          status: 'published',
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString()
        });
      }
      await batch.commit();
      await loadData();
      return true;
    } catch (error) {
      console.error('Failed to seed initial data:', error);
      throw error;
    }
  };

function stripUndefined<T>(value: T): T {
  if (Array.isArray(value)) {
    return value.map(item => stripUndefined(item)) as unknown as T;
  }
  if (value !== null && typeof value === 'object') {
    const cleaned: Record<string, any> = {};
    for (const [k, v] of Object.entries(value)) {
      if (v !== undefined) {
        cleaned[k] = stripUndefined(v);
      }
    }
    return cleaned as T;
  }
  return value;
}

  // Add new movie or series
  const saveMovie = async (movie: MovieItem) => {
    try {
      const movieRef = doc(db, 'movies', movie.id);
      const payload = stripUndefined({
        ...movie,
        updatedAt: new Date().toISOString(),
        createdAt: movie.createdAt || new Date().toISOString(),
        status: movie.status || 'published',
        publishingStatus: movie.publishingStatus || movie.status || 'published'
      });
      await setDoc(movieRef, payload, { merge: true });
      await loadData();
      return true;
    } catch (error) {
      console.error('Failed to save movie:', error);
      throw error;
    }
  };

  // Delete movie or series
  const removeMovie = async (movieId: string) => {
    try {
      await deleteDoc(doc(db, 'movies', movieId));
      await loadData();
      return true;
    } catch (error) {
      console.error('Failed to delete movie:', error);
      throw error;
    }
  };

  return { 
    movies, 
    isLoading, 
    isConnected, 
    reloadMovies: loadData,
    saveMovie,
    removeMovie,
    seedInitialData
  };
}
