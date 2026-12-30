import React, { useRef } from 'react';
import { ChevronLeft, ChevronRight, ArrowRight } from 'lucide-react';
import { MovieItem } from '../types/movie';
import { MovieCard } from './MovieCard';
import { CategoryShowcaseStrip } from './AdaptivePosterGrid';
import { useTheme } from '../context/ThemeContext';

interface MovieRowProps {
  title: string;
  movies: MovieItem[];
  onSelect: (movie: MovieItem) => void;
  onPlay: (movie: MovieItem) => void;
  viewAllHref?: string;
  onViewAll?: () => void;
  icon?: React.ReactNode;
  seeAllLabel?: string;
}

export const MovieRow: React.FC<MovieRowProps> = ({
  title,
  movies,
  onSelect,
  onPlay,
  viewAllHref,
  onViewAll,
  icon,
  seeAllLabel = 'See All'
}) => {
  const rowRef = useRef<HTMLDivElement>(null);
  const { theme } = useTheme();
  const isLight = theme === 'light';

  const handleScroll = (direction: 'left' | 'right') => {
    if (rowRef.current) {
      const { scrollLeft, clientWidth } = rowRef.current;
      const scrollAmount = Math.max(260, clientWidth * 0.85);
      rowRef.current.scrollTo({
        left: direction === 'left' ? scrollLeft - scrollAmount : scrollLeft + scrollAmount,
        behavior: 'smooth'
      });
    }
  };

  if (!movies || movies.length === 0) return null;

  const count = movies.length;
  const showDesktopArrows = count > 6;

  return (
    <section
      aria-label={title}
      className="w-full py-2.5 sm:py-4 px-3.5 sm:px-6 md:px-12 max-w-[1440px] 2xl:max-w-[1600px] mx-auto"
    >
      <div className="flex items-center justify-between gap-3 mb-2.5 sm:mb-3.5">
        <div className="flex items-center gap-2 sm:gap-2.5 min-w-0">
          {icon ? (
            <span className="shrink-0">{icon}</span>
          ) : (
            <span aria-hidden="true" className="w-1.5 h-5 sm:h-6 rounded-full bg-[#7C3AED] shrink-0" />
          )}
          <h2
            className={`text-[16px] sm:text-xl font-bold tracking-tight truncate ${
              isLight ? 'text-[#111216]' : 'text-white'
            }`}
          >
            {title}
          </h2>
          <span
            className={`hidden sm:inline-flex items-center px-2 py-0.5 rounded-full border text-[10.5px] font-mono shrink-0 ${
              isLight
                ? 'bg-[#EDE9FE] border-violet-300/80 text-[#5B21B6] font-bold'
                : 'bg-white/[0.06] border-white/10 text-[#B8B4BC]'
            }`}
          >
            {count}
          </span>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {showDesktopArrows && (
            <div className="hidden md:flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => handleScroll('left')}
                aria-label={`Scroll ${title} left`}
                className={`w-8 h-8 rounded-full border flex items-center justify-center transition-all ${
                  isLight
                    ? 'bg-white hover:bg-[#F5F2FF] text-[#181A20] hover:text-[#6D28D9] border-violet-200 hover:border-[#7C3AED] shadow-xs'
                    : 'bg-white/[0.05] hover:bg-[#7C3AED]/25 text-white/80 hover:text-white border-white/15 hover:border-[#8B5CF6]/65'
                }`}
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => handleScroll('right')}
                aria-label={`Scroll ${title} right`}
                className={`w-8 h-8 rounded-full border flex items-center justify-center transition-all ${
                  isLight
                    ? 'bg-white hover:bg-[#F5F2FF] text-[#181A20] hover:text-[#6D28D9] border-violet-200 hover:border-[#7C3AED] shadow-xs'
                    : 'bg-white/[0.05] hover:bg-[#7C3AED]/25 text-white/80 hover:text-white border-white/15 hover:border-[#8B5CF6]/65'
                }`}
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          )}

          {viewAllHref && onViewAll && (
            <a
              href={viewAllHref}
              onClick={(e) => {
                if (!e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey && e.button === 0) {
                  e.preventDefault();
                  onViewAll();
                }
              }}
              className="cv-see-all-pill inline-flex items-center gap-1.5 px-3 sm:px-3.5 py-1 sm:py-1.5 rounded-full text-[11px] sm:text-xs font-semibold text-white shrink-0"
            >
              <span>{seeAllLabel}</span>
              <ArrowRight className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
            </a>
          )}
        </div>
      </div>

      {/* Responsive adaptive layout: zero trailing blank gaps on sparse rows, crisp edge-to-edge carousel for 6+ items */}
      {count === 1 ? (
        <CategoryShowcaseStrip
          movies={movies}
          onSelect={onSelect}
          onPlay={onPlay}
          categoryLabel={title}
        />
      ) : count === 2 ? (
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
              categoryLabel={title}
            />
          </div>
        </>
      ) : count === 3 ? (
        <>
          <div className="grid grid-cols-3 lg:hidden gap-2.5 sm:gap-3.5">
            {movies.map(movie => (
              <MovieCard key={movie.id} movie={movie} fluid onSelect={onSelect} onPlay={onPlay} />
            ))}
          </div>
          <div className="hidden lg:block">
            <CategoryShowcaseStrip
              movies={movies}
              onSelect={onSelect}
              onPlay={onPlay}
              categoryLabel={title}
            />
          </div>
        </>
      ) : count === 4 ? (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 sm:gap-3.5 xl:gap-4">
          {movies.map(movie => (
            <MovieCard key={movie.id} movie={movie} fluid onSelect={onSelect} onPlay={onPlay} />
          ))}
        </div>
      ) : count === 5 ? (
        <>
          <div
            ref={rowRef}
            className="grid grid-flow-col auto-cols-[calc((100%-0.625rem)/2)] sm:auto-cols-[calc((100%-1.5rem)/3)] gap-2.5 sm:gap-3 overflow-x-auto pb-2 pt-0.5 scrollbar-none snap-x snap-mandatory scroll-smooth touch-pan-x md:hidden"
          >
            {movies.map(movie => (
              <div key={movie.id} className="snap-start">
                <MovieCard movie={movie} fluid onSelect={onSelect} onPlay={onPlay} />
              </div>
            ))}
          </div>
          <div className="hidden md:grid md:grid-cols-5 gap-3.5 xl:gap-4">
            {movies.map(movie => (
              <MovieCard key={movie.id} movie={movie} fluid onSelect={onSelect} onPlay={onPlay} />
            ))}
          </div>
        </>
      ) : (
        <div
          ref={rowRef}
          className="grid grid-flow-col auto-cols-[calc((100%-0.625rem)/2)] sm:auto-cols-[calc((100%-1.5rem)/3)] md:auto-cols-[calc((100%-2.25rem)/4)] lg:auto-cols-[calc((100%-3rem)/5)] xl:auto-cols-[calc((100%-4.375rem)/6)] gap-2.5 sm:gap-3 xl:gap-3.5 overflow-x-auto pb-2 pt-0.5 scrollbar-none snap-x snap-mandatory scroll-smooth touch-pan-x"
        >
          {movies.map(movie => (
            <div key={movie.id} className="snap-start">
              <MovieCard movie={movie} fluid onSelect={onSelect} onPlay={onPlay} />
            </div>
          ))}
        </div>
      )}
    </section>
  );
};
