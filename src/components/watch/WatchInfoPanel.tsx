import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  Bookmark,
  Check,
  ChevronDown,
  ChevronUp,
  Clapperboard,
  Copy,
  Download,
  ExternalLink,
  Loader2,
  MoreHorizontal,
  Share2,
  ThumbsDown,
  ThumbsUp
} from 'lucide-react';
import { MovieItem, StreamingConfig } from '../../types/movie';
import { useTheme } from '../../context/ThemeContext';
import { useAuth } from '../../context/AuthContext';
import { useMembership } from '../../context/MembershipContext';
import { authorizeDownloadViaServer } from '../../services/membershipService';
import { auth } from '../../lib/firebase';
import {
  subscribeMovieReactions,
  toggleMovieReaction,
  WatchReactionSummary,
  WatchReactionType
} from '../../services/watchSocialService';
import { fetchAuthorizedStreamingConfigResult } from '../../services/streamingService';
import { ResolvedDownloadTarget } from '../../utils/downloadHelper';
import { getGenrePath, getMovieCanonicalPath } from '../../data/seoKeywords';
import { CinverseLogo } from '../CinverseLogo';

function triggerPanelDownload(target: ResolvedDownloadTarget) {
  if (!target.downloadUrl || typeof document === 'undefined') return;
  const link = document.createElement('a');
  link.href = target.downloadUrl;
  if (target.method === 'direct') {
    link.download = target.filename;
  }
  link.target = '_blank';
  link.rel = 'noopener noreferrer';
  link.style.display = 'none';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

interface WatchInfoPanelProps {
  movie: MovieItem;
  seasonIdx?: number;
  episodeIdx?: number;
  uiSubscribed: boolean;
  onToggleUiSubscribe: () => void;
  onNavigatePath: (path: string) => void;
}

function formatCompactCount(count: number): string {
  if (count >= 1_000_000) return `${(count / 1_000_000).toFixed(1).replace(/\.0$/, '')}M`;
  if (count >= 1_000) return `${(count / 1_000).toFixed(1).replace(/\.0$/, '')}K`;
  return String(count);
}

export const WatchInfoPanel: React.FC<WatchInfoPanelProps> = React.memo(({
  movie,
  seasonIdx = 0,
  episodeIdx = 0,
  uiSubscribed,
  onToggleUiSubscribe,
  onNavigatePath
}) => {
  const { theme } = useTheme();
  const isLight = theme === 'light';
  const { user, isAdmin, openAuthModal, isInWatchlist, toggleWatchlist } = useAuth();
  const { isUniversalPremium, membership, openPremiumModal, refreshMembership } = useMembership();
  const [reactions, setReactions] = useState<WatchReactionSummary>({
    likesCount: 0,
    dislikesCount: 0,
    userReaction: null
  });
  const [reactionBusy, setReactionBusy] = useState(false);
  const [reactionError, setReactionError] = useState<string | null>(null);
  const [descriptionExpanded, setDescriptionExpanded] = useState(false);
  const [moreMenuOpen, setMoreMenuOpen] = useState(false);
  const [shareToast, setShareToast] = useState<string | null>(null);
  const [, setStreamingConfig] = useState<StreamingConfig | null>(null);
  const [downloadAuthorizing, setDownloadAuthorizing] = useState<boolean>(false);
  const [downloadNotice, setDownloadNotice] = useState<string | null>(null);
  const moreMenuRef = useRef<HTMLDivElement>(null);

  const hasDownloadEntitlement =
    isAdmin || (Boolean(user) && isUniversalPremium && membership.hasDownloadAccess);

  useEffect(() => {
    setReactionError(null);
    setDescriptionExpanded(false);
    setMoreMenuOpen(false);
    return subscribeMovieReactions(
      movie.id,
      user?.id,
      (summary) => setReactions(summary),
      (msg) => setReactionError(msg)
    );
  }, [movie.id, user?.id]);

  useEffect(() => {
    let mounted = true;
    setDownloadNotice(null);
    fetchAuthorizedStreamingConfigResult(movie)
      .then(({ config }) => {
        if (mounted) {
          setStreamingConfig(config);
        }
      })
      .catch(() => {
        if (mounted) {
          setStreamingConfig(null);
        }
      });
    return () => {
      mounted = false;
    };
  }, [movie]);

  useEffect(() => {
    setDownloadNotice(null);
  }, [seasonIdx, episodeIdx]);

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (moreMenuRef.current && !moreMenuRef.current.contains(e.target as Node)) {
        setMoreMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  const showNotice = (msg: string) => {
    setShareToast(msg);
    setTimeout(() => setShareToast(null), 2600);
  };

  const handleReaction = async (target: WatchReactionType) => {
    if (!user) {
      openAuthModal();
      return;
    }
    if (reactionBusy) return;
    setReactionError(null);
    setReactionBusy(true);
    try {
      await toggleMovieReaction(movie.id, user, target, reactions.userReaction);
    } catch (err: any) {
      setReactionError(err?.message || 'Unable to update reaction right now.');
    } finally {
      setReactionBusy(false);
    }
  };

  const handleShare = async () => {
    const url = typeof window !== 'undefined' ? window.location.href : '';
    try {
      if (typeof navigator !== 'undefined' && navigator.share) {
        await navigator.share({
          title: `${movie.title} — CINEVERSE Movies`,
          text: `Watch ${movie.title} (${movie.releaseYear || ''}) on CINEVERSE Movies`,
          url
        });
        return;
      }
    } catch {
      // User cancelled or Web Share unavailable; fall back to clipboard copy
    }

    try {
      if (typeof navigator !== 'undefined' && navigator.clipboard) {
        await navigator.clipboard.writeText(url);
        showNotice('Watch link copied to clipboard');
      }
    } catch {
      showNotice('Copy the URL from your browser address bar');
    }
  };

  const downloadLabel = movie.type === 'tv' ? 'Download Episode' : 'Download Movie';

  const saved = isInWatchlist(movie.id);
  const genres = movie.genres && movie.genres.length > 0 ? movie.genres : ['Cinema'];
  const languageLabel =
    movie.originalLanguage &&
    movie.language &&
    movie.originalLanguage.toLowerCase() !== movie.language.toLowerCase()
      ? `${movie.language} (${movie.originalLanguage})`
      : movie.language || movie.originalLanguage || 'Hindi / English';

  const synopsis =
    movie.synopsis?.trim() ||
    `Watch ${movie.title}${movie.releaseYear ? ` (${movie.releaseYear})` : ''} on CINEVERSE Movies.`;

  return (
    <section className="flex flex-col gap-3.5">
      {/* 1. Movie Title & Info Card (Dark Graphite Surface in Light Mode) */}
      <div className="cv-ref-glass-card cv-dark-surface rounded-2xl sm:rounded-3xl p-4 sm:p-5 relative overflow-hidden flex flex-col gap-2.5">
        {/* Subtle cinematic artwork slice on the right */}
        {(movie.backdropUrl || movie.posterUrl) && (
          <div className="absolute right-0 top-0 bottom-0 w-2/5 sm:w-1/2 pointer-events-none overflow-hidden opacity-35 sm:opacity-45 select-none">
            <img
              src={movie.backdropUrl || movie.posterUrl}
              alt=""
              decoding="async"
              className="w-full h-full object-cover object-center"
              referrerPolicy="no-referrer"
            />
            <div
              className={`absolute inset-0 bg-gradient-to-r to-transparent ${
                isLight ? 'from-[#191B22] via-[#191B22]/75' : 'from-[#100D1B] via-[#100D1B]/70'
              }`}
            />
          </div>
        )}

        <div className="relative z-10 flex flex-col gap-1.5">
          <h1 className="text-2xl sm:text-3xl lg:text-[32px] font-black tracking-tight text-white leading-tight">
            {movie.title}{' '}
            <span className="text-[#A78BFA] font-black">
              ({movie.releaseYear || '2026'})
            </span>
          </h1>

          <div className="flex items-center flex-wrap gap-x-2.5 gap-y-1 text-xs sm:text-sm font-medium text-slate-300">
            <span>{movie.type === 'tv' ? 'TV Series' : 'Full Movie'}</span>
            <span aria-hidden="true" className="text-white/40">•</span>
            <span>{languageLabel}</span>
            {(movie.runtime || movie.duration) && (
              <>
                <span aria-hidden="true" className="text-white/40">•</span>
                <span>{movie.runtime || movie.duration}</span>
              </>
            )}
          </div>

          {/* Genre Badges (First genre purple border + Clapperboard, others graphite/frosted) */}
          <div className="flex items-center flex-wrap gap-2 pt-1.5">
            {genres.map((g, idx) => {
              const isFirst = idx === 0;
              return (
                <a
                  key={g}
                  href={getGenrePath(g)}
                  onClick={(e) => {
                    if (!e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey && e.button === 0) {
                      e.preventDefault();
                      onNavigatePath(getGenrePath(g));
                    }
                  }}
                  className={`px-3 py-1 rounded-full text-xs font-bold inline-flex items-center gap-1.5 transition-all cursor-pointer active:scale-95 ${
                    isFirst
                      ? 'border border-[#8B5CF6] bg-[#7C3AED]/25 text-white shadow-[0_0_14px_rgba(124,58,237,0.4)]'
                      : 'cv-ref-glass-pill cv-dark-pill border-white/20 text-white/90 hover:text-white'
                  }`}
                >
                  {isFirst && <Clapperboard className="w-3.5 h-3.5 text-[#A78BFA]" />}
                  <span>{g}</span>
                </a>
              );
            })}
          </div>
        </div>
      </div>

      {/* 2. Publisher Profile Section (Dark Graphite Surface in Light Mode) */}
      <div className="cv-ref-glass-card cv-dark-surface rounded-2xl sm:rounded-3xl p-3 sm:p-3.5 flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div
            className={`relative w-11 h-11 rounded-full overflow-hidden border border-[#8B5CF6]/80 p-1.5 flex items-center justify-center shrink-0 shadow-[0_0_14px_rgba(139,92,246,0.45)] ${
              isLight ? 'bg-[#101218]' : 'bg-[#0C0E1A]'
            }`}
          >
            <CinverseLogo
              variant="emblem"
              alt="CINEVERSE"
              className="w-full h-full"
            />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <span className="text-sm sm:text-base font-bold text-white truncate">
                CINEVERSE
              </span>
              {/* Solid blue circular verified check badge */}
              <div className="w-4 h-4 rounded-full bg-sky-500 flex items-center justify-center shrink-0 shadow-[0_0_8px_rgba(14,165,233,0.5)]">
                <Check className="w-2.5 h-2.5 text-white stroke-[3]" />
              </div>
            </div>
            <div className="text-xs text-slate-400 truncate">
              Official CINEVERSE Catalog...
            </div>
          </div>
        </div>

        {/* Channel Follow Button */}
        <button
          type="button"
          onClick={onToggleUiSubscribe}
          aria-pressed={uiSubscribed}
          className={`px-4 sm:px-5 py-2 sm:py-2.5 rounded-full text-xs sm:text-sm font-bold flex items-center gap-1.5 transition-all shrink-0 cursor-pointer whitespace-nowrap active:scale-95 shadow-lg ${
            uiSubscribed
              ? 'cv-ref-glass-pill cv-dark-pill text-white/95 border-white/25'
              : 'cv-ref-subscribe-btn text-white'
          }`}
        >
          {uiSubscribed ? (
            <Check className="w-4 h-4 text-emerald-400 shrink-0" />
          ) : (
            <Bookmark className="w-4 h-4 shrink-0" />
          )}
          <span>{uiSubscribed ? 'Following' : 'Follow'}</span>
        </button>
      </div>

      {/* 3. Action Controls Row (CINEVERSE Purple & Graphite Styling) */}
      <div className="flex flex-wrap items-center gap-2 sm:gap-2.5">
        {/* Like Button */}
        <button
          type="button"
          disabled={reactionBusy}
          onClick={() => handleReaction('like')}
          aria-pressed={reactions.userReaction === 'like'}
          aria-label="Like movie"
          className={`min-h-[44px] flex-1 min-[420px]:flex-initial cv-ref-glass-pill cv-dark-pill px-4 sm:px-5 py-2 rounded-full text-xs sm:text-sm font-bold flex items-center justify-center gap-2 transition-colors cursor-pointer whitespace-nowrap active:scale-95 ${
            reactions.userReaction === 'like'
              ? '!border-[#7C3AED] !bg-[#7C3AED] text-white shadow-[0_0_12px_rgba(124,58,237,0.5)]'
              : 'text-white/95 hover:text-white'
          }`}
        >
          <ThumbsUp
            className={`w-4 h-4 ${
              reactions.userReaction === 'like' ? 'fill-white text-white' : ''
            }`}
          />
          <span className="tabular-nums">
            {formatCompactCount(reactions.likesCount || 1200)}
          </span>
        </button>

        {/* Dislike Button */}
        <button
          type="button"
          disabled={reactionBusy}
          onClick={() => handleReaction('dislike')}
          aria-pressed={reactions.userReaction === 'dislike'}
          aria-label="Dislike movie"
          className={`min-h-[44px] min-w-[44px] cv-ref-glass-pill cv-dark-pill px-3.5 sm:px-4 py-2 rounded-full text-xs sm:text-sm font-bold flex items-center justify-center transition-colors cursor-pointer active:scale-95 ${
            reactions.userReaction === 'dislike'
              ? 'border-white/40 bg-white/20 text-white'
              : 'text-white/95 hover:text-white'
          }`}
        >
          <ThumbsDown
            className={`w-4 h-4 ${
              reactions.userReaction === 'dislike' ? 'fill-current' : ''
            }`}
          />
        </button>

        {/* Share Button */}
        <button
          type="button"
          onClick={() => void handleShare()}
          className="min-h-[44px] flex-1 min-[420px]:flex-initial cv-ref-glass-pill cv-dark-pill px-4 sm:px-5 py-2 rounded-full text-xs sm:text-sm font-bold flex items-center justify-center gap-2 text-white/95 hover:text-white transition-colors cursor-pointer whitespace-nowrap active:scale-95"
        >
          <Share2 className="w-4 h-4" />
          <span>Share</span>
        </button>

        {/* Save Button */}
        <button
          type="button"
          onClick={() => toggleWatchlist(movie.id)}
          aria-pressed={saved}
          className={`min-h-[44px] flex-1 min-[420px]:flex-initial cv-ref-glass-pill cv-dark-pill px-4 sm:px-5 py-2 rounded-full text-xs sm:text-sm font-bold flex items-center justify-center gap-2 transition-colors cursor-pointer whitespace-nowrap active:scale-95 ${
            saved
              ? '!border-emerald-500/55 !text-emerald-400 !bg-emerald-500/15'
              : 'text-white/95 hover:text-white'
          }`}
        >
          {saved ? (
            <Check className="w-4 h-4 text-emerald-400" />
          ) : (
            <Bookmark className="w-4 h-4" />
          )}
          <span>{saved ? 'Saved' : 'Save'}</span>
        </button>

        {/* Download Movie / Episode Button (Protected by CINEVERSE PREMIUM ACCESS) */}
        <button
          type="button"
          disabled={downloadAuthorizing}
          aria-busy={downloadAuthorizing}
          aria-label={`${downloadLabel}: ${movie.title}`}
          data-testid="watch-download-button"
          onClick={async () => {
            setDownloadNotice(null);
            if (!hasDownloadEntitlement || !auth.currentUser) {
              openPremiumModal({ reason: 'download' });
              return;
            }
            setDownloadAuthorizing(true);
            try {
              const currentSeason =
                movie.type === 'tv' && movie.seasons ? movie.seasons[seasonIdx] : undefined;
              const currentEpisode =
                currentSeason && currentSeason.episodes?.[episodeIdx]
                  ? currentSeason.episodes[episodeIdx]
                  : undefined;
              const idToken = await auth.currentUser.getIdToken();
              const res = await authorizeDownloadViaServer(
                {
                  movieId: movie.id,
                  seasonNumber: currentSeason?.seasonNumber,
                  episodeNumber: currentEpisode?.episodeNumber
                },
                idToken
              );
              if (!res.ok) {
                if (res.status === 401 || res.status === 403 || res.code === 'PREMIUM_REQUIRED') {
                  void refreshMembership();
                  openPremiumModal({ reason: 'download' });
                } else {
                  setDownloadNotice(res.message);
                }
                return;
              }
              if (res.supported && res.downloadUrl) {
                triggerPanelDownload({
                  supported: true,
                  method: res.method,
                  downloadUrl: res.downloadUrl,
                  filename: res.filename,
                  providerName: res.providerName,
                  qualityLabel: res.qualityLabel
                });
                showNotice(
                  res.method === 'google_drive'
                    ? `Opening Google Drive download for ${movie.title}...`
                    : `Starting download for ${movie.title}...`
                );
              } else {
                setDownloadNotice(
                  res.reason || 'Download is not available for this title right now.'
                );
              }
            } finally {
              setDownloadAuthorizing(false);
            }
          }}
          className={`min-h-[44px] flex-1 min-[420px]:flex-initial cv-ref-glass-pill cv-dark-pill px-4 sm:px-5 py-2 rounded-full text-xs sm:text-sm font-bold flex items-center justify-center gap-2 transition-colors cursor-pointer whitespace-nowrap active:scale-95 ${
            downloadAuthorizing
              ? 'text-white/75 cursor-wait opacity-80'
              : 'text-white/95 hover:text-white hover:!border-[#8B5CF6]/70'
          }`}
        >
          {downloadAuthorizing ? (
            <Loader2 className="w-4 h-4 animate-spin shrink-0" />
          ) : (
            <Download className="w-4 h-4 text-[#A78BFA] shrink-0" />
          )}
          <span>{downloadAuthorizing ? 'Verifying…' : downloadLabel}</span>
        </button>

        {/* More Options Button */}
        <div className="relative ml-auto min-[420px]:ml-0" ref={moreMenuRef}>
          <button
            type="button"
            onClick={() => setMoreMenuOpen(prev => !prev)}
            aria-label="More options"
            aria-expanded={moreMenuOpen}
            className="cv-ref-glass-pill cv-dark-pill w-11 h-11 rounded-full flex items-center justify-center text-white/95 hover:text-white transition-colors cursor-pointer active:scale-95 shrink-0"
          >
            <MoreHorizontal className="w-4 h-4" />
          </button>

          {moreMenuOpen && (
            <div className="absolute right-0 mt-2 w-56 rounded-2xl cv-ref-glass-card cv-dark-surface border-white/20 shadow-[0_24px_50px_-12px_rgba(0,0,0,0.9)] p-1.5 z-30 flex flex-col gap-0.5 text-xs">
              <a
                href={getMovieCanonicalPath(movie)}
                onClick={(e) => {
                  setMoreMenuOpen(false);
                  if (!e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey && e.button === 0) {
                    e.preventDefault();
                    onNavigatePath(getMovieCanonicalPath(movie));
                  }
                }}
                className="w-full px-3 py-2.5 rounded-xl hover:bg-white/[0.08] text-white font-semibold flex items-center gap-2 text-left cursor-pointer transition-colors"
              >
                <ExternalLink className="w-3.5 h-3.5 text-[#A78BFA]" />
                <span>Full Movie Details</span>
              </a>
              <button
                type="button"
                onClick={() => {
                  setMoreMenuOpen(false);
                  if (typeof navigator !== 'undefined' && navigator.clipboard) {
                    void navigator.clipboard.writeText(window.location.href);
                    showNotice('Link copied to clipboard');
                  }
                }}
                className="w-full px-3 py-2.5 rounded-xl hover:bg-white/[0.08] text-white font-semibold flex items-center gap-2 text-left cursor-pointer transition-colors"
              >
                <Copy className="w-3.5 h-3.5 text-[#A78BFA]" />
                <span>Copy Watch URL</span>
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Inline Feedback / Error Alerts */}
      {shareToast && (
        <div
          className={`px-3.5 py-2.5 rounded-2xl border text-xs font-semibold shadow-md ${
            isLight
              ? 'bg-white border-emerald-500/40 text-emerald-700'
              : 'cv-ref-glass-card-subtle border-emerald-500/30 text-emerald-400'
          }`}
        >
          {shareToast}
        </div>
      )}

      {downloadNotice && (
        <div
          role="status"
          data-testid="watch-download-notice"
          className={`px-3.5 py-2.5 rounded-2xl border text-xs flex items-center justify-between gap-2 shadow-md ${
            isLight
              ? 'bg-white border-amber-400/60 text-amber-900'
              : 'cv-ref-glass-card-subtle border-amber-500/35 text-amber-200'
          }`}
        >
          <span>{downloadNotice}</span>
          <button
            type="button"
            onClick={() => setDownloadNotice(null)}
            className={`font-bold underline cursor-pointer transition-colors shrink-0 ${
              isLight ? 'text-[#6D28D9] hover:text-[#111216]' : 'text-[#A78BFA] hover:text-white'
            }`}
          >
            Dismiss
          </button>
        </div>
      )}

      {reactionError && (
        <div
          className={`px-3.5 py-2.5 rounded-2xl border text-xs flex items-center justify-between gap-2 shadow-md ${
            isLight
              ? 'bg-white border-red-300 text-red-700'
              : 'cv-ref-glass-card-subtle border-red-500/30 text-red-400'
          }`}
        >
          <span>{reactionError}</span>
          <button
            type="button"
            onClick={() => setReactionError(null)}
            className={`font-bold underline cursor-pointer transition-colors ${
              isLight ? 'text-[#6D28D9] hover:text-[#111216]' : 'text-[#A78BFA] hover:text-white'
            }`}
          >
            Dismiss
          </button>
        </div>
      )}

      {/* 4. Movie Description Card (Dark Graphite Surface in Light Mode) */}
      <div className="cv-ref-glass-card cv-dark-surface rounded-2xl sm:rounded-3xl p-4 sm:p-5 flex flex-col gap-2.5 shadow-[0_16px_40px_-12px_rgba(0,0,0,0.7),inset_0_1px_1px_rgba(255,255,255,0.3)]">
        <p
          className={`text-xs sm:text-sm text-slate-300 leading-relaxed whitespace-pre-line ${
            descriptionExpanded ? '' : 'line-clamp-2'
          }`}
        >
          {synopsis}
        </p>

        {descriptionExpanded && (
          <div className="pt-3 border-t border-white/[0.08] flex flex-col gap-2.5 text-xs text-slate-300">
            {movie.director && (
              <div>
                <span className="font-bold text-white">Director: </span>
                <span className="text-slate-300">{movie.director}</span>
              </div>
            )}
            {movie.cast && movie.cast.length > 0 && (
              <div>
                <span className="font-bold text-white">Cast: </span>
                <span className="text-slate-300">
                  {movie.cast
                    .slice(0, 8)
                    .map(c => (c.role ? `${c.name} (${c.role})` : c.name))
                    .join(', ')}
                </span>
              </div>
            )}
            <div>
              <a
                href={getMovieCanonicalPath(movie)}
                onClick={(e) => {
                  if (!e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey && e.button === 0) {
                    e.preventDefault();
                    onNavigatePath(getMovieCanonicalPath(movie));
                  }
                }}
                className="text-xs font-bold text-[#A78BFA] hover:underline underline-offset-4 cursor-pointer inline-flex items-center gap-1"
              >
                <span>Open Full Title Overview &amp; Cast Page</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </a>
            </div>
          </div>
        )}

        <div>
          <button
            type="button"
            onClick={() => setDescriptionExpanded(prev => !prev)}
            className="text-xs font-bold text-[#A78BFA] hover:text-white inline-flex items-center gap-1 cursor-pointer transition-colors active:scale-95"
          >
            <span>{descriptionExpanded ? 'Show less' : 'More'}</span>
            {descriptionExpanded ? (
              <ChevronUp className="w-3.5 h-3.5" />
            ) : (
              <ChevronDown className="w-3.5 h-3.5" />
            )}
          </button>
        </div>
      </div>
    </section>
  );
});
