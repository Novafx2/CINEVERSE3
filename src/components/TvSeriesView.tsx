import React, { useState, useMemo } from 'react';
import { Tv, SlidersHorizontal, ChevronDown, RotateCcw } from 'lucide-react';
import { MovieItem } from '../types/movie';
import { genresList, languagesList } from '../data/mockMovies';
import { MovieCard } from './MovieCard';
import { filterAndSortContent, SortOption } from '../services/searchService';

interface TvSeriesViewProps {
  movies: MovieItem[];
  onSelect: (movie: MovieItem) => void;
  onPlay: (movie: MovieItem) => void;
}

export const TvSeriesView: React.FC<TvSeriesViewProps> = ({ movies, onSelect, onPlay }) => {
  const [selectedGenre, setSelectedGenre] = useState('All');
  const [selectedLanguage, setSelectedLanguage] = useState('All');
  const [selectedYear, setSelectedYear] = useState('All');
  const [selectedRating, setSelectedRating] = useState('All');
  const [featuredOnly, setFeaturedOnly] = useState(false);
  const [trendingOnly, setTrendingOnly] = useState(false);
  const [sortBy, setSortBy] = useState<SortOption>('recent');
  const [visibleCount, setVisibleCount] = useState(12);
  const [showFiltersMobile, setShowFiltersMobile] = useState(false);

  const ratingOptions = ['All', 'TV-G', 'TV-PG', 'TV-14', 'TV-MA'];
  const sortOptions: { id: SortOption; label: string }[] = [
    { id: 'recent', label: 'Recently Added' },
    { id: 'newest', label: 'Newest Releases' },
    { id: 'oldest', label: 'Oldest Releases' },
    { id: 'rating', label: 'Highest Rated' },
    { id: 'alpha_asc', label: 'Alphabetical A–Z' },
    { id: 'alpha_desc', label: 'Alphabetical Z–A' }
  ];

  // Multi-field filtered and sorted TV series results
  const filteredAndSorted = useMemo(() => {
    return filterAndSortContent(movies, {
      contentType: 'tv',
      genre: selectedGenre,
      year: selectedYear,
      language: selectedLanguage,
      rating: selectedRating,
      featuredOnly,
      trendingOnly,
      sortBy
    });
  }, [movies, selectedGenre, selectedYear, selectedLanguage, selectedRating, featuredOnly, trendingOnly, sortBy]);

  const displayedSeries = filteredAndSorted.slice(0, visibleCount);

  const handleResetFilters = () => {
    setSelectedGenre('All');
    setSelectedLanguage('All');
    setSelectedYear('All');
    setSelectedRating('All');
    setFeaturedOnly(false);
    setTrendingOnly(false);
    setSortBy('recent');
    setVisibleCount(12);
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
          .filter(m => m.type === 'tv' && m.releaseYear)
          .map(m => m.releaseYear)
      )
    ).sort((a, b) => b - a);
    return years.length > 0 ? years : [2026, 2025, 2024];
  }, [movies]);

  const availableLanguages = useMemo(() => {
    const langs = Array.from(
      new Set([
        ...languagesList.filter(l => l !== 'All'),
        ...movies.filter(m => m.type === 'tv' && m.language).map(m => m.language as string)
      ])
    ).sort();
    return ['All', ...langs];
  }, [movies]);

  return (
    <div className="max-w-7xl mx-auto px-6 py-10 flex flex-col gap-8">
      {/* Header */}
      <div className="flex flex-col gap-2">
        <div className="flex items-center gap-3">
          <div className="w-1.5 h-7 rounded-full bg-gradient-to-b from-purple-500 to-blue-500" />
          <h1 className="text-3xl font-extrabold text-white tracking-tight">TV Series & Originals</h1>
        </div>
        <p className="text-sm text-slate-400">
          Stream binge-worthy episodic series and exclusive CINEVERSE originals with complete season catalogs
        </p>
      </div>

      {/* Mobile filter toggle */}
      <div className="sm:hidden flex items-center justify-between">
        <button
          onClick={() => setShowFiltersMobile(!showFiltersMobile)}
          className="px-4 py-2 rounded-xl bg-[#12121c] border border-white/10 text-xs font-semibold text-white flex items-center gap-2"
        >
          <SlidersHorizontal className="w-4 h-4 text-purple-400" />
          <span>{showFiltersMobile ? 'Hide Filters' : 'Show Advanced Filters'}</span>
          <ChevronDown className={`w-3.5 h-3.5 transition-transform ${showFiltersMobile ? 'rotate-180' : ''}`} />
        </button>

        {hasActiveFilters && (
          <button
            onClick={handleResetFilters}
            className="text-xs text-purple-400 hover:text-purple-300 font-semibold"
          >
            Reset
          </button>
        )}
      </div>

      {/* Filter & Sort Controls Panel */}
      <div className={`p-6 rounded-3xl bg-[#12121c] border border-white/10 flex flex-col gap-5 shadow-xl ${showFiltersMobile ? 'block' : 'hidden sm:flex'}`}>
        
        {/* Row 1: Genre Carousel & Sort Selector (All 6 criteria) */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-4 border-b border-white/5">
          {/* Genre Selection */}
          <div className="flex flex-col gap-2">
            <label className="text-xs font-bold text-slate-400 uppercase tracking-wider">Genre</label>
            <div className="flex items-center gap-2 overflow-x-auto pb-1 scrollbar-none">
              {genresList.map(genre => (
                <button
                  key={genre}
                  onClick={() => { setSelectedGenre(genre); setVisibleCount(12); }}
                  className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap transition-colors ${selectedGenre === genre ? 'bg-purple-600 text-white shadow-md shadow-purple-600/30' : 'bg-white/5 text-slate-300 hover:bg-white/10'}`}
                >
                  {genre}
                </button>
              ))}
            </div>
          </div>

          {/* Sort By (All 6 criteria) */}
          <div className="flex flex-col gap-2">
            <label className="text-xs font-bold text-slate-400 uppercase tracking-wider">Sort Criteria</label>
            <div className="flex items-center gap-1.5 flex-wrap">
              {sortOptions.map(sort => (
                <button
                  key={sort.id}
                  onClick={() => setSortBy(sort.id)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition-colors ${sortBy === sort.id ? 'bg-blue-600 text-white shadow-md' : 'bg-white/5 text-slate-300 hover:bg-white/10'}`}
                >
                  {sort.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Row 2: Secondary Dropdown Filters (Language, Year, Rating) */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
          <div className="flex flex-col gap-1.5">
            <label className="text-[11px] font-bold text-slate-400 uppercase">Language</label>
            <select
              value={selectedLanguage}
              onChange={(e) => { setSelectedLanguage(e.target.value); setVisibleCount(12); }}
              className="bg-[#1a1a26] border border-white/10 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-purple-500"
            >
              {availableLanguages.map(lang => (
                <option key={lang} value={lang}>{lang}</option>
              ))}
            </select>
          </div>

          <div className="flex flex-col gap-1.5">
            <label className="text-[11px] font-bold text-slate-400 uppercase">Release Year</label>
            <select
              value={selectedYear}
              onChange={(e) => { setSelectedYear(e.target.value); setVisibleCount(12); }}
              className="bg-[#1a1a26] border border-white/10 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-purple-500"
            >
              <option value="All">All Years</option>
              {availableYears.map(yr => (
                <option key={yr} value={String(yr)}>{yr}</option>
              ))}
            </select>
          </div>

          <div className="flex flex-col gap-1.5">
            <label className="text-[11px] font-bold text-slate-400 uppercase">Maturity Rating</label>
            <select
              value={selectedRating}
              onChange={(e) => { setSelectedRating(e.target.value); setVisibleCount(12); }}
              className="bg-[#1a1a26] border border-white/10 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-purple-500"
            >
              {ratingOptions.map(r => (
                <option key={r} value={r}>{r}</option>
              ))}
            </select>
          </div>

          {/* Quick Flags & Reset */}
          <div className="flex items-center gap-4 pt-4 sm:pt-6 flex-wrap">
            <label className="flex items-center gap-2 cursor-pointer text-xs text-slate-300">
              <input
                type="checkbox"
                checked={featuredOnly}
                onChange={(e) => { setFeaturedOnly(e.target.checked); setVisibleCount(12); }}
                className="accent-purple-600 rounded"
              />
              <span>Featured</span>
            </label>

            <label className="flex items-center gap-2 cursor-pointer text-xs text-slate-300">
              <input
                type="checkbox"
                checked={trendingOnly}
                onChange={(e) => { setTrendingOnly(e.target.checked); setVisibleCount(12); }}
                className="accent-purple-600 rounded"
              />
              <span>Trending</span>
            </label>

            {hasActiveFilters && (
              <button
                onClick={handleResetFilters}
                className="text-xs text-purple-400 hover:text-purple-300 font-semibold flex items-center gap-1 ml-auto"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Reset</span>
              </button>
            )}
          </div>
        </div>

      </div>

      {/* Results Count Bar */}
      <div className="flex items-center justify-between text-xs text-slate-400 font-mono">
        <span>Found {filteredAndSorted.length} {filteredAndSorted.length === 1 ? 'TV Series' : 'TV Series'}</span>
        <span>Showing {Math.min(visibleCount, filteredAndSorted.length)} of {filteredAndSorted.length}</span>
      </div>

      {/* Series Grid */}
      {displayedSeries.length === 0 ? (
        <div className="py-24 flex flex-col items-center justify-center text-center gap-3 bg-[#12121c] rounded-3xl border border-white/5 p-6">
          <Tv className="w-12 h-12 text-slate-600" />
          <h3 className="text-lg font-bold text-white">No TV series match your filters</h3>
          <p className="text-xs text-slate-400 max-w-sm">
            Try adjusting your genre, year, language, or rating selections to discover episodic content.
          </p>
          <button
            onClick={handleResetFilters}
            className="mt-2 px-6 py-2 rounded-xl bg-purple-600 text-white font-bold text-xs hover:bg-purple-500 transition-colors"
          >
            Reset Filters
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-4 gap-6">
          {displayedSeries.map(series => (
            <MovieCard key={series.id} movie={series} onSelect={onSelect} onPlay={onPlay} />
          ))}
        </div>
      )}

      {/* Load More Pagination */}
      {visibleCount < filteredAndSorted.length && (
        <div className="flex justify-center pt-4">
          <button
            onClick={() => setVisibleCount(prev => prev + 8)}
            className="px-8 py-3.5 rounded-xl bg-white/10 hover:bg-white/20 text-white font-bold text-sm border border-white/20 transition-all hover:scale-105 shadow-lg"
          >
            Load More Series ({filteredAndSorted.length - visibleCount} remaining)
          </button>
        </div>
      )}
    </div>
  );
};
