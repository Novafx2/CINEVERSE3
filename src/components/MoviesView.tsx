import React, { useState, useMemo } from 'react';
import { Sparkles, SlidersHorizontal, ChevronDown, RotateCcw } from 'lucide-react';
import { MovieItem } from '../types/movie';
import { genresList, languagesList } from '../data/mockMovies';
import { filterAndSortContent, SortOption } from '../services/searchService';
import { getEffectiveMovieCategories } from '../utils/smartCategories';
import { CatalogMovieCard } from './CatalogMovieCard';

interface MoviesViewProps {
  movies: MovieItem[];
  onSelect: (movie: MovieItem) => void;
  onPlay: (movie: MovieItem) => void;
  onOpenMembership?: () => void;
}

export const MoviesView: React.FC<MoviesViewProps> = ({ movies, onSelect, onPlay, onOpenMembership }) => {
  const [selectedGenre, setSelectedGenre] = useState('All');
  const [selectedLanguage, setSelectedLanguage] = useState('All');
  const [selectedYear, setSelectedYear] = useState('All');
  const [selectedRating, setSelectedRating] = useState('All');
  const [featuredOnly, setFeaturedOnly] = useState(false);
  const [trendingOnly, setTrendingOnly] = useState(false);
  const [sortBy, setSortBy] = useState<SortOption>('recent');
  const [visibleCount, setVisibleCount] = useState(15);
  const [showFiltersMobile, setShowFiltersMobile] = useState(false);

  const ratingOptions = ['All', 'G', 'PG', 'PG-13', 'R'];
  const sortOptions: { id: SortOption; label: string }[] = [
    { id: 'recent', label: 'Recently Added' },
    { id: 'newest', label: 'Newest Releases' },
    { id: 'oldest', label: 'Oldest Releases' },
    { id: 'rating', label: 'Highest Rated' },
    { id: 'alpha_asc', label: 'A–Z' },
    { id: 'alpha_desc', label: 'Z–A' }
  ];

  const availableGenres = useMemo(() => {
    const movieItems = movies.filter(m => m.type === 'movie');
    const all = Array.from(
      new Set([
        ...genresList.filter(g => g !== 'All'),
        ...movieItems.flatMap(m => [...getEffectiveMovieCategories(m), ...(m.genres || [])])
      ])
    ).sort();
    return ['All', ...all];
  }, [movies]);

  const filteredAndSorted = useMemo(() => {
    return filterAndSortContent(movies, {
      contentType: 'movie',
      genre: selectedGenre,
      year: selectedYear,
      language: selectedLanguage,
      rating: selectedRating,
      featuredOnly,
      trendingOnly,
      sortBy
    });
  }, [movies, selectedGenre, selectedYear, selectedLanguage, selectedRating, featuredOnly, trendingOnly, sortBy]);

  const displayedMovies = filteredAndSorted.slice(0, visibleCount);

  const handleResetFilters = () => {
    setSelectedGenre('All');
    setSelectedLanguage('All');
    setSelectedYear('All');
    setSelectedRating('All');
    setFeaturedOnly(false);
    setTrendingOnly(false);
    setSortBy('recent');
    setVisibleCount(15);
  };

  const hasActiveFilters =
    selectedGenre !== 'All' ||
    selectedLanguage !== 'All' ||
    selectedYear !== 'All' ||
    selectedRating !== 'All' ||
    featuredOnly ||
    trendingOnly ||
    sortBy !== 'recent';

  const availableYears = useMemo(() => {
    const years = Array.from(
      new Set(
        movies
          .filter(m => m.type === 'movie' && m.releaseYear)
          .map(m => m.releaseYear)
      )
    ).sort((a, b) => b - a);
    return years.length > 0 ? years : [2026, 2025, 2024];
  }, [movies]);

  const availableLanguages = useMemo(() => {
    const langs = Array.from(
      new Set([
        ...languagesList.filter(l => l !== 'All'),
        ...movies.filter(m => m.type === 'movie' && m.language).map(m => m.language as string)
      ])
    ).sort();
    return ['All', ...langs];
  }, [movies]);

  return (
    <div className="cv-movies-catalog-page max-w-[1440px] 2xl:max-w-[1600px] mx-auto px-4 sm:px-6 md:px-12 py-8 sm:py-10 flex flex-col gap-6 sm:gap-7">
      <div className="flex flex-col gap-2">
        <div className="flex items-center gap-3">
          <div className="cv-catalog-accent-bar w-1.5 h-8 rounded-full bg-[#7C3AED]" />
          <h1 className="cv-catalog-title cine-section-heading text-3xl sm:text-5xl text-white">Movies Catalog</h1>
        </div>
        <p className="cv-catalog-subtitle text-xs sm:text-sm text-[#B8B4BC]">
          Explore curated feature films with genre filters, sorting, and instant watch access
        </p>
      </div>

      {/* Mobile filter toggle */}
      <div className="sm:hidden flex items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => setShowFiltersMobile(!showFiltersMobile)}
          className="cv-catalog-mobile-filter-btn px-4 py-2.5 rounded-xl bg-[#141017] border border-white/15 text-xs font-semibold text-white flex items-center gap-2 min-h-[44px]"
        >
          <SlidersHorizontal className="w-4 h-4 text-[#8B5CF6]" />
          <span>{showFiltersMobile ? 'Hide Filters' : 'Filters & Sort'}</span>
          <ChevronDown className={`w-3.5 h-3.5 transition-transform ${showFiltersMobile ? 'rotate-180' : ''}`} />
        </button>

        {hasActiveFilters && (
          <button
            type="button"
            onClick={handleResetFilters}
            className="cv-catalog-reset-btn text-xs text-[#A78BFA] hover:text-white font-semibold px-3 py-2 min-h-[44px]"
          >
            Reset
          </button>
        )}
      </div>

      {/* Filter & Sort Controls Panel */}
      <div className={`cv-catalog-filter-panel cine-card-glass p-4 sm:p-6 rounded-2xl flex flex-col gap-5 ${showFiltersMobile ? 'flex' : 'hidden sm:flex'}`}>
        <div className="cv-catalog-divider flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-4 border-b border-white/10">
          <div className="flex flex-col gap-2 min-w-0">
            <label className="cv-catalog-label text-[11px] font-bold text-[#B8B4BC] uppercase tracking-wider">Genre</label>
            <div className="flex items-center gap-2 overflow-x-auto pb-1 scrollbar-none">
              {availableGenres.map(genre => (
                <button
                  key={genre}
                  type="button"
                  onClick={() => { setSelectedGenre(genre); setVisibleCount(15); }}
                  className={`px-3.5 py-2 rounded-xl text-xs font-semibold whitespace-nowrap transition-all shrink-0 min-h-[38px] ${
                    selectedGenre === genre
                      ? 'cv-catalog-chip-active cine-btn-primary text-white'
                      : 'cv-catalog-chip bg-[#09090D] text-[#B8B4BC] border border-white/10 hover:text-white'
                  }`}
                >
                  {genre}
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-col gap-2 shrink-0">
            <label className="cv-catalog-label text-[11px] font-bold text-[#B8B4BC] uppercase tracking-wider">Sort Criteria</label>
            <div className="flex items-center gap-1.5 flex-wrap">
              {sortOptions.map(sort => (
                <button
                  key={sort.id}
                  type="button"
                  onClick={() => setSortBy(sort.id)}
                  className={`px-3 py-2 rounded-xl text-xs font-semibold transition-all min-h-[38px] ${
                    sortBy === sort.id
                      ? 'cv-catalog-sort-chip-active bg-[#7C3AED] text-white shadow-md shadow-[#7C3AED]/25'
                      : 'cv-catalog-sort-chip bg-[#09090D] text-[#B8B4BC] border border-white/10 hover:text-white'
                  }`}
                >
                  {sort.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="flex flex-col gap-1.5">
            <label className="cv-catalog-label text-[11px] font-bold text-[#B8B4BC] uppercase">Language</label>
            <select
              value={selectedLanguage}
              onChange={(e) => { setSelectedLanguage(e.target.value); setVisibleCount(15); }}
              className="cv-catalog-select bg-[#09090D] border border-white/15 rounded-xl px-3 py-2.5 text-xs text-white focus:outline-none focus:border-[#7C3AED] min-h-[42px]"
            >
              {availableLanguages.map(lang => (
                <option key={lang} value={lang}>{lang}</option>
              ))}
            </select>
          </div>

          <div className="flex flex-col gap-1.5">
            <label className="cv-catalog-label text-[11px] font-bold text-[#B8B4BC] uppercase">Release Year</label>
            <select
              value={selectedYear}
              onChange={(e) => { setSelectedYear(e.target.value); setVisibleCount(15); }}
              className="cv-catalog-select bg-[#09090D] border border-white/15 rounded-xl px-3 py-2.5 text-xs text-white focus:outline-none focus:border-[#7C3AED] min-h-[42px]"
            >
              <option value="All">All Years</option>
              {availableYears.map(yr => (
                <option key={yr} value={String(yr)}>{yr}</option>
              ))}
            </select>
          </div>

          <div className="flex flex-col gap-1.5">
            <label className="cv-catalog-label text-[11px] font-bold text-[#B8B4BC] uppercase">Maturity Rating</label>
            <select
              value={selectedRating}
              onChange={(e) => { setSelectedRating(e.target.value); setVisibleCount(15); }}
              className="cv-catalog-select bg-[#09090D] border border-white/15 rounded-xl px-3 py-2.5 text-xs text-white focus:outline-none focus:border-[#7C3AED] min-h-[42px]"
            >
              {ratingOptions.map(r => (
                <option key={r} value={r}>{r}</option>
              ))}
            </select>
          </div>

          <div className="flex items-center gap-4 pt-2 lg:pt-6 flex-wrap">
            <label className="cv-catalog-checkbox-label flex items-center gap-2 cursor-pointer text-xs text-[#B8B4BC] hover:text-white min-h-[36px]">
              <input
                type="checkbox"
                checked={featuredOnly}
                onChange={(e) => { setFeaturedOnly(e.target.checked); setVisibleCount(15); }}
                className="accent-[#7C3AED] rounded"
              />
              <span>Featured</span>
            </label>

            <label className="cv-catalog-checkbox-label flex items-center gap-2 cursor-pointer text-xs text-[#B8B4BC] hover:text-white min-h-[36px]">
              <input
                type="checkbox"
                checked={trendingOnly}
                onChange={(e) => { setTrendingOnly(e.target.checked); setVisibleCount(15); }}
                className="accent-[#7C3AED] rounded"
              />
              <span>Trending</span>
            </label>

            {hasActiveFilters && (
              <button
                type="button"
                onClick={handleResetFilters}
                className="cv-catalog-reset-btn text-xs text-[#A78BFA] hover:text-white font-semibold flex items-center gap-1 ml-auto min-h-[36px]"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Reset</span>
              </button>
            )}
          </div>
        </div>
      </div>

      <div className="cv-catalog-count-bar flex items-center justify-between text-xs text-[#B8B4BC] font-mono">
        <span>Found {filteredAndSorted.length} {filteredAndSorted.length === 1 ? 'Movie' : 'Movies'}</span>
        <span>Showing {Math.min(visibleCount, filteredAndSorted.length)} of {filteredAndSorted.length}</span>
      </div>

      {displayedMovies.length === 0 ? (
        <div className="cv-catalog-empty cine-card-glass py-16 flex flex-col items-center justify-center text-center gap-3 rounded-3xl p-6">
          <Sparkles className="w-12 h-12 text-[#8B5CF6]" />
          <h3 className="cine-section-heading text-2xl text-white">No Movies Match Your Filters</h3>
          <p className="text-xs text-[#B8B4BC] max-w-sm">
            Try adjusting your genre, year, language, or rating selections to discover more feature films.
          </p>
          <button
            type="button"
            onClick={handleResetFilters}
            className="cine-btn-primary mt-2 px-6 py-3 rounded-xl text-white font-bold uppercase tracking-wider text-xs min-h-[44px]"
          >
            Reset Filters
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 2xl:grid-cols-7 gap-3.5 sm:gap-5 lg:gap-6">
          {displayedMovies.map(movie => (
            <CatalogMovieCard
              key={movie.id}
              movie={movie}
              onSelect={onSelect}
              onPlay={onPlay}
              onOpenMembership={onOpenMembership}
            />
          ))}
        </div>
      )}

      {visibleCount < filteredAndSorted.length && (
        <div className="flex justify-center pt-2">
          <button
            type="button"
            onClick={() => setVisibleCount(prev => prev + 10)}
            className="cv-catalog-load-more cine-btn-secondary px-8 py-3.5 rounded-xl font-bold text-xs sm:text-sm uppercase tracking-wider min-h-[46px]"
          >
            Load More Movies ({filteredAndSorted.length - visibleCount} remaining)
          </button>
        </div>
      )}
    </div>
  );
};
