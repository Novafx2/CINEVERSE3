import React, { useState } from 'react';
import { Bell, Play, Star, Bookmark, Check, Film } from 'lucide-react';
import { MovieItem } from '../types/movie';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { getMovieCanonicalPath } from '../data/seoKeywords';
import { isMovieUnreleased } from '../services/movieAvailabilityService';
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
  const { isInWatchlist, toggleWatchlist, getMovieProgress } = useAuth();
  const { theme } = useTheme();
  const isLight = theme === 'light';
  const [posterFailed, setPosterFailed] = useState(false);

  const saved = isInWatchlist(movie.id);
  const progressItem = getMovieProgress(movie.id);
  const percent = progressItem ? Math.min(100, Math.round((progressItem.position / progressItem.duration) * 100)) : 0;
  const isUnreleased = isMovieUnreleased(movie);
  const hasStream = !isUnreleased && Boolean(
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
      className={`cv-dark-surface group relative flex-shrink-0 ${
        fluid ? 'w-full' : 'w-[126px] sm:w-[152px] md:w-[166px] lg:w-[176px] xl:w-[188px] 2xl:w-[200px]'
      } aspect-[2/3] rounded-xl overflow-hidden cursor-pointer transition-all duration-300 hover:-translate-y-1 ${
        isLight
          ? 'bg-[#1A1C23] border border-[#2D313C] hover:border-[#7C3AED]/85 shadow-[0_14px_30px_-14px_rgba(15,23,42,0.42)] hover:shadow-[0_18px_36px_-12px_rgba(124,58,237,0.34)]'
          : 'bg-[#101018] border border-white/[0.14] hover:border-[#8B5CF6]/80 shadow-[0_10px_28px_-12px_rgba(0,0,0,0.92),0_0_18px_-12px_rgba(124,58,237,0.35)] hover:shadow-[0_16px_36px_-10px_rgba(124,58,237,0.45),0_0_24px_-8px_rgba(139,92,246,0.45)]'
      }`}
    >
      {/* Full-bleed Movie Poster Artwork */}
      {movie.posterUrl && !posterFailed ? (
        <img
          src={optimizedPosterUrl}
          srcSet={posterSrcSet}
          sizes={fluid ? '(max-width: 640px) 46vw, 230px' : '(max-width: 640px) 126px, 160px'}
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
        <div className="w-full h-full flex flex-col items-center justify-center bg-gradient-to-br from-[#191525] via-[#12101A] to-[#08080D] text-[#B8B4BC] p-3 text-center gap-2">
          <Film className="w-8 h-8 text-[#8B5CF6]" />
          <span className="font-cinema text-base uppercase tracking-wide text-white line-clamp-2">
            {movie.title}
          </span>
          <span className="text-[11px] text-white/60">{movie.releaseYear}</span>
        </div>
      )}

      {/* Top Overlay: IMDb Badge (left) & Watchlist Button (right) */}
      <div className="absolute inset-x-0 top-0 p-2 flex items-start justify-between gap-1 pointer-events-none">
        <div className="flex flex-col items-start gap-1">
          {isUnreleased && (
            <div className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-[#7C3AED]/90 backdrop-blur-md border border-[#C4B5FD]/45 text-[9.5px] font-bold uppercase tracking-wider text-white shadow-md">
              <Bell className="w-2.5 h-2.5 shrink-0" />
              <span>Upcoming</span>
            </div>
          )}
          {typeof movie.imdbRating === 'number' && movie.imdbRating > 0 && (
            <div className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-black/75 backdrop-blur-md border border-white/15 text-[11px] font-bold text-white tabular-nums shadow-md">
              <Star className="w-3 h-3 fill-amber-400 text-amber-400 shrink-0" />
              <span>{movie.imdbRating.toFixed(1)}</span>
            </div>
          )}
        </div>

        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            toggleWatchlist(movie.id);
          }}
          aria-label={saved ? `Remove ${movie.title} from watchlist` : `Add ${movie.title} to watchlist`}
          title={saved ? 'In Watchlist' : 'Add to Watchlist'}
          className={`pointer-events-auto p-1.5 rounded-full bg-black/70 hover:bg-[#7C3AED] text-white backdrop-blur-md border border-white/15 transition-all min-w-[28px] min-h-[28px] flex items-center justify-center ${
            saved ? 'opacity-100 border-emerald-400/50' : 'opacity-90 sm:opacity-0 sm:group-hover:opacity-100 group-focus-within:opacity-100'
          }`}
        >
          {saved ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Bookmark className="w-3.5 h-3.5" />}
        </button>
      </div>

      {/* Bottom Scrim & Metadata + Play Trigger */}
      <div className="absolute inset-x-0 bottom-0 pt-14 pb-2 px-2 sm:pb-2.5 sm:px-2.5 bg-gradient-to-t from-black via-black/82 to-transparent flex items-end justify-between gap-1.5 sm:gap-2">
        <div className="min-w-0 flex-1">
          <h3 className="text-[11.5px] sm:text-[13px] font-bold text-white leading-tight line-clamp-2 group-hover:text-[#A78BFA] transition-colors drop-shadow">
            <a
              href={movieHref}
              onClick={(e) => {
                if (!e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey && e.button === 0) {
                  e.preventDefault();
                  e.stopPropagation();
                  onSelect(movie);
                }
              }}
              className="focus:outline-none hover:underline underline-offset-2"
            >
              {movie.title}
            </a>
          </h3>
          <div className="flex items-center gap-1 text-[10px] sm:text-[11px] text-white/75 mt-0.5 truncate">
            <span className="tabular-nums shrink-0">{movie.releaseYear}</span>
            <span aria-hidden="true">•</span>
            <span className="truncate">{primaryGenre}</span>
          </div>
        </div>

        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            if (!isUnreleased && hasStream) {
              onPlay(movie);
            } else {
              onSelect(movie);
            }
          }}
          aria-label={isUnreleased ? `Notify me about ${movie.title}` : `Watch ${movie.title}`}
          title={isUnreleased ? `Upcoming — Notify Me: ${movie.title}` : hasStream ? `Watch ${movie.title}` : `View ${movie.title}`}
          className={`w-7 h-7 rounded-full border text-white flex items-center justify-center transition-all shrink-0 group-hover:scale-105 ${
            isUnreleased
              ? 'bg-[#7C3AED]/85 hover:bg-[#8B5CF6] border-[#C4B5FD]/55'
              : 'bg-black/65 hover:bg-[#7C3AED] border-white/40 hover:border-[#8B5CF6]'
          }`}
        >
          {isUnreleased ? (
            <Bell className="w-3 h-3" />
          ) : (
            <Play className="w-3 h-3 fill-white ml-0.5" />
          )}
        </button>
      </div>

      {/* Watch Progress Bar */}
      {progressItem && percent > 0 && (
        <div className="absolute bottom-0 left-0 right-0 h-1 bg-black/80">
          <div className="h-full bg-[#7C3AED]" style={{ width: `${percent}%` }} />
        </div>
      )}
    </article>
  );
};
