import React, { useState, useEffect } from 'react';
import { X, Play, Bookmark, Check, Star, VideoOff, Film, ExternalLink, Download, Loader2 } from 'lucide-react';
import { MovieItem, StreamingConfig } from '../types/movie';
import { auth } from '../lib/firebase';
import { useAuth } from '../context/AuthContext';
import { useMembership } from '../context/MembershipContext';
import { authorizeDownloadViaServer } from '../services/membershipService';
import {
  fetchAuthorizedStreamingConfigResult,
  resolvePlaybackTarget,
  parseYoutubeEmbedUrl
} from '../services/streamingService';
import { getDescriptiveBackdropAlt, getOptimizedImageUrl } from '../utils/seoImage';
import { MovieReviewsSection } from './MovieReviewsSection';
import { CommunityRatingStats } from '../types/review';
import { isMovieUnreleased } from '../services/movieAvailabilityService';
import { NotifyMeButton } from './NotifyMeButton';

interface MovieDetailsModalProps {
  movie: MovieItem | null;
  onClose: () => void;
  onPlay: (movie: MovieItem, seasonIdx?: number, episodeIdx?: number) => void;
}

export const MovieDetailsModal: React.FC<MovieDetailsModalProps> = ({ movie, onClose, onPlay }) => {
  const { user, isAdmin, isInWatchlist, toggleWatchlist } = useAuth();
  const { isUniversalPremium, membership, openPremiumModal, refreshMembership } = useMembership();
  const [activeTab, setActiveTab] = useState<'overview' | 'episodes' | 'cast' | 'reviews'>('overview');
  const [selectedSeason, setSelectedSeason] = useState(0);
  const [streamingConfig, setStreamingConfig] = useState<StreamingConfig | null>(null);
  const [loadingStream, setLoadingStream] = useState(true);
  const [showTrailerModal, setShowTrailerModal] = useState(false);
  const [reviewStats, setReviewStats] = useState<CommunityRatingStats | null>(null);
  const [downloadBusy, setDownloadBusy] = useState(false);
  const [downloadNotice, setDownloadNotice] = useState<string | null>(null);

  useEffect(() => {
    let mounted = true;
    async function loadStream() {
      if (!movie) return;
      setLoadingStream(true);
      setShowTrailerModal(false);
      setActiveTab('overview');
      setSelectedSeason(0);
      setReviewStats(null);
      const authResult = await fetchAuthorizedStreamingConfigResult(movie);
      if (mounted) {
        setStreamingConfig(authResult.config);
        setLoadingStream(false);
      }
    }
    loadStream();
    return () => { mounted = false; };
  }, [movie?.id]);

  if (!movie) return null;

  const saved = isInWatchlist(movie.id);
  const trailerEmbedUrl = parseYoutubeEmbedUrl(movie.trailerUrl);

  // Determine overall availability (for movies: movie target; for TV: any episode configured)
  const moviePlayback = resolvePlaybackTarget(movie, streamingConfig);
  const hasAnyTvEpisodeStream = movie.type === 'tv' && (
    Boolean(streamingConfig?.episodes && Object.keys(streamingConfig.episodes).length > 0) ||
    Boolean(movie.streamingEpisodeKeys && movie.streamingEpisodeKeys.length > 0) ||
    Boolean(movie.seasons?.some(s => s.episodes.some(ep => Boolean(ep.streamUrl))))
  );

  const hasAuthorizedStream = movie.type === 'tv'
    ? (hasAnyTvEpisodeStream || moviePlayback.hasSource)
    : moviePlayback.hasSource;

  // Find first playable TV episode if user clicks Watch Now at series level
  const findFirstPlayableEpisode = (): { sIdx: number; eIdx: number } | null => {
    if (movie.type !== 'tv' || !movie.seasons) return null;
    for (let sIdx = 0; sIdx < movie.seasons.length; sIdx++) {
      const season = movie.seasons[sIdx];
      for (let eIdx = 0; eIdx < (season.episodes || []).length; eIdx++) {
        const ep = season.episodes[eIdx];
        const target = resolvePlaybackTarget(movie, streamingConfig, season.seasonNumber, ep.episodeNumber);
        if (target.hasSource) {
          return { sIdx, eIdx };
        }
      }
    }
    return null;
  };

  const firstPlayableEp = findFirstPlayableEpisode();
  const primaryTvPlayback =
    movie.type === 'tv' && firstPlayableEp && movie.seasons
      ? resolvePlaybackTarget(
          movie,
          streamingConfig,
          movie.seasons[firstPlayableEp.sIdx].seasonNumber,
          movie.seasons[firstPlayableEp.sIdx].episodes[firstPlayableEp.eIdx].episodeNumber
        )
      : null;

  const effectivePrimaryPlayback = movie.type === 'tv' ? primaryTvPlayback : moviePlayback;
  const isIncompatibleStream =
    !loadingStream &&
    !hasAuthorizedStream &&
    effectivePrimaryPlayback?.streamType === 'unsupported' &&
    Boolean(effectivePrimaryPlayback?.errorMessage);
  const isPrimaryExternalShare =
    Boolean(effectivePrimaryPlayback?.hasSource) &&
    (effectivePrimaryPlayback?.mode === 'terabox_share' ||
      effectivePrimaryPlayback?.mode === 'external_share') &&
    Boolean(effectivePrimaryPlayback?.streamUrl);
  const externalProviderLabel =
    effectivePrimaryPlayback?.mode === 'terabox_share'
      ? 'TeraBox'
      : effectivePrimaryPlayback?.providerName || 'Original Platform';

  const handlePrimaryWatch = () => {
    if (movie.type === 'tv') {
      onClose();
      onPlay(movie, firstPlayableEp?.sIdx ?? 0, firstPlayableEp?.eIdx ?? 0);
    } else {
      onClose();
      onPlay(movie, 0, 0);
    }
  };

  const backdropSrc = movie.backdropUrl || movie.posterUrl;

  return (
    <div className="fixed inset-0 z-50 bg-black/90 backdrop-blur-xl flex items-center justify-center p-0 sm:p-4 overflow-y-auto animate-in fade-in duration-200">
      <div className="relative w-full max-w-4xl bg-[#09090D] sm:rounded-3xl overflow-hidden border border-white/10 shadow-2xl shadow-black/80 my-auto">
        
        {/* Header Backdrop */}
        <div className="relative w-full h-72 sm:h-96 bg-[#09090D]">
          {backdropSrc ? (
            <img
              src={getOptimizedImageUrl(backdropSrc, 1200)}
              alt={getDescriptiveBackdropAlt(movie)}
              width={1200}
              height={675}
              decoding="async"
              className="w-full h-full object-cover object-center"
              referrerPolicy="no-referrer"
            />
          ) : (
            <div className="w-full h-full flex items-center justify-center bg-gradient-to-br from-[#7C3AED]/20 to-[#09090D]">
              <Film className="w-16 h-16 text-[#A78BFA]/50" />
            </div>
          )}
          <div className="absolute inset-0 bg-gradient-to-t from-[#09090D] via-[#09090D]/60 to-transparent" />
          
          <button
            onClick={onClose}
            aria-label="Close modal"
            className="absolute top-4 right-4 sm:top-6 sm:right-6 min-w-[44px] min-h-[44px] flex items-center justify-center rounded-full bg-black/70 hover:bg-[#7C3AED] text-white backdrop-blur-md transition-colors border border-white/15"
          >
            <X className="w-5 h-5" />
          </button>

          <div className="absolute bottom-5 left-5 right-5 sm:bottom-6 sm:left-6 sm:right-6 flex flex-col gap-3">
            <div className="flex items-center gap-2.5 text-xs font-semibold text-[#B8B4BC] flex-wrap">
              <span className="px-2.5 py-1 rounded bg-[#7C3AED] text-white uppercase tracking-wider text-[10px] font-bold">
                {movie.type === 'movie' ? 'Movie' : 'TV Series'}
              </span>
              <div className="flex items-center gap-1 text-amber-400">
                <Star className="w-4 h-4 fill-amber-400" />
                <span>{movie.imdbRating || 8.0}</span>
              </div>
              <span>·</span>
              <span>{movie.releaseYear}</span>
              <span>·</span>
              <span>{movie.runtime || movie.duration || 'Feature Film'}</span>
              {movie.language && (
                <>
                  <span>·</span>
                  <span>{movie.language}</span>
                </>
              )}
              {movie.rating && (
                <span className="px-1.5 py-0.5 border border-white/20 rounded text-xs text-white">{movie.rating}</span>
              )}
            </div>

            <h1 className="text-2xl sm:text-5xl font-extrabold text-white tracking-tight">{movie.title}</h1>
          </div>
        </div>

        {/* Modal Action Bar */}
        <div className="px-4 sm:px-6 py-4 bg-[#141017] border-b border-white/10 flex items-center justify-between flex-wrap gap-3 sm:gap-4">
          <div className="flex items-center gap-2.5 sm:gap-3 flex-wrap w-full sm:w-auto">
            {loadingStream ? (
              <div className="min-h-[44px] flex items-center px-5 py-2.5 rounded-xl bg-white/5 text-[#B8B4BC] font-semibold text-xs border border-white/10">
                Checking stream availability...
              </div>
            ) : isMovieUnreleased(movie, streamingConfig) || (!hasAuthorizedStream && !isIncompatibleStream) ? (
              <NotifyMeButton movie={movie} size="default" showConfirmation />
            ) : (
              <button
                type="button"
                onClick={handlePrimaryWatch}
                className="cine-btn-primary px-6 py-3 rounded-xl text-white font-bold text-sm flex items-center gap-2 transition-all hover:scale-105 cursor-pointer"
              >
                <Play className="w-4 h-4 fill-white" />
                <span>Watch Now</span>
              </button>
            )}

            {trailerEmbedUrl && (
              <button
                onClick={() => setShowTrailerModal(prev => !prev)}
                className="min-h-[44px] px-5 py-2.5 rounded-xl bg-white/5 hover:bg-white/10 text-white font-semibold text-sm flex items-center gap-2 border border-white/10 transition-colors"
              >
                <Play className="w-4 h-4 text-[#A78BFA]" />
                <span>{showTrailerModal ? 'Hide Trailer' : 'Watch Trailer'}</span>
              </button>
            )}

            <button
              onClick={() => toggleWatchlist(movie.id)}
              className="min-h-[44px] px-5 py-2.5 rounded-xl bg-white/5 hover:bg-white/10 text-white font-semibold text-sm flex items-center gap-2 border border-white/10 transition-colors"
            >
              {saved ? <Check className="w-4 h-4 text-emerald-400" /> : <Bookmark className="w-4 h-4" />}
              <span>{saved ? 'In Watchlist' : 'Add to Watchlist'}</span>
            </button>

            {!loadingStream && !isMovieUnreleased(movie, streamingConfig) && (hasAuthorizedStream || isIncompatibleStream) && (
            <button
              type="button"
              disabled={downloadBusy}
              data-testid="modal-download-button"
              onClick={async () => {
                setDownloadNotice(null);
                const hasDownloadEntitlement =
                  isAdmin || (Boolean(user) && isUniversalPremium && membership.hasDownloadAccess);
                if (!hasDownloadEntitlement || !auth.currentUser) {
                  openPremiumModal({ reason: 'download' });
                  return;
                }
                setDownloadBusy(true);
                try {
                  const sObj =
                    movie.type === 'tv' && firstPlayableEp && movie.seasons
                      ? movie.seasons[firstPlayableEp.sIdx]
                      : undefined;
                  const eObj =
                    sObj && firstPlayableEp
                      ? sObj.episodes[firstPlayableEp.eIdx]
                      : undefined;
                  const idToken = await auth.currentUser.getIdToken();
                  const res = await authorizeDownloadViaServer(
                    {
                      movieId: movie.id,
                      seasonNumber: sObj?.seasonNumber,
                      episodeNumber: eObj?.episodeNumber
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
                    const a = document.createElement('a');
                    a.href = res.downloadUrl;
                    if (res.method === 'direct') a.download = res.filename;
                    a.target = '_blank';
                    a.rel = 'noopener noreferrer';
                    a.style.display = 'none';
                    document.body.appendChild(a);
                    a.click();
                    document.body.removeChild(a);
                    setDownloadNotice(
                      res.method === 'google_drive'
                        ? `Opening Google Drive download for ${movie.title}…`
                        : `Starting download for ${movie.title}…`
                    );
                  } else {
                    setDownloadNotice(
                      res.reason || 'Download is not available for this title right now.'
                    );
                  }
                } finally {
                  setDownloadBusy(false);
                }
              }}
              className="min-h-[44px] px-5 py-2.5 rounded-xl bg-white/5 hover:bg-white/10 text-white font-semibold text-sm flex items-center gap-2 border border-white/10 transition-colors cursor-pointer"
            >
              {downloadBusy ? (
                <Loader2 className="w-4 h-4 animate-spin text-[#A78BFA]" />
              ) : (
                <Download className="w-4 h-4 text-[#A78BFA]" />
              )}
              <span>
                {downloadBusy
                  ? 'Verifying…'
                  : movie.type === 'tv'
                    ? 'Download Series'
                    : 'Download Movie'}
              </span>
            </button>
            )}
          </div>

          {downloadNotice && (
            <div className="w-full px-3.5 py-2 rounded-xl bg-[#7C3AED]/15 border border-[#8B5CF6]/35 text-xs text-white flex items-center justify-between gap-2">
              <span>{downloadNotice}</span>
              <button
                type="button"
                onClick={() => setDownloadNotice(null)}
                className="font-bold text-[#A78BFA] hover:underline shrink-0 cursor-pointer"
              >
                Dismiss
              </button>
            </div>
          )}

          {/* Navigation Tabs */}
          <div className="flex items-center gap-1.5 bg-[#09090D] p-1 rounded-xl border border-white/10 overflow-x-auto max-w-full">
            <button
              onClick={() => setActiveTab('overview')}
              className={`min-h-[38px] px-3.5 py-2 rounded-lg text-xs font-semibold transition-all ${activeTab === 'overview' ? 'cine-btn-primary text-white' : 'text-[#B8B4BC] hover:text-white'}`}
            >
              Overview
            </button>
            {movie.type === 'tv' && movie.seasons && (
              <button
                onClick={() => setActiveTab('episodes')}
                className={`min-h-[38px] px-3.5 py-2 rounded-lg text-xs font-semibold transition-all ${activeTab === 'episodes' ? 'cine-btn-primary text-white' : 'text-[#B8B4BC] hover:text-white'}`}
              >
                Episodes
              </button>
            )}
            <button
              onClick={() => setActiveTab('cast')}
              className={`min-h-[38px] px-3.5 py-2 rounded-lg text-xs font-semibold transition-all ${activeTab === 'cast' ? 'cine-btn-primary text-white' : 'text-[#B8B4BC] hover:text-white'}`}
            >
              Cast
            </button>
            <button
              onClick={() => setActiveTab('reviews')}
              className={`min-h-[38px] px-3.5 py-2 rounded-lg text-xs font-semibold transition-all flex items-center gap-1.5 ${activeTab === 'reviews' ? 'cine-btn-primary text-white' : 'text-[#B8B4BC] hover:text-white'}`}
            >
              <span>Reviews</span>
              {reviewStats && reviewStats.totalReviews > 0 && (
                <span className="font-mono tabular-nums text-[11px] opacity-90">
                  ({reviewStats.totalReviews})
                </span>
              )}
            </button>
          </div>
        </div>

        {/* Inline YouTube Official Trailer Embed (only when trailerUrl exists) */}
        {showTrailerModal && trailerEmbedUrl && (
          <div className="mx-4 sm:mx-6 mt-5 rounded-2xl overflow-hidden border border-white/15 bg-black aspect-video shadow-2xl">
            <iframe
              src={trailerEmbedUrl}
              title={`${movie.title} Official Trailer`}
              className="w-full h-full"
              allow="autoplay; encrypted-media; fullscreen"
              allowFullScreen
            />
          </div>
        )}

        {/* Clear info banner for External Share Links vs Unavailable Streams */}
        {!loadingStream && isPrimaryExternalShare && (
          <div className="mx-4 sm:mx-6 mt-5 p-4 rounded-2xl bg-[#19151B] border border-[#7C3AED]/30 text-[#B8B4BC] text-xs flex items-center justify-between gap-4 flex-wrap">
            <div className="flex items-center gap-3">
              <ExternalLink className="w-4 h-4 text-[#A78BFA] shrink-0" />
              <span>
                <strong className="text-white">{externalProviderLabel} Link Ready:</strong> This title uses an external share link and opens directly on {externalProviderLabel} for playback.
              </span>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              {effectivePrimaryPlayback?.backupTarget &&
                (effectivePrimaryPlayback.backupTarget.mode === 'direct' ||
                  effectivePrimaryPlayback.backupTarget.mode === 'embed') && (
                  <button
                    type="button"
                    onClick={handlePrimaryWatch}
                    className="px-4 py-2 rounded-lg bg-white/10 hover:bg-white/20 text-white font-semibold text-xs transition-all"
                  >
                    Watch Backup ({effectivePrimaryPlayback.backupTarget.providerName})
                  </button>
                )}
              <a
                href={effectivePrimaryPlayback!.streamUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="cine-btn-primary px-4 py-2 rounded-lg text-white font-bold text-xs shrink-0 transition-all"
              >
                {effectivePrimaryPlayback?.mode === 'terabox_share'
                  ? 'Open in TeraBox'
                  : `Open on ${externalProviderLabel}`}
              </a>
            </div>
          </div>
        )}

        {!loadingStream && !hasAuthorizedStream && (
          <div className="mx-4 sm:mx-6 mt-5 p-4 rounded-2xl bg-[#19151B] border border-amber-500/25 text-[#B8B4BC] text-xs flex items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <VideoOff className="w-4 h-4 text-amber-400 shrink-0" />
              <span>
                {isIncompatibleStream ? (
                  <>
                    <strong className="text-white">Incompatible Video Link:</strong>{' '}
                    {effectivePrimaryPlayback?.errorMessage}
                  </>
                ) : (
                  <>
                    <strong className="text-white">Streaming Not Available:</strong> No streaming or TeraBox link has been configured for &ldquo;{movie.title}&rdquo; yet.
                  </>
                )}
              </span>
            </div>
          </div>
        )}

        {/* Modal Tab Body */}
        <div className="p-6 sm:p-8 flex flex-col gap-6">
          {activeTab === 'overview' && (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
              <div className="md:col-span-2 flex flex-col gap-4">
                <h3 className="text-lg font-bold text-white">Synopsis</h3>
                <p className="text-slate-200 leading-relaxed text-sm sm:text-base whitespace-pre-line">
                  {movie.synopsis || 'No description added yet.'}
                </p>
                
                {(movie.genres || []).length > 0 && (
                  <div className="flex flex-col gap-2 pt-2">
                    <div className="text-xs text-[#B8B4BC] font-semibold uppercase tracking-wider">Genres</div>
                    <div className="flex flex-wrap gap-2">
                      {(movie.genres || []).map(g => (
                        <span key={g} className="px-3 py-1 rounded-lg bg-white/5 border border-white/10 text-xs text-white font-medium">
                          {g}
                        </span>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              <div className="cine-card-glass p-6 rounded-2xl flex flex-col gap-4">
                <div className="text-xs font-bold text-[#B8B4BC] uppercase tracking-wider">Director &amp; Crew</div>
                <div className="text-white font-semibold text-sm">{movie.director || 'Unspecified'}</div>

                <div className="text-xs font-bold text-[#B8B4BC] uppercase tracking-wider pt-2">Duration, Language &amp; Release</div>
                <div className="text-xs text-[#B8B4BC]">
                  {movie.runtime || movie.duration || 'Feature Film'} · {movie.language || 'English'} · {movie.releaseDate || movie.releaseYear}
                </div>

                <div className="text-xs font-bold text-[#B8B4BC] uppercase tracking-wider pt-2">Match Score</div>
                <div className="text-2xl font-extrabold text-[#A78BFA]">{movie.matchScore || 95}% Match for You</div>

                <div className="text-xs font-bold text-[#B8B4BC] uppercase tracking-wider pt-2">Streaming Status</div>
                <div className="text-xs text-[#B8B4BC] font-mono">
                  {hasAuthorizedStream ? (
                    <span className="text-emerald-400">
                      {isPrimaryExternalShare
                        ? `${externalProviderLabel} Share Link Ready`
                        : moviePlayback.providerName || streamingConfig?.providerName || 'Direct Stream'}
                      {moviePlayback.qualities.length > 0
                        ? ` · ${moviePlayback.qualities.map(q => q.label).join(' / ')}`
                        : ''}
                    </span>
                  ) : isIncompatibleStream ? (
                    <span className="text-amber-300">Incompatible Link Format</span>
                  ) : (
                    <span className="text-amber-300">Streaming Not Available</span>
                  )}
                </div>
              </div>
            </div>
          )}

          {activeTab === 'episodes' && movie.seasons && (
            <div className="flex flex-col gap-4">
              <div className="flex items-center gap-3 flex-wrap">
                {movie.seasons.map((season, idx) => (
                  <button
                    key={season.seasonNumber}
                    onClick={() => setSelectedSeason(idx)}
                    className={`min-h-[40px] px-4 py-2 rounded-xl text-xs font-bold transition-all ${selectedSeason === idx ? 'cine-btn-primary text-white' : 'bg-white/5 text-[#B8B4BC] hover:bg-white/10'}`}
                  >
                    {season.title}
                  </button>
                ))}
              </div>

              <div className="flex flex-col gap-3 pt-2">
                {movie.seasons[selectedSeason]?.episodes.map((ep, epIdx) => {
                  const seasonNumber = movie.seasons![selectedSeason].seasonNumber;
                  const epPlayback = resolvePlaybackTarget(movie, streamingConfig, seasonNumber, ep.episodeNumber);
                  return (
                    <div key={ep.episodeNumber} className="cine-card-glass flex flex-col sm:flex-row sm:items-center gap-4 p-4 rounded-2xl">
                      {(ep.thumbnail || backdropSrc) ? (
                        <img
                          src={getOptimizedImageUrl(ep.thumbnail || backdropSrc, 320)}
                          alt={`${movie.title} — ${ep.title}`}
                          width={112}
                          height={64}
                          loading="lazy"
                          decoding="async"
                          className="w-28 h-16 rounded-xl object-cover shrink-0 bg-[#141017]"
                          referrerPolicy="no-referrer"
                        />
                      ) : (
                        <div className="w-28 h-16 rounded-xl bg-[#141017] flex items-center justify-center shrink-0">
                          <Film className="w-5 h-5 text-[#A78BFA]/50" />
                        </div>
                      )}
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center justify-between gap-2">
                          <h4 className="text-sm font-bold text-white truncate">
                            {ep.episodeNumber}. {ep.title}
                          </h4>
                          <span className="text-xs font-mono text-slate-400 shrink-0">{ep.duration}</span>
                        </div>
                        <p className="text-xs text-slate-400 line-clamp-2 mt-1">{ep.synopsis}</p>
                      </div>
                      <div className="shrink-0">
                        {epPlayback.hasSource ? (
                          <button
                            type="button"
                            onClick={() => {
                              onClose();
                              onPlay(movie, selectedSeason, epIdx);
                            }}
                            className="cine-btn-primary px-4 py-2 rounded-xl text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                          >
                            <Play className="w-3.5 h-3.5 fill-white" />
                            <span>Watch</span>
                          </button>
                        ) : (
                          <span className="px-3 py-1.5 rounded-xl bg-white/5 text-slate-400 text-[11px] font-mono border border-white/5 inline-flex items-center gap-1.5">
                            <VideoOff className="w-3 h-3 text-amber-400" />
                            <span>Streaming Not Available</span>
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {activeTab === 'cast' && (
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
              {(movie.cast || []).length === 0 ? (
                <div className="col-span-full text-xs text-slate-400 py-8 text-center">No cast details listed.</div>
              ) : (
                (movie.cast || []).map((actor, idx) => (
                  <div key={idx} className="cine-card-glass flex items-center gap-3 p-3 rounded-2xl">
                    {actor.avatar ? (
                      <img
                        src={actor.avatar}
                        alt={`${actor.name} as ${actor.role}`}
                        width={48}
                        height={48}
                        loading="lazy"
                        decoding="async"
                        className="w-12 h-12 rounded-xl object-cover shrink-0"
                        referrerPolicy="no-referrer"
                      />
                    ) : (
                      <div className="w-12 h-12 rounded-xl bg-white/5 flex items-center justify-center text-xs font-bold text-slate-400 shrink-0">
                        {actor.name?.[0] || '?'}
                      </div>
                    )}
                    <div>
                      <h4 className="text-sm font-bold text-white">{actor.name}</h4>
                      <p className="text-xs text-slate-400">{actor.role}</p>
                    </div>
                  </div>
                ))
              )}
            </div>
          )}

          {activeTab === 'reviews' && (
            <MovieReviewsSection movie={movie} onStatsUpdate={setReviewStats} />
          )}
        </div>

      </div>
    </div>
  );
};
