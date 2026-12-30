import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  Bell,
  Bookmark,
  Check,
  ChevronRight,
  Download,
  Film,
  Globe,
  Layers,
  Loader2,
  Play,
  Star,
  Tv,
  Users,
  VideoOff
} from 'lucide-react';
import { MovieItem, StreamingConfig } from '../types/movie';
import { auth } from '../lib/firebase';
import { useAuth } from '../context/AuthContext';
import { useMembership } from '../context/MembershipContext';
import { authorizeDownloadViaServer } from '../services/membershipService';
import { isMovieUnreleased } from '../services/movieAvailabilityService';
import { NotifyMeButton } from './NotifyMeButton';
import { AdsterraSlot } from './ads/AdsterraSlot';
import {
  fetchAuthorizedStreamingConfigResult,
  parseYoutubeEmbedUrl,
  resolvePlaybackTarget
} from '../services/streamingService';
import { isPublishedContent } from '../services/searchService';
import { getGenrePath, getMovieCanonicalPath } from '../data/seoKeywords';
import {
  getDescriptiveBackdropAlt,
  getDescriptivePosterAlt,
  getOptimizedImageUrl,
  getOptimizedSrcSet
} from '../utils/seoImage';
import { useRegionPreference } from '../utils/regionPreference';
import { MovieCard } from './MovieCard';
import { MovieSocialSection } from './MovieSocialSection';
import { MovieReviewsSection } from './MovieReviewsSection';
import { CommunityRatingStats } from '../types/review';

interface MovieDetailPageProps {
  movie: MovieItem | null;
  allMovies: MovieItem[];
  onSelectMovie: (movie: MovieItem) => void;
  onPlay: (movie: MovieItem, seasonIdx?: number, episodeIdx?: number) => void;
  onNavigatePath: (path: string) => void;
}

export const MovieDetailPage: React.FC<MovieDetailPageProps> = ({
  movie,
  allMovies,
  onSelectMovie,
  onPlay,
  onNavigatePath
}) => {
  const { user, isAdmin, isInWatchlist, toggleWatchlist } = useAuth();
  const { isUniversalPremium, membership, openPremiumModal, refreshMembership } = useMembership();
  const { regionCode, currentRegion, regions, updateRegion } = useRegionPreference();
  const [selectedSeason, setSelectedSeason] = useState(0);
  const [streamingConfig, setStreamingConfig] = useState<StreamingConfig | null>(null);
  const [loadingStream, setLoadingStream] = useState(true);
  const [showTrailer, setShowTrailer] = useState(false);
  const [posterFailed, setPosterFailed] = useState(false);
  const [activeTab, setActiveTab] = useState<'overview' | 'episodes' | 'cast' | 'reviews'>('overview');
  const [reviewStats, setReviewStats] = useState<CommunityRatingStats | null>(null);
  const [downloadBusy, setDownloadBusy] = useState(false);
  const [downloadNotice, setDownloadNotice] = useState<string | null>(null);

  useEffect(() => {
    let mounted = true;
    async function load() {
      if (!movie) {
        setStreamingConfig(null);
        setLoadingStream(false);
        return;
      }
      setLoadingStream(true);
      setShowTrailer(false);
      setSelectedSeason(0);
      setPosterFailed(false);
      setActiveTab('overview');
      setReviewStats(null);
      const authResult = await fetchAuthorizedStreamingConfigResult(movie);
      if (mounted) {
        setStreamingConfig(authResult.config);
        setLoadingStream(false);
      }
    }
    load();
    return () => {
      mounted = false;
    };
  }, [movie?.id]);

  const handleLinkClick = (e: React.MouseEvent<HTMLAnchorElement>, path: string) => {
    if (!e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey && e.button === 0) {
      e.preventDefault();
      onNavigatePath(path);
    }
  };

  const relatedMovies = useMemo(() => {
    if (!movie) return [];
    const targetGenres = new Set((movie.genres || []).map(g => g.toLowerCase()));
    return allMovies
      .filter(m => m.id !== movie.id && isPublishedContent(m))
      .map(m => {
        const overlap = (m.genres || []).filter(g => targetGenres.has(g.toLowerCase())).length;
        return { item: m, score: overlap + (m.type === movie.type ? 0.5 : 0) };
      })
      .sort((a, b) => b.score - a.score)
      .slice(0, 5)
      .map(entry => entry.item);
  }, [movie, allMovies]);

  if (!movie) {
    return (
      <div className="cv-movie-detail-page cv-mdp-not-found max-w-4xl mx-auto px-4 sm:px-6 py-20 text-center flex flex-col items-center gap-5">
        <div className="cv-mdp-not-found-icon w-16 h-16 rounded-2xl bg-[#141017] border border-[#7C3AED]/40 flex items-center justify-center text-[#7C3AED] dark:text-[#A78BFA]">
          <Film className="w-8 h-8" />
        </div>
        <h1 className="cine-section-heading text-3xl sm:text-5xl text-white">
          Title Not Found
        </h1>
        <p className="text-sm text-[#B8B4BC] max-w-md leading-relaxed">
          The requested movie or TV series is not available or has not been published yet. Browse our catalog to discover available titles.
        </p>
        <div className="flex items-center gap-3 flex-wrap justify-center pt-2">
          <a
            href="/"
            onClick={(e) => handleLinkClick(e, '/')}
            className="cine-btn-primary px-6 py-3 rounded-xl text-xs font-bold uppercase tracking-wider min-h-[44px] inline-flex items-center"
          >
            Back to Home
          </a>
          <a
            href="/movies"
            onClick={(e) => handleLinkClick(e, '/movies')}
            className="cine-btn-secondary px-6 py-3 rounded-xl text-xs font-semibold min-h-[44px] inline-flex items-center"
          >
            Browse Movies
          </a>
        </div>
      </div>
    );
  }

  const saved = isInWatchlist(movie.id);
  const trailerEmbedUrl = parseYoutubeEmbedUrl(movie.trailerUrl);
  const moviePlayback = resolvePlaybackTarget(movie, streamingConfig);
  const hasAnyTvEpisodeStream =
    movie.type === 'tv' &&
    (Boolean(streamingConfig?.episodes && Object.keys(streamingConfig.episodes).length > 0) ||
      Boolean(movie.streamingEpisodeKeys && movie.streamingEpisodeKeys.length > 0) ||
      Boolean(movie.seasons?.some(s => s.episodes.some(ep => Boolean(ep.streamUrl)))));

  const hasAuthorizedStream =
    movie.type === 'tv' ? hasAnyTvEpisodeStream || moviePlayback.hasSource : moviePlayback.hasSource;

  const findFirstPlayableEpisode = (): { sIdx: number; eIdx: number } | null => {
    if (movie.type !== 'tv' || !movie.seasons) return null;
    for (let sIdx = 0; sIdx < movie.seasons.length; sIdx++) {
      const season = movie.seasons[sIdx];
      for (let eIdx = 0; eIdx < (season.episodes || []).length; eIdx++) {
        const ep = season.episodes[eIdx];
        const target = resolvePlaybackTarget(
          movie,
          streamingConfig,
          season.seasonNumber,
          ep.episodeNumber
        );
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

  const rawPoster = movie.posterUrl || movie.backdropUrl || '';
  const rawBackdrop = movie.backdropUrl || movie.posterUrl || '';
  const optimizedPoster = getOptimizedImageUrl(rawPoster, 520);
  const posterSrcSet = getOptimizedSrcSet(rawPoster, [320, 480, 640]);
  const optimizedBackdrop = getOptimizedImageUrl(rawBackdrop, 1280);
  const currentPath = getMovieCanonicalPath(movie);

  return (
    <article className="cv-movie-detail-page pb-16 bg-[#09090D]">
      {/* Cinematic Backdrop Hero Header */}
      <div className="cv-mdp-hero relative border-b border-white/10 bg-[#09090D] overflow-hidden">
        {optimizedBackdrop ? (
          <div className="cv-mdp-backdrop-wrap absolute inset-0 z-0 opacity-35">
            <img
              src={optimizedBackdrop}
              alt={getDescriptiveBackdropAlt(movie)}
              width={1280}
              height={720}
              fetchPriority="high"
              decoding="async"
              className="cv-mdp-backdrop-img w-full h-full object-cover object-center"
              referrerPolicy="no-referrer"
            />
            <div className="cv-mdp-overlay-v absolute inset-0 bg-gradient-to-t from-[#09090D] via-[#09090D]/80 to-[#09090D]/45" />
            <div className="cv-mdp-overlay-h absolute inset-0 bg-gradient-to-r from-[#09090D] via-[#141017]/65 to-transparent" />
          </div>
        ) : (
          <div
            aria-hidden="true"
            className="cv-mdp-fallback-bg absolute inset-0 z-0"
            style={{
              background:
                'radial-gradient(ellipse 65% 70% at 75% 35%, rgba(124, 58, 237, 0.2), rgba(9, 9, 13, 0.96) 70%)'
            }}
          />
        )}

        <div className="relative z-10 max-w-[1440px] 2xl:max-w-[1600px] mx-auto px-4 sm:px-6 md:px-12 pt-6 sm:pt-7 pb-10 sm:pb-12 flex flex-col gap-6">
          {/* Breadcrumb Trail */}
          <nav aria-label="Breadcrumb" className="cv-mdp-breadcrumb flex items-center gap-2 text-xs text-[#B8B4BC] flex-wrap">
            <a
              href="/"
              onClick={(e) => handleLinkClick(e, '/')}
              className="hover:text-white transition-colors"
            >
              Home
            </a>
            <ChevronRight className="w-3.5 h-3.5 text-[#B8B4BC]/50" />
            <a
              href={movie.type === 'tv' ? '/tv-series' : '/movies'}
              onClick={(e) => handleLinkClick(e, movie.type === 'tv' ? '/tv-series' : '/movies')}
              className="hover:text-white transition-colors"
            >
              {movie.type === 'tv' ? 'TV Series' : 'Movies'}
            </a>
            {movie.genres?.[0] && (
              <>
                <ChevronRight className="w-3.5 h-3.5 text-[#B8B4BC]/50" />
                <a
                  href={getGenrePath(movie.genres[0])}
                  onClick={(e) => handleLinkClick(e, getGenrePath(movie.genres[0]))}
                  className="hover:text-white transition-colors"
                >
                  {movie.genres[0]}
                </a>
              </>
            )}
            <ChevronRight className="w-3.5 h-3.5 text-[#B8B4BC]/50" />
            <span className="cv-mdp-breadcrumb-active text-[#7C3AED] dark:text-[#A78BFA] font-semibold truncate max-w-[180px] sm:max-w-none">
              {movie.title}
            </span>
          </nav>

          <div>
            <a
              href={movie.type === 'tv' ? '/tv-series' : '/movies'}
              onClick={(e) => handleLinkClick(e, movie.type === 'tv' ? '/tv-series' : '/movies')}
              className="cv-mdp-back-btn cine-btn-secondary inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-semibold min-h-[42px]"
            >
              <ArrowLeft className="cv-mdp-back-icon w-3.5 h-3.5 text-[#7C3AED]" />
              <span>Back to {movie.type === 'tv' ? 'TV Series' : 'Movies'}</span>
            </a>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-12 gap-7 sm:gap-8 items-start">
            {/* Poster Frame */}
            <div className="md:col-span-4 lg:col-span-3 max-w-[230px] sm:max-w-[250px] mx-auto md:mx-0 w-full">
              <div className="cv-mdp-poster-frame aspect-[2/3] w-full rounded-2xl overflow-hidden bg-[#141017] border border-white/15 shadow-[0_24px_60px_-14px_rgba(0,0,0,0.95),0_0_32px_-12px_rgba(124,58,237,0.42)]">
                {optimizedPoster && !posterFailed ? (
                  <img
                    src={optimizedPoster}
                    srcSet={posterSrcSet}
                    sizes="(max-width: 768px) 230px, 280px"
                    alt={getDescriptivePosterAlt(movie)}
                    width={320}
                    height={480}
                    fetchPriority="high"
                    decoding="async"
                    onError={() => setPosterFailed(true)}
                    className="w-full h-full object-cover"
                    referrerPolicy="no-referrer"
                  />
                ) : (
                  <div className="cv-mdp-poster-fallback w-full h-full flex flex-col items-center justify-center text-[#B8B4BC] p-6 text-center gap-2.5 bg-gradient-to-br from-[#19151B] to-[#09090D]">
                    {movie.type === 'tv' ? <Tv className="w-10 h-10 text-[#7C3AED]" /> : <Film className="w-10 h-10 text-[#7C3AED]" />}
                    <span className="font-cinema text-xl uppercase text-white">{movie.title}</span>
                  </div>
                )}
              </div>
            </div>

            {/* Metadata & Actions */}
            <div className="md:col-span-8 lg:col-span-9 flex flex-col gap-4">
              <div className="cv-mdp-eyebrow-row flex items-center gap-2.5 text-xs font-semibold text-[#A78BFA] uppercase tracking-[0.2em] flex-wrap">
                <span className="cv-mdp-eyebrow">{movie.type === 'tv' ? 'CINEVERSE Series' : 'CINEVERSE Cinema'}</span>
              </div>

              <h1 className="cv-mdp-title font-cinema uppercase text-white text-[clamp(2.4rem,5.2vw,4.75rem)] leading-[0.94] drop-shadow-[0_6px_26px_rgba(0,0,0,0.9)] text-balance">
                {movie.title}
              </h1>

              <div className="cv-mdp-meta flex items-center gap-x-2.5 gap-y-1 text-xs sm:text-sm font-medium text-[#B8B4BC] flex-wrap">
                {typeof movie.imdbRating === 'number' && movie.imdbRating > 0 && (
                  <>
                    <span className="cv-mdp-imdb inline-flex items-center gap-1 text-amber-400 font-semibold">
                      <Star className="w-3.5 h-3.5 fill-amber-400" />
                      <span>{movie.imdbRating} IMDb</span>
                    </span>
                    <span className="cv-mdp-dot text-white/25" aria-hidden="true">·</span>
                  </>
                )}
                {movie.releaseYear && <span className="text-white">{movie.releaseYear}</span>}
                <span className="cv-mdp-dot text-white/25" aria-hidden="true">·</span>
                <span>{movie.runtime || movie.duration || 'Feature Film'}</span>
                {movie.language && (
                  <>
                    <span className="cv-mdp-dot text-white/25" aria-hidden="true">·</span>
                    <span className="inline-flex items-center gap-1 text-white">
                      <Globe className="w-3.5 h-3.5 text-[#7C3AED]" />
                      <span>
                        {movie.originalLanguage &&
                        movie.originalLanguage.toLowerCase() !== movie.language.toLowerCase()
                          ? `${movie.language} (Original: ${movie.originalLanguage})`
                          : movie.language}
                      </span>
                    </span>
                  </>
                )}
                {movie.rating && (
                  <>
                    <span className="cv-mdp-dot text-white/25" aria-hidden="true">·</span>
                    <span className="cv-mdp-rating-badge px-1.5 py-0.5 border border-white/20 bg-[#141017] rounded text-[11px] font-semibold text-white">
                      {movie.rating}
                    </span>
                  </>
                )}
              </div>

              <div className="flex items-center gap-2 flex-wrap">
                {(movie.genres && movie.genres.length > 0 ? movie.genres : ['Movies']).map(g => (
                  <a
                    key={g}
                    href={getGenrePath(g)}
                    onClick={(e) => handleLinkClick(e, getGenrePath(g))}
                    className="cv-mdp-genre-pill px-3 py-1.5 rounded-xl bg-[#141017] hover:bg-[#7C3AED]/20 border border-white/15 hover:border-[#7C3AED]/60 text-white text-xs font-semibold transition-colors"
                  >
                    {g}
                  </a>
                ))}
              </div>

              <p className="cv-mdp-synopsis text-sm sm:text-base text-[#B8B4BC] leading-relaxed max-w-3xl whitespace-pre-line">
                {movie.synopsis?.trim() ||
                  `${movie.title} (${movie.releaseYear || 'Feature'}) is available in the CINEVERSE discovery catalog.`}
              </p>

              <div className="cv-mdp-actions flex items-center gap-3 flex-wrap pt-2">
                {loadingStream ? (
                  <div className="cv-mdp-status-pill px-5 py-3 rounded-xl bg-[#141017] text-[#B8B4BC] font-semibold text-xs border border-white/10 min-h-[46px] flex items-center">
                    Checking watch options...
                  </div>
                ) : isMovieUnreleased(movie, streamingConfig) || (!hasAuthorizedStream && !isIncompatibleStream) ? (
                  <>
                    <NotifyMeButton movie={movie} size="default" showConfirmation />
                    <div className="cv-mdp-status-pill px-4 py-3 rounded-xl bg-[#7C3AED]/15 text-[#DDD6FE] font-semibold text-xs flex items-center gap-2 border border-[#8B5CF6]/40 min-h-[46px]">
                      <Bell className="w-4 h-4 text-[#A78BFA] shrink-0" />
                      <span>
                        Upcoming{movie.releaseDate ? ` · ${movie.releaseDate}` : movie.releaseYear ? ` · ${movie.releaseYear}` : ''}
                      </span>
                    </div>
                  </>
                ) : (
                  <button
                    type="button"
                    onClick={() => onPlay(movie, firstPlayableEp?.sIdx ?? 0, firstPlayableEp?.eIdx ?? 0)}
                    className="cv-mdp-primary-cta cine-btn-primary px-7 py-3.5 rounded-xl text-white font-bold uppercase tracking-wider text-xs sm:text-sm flex items-center gap-2 min-h-[48px] hover:scale-[1.02] cursor-pointer"
                  >
                    <Play className="w-4 h-4 fill-white" />
                    <span>Watch Now</span>
                  </button>
                )}

                {trailerEmbedUrl && (
                  <button
                    type="button"
                    onClick={() => setShowTrailer(prev => !prev)}
                    className="cv-mdp-secondary-cta cine-btn-secondary px-5 py-3.5 rounded-xl text-xs sm:text-sm font-semibold uppercase tracking-wider flex items-center gap-2 min-h-[48px]"
                  >
                    <Play className="w-4 h-4 text-[#7C3AED]" />
                    <span>{showTrailer ? 'Hide Trailer' : 'Watch Trailer'}</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => toggleWatchlist(movie.id)}
                  className="cv-mdp-secondary-cta cine-btn-secondary px-5 py-3.5 rounded-xl text-xs sm:text-sm font-semibold flex items-center gap-2 min-h-[48px]"
                >
                  {saved ? <Check className="w-4 h-4 text-emerald-400" /> : <Bookmark className="cv-mdp-watchlist-icon w-4 h-4 text-[#7C3AED]" />}
                  <span>{saved ? 'In Watchlist' : 'Watchlist'}</span>
                </button>

                {!loadingStream && !isMovieUnreleased(movie, streamingConfig) && (hasAuthorizedStream || isIncompatibleStream) && (
                <button
                  type="button"
                  disabled={downloadBusy}
                  data-testid="detail-download-button"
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
                  className="cv-mdp-secondary-cta cine-btn-secondary px-5 py-3.5 rounded-xl text-xs sm:text-sm font-semibold flex items-center gap-2 min-h-[48px] cursor-pointer"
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
                <div className="p-3 rounded-xl bg-[#7C3AED]/15 border border-[#8B5CF6]/35 text-xs text-white flex items-center justify-between gap-2 max-w-2xl">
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

              {isIncompatibleStream && effectivePrimaryPlayback?.errorMessage && (
                <div className="cv-mdp-warning p-3.5 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-200 text-xs flex items-start gap-2.5 max-w-2xl">
                  <VideoOff className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                  <span>{effectivePrimaryPlayback.errorMessage}</span>
                </div>
              )}

              {isPrimaryExternalShare && (
                <p className="text-xs text-[#B8B4BC] max-w-2xl">
                  Note: Watch links marked {externalProviderLabel} open on an independent third-party platform governed by its own{' '}
                  <a
                    href="/terms"
                    onClick={(e) => handleLinkClick(e, '/terms')}
                    className="text-white underline underline-offset-4 hover:text-[#A78BFA]"
                  >
                    Terms
                  </a>{' '}
                  and{' '}
                  <a
                    href="/privacy-policy"
                    onClick={(e) => handleLinkClick(e, '/privacy-policy')}
                    className="text-white underline underline-offset-4 hover:text-[#A78BFA]"
                  >
                    Privacy Policy
                  </a>
                  .
                </p>
              )}
            </div>
          </div>

          {showTrailer && trailerEmbedUrl && (
            <div className="rounded-2xl overflow-hidden border border-white/15 bg-black aspect-video shadow-2xl">
              <iframe
                src={trailerEmbedUrl}
                title={`${movie.title} Official Trailer`}
                className="w-full h-full"
                allow="autoplay; encrypted-media; fullscreen"
                allowFullScreen
              />
            </div>
          )}
        </div>
      </div>

      {/* Metadata Strip, Episodes, Cast, Reviews & Related Movies */}
      <div className="max-w-[1440px] 2xl:max-w-[1600px] mx-auto px-4 sm:px-6 md:px-12 pt-8 sm:pt-10 flex flex-col gap-8 sm:gap-10">
        {/* Section Tabs */}
        <div
          role="tablist"
          aria-label="Title Details Sections"
          className="cv-mdp-tabs flex items-center gap-2 bg-[#141017]/90 backdrop-blur-xl p-1.5 rounded-2xl border border-white/10 overflow-x-auto max-w-full self-start"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'overview'}
            onClick={() => setActiveTab('overview')}
            className={`min-h-[40px] px-4 py-2 rounded-xl text-xs font-bold whitespace-nowrap transition-all ${
              activeTab === 'overview'
                ? 'cine-btn-primary text-white shadow-md shadow-[#7C3AED]/25'
                : 'text-[#B8B4BC] hover:text-white hover:bg-white/5'
            }`}
          >
            Overview
          </button>

          {movie.type === 'tv' && movie.seasons && movie.seasons.length > 0 && (
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'episodes'}
              onClick={() => setActiveTab('episodes')}
              className={`min-h-[40px] px-4 py-2 rounded-xl text-xs font-bold whitespace-nowrap transition-all flex items-center gap-1.5 ${
                activeTab === 'episodes'
                  ? 'cine-btn-primary text-white shadow-md shadow-[#7C3AED]/25'
                  : 'text-[#B8B4BC] hover:text-white hover:bg-white/5'
              }`}
            >
              <Layers className="w-3.5 h-3.5" />
              <span>Episodes</span>
            </button>
          )}

          {movie.cast && movie.cast.length > 0 && (
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'cast'}
              onClick={() => setActiveTab('cast')}
              className={`min-h-[40px] px-4 py-2 rounded-xl text-xs font-bold whitespace-nowrap transition-all flex items-center gap-1.5 ${
                activeTab === 'cast'
                  ? 'cine-btn-primary text-white shadow-md shadow-[#7C3AED]/25'
                  : 'text-[#B8B4BC] hover:text-white hover:bg-white/5'
              }`}
            >
              <Users className="w-3.5 h-3.5" />
              <span>Cast</span>
            </button>
          )}

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'reviews'}
            onClick={() => setActiveTab('reviews')}
            className={`min-h-[40px] px-4 py-2 rounded-xl text-xs font-bold whitespace-nowrap transition-all flex items-center gap-1.5 ${
              activeTab === 'reviews'
                ? 'cv-liquid-active text-white'
                : 'text-[#B8B4BC] hover:text-white hover:bg-white/5'
            }`}
          >
            <Star className="w-3.5 h-3.5 text-amber-400 fill-amber-400" />
            <span>Reviews</span>
            {reviewStats && reviewStats.totalReviews > 0 && (
              <span className="font-mono tabular-nums text-[11px] opacity-90">
                ({reviewStats.totalReviews})
              </span>
            )}
          </button>
        </div>

        {activeTab === 'overview' && (
        <>
        <section className="cine-card-glass rounded-2xl p-5 sm:p-6 grid grid-cols-2 sm:grid-cols-5 gap-5 text-xs">
          <div className="flex flex-col gap-1">
            <h2 className="text-[#B8B4BC] font-semibold uppercase tracking-wider text-[11px]">Title</h2>
            <p className="text-white font-bold truncate">{movie.title}</p>
          </div>
          <div className="flex flex-col gap-1">
            <h2 className="text-[#B8B4BC] font-semibold uppercase tracking-wider text-[11px]">Release Year</h2>
            <p className="text-white font-bold tabular-nums">{movie.releaseYear || 'N/A'}</p>
          </div>
          <div className="flex flex-col gap-1">
            <h2 className="text-[#B8B4BC] font-semibold uppercase tracking-wider text-[11px]">Duration</h2>
            <p className="text-white font-bold">{movie.runtime || movie.duration || 'Feature Film'}</p>
          </div>
          <div className="flex flex-col gap-1">
            <h2 className="text-[#B8B4BC] font-semibold uppercase tracking-wider text-[11px]">Language</h2>
            <p className="text-white font-bold">
              {movie.originalLanguage &&
              movie.language &&
              movie.originalLanguage.toLowerCase() !== movie.language.toLowerCase()
                ? `${movie.language} (Original: ${movie.originalLanguage})`
                : movie.language || movie.originalLanguage || 'English'}
            </p>
          </div>
          <div className="flex flex-col gap-1">
            <h2 className="text-[#B8B4BC] font-semibold uppercase tracking-wider text-[11px]">Director / Creator</h2>
            <p className="text-white font-bold">{movie.director || 'CINEVERSE Catalog'}</p>
          </div>
        </section>

        {/* Country & Streaming Availability Context */}
        <section className="cine-card-glass rounded-2xl px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
          <div className="flex items-start sm:items-center gap-2.5 text-[#B8B4BC]">
            <Globe className="w-4 h-4 text-[#7C3AED] shrink-0 mt-0.5 sm:mt-0" />
            <span>
              Viewing Region: <strong className="text-white">{currentRegion.label}</strong> —{' '}
              {hasAuthorizedStream
                ? isPrimaryExternalShare
                  ? `External ${externalProviderLabel} watch link configured; regional access depends on third-party link availability.`
                  : 'Authorized stream link configured; catalog details remain accessible worldwide.'
                : isIncompatibleStream
                  ? effectivePrimaryPlayback?.errorMessage || 'Configured link format is incompatible with direct playback.'
                  : 'Catalog metadata is accessible worldwide; external streaming link is currently pending.'}
            </span>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <label htmlFor="detail-region-select" className="text-[11px] font-semibold text-[#B8B4BC]">
              Country:
            </label>
            <select
              id="detail-region-select"
              value={regionCode}
              onChange={(e) => updateRegion(e.target.value)}
              className="cv-mdp-region-select bg-[#09090D] border border-white/15 rounded-lg px-2.5 py-1.5 text-xs text-white focus:outline-none focus:border-[#7C3AED]"
            >
              {regions.map(r => (
                <option key={r.code} value={r.code}>
                  {r.label}
                </option>
              ))}
            </select>
          </div>
        </section>

        {movie.type === 'tv' && movie.seasons && movie.seasons.length > 0 && (
          <section className="flex flex-col gap-5">
            <div className="flex items-center justify-between gap-4 flex-wrap">
              <h2 className="cine-section-heading text-2xl sm:text-3xl text-white flex items-center gap-2.5">
                <Layers className="w-5 h-5 text-[#7C3AED]" />
                <span>Seasons &amp; Episodes</span>
              </h2>
              <div className="flex items-center gap-2 flex-wrap">
                {movie.seasons.map((s, idx) => (
                  <button
                    key={s.seasonNumber}
                    type="button"
                    onClick={() => setSelectedSeason(idx)}
                    className={`px-3.5 py-2 rounded-xl text-xs font-semibold transition-colors min-h-[40px] ${
                      selectedSeason === idx
                        ? 'cine-btn-primary text-white'
                        : 'cine-btn-secondary text-[#B8B4BC]'
                    }`}
                  >
                    {s.title}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {(movie.seasons[selectedSeason]?.episodes || []).map((ep, epIdx) => {
                const seasonNumber = movie.seasons![selectedSeason].seasonNumber;
                const epPlayback = resolvePlaybackTarget(
                  movie,
                  streamingConfig,
                  seasonNumber,
                  ep.episodeNumber
                );
                const epThumb = getOptimizedImageUrl(ep.thumbnail || rawBackdrop, 360);
                return (
                  <div
                    key={ep.episodeNumber}
                    className="cine-card-glass flex items-center gap-4 p-4 rounded-2xl"
                  >
                    {epThumb ? (
                      <img
                        src={epThumb}
                        alt={`${movie.title} — ${ep.title}`}
                        width={112}
                        height={64}
                        loading="lazy"
                        decoding="async"
                        className="w-24 sm:w-28 h-16 rounded-xl object-cover shrink-0 bg-[#141017]"
                        referrerPolicy="no-referrer"
                      />
                    ) : (
                      <div className="w-24 sm:w-28 h-16 rounded-xl bg-[#141017] flex items-center justify-center shrink-0">
                        <Tv className="w-5 h-5 text-[#7C3AED]/60" />
                      </div>
                    )}
                    <div className="flex-1 min-w-0">
                      <h3 className="text-sm font-bold text-white truncate">
                        {ep.episodeNumber}. {ep.title}
                      </h3>
                      <p className="text-xs text-[#B8B4BC] line-clamp-2 mt-0.5">
                        {ep.synopsis || ep.duration}
                      </p>
                    </div>
                    {epPlayback.hasSource && (
                      <button
                        type="button"
                        onClick={() => onPlay(movie, selectedSeason, epIdx)}
                        className="cine-btn-primary p-3 rounded-xl text-white shrink-0 min-h-[44px] min-w-[44px] flex items-center justify-center cursor-pointer"
                        aria-label={`Watch ${ep.title}`}
                      >
                        <Play className="w-4 h-4 fill-white" />
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </section>
        )}

        {movie.cast && movie.cast.length > 0 && (
          <section className="flex flex-col gap-4">
            <h2 className="cine-section-heading text-2xl sm:text-3xl text-white flex items-center gap-2.5">
              <Users className="w-5 h-5 text-[#7C3AED]" />
              <span>Featured Cast</span>
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
              {movie.cast.map((actor, idx) => (
                <div
                  key={`${actor.name}-${idx}`}
                  className="cine-card-glass flex items-center gap-3 p-3.5 rounded-2xl"
                >
                  {actor.avatar ? (
                    <img
                      src={actor.avatar}
                      alt={`${actor.name} as ${actor.role}`}
                      width={48}
                      height={48}
                      loading="lazy"
                      decoding="async"
                      className="w-12 h-12 rounded-xl object-cover shrink-0 bg-[#141017]"
                      referrerPolicy="no-referrer"
                    />
                  ) : (
                    <div className="cv-mdp-placeholder-avatar w-12 h-12 rounded-xl bg-white/5 flex items-center justify-center text-xs font-bold text-[#B8B4BC] shrink-0">
                      {actor.name?.[0] || '?'}
                    </div>
                  )}
                  <div className="min-w-0">
                    <h3 className="text-sm font-bold text-white truncate">{actor.name}</h3>
                    <p className="text-xs text-[#B8B4BC] truncate">{actor.role}</p>
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}

        <MovieSocialSection movieId={movie.id} />
        </>
        )}

        {activeTab === 'episodes' && movie.type === 'tv' && movie.seasons && movie.seasons.length > 0 && (
          <section className="flex flex-col gap-5">
            <div className="flex items-center justify-between gap-4 flex-wrap">
              <h2 className="cine-section-heading text-2xl sm:text-3xl text-white flex items-center gap-2.5">
                <Layers className="w-5 h-5 text-[#7C3AED]" />
                <span>Seasons &amp; Episodes</span>
              </h2>
              <div className="flex items-center gap-2 flex-wrap">
                {movie.seasons.map((s, idx) => (
                  <button
                    key={s.seasonNumber}
                    type="button"
                    onClick={() => setSelectedSeason(idx)}
                    className={`px-3.5 py-2 rounded-xl text-xs font-semibold transition-colors min-h-[40px] ${
                      selectedSeason === idx
                        ? 'cine-btn-primary text-white'
                        : 'cine-btn-secondary text-[#B8B4BC]'
                    }`}
                  >
                    {s.title}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {(movie.seasons[selectedSeason]?.episodes || []).map((ep, epIdx) => {
                const seasonNumber = movie.seasons![selectedSeason].seasonNumber;
                const epPlayback = resolvePlaybackTarget(
                  movie,
                  streamingConfig,
                  seasonNumber,
                  ep.episodeNumber
                );
                const epThumb = getOptimizedImageUrl(ep.thumbnail || rawBackdrop, 360);
                return (
                  <div
                    key={ep.episodeNumber}
                    className="cine-card-glass flex items-center gap-4 p-4 rounded-2xl"
                  >
                    {epThumb ? (
                      <img
                        src={epThumb}
                        alt={`${movie.title} — ${ep.title}`}
                        width={112}
                        height={64}
                        loading="lazy"
                        decoding="async"
                        className="w-24 sm:w-28 h-16 rounded-xl object-cover shrink-0 bg-[#141017]"
                        referrerPolicy="no-referrer"
                      />
                    ) : (
                      <div className="w-24 sm:w-28 h-16 rounded-xl bg-[#141017] flex items-center justify-center shrink-0">
                        <Tv className="w-5 h-5 text-[#7C3AED]/60" />
                      </div>
                    )}
                    <div className="flex-1 min-w-0">
                      <h3 className="text-sm font-bold text-white truncate">
                        {ep.episodeNumber}. {ep.title}
                      </h3>
                      <p className="text-xs text-[#B8B4BC] line-clamp-2 mt-0.5">
                        {ep.synopsis || ep.duration}
                      </p>
                    </div>
                    {epPlayback.hasSource && (
                      <button
                        type="button"
                        onClick={() => onPlay(movie, selectedSeason, epIdx)}
                        className="cine-btn-primary p-3 rounded-xl text-white shrink-0 min-h-[44px] min-w-[44px] flex items-center justify-center cursor-pointer"
                        aria-label={`Watch ${ep.title}`}
                      >
                        <Play className="w-4 h-4 fill-white" />
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </section>
        )}

        {activeTab === 'cast' && movie.cast && movie.cast.length > 0 && (
          <section className="flex flex-col gap-4">
            <h2 className="cine-section-heading text-2xl sm:text-3xl text-white flex items-center gap-2.5">
              <Users className="w-5 h-5 text-[#7C3AED]" />
              <span>Featured Cast</span>
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
              {movie.cast.map((actor, idx) => (
                <div
                  key={`${actor.name}-${idx}`}
                  className="cine-card-glass flex items-center gap-3 p-3.5 rounded-2xl"
                >
                  {actor.avatar ? (
                    <img
                      src={actor.avatar}
                      alt={`${actor.name} as ${actor.role}`}
                      width={48}
                      height={48}
                      loading="lazy"
                      decoding="async"
                      className="w-12 h-12 rounded-xl object-cover shrink-0 bg-[#141017]"
                      referrerPolicy="no-referrer"
                    />
                  ) : (
                    <div className="cv-mdp-placeholder-avatar w-12 h-12 rounded-xl bg-white/5 flex items-center justify-center text-xs font-bold text-[#B8B4BC] shrink-0">
                      {actor.name?.[0] || '?'}
                    </div>
                  )}
                  <div className="min-w-0">
                    <h3 className="text-sm font-bold text-white truncate">{actor.name}</h3>
                    <p className="text-xs text-[#B8B4BC] truncate">{actor.role}</p>
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}

        {activeTab === 'reviews' && (
          <MovieReviewsSection movie={movie} onStatsUpdate={setReviewStats} />
        )}

        {/* Adsterra: 300x250 Medium Rectangle below movie info/tabs (default OFF) */}
        <AdsterraSlot
          unitId="banner_300x250"
          className="w-full py-2"
        />

        {relatedMovies.length > 0 && (
          <section className="cv-mdp-related-divider flex flex-col gap-5 pt-6 border-t border-white/10">
            <div className="flex items-center justify-between gap-4 flex-wrap">
              <h2 className="cine-section-heading text-2xl sm:text-3xl text-white">
                More Like This
              </h2>
              <a
                href="/collections/free-movies"
                onClick={(e) => handleLinkClick(e, '/collections/free-movies')}
                className="cv-mdp-explore-link text-xs font-semibold text-[#7C3AED] dark:text-[#A78BFA] hover:opacity-80 underline underline-offset-4"
              >
                Explore Full Catalog
              </a>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 2xl:grid-cols-7 gap-3.5 sm:gap-5">
              {relatedMovies.map(rel => (
                <MovieCard
                  key={rel.id}
                  movie={rel}
                  fluid
                  onSelect={onSelectMovie}
                  onPlay={(m) => onPlay(m)}
                />
              ))}
            </div>
          </section>
        )}

        <div className="cv-mdp-canonical text-xs text-[#B8B4BC]/60 font-mono">
          Canonical URL: {currentPath}
        </div>
      </div>
    </article>
  );
};
