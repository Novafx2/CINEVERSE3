import React from 'react';
import { Play, Info, Star, Bookmark, Check, ShieldCheck } from 'lucide-react';
import { MovieItem } from '../types/movie';
import { useAuth } from '../context/AuthContext';

interface HeroBannerProps {
  movie: MovieItem;
  onPlay: (movie: MovieItem) => void;
  onDetails: (movie: MovieItem) => void;
}

export const HeroBanner: React.FC<HeroBannerProps> = ({ movie, onPlay, onDetails }) => {
  const { isInWatchlist, toggleWatchlist } = useAuth();
  const saved = isInWatchlist(movie.id);
  const hasStream = Boolean(
    movie.hasStreamingSource ||
    movie.streamUrl ||
    (movie.videoSources && movie.videoSources.length > 0)
  );

  return (
    <div className="relative w-full h-[85vh] min-h-[600px] flex items-end overflow-hidden">
      {/* Background Image with Cinematic Scrims */}
      <div className="absolute inset-0 z-0 bg-slate-950">
        {(movie.backdropUrl || movie.posterUrl) && (
          <img
            src={movie.backdropUrl || movie.posterUrl}
            alt={movie.title}
            className="w-full h-full object-cover object-center scale-105 animate-in fade-in duration-1000"
            referrerPolicy="no-referrer"
          />
        )}
        {/* Scrim Overlays */}
        <div className="absolute inset-0 bg-gradient-to-t from-[#050509] via-[#050509]/60 to-transparent" />
        <div className="absolute inset-0 bg-gradient-to-r from-[#050509] via-[#050509]/40 to-transparent" />
        <div className="absolute inset-0 bg-gradient-to-b from-[#050509]/30 via-transparent to-transparent" />
      </div>

      {/* Hero Content */}
      <div className="relative z-10 max-w-7xl mx-auto w-full px-6 pb-16 flex flex-col items-start gap-5">
        {/* Unboxed Metadata & Badges */}
        <div className="flex items-center gap-3 text-sm font-medium text-slate-300">
          <span className="px-2.5 py-0.5 rounded-md bg-purple-600/30 border border-purple-500/40 text-purple-300 font-semibold text-xs tracking-wider uppercase">
            Featured 4K HDR
          </span>
          <span aria-hidden="true">·</span>
          <div className="flex items-center gap-1 text-amber-400 font-semibold">
            <Star className="w-4 h-4 fill-amber-400" />
            <span>{movie.imdbRating} IMDb</span>
          </div>
          <span aria-hidden="true">·</span>
          <span>{movie.releaseYear}</span>
          <span aria-hidden="true">·</span>
          <span className="px-1.5 py-0.5 border border-white/20 rounded text-xs text-slate-300">{movie.rating}</span>
          <span aria-hidden="true">·</span>
          <span>{movie.duration}</span>
        </div>

        {/* Title */}
        <h1 className="text-4xl sm:text-6xl lg:text-7xl font-extrabold tracking-tight text-white max-w-3xl leading-none">
          {movie.title}
        </h1>

        {/* Genres unboxed */}
        <div className="flex items-center gap-2 text-xs sm:text-sm text-purple-300 font-medium">
          {(movie.genres || []).join('  •  ')}
        </div>

        {/* Synopsis */}
        <p className="text-sm sm:text-base text-slate-300 max-w-2xl line-clamp-3 leading-relaxed">
          {movie.synopsis}
        </p>

        {/* Action Buttons */}
        <div className="flex items-center gap-4 mt-2">
          <button
            onClick={() => (hasStream ? onPlay(movie) : onDetails(movie))}
            className="px-8 py-3.5 rounded-xl bg-gradient-to-r from-purple-600 to-blue-600 hover:from-purple-500 hover:to-blue-500 text-white font-bold flex items-center gap-3 shadow-xl shadow-purple-600/30 hover:scale-105 transition-all"
          >
            <Play className="w-5 h-5 fill-white" />
            <span>{hasStream ? 'Watch Now' : 'View Details & Watch'}</span>
          </button>

          <button
            onClick={() => onDetails(movie)}
            className="px-6 py-3.5 rounded-xl bg-white/10 hover:bg-white/20 backdrop-blur-md text-white font-semibold flex items-center gap-2.5 border border-white/20 transition-all hover:scale-105"
          >
            <Info className="w-5 h-5" />
            <span>More Info</span>
          </button>

          <button
            onClick={() => toggleWatchlist(movie.id)}
            aria-label="Add to Watchlist"
            className="p-3.5 rounded-xl bg-white/10 hover:bg-white/20 backdrop-blur-md text-white border border-white/20 transition-all hover:scale-105"
          >
            {saved ? <Check className="w-5 h-5 text-emerald-400" /> : <Bookmark className="w-5 h-5" />}
          </button>
        </div>
      </div>
    </div>
  );
};
