import React, { createContext, useContext, useState, useEffect } from 'react';
import { 
  onAuthStateChanged, 
  signInWithPopup, 
  GoogleAuthProvider, 
  signOut as firebaseSignOut, 
  User as FirebaseUser 
} from 'firebase/auth';
import { doc, getDoc, setDoc, collection, getDocs, deleteDoc } from 'firebase/firestore';
import { auth, db } from '../lib/firebase';

interface UserProfile {
  id: string;
  name: string;
  email: string;
  avatar: string;
  subscriptionTier: string;
  role?: 'admin' | 'editor' | 'member';
}

export interface WatchProgressItem {
  movieId: string;
  position: number; // seconds
  duration: number; // seconds
  updatedAt: string;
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
  saveProgress: (movieId: string, position: number, duration: number) => Promise<void>;
  getProgress: (movieId: string) => WatchProgressItem | undefined;
  isAuthModalOpen: boolean;
  openAuthModal: () => void;
  closeAuthModal: () => void;
  isLoading: boolean;
  errorMessage: string | null;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [firebaseUser, setFirebaseUser] = useState<FirebaseUser | null>(null);
  const [user, setUser] = useState<UserProfile | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [watchlist, setWatchlist] = useState<string[]>([]);
  const [watchProgress, setWatchProgress] = useState<Record<string, WatchProgressItem>>({});
  const [isAuthModalOpen, setIsAuthModalOpen] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Listen to Firebase Auth state changes
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (fbUser) => {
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
            // Bootstrap owner into admins collection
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

        setIsAdmin(adminStatus);

        const userProfile: UserProfile = {
          id: fbUser.uid,
          name: fbUser.displayName || 'Cineverse Member',
          email: fbUser.email || '',
          avatar: fbUser.photoURL || 'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=150',
          subscriptionTier: adminStatus ? 'CINEVERSE Administrator' : 'CINEVERSE Premium 4K UHD',
          role: adminStatus ? 'admin' : 'member'
        };
        setUser(userProfile);

        try {
          // Store or update user profile in Firestore
          const userDocRef = doc(db, 'users', fbUser.uid);
          await setDoc(userDocRef, {
            id: fbUser.uid,
            name: userProfile.name,
            email: userProfile.email,
            avatar: userProfile.avatar,
            role: userProfile.role,
            updatedAt: new Date().toISOString()
          }, { merge: true });

          // Fetch user watchlist from Firestore: users/{uid}/watchlist
          const watchlistRef = collection(db, 'users', fbUser.uid, 'watchlist');
          const watchlistSnapshot = await getDocs(watchlistRef);
          const watchlistItems: string[] = [];
          watchlistSnapshot.forEach(d => watchlistItems.push(d.data().movieId || d.id));
          setWatchlist(watchlistItems);

          // Fetch user watchProgress from Firestore: users/{uid}/watchProgress
          const progressRef = collection(db, 'users', fbUser.uid, 'watchProgress');
          const progressSnapshot = await getDocs(progressRef);
          const progressMap: Record<string, WatchProgressItem> = {};
          progressSnapshot.forEach(d => {
            const data = d.data() as WatchProgressItem;
            progressMap[data.movieId || d.id] = data;
          });
          setWatchProgress(progressMap);
        } catch (e) {
          console.error('Error syncing user data with Firestore:', e);
        }
      } else {
        setUser(null);
        setIsAdmin(false);
        setWatchlist([]);
        setWatchProgress({});
      }
      setIsLoading(false);
    });

    return () => unsubscribe();
  }, []);

  const signInWithGoogle = async () => {
    setErrorMessage(null);
    try {
      const provider = new GoogleAuthProvider();
      await signInWithPopup(auth, provider);
      setIsAuthModalOpen(false);
    } catch (error: any) {
      console.error('Google sign-in error:', error);
      if (error.code === 'auth/popup-closed-by-user') {
        setErrorMessage('Sign-in popup was closed before completion.');
      } else if (error.code === 'auth/popup-blocked') {
        setErrorMessage('Popup was blocked by your browser. Please allow popups.');
      } else {
        setErrorMessage(error.message || 'Failed to sign in with Google.');
      }
    }
  };

  const signOut = async () => {
    try {
      await firebaseSignOut(auth);
      setUser(null);
      setWatchlist([]);
      setWatchProgress({});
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
    try {
      const watchlistDocRef = doc(db, 'users', firebaseUser.uid, 'watchlist', movieId);
      if (inList) {
        await deleteDoc(watchlistDocRef);
        setWatchlist(watchlist.filter(id => id !== movieId));
      } else {
        await setDoc(watchlistDocRef, {
          movieId,
          addedAt: new Date().toISOString()
        });
        setWatchlist([...watchlist, movieId]);
      }
    } catch (e) {
      console.error('Watchlist sync error:', e);
      if (inList) {
        setWatchlist(watchlist.filter(id => id !== movieId));
      } else {
        setWatchlist([...watchlist, movieId]);
      }
    }
  };

  const saveProgress = async (movieId: string, position: number, duration: number) => {
    if (!user || !firebaseUser) return;

    // If near completion (> 95%), remove from continue watching or mark completed
    const progressItem: WatchProgressItem = {
      movieId,
      position,
      duration,
      updatedAt: new Date().toISOString()
    };

    try {
      const progressDocRef = doc(db, 'users', firebaseUser.uid, 'watchProgress', movieId);
      if (position / duration > 0.95) {
        await deleteDoc(progressDocRef);
        const updated = { ...watchProgress };
        delete updated[movieId];
        setWatchProgress(updated);
      } else {
        await setDoc(progressDocRef, progressItem);
        setWatchProgress({ ...watchProgress, [movieId]: progressItem });
      }
    } catch (e) {
      console.error('Error saving watch progress:', e);
      setWatchProgress({ ...watchProgress, [movieId]: progressItem });
    }
  };

  const getProgress = (movieId: string) => watchProgress[movieId];

  const isInWatchlist = (movieId: string) => watchlist.includes(movieId);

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
        isAuthModalOpen,
        openAuthModal,
        closeAuthModal,
        isLoading,
        errorMessage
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
