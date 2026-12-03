import React from 'react';
import { Play, Star, Bookmark, Check, Info, Clock, Film } from 'lucide-react';
import { MovieItem } from '../types/movie';
import { useAuth } from '../context/AuthContext';
import { getMovieCanonicalPath } from '../data/seoKeywords';
import {
  getDescriptivePosterAlt,
  getOptimizedImageUrl,
  getOptimizedSrcSet
} from '../utils/seoImage';

interface MovieCardProps {
  movie: MovieItem;
  onSelect: (movie: MovieItem) => void;
  onPlay: (movie: MovieItem) => void;
}

export const MovieCard: React.FC<MovieCardProps> = ({ movie, onSelect, onPlay }) => {
  const { isInWatchlist, toggleWatchlist, getProgress } = useAuth();
  const saved = isInWatchlist(movie.id);
  const progressItem = getProgress(movie.id);
  const percent = progressItem ? Math.min(100, Math.round((progressItem.position / progressItem.duration) * 100)) : 0;
  const hasStream = Boolean(
    movie.hasStreamingSource ||
    movie.streamUrl ||
    (movie.videoSources && movie.videoSources.length > 0)
  );

  const movieHref = getMovieCanonicalPath(movie);
  const optimizedPosterUrl = getOptimizedImageUrl(movie.posterUrl, 480);
  const posterSrcSet = getOptimizedSrcSet(movie.posterUrl, [320, 480, 640]);

  return (
    <div
      onClick={() => onSelect(movie)}
      className="cine-card-glass group relative flex-shrink-0 w-56 sm:w-64 rounded-2xl overflow-hidden cursor-pointer hover:-translate-y-1.5"
    >
      {/* Poster Image Container (Original Artwork Preserved) */}
      <div className="relative aspect-[3/4] w-full overflow-hidden bg-[#16070d]">
        {movie.posterUrl ? (
          <img
            src={optimizedPosterUrl}
            srcSet={posterSrcSet}
            sizes="(max-width: 640px) 224px, 256px"
            alt={getDescriptivePosterAlt(movie)}
            width={300}
            height={400}
            loading="lazy"
            decoding="async"
            className="w-full h-full object-cover object-center group-hover:scale-110 transition-transform duration-500"
            referrerPolicy="no-referrer"
          />
        ) : (
          <div className="w-full h-full flex flex-col items-center justify-center bg-gradient-to-br from-[#19070e] to-[#0a0205] text-slate-300 p-4 text-center gap-2">
            <Film className="w-10 h-10 text-pink-400/60" />
            <span className="text-xs font-semibold text-white line-clamp-2">{movie.title}</span>
          </div>
        )}

        {/* Hover Controls Overlay */}
        <div className="absolute inset-0 bg-gradient-to-t from-[#090205] via-black/35 to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-300 flex flex-col justify-between p-4">
          <div className="flex justify-end gap-2">
            <button
              onClick={(e) => {
                e.stopPropagation();
                toggleWatchlist(movie.id);
              }}
              aria-label="Bookmark"
              className="p-2.5 rounded-xl bg-black/70 hover:bg-[#dc143c] text-white backdrop-blur-md border border-white/15 transition-colors"
            >
              {saved ? <Check className="w-4 h-4 text-emerald-400" /> : <Bookmark className="w-4 h-4" />}
            </button>
          </div>

          <div className="flex items-center justify-center gap-3">
            {hasStream ? (
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  onPlay(movie);
                }}
                className="cine-btn-primary px-4 py-2.5 rounded-xl font-semibold text-xs flex items-center gap-2"
              >
                <Play className="w-4 h-4 fill-white" />
                <span>{progressItem ? 'Resume' : 'Watch Now'}</span>
              </button>
            ) : (
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  onSelect(movie);
                }}
                className="cine-btn-primary px-4 py-2.5 rounded-xl font-semibold text-xs flex items-center gap-2"
              >
                <Info className="w-4 h-4" />
                <span>Details</span>
              </button>
            )}
            <button
              onClick={(e) => {
                e.stopPropagation();
                onSelect(movie);
              }}
              aria-label="More Info"
              className="p-2.5 rounded-xl bg-white/20 hover:bg-pink-600/80 text-white backdrop-blur-md transition-colors"
            >
              <Info className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Top badges */}
        <div className="absolute top-3 left-3 flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-black/70 backdrop-blur-md border border-red-400/25 text-xs font-semibold text-amber-400">
          <Star className="w-3.5 h-3.5 fill-amber-400" />
          <span>{movie.imdbRating}</span>
        </div>

        <div className="absolute top-3 right-3 px-2 py-1 rounded-lg bg-[#be123c]/90 backdrop-blur-md border border-pink-400/35 text-[10px] font-bold text-white uppercase tracking-wider shadow-[0_0_12px_rgba(255,46,136,0.35)]">
          {movie.matchScore}% Match
        </div>

        {/* Visual Watch Progress Bar */}
        {progressItem && percent > 0 && (
          <div className="absolute bottom-0 left-0 right-0 h-1.5 bg-black/80">
            <div className="h-full bg-gradient-to-r from-[#dc143c] to-[#ff2e88]" style={{ width: `${percent}%` }} />
          </div>
        )}
      </div>

      {/* Card Footer Info */}
      <div className="p-4 flex flex-col gap-1.5">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-sm font-bold text-white truncate group-hover:text-pink-300 transition-colors">
            <a
              href={movieHref}
              onClick={(e) => {
                if (!e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey && e.button === 0) {
                  e.preventDefault();
                  e.stopPropagation();
                  onSelect(movie);
                }
              }}
              className="focus:outline-none hover:underline underline-offset-4"
            >
              {movie.title}
            </a>
          </h3>
          {progressItem && (
            <span className="text-[10px] font-mono text-pink-400 flex items-center gap-1">
              <Clock className="w-3 h-3" />
              {percent}%
            </span>
          )}
        </div>
        <div className="flex items-center gap-2 text-xs text-slate-300">
          <span>{movie.releaseYear}</span>
          <span aria-hidden="true">·</span>
          <span>{movie.duration || 'Feature Film'}</span>
          {movie.rating && (
            <>
              <span aria-hidden="true">·</span>
              <span className="px-1 border border-red-400/25 rounded text-[10px] text-white/90">{movie.rating}</span>
            </>
          )}
        </div>
        <div className="text-xs text-pink-300 truncate font-medium pt-0.5">
          {(movie.genres || []).join(', ') || 'Movies'}
        </div>
      </div>
    </div>
  );
};
