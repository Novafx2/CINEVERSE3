import React, { useState } from 'react';
import { Play, Info, Star, Sparkles } from 'lucide-react';
import { MovieItem } from '../types/movie';
import { MovieCard } from './MovieCard';
import { useTheme } from '../context/ThemeContext';
import { getEffectiveMovieCategories } from '../utils/smartCategories';
import { getMovieCanonicalPath, getWatchCanonicalPath } from '../data/seoKeywords';
import { isMovieUnreleased } from '../services/movieAvailabilityService';
import { NotifyMeButton } from './NotifyMeButton';

interface CategoryShowcaseStripProps {
  movies: MovieItem[];
  onSelect: (movie: MovieItem) => void;
  onPlay: (movie: MovieItem) => void;
  categoryLabel?: string;
}

/**
 * Renders 1-3 consistent-sized MovieCard posters alongside a sleek dark glass
 * spotlight details panel so sparse categories fill horizontal space cleanly
 * without stretching posters or leaving blank grid columns.
 */
export const CategoryShowcaseStrip: React.FC<CategoryShowcaseStripProps> = ({
  movies,
  onSelect,
  onPlay,
  categoryLabel
}) => {
  const [activeIdx, setActiveIdx] = useState(0);
  const { theme } = useTheme();
  const isLight = theme === 'light';
  const safeIdx = activeIdx < movies.length ? activeIdx : 0;
  const activeMovie = movies[safeIdx];

  if (!activeMovie) return null;

  const hasStream = Boolean(
    activeMovie.hasStreamingSource ||
      activeMovie.streamUrl ||
      (activeMovie.videoSources && activeMovie.videoSources.length > 0)
  );
  const categories = getEffectiveMovieCategories(activeMovie).slice(0, 4);

  return (
    <div
      className={`cv-dark-surface cine-card-glass rounded-2xl p-3 sm:p-4 lg:p-5 flex flex-row items-stretch gap-3.5 sm:gap-5 border relative overflow-hidden ${
        isLight
          ? 'bg-gradient-to-br from-[#22242D] to-[#171920] border-[#2E323D] text-white shadow-[0_16px_38px_-14px_rgba(15,23,42,0.38)]'
          : 'border-white/[0.12]'
      }`}
    >
      {!isLight && (
        <>
          <div
            className="pointer-events-none absolute -right-12 -top-12 w-56 h-56 rounded-full bg-[#8B5CF6]/12 blur-3xl"
            aria-hidden="true"
          />
          <div
            className="pointer-events-none absolute left-1/3 -bottom-16 w-48 h-40 rounded-full bg-[#7C3AED]/12 blur-3xl"
            aria-hidden="true"
          />
        </>
      )}

      {/* Consistent Poster Cards */}
      <div className="flex items-center gap-2.5 sm:gap-3.5 shrink-0 relative z-10">
        {movies.map((movie, idx) => (
          <div
            key={movie.id}
            onMouseEnter={() => setActiveIdx(idx)}
            className={`rounded-xl transition-all ${
              movies.length > 1 && idx === safeIdx
                ? 'ring-2 ring-[#7C3AED]/75 ring-offset-2 ring-offset-[#09090D]'
                : ''
            }`}
          >
            <MovieCard movie={movie} onSelect={onSelect} onPlay={onPlay} />
          </div>
        ))}
      </div>

      {/* Balanced Spotlight Info Panel */}
      <div className="flex-1 min-w-0 flex flex-col justify-between gap-2.5 py-0.5 relative z-10">
        <div className="flex flex-col gap-1.5 sm:gap-2 min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            {categoryLabel && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#7C3AED]/15 border border-[#7C3AED]/35 text-[10px] font-bold uppercase tracking-wider text-violet-200">
                <Sparkles className="w-2.5 h-2.5 text-[#A78BFA]" />
                <span>{categoryLabel}</span>
              </span>
            )}
            {typeof activeMovie.imdbRating === 'number' && activeMovie.imdbRating > 0 && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-500/15 border border-amber-400/30 text-[10.5px] font-bold text-amber-300 tabular-nums">
                <Star className="w-2.5 h-2.5 fill-amber-400 text-amber-400" />
                <span>{activeMovie.imdbRating.toFixed(1)}</span>
              </span>
            )}
            <span className="text-[11px] text-[#B8B4BC] font-medium truncate">
              {[activeMovie.releaseYear, activeMovie.language, activeMovie.duration !== 'Feature Film' ? activeMovie.duration : null]
                .filter(Boolean)
                .join(' · ')}
            </span>
          </div>

          <h3 className="text-base sm:text-xl font-extrabold text-white tracking-tight line-clamp-2 sm:line-clamp-1">
            {activeMovie.title}
          </h3>

          {activeMovie.synopsis && (
            <p className="text-xs sm:text-sm text-[#B8B4BC] leading-relaxed line-clamp-2 sm:line-clamp-3 max-w-2xl">
              {activeMovie.synopsis}
            </p>
          )}

          {categories.length > 0 && (
            <div className="hidden sm:flex items-center gap-1.5 flex-wrap pt-0.5">
              {categories.map(cat => (
                <span
                  key={cat}
                  className="px-2 py-0.5 rounded-md bg-white/[0.06] border border-white/10 text-[10.5px] font-medium text-white/85"
                >
                  {cat}
                </span>
              ))}
            </div>
          )}
        </div>

        <div className="flex items-center justify-between gap-2 flex-wrap pt-1">
          <div className="flex items-center gap-2 flex-wrap">
            {isMovieUnreleased(activeMovie) ? (
              <NotifyMeButton movie={activeMovie} size="compact" showConfirmation={false} />
            ) : (
              <a
                href={hasStream ? getWatchCanonicalPath(activeMovie) : getMovieCanonicalPath(activeMovie)}
                onClick={(e) => {
                  if (!e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey && e.button === 0) {
                    e.preventDefault();
                    if (hasStream) onPlay(activeMovie);
                    else onSelect(activeMovie);
                  }
                }}
                className="cine-btn-primary px-3.5 sm:px-4 py-2 rounded-xl text-[11px] sm:text-xs font-bold uppercase tracking-wider text-white inline-flex items-center gap-1.5 min-h-[36px]"
              >
                <Play className="w-3.5 h-3.5 fill-white" />
                <span>{hasStream ? 'Watch Now' : 'View Title'}</span>
              </a>
            )}

            <a
              href={getMovieCanonicalPath(activeMovie)}
              onClick={(e) => {
                if (!e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey && e.button === 0) {
                  e.preventDefault();
                  onSelect(activeMovie);
                }
              }}
              className="cine-btn-secondary px-3 sm:px-3.5 py-2 rounded-xl text-[11px] sm:text-xs font-semibold text-white inline-flex items-center gap-1.5 min-h-[36px]"
            >
              <Info className="w-3.5 h-3.5 text-[#A78BFA]" />
              <span className="hidden sm:inline">Details</span>
            </a>
          </div>

          {movies.length > 1 && (
            <div className="hidden md:flex items-center gap-1.5">
              {movies.map((m, idx) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setActiveIdx(idx)}
                  className={`px-2.5 py-1 rounded-lg text-[10.5px] font-semibold transition-colors max-w-[130px] truncate ${
                    idx === safeIdx
                      ? 'bg-[#7C3AED]/25 text-white border border-[#7C3AED]/60'
                      : 'bg-white/5 text-[#B8B4BC] hover:text-white border border-white/10'
                  }`}
                >
                  {m.title}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

interface AdaptivePosterGridProps {
  movies: MovieItem[];
  onSelect: (movie: MovieItem) => void;
  onPlay: (movie: MovieItem) => void;
  categoryLabel?: string;
}

/**
 * Responsive poster grid that eliminates trailing empty spaces and orphan gaps
 * for any movie count (1, 2, 3, 4, 5, 6, or more) across desktop, tablet, and mobile.
 */
export const AdaptivePosterGrid: React.FC<AdaptivePosterGridProps> = ({
  movies,
  onSelect,
  onPlay,
  categoryLabel
}) => {
  const count = movies.length;
  if (count === 0) return null;

  if (count === 1) {
    return (
      <CategoryShowcaseStrip
        movies={movies}
        onSelect={onSelect}
        onPlay={onPlay}
        categoryLabel={categoryLabel}
      />
    );
  }

  if (count === 2) {
    return (
      <>
        <div className="grid grid-cols-2 gap-3 sm:hidden">
          {movies.map(movie => (
            <MovieCard key={movie.id} movie={movie} fluid onSelect={onSelect} onPlay={onPlay} />
          ))}
        </div>
        <div className="hidden sm:block">
          <CategoryShowcaseStrip
            movies={movies}
            onSelect={onSelect}
            onPlay={onPlay}
            categoryLabel={categoryLabel}
          />
        </div>
      </>
    );
  }

  if (count === 3) {
    return (
      <>
        <div className="grid grid-cols-3 lg:hidden gap-2.5 sm:gap-4">
          {movies.map(movie => (
            <MovieCard key={movie.id} movie={movie} fluid onSelect={onSelect} onPlay={onPlay} />
          ))}
        </div>
        <div className="hidden lg:block">
          <CategoryShowcaseStrip
            movies={movies}
            onSelect={onSelect}
            onPlay={onPlay}
            categoryLabel={categoryLabel}
          />
        </div>
      </>
    );
  }

  if (count === 4) {
    return (
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3.5 sm:gap-5">
        {movies.map(movie => (
          <MovieCard key={movie.id} movie={movie} fluid onSelect={onSelect} onPlay={onPlay} />
        ))}
      </div>
    );
  }

  if (count === 5) {
    return (
      <>
        {/* Mobile/Small Tablet: clean 2-up top + 3-up bottom, zero empty trailing slots */}
        <div className="flex flex-col gap-3 md:hidden">
          <div className="grid grid-cols-2 gap-3">
            {movies.slice(0, 2).map(movie => (
              <MovieCard key={movie.id} movie={movie} fluid onSelect={onSelect} onPlay={onPlay} />
            ))}
          </div>
          <div className="grid grid-cols-3 gap-2.5 sm:gap-3.5">
            {movies.slice(2, 5).map(movie => (
              <MovieCard key={movie.id} movie={movie} fluid onSelect={onSelect} onPlay={onPlay} />
            ))}
          </div>
        </div>
        {/* Tablet/Desktop: 5 balanced full-width columns */}
        <div className="hidden md:grid md:grid-cols-5 gap-4 lg:gap-5">
          {movies.map(movie => (
            <MovieCard key={movie.id} movie={movie} fluid onSelect={onSelect} onPlay={onPlay} />
          ))}
        </div>
      </>
    );
  }

  if (count === 6) {
    return (
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3.5 sm:gap-5">
        {movies.map(movie => (
          <MovieCard key={movie.id} movie={movie} fluid onSelect={onSelect} onPlay={onPlay} />
        ))}
      </div>
    );
  }

  return (
    <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 2xl:grid-cols-7 gap-3.5 sm:gap-5 lg:gap-6">
      {movies.map(movie => (
        <MovieCard key={movie.id} movie={movie} fluid onSelect={onSelect} onPlay={onPlay} />
      ))}
    </div>
  );
};
