import React, { useState, useEffect } from 'react';
import { X, Play, Bookmark, Check, Star, VideoOff, Film, ExternalLink } from 'lucide-react';
import { MovieItem, StreamingConfig } from '../types/movie';
import { useAuth } from '../context/AuthContext';
import {
  getStreamingConfig,
  resolvePlaybackTarget,
  parseYoutubeEmbedUrl
} from '../services/streamingService';
import { getDescriptiveBackdropAlt, getOptimizedImageUrl } from '../utils/seoImage';

interface MovieDetailsModalProps {
  movie: MovieItem | null;
  onClose: () => void;
  onPlay: (movie: MovieItem, seasonIdx?: number, episodeIdx?: number) => void;
}

export const MovieDetailsModal: React.FC<MovieDetailsModalProps> = ({ movie, onClose, onPlay }) => {
  const { isInWatchlist, toggleWatchlist } = useAuth();
  const [activeTab, setActiveTab] = useState<'overview' | 'episodes' | 'cast' | 'reviews'>('overview');
  const [selectedSeason, setSelectedSeason] = useState(0);
  const [streamingConfig, setStreamingConfig] = useState<StreamingConfig | null>(null);
  const [loadingStream, setLoadingStream] = useState(true);
  const [showTrailerModal, setShowTrailerModal] = useState(false);

  useEffect(() => {
    let mounted = true;
    async function loadStream() {
      if (!movie) return;
      setLoadingStream(true);
      setShowTrailerModal(false);
      setActiveTab('overview');
      setSelectedSeason(0);
      const cfg = await getStreamingConfig(movie.id);
      if (mounted) {
        setStreamingConfig(cfg);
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
  const isPrimaryTeraBoxShare =
    Boolean(effectivePrimaryPlayback?.hasSource) &&
    effectivePrimaryPlayback?.mode === 'terabox_share' &&
    Boolean(effectivePrimaryPlayback?.streamUrl);

  const handlePrimaryWatch = () => {
    if (!hasAuthorizedStream) return;
    if (movie.type === 'tv') {
      onClose();
      onPlay(movie, firstPlayableEp?.sIdx ?? 0, firstPlayableEp?.eIdx ?? 0);
    } else {
      onClose();
      onPlay(movie);
    }
  };

  const backdropSrc = movie.backdropUrl || movie.posterUrl;

  return (
    <div className="fixed inset-0 z-50 bg-black/90 backdrop-blur-xl flex items-center justify-center p-0 sm:p-4 overflow-y-auto animate-in fade-in duration-200">
      <div className="relative w-full max-w-4xl bg-[#0d0408] sm:rounded-3xl overflow-hidden border border-red-500/30 shadow-2xl shadow-rose-950/50 my-auto">
        
        {/* Header Backdrop */}
        <div className="relative w-full h-80 sm:h-96 bg-[#070204]">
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
            <div className="w-full h-full flex items-center justify-center bg-gradient-to-br from-[#dc143c]/25 to-[#070204]">
              <Film className="w-16 h-16 text-pink-400/50" />
            </div>
          )}
          <div className="absolute inset-0 bg-gradient-to-t from-[#0d0408] via-[#0d0408]/60 to-transparent" />
          
          <button
            onClick={onClose}
            aria-label="Close modal"
            className="absolute top-6 right-6 p-3 rounded-full bg-black/60 hover:bg-[#dc143c] text-white backdrop-blur-md transition-colors border border-white/10"
          >
            <X className="w-5 h-5" />
          </button>

          <div className="absolute bottom-6 left-6 right-6 flex flex-col gap-3">
            <div className="flex items-center gap-3 text-xs font-semibold text-slate-200 flex-wrap">
              <span className="px-2.5 py-1 rounded-lg bg-gradient-to-r from-[#dc143c] to-[#ff2e88] text-white uppercase tracking-wider text-[10px]">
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
                <span className="px-1.5 py-0.5 border border-white/20 rounded text-xs">{movie.rating}</span>
              )}
            </div>

            <h1 className="text-3xl sm:text-5xl font-extrabold text-white tracking-tight">{movie.title}</h1>
          </div>
        </div>

        {/* Modal Action Bar */}
        <div className="px-6 py-4 bg-[#14060c] border-b border-red-500/20 flex items-center justify-between flex-wrap gap-4">
          <div className="flex items-center gap-3 flex-wrap">
            {loadingStream ? (
              <div className="px-5 py-3 rounded-xl bg-white/5 text-slate-400 font-semibold text-xs border border-white/10">
                Checking stream availability...
              </div>
            ) : isPrimaryTeraBoxShare ? (
              <a
                href={effectivePrimaryPlayback!.streamUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="cine-btn-primary px-6 py-3 rounded-xl text-white font-bold text-sm flex items-center gap-2 transition-all hover:scale-105"
              >
                <ExternalLink className="w-4 h-4" />
                <span>Open in TeraBox</span>
              </a>
            ) : hasAuthorizedStream ? (
              <button
                onClick={handlePrimaryWatch}
                className="cine-btn-primary px-6 py-3 rounded-xl text-white font-bold text-sm flex items-center gap-2 transition-all hover:scale-105"
              >
                <Play className="w-4 h-4 fill-white" />
                <span>Watch Now</span>
              </button>
            ) : (
              <div className="px-5 py-3 rounded-xl bg-[#16070d] text-slate-300 font-semibold text-xs flex items-center gap-2 border border-red-500/20">
                <VideoOff className="w-4 h-4 text-amber-400 shrink-0" />
                <span>Streaming Not Available</span>
              </div>
            )}

            {trailerEmbedUrl && (
              <button
                onClick={() => setShowTrailerModal(prev => !prev)}
                className="px-5 py-3 rounded-xl bg-white/5 hover:bg-white/10 text-white font-semibold text-sm flex items-center gap-2 border border-red-500/20 transition-colors"
              >
                <Play className="w-4 h-4 text-pink-400" />
                <span>{showTrailerModal ? 'Hide Trailer' : 'Watch Trailer'}</span>
              </button>
            )}

            <button
              onClick={() => toggleWatchlist(movie.id)}
              className="px-5 py-3 rounded-xl bg-white/5 hover:bg-white/10 text-white font-semibold text-sm flex items-center gap-2 border border-red-500/20 transition-colors"
            >
              {saved ? <Check className="w-4 h-4 text-emerald-400" /> : <Bookmark className="w-4 h-4" />}
              <span>{saved ? 'In Watchlist' : 'Add to Watchlist'}</span>
            </button>
          </div>

          {/* Navigation Tabs */}
          <div className="flex items-center gap-2 bg-[#090205] p-1 rounded-xl border border-red-500/20">
            <button
              onClick={() => setActiveTab('overview')}
              className={`px-4 py-2 rounded-lg text-xs font-semibold transition-all ${activeTab === 'overview' ? 'cine-btn-primary text-white' : 'text-slate-300 hover:text-white'}`}
            >
              Overview
            </button>
            {movie.type === 'tv' && movie.seasons && (
              <button
                onClick={() => setActiveTab('episodes')}
                className={`px-4 py-2 rounded-lg text-xs font-semibold transition-all ${activeTab === 'episodes' ? 'cine-btn-primary text-white' : 'text-slate-300 hover:text-white'}`}
              >
                Episodes
              </button>
            )}
            <button
              onClick={() => setActiveTab('cast')}
              className={`px-4 py-2 rounded-lg text-xs font-semibold transition-all ${activeTab === 'cast' ? 'cine-btn-primary text-white' : 'text-slate-300 hover:text-white'}`}
            >
              Cast
            </button>
            <button
              onClick={() => setActiveTab('reviews')}
              className={`px-4 py-2 rounded-lg text-xs font-semibold transition-all ${activeTab === 'reviews' ? 'cine-btn-primary text-white' : 'text-slate-300 hover:text-white'}`}
            >
              Reviews
            </button>
          </div>
        </div>

        {/* Inline YouTube Official Trailer Embed (only when trailerUrl exists) */}
        {showTrailerModal && trailerEmbedUrl && (
          <div className="mx-6 mt-6 rounded-2xl overflow-hidden border border-red-500/25 bg-black aspect-video shadow-2xl">
            <iframe
              src={trailerEmbedUrl}
              title={`${movie.title} Official Trailer`}
              className="w-full h-full"
              allow="autoplay; encrypted-media; fullscreen"
              allowFullScreen
            />
          </div>
        )}

        {/* Clear info banner for TeraBox Share Links vs Unavailable Streams */}
        {!loadingStream && isPrimaryTeraBoxShare && (
          <div className="mx-6 mt-5 p-4 rounded-2xl bg-[#18070f] border border-red-500/30 text-pink-100 text-xs flex items-center justify-between gap-4 flex-wrap">
            <div className="flex items-center gap-3">
              <ExternalLink className="w-4 h-4 text-pink-400 shrink-0" />
              <span>
                <strong className="text-white">TeraBox Link Ready:</strong> This title uses a TeraBox sharing link and opens directly on TeraBox for playback.
              </span>
            </div>
            <a
              href={effectivePrimaryPlayback!.streamUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="cine-btn-primary px-3.5 py-1.5 rounded-lg text-white font-bold text-xs shrink-0 transition-all"
            >
              Open in TeraBox
            </a>
          </div>
        )}

        {!loadingStream && !hasAuthorizedStream && (
          <div className="mx-6 mt-5 p-4 rounded-2xl bg-[#16070d] border border-amber-500/25 text-slate-300 text-xs flex items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <VideoOff className="w-4 h-4 text-amber-400 shrink-0" />
              <span>
                <strong className="text-white">Streaming Not Available:</strong> No streaming or TeraBox link has been configured for &ldquo;{movie.title}&rdquo; yet.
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
                <p className="text-slate-200 leading-relaxed text-sm sm:text-base">
                  {movie.synopsis || 'No description added yet.'}
                </p>
                
                {(movie.genres || []).length > 0 && (
                  <div className="flex flex-col gap-2 pt-2">
                    <div className="text-xs text-slate-400 font-semibold uppercase tracking-wider">Genres</div>
                    <div className="flex flex-wrap gap-2">
                      {(movie.genres || []).map(g => (
                        <span key={g} className="px-3 py-1 rounded-lg bg-rose-600/15 border border-red-500/25 text-xs text-pink-200 font-medium">
                          {g}
                        </span>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              <div className="cine-card-glass p-6 rounded-2xl flex flex-col gap-4">
                <div className="text-xs font-bold text-slate-400 uppercase tracking-wider">Director &amp; Crew</div>
                <div className="text-white font-semibold text-sm">{movie.director || 'Unspecified'}</div>

                <div className="text-xs font-bold text-slate-400 uppercase tracking-wider pt-2">Language &amp; Release</div>
                <div className="text-xs text-slate-300">
                  {movie.language || 'English'} · {movie.releaseDate || movie.releaseYear}
                </div>

                <div className="text-xs font-bold text-slate-400 uppercase tracking-wider pt-2">Match Score</div>
                <div className="text-2xl font-extrabold text-pink-400">{movie.matchScore || 95}% Match for You</div>

                <div className="text-xs font-bold text-slate-400 uppercase tracking-wider pt-2">Streaming Status</div>
                <div className="text-xs text-slate-300 font-mono">
                  {hasAuthorizedStream ? (
                    <span className="text-emerald-400">
                      {isPrimaryTeraBoxShare
                        ? 'TeraBox Share Link Ready'
                        : moviePlayback.providerName || streamingConfig?.providerName || 'Direct Stream'}
                      {moviePlayback.qualities.length > 0
                        ? ` · ${moviePlayback.qualities.map(q => q.label).join(' / ')}`
                        : ''}
                    </span>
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
                    className={`px-4 py-2 rounded-xl text-xs font-bold transition-all ${selectedSeason === idx ? 'cine-btn-primary text-white' : 'bg-white/5 text-slate-300 hover:bg-white/10'}`}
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
                          className="w-28 h-16 rounded-xl object-cover shrink-0 bg-[#11050a]"
                          referrerPolicy="no-referrer"
                        />
                      ) : (
                        <div className="w-28 h-16 rounded-xl bg-[#11050a] flex items-center justify-center shrink-0">
                          <Film className="w-5 h-5 text-pink-400/50" />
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
                        {epPlayback.hasSource && epPlayback.mode === 'terabox_share' && epPlayback.streamUrl ? (
                          <a
                            href={epPlayback.streamUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="cine-btn-primary px-4 py-2 rounded-xl text-white text-xs font-bold inline-flex items-center gap-1.5"
                          >
                            <ExternalLink className="w-3.5 h-3.5" />
                            <span>Open in TeraBox</span>
                          </a>
                        ) : epPlayback.hasSource ? (
                          <button
                            onClick={() => {
                              onClose();
                              onPlay(movie, selectedSeason, epIdx);
                            }}
                            className="cine-btn-primary px-4 py-2 rounded-xl text-white text-xs font-bold flex items-center gap-1.5"
                          >
                            <Play className="w-3.5 h-3.5 fill-white" />
                            <span>Play</span>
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
            <div className="flex flex-col gap-4">
              {(movie.reviews || []).length === 0 ? (
                <div className="text-xs text-slate-400 py-8 text-center">No viewer reviews yet.</div>
              ) : (
                (movie.reviews || []).map(rev => (
                  <div key={rev.id} className="cine-card-glass p-4 rounded-2xl flex flex-col gap-3">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-3">
                        {rev.avatar ? (
                          <img
                            src={rev.avatar}
                            alt={rev.author}
                            width={36}
                            height={36}
                            loading="lazy"
                            decoding="async"
                            className="w-9 h-9 rounded-xl object-cover shrink-0"
                            referrerPolicy="no-referrer"
                          />
                        ) : (
                          <div className="w-9 h-9 rounded-xl bg-white/5 flex items-center justify-center text-xs font-bold text-slate-400 shrink-0">
                            {rev.author?.[0] || '?'}
                          </div>
                        )}
                        <div>
                          <h4 className="text-sm font-bold text-white">{rev.author}</h4>
                          <span className="text-[10px] text-slate-400">{rev.date}</span>
                        </div>
                      </div>
                      <div className="flex items-center gap-1 text-amber-400 text-xs font-bold">
                        <Star className="w-3.5 h-3.5 fill-amber-400" />
                        <span>{rev.rating}</span>
                      </div>
                    </div>
                    <p className="text-sm text-slate-300">{rev.comment}</p>
                  </div>
                ))
              )}
            </div>
          )}
        </div>

      </div>
    </div>
  );
};
