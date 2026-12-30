import {
  collection,
  deleteDoc,
  doc,
  limit,
  onSnapshot,
  orderBy,
  query,
  setDoc,
  Timestamp,
  writeBatch
} from 'firebase/firestore';
import { auth, db } from '../lib/firebase';
export interface WatchSocialUser {
  id: string;
  name: string;
  email?: string;
  avatar?: string;
}

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write'
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId: string | undefined;
    email: string | null | undefined;
    emailVerified: boolean | undefined;
    isAnonymous: boolean | undefined;
    tenantId: string | null | undefined;
    providerInfo: Array<{
      providerId: string;
      displayName: string | null;
      email: string | null;
      photoUrl: string | null;
    }>;
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errObj = error as { message?: string; code?: string } | null;
  const errInfo: FirestoreErrorInfo = {
    error: errObj?.message || (error instanceof Error ? error.message : String(error)),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData.map(provider => ({
          providerId: provider.providerId,
          displayName: provider.displayName,
          email: provider.email,
          photoUrl: provider.photoURL
        })) || []
    },
    operationType,
    path
  };
  console.error('Firestore Error:', JSON.stringify(errInfo));
  throw new Error(
    errObj?.code === 'permission-denied'
      ? 'Sign in with a verified Google account to interact with likes and comments.'
      : errObj?.code === 'unavailable'
        ? 'Cloud Firestore is temporarily unreachable. Check your connection and try again.'
        : errInfo.error
  );
}

export type WatchReactionType = 'like' | 'dislike';

export interface WatchReactionSummary {
  likesCount: number;
  dislikesCount: number;
  userReaction: WatchReactionType | null;
}

export interface WatchCommentRecord {
  id: string;
  userId: string;
  userName: string;
  userAvatar?: string;
  text: string;
  createdAt: Timestamp | null;
}

export interface WatchReplyRecord {
  id: string;
  userId: string;
  userName: string;
  userAvatar?: string;
  text: string;
  createdAt: Timestamp | null;
}

const MAX_TEXT_LENGTH = 500;
const MAX_USERNAME_LENGTH = 120;
const MAX_AVATAR_LENGTH = 1000;

function sanitizeUserName(name?: string | null): string {
  const cleaned = (name || 'Viewer').trim().slice(0, MAX_USERNAME_LENGTH);
  return cleaned.length > 0 ? cleaned : 'Viewer';
}

function sanitizeAvatar(avatar?: string | null): string {
  return (avatar || '').trim().slice(0, MAX_AVATAR_LENGTH);
}

export function subscribeMovieReactions(
  movieId: string,
  userId: string | undefined,
  onChange: (summary: WatchReactionSummary) => void,
  onError?: (message: string) => void
): () => void {
  if (!movieId) return () => {};

  let likesCount = 0;
  let dislikesCount = 0;
  let userLiked = false;
  let userDisliked = false;

  const emit = () => {
    onChange({
      likesCount,
      dislikesCount,
      userReaction: userLiked ? 'like' : userDisliked ? 'dislike' : null
    });
  };

  const likesQ = query(collection(db, 'movies', movieId, 'likes'), limit(500));
  const dislikesQ = query(collection(db, 'movies', movieId, 'dislikes'), limit(500));

  const unsubLikes = onSnapshot(
    likesQ,
    (snap) => {
      likesCount = snap.size;
      userLiked = Boolean(userId && snap.docs.some(d => d.id === userId));
      emit();
    },
    (err) => {
      console.warn('[watchSocialService] Likes listener error:', err);
      onError?.('Unable to sync likes right now.');
    }
  );

  const unsubDislikes = onSnapshot(
    dislikesQ,
    (snap) => {
      dislikesCount = snap.size;
      userDisliked = Boolean(userId && snap.docs.some(d => d.id === userId));
      emit();
    },
    (err) => {
      console.warn('[watchSocialService] Dislikes listener error:', err);
    }
  );

  return () => {
    unsubLikes();
    unsubDislikes();
  };
}

export async function toggleMovieReaction(
  movieId: string,
  user: WatchSocialUser,
  target: WatchReactionType,
  currentReaction: WatchReactionType | null
): Promise<void> {
  const path = `movies/${movieId}/${target === 'like' ? 'likes' : 'dislikes'}/${user.id}`;
  try {
    const likeRef = doc(db, 'movies', movieId, 'likes', user.id);
    const dislikeRef = doc(db, 'movies', movieId, 'dislikes', user.id);
    const batch = writeBatch(db);

    const payload = {
      userId: user.id,
      userName: sanitizeUserName(user.name),
      createdAt: Timestamp.now()
    };

    if (target === 'like') {
      if (currentReaction === 'like') {
        batch.delete(likeRef);
      } else {
        if (currentReaction === 'dislike') {
          batch.delete(dislikeRef);
        }
        batch.set(likeRef, payload);
      }
    } else {
      if (currentReaction === 'dislike') {
        batch.delete(dislikeRef);
      } else {
        if (currentReaction === 'like') {
          batch.delete(likeRef);
        }
        batch.set(dislikeRef, payload);
      }
    }

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export function subscribeMovieComments(
  movieId: string,
  onChange: (comments: WatchCommentRecord[]) => void,
  onError?: (message: string) => void
): () => void {
  if (!movieId) return () => {};

  const commentsQ = query(
    collection(db, 'movies', movieId, 'comments'),
    orderBy('createdAt', 'desc'),
    limit(100)
  );

  return onSnapshot(
    commentsQ,
    (snap) => {
      const list: WatchCommentRecord[] = snap.docs.map((d) => {
        const data = d.data() as Record<string, any>;
        return {
          id: d.id,
          userId: String(data.userId || ''),
          userName: sanitizeUserName(data.userName),
          userAvatar: typeof data.userAvatar === 'string' ? data.userAvatar : '',
          text: String(data.text || ''),
          createdAt: data.createdAt || null
        };
      });
      onChange(list);
    },
    (err) => {
      console.warn('[watchSocialService] Comments listener error:', err);
      onError?.('Unable to load comments right now.');
    }
  );
}

export async function postMovieComment(
  movieId: string,
  user: WatchSocialUser,
  rawText: string
): Promise<void> {
  const cleanText = rawText.trim().slice(0, MAX_TEXT_LENGTH);
  if (!cleanText) {
    throw new Error('Comment cannot be empty.');
  }

  const commentId = `comm_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const path = `movies/${movieId}/comments/${commentId}`;

  try {
    const commentRef = doc(db, 'movies', movieId, 'comments', commentId);
    const avatar = sanitizeAvatar(user.avatar);
    const payload: Record<string, any> = {
      id: commentId,
      userId: user.id,
      userName: sanitizeUserName(user.name),
      text: cleanText,
      createdAt: Timestamp.now()
    };
    if (avatar) {
      payload.userAvatar = avatar;
    }
    await setDoc(commentRef, payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deleteMovieComment(movieId: string, commentId: string): Promise<void> {
  const path = `movies/${movieId}/comments/${commentId}`;
  try {
    await deleteDoc(doc(db, 'movies', movieId, 'comments', commentId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export function subscribeCommentMeta(
  movieId: string,
  commentId: string,
  userId: string | undefined,
  onReactions: (summary: WatchReactionSummary) => void,
  onReplies: (replies: WatchReplyRecord[]) => void
): () => void {
  if (!movieId || !commentId) return () => {};

  let likesCount = 0;
  let dislikesCount = 0;
  let userLiked = false;
  let userDisliked = false;

  const emitReactions = () => {
    onReactions({
      likesCount,
      dislikesCount,
      userReaction: userLiked ? 'like' : userDisliked ? 'dislike' : null
    });
  };

  const likesQ = query(
    collection(db, 'movies', movieId, 'comments', commentId, 'likes'),
    limit(200)
  );
  const dislikesQ = query(
    collection(db, 'movies', movieId, 'comments', commentId, 'dislikes'),
    limit(200)
  );
  const repliesQ = query(
    collection(db, 'movies', movieId, 'comments', commentId, 'replies'),
    orderBy('createdAt', 'asc'),
    limit(50)
  );

  const unsubLikes = onSnapshot(
    likesQ,
    (snap) => {
      likesCount = snap.size;
      userLiked = Boolean(userId && snap.docs.some(d => d.id === userId));
      emitReactions();
    },
    () => {}
  );

  const unsubDislikes = onSnapshot(
    dislikesQ,
    (snap) => {
      dislikesCount = snap.size;
      userDisliked = Boolean(userId && snap.docs.some(d => d.id === userId));
      emitReactions();
    },
    () => {}
  );

  const unsubReplies = onSnapshot(
    repliesQ,
    (snap) => {
      const list: WatchReplyRecord[] = snap.docs.map((d) => {
        const data = d.data() as Record<string, any>;
        return {
          id: d.id,
          userId: String(data.userId || ''),
          userName: sanitizeUserName(data.userName),
          userAvatar: typeof data.userAvatar === 'string' ? data.userAvatar : '',
          text: String(data.text || ''),
          createdAt: data.createdAt || null
        };
      });
      onReplies(list);
    },
    () => {}
  );

  return () => {
    unsubLikes();
    unsubDislikes();
    unsubReplies();
  };
}

export async function toggleCommentReaction(
  movieId: string,
  commentId: string,
  user: WatchSocialUser,
  target: WatchReactionType,
  currentReaction: WatchReactionType | null
): Promise<void> {
  const path = `movies/${movieId}/comments/${commentId}/${target === 'like' ? 'likes' : 'dislikes'}/${user.id}`;
  try {
    const likeRef = doc(db, 'movies', movieId, 'comments', commentId, 'likes', user.id);
    const dislikeRef = doc(db, 'movies', movieId, 'comments', commentId, 'dislikes', user.id);
    const batch = writeBatch(db);

    const payload = {
      userId: user.id,
      userName: sanitizeUserName(user.name),
      createdAt: Timestamp.now()
    };

    if (target === 'like') {
      if (currentReaction === 'like') {
        batch.delete(likeRef);
      } else {
        if (currentReaction === 'dislike') batch.delete(dislikeRef);
        batch.set(likeRef, payload);
      }
    } else {
      if (currentReaction === 'dislike') {
        batch.delete(dislikeRef);
      } else {
        if (currentReaction === 'like') batch.delete(likeRef);
        batch.set(dislikeRef, payload);
      }
    }

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function postCommentReply(
  movieId: string,
  commentId: string,
  user: WatchSocialUser,
  rawText: string
): Promise<void> {
  const cleanText = rawText.trim().slice(0, MAX_TEXT_LENGTH);
  if (!cleanText) {
    throw new Error('Reply cannot be empty.');
  }

  const replyId = `rep_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const path = `movies/${movieId}/comments/${commentId}/replies/${replyId}`;

  try {
    const replyRef = doc(db, 'movies', movieId, 'comments', commentId, 'replies', replyId);
    const avatar = sanitizeAvatar(user.avatar);
    const payload: Record<string, any> = {
      id: replyId,
      userId: user.id,
      userName: sanitizeUserName(user.name),
      text: cleanText,
      createdAt: Timestamp.now()
    };
    if (avatar) {
      payload.userAvatar = avatar;
    }
    await setDoc(replyRef, payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deleteCommentReply(
  movieId: string,
  commentId: string,
  replyId: string
): Promise<void> {
  const path = `movies/${movieId}/comments/${commentId}/replies/${replyId}`;
  try {
    await deleteDoc(doc(db, 'movies', movieId, 'comments', commentId, 'replies', replyId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
