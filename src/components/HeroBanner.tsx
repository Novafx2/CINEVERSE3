import React from 'react';
import { Play, Info, Star, Bookmark, Check } from 'lucide-react';
import { MovieItem } from '../types/movie';
import { useAuth } from '../context/AuthContext';
import { getDescriptiveBackdropAlt, getOptimizedImageUrl } from '../utils/seoImage';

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
      {/* Background Image with Cinematic Black & Burgundy Scrims */}
      <div className="absolute inset-0 z-0 bg-[#070204]">
        {(movie.backdropUrl || movie.posterUrl) && (
          <img
            src={getOptimizedImageUrl(movie.backdropUrl || movie.posterUrl, 1280)}
            alt={getDescriptiveBackdropAlt(movie)}
            width={1280}
            height={720}
            loading="eager"
            fetchPriority="high"
            decoding="async"
            className="w-full h-full object-cover object-center scale-105 animate-in fade-in duration-1000"
            referrerPolicy="no-referrer"
          />
        )}
        {/* Scrim Overlays */}
        <div className="absolute inset-0 bg-gradient-to-t from-[#070204] via-[#070204]/65 to-transparent" />
        <div className="absolute inset-0 bg-gradient-to-r from-[#070204] via-[#1a050c]/50 to-transparent" />
        <div className="absolute inset-0 bg-gradient-to-b from-[#070204]/35 via-transparent to-transparent" />
      </div>

      {/* Hero Content */}
      <div className="relative z-10 max-w-7xl mx-auto w-full px-6 pb-16 flex flex-col items-start gap-5">
        {/* Unboxed Metadata & Badges */}
        <div className="flex items-center gap-3 text-sm font-medium text-white/85 flex-wrap">
          <span className="px-2.5 py-0.5 rounded-md bg-[#dc143c]/30 border border-pink-500/45 text-pink-200 font-semibold text-xs tracking-wider uppercase shadow-[0_0_16px_-4px_rgba(255,46,136,0.45)]">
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
          <span className="px-1.5 py-0.5 border border-red-400/35 rounded text-xs text-white/90">{movie.rating}</span>
          <span aria-hidden="true">·</span>
          <span>{movie.duration}</span>
        </div>

        {/* Featured Spotlight Title (h2 so homepage retains one primary h1) */}
        <h2 className="text-4xl sm:text-6xl lg:text-7xl font-extrabold tracking-tight text-white max-w-3xl leading-none drop-shadow-[0_6px_28px_rgba(0,0,0,0.85)]">
          {movie.title}
        </h2>

        {/* Genres unboxed */}
        <div className="flex items-center gap-2 text-xs sm:text-sm text-pink-300 font-semibold">
          {(movie.genres || []).join('  •  ')}
        </div>

        {/* Synopsis */}
        <p className="text-sm sm:text-base text-slate-200 max-w-2xl line-clamp-3 leading-relaxed">
          {movie.synopsis}
        </p>

        {/* Action Buttons */}
        <div className="flex items-center gap-4 mt-2 flex-wrap">
          <button
            onClick={() => (hasStream ? onPlay(movie) : onDetails(movie))}
            className="cine-btn-primary px-8 py-3.5 rounded-xl font-bold flex items-center gap-3 hover:scale-105"
          >
            <Play className="w-5 h-5 fill-white" />
            <span>{hasStream ? 'Watch Now' : 'View Details & Watch'}</span>
          </button>

          <button
            onClick={() => onDetails(movie)}
            className="px-6 py-3.5 rounded-xl bg-[#16060c]/75 hover:bg-red-950/70 backdrop-blur-md text-white font-semibold flex items-center gap-2.5 border border-red-500/35 hover:border-pink-400/65 transition-all hover:scale-105"
          >
            <Info className="w-5 h-5" />
            <span>More Info</span>
          </button>

          <button
            onClick={() => toggleWatchlist(movie.id)}
            aria-label="Add to Watchlist"
            className="p-3.5 rounded-xl bg-[#16060c]/75 hover:bg-red-950/70 backdrop-blur-md text-white border border-red-500/35 hover:border-pink-400/65 transition-all hover:scale-105"
          >
            {saved ? <Check className="w-5 h-5 text-emerald-400" /> : <Bookmark className="w-5 h-5" />}
          </button>
        </div>
      </div>
    </div>
  );
};
