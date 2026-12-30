import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowUpDown,
  ChevronDown,
  ChevronUp,
  CornerDownRight,
  MessageSquare,
  Send,
  ThumbsDown,
  ThumbsUp,
  Trash2
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/ThemeContext';
import {
  deleteCommentReply,
  deleteMovieComment,
  postCommentReply,
  postMovieComment,
  subscribeCommentMeta,
  subscribeMovieComments,
  toggleCommentReaction,
  WatchCommentRecord,
  WatchReactionSummary,
  WatchReactionType,
  WatchReplyRecord
} from '../../services/watchSocialService';

interface WatchCommentsProps {
  movieId: string;
}

function formatCommentDate(ts: any): string {
  try {
    const date: Date | null = ts?.toDate ? ts.toDate() : null;
    if (!date) return 'Just now';
    const diffSec = Math.floor((Date.now() - date.getTime()) / 1000);
    if (diffSec < 60) return 'Just now';
    if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`;
    if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h ago`;
    if (diffSec < 604800) return `${Math.floor(diffSec / 86400)}d ago`;
    return date.toLocaleDateString(undefined, {
      month: 'short',
      day: 'numeric',
      year: 'numeric'
    });
  } catch {
    return 'Just now';
  }
}

interface WatchCommentCardProps {
  movieId: string;
  comment: WatchCommentRecord;
  onReportLikesCount: (commentId: string, count: number) => void;
  onError: (msg: string) => void;
}

const WatchCommentCard: React.FC<WatchCommentCardProps> = ({
  movieId,
  comment,
  onReportLikesCount,
  onError
}) => {
  const { user, openAuthModal, isAdmin } = useAuth();
  const { theme } = useTheme();
  const isLight = theme === 'light';
  const [reactions, setReactions] = useState<WatchReactionSummary>({
    likesCount: 0,
    dislikesCount: 0,
    userReaction: null
  });
  const [replies, setReplies] = useState<WatchReplyRecord[]>([]);
  const [replyOpen, setReplyOpen] = useState(false);
  const [repliesExpanded, setRepliesExpanded] = useState(false);
  const [replyText, setReplyText] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    return subscribeCommentMeta(
      movieId,
      comment.id,
      user?.id,
      (summary) => {
        setReactions(summary);
        onReportLikesCount(comment.id, summary.likesCount);
      },
      (list) => setReplies(list)
    );
  }, [movieId, comment.id, user?.id]);

  const handleReact = async (target: WatchReactionType) => {
    if (!user) {
      openAuthModal();
      return;
    }
    if (busy) return;
    setBusy(true);
    try {
      await toggleCommentReaction(movieId, comment.id, user, target, reactions.userReaction);
    } catch (err: any) {
      onError(err?.message || 'Unable to update reaction.');
    } finally {
      setBusy(false);
    }
  };

  const handleSubmitReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      openAuthModal();
      return;
    }
    const clean = replyText.trim();
    if (!clean || busy) return;
    setBusy(true);
    try {
      await postCommentReply(movieId, comment.id, user, clean);
      setReplyText('');
      setReplyOpen(false);
      setRepliesExpanded(true);
    } catch (err: any) {
      onError(err?.message || 'Unable to post reply.');
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async () => {
    if (!user || (!isAdmin && user.id !== comment.userId)) return;
    try {
      await deleteMovieComment(movieId, comment.id);
    } catch (err: any) {
      onError(err?.message || 'Unable to delete comment.');
    }
  };

  const handleDeleteReply = async (replyId: string, replyUserId: string) => {
    if (!user || (!isAdmin && user.id !== replyUserId)) return;
    try {
      await deleteCommentReply(movieId, comment.id, replyId);
    } catch (err: any) {
      onError(err?.message || 'Unable to delete reply.');
    }
  };

  const canDelete = Boolean(user && (isAdmin || user.id === comment.userId));

  return (
    <div
      className={`py-3.5 border-b last:border-b-0 flex flex-col gap-2.5 ${
        isLight ? 'border-slate-200' : 'border-white/10'
      }`}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-start gap-3 min-w-0 flex-1">
          <div className="w-9 h-9 rounded-full bg-gradient-to-br from-[#8B5CF6] to-[#6D28D9] text-white text-xs font-bold flex items-center justify-center shrink-0 overflow-hidden">
            {comment.userAvatar ? (
              <img
                src={comment.userAvatar}
                alt={comment.userName}
                width={36}
                height={36}
                loading="lazy"
                decoding="async"
                className="w-full h-full object-cover"
                referrerPolicy="no-referrer"
              />
            ) : (
              (comment.userName?.[0] || 'V').toUpperCase()
            )}
          </div>

          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2 flex-wrap">
              <span
                className={`text-xs sm:text-sm font-bold ${
                  isLight ? 'text-[#111216]' : 'text-white'
                }`}
              >
                {comment.userName}
              </span>
              <span className={`text-[11px] ${isLight ? 'text-[#646874]' : 'text-white/55'}`}>
                {formatCommentDate(comment.createdAt)}
              </span>
            </div>

            <p
              className={`text-xs sm:text-sm leading-relaxed mt-1 break-words whitespace-pre-wrap ${
                isLight ? 'text-[#252832]' : 'text-white/85'
              }`}
            >
              {comment.text}
            </p>

            {/* Like, Dislike, Reply Bar */}
            <div className="flex items-center gap-3 mt-2 text-xs">
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleReact('like')}
                aria-label="Like comment"
                className={`inline-flex items-center gap-1 py-1.5 px-2 rounded-lg transition-colors cursor-pointer ${
                  reactions.userReaction === 'like'
                    ? isLight
                      ? 'text-[#6D28D9] font-bold'
                      : 'text-[#A78BFA] font-bold'
                    : isLight
                      ? 'text-[#565B68] hover:text-[#111216]'
                      : 'text-white/65 hover:text-white'
                }`}
              >
                <ThumbsUp
                  className={`w-3.5 h-3.5 ${
                    reactions.userReaction === 'like' ? 'fill-current' : ''
                  }`}
                />
                {reactions.likesCount > 0 && (
                  <span className="tabular-nums">{reactions.likesCount}</span>
                )}
              </button>

              <button
                type="button"
                disabled={busy}
                onClick={() => void handleReact('dislike')}
                aria-label="Dislike comment"
                className={`inline-flex items-center gap-1 py-1.5 px-2 rounded-lg transition-colors cursor-pointer ${
                  reactions.userReaction === 'dislike'
                    ? isLight
                      ? 'text-[#111216] font-bold'
                      : 'text-white font-bold'
                    : isLight
                      ? 'text-[#565B68] hover:text-[#111216]'
                      : 'text-white/65 hover:text-white'
                }`}
              >
                <ThumbsDown
                  className={`w-3.5 h-3.5 ${
                    reactions.userReaction === 'dislike' ? 'fill-current' : ''
                  }`}
                />
                {reactions.dislikesCount > 0 && (
                  <span className="tabular-nums">{reactions.dislikesCount}</span>
                )}
              </button>

              <button
                type="button"
                onClick={() => {
                  if (!user) {
                    openAuthModal();
                    return;
                  }
                  setReplyOpen(prev => !prev);
                }}
                className={`font-semibold py-1.5 px-2 rounded-lg transition-colors cursor-pointer ${
                  isLight
                    ? 'text-[#4B505C] hover:text-[#6D28D9]'
                    : 'text-white/75 hover:text-[#A78BFA]'
                }`}
              >
                Reply
              </button>
            </div>

            {/* Inline Reply Composer */}
            {replyOpen && (
              <form onSubmit={handleSubmitReply} className="mt-2.5 flex items-center gap-2">
                <input
                  type="text"
                  maxLength={500}
                  value={replyText}
                  onChange={(e) => setReplyText(e.target.value)}
                  placeholder={`Reply to ${comment.userName}...`}
                  className={`flex-1 rounded-full px-3.5 py-2 text-xs focus:outline-none ${
                    isLight
                      ? 'bg-[#F5F2FF] border border-[#7C3AED]/20 text-[#111216] placeholder-[#646874] focus:bg-white focus:border-[#7C3AED]'
                      : 'cv-glass-input text-white placeholder-white/45'
                  }`}
                />
                <button
                  type="submit"
                  disabled={!replyText.trim() || busy}
                  className={`px-3.5 py-2 rounded-full text-white text-xs font-bold disabled:opacity-40 cursor-pointer shrink-0 active:scale-95 transition-all ${
                    isLight ? 'bg-[#7C3AED] hover:bg-[#6D28D9]' : 'cv-glass-button-primary'
                  }`}
                >
                  Reply
                </button>
              </form>
            )}

            {/* Replies Toggle & List */}
            {replies.length > 0 && (
              <div className="mt-2">
                <button
                  type="button"
                  onClick={() => setRepliesExpanded(prev => !prev)}
                  className={`text-xs font-bold hover:underline inline-flex items-center gap-1.5 cursor-pointer ${
                    isLight ? 'text-[#6D28D9]' : 'text-[#A78BFA]'
                  }`}
                >
                  <CornerDownRight className="w-3.5 h-3.5" />
                  <span>
                    {repliesExpanded
                      ? `Hide ${replies.length} ${replies.length === 1 ? 'reply' : 'replies'}`
                      : `${replies.length} ${replies.length === 1 ? 'reply' : 'replies'}`}
                  </span>
                </button>

                {repliesExpanded && (
                  <div
                    className={`mt-2.5 pl-3 border-l flex flex-col gap-2.5 ${
                      isLight ? 'border-slate-200' : 'border-white/10'
                    }`}
                  >
                    {replies.map((rep) => {
                      const canDelRep = Boolean(user && (isAdmin || user.id === rep.userId));
                      return (
                        <div key={rep.id} className="flex items-start justify-between gap-2">
                          <div className="flex items-start gap-2.5 min-w-0">
                            <div className="w-6 h-6 rounded-full bg-slate-700 text-white text-[10px] font-bold flex items-center justify-center shrink-0 overflow-hidden">
                              {rep.userAvatar ? (
                                <img
                                  src={rep.userAvatar}
                                  alt={rep.userName}
                                  className="w-full h-full object-cover"
                                  referrerPolicy="no-referrer"
                                />
                              ) : (
                                (rep.userName?.[0] || 'V').toUpperCase()
                              )}
                            </div>
                            <div className="min-w-0">
                              <div className="flex items-center gap-2">
                                <span
                                  className={`text-xs font-bold ${
                                    isLight ? 'text-[#111216]' : 'text-white'
                                  }`}
                                >
                                  {rep.userName}
                                </span>
                                <span
                                  className={`text-[10px] ${
                                    isLight ? 'text-[#646874]' : 'text-white/50'
                                  }`}
                                >
                                  {formatCommentDate(rep.createdAt)}
                                </span>
                              </div>
                              <p
                                className={`text-xs mt-0.5 break-words ${
                                  isLight ? 'text-[#252832]' : 'text-white/80'
                                }`}
                              >
                                {rep.text}
                              </p>
                            </div>
                          </div>
                          {canDelRep && (
                            <button
                              type="button"
                              onClick={() => void handleDeleteReply(rep.id, rep.userId)}
                              aria-label="Delete reply"
                              className="p-1 text-slate-400 hover:text-red-500 cursor-pointer shrink-0"
                            >
                              <Trash2 className="w-3 h-3" />
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        {canDelete && (
          <button
            type="button"
            onClick={() => void handleDelete()}
            title="Delete comment"
            aria-label="Delete comment"
            className="p-1.5 rounded-lg text-slate-400 hover:text-red-500 hover:bg-red-500/10 transition-colors cursor-pointer shrink-0"
          >
            <Trash2 className="w-4 h-4" />
          </button>
        )}
      </div>
    </div>
  );
};

export const WatchComments: React.FC<WatchCommentsProps> = React.memo(({ movieId }) => {
  const { user, openAuthModal } = useAuth();
  const { theme } = useTheme();
  const isLight = theme === 'light';
  const [comments, setComments] = useState<WatchCommentRecord[]>([]);
  const [likesByCommentId, setLikesByCommentId] = useState<Record<string, number>>({});
  const [sortBy, setSortBy] = useState<'newest' | 'top'>('newest');
  const [newComment, setNewComment] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [showAll, setShowAll] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    setErrorMsg(null);
    setShowAll(false);
    setLikesByCommentId({});
    return subscribeMovieComments(
      movieId,
      (list) => setComments(list),
      (msg) => setErrorMsg(msg)
    );
  }, [movieId]);

  const sortedComments = useMemo(() => {
    if (sortBy === 'newest') return comments;
    return [...comments].sort((a, b) => {
      const diff = (likesByCommentId[b.id] || 0) - (likesByCommentId[a.id] || 0);
      if (diff !== 0) return diff;
      const tA = a.createdAt?.toMillis ? a.createdAt.toMillis() : 0;
      const tB = b.createdAt?.toMillis ? b.createdAt.toMillis() : 0;
      return tB - tA;
    });
  }, [comments, sortBy, likesByCommentId]);

  const visibleComments = showAll ? sortedComments : sortedComments.slice(0, 6);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      openAuthModal();
      return;
    }
    const clean = newComment.trim();
    if (!clean || submitting) return;
    setErrorMsg(null);
    setSubmitting(true);
    try {
      await postMovieComment(movieId, user, clean);
      setNewComment('');
    } catch (err: any) {
      setErrorMsg(err?.message || 'Unable to post comment right now.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section
      aria-label="Comments section"
      className={`rounded-3xl p-4 sm:p-6 flex flex-col gap-5 border transition-colors ${
        isLight
          ? 'bg-white/95 border-slate-200/90 text-[#111216] shadow-[0_14px_34px_-14px_rgba(15,23,42,0.12)]'
          : 'cv-ref-glass-card border-white/20 shadow-[0_20px_50px_-10px_rgba(0,0,0,0.9)]'
      }`}
    >
      {/* Header Row */}
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div className="flex items-center gap-2.5">
          <MessageSquare className={`w-5 h-5 ${isLight ? 'text-[#7C3AED]' : 'text-[#A78BFA]'}`} />
          <h2
            className={`text-base sm:text-lg font-black tracking-tight ${
              isLight ? 'text-[#111216]' : 'text-white'
            }`}
          >
            Comments
          </h2>
          <span
            className={`text-sm font-semibold tabular-nums ${
              isLight ? 'text-[#565B68]' : 'text-white/50'
            }`}
          >
            {comments.length}
          </span>
        </div>

        <button
          type="button"
          onClick={() => setSortBy(prev => (prev === 'newest' ? 'top' : 'newest'))}
          className={`px-3.5 py-1.5 rounded-full text-xs font-semibold flex items-center gap-1.5 cursor-pointer active:scale-95 transition-all border ${
            isLight
              ? 'bg-[#F5F2FF] hover:bg-[#EDE9FE] border-[#7C3AED]/20 text-[#111216]'
              : 'cv-ref-glass-pill text-white/90 hover:text-white border-white/20'
          }`}
        >
          <ArrowUpDown className={`w-3.5 h-3.5 ${isLight ? 'text-[#7C3AED]' : 'text-[#A78BFA]'}`} />
          <span>Sort by: {sortBy === 'newest' ? 'Newest' : 'Top'}</span>
        </button>
      </div>

      {/* Comment Composer */}
      {user ? (
        <form onSubmit={handleSubmit} className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-full bg-gradient-to-br from-[#8B5CF6] to-[#5B21B6] text-white text-xs font-bold flex items-center justify-center shrink-0 overflow-hidden border border-white/20 shadow-md">
            {user.avatar ? (
              <img
                src={user.avatar}
                alt={user.name}
                className="w-full h-full object-cover"
                referrerPolicy="no-referrer"
              />
            ) : (
              (user.name?.[0] || 'V').toUpperCase()
            )}
          </div>

          <input
            type="text"
            maxLength={500}
            value={newComment}
            onChange={(e) => setNewComment(e.target.value)}
            placeholder="Add a comment..."
            aria-label="Add a comment"
            className={`flex-1 rounded-full px-4 py-2.5 text-xs sm:text-sm focus:outline-none ${
              isLight
                ? 'bg-[#F5F2FF] border border-[#7C3AED]/20 text-[#111216] placeholder-[#646874] focus:bg-white focus:border-[#7C3AED]'
                : 'cv-glass-input text-white placeholder-white/40'
            }`}
          />

          <button
            type="submit"
            disabled={!newComment.trim() || submitting}
            aria-label="Post comment"
            className="w-10 h-10 rounded-full cv-ref-subscribe-btn disabled:opacity-40 text-white flex items-center justify-center shrink-0 transition-all cursor-pointer active:scale-95 shadow-[0_0_14px_rgba(124,58,237,0.5)]"
          >
            <Send className="w-4 h-4" />
          </button>
        </form>
      ) : (
        <div
          className={`rounded-2xl p-3.5 sm:p-4 flex items-center justify-between gap-3 flex-wrap border ${
            isLight
              ? 'bg-[#F6F7FA] border-slate-200 text-[#111216]'
              : 'cv-ref-glass-card-subtle border-white/15'
          }`}
        >
          <span className={`text-xs sm:text-sm ${isLight ? 'text-[#565B68]' : 'text-white/70'}`}>
            Sign in with your CINEVERSE account to post comments, reply, and vote.
          </span>
          <button
            type="button"
            onClick={openAuthModal}
            className="px-4 py-2 rounded-full cv-ref-subscribe-btn text-white text-xs font-bold cursor-pointer shrink-0 active:scale-95 transition-transform"
          >
            Sign In to Comment
          </button>
        </div>
      )}

      {errorMsg && (
        <div
          className={`p-3 rounded-2xl border text-xs flex items-center justify-between gap-2 shadow-md ${
            isLight
              ? 'bg-red-50 border-red-200 text-red-700'
              : 'cv-glass-panel-subtle border-red-500/30 text-red-400'
          }`}
        >
          <span>{errorMsg}</span>
          <button
            type="button"
            onClick={() => setErrorMsg(null)}
            className={`font-bold underline cursor-pointer transition-colors ${
              isLight ? 'text-[#6D28D9] hover:text-[#111216]' : 'text-[#A78BFA] hover:text-white'
            }`}
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Comments List */}
      <div className="flex flex-col">
        {visibleComments.length === 0 ? (
          <div className={`py-8 text-center text-xs sm:text-sm ${isLight ? 'text-[#565B68]' : 'text-white/60'}`}>
            No comments yet. Be the first viewer to start the conversation.
          </div>
        ) : (
          visibleComments.map((comment) => (
            <WatchCommentCard
              key={comment.id}
              movieId={movieId}
              comment={comment}
              onReportLikesCount={(id, count) => {
                setLikesByCommentId(prev => (prev[id] === count ? prev : { ...prev, [id]: count }));
              }}
              onError={(msg) => setErrorMsg(msg)}
            />
          ))
        )}
      </div>

      {/* View More / Collapse Comments */}
      {sortedComments.length > 6 && (
        <button
          type="button"
          onClick={() => setShowAll(prev => !prev)}
          className={`w-full py-2.5 rounded-full text-xs font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer active:scale-[0.99] border ${
            isLight
              ? 'bg-[#F1F2F6] hover:bg-[#E4E6EE] border-slate-300 text-[#111216]'
              : 'cv-ref-glass-pill text-white/90 hover:text-white border-white/20'
          }`}
        >
          {showAll ? (
            <>
              <span>Show fewer comments</span>
              <ChevronUp className="w-4 h-4" />
            </>
          ) : (
            <>
              <span>View more comments ({sortedComments.length - 6} more)</span>
              <ChevronDown className="w-4 h-4" />
            </>
          )}
        </button>
      )}
    </section>
  );
});
