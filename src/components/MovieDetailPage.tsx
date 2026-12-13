import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  Bookmark,
  Check,
  ChevronRight,
  ExternalLink,
  Film,
  Globe,
  Layers,
  Play,
  Star,
  Tv,
  Users,
  VideoOff
} from 'lucide-react';
import { MovieItem, StreamingConfig } from '../types/movie';
import { useAuth } from '../context/AuthContext';
import {
  getStreamingConfig,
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
  const { isInWatchlist, toggleWatchlist } = useAuth();
  const { regionCode, currentRegion, regions, updateRegion } = useRegionPreference();
  const [selectedSeason, setSelectedSeason] = useState(0);
  const [streamingConfig, setStreamingConfig] = useState<StreamingConfig | null>(null);
  const [loadingStream, setLoadingStream] = useState(true);
  const [showTrailer, setShowTrailer] = useState(false);
  const [posterFailed, setPosterFailed] = useState(false);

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
      const cfg = await getStreamingConfig(movie.id);
      if (mounted) {
        setStreamingConfig(cfg);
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
      <div className="max-w-4xl mx-auto px-4 sm:px-6 py-20 text-center flex flex-col items-center gap-5">
        <div className="w-16 h-16 rounded-2xl bg-[#141017] border border-[#E50935]/40 flex items-center justify-center text-[#E50935]">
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
    <article className="pb-16 bg-[#09090D]">
      {/* Cinematic Backdrop Hero Header */}
      <div className="relative border-b border-white/10 bg-[#09090D] overflow-hidden">
        {optimizedBackdrop ? (
          <div className="absolute inset-0 z-0 opacity-35">
            <img
              src={optimizedBackdrop}
              alt={getDescriptiveBackdropAlt(movie)}
              width={1280}
              height={720}
              fetchPriority="high"
              decoding="async"
              className="w-full h-full object-cover object-center"
              referrerPolicy="no-referrer"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-[#09090D] via-[#09090D]/80 to-[#09090D]/45" />
            <div className="absolute inset-0 bg-gradient-to-r from-[#09090D] via-[#141017]/65 to-transparent" />
          </div>
        ) : (
          <div
            aria-hidden="true"
            className="absolute inset-0 z-0"
            style={{
              background:
                'radial-gradient(ellipse 65% 70% at 75% 35%, rgba(229, 9, 53, 0.16), rgba(9, 9, 13, 0.96) 70%)'
            }}
          />
        )}

        <div className="relative z-10 max-w-[1440px] 2xl:max-w-[1600px] mx-auto px-4 sm:px-6 md:px-12 pt-6 sm:pt-7 pb-10 sm:pb-12 flex flex-col gap-6">
          {/* Breadcrumb Trail */}
          <nav aria-label="Breadcrumb" className="flex items-center gap-2 text-xs text-[#B8B4BC] flex-wrap">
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
            <span className="text-[#F04478] font-semibold truncate max-w-[180px] sm:max-w-none">
              {movie.title}
            </span>
          </nav>

          <div>
            <a
              href={movie.type === 'tv' ? '/tv-series' : '/movies'}
              onClick={(e) => handleLinkClick(e, movie.type === 'tv' ? '/tv-series' : '/movies')}
              className="cine-btn-secondary inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-semibold min-h-[42px]"
            >
              <ArrowLeft className="w-3.5 h-3.5 text-[#E50935]" />
              <span>Back to {movie.type === 'tv' ? 'TV Series' : 'Movies'}</span>
            </a>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-12 gap-7 sm:gap-8 items-start">
            {/* Poster Frame */}
            <div className="md:col-span-4 lg:col-span-3 max-w-[230px] sm:max-w-[250px] mx-auto md:mx-0 w-full">
              <div className="aspect-[2/3] w-full rounded-2xl overflow-hidden bg-[#141017] border border-white/15 shadow-[0_24px_60px_-14px_rgba(0,0,0,0.95),0_0_32px_-12px_rgba(229,9,53,0.4)]">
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
                  <div className="w-full h-full flex flex-col items-center justify-center text-[#B8B4BC] p-6 text-center gap-2.5 bg-gradient-to-br from-[#19151B] to-[#09090D]">
                    {movie.type === 'tv' ? <Tv className="w-10 h-10 text-[#E50935]" /> : <Film className="w-10 h-10 text-[#E50935]" />}
                    <span className="font-cinema text-xl uppercase text-white">{movie.title}</span>
                  </div>
                )}
              </div>
            </div>

            {/* Metadata & Actions */}
            <div className="md:col-span-8 lg:col-span-9 flex flex-col gap-4">
              <div className="flex items-center gap-2.5 text-xs font-semibold text-[#F04478] uppercase tracking-[0.2em]">
                <span>{movie.type === 'tv' ? 'CINEVERSE Series' : 'CINEVERSE Cinema'}</span>
              </div>

              <h1 className="font-cinema uppercase text-white text-[clamp(2.4rem,5.2vw,4.75rem)] leading-[0.94] drop-shadow-[0_6px_26px_rgba(0,0,0,0.9)] text-balance">
                {movie.title}
              </h1>

              <div className="flex items-center gap-x-2.5 gap-y-1 text-xs sm:text-sm font-medium text-[#B8B4BC] flex-wrap">
                {typeof movie.imdbRating === 'number' && movie.imdbRating > 0 && (
                  <>
                    <span className="inline-flex items-center gap-1 text-amber-400 font-semibold">
                      <Star className="w-3.5 h-3.5 fill-amber-400" />
                      <span>{movie.imdbRating} IMDb</span>
                    </span>
                    <span className="text-white/25" aria-hidden="true">·</span>
                  </>
                )}
                {movie.releaseYear && <span className="text-white">{movie.releaseYear}</span>}
                <span className="text-white/25" aria-hidden="true">·</span>
                <span>{movie.runtime || movie.duration || 'Feature Film'}</span>
                {movie.language && (
                  <>
                    <span className="text-white/25" aria-hidden="true">·</span>
                    <span className="inline-flex items-center gap-1 text-white">
                      <Globe className="w-3.5 h-3.5 text-[#E50935]" />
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
                    <span className="text-white/25" aria-hidden="true">·</span>
                    <span className="px-1.5 py-0.5 border border-white/20 bg-[#141017] rounded text-[11px] font-semibold text-white">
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
                    className="px-3 py-1.5 rounded-xl bg-[#141017] hover:bg-[#E50935]/20 border border-white/15 hover:border-[#E50935]/60 text-white text-xs font-semibold transition-colors"
                  >
                    {g}
                  </a>
                ))}
              </div>

              <p className="text-sm sm:text-base text-[#B8B4BC] leading-relaxed max-w-3xl whitespace-pre-line">
                {movie.synopsis?.trim() ||
                  `${movie.title} (${movie.releaseYear || 'Feature'}) is available in the CINEVERSE discovery catalog.`}
              </p>

              <div className="flex items-center gap-3 flex-wrap pt-2">
                {loadingStream ? (
                  <div className="px-5 py-3 rounded-xl bg-[#141017] text-[#B8B4BC] font-semibold text-xs border border-white/10 min-h-[46px] flex items-center">
                    Checking watch options...
                  </div>
                ) : isPrimaryExternalShare ? (
                  <a
                    href={effectivePrimaryPlayback!.streamUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="cine-btn-primary px-7 py-3.5 rounded-xl text-white font-bold uppercase tracking-wider text-xs sm:text-sm flex items-center gap-2 min-h-[48px] hover:scale-[1.02]"
                  >
                    <ExternalLink className="w-4 h-4" />
                    <span>
                      {effectivePrimaryPlayback?.mode === 'terabox_share'
                        ? 'Watch via TeraBox'
                        : `Open on ${externalProviderLabel}`}
                    </span>
                  </a>
                ) : hasAuthorizedStream ? (
                  <button
                    type="button"
                    onClick={() => onPlay(movie, firstPlayableEp?.sIdx ?? 0, firstPlayableEp?.eIdx ?? 0)}
                    className="cine-btn-primary px-7 py-3.5 rounded-xl text-white font-bold uppercase tracking-wider text-xs sm:text-sm flex items-center gap-2 min-h-[48px] hover:scale-[1.02]"
                  >
                    <Play className="w-4 h-4 fill-white" />
                    <span>Watch Now</span>
                  </button>
                ) : (
                  <div className="px-5 py-3 rounded-xl bg-[#141017] text-[#B8B4BC] font-semibold text-xs flex items-center gap-2 border border-white/15 min-h-[48px]">
                    <VideoOff className="w-4 h-4 text-amber-400 shrink-0" />
                    <span>External Streaming Link Pending</span>
                  </div>
                )}

                {trailerEmbedUrl && (
                  <button
                    type="button"
                    onClick={() => setShowTrailer(prev => !prev)}
                    className="cine-btn-secondary px-5 py-3.5 rounded-xl text-xs sm:text-sm font-semibold uppercase tracking-wider flex items-center gap-2 min-h-[48px]"
                  >
                    <Play className="w-4 h-4 text-[#E50935]" />
                    <span>{showTrailer ? 'Hide Trailer' : 'Watch Trailer'}</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => toggleWatchlist(movie.id)}
                  className="cine-btn-secondary px-5 py-3.5 rounded-xl text-xs sm:text-sm font-semibold flex items-center gap-2 min-h-[48px]"
                >
                  {saved ? <Check className="w-4 h-4 text-emerald-400" /> : <Bookmark className="w-4 h-4 text-[#E50935]" />}
                  <span>{saved ? 'In Watchlist' : 'Watchlist'}</span>
                </button>
              </div>

              {isPrimaryExternalShare && (
                <p className="text-xs text-[#B8B4BC] max-w-2xl">
                  Note: Watch links marked {externalProviderLabel} open on an independent third-party platform governed by its own{' '}
                  <a
                    href="/terms"
                    onClick={(e) => handleLinkClick(e, '/terms')}
                    className="text-white underline underline-offset-4 hover:text-[#F04478]"
                  >
                    Terms
                  </a>{' '}
                  and{' '}
                  <a
                    href="/privacy-policy"
                    onClick={(e) => handleLinkClick(e, '/privacy-policy')}
                    className="text-white underline underline-offset-4 hover:text-[#F04478]"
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
            <Globe className="w-4 h-4 text-[#E50935] shrink-0 mt-0.5 sm:mt-0" />
            <span>
              Viewing Region: <strong className="text-white">{currentRegion.label}</strong> —{' '}
              {hasAuthorizedStream
                ? isPrimaryExternalShare
                  ? `External ${externalProviderLabel} watch link configured; regional access depends on third-party link availability.`
                  : 'Authorized stream link configured; catalog details remain accessible worldwide.'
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
              className="bg-[#09090D] border border-white/15 rounded-lg px-2.5 py-1.5 text-xs text-white focus:outline-none focus:border-[#E50935]"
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
                <Layers className="w-5 h-5 text-[#E50935]" />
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
                const epPlayback = resolvePlaybackTarget(
                  movie,
                  streamingConfig,
                  movie.seasons![selectedSeason].seasonNumber,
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
                        <Tv className="w-5 h-5 text-[#E50935]/60" />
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
                    {epPlayback.hasSource &&
                      (epPlayback.mode === 'terabox_share' || epPlayback.mode === 'external_share' ? (
                        <a
                          href={epPlayback.streamUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="cine-btn-primary p-3 rounded-xl text-white shrink-0 min-h-[44px] min-w-[44px] flex items-center justify-center"
                          aria-label={`Open ${ep.title} on ${epPlayback.providerName || 'Platform'}`}
                        >
                          <ExternalLink className="w-4 h-4" />
                        </a>
                      ) : (
                        <button
                          type="button"
                          onClick={() => onPlay(movie, selectedSeason, epIdx)}
                          className="cine-btn-primary p-3 rounded-xl text-white shrink-0 min-h-[44px] min-w-[44px] flex items-center justify-center"
                          aria-label={`Play ${ep.title}`}
                        >
                          <Play className="w-4 h-4 fill-white" />
                        </button>
                      ))}
                  </div>
                );
              })}
            </div>
          </section>
        )}

        {movie.cast && movie.cast.length > 0 && (
          <section className="flex flex-col gap-4">
            <h2 className="cine-section-heading text-2xl sm:text-3xl text-white flex items-center gap-2.5">
              <Users className="w-5 h-5 text-[#E50935]" />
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
                    <div className="w-12 h-12 rounded-xl bg-white/5 flex items-center justify-center text-xs font-bold text-[#B8B4BC] shrink-0">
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

        {movie.reviews && movie.reviews.length > 0 && (
          <section className="flex flex-col gap-4">
            <h2 className="cine-section-heading text-2xl sm:text-3xl text-white flex items-center gap-2.5">
              <Star className="w-5 h-5 text-amber-400 fill-amber-400" />
              <span>Viewer Reviews</span>
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {movie.reviews.map(rev => (
                <div
                  key={rev.id}
                  className="cine-card-glass p-5 rounded-2xl flex flex-col gap-2"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-bold text-white">{rev.author}</span>
                    <span className="text-xs text-amber-400 font-semibold">{rev.rating}/5</span>
                  </div>
                  <p className="text-xs sm:text-sm text-[#B8B4BC] leading-relaxed">{rev.comment}</p>
                </div>
              ))}
            </div>
          </section>
        )}

        <MovieSocialSection movieId={movie.id} />

        {relatedMovies.length > 0 && (
          <section className="flex flex-col gap-5 pt-6 border-t border-white/10">
            <div className="flex items-center justify-between gap-4 flex-wrap">
              <h2 className="cine-section-heading text-2xl sm:text-3xl text-white">
                More Like This
              </h2>
              <a
                href="/collections/free-movies"
                onClick={(e) => handleLinkClick(e, '/collections/free-movies')}
                className="text-xs font-semibold text-[#F04478] hover:text-white underline underline-offset-4"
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

        <div className="text-xs text-[#B8B4BC]/60 font-mono">
          Canonical URL: {currentPath}
        </div>
      </div>
    </article>
  );
};
