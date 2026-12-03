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
}

export const MovieRow: React.FC<MovieRowProps> = ({
  title,
  movies,
  onSelect,
  onPlay,
  viewAllHref,
  onViewAll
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
    <section aria-label={title} className="w-full py-4 sm:py-6 px-4 sm:px-6 max-w-7xl mx-auto">
      <div className="flex items-center justify-between gap-3 mb-4">
        <div className="flex items-center gap-3 min-w-0">
          <span aria-hidden="true" className="w-1.5 h-6 sm:h-7 rounded-full bg-[#E50935] shrink-0" />
          <h2 className="cine-section-heading text-2xl sm:text-3xl text-white truncate">
            {title}
          </h2>
          {viewAllHref && onViewAll && (
            <a
              href={viewAllHref}
              onClick={(e) => {
                if (!e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey && e.button === 0) {
                  e.preventDefault();
                  onViewAll();
                }
              }}
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#F04478] hover:text-white transition-colors ml-1 sm:ml-2 shrink-0"
            >
              <span className="hidden xs:inline sm:inline">Explore All</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </a>
          )}
        </div>

        <div className="hidden sm:flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => handleScroll('left')}
            aria-label={`Scroll ${title} left`}
            className="min-w-[40px] min-h-[40px] rounded-xl bg-[#141017] hover:bg-[#E50935]/20 text-white border border-white/15 hover:border-[#E50935]/60 flex items-center justify-center transition-all"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => handleScroll('right')}
            aria-label={`Scroll ${title} right`}
            className="min-w-[40px] min-h-[40px] rounded-xl bg-[#141017] hover:bg-[#E50935]/20 text-white border border-white/15 hover:border-[#E50935]/60 flex items-center justify-center transition-all"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </div>

      <div
        ref={rowRef}
        className="flex items-stretch gap-3.5 sm:gap-5 overflow-x-auto pb-3 pt-1 scrollbar-none snap-x snap-mandatory scroll-smooth"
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
