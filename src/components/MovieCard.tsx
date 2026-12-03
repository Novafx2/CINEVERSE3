import React, { useState } from 'react';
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
  fluid?: boolean;
}

export const MovieCard: React.FC<MovieCardProps> = ({
  movie,
  onSelect,
  onPlay,
  fluid = false
}) => {
  const { isInWatchlist, toggleWatchlist, getProgress } = useAuth();
  const [posterFailed, setPosterFailed] = useState(false);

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
  const primaryGenre = movie.genres?.[0] || (movie.type === 'tv' ? 'Series' : 'Cinema');

  return (
    <article
      onClick={() => onSelect(movie)}
      className={`cine-card-glass group relative flex-shrink-0 ${
        fluid ? 'w-full' : 'w-[156px] sm:w-[200px] lg:w-[224px]'
      } rounded-2xl overflow-hidden cursor-pointer hover:-translate-y-1`}
    >
      {/* Poster Image Container (2:3 Cinema Poster Ratio, Artwork Preserved) */}
      <div className="relative aspect-[2/3] w-full overflow-hidden bg-[#141017]">
        {movie.posterUrl && !posterFailed ? (
          <img
            src={optimizedPosterUrl}
            srcSet={posterSrcSet}
            sizes={fluid ? '(max-width: 640px) 46vw, 230px' : '(max-width: 640px) 156px, 224px'}
            alt={getDescriptivePosterAlt(movie)}
            width={320}
            height={480}
            loading="lazy"
            decoding="async"
            onError={() => setPosterFailed(true)}
            className="w-full h-full object-cover object-center group-hover:scale-[1.06] transition-transform duration-500 ease-out"
            referrerPolicy="no-referrer"
          />
        ) : (
          <div className="w-full h-full flex flex-col items-center justify-center bg-gradient-to-br from-[#19151B] via-[#141017] to-[#09090D] text-[#B8B4BC] p-4 text-center gap-2.5">
            <Film className="w-9 h-9 text-[#E50935]" />
            <span className="font-cinema text-lg uppercase tracking-wide text-white line-clamp-2">
              {movie.title}
            </span>
            <span className="text-[11px] text-[#B8B4BC]">{movie.releaseYear}</span>
          </div>
        )}

        {/* Hover Actions Overlay (Clean artwork at rest) */}
        <div className="absolute inset-0 bg-gradient-to-t from-[#09090D] via-[#09090D]/45 to-transparent opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 transition-opacity duration-300 flex flex-col justify-between p-3 sm:p-3.5">
          <div className="flex justify-end">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                toggleWatchlist(movie.id);
              }}
              aria-label={saved ? `Remove ${movie.title} from watchlist` : `Add ${movie.title} to watchlist`}
              className="p-2 rounded-xl bg-[#09090D]/80 hover:bg-[#E50935] text-white backdrop-blur-md border border-white/15 transition-colors min-w-[38px] min-h-[38px] flex items-center justify-center"
            >
              {saved ? <Check className="w-4 h-4 text-emerald-400" /> : <Bookmark className="w-4 h-4" />}
            </button>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                if (hasStream) {
                  onPlay(movie);
                } else {
                  onSelect(movie);
                }
              }}
              className="cine-btn-primary flex-1 px-3 py-2 rounded-xl font-bold uppercase tracking-wider text-[11px] flex items-center justify-center gap-1.5 min-h-[40px]"
            >
              <Play className="w-3.5 h-3.5 fill-white shrink-0" />
              <span className="truncate">{progressItem ? 'Resume' : 'Watch'}</span>
            </button>

            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onSelect(movie);
              }}
              aria-label={`More Info for ${movie.title}`}
              title="More Info"
              className="cine-btn-secondary p-2 rounded-xl text-white min-w-[40px] min-h-[40px] flex items-center justify-center shrink-0"
            >
              <Info className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Watch Progress Bar */}
        {progressItem && percent > 0 && (
          <div className="absolute bottom-0 left-0 right-0 h-1 bg-black/80">
            <div className="h-full bg-[#E50935]" style={{ width: `${percent}%` }} />
          </div>
        )}
      </div>

      {/* Card Footer Info */}
      <div className="p-3 sm:p-3.5 flex flex-col gap-1">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-xs sm:text-sm font-bold text-white truncate group-hover:text-[#F04478] transition-colors">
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
            <span className="text-[10px] font-mono text-[#F04478] flex items-center gap-1 shrink-0">
              <Clock className="w-3 h-3" />
              {percent}%
            </span>
          )}
        </div>

        <div className="flex items-center justify-between gap-2 text-[11px] sm:text-xs text-[#B8B4BC]">
          <div className="flex items-center gap-1.5 min-w-0 truncate">
            <span className="tabular-nums shrink-0">{movie.releaseYear}</span>
            <span className="text-white/25 shrink-0" aria-hidden="true">·</span>
            <span className="font-medium truncate">{primaryGenre}</span>
          </div>
          {typeof movie.imdbRating === 'number' && movie.imdbRating > 0 && (
            <span className="inline-flex items-center gap-0.5 text-amber-400 font-semibold shrink-0 tabular-nums">
              <Star className="w-3 h-3 fill-amber-400" />
              <span>{movie.imdbRating}</span>
            </span>
          )}
        </div>
      </div>
    </article>
  );
};
