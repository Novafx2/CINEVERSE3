import React, { useEffect, useState } from 'react';
import { Heart, MessageSquare, Send, Trash2 } from 'lucide-react';
import {
  collection,
  deleteDoc,
  doc,
  limit,
  onSnapshot,
  orderBy,
  query,
  setDoc,
  Timestamp
} from 'firebase/firestore';
import { db } from '../lib/firebase';
import { useAuth } from '../context/AuthContext';

interface CommentItem {
  id: string;
  userId: string;
  userName: string;
  userAvatar?: string;
  text: string;
  createdAt: any;
}

interface MovieSocialSectionProps {
  movieId: string;
}

export const MovieSocialSection: React.FC<MovieSocialSectionProps> = ({ movieId }) => {
  const { user, openAuthModal, isAdmin } = useAuth();
  const [likesCount, setLikesCount] = useState<number>(0);
  const [hasLiked, setHasLiked] = useState<boolean>(false);
  const [comments, setComments] = useState<CommentItem[]>([]);
  const [newCommentText, setNewCommentText] = useState<string>('');
  const [submittingComment, setSubmittingComment] = useState<boolean>(false);
  const [likeBusy, setLikeBusy] = useState<boolean>(false);
  const [socialError, setSocialError] = useState<string | null>(null);

  // Subscribe to likes & comments
  useEffect(() => {
    if (!movieId) return;
    setSocialError(null);

    // Listen to likes count & user like status
    const likesQuery = query(collection(db, 'movies', movieId, 'likes'), limit(200));
    const unsubLikes = onSnapshot(
      likesQuery,
      (snap) => {
        setLikesCount(snap.size);
        if (user) {
          let liked = false;
          snap.forEach((d) => {
            if (d.id === user.id) liked = true;
          });
          setHasLiked(liked);
        } else {
          setHasLiked(false);
        }
      },
      (err) => {
        console.warn('Likes listener error:', err);
      }
    );

    // Listen to comments
    const commentsQuery = query(
      collection(db, 'movies', movieId, 'comments'),
      orderBy('createdAt', 'desc'),
      limit(100)
    );
    const unsubComments = onSnapshot(
      commentsQuery,
      (snap) => {
        const list: CommentItem[] = [];
        snap.forEach((d) => {
          list.push({ id: d.id, ...(d.data() as Omit<CommentItem, 'id'>) });
        });
        setComments(list);
      },
      (err) => {
        console.warn('Comments listener error:', err);
        setComments([]);
      }
    );

    return () => {
      unsubLikes();
      unsubComments();
    };
  }, [movieId, user?.id]);

  const handleToggleLike = async () => {
    if (!user) {
      openAuthModal();
      return;
    }
    if (likeBusy) return;
    setSocialError(null);
    setLikeBusy(true);
    try {
      const likeDocRef = doc(db, 'movies', movieId, 'likes', user.id);
      if (hasLiked) {
        await deleteDoc(likeDocRef);
      } else {
        await setDoc(likeDocRef, {
          userId: user.id,
          userName: (user.name || 'Viewer').slice(0, 120),
          createdAt: Timestamp.now()
        });
      }
    } catch (e: any) {
      console.error('Like toggle error:', e);
      setSocialError(e?.message || 'Unable to update like right now.');
    } finally {
      setLikeBusy(false);
    }
  };

  const handlePostComment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      openAuthModal();
      return;
    }
    const clean = newCommentText.trim();
    if (!clean || clean.length > 500 || submittingComment) return;

    setSocialError(null);
    setSubmittingComment(true);
    try {
      const commentId = `comm_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      const commentRef = doc(db, 'movies', movieId, 'comments', commentId);
      await setDoc(commentRef, {
        id: commentId,
        userId: user.id,
        userName: (user.name || 'Viewer').slice(0, 120),
        userAvatar: (user.avatar || '').slice(0, 1000),
        text: clean,
        createdAt: Timestamp.now()
      });
      setNewCommentText('');
    } catch (e: any) {
      console.error('Post comment error:', e);
      setSocialError(e?.message || 'Unable to post comment right now.');
    } finally {
      setSubmittingComment(false);
    }
  };

  const handleDeleteComment = async (commentId: string, commentUserId: string) => {
    if (!user) return;
    if (!isAdmin && user.id !== commentUserId) return;
    setSocialError(null);
    try {
      await deleteDoc(doc(db, 'movies', movieId, 'comments', commentId));
    } catch (e: any) {
      console.error('Delete comment error:', e);
      setSocialError(e?.message || 'Unable to delete comment right now.');
    }
  };

  return (
    <section className="flex flex-col gap-6 pt-6 border-t border-white/10">
      {/* Like & Reaction Bar */}
      <div className="flex items-center justify-between gap-4 p-4 rounded-2xl bg-[#141017] border border-white/10">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={handleToggleLike}
            disabled={likeBusy}
            className={`px-4 py-2.5 rounded-xl text-xs font-bold flex items-center gap-2 transition-all ${
              hasLiked
                ? 'bg-[#E50935] text-white shadow-lg shadow-[#E50935]/30 scale-105'
                : 'bg-white/5 hover:bg-white/10 text-white border border-white/10'
            }`}
          >
            <Heart className={`w-4 h-4 ${hasLiked ? 'fill-white text-white' : 'text-[#E50935]'}`} />
            <span>{hasLiked ? 'Liked' : 'Like'}</span>
            <span className="ml-1 px-1.5 py-0.2 rounded-full bg-black/30 text-[11px] font-mono tabular-nums">
              {likesCount}
            </span>
          </button>
          <span className="text-xs text-[#B8B4BC] hidden sm:inline">
            {likesCount === 0
              ? 'Be the first to like this title!'
              : `${likesCount} ${likesCount === 1 ? 'viewer' : 'viewers'} liked this`}
          </span>
        </div>

        <div className="flex items-center gap-2 text-xs text-[#B8B4BC]">
          <MessageSquare className="w-4 h-4 text-[#F04478]" />
          <span>{comments.length} Comments</span>
        </div>
      </div>

      {socialError && (
        <div className="p-3 rounded-xl bg-red-600/15 border border-red-500/30 text-red-300 text-xs flex items-center justify-between gap-2">
          <span>{socialError}</span>
          <button
            type="button"
            onClick={() => setSocialError(null)}
            className="text-[11px] font-bold text-red-200 hover:text-white"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Comments Section */}
      <div className="flex flex-col gap-4">
        <h2 className="cine-section-heading text-xl sm:text-2xl text-white flex items-center gap-2">
          <MessageSquare className="w-5 h-5 text-[#E50935]" />
          <span>Discussion &amp; Comments</span>
        </h2>

        {/* Comment Post Form */}
        {user ? (
          <form onSubmit={handlePostComment} className="flex flex-col gap-2.5">
            <div className="flex items-start gap-3">
              <div className="w-9 h-9 rounded-full bg-gradient-to-br from-[#9333EA] to-[#6D28D9] border border-white/20 flex items-center justify-center text-xs font-bold text-white shrink-0 overflow-hidden">
                {user.avatar ? (
                  <img src={user.avatar} alt={user.name} className="w-full h-full object-cover" />
                ) : (
                  (user.name?.[0] || 'V').toUpperCase()
                )}
              </div>
              <div className="flex-1 relative">
                <textarea
                  rows={2}
                  maxLength={500}
                  value={newCommentText}
                  onChange={(e) => setNewCommentText(e.target.value)}
                  placeholder="Share your thoughts about this movie or show..."
                  className="w-full bg-[#141017] border border-white/15 rounded-2xl p-3 text-xs text-white placeholder-neutral-500 focus:outline-none focus:border-[#E50935] resize-none"
                />
                <div className="flex items-center justify-between mt-1 px-1">
                  <span className="text-[10px] text-neutral-500 font-mono">
                    {500 - newCommentText.length} chars left
                  </span>
                  <button
                    type="submit"
                    disabled={!newCommentText.trim() || submittingComment}
                    className="cine-btn-primary px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 disabled:opacity-40"
                  >
                    <Send className="w-3.5 h-3.5" />
                    <span>{submittingComment ? 'Posting...' : 'Post Comment'}</span>
                  </button>
                </div>
              </div>
            </div>
          </form>
        ) : (
          <div className="p-4 rounded-2xl bg-[#141017] border border-white/10 flex items-center justify-between gap-3 text-xs">
            <span className="text-[#B8B4BC]">Sign in with your CINEVERSE account to join the discussion and post comments.</span>
            <button
              type="button"
              onClick={openAuthModal}
              className="cine-btn-primary px-4 py-2 rounded-xl font-bold text-xs shrink-0"
            >
              Sign In
            </button>
          </div>
        )}

        {/* Comments Feed */}
        <div className="flex flex-col gap-3 pt-2">
          {comments.length === 0 ? (
            <div className="p-8 text-center text-[#B8B4BC] bg-[#141017]/60 rounded-2xl border border-white/10 text-xs">
              No comments yet. Be the first to share your review!
            </div>
          ) : (
            comments.map((comm) => {
              const dateStr = comm.createdAt?.toDate
                ? comm.createdAt.toDate().toLocaleDateString(undefined, {
                    month: 'short',
                    day: 'numeric',
                    year: 'numeric'
                  })
                : 'Just now';

              const canDelete = user && (isAdmin || user.id === comm.userId);

              return (
                <div
                  key={comm.id}
                  className="p-4 rounded-2xl bg-[#141017] border border-white/10 flex items-start justify-between gap-3 group"
                >
                  <div className="flex items-start gap-3 min-w-0">
                    <div className="w-8 h-8 rounded-full bg-neutral-800 border border-white/15 flex items-center justify-center text-xs font-bold text-white shrink-0 overflow-hidden">
                      {comm.userAvatar ? (
                        <img src={comm.userAvatar} alt={comm.userName} className="w-full h-full object-cover" />
                      ) : (
                        (comm.userName?.[0] || 'V').toUpperCase()
                      )}
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-xs font-bold text-white">{comm.userName}</span>
                        <span className="text-[10px] text-neutral-500 font-mono">{dateStr}</span>
                      </div>
                      <p className="text-xs sm:text-sm text-[#B8B4BC] leading-relaxed mt-1 break-words">
                        {comm.text}
                      </p>
                    </div>
                  </div>

                  {canDelete && (
                    <button
                      type="button"
                      onClick={() => handleDeleteComment(comm.id, comm.userId)}
                      title="Delete comment"
                      className="p-1.5 rounded-lg bg-white/5 hover:bg-red-600/20 text-neutral-400 hover:text-red-300 transition-colors shrink-0"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              );
            })
          )}
        </div>
      </div>
    </section>
  );
};
