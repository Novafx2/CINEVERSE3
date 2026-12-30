import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  BadgeCheck,
  CheckCircle2,
  Edit3,
  Flag,
  MessageSquare,
  Send,
  Star,
  ThumbsDown,
  ThumbsUp,
  Trash2,
  X
} from 'lucide-react';
import { MovieItem } from '../types/movie';
import {
  CommunityRatingStats,
  ReviewReply,
  ReviewReportReason,
  ReviewSortOption,
  ReviewVote,
  ReviewVoteType,
  UserReview
} from '../types/review';
import { useAuth } from '../context/AuthContext';
import {
  buildEnrichedReviews,
  buildReviewId,
  castReviewVote,
  computeCommunityRatingStats,
  deleteOwnReview,
  deleteReviewReply,
  formatReviewDate,
  resolveReviewContentType,
  sanitizeContentKey,
  sortEnrichedReviews,
  submitOrUpdateUserReview,
  submitReviewReply,
  submitReviewReport,
  subscribeToTitleReviewsBundle
} from '../services/reviewService';

interface MovieReviewsSectionProps {
  movie: MovieItem;
  onStatsUpdate?: (stats: CommunityRatingStats) => void;
}

const RATING_LABELS: Record<number, string> = {
  1: 'Unwatchable',
  2: 'Very Poor',
  3: 'Weak',
  4: 'Below Average',
  5: 'Mixed',
  6: 'Decent',
  7: 'Good',
  8: 'Very Good',
  9: 'Outstanding',
  10: 'Masterpiece'
};

const SORT_OPTIONS: ReadonlyArray<{ id: ReviewSortOption; label: string }> = [
  { id: 'top', label: 'Top Reviews' },
  { id: 'recent', label: 'Most Recent' },
  { id: 'highest', label: 'Highest Rated' },
  { id: 'lowest', label: 'Lowest Rated' },
  { id: 'helpful', label: 'Most Helpful' }
];

const REPORT_REASONS: ReadonlyArray<{ id: ReviewReportReason; label: string }> = [
  { id: 'spoilers', label: 'Unmarked Spoilers' },
  { id: 'spam', label: 'Spam or Promotion' },
  { id: 'harassment', label: 'Harassment or Abuse' },
  { id: 'offensive', label: 'Offensive Content' },
  { id: 'other', label: 'Other Issue' }
];

const AvatarBadge: React.FC<{ src?: string; name: string; size?: 'sm' | 'md' }> = ({
  src,
  name,
  size = 'md'
}) => {
  const [imgError, setImgError] = useState(false);
  const dim = size === 'sm' ? 'w-7 h-7 text-[11px]' : 'w-10 h-10 text-xs';
  const initial = (name?.trim()?.[0] || 'V').toUpperCase();

  return (
    <div
      className={`${dim} rounded-full bg-gradient-to-br from-purple-600/80 to-indigo-700/80 border border-purple-400/35 flex items-center justify-center font-bold text-white shrink-0 overflow-hidden shadow-sm`}
    >
      {src && !imgError ? (
        <img
          src={src}
          alt={name}
          onError={() => setImgError(true)}
          className="w-full h-full object-cover"
          referrerPolicy="no-referrer"
        />
      ) : (
        <span>{initial}</span>
      )}
    </div>
  );
};

export const MovieReviewsSection: React.FC<MovieReviewsSectionProps> = ({
  movie,
  onStatsUpdate
}) => {
  const { user, firebaseUser, isAdmin, openAuthModal } = useAuth();

  const [reviews, setReviews] = useState<UserReview[]>([]);
  const [votes, setVotes] = useState<ReviewVote[]>([]);
  const [replies, setReplies] = useState<ReviewReply[]>([]);
  const [reportedReviewIds, setReportedReviewIds] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [sortBy, setSortBy] = useState<ReviewSortOption>('top');

  // Write / edit review form state
  const [selectedRating, setSelectedRating] = useState<number>(8);
  const [hoverRating, setHoverRating] = useState<number | null>(null);
  const [commentText, setCommentText] = useState<string>('');
  const [isEditingExisting, setIsEditingExisting] = useState<boolean>(false);
  const [submittingReview, setSubmittingReview] = useState<boolean>(false);
  const [confirmDeleteOwn, setConfirmDeleteOwn] = useState<boolean>(false);
  const [deletingOwn, setDeletingOwn] = useState<boolean>(false);

  // Per-card interactive states
  const [busyVoteId, setBusyVoteId] = useState<string | null>(null);
  const [expandedReplyIds, setExpandedReplyIds] = useState<Record<string, boolean>>({});
  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({});
  const [submittingReplyId, setSubmittingReplyId] = useState<string | null>(null);

  const [reportingReviewId, setReportingReviewId] = useState<string | null>(null);
  const [reportReason, setReportReason] = useState<ReviewReportReason>('spoilers');
  const [reportDetails, setReportDetails] = useState<string>('');
  const [submittingReport, setSubmittingReport] = useState<boolean>(false);

  const [feedbackNotice, setFeedbackNotice] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  const movieKey = useMemo(() => sanitizeContentKey(movie.id), [movie.id]);
  const contentTypeLabel = useMemo(() => {
    const type = resolveReviewContentType(movie);
    if (type === 'web_series') return 'Web Series';
    if (type === 'tv') return 'TV Series';
    return 'Movie';
  }, [movie]);

  useEffect(() => {
    setLoading(true);
    setLoadError(null);
    setFeedbackNotice(null);
    setIsEditingExisting(false);
    setConfirmDeleteOwn(false);
    setReportingReviewId(null);
    setExpandedReplyIds({});

    let gotReviews = false;
    const unsub = subscribeToTitleReviewsBundle(movie.id, user?.id, {
      onReviews: (list) => {
        gotReviews = true;
        setReviews(list);
        setLoading(false);
      },
      onVotes: (list) => {
        setVotes(list);
      },
      onReplies: (list) => {
        setReplies(list);
      },
      onOwnReports: (ids) => {
        setReportedReviewIds(ids);
      },
      onError: (message) => {
        if (!gotReviews) setLoading(false);
        setLoadError(message);
      }
    });

    return () => {
      unsub();
    };
  }, [movie.id, user?.id]);

  const stats = useMemo(() => computeCommunityRatingStats(reviews, votes), [reviews, votes]);

  useEffect(() => {
    onStatsUpdate?.(stats);
  }, [stats, onStatsUpdate]);

  const enrichedReviews = useMemo(
    () => buildEnrichedReviews(reviews, votes, replies, user?.id, reportedReviewIds),
    [reviews, votes, replies, user?.id, reportedReviewIds]
  );

  const sortedReviews = useMemo(
    () => sortEnrichedReviews(enrichedReviews, sortBy),
    [enrichedReviews, sortBy]
  );

  const ownEnrichedReview = useMemo(() => {
    if (!user) return null;
    const targetId = buildReviewId(movieKey, user.id);
    return (
      enrichedReviews.find(
        (entry) => entry.review.id === targetId || entry.review.userId === user.id
      ) || null
    );
  }, [enrichedReviews, movieKey, user]);

  const startEditingOwnReview = () => {
    if (!ownEnrichedReview) return;
    setSelectedRating(ownEnrichedReview.review.rating);
    setCommentText(ownEnrichedReview.review.comment);
    setIsEditingExisting(true);
    setConfirmDeleteOwn(false);
    setFeedbackNotice(null);
  };

  const cancelEditingOwnReview = () => {
    setIsEditingExisting(false);
    setHoverRating(null);
  };

  const handleSubmitReview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !firebaseUser) {
      openAuthModal();
      return;
    }

    const cleanComment = commentText.trim();
    if (!cleanComment) {
      setFeedbackNotice({
        type: 'error',
        text: 'Please write a short review before submitting.'
      });
      return;
    }

    setFeedbackNotice(null);
    setSubmittingReview(true);
    try {
      const result = await submitOrUpdateUserReview({
        movie,
        userId: user.id,
        userName: user.name,
        userAvatar: firebaseUser.photoURL || user.avatar || '',
        emailVerified: Boolean(firebaseUser.emailVerified),
        rating: selectedRating,
        comment: cleanComment
      });
      setIsEditingExisting(false);
      if (!result.created) {
        setFeedbackNotice({ type: 'success', text: 'Your review has been updated.' });
      } else {
        setFeedbackNotice({ type: 'success', text: 'Thank you! Your review is now live.' });
        setCommentText('');
      }
    } catch (err: any) {
      setFeedbackNotice({
        type: 'error',
        text: err?.message || 'Unable to save your review right now.'
      });
    } finally {
      setSubmittingReview(false);
    }
  };

  const handleDeleteOwnReview = async () => {
    if (!ownEnrichedReview) return;
    setDeletingOwn(true);
    setFeedbackNotice(null);
    try {
      await deleteOwnReview(ownEnrichedReview.review.id);
      setConfirmDeleteOwn(false);
      setIsEditingExisting(false);
      setCommentText('');
      setSelectedRating(8);
      setFeedbackNotice({ type: 'success', text: 'Your review was deleted.' });
    } catch (err: any) {
      setFeedbackNotice({
        type: 'error',
        text: err?.message || 'Unable to delete your review right now.'
      });
    } finally {
      setDeletingOwn(false);
    }
  };

  const handleVote = async (review: UserReview, vote: ReviewVoteType) => {
    if (!user || !firebaseUser) {
      openAuthModal();
      return;
    }
    if (review.userId === user.id || busyVoteId === review.id) return;

    setBusyVoteId(review.id);
    setFeedbackNotice(null);
    try {
      await castReviewVote({
        reviewId: review.id,
        reviewAuthorUid: review.userId,
        movieId: movie.id,
        userId: user.id,
        vote
      });
    } catch (err: any) {
      setFeedbackNotice({
        type: 'error',
        text: err?.message || 'Could not record your vote.'
      });
    } finally {
      setBusyVoteId(null);
    }
  };

  const handleSubmitReply = async (e: React.FormEvent, reviewId: string) => {
    e.preventDefault();
    if (!user || !firebaseUser) {
      openAuthModal();
      return;
    }
    const text = (replyDrafts[reviewId] || '').trim();
    if (!text || submittingReplyId) return;

    setSubmittingReplyId(reviewId);
    setFeedbackNotice(null);
    try {
      await submitReviewReply({
        reviewId,
        movieId: movie.id,
        userId: user.id,
        userName: user.name,
        userAvatar: firebaseUser.photoURL || user.avatar || '',
        emailVerified: Boolean(firebaseUser.emailVerified),
        text
      });
      setReplyDrafts((prev) => ({ ...prev, [reviewId]: '' }));
    } catch (err: any) {
      setFeedbackNotice({
        type: 'error',
        text: err?.message || 'Unable to post reply right now.'
      });
    } finally {
      setSubmittingReplyId(null);
    }
  };

  const handleDeleteReply = async (replyId: string, replyAuthorUid: string) => {
    if (!user || (!isAdmin && user.id !== replyAuthorUid)) return;
    try {
      await deleteReviewReply(replyId);
    } catch (err: any) {
      setFeedbackNotice({
        type: 'error',
        text: err?.message || 'Unable to delete reply right now.'
      });
    }
  };

  const handleSubmitReport = async (e: React.FormEvent, review: UserReview) => {
    e.preventDefault();
    if (!user || !firebaseUser) {
      openAuthModal();
      return;
    }
    if (review.userId === user.id || submittingReport) return;

    setSubmittingReport(true);
    setFeedbackNotice(null);
    try {
      await submitReviewReport({
        review,
        reporterUid: user.id,
        reporterName: user.name,
        reason: reportReason,
        details: reportDetails
      });
      setReportingReviewId(null);
      setReportDetails('');
      setFeedbackNotice({
        type: 'success',
        text: 'Report submitted to moderators. Thank you for keeping CINEVERSE safe.'
      });
    } catch (err: any) {
      setFeedbackNotice({
        type: 'error',
        text: err?.message || 'Unable to submit report right now.'
      });
    } finally {
      setSubmittingReport(false);
    }
  };

  const activeRatingPreview = hoverRating ?? selectedRating;

  return (
    <div className="flex flex-col gap-6">
      {/* Community Rating Overview & Breakdown */}
      <section
        aria-label="Community Rating Summary"
        className="relative overflow-hidden rounded-2xl bg-[#141017]/90 backdrop-blur-xl border border-purple-500/30 p-5 sm:p-7 shadow-[0_20px_50px_-16px_rgba(0,0,0,0.9),0_0_38px_-14px_rgba(139,92,246,0.42)]"
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-24 -right-24 w-64 h-64 rounded-full bg-purple-600/15 blur-3xl"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-24 -left-24 w-64 h-64 rounded-full bg-indigo-600/10 blur-3xl"
        />

        <div className="relative z-10 grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
          {/* Primary Score & Star Average */}
          <div className="lg:col-span-4 flex flex-col gap-2.5 border-b lg:border-b-0 lg:border-r border-white/10 pb-5 lg:pb-0 lg:pr-6">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-bold uppercase tracking-[0.18em] text-purple-300">
                Community Rating
              </span>
              <span className="text-[11px] font-semibold text-[#B8B4BC]">
                {contentTypeLabel}
              </span>
            </div>

            <div className="flex items-baseline gap-2.5">
              <span className="text-4xl sm:text-5xl font-extrabold text-white font-mono tabular-nums tracking-tight">
                {stats.totalRatings > 0 ? stats.communityRatingOutOf10.toFixed(1) : '0.0'}
              </span>
              <span className="text-base font-bold text-[#B8B4BC] font-mono">/ 10</span>
            </div>

            <div className="flex items-center gap-2 flex-wrap">
              <div className="flex items-center gap-1" aria-label={`Average ${stats.averageStarsOutOf5} out of 5 stars`}>
                {[1, 2, 3, 4, 5].map((starIdx) => {
                  const filled = stats.averageStarsOutOf5 >= starIdx - 0.25;
                  return (
                    <Star
                      key={starIdx}
                      className={`w-4 h-4 ${
                        filled
                          ? 'text-amber-400 fill-amber-400 drop-shadow-[0_0_6px_rgba(251,191,36,0.45)]'
                          : 'text-white/20'
                      }`}
                    />
                  );
                })}
              </div>
              <span className="text-xs font-bold text-amber-300 font-mono tabular-nums">
                {stats.averageStarsOutOf5.toFixed(1)} / 5.0
              </span>
            </div>

            <div className="text-xs text-[#B8B4BC] font-mono tabular-nums pt-0.5">
              {stats.totalRatings} {stats.totalRatings === 1 ? 'rating' : 'ratings'} ·{' '}
              {stats.totalReviews} {stats.totalReviews === 1 ? 'review' : 'reviews'}
            </div>
          </div>

          {/* 5 to 1 Star Distribution */}
          <div className="lg:col-span-5 flex flex-col gap-2">
            <div className="text-[11px] font-bold uppercase tracking-[0.16em] text-[#B8B4BC] mb-0.5">
              Rating Distribution
            </div>
            {stats.distribution.map((bucket) => (
              <div key={bucket.stars} className="flex items-center gap-2.5 text-xs">
                <div className="w-12 flex items-center gap-1 shrink-0 text-white font-semibold font-mono tabular-nums">
                  <span>{bucket.stars}</span>
                  <Star className="w-3.5 h-3.5 text-amber-400 fill-amber-400" />
                </div>
                <div className="flex-1 h-2.5 rounded-full bg-white/10 overflow-hidden border border-white/5">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-purple-500 via-violet-400 to-amber-400 transition-all duration-500"
                    style={{ width: `${bucket.percentage}%` }}
                  />
                </div>
                <div className="w-16 text-right text-[11px] text-[#B8B4BC] font-mono tabular-nums shrink-0">
                  {bucket.count} ({bucket.percentage}%)
                </div>
              </div>
            ))}
          </div>

          {/* Helpful vs Dislike Ratio */}
          <div className="lg:col-span-3 flex flex-col gap-3 border-t lg:border-t-0 lg:border-l border-white/10 pt-5 lg:pt-0 lg:pl-6">
            <div className="text-[11px] font-bold uppercase tracking-[0.16em] text-[#B8B4BC]">
              Review Helpfulness
            </div>

            <div className="flex items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-1.5 text-emerald-300 font-bold font-mono tabular-nums">
                <ThumbsUp className="w-3.5 h-3.5" />
                <span>{stats.helpfulPercentage}% Like</span>
              </div>
              <div className="flex items-center gap-1.5 text-slate-300 font-bold font-mono tabular-nums">
                <ThumbsDown className="w-3.5 h-3.5" />
                <span>{stats.dislikePercentage}% Dislike</span>
              </div>
            </div>

            <div className="h-2.5 rounded-full bg-white/10 overflow-hidden flex border border-white/5">
              {stats.totalVotes > 0 && (
                <>
                  <div
                    className="h-full bg-emerald-400 transition-all duration-500"
                    style={{ width: `${stats.helpfulPercentage}%` }}
                  />
                  <div
                    className="h-full bg-slate-500 transition-all duration-500"
                    style={{ width: `${stats.dislikePercentage}%` }}
                  />
                </>
              )}
            </div>

            <p className="text-[11px] text-[#B8B4BC] font-mono tabular-nums">
              {stats.totalVotes > 0
                ? `${stats.helpfulVotes} helpful · ${stats.notHelpfulVotes} not helpful`
                : 'No helpfulness votes cast yet'}
            </p>
          </div>
        </div>
      </section>

      {/* Feedback & Load Error Banners */}
      {feedbackNotice && (
        <div
          className={`p-3.5 rounded-xl border text-xs flex items-center justify-between gap-3 ${
            feedbackNotice.type === 'success'
              ? 'bg-emerald-500/15 border-emerald-500/35 text-emerald-200'
              : 'bg-red-600/15 border-red-500/35 text-red-200'
          }`}
        >
          <div className="flex items-center gap-2">
            {feedbackNotice.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 shrink-0" />
            ) : (
              <AlertCircle className="w-4 h-4 shrink-0" />
            )}
            <span>{feedbackNotice.text}</span>
          </div>
          <button
            type="button"
            onClick={() => setFeedbackNotice(null)}
            aria-label="Dismiss message"
            className="p-1 rounded-lg hover:bg-white/10"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {loadError && (
        <div className="p-3.5 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-200 text-xs flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>Unable to sync live reviews right now ({loadError}).</span>
        </div>
      )}

      {/* Write / Manage Your Review Panel */}
      <section
        aria-label="Write a Review"
        className="rounded-2xl bg-[#19151B]/90 backdrop-blur-xl border border-purple-500/25 p-5 sm:p-6 shadow-[0_12px_32px_-12px_rgba(0,0,0,0.8)]"
      >
        {!user ? (
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex flex-col gap-1">
              <h3 className="text-base font-bold text-white flex items-center gap-2">
                <Star className="w-4 h-4 text-amber-400 fill-amber-400" />
                <span>Rate &amp; Review {movie.title}</span>
              </h3>
              <p className="text-xs text-[#B8B4BC]">
                Sign in with your CINEVERSE account to submit a rating (1–10) and share your review.
              </p>
            </div>
            <button
              type="button"
              onClick={openAuthModal}
              className="cv-liquid-active px-5 py-2.5 rounded-xl text-white text-xs font-bold min-h-[44px] shrink-0 transition-transform hover:scale-[1.02]"
            >
              Sign In to Write a Review
            </button>
          </div>
        ) : ownEnrichedReview && !isEditingExisting ? (
          <div className="flex flex-col gap-4">
            <div className="flex items-start sm:items-center justify-between gap-3 flex-wrap">
              <div className="flex items-center gap-3">
                <AvatarBadge
                  src={ownEnrichedReview.review.userAvatar}
                  name={ownEnrichedReview.review.userName}
                />
                <div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-sm font-bold text-white">Your Review</span>
                    <span className="text-xs font-bold text-amber-300 font-mono tabular-nums inline-flex items-center gap-1">
                      <Star className="w-3.5 h-3.5 text-amber-400 fill-amber-400" />
                      {ownEnrichedReview.review.rating}/10
                    </span>
                  </div>
                  <p className="text-[11px] text-[#B8B4BC]">
                    Posted {formatReviewDate(ownEnrichedReview.review.createdAt)} · One review per user per title
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 flex-wrap">
                <button
                  type="button"
                  onClick={startEditingOwnReview}
                  className="cine-btn-secondary px-4 py-2 rounded-xl text-xs font-semibold flex items-center gap-1.5 min-h-[40px]"
                >
                  <Edit3 className="w-3.5 h-3.5 text-purple-300" />
                  <span>Edit Review</span>
                </button>

                {!confirmDeleteOwn ? (
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteOwn(true)}
                    className="px-4 py-2 rounded-xl bg-white/5 hover:bg-red-600/20 border border-white/10 hover:border-red-500/40 text-[#B8B4BC] hover:text-red-200 text-xs font-semibold flex items-center gap-1.5 min-h-[40px] transition-colors"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Delete</span>
                  </button>
                ) : (
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={deletingOwn}
                      onClick={handleDeleteOwnReview}
                      className="px-3.5 py-2 rounded-xl bg-red-600 hover:bg-red-500 text-white text-xs font-bold min-h-[40px] disabled:opacity-50"
                    >
                      {deletingOwn ? 'Deleting...' : 'Confirm Delete'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteOwn(false)}
                      className="px-3 py-2 rounded-xl bg-white/5 hover:bg-white/10 text-xs text-[#B8B4BC] min-h-[40px]"
                    >
                      Cancel
                    </button>
                  </div>
                )}
              </div>
            </div>

            <p className="text-xs sm:text-sm text-[#B8B4BC] bg-black/25 border border-white/10 rounded-xl p-3.5 leading-relaxed whitespace-pre-line">
              {ownEnrichedReview.review.comment}
            </p>
          </div>
        ) : (
          <form onSubmit={handleSubmitReview} className="flex flex-col gap-4">
            <div className="flex items-center justify-between gap-3 flex-wrap">
              <div>
                <h3 className="text-base font-bold text-white flex items-center gap-2">
                  <Star className="w-4 h-4 text-amber-400 fill-amber-400" />
                  <span>
                    {isEditingExisting ? `Update Your Review for ${movie.title}` : `Write a Review`}
                  </span>
                </h3>
                <p className="text-xs text-[#B8B4BC] mt-0.5">
                  Select your score from 1 to 10 and share what stood out to you.
                </p>
              </div>
              {isEditingExisting && (
                <button
                  type="button"
                  onClick={cancelEditingOwnReview}
                  className="px-3.5 py-2 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-semibold text-[#B8B4BC] hover:text-white min-h-[38px]"
                >
                  Cancel Edit
                </button>
              )}
            </div>

            {/* 1 to 10 Interactive Rating Selector */}
            <div className="flex flex-col gap-2">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <span className="text-xs font-semibold text-white">Your Rating (1–10)</span>
                <span className="text-xs font-bold text-amber-300 font-mono tabular-nums flex items-center gap-1.5">
                  <Star className="w-3.5 h-3.5 text-amber-400 fill-amber-400" />
                  <span>
                    {activeRatingPreview} / 10 — {RATING_LABELS[activeRatingPreview]}
                  </span>
                </span>
              </div>

              <div
                role="radiogroup"
                aria-label="Rating out of 10"
                className="grid grid-cols-5 sm:grid-cols-10 gap-1.5 sm:gap-2"
              >
                {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((score) => {
                  const isActive = score <= activeRatingPreview;
                  const isExact = score === selectedRating;
                  return (
                    <button
                      key={score}
                      type="button"
                      role="radio"
                      aria-checked={isExact}
                      aria-label={`Rate ${score} out of 10`}
                      onMouseEnter={() => setHoverRating(score)}
                      onMouseLeave={() => setHoverRating(null)}
                      onClick={() => setSelectedRating(score)}
                      className={`min-h-[42px] rounded-xl border text-xs font-bold font-mono tabular-nums flex items-center justify-center gap-1 transition-all ${
                        isExact
                          ? 'cv-liquid-active text-white scale-[1.03]'
                          : isActive
                          ? 'bg-amber-400/15 border-amber-400/50 text-amber-300'
                          : 'bg-[#09090D]/80 border-white/10 text-[#B8B4BC] hover:border-purple-400/40 hover:text-white'
                      }`}
                    >
                      <span>{score}</span>
                      <Star
                        className={`w-3 h-3 ${
                          isActive ? 'text-amber-400 fill-amber-400' : 'text-white/25'
                        }`}
                      />
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Review Text */}
            <div className="flex flex-col gap-2">
              <label htmlFor={`review-input-${movieKey}`} className="text-xs font-semibold text-white">
                Your Review
              </label>
              <textarea
                id={`review-input-${movieKey}`}
                rows={4}
                maxLength={2000}
                value={commentText}
                onChange={(e) => setCommentText(e.target.value)}
                placeholder={`What did you think of ${movie.title}? Discuss the story, performances, pacing, or direction...`}
                className="w-full rounded-xl bg-[#09090D]/90 border border-white/15 focus:border-purple-400 px-4 py-3 text-xs sm:text-sm text-white placeholder-[#B8B4BC]/50 focus:outline-none resize-y min-h-[104px]"
              />
              <div className="flex items-center justify-between gap-3 flex-wrap pt-1">
                <span className="text-[11px] text-[#B8B4BC] font-mono tabular-nums">
                  {commentText.length} / 2000 characters
                </span>
                <button
                  type="submit"
                  disabled={!commentText.trim() || submittingReview}
                  className="cv-liquid-active px-5 py-2.5 rounded-xl text-white text-xs font-bold flex items-center gap-2 min-h-[44px] disabled:opacity-45 transition-transform hover:scale-[1.02]"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>
                    {submittingReview
                      ? 'Saving...'
                      : isEditingExisting
                      ? 'Update Review'
                      : 'Submit Review'}
                  </span>
                </button>
              </div>
            </div>
          </form>
        )}
      </section>

      {/* Sorting & Reviews Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
        <div className="flex items-center gap-2.5">
          <h3 className="text-base sm:text-lg font-bold text-white">
            User Reviews
          </h3>
          <span className="text-xs font-mono tabular-nums text-[#B8B4BC]">
            ({sortedReviews.length})
          </span>
        </div>

        <div className="flex items-center gap-1.5 bg-[#141017] p-1 rounded-xl border border-white/10 overflow-x-auto max-w-full">
          {SORT_OPTIONS.map((opt) => {
            const active = sortBy === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => setSortBy(opt.id)}
                className={`min-h-[38px] px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-all shrink-0 ${
                  active
                    ? 'cv-liquid-active text-white'
                    : 'text-[#B8B4BC] hover:text-white hover:bg-white/5'
                }`}
              >
                {opt.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* User Reviews List */}
      {loading ? (
        <div className="flex flex-col gap-3">
          {[1, 2].map((idx) => (
            <div
              key={idx}
              className="h-36 rounded-2xl cine-skeleton border border-white/10"
            />
          ))}
        </div>
      ) : sortedReviews.length === 0 ? (
        <div className="p-8 sm:p-10 text-center rounded-2xl bg-[#141017]/70 border border-white/10 flex flex-col items-center gap-2">
          <Star className="w-7 h-7 text-amber-400/70" />
          <div className="text-sm font-bold text-white">No Reviews Yet</div>
          <p className="text-xs text-[#B8B4BC] max-w-md">
            Be the first viewer to rate {movie.title} and share an honest review with the CINEVERSE community.
          </p>
        </div>
      ) : (
        <div className="flex flex-col gap-4">
          {sortedReviews.map((entry) => {
            const {
              review,
              helpfulCount,
              notHelpfulCount,
              currentUserVote,
              replies: reviewReplies,
              reportedByCurrentUser,
              createdAtMs,
              updatedAtMs
            } = entry;

            const isOwnReview = Boolean(user && user.id === review.userId);
            const wasEdited = updatedAtMs - createdAtMs > 5000;
            const repliesExpanded = Boolean(expandedReplyIds[review.id]);
            const isReportingThis = reportingReviewId === review.id;

            return (
              <article
                key={review.id}
                className="rounded-2xl bg-[#19151B]/85 backdrop-blur-lg border border-purple-500/20 hover:border-purple-400/45 p-5 flex flex-col gap-3.5 shadow-[0_12px_30px_-14px_rgba(0,0,0,0.85)] transition-all"
              >
                {/* Review Header */}
                <div className="flex items-start justify-between gap-3 flex-wrap">
                  <div className="flex items-center gap-3 min-w-0">
                    <AvatarBadge src={review.userAvatar} name={review.userName} />
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="text-sm font-bold text-white truncate">
                          {review.userName}
                        </span>
                        {review.userVerified && (
                          <span
                            title="Verified CINEVERSE Reviewer"
                            className="inline-flex items-center gap-1 text-[11px] font-semibold text-sky-300"
                          >
                            <BadgeCheck className="w-3.5 h-3.5 text-sky-400" />
                            <span>Verified</span>
                          </span>
                        )}
                        {isOwnReview && (
                          <span className="text-[11px] font-semibold text-purple-300">
                            · You
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] text-[#B8B4BC] font-mono">
                        {formatReviewDate(review.createdAt)}
                        {wasEdited ? ' · Edited' : ''}
                      </div>
                    </div>
                  </div>

                  {/* Rating Display */}
                  <div className="flex items-center gap-2 bg-[#09090D]/80 border border-amber-400/30 rounded-xl px-3 py-1.5 shrink-0">
                    <Star className="w-4 h-4 text-amber-400 fill-amber-400" />
                    <span className="text-sm font-extrabold text-white font-mono tabular-nums">
                      {review.rating}
                    </span>
                    <span className="text-xs text-[#B8B4BC] font-mono">/ 10</span>
                  </div>
                </div>

                {/* Review Body */}
                <p className="text-xs sm:text-sm text-slate-200 leading-relaxed whitespace-pre-line break-words">
                  {review.comment}
                </p>

                {/* Helpful Voting, Replies & Report Controls */}
                <div className="flex items-center justify-between gap-3 flex-wrap pt-2 border-t border-white/10">
                  <div className="flex items-center gap-2 flex-wrap">
                    <button
                      type="button"
                      disabled={isOwnReview || busyVoteId === review.id}
                      onClick={() => handleVote(review, 'helpful')}
                      title={
                        isOwnReview
                          ? 'You cannot vote on your own review'
                          : 'Mark review as helpful'
                      }
                      className={`min-h-[38px] px-3 py-1.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 border transition-all ${
                        currentUserVote === 'helpful'
                          ? 'bg-emerald-500/20 border-emerald-400/60 text-emerald-200 shadow-[0_0_14px_-4px_rgba(16,185,129,0.5)]'
                          : 'bg-white/5 border-white/10 text-[#B8B4BC] hover:text-white hover:border-purple-400/40'
                      } disabled:opacity-45 disabled:cursor-not-allowed`}
                    >
                      <ThumbsUp className="w-3.5 h-3.5" />
                      <span>Helpful</span>
                      <span className="font-mono tabular-nums text-[11px] opacity-90">
                        ({helpfulCount})
                      </span>
                    </button>

                    <button
                      type="button"
                      disabled={isOwnReview || busyVoteId === review.id}
                      onClick={() => handleVote(review, 'not_helpful')}
                      title={
                        isOwnReview
                          ? 'You cannot vote on your own review'
                          : 'Mark review as not helpful'
                      }
                      className={`min-h-[38px] px-3 py-1.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 border transition-all ${
                        currentUserVote === 'not_helpful'
                          ? 'bg-slate-500/25 border-slate-400/60 text-slate-200 shadow-[0_0_14px_-4px_rgba(148,163,184,0.35)]'
                          : 'bg-white/5 border-white/10 text-[#B8B4BC] hover:text-white hover:border-purple-400/40'
                      } disabled:opacity-45 disabled:cursor-not-allowed`}
                    >
                      <ThumbsDown className="w-3.5 h-3.5" />
                      <span>Dislike</span>
                      <span className="font-mono tabular-nums text-[11px] opacity-90">
                        ({notHelpfulCount})
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() =>
                        setExpandedReplyIds((prev) => ({
                          ...prev,
                          [review.id]: !prev[review.id]
                        }))
                      }
                      className={`min-h-[38px] px-3 py-1.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 border transition-all ${
                        repliesExpanded
                          ? 'bg-purple-500/20 border-purple-400/50 text-purple-200'
                          : 'bg-white/5 border-white/10 text-[#B8B4BC] hover:text-white hover:border-purple-400/40'
                      }`}
                    >
                      <MessageSquare className="w-3.5 h-3.5" />
                      <span>Reply</span>
                      <span className="font-mono tabular-nums text-[11px]">
                        ({reviewReplies.length})
                      </span>
                    </button>
                  </div>

                  <div className="flex items-center gap-2">
                    {isOwnReview ? (
                      <button
                        type="button"
                        onClick={startEditingOwnReview}
                        className="min-h-[38px] px-3 py-1.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-semibold text-purple-200 flex items-center gap-1.5"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                        <span>Edit</span>
                      </button>
                    ) : reportedByCurrentUser ? (
                      <span className="text-[11px] font-semibold text-amber-300 flex items-center gap-1 px-2">
                        <Flag className="w-3.5 h-3.5" />
                        <span>Reported</span>
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => {
                          if (!user) {
                            openAuthModal();
                            return;
                          }
                          setReportingReviewId(isReportingThis ? null : review.id);
                          setReportReason('spoilers');
                          setReportDetails('');
                        }}
                        className="min-h-[38px] px-3 py-1.5 rounded-xl bg-white/5 hover:bg-amber-500/15 border border-white/10 hover:border-amber-500/40 text-xs font-semibold text-[#B8B4BC] hover:text-amber-200 flex items-center gap-1.5 transition-colors"
                      >
                        <Flag className="w-3.5 h-3.5" />
                        <span>Report</span>
                      </button>
                    )}
                  </div>
                </div>

                {/* Inline Report Form */}
                {isReportingThis && !isOwnReview && (
                  <form
                    onSubmit={(e) => handleSubmitReport(e, review)}
                    className="p-4 rounded-xl bg-[#09090D]/90 border border-amber-500/35 flex flex-col gap-3"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-amber-200 flex items-center gap-1.5">
                        <Flag className="w-3.5 h-3.5" />
                        <span>Report Review to Moderators</span>
                      </span>
                      <button
                        type="button"
                        onClick={() => setReportingReviewId(null)}
                        className="text-xs text-[#B8B4BC] hover:text-white"
                      >
                        Cancel
                      </button>
                    </div>

                    <div className="flex flex-wrap gap-1.5">
                      {REPORT_REASONS.map((r) => (
                        <button
                          key={r.id}
                          type="button"
                          onClick={() => setReportReason(r.id)}
                          className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors ${
                            reportReason === r.id
                              ? 'bg-amber-500/25 border-amber-400 text-amber-100'
                              : 'bg-white/5 border-white/10 text-[#B8B4BC] hover:text-white'
                          }`}
                        >
                          {r.label}
                        </button>
                      ))}
                    </div>

                    <input
                      type="text"
                      maxLength={500}
                      value={reportDetails}
                      onChange={(e) => setReportDetails(e.target.value)}
                      placeholder="Optional context for moderators..."
                      className="w-full rounded-xl bg-[#141017] border border-white/15 px-3 py-2 text-xs text-white placeholder-[#B8B4BC]/50 focus:outline-none focus:border-amber-400"
                    />

                    <div className="flex justify-end">
                      <button
                        type="submit"
                        disabled={submittingReport}
                        className="px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-black font-bold text-xs min-h-[38px] disabled:opacity-50"
                      >
                        {submittingReport ? 'Submitting...' : 'Submit Report'}
                      </button>
                    </div>
                  </form>
                )}

                {/* Inline Replies Thread */}
                {repliesExpanded && (
                  <div className="pl-3 sm:pl-5 border-l border-purple-500/30 flex flex-col gap-3 pt-1">
                    {reviewReplies.length === 0 ? (
                      <p className="text-xs text-[#B8B4BC]">
                        No replies yet. Start a discussion about this review.
                      </p>
                    ) : (
                      reviewReplies.map((rep) => {
                        const canDeleteReply = Boolean(
                          user && (isAdmin || user.id === rep.userId)
                        );
                        return (
                          <div
                            key={rep.id}
                            className="p-3 rounded-xl bg-[#09090D]/75 border border-white/10 flex items-start justify-between gap-3"
                          >
                            <div className="flex items-start gap-2.5 min-w-0">
                              <AvatarBadge
                                src={rep.userAvatar}
                                name={rep.userName}
                                size="sm"
                              />
                              <div className="min-w-0">
                                <div className="flex items-center gap-1.5 flex-wrap">
                                  <span className="text-xs font-bold text-white">
                                    {rep.userName}
                                  </span>
                                  {rep.userVerified && (
                                    <BadgeCheck className="w-3.5 h-3.5 text-sky-400" />
                                  )}
                                  <span className="text-[10px] text-[#B8B4BC] font-mono">
                                    {formatReviewDate(rep.createdAt)}
                                  </span>
                                </div>
                                <p className="text-xs text-slate-200 leading-relaxed mt-1 break-words">
                                  {rep.text}
                                </p>
                              </div>
                            </div>
                            {canDeleteReply && (
                              <button
                                type="button"
                                onClick={() => handleDeleteReply(rep.id, rep.userId)}
                                title="Delete reply"
                                className="p-1.5 rounded-lg bg-white/5 hover:bg-red-600/20 text-[#B8B4BC] hover:text-red-300 shrink-0"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        );
                      })
                    )}

                    {user ? (
                      <form
                        onSubmit={(e) => handleSubmitReply(e, review.id)}
                        className="flex items-center gap-2"
                      >
                        <input
                          type="text"
                          maxLength={500}
                          value={replyDrafts[review.id] || ''}
                          onChange={(e) =>
                            setReplyDrafts((prev) => ({
                              ...prev,
                              [review.id]: e.target.value
                            }))
                          }
                          placeholder="Write a reply..."
                          className="flex-1 min-h-[40px] rounded-xl bg-[#09090D]/90 border border-white/15 focus:border-purple-400 px-3.5 py-2 text-xs text-white placeholder-[#B8B4BC]/50 focus:outline-none"
                        />
                        <button
                          type="submit"
                          disabled={
                            !(replyDrafts[review.id] || '').trim() ||
                            submittingReplyId === review.id
                          }
                          className="cv-liquid-active px-4 py-2 rounded-xl text-xs font-bold text-white min-h-[40px] shrink-0 disabled:opacity-45 flex items-center gap-1.5"
                        >
                          <Send className="w-3.5 h-3.5" />
                          <span>
                            {submittingReplyId === review.id ? 'Posting...' : 'Reply'}
                          </span>
                        </button>
                      </form>
                    ) : (
                      <div className="flex items-center justify-between gap-2 text-xs text-[#B8B4BC]">
                        <span>Sign in to reply to this review.</span>
                        <button
                          type="button"
                          onClick={openAuthModal}
                          className="px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/15 text-white font-semibold text-xs"
                        >
                          Sign In
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
};
