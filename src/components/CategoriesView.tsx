import React, { useMemo } from 'react';
import { Compass, ArrowRight } from 'lucide-react';
import { MovieItem } from '../types/movie';
import { genresList } from '../data/mockMovies';
import { MovieCard } from './MovieCard';
import { isPublishedContent } from '../services/searchService';
import { getGenrePath } from '../data/seoKeywords';

interface CategoriesViewProps {
  movies: MovieItem[];
  onSelect: (movie: MovieItem) => void;
  onPlay: (movie: MovieItem) => void;
  onNavigatePath?: (path: string) => void;
}

export const CategoriesView: React.FC<CategoriesViewProps> = ({
  movies,
  onSelect,
  onPlay,
  onNavigatePath
}) => {
  const published = useMemo(() => movies.filter(isPublishedContent), [movies]);

  const activeGenres = useMemo(() => {
    const genreSet = new Set<string>(genresList.filter(g => g !== 'All'));
    published.forEach(m => (m.genres || []).forEach(g => genreSet.add(g)));
    return Array.from(genreSet);
  }, [published]);

  const handleLinkClick = (e: React.MouseEvent<HTMLAnchorElement>, path: string) => {
    if (onNavigatePath && !e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey && e.button === 0) {
      e.preventDefault();
      onNavigatePath(path);
    }
  };

  return (
    <div className="max-w-[1440px] 2xl:max-w-[1600px] mx-auto px-4 sm:px-6 md:px-12 py-8 sm:py-12 flex flex-col gap-10">
      <div className="flex flex-col gap-2">
        <div className="flex items-center gap-3">
          <div className="w-1.5 h-8 rounded-full bg-[#E50935]" />
          <h1 className="cine-section-heading text-3xl sm:text-5xl text-white">Genres &amp; Categories</h1>
        </div>
        <p className="text-xs sm:text-sm text-[#B8B4BC]">
          Explore curated cinematic worlds and TV genres across CINEVERSE
        </p>
      </div>

      <div className="flex flex-col gap-10 sm:gap-12">
        {activeGenres.map(genre => {
          const genreMovies = published.filter(m =>
            (m.genres || []).some(g => g.toLowerCase() === genre.toLowerCase())
          );
          if (genreMovies.length === 0) return null;
          const genreHref = getGenrePath(genre);

          return (
            <section key={genre} className="flex flex-col gap-4">
              <div className="flex items-center justify-between gap-4">
                <h2 className="cine-section-heading text-2xl sm:text-3xl text-white flex items-center gap-2.5">
                  <Compass className="w-5 h-5 text-[#E50935]" />
                  <a
                    href={genreHref}
                    onClick={(e) => handleLinkClick(e, genreHref)}
                    className="hover:text-[#F04478] transition-colors"
                  >
                    {genre}
                  </a>
                </h2>
                <a
                  href={genreHref}
                  onClick={(e) => handleLinkClick(e, genreHref)}
                  className="text-xs text-[#F04478] hover:text-white font-semibold flex items-center gap-1 transition-colors shrink-0"
                >
                  <span>{genreMovies.length} {genreMovies.length === 1 ? 'title' : 'titles'}</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </a>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 2xl:grid-cols-7 gap-3.5 sm:gap-5 lg:gap-6">
                {genreMovies.map(movie => (
                  <MovieCard key={movie.id} movie={movie} fluid onSelect={onSelect} onPlay={onPlay} />
                ))}
              </div>
            </section>
          );
        })}
      </div>
    </div>
  );
};
