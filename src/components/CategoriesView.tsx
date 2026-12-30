import React, { useMemo } from 'react';
import { Compass, ArrowRight } from 'lucide-react';
import { MovieItem } from '../types/movie';
import { isPublishedContent } from '../services/searchService';
import { getGenrePath } from '../data/seoKeywords';
import {
  CINEVERSE_CATEGORIES,
  getEffectiveMovieCategories,
  getMoviesForCategory,
  normalizeCategoryLabel
} from '../utils/smartCategories';
import { AdaptivePosterGrid } from './AdaptivePosterGrid';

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

  const activeCategories = useMemo(() => {
    const ordered: string[] = [...CINEVERSE_CATEGORIES];
    const seen = new Set(ordered.map(c => c.toLowerCase()));

    for (const item of published) {
      for (const cat of [...getEffectiveMovieCategories(item), ...(item.genres || [])]) {
        const norm = normalizeCategoryLabel(cat);
        if (norm && !seen.has(norm.toLowerCase())) {
          seen.add(norm.toLowerCase());
          ordered.push(norm);
        }
      }
    }

    return ordered
      .map(category => ({
        category,
        items: getMoviesForCategory(published, category)
      }))
      .filter(section => section.items.length > 0);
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
          <div className="w-1.5 h-8 rounded-full bg-[#7C3AED]" />
          <h1 className="cine-section-heading text-3xl sm:text-5xl text-white">Genres &amp; Categories</h1>
        </div>
        <p className="text-xs sm:text-sm text-[#B8B4BC]">
          Explore curated cinematic worlds, regional industries, and TV categories across CINEVERSE
        </p>
      </div>

      <div className="flex flex-col gap-10 sm:gap-12">
        {activeCategories.map(({ category, items }) => {
          const genreHref = getGenrePath(category);

          return (
            <section key={category} className="flex flex-col gap-4">
              <div className="flex items-center justify-between gap-4">
                <h2 className="cine-section-heading text-2xl sm:text-3xl text-white flex items-center gap-2.5">
                  <Compass className="w-5 h-5 text-[#7C3AED]" />
                  <a
                    href={genreHref}
                    onClick={(e) => handleLinkClick(e, genreHref)}
                    className="hover:text-[#7C3AED] transition-colors"
                  >
                    {category}
                  </a>
                </h2>
                <a
                  href={genreHref}
                  onClick={(e) => handleLinkClick(e, genreHref)}
                  className="text-xs text-[#7C3AED] dark:text-[#A78BFA] hover:opacity-80 font-semibold flex items-center gap-1 transition-opacity shrink-0"
                >
                  <span>{items.length} {items.length === 1 ? 'title' : 'titles'}</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </a>
              </div>

              <AdaptivePosterGrid
                movies={items}
                onSelect={onSelect}
                onPlay={onPlay}
                categoryLabel={category}
              />
            </section>
          );
        })}
      </div>
    </div>
  );
};
