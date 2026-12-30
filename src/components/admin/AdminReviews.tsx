import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  BadgeCheck,
  CheckCircle2,
  Eye,
  EyeOff,
  Flag,
  RefreshCw,
  Search,
  Star,
  ThumbsDown,
  ThumbsUp,
  Trash2,
  X
} from 'lucide-react';
import { MovieItem } from '../../types/movie';
import {
  ReviewContentType,
  ReviewReport,
  ReviewVote,
  UserReview
} from '../../types/review';
import {
  adminRemoveReviewAndResolveReports,
  fetchAllReviewsForAdmin,
  formatReviewDate,
  moderateReviewStatus,
  updateReviewReportStatus
} from '../../services/reviewService';

interface AdminReviewsProps {
  movies: MovieItem[];
}

type AdminReviewsView = 'all' | 'reported' | 'hidden';
type FormatFilter = 'all' | ReviewContentType;

const FORMAT_LABELS: Record<ReviewContentType, string> = {
  movie: 'Movie',
  tv: 'TV Series',
  web_series: 'Web Series'
};

export const AdminReviews: React.FC<AdminReviewsProps> = ({ movies }) => {
  const [reviews, setReviews] = useState<UserReview[]>([]);
  const [reports, setReports] = useState<ReviewReport[]>([]);
  const [votes, setVotes] = useState<ReviewVote[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [viewMode, setViewMode] = useState<AdminReviewsView>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [formatFilter, setFormatFilter] = useState<FormatFilter>('all');
  const [selectedTitleFilter, setSelectedTitleFilter] = useState<string>('all');

  const [busyId, setBusyId] = useState<string | null>(null);
  const [confirmDeleteReviewId, setConfirmDeleteReviewId] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const bundle = await fetchAllReviewsForAdmin();
      setReviews(bundle.reviews);
      setReports(bundle.reports);
      setVotes(bundle.votes);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Unable to load community reviews from Firestore.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const votesByReview = useMemo(() => {
    const map = new Map<string, { helpful: number; notHelpful: number }>();
    for (const v of votes) {
      const entry = map.get(v.reviewId) || { helpful: 0, notHelpful: 0 };
      if (v.vote === 'helpful') entry.helpful += 1;
      else if (v.vote === 'not_helpful') entry.notHelpful += 1;
      map.set(v.reviewId, entry);
    }
    return map;
  }, [votes]);

  const pendingReportsByReview = useMemo(() => {
    const map = new Map<string, ReviewReport[]>();
    for (const r of reports) {
      if (r.status === 'pending') {
        const list = map.get(r.reviewId) || [];
        list.push(r);
        map.set(r.reviewId, list);
      }
    }
    return map;
  }, [reports]);

  const stats = useMemo(() => {
    const active = reviews.filter((r) => r.status === 'active');
    const hidden = reviews.filter((r) => r.status === 'hidden');
    const pendingReports = reports.filter((r) => r.status === 'pending');
    const avg =
      active.length > 0
        ? (active.reduce((sum, r) => sum + (Number(r.rating) || 0), 0) / active.length).toFixed(1)
        : '—';
    return {
      total: reviews.length,
      activeCount: active.length,
      hiddenCount: hidden.length,
      pendingReportsCount: pendingReports.length,
      avgRating: avg
    };
  }, [reviews, reports]);

  const titleFilterOptions = useMemo(() => {
    const map = new Map<string, string>();
    movies.forEach((m) => map.set(m.id, m.title));
    reviews.forEach((r) => {
      if (!map.has(r.movieId)) map.set(r.movieId, r.contentTitle);
    });
    return Array.from(map.entries())
      .map(([id, title]) => ({ id, title }))
      .sort((a, b) => a.title.localeCompare(b.title));
  }, [movies, reviews]);

  const filteredReviews = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return reviews.filter((rev) => {
      if (viewMode === 'hidden' && rev.status !== 'hidden') return false;
      if (formatFilter !== 'all' && rev.contentType !== formatFilter) return false;
      if (selectedTitleFilter !== 'all' && rev.movieId !== selectedTitleFilter) return false;
      if (q) {
        const hay = `${rev.contentTitle} ${rev.userName} ${rev.comment}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [reviews, viewMode, formatFilter, selectedTitleFilter, searchQuery]);

  const filteredReports = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return [...reports]
      .sort((a, b) => {
        if (a.status === 'pending' && b.status !== 'pending') return -1;
        if (a.status !== 'pending' && b.status === 'pending') return 1;
        return 0;
      })
      .filter((rep) => {
        if (selectedTitleFilter !== 'all' && rep.movieId !== selectedTitleFilter) return false;
        if (q) {
          const hay =
            `${rep.contentTitle} ${rep.reviewAuthorName} ${rep.reporterName} ${rep.reason} ${rep.reviewExcerpt} ${rep.details || ''}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      });
  }, [reports, selectedTitleFilter, searchQuery]);

  const handleToggleVisibility = async (review: UserReview) => {
    if (busyId) return;
    const nextStatus = review.status === 'active' ? 'hidden' : 'active';
    setBusyId(review.id);
    setErrorMsg(null);
    try {
      await moderateReviewStatus(review.id, nextStatus);
      setReviews((prev) =>
        prev.map((r) => (r.id === review.id ? { ...r, status: nextStatus } : r))
      );
      setNotice(
        nextStatus === 'hidden'
          ? `Review by ${review.userName} hidden from public display.`
          : `Review by ${review.userName} restored.`
      );
    } catch (err: any) {
      setErrorMsg(err?.message || 'Unable to update review status.');
    } finally {
      setBusyId(null);
    }
  };

  const handleRemoveReview = async (reviewId: string) => {
    if (busyId) return;
    setBusyId(reviewId);
    setErrorMsg(null);
    try {
      await adminRemoveReviewAndResolveReports(reviewId);
      setReviews((prev) => prev.filter((r) => r.id !== reviewId));
      setReports((prev) =>
        prev.map((rep) =>
          rep.reviewId === reviewId ? { ...rep, status: 'removed' } : rep
        )
      );
      setConfirmDeleteReviewId(null);
      setNotice('Review permanently removed and associated reports marked resolved.');
    } catch (err: any) {
      setErrorMsg(err?.message || 'Unable to delete review.');
    } finally {
      setBusyId(null);
    }
  };

  const handleReportStatus = async (
    report: ReviewReport,
    status: 'reviewed' | 'dismissed'
  ) => {
    if (busyId) return;
    setBusyId(report.id);
    setErrorMsg(null);
    try {
      await updateReviewReportStatus(report.id, status);
      setReports((prev) =>
        prev.map((r) => (r.id === report.id ? { ...r, status } : r))
      );
      setNotice(`Report marked as ${status}.`);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Unable to update report status.');
    } finally {
      setBusyId(null);
    }
  };

  const handleHideFromReport = async (report: ReviewReport) => {
    if (busyId) return;
    setBusyId(report.id);
    setErrorMsg(null);
    try {
      const target = reviews.find((r) => r.id === report.reviewId);
      if (target && target.status !== 'hidden') {
        await moderateReviewStatus(report.reviewId, 'hidden');
        setReviews((prev) =>
          prev.map((r) => (r.id === report.reviewId ? { ...r, status: 'hidden' } : r))
        );
      }
      await updateReviewReportStatus(report.id, 'reviewed');
      setReports((prev) =>
        prev.map((r) => (r.id === report.id ? { ...r, status: 'reviewed' } : r))
      );
      setNotice('Reported review hidden from public view and report resolved.');
    } catch (err: any) {
      setErrorMsg(err?.message || 'Unable to moderate reported review.');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="flex flex-col gap-6 font-inter">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl sm:text-2xl font-bold font-space-grotesk cv-admin-text-main flex items-center gap-2.5">
            <Star className="w-6 h-6 text-amber-400 fill-amber-400" />
            <span>Reviews &amp; Ratings Moderation</span>
          </h2>
          <p className="text-xs cv-admin-text-muted mt-1">
            Monitor community ratings, manage reported reviews, and moderate feedback across Movies, TV Series, and Web Series.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void loadData()}
          disabled={loading}
          className="px-4 py-2.5 rounded-xl cv-admin-btn-secondary text-xs font-bold flex items-center gap-2 min-h-[42px] shrink-0 disabled:opacity-50"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>{loading ? 'Refreshing...' : 'Refresh Reviews'}</span>
        </button>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="p-4 rounded-2xl cv-admin-card flex flex-col gap-1">
          <span className="text-[11px] font-semibold uppercase tracking-wider cv-admin-text-muted">
            Total Reviews
          </span>
          <span className="text-2xl font-bold font-space-grotesk cv-admin-text-main tabular-nums">
            {stats.total}
          </span>
        </div>

        <div className="p-4 rounded-2xl cv-admin-card flex flex-col gap-1">
          <span className="text-[11px] font-semibold uppercase tracking-wider cv-admin-text-muted">
            Avg Community Rating
          </span>
          <span className="text-2xl font-bold font-space-grotesk text-amber-400 tabular-nums flex items-center gap-1.5">
            <Star className="w-5 h-5 text-amber-400 fill-amber-400" />
            <span>{stats.avgRating}</span>
            <span className="text-xs cv-admin-text-muted font-inter">/ 10</span>
          </span>
        </div>

        <div className="p-4 rounded-2xl cv-admin-card flex flex-col gap-1">
          <span className="text-[11px] font-semibold uppercase tracking-wider cv-admin-text-muted">
            Active / Hidden
          </span>
          <span className="text-2xl font-bold font-space-grotesk cv-admin-text-main tabular-nums">
            {stats.activeCount}{' '}
            <span className="text-sm font-semibold cv-admin-text-muted font-inter">
              / {stats.hiddenCount} hidden
            </span>
          </span>
        </div>

        <div
          className={`p-4 rounded-2xl border flex flex-col gap-1 ${
            stats.pendingReportsCount > 0
              ? 'bg-amber-500/10 border-amber-500/40'
              : 'cv-admin-card'
          }`}
        >
          <span className="text-[11px] font-semibold uppercase tracking-wider cv-admin-text-muted">
            Pending Reports
          </span>
          <span
            className={`text-2xl font-bold font-space-grotesk tabular-nums ${
              stats.pendingReportsCount > 0 ? 'text-amber-400' : 'text-emerald-400'
            }`}
          >
            {stats.pendingReportsCount}
          </span>
        </div>
      </div>

      {/* Notices */}
      {notice && (
        <div className="p-3.5 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 text-xs flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{notice}</span>
          </div>
          <button
            type="button"
            onClick={() => setNotice(null)}
            className="p-1 hover:bg-white/10 rounded-lg"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {errorMsg && (
        <div className="p-3.5 rounded-xl bg-red-500/10 border border-red-500/30 text-red-400 text-xs flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* Filter & View Bar */}
      <div className="p-4 rounded-2xl cv-admin-card flex flex-col gap-3">
        <div className="flex items-center justify-between gap-3 flex-wrap">
          <div className="flex items-center gap-1.5 cv-admin-surface p-1 rounded-xl border border-white/10 overflow-x-auto">
            <button
              type="button"
              onClick={() => setViewMode('all')}
              className={`min-h-[38px] px-3.5 py-1.5 rounded-lg text-xs font-bold whitespace-nowrap transition-all ${
                viewMode === 'all'
                  ? 'cv-admin-btn-primary text-white'
                  : 'cv-admin-text-muted hover:cv-admin-text-main'
              }`}
            >
              All Reviews ({reviews.length})
            </button>
            <button
              type="button"
              onClick={() => setViewMode('reported')}
              className={`min-h-[38px] px-3.5 py-1.5 rounded-lg text-xs font-bold whitespace-nowrap transition-all flex items-center gap-1.5 ${
                viewMode === 'reported'
                  ? 'cv-admin-btn-primary text-white'
                  : 'cv-admin-text-muted hover:cv-admin-text-main'
              }`}
            >
              <Flag className="w-3.5 h-3.5" />
              <span>Reported Content ({stats.pendingReportsCount} pending)</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode('hidden')}
              className={`min-h-[38px] px-3.5 py-1.5 rounded-lg text-xs font-bold whitespace-nowrap transition-all ${
                viewMode === 'hidden'
                  ? 'cv-admin-btn-primary text-white'
                  : 'cv-admin-text-muted hover:cv-admin-text-main'
              }`}
            >
              Hidden ({stats.hiddenCount})
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
          <div className="md:col-span-5 relative">
            <Search className="w-4 h-4 cv-admin-text-muted absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search by movie, reviewer, or comment..."
              className="w-full min-h-[42px] pl-10 pr-3.5 rounded-xl cv-admin-input text-xs placeholder:opacity-60"
            />
          </div>

          <div className="md:col-span-3">
            <select
              value={formatFilter}
              onChange={(e) => setFormatFilter(e.target.value as FormatFilter)}
              disabled={viewMode === 'reported'}
              className="w-full min-h-[42px] px-3 rounded-xl cv-admin-input text-xs disabled:opacity-50"
            >
              <option value="all">All Formats</option>
              <option value="movie">Movies Only</option>
              <option value="tv">TV Series Only</option>
              <option value="web_series">Web Series Only</option>
            </select>
          </div>

          <div className="md:col-span-4">
            <select
              value={selectedTitleFilter}
              onChange={(e) => setSelectedTitleFilter(e.target.value)}
              className="w-full min-h-[42px] px-3 rounded-xl cv-admin-input text-xs"
            >
              <option value="all">All Movies &amp; Series</option>
              {titleFilterOptions.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.title}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* Content Area */}
      {loading ? (
        <div className="flex flex-col gap-3">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-28 rounded-2xl cv-admin-card animate-pulse" />
          ))}
        </div>
      ) : viewMode === 'reported' ? (
        filteredReports.length === 0 ? (
          <div className="p-10 text-center rounded-2xl cv-admin-card text-xs cv-admin-text-muted">
            No reported reviews match your current filter.
          </div>
        ) : (
          <div className="flex flex-col gap-3">
            {filteredReports.map((rep) => {
              const linkedReview = reviews.find((r) => r.id === rep.reviewId);
              const confirmRemove = confirmDeleteReviewId === rep.reviewId;
              return (
                <div
                  key={rep.id}
                  className={`p-5 rounded-2xl border flex flex-col gap-3 ${
                    rep.status === 'pending'
                      ? 'bg-amber-500/5 border-amber-500/35'
                      : 'cv-admin-card'
                  }`}
                >
                  <div className="flex items-start justify-between gap-3 flex-wrap">
                    <div className="flex flex-col gap-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-sm font-bold font-space-grotesk cv-admin-text-main">{rep.contentTitle}</span>
                        <span className="text-[11px] font-semibold uppercase tracking-wider text-amber-400">
                          Reason: {rep.reason}
                        </span>
                        <span
                          className={`text-[11px] font-bold uppercase ${
                            rep.status === 'pending'
                              ? 'text-amber-400'
                              : rep.status === 'removed'
                              ? 'text-red-400'
                              : 'text-emerald-400'
                          }`}
                        >
                          · {rep.status}
                        </span>
                      </div>
                      <p className="text-[11px] cv-admin-text-muted">
                        Reported by <strong className="cv-admin-text-main">{rep.reporterName}</strong> · Review by{' '}
                        <strong className="cv-admin-text-main">{rep.reviewAuthorName}</strong> ·{' '}
                        {formatReviewDate(rep.createdAt)}
                      </p>
                    </div>

                    <div className="flex items-center gap-2 flex-wrap">
                      {rep.status === 'pending' && (
                        <>
                          <button
                            type="button"
                            disabled={busyId === rep.id}
                            onClick={() => handleReportStatus(rep, 'dismissed')}
                            className="px-3 py-2 rounded-xl cv-admin-btn-secondary text-xs font-semibold min-h-[38px]"
                          >
                            Dismiss
                          </button>
                          <button
                            type="button"
                            disabled={busyId === rep.id}
                            onClick={() => handleReportStatus(rep, 'reviewed')}
                            className="px-3 py-2 rounded-xl cv-admin-btn-success text-xs font-semibold min-h-[38px]"
                          >
                            Mark Reviewed
                          </button>
                          {linkedReview && linkedReview.status === 'active' && (
                            <button
                              type="button"
                              disabled={busyId === rep.id}
                              onClick={() => handleHideFromReport(rep)}
                              className="px-3 py-2 rounded-xl cv-admin-btn-warning text-xs font-bold min-h-[38px] flex items-center gap-1.5"
                            >
                              <EyeOff className="w-3.5 h-3.5" />
                              <span>Hide Review</span>
                            </button>
                          )}
                        </>
                      )}

                      {linkedReview &&
                        (!confirmRemove ? (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteReviewId(rep.reviewId)}
                            className="px-3 py-2 rounded-xl cv-admin-btn-danger text-xs font-semibold min-h-[38px] flex items-center gap-1.5"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            <span>Remove Review</span>
                          </button>
                        ) : (
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              disabled={busyId === rep.reviewId}
                              onClick={() => handleRemoveReview(rep.reviewId)}
                              className="px-3 py-2 rounded-xl bg-red-600 hover:bg-red-500 text-xs font-bold text-white cv-admin-keep-white min-h-[38px]"
                            >
                              Confirm Delete
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteReviewId(null)}
                              className="px-3 py-2 rounded-xl cv-admin-btn-secondary text-xs min-h-[38px]"
                            >
                              Cancel
                            </button>
                          </div>
                        ))}
                    </div>
                  </div>

                  <div className="p-3 rounded-xl cv-admin-surface border border-white/10 text-xs cv-admin-text-main">
                    &ldquo;{linkedReview?.comment || rep.reviewExcerpt}&rdquo;
                  </div>

                  {rep.details && (
                    <p className="text-xs text-amber-400">
                      Reporter note: {rep.details}
                    </p>
                  )}
                </div>
              );
            })}
          </div>
        )
      ) : filteredReviews.length === 0 ? (
        <div className="p-10 text-center rounded-2xl cv-admin-card text-xs cv-admin-text-muted">
          No reviews match your current filters.
        </div>
      ) : (
        <div className="flex flex-col gap-3">
          {filteredReviews.map((rev) => {
            const voteStats = votesByReview.get(rev.id) || { helpful: 0, notHelpful: 0 };
            const pendingList = pendingReportsByReview.get(rev.id) || [];
            const confirmRemove = confirmDeleteReviewId === rev.id;

            return (
              <div
                key={rev.id}
                className={`p-5 rounded-2xl cv-admin-card flex flex-col gap-3 ${
                  rev.status === 'hidden' ? 'opacity-80' : ''
                }`}
              >
                <div className="flex items-start justify-between gap-4 flex-wrap">
                  <div className="flex flex-col gap-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-sm font-bold font-space-grotesk cv-admin-text-main">
                        {rev.contentTitle}
                      </span>
                      <span className="text-[11px] font-semibold text-[#8B5CF6]">
                        · {FORMAT_LABELS[rev.contentType] || 'Title'}
                      </span>
                      <span
                        className={`text-[11px] font-bold uppercase ${
                          rev.status === 'active' ? 'text-emerald-400' : 'text-amber-400'
                        }`}
                      >
                        · {rev.status}
                      </span>
                      {pendingList.length > 0 && (
                        <span className="text-[11px] font-bold text-red-400 inline-flex items-center gap-1">
                          <Flag className="w-3 h-3" />
                          {pendingList.length} pending {pendingList.length === 1 ? 'report' : 'reports'}
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-2 text-xs cv-admin-text-muted flex-wrap">
                      <span className="font-semibold cv-admin-text-main">{rev.userName}</span>
                      {rev.userVerified && (
                        <BadgeCheck className="w-3.5 h-3.5 text-sky-400" />
                      )}
                      <span>·</span>
                      <span className="inline-flex items-center gap-1 text-amber-400 font-bold font-mono tabular-nums">
                        <Star className="w-3.5 h-3.5 text-amber-400 fill-amber-400" />
                        {rev.rating}/10
                      </span>
                      <span>·</span>
                      <span className="font-mono text-[11px]">
                        {formatReviewDate(rev.createdAt)}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 flex-wrap shrink-0">
                    <button
                      type="button"
                      disabled={busyId === rev.id}
                      onClick={() => handleToggleVisibility(rev)}
                      className="px-3.5 py-2 rounded-xl cv-admin-btn-secondary text-xs font-semibold flex items-center gap-1.5 min-h-[38px] disabled:opacity-50"
                    >
                      {rev.status === 'active' ? (
                        <>
                          <EyeOff className="w-3.5 h-3.5 text-amber-400" />
                          <span>Hide</span>
                        </>
                      ) : (
                        <>
                          <Eye className="w-3.5 h-3.5 text-emerald-400" />
                          <span>Restore</span>
                        </>
                      )}
                    </button>

                    {!confirmRemove ? (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteReviewId(rev.id)}
                        className="px-3.5 py-2 rounded-xl cv-admin-btn-danger text-xs font-semibold flex items-center gap-1.5 min-h-[38px]"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Remove</span>
                      </button>
                    ) : (
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          disabled={busyId === rev.id}
                          onClick={() => handleRemoveReview(rev.id)}
                          className="px-3.5 py-2 rounded-xl bg-red-600 hover:bg-red-500 text-xs font-bold text-white cv-admin-keep-white min-h-[38px] disabled:opacity-50"
                        >
                          {busyId === rev.id ? 'Removing...' : 'Confirm Remove'}
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteReviewId(null)}
                          className="px-3 py-2 rounded-xl cv-admin-btn-secondary text-xs min-h-[38px]"
                        >
                          Cancel
                        </button>
                      </div>
                    )}
                  </div>
                </div>

                <p className="text-xs sm:text-sm cv-admin-text-main cv-admin-surface border border-white/10 rounded-xl p-3.5 leading-relaxed whitespace-pre-line">
                  {rev.comment}
                </p>

                <div className="flex items-center gap-4 text-[11px] cv-admin-text-muted font-mono tabular-nums">
                  <span className="inline-flex items-center gap-1">
                    <ThumbsUp className="w-3.5 h-3.5 text-emerald-400" />
                    {voteStats.helpful} helpful
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <ThumbsDown className="w-3.5 h-3.5 text-red-400" />
                    {voteStats.notHelpful} not helpful
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
