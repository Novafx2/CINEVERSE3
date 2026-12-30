import React, { useMemo, useState } from 'react';
import {
  LayoutGrid,
  Search,
  Trash2,
  Film,
  Tv,
  AlertTriangle,
  Check,
  X,
  Eye,
  Edit3,
  Globe,
  EyeOff,
  Link2,
  ShieldAlert,
  RefreshCw
} from 'lucide-react';
import { MovieItem } from '../../types/movie';

interface AdminCardManagementProps {
  movies: MovieItem[];
  onRemoveMovie: (id: string) => Promise<boolean>;
  onRefreshMovies?: () => void;
  onEditCard?: (movie: MovieItem) => void;
  onPreviewCard?: (movie: MovieItem) => void;
}

export const AdminCardManagement: React.FC<AdminCardManagementProps> = ({
  movies,
  onRemoveMovie,
  onRefreshMovies,
  onEditCard,
  onPreviewCard
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState<'all' | 'movie' | 'tv'>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'published' | 'draft'>('all');
  const [confirmTarget, setConfirmTarget] = useState<MovieItem | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [banner, setBanner] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const filteredCards = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return movies.filter(item => {
      const matchesType = typeFilter === 'all' || item.type === typeFilter;
      const matchesStatus =
        statusFilter === 'all' ||
        (statusFilter === 'published' && (item.status === 'published' || !item.status)) ||
        (statusFilter === 'draft' && item.status === 'draft');
      const matchesSearch =
        !q ||
        item.title.toLowerCase().includes(q) ||
        (item.originalTitle || '').toLowerCase().includes(q) ||
        String(item.releaseYear || '').includes(q) ||
        (item.genres || []).some(g => g.toLowerCase().includes(q)) ||
        item.id.toLowerCase().includes(q);

      return matchesType && matchesStatus && matchesSearch;
    });
  }, [movies, searchQuery, typeFilter, statusFilter]);

  const counts = useMemo(() => {
    const movieCount = movies.filter(m => m.type === 'movie').length;
    const tvCount = movies.filter(m => m.type === 'tv').length;
    return { total: movies.length, movieCount, tvCount };
  }, [movies]);

  const handleConfirmDelete = async () => {
    if (!confirmTarget || isDeleting) return;
    const targetToDelete = confirmTarget;
    setIsDeleting(true);
    setBanner(null);

    try {
      await onRemoveMovie(targetToDelete.id);
      onRefreshMovies?.();
      setConfirmTarget(null);
      setBanner({
        type: 'success',
        text: `Deleted "${targetToDelete.title}" (${targetToDelete.releaseYear || 'N/A'}) from Firestore. Removed from public catalogue and homepage; all other records and media assets preserved.`
      });
    } catch (err: any) {
      let msg = err?.message || 'Permission denied or network error while deleting record.';
      try {
        const parsed = JSON.parse(msg);
        if (parsed?.error) msg = parsed.error;
      } catch {
        // use plain string
      }
      setBanner({
        type: 'error',
        text: `Failed to delete "${targetToDelete.title}": ${msg}`
      });
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <div className="flex flex-col gap-6 font-inter">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold font-space-grotesk cv-admin-text-main tracking-tight flex items-center gap-2.5">
            <LayoutGrid className="w-6 h-6 text-[#8B5CF6]" />
            <span>Movie Card Management</span>
          </h2>
          <p className="text-xs cv-admin-text-muted mt-1">
            Inspect all {counts.total} movie &amp; TV show cards ({counts.movieCount} movies · {counts.tvCount} TV shows). Deleting a card removes only that record from Firestore and updates the homepage immediately.
          </p>
        </div>

        <div className="flex items-center gap-2 text-xs cv-admin-text-main cv-admin-card px-3.5 py-2 rounded-xl shrink-0">
          <ShieldAlert className="w-4 h-4 text-amber-400 shrink-0" />
          <span>Safe single-record deletion · Media files preserved</span>
        </div>
      </div>

      {/* Feedback Banner */}
      {banner && (
        <div
          role="alert"
          className={`p-4 rounded-2xl border text-xs flex items-center justify-between gap-3 ${
            banner.type === 'success'
              ? 'bg-emerald-500/15 border-emerald-500/35 text-emerald-400'
              : 'bg-red-500/15 border-red-500/35 text-red-400'
          }`}
        >
          <div className="flex items-center gap-2.5">
            {banner.type === 'success' ? (
              <Check className="w-4 h-4 text-emerald-400 shrink-0" />
            ) : (
              <AlertTriangle className="w-4 h-4 text-red-400 shrink-0" />
            )}
            <span>{banner.text}</span>
          </div>
          <button
            type="button"
            onClick={() => setBanner(null)}
            className="p-1 rounded-lg hover:bg-white/10 cv-admin-text-muted shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Search & Filters */}
      <div className="p-4 rounded-2xl cv-admin-card flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-4">
        <div className="relative flex-1">
          <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 cv-admin-text-muted" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Filter cards by title, year, genre, or record ID..."
            className="w-full cv-admin-input rounded-xl pl-10 pr-4 py-2.5 text-xs"
          />
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-1.5">
            <span className="text-[11px] cv-admin-text-muted font-semibold">Type:</span>
            {(['all', 'movie', 'tv'] as const).map(t => (
              <button
                key={t}
                type="button"
                onClick={() => setTypeFilter(t)}
                className={`px-3 py-1.5 rounded-xl text-xs font-semibold capitalize transition-colors ${
                  typeFilter === t
                    ? 'cv-admin-btn-primary text-white'
                    : 'cv-admin-btn-secondary'
                }`}
              >
                {t === 'tv' ? 'TV Series' : t === 'movie' ? 'Movies' : 'All'}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-1.5">
            <span className="text-[11px] cv-admin-text-muted font-semibold">Status:</span>
            {(['all', 'published', 'draft'] as const).map(s => (
              <button
                key={s}
                type="button"
                onClick={() => setStatusFilter(s)}
                className={`px-3 py-1.5 rounded-xl text-xs font-semibold capitalize transition-colors ${
                  statusFilter === s
                    ? 'bg-[#6366F1]/20 text-[#8B5CF6] border border-[#8B5CF6]/40'
                    : 'cv-admin-btn-secondary'
                }`}
              >
                {s}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Cards Grid / List */}
      {filteredCards.length === 0 ? (
        <div className="p-14 rounded-3xl cv-admin-card text-center cv-admin-text-muted text-xs">
          No matching movie or TV show cards found.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {filteredCards.map(card => {
            const isDraft = card.status === 'draft';
            const hasStream = Boolean(
              card.hasStreamingSource ||
              card.streamUrl ||
              (card.videoSources && card.videoSources.length > 0)
            );

            return (
              <div
                key={card.id}
                className="p-4 rounded-2xl cv-admin-card hover:border-[#8B5CF6]/40 transition-all flex gap-4 justify-between"
              >
                {/* Poster Thumbnail */}
                <div className="w-20 h-28 rounded-xl overflow-hidden cv-admin-surface border shrink-0 flex items-center justify-center">
                  {card.posterUrl ? (
                    <img
                      src={card.posterUrl}
                      alt={card.title}
                      className="w-full h-full object-cover"
                      referrerPolicy="no-referrer"
                    />
                  ) : (
                    <div className="flex flex-col items-center justify-center gap-1 cv-admin-text-muted p-2 text-center">
                      {card.type === 'tv' ? <Tv className="w-5 h-5" /> : <Film className="w-5 h-5" />}
                      <span className="text-[9px] leading-tight">No Poster</span>
                    </div>
                  )}
                </div>

                {/* Metadata & Actions */}
                <div className="flex-1 min-w-0 flex flex-col justify-between gap-2">
                  <div className="space-y-1.5">
                    <div className="flex items-start justify-between gap-2">
                      <h3 className="text-sm font-bold font-space-grotesk cv-admin-text-main leading-snug line-clamp-2">
                        {card.title}
                      </h3>
                    </div>

                    <div className="flex items-center gap-1.5 flex-wrap text-[11px]">
                      <span className="px-2 py-0.5 rounded-md font-mono font-bold cv-admin-surface border cv-admin-text-main">
                        {card.releaseYear || 'N/A'}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded-md font-bold uppercase flex items-center gap-1 ${
                          card.type === 'tv'
                            ? 'bg-[#8B5CF6]/15 text-[#8B5CF6] border border-[#8B5CF6]/30'
                            : 'bg-[#6366F1]/15 text-[#6366F1] border border-[#6366F1]/30'
                        }`}
                      >
                        {card.type === 'tv' ? <Tv className="w-3 h-3" /> : <Film className="w-3 h-3" />}
                        <span>{card.type === 'tv' ? 'TV Show' : 'Movie'}</span>
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded-md font-semibold flex items-center gap-1 ${
                          isDraft
                            ? 'bg-amber-500/15 text-amber-400 border border-amber-500/30'
                            : 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/30'
                        }`}
                      >
                        {isDraft ? <EyeOff className="w-2.5 h-2.5" /> : <Globe className="w-2.5 h-2.5" />}
                        <span className="capitalize">{card.status || 'published'}</span>
                      </span>
                    </div>

                    <div className="text-[10px] cv-admin-text-muted flex items-center gap-2 flex-wrap font-mono truncate">
                      <span>ID: {card.id}</span>
                      {hasStream && (
                        <span className="text-emerald-400 flex items-center gap-0.5">
                          <Link2 className="w-2.5 h-2.5" />
                          <span>Link Set</span>
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Card Actions Row */}
                  <div className="flex items-center justify-between gap-2 pt-2 border-t border-white/10">
                    <div className="flex items-center gap-1.5">
                      {onPreviewCard && (
                        <button
                          type="button"
                          onClick={() => onPreviewCard(card)}
                          title="Preview Card"
                          className="p-2 rounded-xl cv-admin-btn-secondary"
                        >
                          <Eye className="w-3.5 h-3.5" />
                        </button>
                      )}
                      {onEditCard && (
                        <button
                          type="button"
                          onClick={() => onEditCard(card)}
                          title="Edit Metadata & Watch Link"
                          className="p-2 rounded-xl cv-admin-btn-secondary"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={() => setConfirmTarget(card)}
                      data-testid={`delete-card-${card.id}`}
                      className="px-3.5 py-2 rounded-xl cv-admin-btn-danger font-bold text-xs flex items-center gap-1.5"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Delete</span>
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Confirmation Dialog Showing Selected Movie's Title & Poster */}
      {confirmTarget && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-card-dialog-title"
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-xl flex items-center justify-center p-4 animate-in fade-in duration-150"
        >
          <div className="w-full max-w-md cv-admin-card rounded-3xl p-6 flex flex-col gap-5 shadow-2xl">
            <div className="flex items-center justify-between border-b border-white/10 pb-3">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-red-500/15 border border-red-500/30 text-red-400 flex items-center justify-center">
                  <AlertTriangle className="w-5 h-5" />
                </div>
                <h4 id="delete-card-dialog-title" className="text-base font-bold font-space-grotesk cv-admin-text-main">
                  Confirm Card Deletion
                </h4>
              </div>
              <button
                type="button"
                disabled={isDeleting}
                onClick={() => setConfirmTarget(null)}
                className="p-1.5 rounded-full cv-admin-btn-secondary"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Selected Movie Card Preview (Title + Poster) */}
            <div className="p-4 rounded-2xl cv-admin-surface border flex items-center gap-4">
              <div className="w-16 h-24 rounded-xl overflow-hidden cv-admin-input shrink-0 flex items-center justify-center">
                {confirmTarget.posterUrl ? (
                  <img
                    src={confirmTarget.posterUrl}
                    alt={confirmTarget.title}
                    className="w-full h-full object-cover"
                    referrerPolicy="no-referrer"
                  />
                ) : (
                  <Film className="w-5 h-5 cv-admin-text-muted" />
                )}
              </div>
              <div className="min-w-0 space-y-1">
                <div className="text-sm font-extrabold cv-admin-text-main line-clamp-2">
                  {confirmTarget.title}
                </div>
                <div className="text-xs cv-admin-text-muted font-mono">
                  {confirmTarget.releaseYear || 'N/A'} · {confirmTarget.type === 'tv' ? 'TV Series' : 'Movie'}
                </div>
                <div className="text-[10px] cv-admin-text-muted font-mono truncate opacity-75">
                  Record ID: {confirmTarget.id}
                </div>
              </div>
            </div>

            <p className="text-xs cv-admin-text-muted leading-relaxed">
              This will permanently delete <strong className="cv-admin-text-main">only this selected record</strong> from Firestore and remove its card from the public catalogue and homepage immediately. All other records, watch links, and shared media files will remain untouched.
            </p>

            <div className="grid grid-cols-2 gap-3 pt-1">
              <button
                type="button"
                disabled={isDeleting}
                onClick={() => setConfirmTarget(null)}
                className="py-2.5 rounded-xl cv-admin-btn-secondary font-semibold text-xs"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isDeleting}
                onClick={handleConfirmDelete}
                className="py-2.5 rounded-xl bg-red-600 hover:bg-red-500 disabled:opacity-50 text-white cv-admin-keep-white font-bold text-xs shadow-lg shadow-red-600/30 flex items-center justify-center gap-2 transition-colors"
              >
                {isDeleting ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Trash2 className="w-3.5 h-3.5" />}
                <span>{isDeleting ? 'Deleting...' : 'Delete Card'}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
