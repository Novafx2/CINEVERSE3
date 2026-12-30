import React, { createContext, useContext, useState, useEffect, useCallback, useRef } from 'react';
import {
  onAuthStateChanged,
  signInWithPopup,
  GoogleAuthProvider,
  signOut as firebaseSignOut,
  User as FirebaseUser
} from 'firebase/auth';
import {
  doc,
  getDoc,
  setDoc,
  collection,
  getDocs,
  deleteDoc,
  onSnapshot,
  query,
  orderBy,
  limit
} from 'firebase/firestore';
import { auth, db } from '../lib/firebase';
import { clearGscAccessToken } from '../services/gscService';
import {
  WatchProgressItem,
  OperationType,
  handleFirestoreError,
  createWatchProgressRecord,
  normalizeWatchProgressItem,
  upsertProgressMap,
  readGuestWatchProgress,
  writeGuestWatchProgress,
  clearGuestWatchProgress,
  mergeGuestAndRemoteProgress,
  getLatestMovieProgress
} from '../services/watchProgressService';

export type { WatchProgressItem };

interface UserProfile {
  id: string;
  name: string;
  email: string;
  avatar: string;
  subscriptionTier: string;
  role?: 'admin' | 'editor' | 'member';
}

export interface SaveProgressOptions {
  movieId?: string;
  contentType?: 'movie' | 'tv';
  seasonIdx?: number;
  episodeIdx?: number;
  completed?: boolean;
  force?: boolean;
}

interface AuthContextType {
  user: UserProfile | null;
  firebaseUser: FirebaseUser | null;
  watchlist: string[];
  watchProgress: Record<string, WatchProgressItem>;
  isAdmin: boolean;
  signInWithGoogle: () => Promise<void>;
  signOut: () => Promise<void>;
  toggleWatchlist: (movieId: string) => Promise<void>;
  isInWatchlist: (movieId: string) => boolean;
  saveProgress: (
    progressKey: string,
    position: number,
    duration: number,
    options?: SaveProgressOptions
  ) => Promise<void>;
  getProgress: (progressKey: string) => WatchProgressItem | undefined;
  getMovieProgress: (movieId: string) => WatchProgressItem | undefined;
  isAuthModalOpen: boolean;
  openAuthModal: () => void;
  closeAuthModal: () => void;
  isLoading: boolean;
  errorMessage: string | null;
  setWatchlistAddGuard: (guard: ((currentCount: number) => Promise<boolean>) | null) => void;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [firebaseUser, setFirebaseUser] = useState<FirebaseUser | null>(null);
  const [user, setUser] = useState<UserProfile | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [watchlist, setWatchlist] = useState<string[]>([]);
  const [watchProgress, setWatchProgress] = useState<Record<string, WatchProgressItem>>(() =>
    readGuestWatchProgress()
  );
  const [isAuthModalOpen, setIsAuthModalOpen] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const watchProgressRef = useRef<Record<string, WatchProgressItem>>(watchProgress);
  watchProgressRef.current = watchProgress;

  const lastRemoteWriteRef = useRef<Record<string, { ts: number; pos: number; completed: boolean }>>({});
  const firebaseUserRef = useRef<FirebaseUser | null>(null);
  firebaseUserRef.current = firebaseUser;
  const watchlistAddGuardRef = useRef<((currentCount: number) => Promise<boolean>) | null>(null);
  const setWatchlistAddGuard = useCallback(
    (guard: ((currentCount: number) => Promise<boolean>) | null) => {
      watchlistAddGuardRef.current = guard;
    },
    []
  );

  // Listen to Firebase Auth state changes & manage live Firestore watchProgress sync
  useEffect(() => {
    let unsubscribeProgressListener: (() => void) | null = null;
    let currentSessionToken: { cancelled: boolean } | null = null;

    const cleanupProgressListener = () => {
      if (unsubscribeProgressListener) {
        unsubscribeProgressListener();
        unsubscribeProgressListener = null;
      }
    };

    const unsubscribeAuth = onAuthStateChanged(auth, async (fbUser) => {
      if (currentSessionToken) {
        currentSessionToken.cancelled = true;
      }
      cleanupProgressListener();
      const sessionToken = { cancelled: false };
      currentSessionToken = sessionToken;

      setIsLoading(true);
      setFirebaseUser(fbUser);

      if (fbUser) {
        const isOwnerAdmin = fbUser.email?.toLowerCase() === 'novafx22007@gmail.com';
        let adminStatus = isOwnerAdmin;

        // Check or bootstrap admin in Firestore
        try {
          const adminDocRef = doc(db, 'admins', fbUser.uid);
          const adminSnap = await getDoc(adminDocRef);
          if (adminSnap.exists()) {
            adminStatus = true;
          } else if (isOwnerAdmin) {
            await setDoc(adminDocRef, {
              uid: fbUser.uid,
              email: fbUser.email,
              role: 'admin',
              grantedAt: new Date().toISOString()
            });
            adminStatus = true;
          }
        } catch (err) {
          console.warn('Admin check note:', err);
        }

        if (sessionToken.cancelled) return;
        setIsAdmin(adminStatus);

        const userProfile: UserProfile = {
          id: fbUser.uid,
          name: fbUser.displayName || 'Cineverse Member',
          email: fbUser.email || '',
          avatar:
            fbUser.photoURL ||
            'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=150',
          subscriptionTier: adminStatus ? 'CINEVERSE Administrator' : 'Free Access (Ad-Supported)',
          role: adminStatus ? 'admin' : 'member'
        };
        setUser(userProfile);

        try {
          // Store or update user profile in Firestore
          const userDocRef = doc(db, 'users', fbUser.uid);
          await setDoc(
            userDocRef,
            {
              id: fbUser.uid,
              name: userProfile.name,
              email: userProfile.email,
              avatar: userProfile.avatar,
              role: userProfile.role,
              updatedAt: new Date().toISOString()
            },
            { merge: true }
          );
          if (sessionToken.cancelled) return;

          // Fetch user watchlist from Firestore: users/{uid}/watchlist
          const watchlistRef = collection(db, 'users', fbUser.uid, 'watchlist');
          const watchlistSnapshot = await getDocs(watchlistRef);
          if (sessionToken.cancelled) return;

          const watchlistItems: string[] = [];
          watchlistSnapshot.forEach(d => watchlistItems.push(d.data().movieId || d.id));
          setWatchlist(watchlistItems);

          // Safe migration: read guest progress, fetch remote progress once, merge newer items without duplicates
          const progressCollectionPath = `users/${fbUser.uid}/watchProgress`;
          const progressRef = collection(db, 'users', fbUser.uid, 'watchProgress');
          const initialSnap = await getDocs(progressRef);
          if (sessionToken.cancelled) return;

          const remoteMap: Record<string, WatchProgressItem> = {};
          initialSnap.forEach(d => {
            const normalized = normalizeWatchProgressItem(d.id, d.data() as Record<string, any>);
            if (normalized) {
              remoteMap[normalized.progressKey] = normalized;
            }
          });

          const guestMap = readGuestWatchProgress();
          const { mergedMap, itemsToUpload } = mergeGuestAndRemoteProgress(guestMap, remoteMap);
          setWatchProgress(mergedMap);

          if (itemsToUpload.length > 0) {
            await Promise.all(
              itemsToUpload.map(async item => {
                try {
                  await setDoc(
                    doc(db, 'users', fbUser.uid, 'watchProgress', item.progressKey),
                    item
                  );
                } catch (uploadErr) {
                  handleFirestoreError(
                    uploadErr,
                    OperationType.WRITE,
                    `${progressCollectionPath}/${item.progressKey}`
                  );
                }
              })
            );
            if (sessionToken.cancelled) return;
          }

          if (Object.keys(guestMap).length > 0) {
            clearGuestWatchProgress();
          }

          // Attach real-time Firestore listener for cross-device / multi-tab sync
          if (!sessionToken.cancelled) {
            const progressQuery = query(
              progressRef,
              orderBy('updatedAt', 'desc'),
              limit(60)
            );
            unsubscribeProgressListener = onSnapshot(
              progressQuery,
              snapshot => {
                if (sessionToken.cancelled) return;
                const liveMap: Record<string, WatchProgressItem> = {};
                snapshot.forEach(d => {
                  const normalized = normalizeWatchProgressItem(
                    d.id,
                    d.data() as Record<string, any>
                  );
                  if (normalized) {
                    liveMap[normalized.progressKey] = normalized;
                  }
                });
                setWatchProgress(liveMap);
              },
              err => {
                handleFirestoreError(err, OperationType.LIST, progressCollectionPath);
              }
            );
          }
        } catch (e) {
          if (!sessionToken.cancelled) {
            handleFirestoreError(e, OperationType.GET, `users/${fbUser.uid}/watchProgress`);
          }
        }
      } else {
        clearGscAccessToken();
        setUser(null);
        setIsAdmin(false);
        setWatchlist([]);
        setWatchProgress(readGuestWatchProgress());
      }

      if (!sessionToken.cancelled) {
        setIsLoading(false);
      }
    });

    return () => {
      if (currentSessionToken) {
        currentSessionToken.cancelled = true;
      }
      cleanupProgressListener();
      unsubscribeAuth();
    };
  }, []);

  const isSigningInPopupRef = useRef(false);

  const signInWithGoogle = async () => {
    if (isSigningInPopupRef.current) return;
    isSigningInPopupRef.current = true;
    setErrorMessage(null);
    try {
      const provider = new GoogleAuthProvider();
      await signInWithPopup(auth, provider);
      setIsAuthModalOpen(false);
    } catch (error: any) {
      const code = error?.code;
      if (code === 'auth/popup-closed-by-user') {
        setErrorMessage('Sign-in popup was closed before completion.');
        return;
      }
      if (code === 'auth/cancelled-popup-request') {
        return;
      }
      console.error('Google sign-in error:', error);
      if (code === 'auth/popup-blocked') {
        setErrorMessage('Popup was blocked by your browser. Please allow popups.');
      } else {
        setErrorMessage(error?.message || 'Failed to sign in with Google.');
      }
    } finally {
      isSigningInPopupRef.current = false;
    }
  };

  const signOut = async () => {
    try {
      clearGscAccessToken();
      await firebaseSignOut(auth);
      setUser(null);
      setWatchlist([]);
      setWatchProgress(readGuestWatchProgress());
    } catch (e) {
      console.error('Sign out error:', e);
    }
  };

  const toggleWatchlist = async (movieId: string) => {
    if (!user || !firebaseUser) {
      setIsAuthModalOpen(true);
      return;
    }

    const inList = watchlist.includes(movieId);
    if (!inList && watchlistAddGuardRef.current) {
      const allowed = await watchlistAddGuardRef.current(watchlist.length);
      if (!allowed) {
        return;
      }
    }

    try {
      const watchlistDocRef = doc(db, 'users', firebaseUser.uid, 'watchlist', movieId);
      if (inList) {
        await deleteDoc(watchlistDocRef);
        setWatchlist(prev => prev.filter(id => id !== movieId));
      } else {
        await setDoc(watchlistDocRef, {
          movieId,
          addedAt: new Date().toISOString()
        });
        setWatchlist(prev => (prev.includes(movieId) ? prev : [...prev, movieId]));
      }
    } catch (e) {
      console.error('Watchlist sync error:', e);
      if (inList) {
        setWatchlist(prev => prev.filter(id => id !== movieId));
      } else {
        setWatchlist(prev => (prev.includes(movieId) ? prev : [...prev, movieId]));
      }
    }
  };

  const saveProgress = useCallback(
    async (
      progressKey: string,
      position: number,
      duration: number,
      options?: SaveProgressOptions
    ) => {
      if (!progressKey || !Number.isFinite(duration) || duration <= 0) return;

      const record = createWatchProgressRecord({
        progressKey,
        movieId: options?.movieId,
        contentType: options?.contentType,
        seasonIdx: options?.seasonIdx,
        episodeIdx: options?.episodeIdx,
        position,
        duration,
        completed: options?.completed,
        updatedAt: new Date().toISOString()
      });

      if (!record) return;
      if (!record.completed && record.position < 1) return;

      // Update local React state immediately via functional updater
      setWatchProgress(prev => upsertProgressMap(prev, record));

      const activeFbUser = firebaseUserRef.current;
      if (!activeFbUser) {
        // Guest fallback persisted synchronously in localStorage
        const updatedGuest = upsertProgressMap(readGuestWatchProgress(), record);
        writeGuestWatchProgress(updatedGuest);
        return;
      }

      // Throttle redundant Firestore writes while preserving immediate saves for pause/seek/unmount/completion
      const now = Date.now();
      const prevWrite = lastRemoteWriteRef.current[record.progressKey];
      if (
        !options?.force &&
        !record.completed &&
        prevWrite &&
        !prevWrite.completed &&
        Math.abs(record.position - prevWrite.pos) < 3 &&
        now - prevWrite.ts < 12000
      ) {
        return;
      }

      lastRemoteWriteRef.current[record.progressKey] = {
        ts: now,
        pos: record.position,
        completed: record.completed
      };

      const docPath = `users/${activeFbUser.uid}/watchProgress/${record.progressKey}`;
      try {
        await setDoc(doc(db, 'users', activeFbUser.uid, 'watchProgress', record.progressKey), record);
      } catch (e) {
        handleFirestoreError(e, OperationType.WRITE, docPath);
      }
    },
    []
  );

  const getProgress = useCallback(
    (progressKey: string) => watchProgress[progressKey],
    [watchProgress]
  );

  const getMovieProgress = useCallback(
    (movieId: string) => getLatestMovieProgress(movieId, watchProgress),
    [watchProgress]
  );

  const isInWatchlist = useCallback((movieId: string) => watchlist.includes(movieId), [watchlist]);

  const openAuthModal = () => {
    setErrorMessage(null);
    setIsAuthModalOpen(true);
  };
  const closeAuthModal = () => setIsAuthModalOpen(false);

  return (
    <AuthContext.Provider
      value={{
        user,
        firebaseUser,
        watchlist,
        watchProgress,
        isAdmin,
        signInWithGoogle,
        signOut,
        toggleWatchlist,
        isInWatchlist,
        saveProgress,
        getProgress,
        getMovieProgress,
        isAuthModalOpen,
        openAuthModal,
        closeAuthModal,
        isLoading,
        errorMessage,
        setWatchlistAddGuard
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used within AuthProvider');
  return context;
};
