import React, { useRef } from 'react';
import { ChevronLeft, ChevronRight, ArrowRight } from 'lucide-react';
import { MovieItem } from '../types/movie';
import { MovieCard } from './MovieCard';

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

  const handleScroll = (direction: 'left' | 'right') => {
    if (rowRef.current) {
      const { scrollLeft, clientWidth } = rowRef.current;
      const scrollAmount = Math.max(260, clientWidth * 0.78);
      rowRef.current.scrollTo({
        left: direction === 'left' ? scrollLeft - scrollAmount : scrollLeft + scrollAmount,
        behavior: 'smooth'
      });
    }
  };

  if (!movies || movies.length === 0) return null;

  return (
    <section aria-label={title} className="w-full py-2.5 sm:py-4 px-3.5 sm:px-6 md:px-10 lg:px-16 max-w-[1380px] md:max-w-[1580px] lg:max-w-[1720px] xl:max-w-[1840px] mx-auto">
      <div className="flex items-center justify-between gap-3 mb-2.5 sm:mb-3.5">
        <div className="flex items-center gap-2 sm:gap-2.5 min-w-0">
          {icon ? (
            <span className="shrink-0">{icon}</span>
          ) : (
            <span aria-hidden="true" className="w-1.5 h-5 sm:h-6 rounded-full bg-[#E50935] shrink-0" />
          )}
          <h2 className="text-[16px] sm:text-xl font-bold text-white tracking-tight truncate">
            {title}
          </h2>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <div className="hidden md:flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => handleScroll('left')}
              aria-label={`Scroll ${title} left`}
              className="w-8 h-8 rounded-full bg-white/[0.05] hover:bg-[#E50935]/20 text-white/80 hover:text-white border border-white/15 hover:border-[#3B82F6]/60 flex items-center justify-center transition-all"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => handleScroll('right')}
              aria-label={`Scroll ${title} right`}
              className="w-8 h-8 rounded-full bg-white/[0.05] hover:bg-[#E50935]/20 text-white/80 hover:text-white border border-white/15 hover:border-[#8B5CF6]/60 flex items-center justify-center transition-all"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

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

      <div
        ref={rowRef}
        className="flex items-stretch gap-2.5 sm:gap-3 overflow-x-auto pb-2 pt-0.5 scrollbar-none snap-x snap-mandatory scroll-smooth"
      >
        {movies.map((movie) => (
          <div key={movie.id} className="snap-start shrink-0">
            <MovieCard movie={movie} onSelect={onSelect} onPlay={onPlay} />
          </div>
        ))}
      </div>
    </section>
  );
};
