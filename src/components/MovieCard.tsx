import React from 'react';
import { Play, Star, Bookmark, Check, Info, Clock, Film } from 'lucide-react';
import { MovieItem } from '../types/movie';
import { useAuth } from '../context/AuthContext';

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

  return (
    <div
      onClick={() => onSelect(movie)}
      className="group relative flex-shrink-0 w-56 sm:w-64 rounded-2xl overflow-hidden bg-[#12121c] border border-white/5 hover:border-purple-500/50 transition-all duration-300 cursor-pointer shadow-lg hover:shadow-2xl hover:shadow-purple-900/30 hover:-translate-y-1.5"
    >
      {/* Poster Image Container */}
      <div className="relative aspect-[3/4] w-full overflow-hidden bg-slate-900">
        {movie.posterUrl ? (
          <img
            src={movie.posterUrl}
            alt={movie.title}
            className="w-full h-full object-cover object-center group-hover:scale-110 transition-transform duration-500"
            referrerPolicy="no-referrer"
          />
        ) : (
          <div className="w-full h-full flex flex-col items-center justify-center bg-gradient-to-br from-slate-900 to-[#12121c] text-slate-500 p-4 text-center gap-2">
            <Film className="w-10 h-10 text-purple-400/50" />
            <span className="text-xs font-semibold text-slate-300 line-clamp-2">{movie.title}</span>
          </div>
        )}

        {/* Gradient Scrim on hover */}
        <div className="absolute inset-0 bg-gradient-to-t from-[#09090e] via-black/30 to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-300 flex flex-col justify-between p-4">
          <div className="flex justify-end gap-2">
            <button
              onClick={(e) => {
                e.stopPropagation();
                toggleWatchlist(movie.id);
              }}
              aria-label="Bookmark"
              className="p-2.5 rounded-xl bg-black/60 hover:bg-purple-600 text-white backdrop-blur-md transition-colors"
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
                className="px-4 py-2.5 rounded-xl bg-purple-600 hover:bg-purple-500 text-white font-semibold text-xs flex items-center gap-2 shadow-lg shadow-purple-600/40"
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
                className="px-4 py-2.5 rounded-xl bg-white/15 hover:bg-purple-600 text-white font-semibold text-xs flex items-center gap-2 backdrop-blur-md transition-colors"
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
              className="p-2.5 rounded-xl bg-white/20 hover:bg-white/30 text-white backdrop-blur-md"
            >
              <Info className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Top badges */}
        <div className="absolute top-3 left-3 flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-black/60 backdrop-blur-md border border-white/10 text-xs font-semibold text-amber-400">
          <Star className="w-3.5 h-3.5 fill-amber-400" />
          <span>{movie.imdbRating}</span>
        </div>

        <div className="absolute top-3 right-3 px-2 py-1 rounded-lg bg-purple-600/80 backdrop-blur-md text-[10px] font-bold text-white uppercase tracking-wider">
          {movie.matchScore}% Match
        </div>

        {/* Visual Watch Progress Bar */}
        {progressItem && percent > 0 && (
          <div className="absolute bottom-0 left-0 right-0 h-1.5 bg-black/80">
            <div className="h-full bg-gradient-to-r from-purple-500 to-blue-500" style={{ width: `${percent}%` }} />
          </div>
        )}
      </div>

        {/* Card Footer Info */}
        <div className="p-4 flex flex-col gap-1.5">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-white truncate group-hover:text-purple-400 transition-colors">
              {movie.title}
            </h3>
            {progressItem && (
              <span className="text-[10px] font-mono text-purple-400 flex items-center gap-1">
                <Clock className="w-3 h-3" />
                {percent}%
              </span>
            )}
          </div>
          <div className="flex items-center gap-2 text-xs text-slate-400">
            <span>{movie.releaseYear}</span>
            <span aria-hidden="true">·</span>
            <span>{movie.duration || 'Feature Film'}</span>
            {movie.rating && (
              <>
                <span aria-hidden="true">·</span>
                <span className="px-1 border border-white/10 rounded text-[10px] text-slate-300">{movie.rating}</span>
              </>
            )}
          </div>
          <div className="text-xs text-purple-300 truncate font-medium pt-0.5">
            {(movie.genres || []).join(', ') || 'Movies'}
          </div>
        </div>
      </div>
  );
};
