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
import { MovieCard } from './MovieCard';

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
  const [selectedSeason, setSelectedSeason] = useState(0);
  const [streamingConfig, setStreamingConfig] = useState<StreamingConfig | null>(null);
  const [loadingStream, setLoadingStream] = useState(true);
  const [showTrailer, setShowTrailer] = useState(false);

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
        <div className="w-16 h-16 rounded-2xl bg-[#dc143c]/20 border border-red-500/30 flex items-center justify-center text-pink-400">
          <Film className="w-8 h-8" />
        </div>
        <h1 className="text-2xl sm:text-4xl font-extrabold text-white tracking-tight">
          Title Not Found
        </h1>
        <p className="text-sm text-slate-300 max-w-md leading-relaxed">
          The requested movie or TV series is not available or has not been published yet. Browse our public catalog to discover available titles.
        </p>
        <div className="flex items-center gap-3 flex-wrap justify-center pt-2">
          <a
            href="/"
            onClick={(e) => handleLinkClick(e, '/')}
            className="cine-btn-primary px-5 py-2.5 rounded-xl text-white text-xs font-bold transition-all"
          >
            Back to Home
          </a>
          <a
            href="/movies"
            onClick={(e) => handleLinkClick(e, '/movies')}
            className="px-5 py-2.5 rounded-xl bg-white/10 hover:bg-white/15 text-white text-xs font-semibold border border-white/10 transition-colors"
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
  const isPrimaryTeraBoxShare =
    Boolean(effectivePrimaryPlayback?.hasSource) &&
    effectivePrimaryPlayback?.mode === 'terabox_share' &&
    Boolean(effectivePrimaryPlayback?.streamUrl);

  const rawPoster = movie.posterUrl || movie.backdropUrl || '';
  const rawBackdrop = movie.backdropUrl || movie.posterUrl || '';
  const optimizedPoster = getOptimizedImageUrl(rawPoster, 500);
  const posterSrcSet = getOptimizedSrcSet(rawPoster, [320, 480, 640]);
  const optimizedBackdrop = getOptimizedImageUrl(rawBackdrop, 1280);
  const currentPath = getMovieCanonicalPath(movie);

  return (
    <article className="pb-16">
      {/* Backdrop Hero Header */}
      <div className="relative border-b border-red-500/15 bg-[#090205] overflow-hidden">
        {optimizedBackdrop && (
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
            <div className="absolute inset-0 bg-gradient-to-t from-[#070204] via-[#070204]/80 to-[#070204]/50" />
          </div>
        )}

        <div className="relative z-10 max-w-6xl mx-auto px-4 sm:px-6 pt-8 pb-12 flex flex-col gap-6">
          {/* Visible Breadcrumb Trail */}
          <nav aria-label="Breadcrumb" className="flex items-center gap-2 text-xs text-slate-300 flex-wrap">
            <a
              href="/"
              onClick={(e) => handleLinkClick(e, '/')}
              className="hover:text-white transition-colors"
            >
              Home
            </a>
            <ChevronRight className="w-3.5 h-3.5 text-slate-500" />
            <a
              href={movie.type === 'tv' ? '/tv-series' : '/movies'}
              onClick={(e) => handleLinkClick(e, movie.type === 'tv' ? '/tv-series' : '/movies')}
              className="hover:text-white transition-colors"
            >
              {movie.type === 'tv' ? 'TV Series' : 'Movies'}
            </a>
            {movie.genres?.[0] && (
              <>
                <ChevronRight className="w-3.5 h-3.5 text-slate-500" />
                <a
                  href={getGenrePath(movie.genres[0])}
                  onClick={(e) => handleLinkClick(e, getGenrePath(movie.genres[0]))}
                  className="hover:text-white transition-colors"
                >
                  {movie.genres[0]}
                </a>
              </>
            )}
            <ChevronRight className="w-3.5 h-3.5 text-slate-500" />
            <span className="text-pink-300 font-semibold truncate max-w-[200px] sm:max-w-none">
              {movie.title}
            </span>
          </nav>

          {/* Back Button */}
          <div>
            <a
              href={movie.type === 'tv' ? '/tv-series' : '/movies'}
              onClick={(e) => handleLinkClick(e, movie.type === 'tv' ? '/tv-series' : '/movies')}
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-white/5 hover:bg-rose-600/20 text-slate-200 hover:text-white border border-red-500/20 text-xs font-semibold transition-colors"
            >
              <ArrowLeft className="w-3.5 h-3.5 text-pink-400" />
              <span>Back to {movie.type === 'tv' ? 'TV Series' : 'Movies'}</span>
            </a>
          </div>

          {/* Main Detail Grid */}
          <div className="grid grid-cols-1 md:grid-cols-12 gap-8 items-start">
            {/* Poster Frame with explicit width & height for zero CLS */}
            <div className="md:col-span-4 lg:col-span-3 max-w-[260px] mx-auto md:mx-0 w-full">
              <div className="aspect-[3/4] w-full rounded-2xl overflow-hidden bg-[#11050a] border border-red-500/30 shadow-2xl shadow-rose-950/50">
                {optimizedPoster ? (
                  <img
                    src={optimizedPoster}
                    srcSet={posterSrcSet}
                    sizes="(max-width: 768px) 260px, 280px"
                    alt={getDescriptivePosterAlt(movie)}
                    width={300}
                    height={400}
                    fetchPriority="high"
                    decoding="async"
                    className="w-full h-full object-cover"
                    referrerPolicy="no-referrer"
                  />
                ) : (
                  <div className="w-full h-full flex flex-col items-center justify-center text-slate-500 p-6 text-center gap-2">
                    {movie.type === 'tv' ? <Tv className="w-10 h-10 text-pink-400/60" /> : <Film className="w-10 h-10 text-pink-400/60" />}
                    <span className="text-xs font-semibold text-slate-300">{movie.title}</span>
                  </div>
                )}
              </div>
            </div>

            {/* Movie Title, Metadata, & Actions */}
            <div className="md:col-span-8 lg:col-span-9 flex flex-col gap-5">
              <div className="flex items-center gap-2.5 text-xs font-semibold text-slate-300 flex-wrap">
                <span className="px-2.5 py-1 rounded-lg bg-gradient-to-r from-[#dc143c] to-[#ff2e88] text-white uppercase tracking-wider text-[10px]">
                  {movie.type === 'tv' ? 'TV Series' : 'Movie'}
                </span>
                {movie.releaseYear && <span>{movie.releaseYear}</span>}
                <span aria-hidden="true">·</span>
                <span>{movie.runtime || movie.duration || 'Feature Film'}</span>
                {movie.language && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="inline-flex items-center gap-1">
                      <Globe className="w-3.5 h-3.5 text-pink-400" />
                      {movie.language}
                    </span>
                  </>
                )}
                {movie.rating && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="px-1.5 py-0.5 border border-white/20 rounded text-xs">
                      {movie.rating}
                    </span>
                  </>
                )}
              </div>

              <h1 className="text-3xl sm:text-5xl font-extrabold text-white tracking-tight text-balance">
                {movie.title}
              </h1>

              {/* Genre Internal Links */}
              <div className="flex items-center gap-2 flex-wrap">
                {(movie.genres && movie.genres.length > 0 ? movie.genres : ['Movies']).map(g => (
                  <a
                    key={g}
                    href={getGenrePath(g)}
                    onClick={(e) => handleLinkClick(e, getGenrePath(g))}
                    className="px-3 py-1.5 rounded-xl bg-rose-600/15 hover:bg-rose-600/30 border border-red-500/30 text-pink-200 text-xs font-semibold transition-colors"
                  >
                    {g}
                  </a>
                ))}
              </div>

              <p className="text-sm sm:text-base text-slate-200 leading-relaxed max-w-3xl">
                {movie.synopsis?.trim() ||
                  `${movie.title} (${movie.releaseYear || 'Feature'}) is available in the CINEVERSE discovery catalog.`}
              </p>

              {/* Playback & Watchlist Buttons */}
              <div className="flex items-center gap-3 flex-wrap pt-1">
                {loadingStream ? (
                  <div className="px-5 py-3 rounded-xl bg-white/5 text-slate-400 font-semibold text-xs border border-white/10">
                    Checking watch options...
                  </div>
                ) : isPrimaryTeraBoxShare ? (
                  <a
                    href={effectivePrimaryPlayback!.streamUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="cine-btn-primary px-6 py-3 rounded-xl text-white font-bold text-sm flex items-center gap-2 transition-all hover:scale-[1.02]"
                  >
                    <ExternalLink className="w-4 h-4" />
                    <span>Watch via TeraBox</span>
                  </a>
                ) : hasAuthorizedStream ? (
                  <button
                    type="button"
                    onClick={() => onPlay(movie, firstPlayableEp?.sIdx ?? 0, firstPlayableEp?.eIdx ?? 0)}
                    className="cine-btn-primary px-6 py-3 rounded-xl text-white font-bold text-sm flex items-center gap-2 transition-all hover:scale-[1.02]"
                  >
                    <Play className="w-4 h-4 fill-white" />
                    <span>Watch Now</span>
                  </button>
                ) : (
                  <div className="px-5 py-3 rounded-xl bg-[#16070d] text-slate-300 font-semibold text-xs flex items-center gap-2 border border-red-500/20">
                    <VideoOff className="w-4 h-4 text-amber-400 shrink-0" />
                    <span>External Streaming Link Pending</span>
                  </div>
                )}

                {trailerEmbedUrl && (
                  <button
                    type="button"
                    onClick={() => setShowTrailer(prev => !prev)}
                    className="px-5 py-3 rounded-xl bg-white/10 hover:bg-white/15 text-white font-semibold text-sm flex items-center gap-2 border border-white/15 transition-colors"
                  >
                    <Play className="w-4 h-4" />
                    <span>{showTrailer ? 'Hide Trailer' : 'Watch Trailer'}</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => toggleWatchlist(movie.id)}
                  className="px-5 py-3 rounded-xl bg-white/5 hover:bg-white/10 text-white font-semibold text-sm flex items-center gap-2 border border-red-500/20 transition-colors"
                >
                  {saved ? <Check className="w-4 h-4 text-emerald-400" /> : <Bookmark className="w-4 h-4" />}
                  <span>{saved ? 'In Watchlist' : 'Add to Watchlist'}</span>
                </button>
              </div>

              {isPrimaryTeraBoxShare && (
                <p className="text-xs text-slate-400 max-w-2xl">
                  Note: Watch links marked TeraBox open on an independent third-party platform governed by its own{' '}
                  <a
                    href="/terms"
                    onClick={(e) => handleLinkClick(e, '/terms')}
                    className="text-pink-300 underline underline-offset-4 hover:text-white"
                  >
                    Terms
                  </a>{' '}
                  and{' '}
                  <a
                    href="/privacy-policy"
                    onClick={(e) => handleLinkClick(e, '/privacy-policy')}
                    className="text-pink-300 underline underline-offset-4 hover:text-white"
                  >
                    Privacy Policy
                  </a>
                  .
                </p>
              )}
            </div>
          </div>

          {/* Optional Embedded Trailer */}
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

      {/* Structured Metadata, Episodes, Cast & Related Movies */}
      <div className="max-w-6xl mx-auto px-4 sm:px-6 pt-10 flex flex-col gap-10">
        {/* Title Information Grid */}
        <section className="cine-card-glass rounded-2xl p-6 grid grid-cols-2 sm:grid-cols-4 gap-5 text-xs">
          <div className="flex flex-col gap-1">
            <h2 className="text-slate-400 font-semibold uppercase tracking-wider text-[11px]">Title</h2>
            <p className="text-white font-bold">{movie.title}</p>
          </div>
          <div className="flex flex-col gap-1">
            <h2 className="text-slate-400 font-semibold uppercase tracking-wider text-[11px]">Release Year</h2>
            <p className="text-white font-bold tabular-nums">{movie.releaseYear || 'N/A'}</p>
          </div>
          <div className="flex flex-col gap-1">
            <h2 className="text-slate-400 font-semibold uppercase tracking-wider text-[11px]">Language</h2>
            <p className="text-white font-bold">{movie.language || 'English'}</p>
          </div>
          <div className="flex flex-col gap-1">
            <h2 className="text-slate-400 font-semibold uppercase tracking-wider text-[11px]">Director / Creator</h2>
            <p className="text-white font-bold">{movie.director || 'CINEVERSE Catalog'}</p>
          </div>
        </section>

        {/* TV Series Episodes Section */}
        {movie.type === 'tv' && movie.seasons && movie.seasons.length > 0 && (
          <section className="flex flex-col gap-5">
            <div className="flex items-center justify-between gap-4 flex-wrap">
              <h2 className="text-xl sm:text-2xl font-bold text-white flex items-center gap-2">
                <Layers className="w-5 h-5 text-pink-400" />
                <span>Seasons &amp; Episodes</span>
              </h2>
              <div className="flex items-center gap-2 flex-wrap">
                {movie.seasons.map((s, idx) => (
                  <button
                    key={s.seasonNumber}
                    type="button"
                    onClick={() => setSelectedSeason(idx)}
                    className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold transition-colors ${
                      selectedSeason === idx
                        ? 'cine-btn-primary text-white'
                        : 'bg-white/5 text-slate-300 hover:bg-white/10'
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
                        className="w-28 h-16 rounded-xl object-cover shrink-0 bg-[#11050a]"
                        referrerPolicy="no-referrer"
                      />
                    ) : (
                      <div className="w-28 h-16 rounded-xl bg-[#11050a] flex items-center justify-center shrink-0">
                        <Tv className="w-5 h-5 text-pink-400/50" />
                      </div>
                    )}
                    <div className="flex-1 min-w-0">
                      <h3 className="text-sm font-bold text-white truncate">
                        {ep.episodeNumber}. {ep.title}
                      </h3>
                      <p className="text-xs text-slate-400 line-clamp-2 mt-0.5">
                        {ep.synopsis || ep.duration}
                      </p>
                    </div>
                    {epPlayback.hasSource &&
                      (epPlayback.mode === 'terabox_share' ? (
                        <a
                          href={epPlayback.streamUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="cine-btn-primary p-2.5 rounded-xl text-white shrink-0"
                          aria-label={`Open ${ep.title} on TeraBox`}
                        >
                          <ExternalLink className="w-4 h-4" />
                        </a>
                      ) : (
                        <button
                          type="button"
                          onClick={() => onPlay(movie, selectedSeason, epIdx)}
                          className="cine-btn-primary p-2.5 rounded-xl text-white shrink-0"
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

        {/* Cast Section */}
        {movie.cast && movie.cast.length > 0 && (
          <section className="flex flex-col gap-4">
            <h2 className="text-xl sm:text-2xl font-bold text-white flex items-center gap-2">
              <Users className="w-5 h-5 text-pink-400" />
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
                      className="w-12 h-12 rounded-xl object-cover shrink-0 bg-[#11050a]"
                      referrerPolicy="no-referrer"
                    />
                  ) : (
                    <div className="w-12 h-12 rounded-xl bg-white/5 flex items-center justify-center text-xs font-bold text-slate-300 shrink-0">
                      {actor.name?.[0] || '?'}
                    </div>
                  )}
                  <div className="min-w-0">
                    <h3 className="text-sm font-bold text-white truncate">{actor.name}</h3>
                    <p className="text-xs text-slate-400 truncate">{actor.role}</p>
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Reviews Section (Only if actual reviews exist) */}
        {movie.reviews && movie.reviews.length > 0 && (
          <section className="flex flex-col gap-4">
            <h2 className="text-xl sm:text-2xl font-bold text-white flex items-center gap-2">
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
                  <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">{rev.comment}</p>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Internal Links: Collections & Related Movies */}
        {relatedMovies.length > 0 && (
          <section className="flex flex-col gap-5 pt-4 border-t border-red-500/15">
            <div className="flex items-center justify-between gap-4 flex-wrap">
              <h2 className="text-xl sm:text-2xl font-bold text-white">
                Related Titles You May Enjoy
              </h2>
              <a
                href="/collections/free-movies"
                onClick={(e) => handleLinkClick(e, '/collections/free-movies')}
                className="text-xs font-semibold text-pink-300 hover:text-white underline underline-offset-4"
              >
                Explore Free &amp; Authorized Movies
              </a>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-5">
              {relatedMovies.map(rel => (
                <MovieCard
                  key={rel.id}
                  movie={rel}
                  onSelect={onSelectMovie}
                  onPlay={(m) => onPlay(m)}
                />
              ))}
            </div>
          </section>
        )}

        <div className="text-xs text-slate-500 font-mono">
          Canonical URL: {currentPath}
        </div>
      </div>
    </article>
  );
};
