import React, { useState, useEffect, useMemo } from 'react';
import { 
  Search as SearchIcon, Filter, X, RotateCcw, SlidersHorizontal, 
  Sparkles, Star, Film, Tv, ChevronDown 
} from 'lucide-react';
import { MovieItem } from '../types/movie';
import { genresList, languagesList } from '../data/mockMovies';
import { MovieCard } from './MovieCard';
import { filterAndSortContent, SortOption } from '../services/searchService';

interface SearchViewProps {
  movies: MovieItem[];
  initialQuery?: string;
  initialGenre?: string;
  initialLanguage?: string;
  onSelect: (movie: MovieItem) => void;
  onPlay: (movie: MovieItem) => void;
}

export const SearchView: React.FC<SearchViewProps> = ({ 
  movies, 
  initialQuery = '', 
  initialGenre = 'All',
  initialLanguage = 'All',
  onSelect, 
  onPlay 
}) => {
  const [query, setQuery] = useState(initialQuery);
  const [selectedGenre, setSelectedGenre] = useState(initialGenre);
  const [selectedLanguage, setSelectedLanguage] = useState(initialLanguage);
  const [selectedYear, setSelectedYear] = useState('All');
  const [selectedContentType, setSelectedContentType] = useState<'all' | 'movie' | 'tv'>('all');
  const [selectedRating, setSelectedRating] = useState('All');
  const [featuredOnly, setFeaturedOnly] = useState(false);
  const [trendingOnly, setTrendingOnly] = useState(false);
  const [sortBy, setSortBy] = useState<SortOption>('recent');
  const [visibleCount, setVisibleCount] = useState(10);
  const [showFiltersMobile, setShowFiltersMobile] = useState(false);

  useEffect(() => {
    if (initialQuery !== undefined) {
      setQuery(initialQuery);
      setVisibleCount(10);
    }
  }, [initialQuery]);

  useEffect(() => {
    if (initialGenre && initialGenre !== 'All') {
      setSelectedGenre(initialGenre);
      setVisibleCount(10);
    }
  }, [initialGenre]);

  useEffect(() => {
    if (initialLanguage && initialLanguage !== 'All') {
      setSelectedLanguage(initialLanguage);
      setVisibleCount(10);
    }
  }, [initialLanguage]);

  const ratingOptions = ['All', 'G', 'PG', 'PG-13', 'R', 'TV-14', 'TV-MA'];

  const availableGenres = useMemo(() => {
    const all = Array.from(
      new Set([
        ...genresList.filter(g => g !== 'All'),
        ...movies.flatMap(m => m.genres || [])
      ])
    ).sort();
    return ['All', ...all];
  }, [movies]);

  const availableYears = useMemo(() => {
    const years = Array.from(
      new Set(movies.filter(m => m.releaseYear).map(m => m.releaseYear))
    ).sort((a, b) => b - a);
    return years.length > 0 ? years : [2026, 2025, 2024];
  }, [movies]);

  const availableLanguages = useMemo(() => {
    const langs = Array.from(
      new Set([
        ...languagesList.filter(l => l !== 'All'),
        ...movies.filter(m => m.language).map(m => m.language as string)
      ])
    ).sort();
    return ['All', ...langs];
  }, [movies]);

  const sortOptions: { id: SortOption; label: string }[] = [
    { id: 'recent', label: 'Recently Added' },
    { id: 'newest', label: 'Newest Releases' },
    { id: 'oldest', label: 'Oldest Releases' },
    { id: 'rating', label: 'Highest Rated' },
    { id: 'alpha_asc', label: 'Alphabetical A–Z' },
    { id: 'alpha_desc', label: 'Alphabetical Z–A' }
  ];

  // Execute multi-dimensional search & filtering
  const searchResults = useMemo(() => {
    return filterAndSortContent(movies, {
      query,
      genre: selectedGenre,
      year: selectedYear,
      language: selectedLanguage,
      contentType: selectedContentType,
      rating: selectedRating,
      featuredOnly,
      trendingOnly,
      sortBy
    });
  }, [
    movies, query, selectedGenre, selectedYear, selectedLanguage, 
    selectedContentType, selectedRating, featuredOnly, trendingOnly, sortBy
  ]);

  const displayedMovies = searchResults.slice(0, visibleCount);

  const handleResetFilters = () => {
    setQuery('');
    setSelectedGenre('All');
    setSelectedLanguage('All');
    setSelectedYear('All');
    setSelectedContentType('all');
    setSelectedRating('All');
    setFeaturedOnly(false);
    setTrendingOnly(false);
    setSortBy('recent');
    setVisibleCount(10);
  };

  const hasActiveFilters = 
    query.trim() !== '' || 
    selectedGenre !== 'All' || 
    selectedLanguage !== 'All' || 
    selectedYear !== 'All' || 
    selectedContentType !== 'all' || 
    selectedRating !== 'All' || 
    featuredOnly || 
    trendingOnly || 
    sortBy !== 'recent';

  return (
    <div className="max-w-7xl mx-auto px-6 py-10 flex flex-col gap-8">
      
      {/* Header */}
      <div className="flex flex-col gap-2">
        <div className="flex items-center gap-3">
          <div className="w-1.5 h-7 rounded-full bg-gradient-to-b from-[#dc143c] to-[#ff2e88]" />
          <h1 className="text-3xl font-extrabold text-white tracking-tight">
            Search & Discovery
          </h1>
        </div>
        <p className="text-xs sm:text-sm text-slate-300">
          Search across titles, actors, directors, genres, and keywords with real-time Firestore filtering
        </p>
      </div>

      {/* Main Search Input */}
      <div className="relative flex items-center">
        <SearchIcon className="absolute left-5 w-5 h-5 text-pink-400" />
        <input
          type="text"
          value={query}
          onChange={(e) => { setQuery(e.target.value); setVisibleCount(10); }}
          placeholder="Search by title, actor, director, genre, or keyword..."
          className="w-full bg-[#16070d]/95 border border-red-500/25 rounded-2xl py-4 pl-14 pr-12 text-sm sm:text-base text-white placeholder-slate-400 focus:outline-none focus:border-[#e11d48] focus:ring-2 focus:ring-[#e11d48]/35 shadow-xl transition-all"
        />
        {query && (
          <button
            onClick={() => setQuery('')}
            className="absolute right-5 p-1 rounded-full bg-white/10 text-slate-300 hover:text-white"
            aria-label="Clear Search"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      {/* Mobile Filter Toggle Button */}
      <div className="sm:hidden flex items-center justify-between">
        <button
          onClick={() => setShowFiltersMobile(!showFiltersMobile)}
          className="px-4 py-2 rounded-xl bg-[#14060c] border border-red-500/25 text-xs font-semibold text-white flex items-center gap-2"
        >
          <SlidersHorizontal className="w-4 h-4 text-pink-400" />
          <span>{showFiltersMobile ? 'Hide Filters' : 'Show Advanced Filters'}</span>
          <ChevronDown className={`w-3.5 h-3.5 transition-transform ${showFiltersMobile ? 'rotate-180' : ''}`} />
        </button>

        {hasActiveFilters && (
          <button
            onClick={handleResetFilters}
            className="text-xs text-pink-400 hover:text-pink-300 font-semibold"
          >
            Reset
          </button>
        )}
      </div>

      {/* Advanced Filters Panel */}
      <div className={`cine-card-glass p-6 rounded-3xl flex flex-col gap-6 shadow-xl ${showFiltersMobile ? 'block' : 'hidden sm:flex'}`}>
        
        {/* Row 1: Content Type & Sorting */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-4 border-b border-red-500/15">
          {/* Content Type Selector */}
          <div className="flex flex-col gap-2">
            <label className="text-xs font-bold text-slate-300 uppercase tracking-wider">Content Type</label>
            <div className="flex items-center gap-1.5 p-1 bg-[#16070d] rounded-xl border border-red-500/20 w-max">
              {[
                { id: 'all', label: 'All Content' },
                { id: 'movie', label: 'Movies' },
                { id: 'tv', label: 'TV Series' }
              ].map(t => (
                <button
                  key={t.id}
                  onClick={() => { setSelectedContentType(t.id as any); setVisibleCount(10); }}
                  className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all ${selectedContentType === t.id ? 'cine-btn-primary text-white' : 'text-slate-300 hover:text-white'}`}
                >
                  {t.label}
                </button>
              ))}
            </div>
          </div>

          {/* Sort By Selector (All 6 criteria) */}
          <div className="flex flex-col gap-2">
            <label className="text-xs font-bold text-slate-300 uppercase tracking-wider">Sort Order</label>
            <div className="flex items-center gap-2 flex-wrap">
              {sortOptions.map(sort => (
                <button
                  key={sort.id}
                  onClick={() => setSortBy(sort.id)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition-all ${sortBy === sort.id ? 'bg-gradient-to-r from-[#dc143c] to-[#ff2e88] text-white shadow-md shadow-rose-600/30' : 'bg-white/5 text-slate-300 hover:bg-white/10 hover:text-white'}`}
                >
                  {sort.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Row 2: Secondary Dropdown Filters */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
          <div className="flex flex-col gap-1.5">
            <label className="text-[11px] font-bold text-slate-300 uppercase">Genre</label>
            <select
              value={selectedGenre}
              onChange={(e) => { setSelectedGenre(e.target.value); setVisibleCount(10); }}
              className="bg-[#16070d] border border-red-500/20 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-[#e11d48]"
            >
              {availableGenres.map(g => (
                <option key={g} value={g}>{g}</option>
              ))}
            </select>
          </div>

          <div className="flex flex-col gap-1.5">
            <label className="text-[11px] font-bold text-slate-300 uppercase">Release Year</label>
            <select
              value={selectedYear}
              onChange={(e) => { setSelectedYear(e.target.value); setVisibleCount(10); }}
              className="bg-[#16070d] border border-red-500/20 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-[#e11d48]"
            >
              <option value="All">All Years</option>
              {availableYears.map(yr => (
                <option key={yr} value={String(yr)}>{yr}</option>
              ))}
            </select>
          </div>

          <div className="flex flex-col gap-1.5">
            <label className="text-[11px] font-bold text-slate-300 uppercase">Language</label>
            <select
              value={selectedLanguage}
              onChange={(e) => { setSelectedLanguage(e.target.value); setVisibleCount(10); }}
              className="bg-[#16070d] border border-red-500/20 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-[#e11d48]"
            >
              {availableLanguages.map(l => (
                <option key={l} value={l}>{l}</option>
              ))}
            </select>
          </div>

          <div className="flex flex-col gap-1.5">
            <label className="text-[11px] font-bold text-slate-300 uppercase">Age Rating</label>
            <select
              value={selectedRating}
              onChange={(e) => { setSelectedRating(e.target.value); setVisibleCount(10); }}
              className="bg-[#16070d] border border-red-500/20 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-[#e11d48]"
            >
              {ratingOptions.map(r => (
                <option key={r} value={r}>{r}</option>
              ))}
            </select>
          </div>
        </div>

        {/* Row 3: Flags and Reset */}
        <div className="flex items-center justify-between pt-2 border-t border-red-500/15 flex-wrap gap-4">
          <div className="flex items-center gap-6">
            <label className="flex items-center gap-2 cursor-pointer text-xs text-slate-300">
              <input
                type="checkbox"
                checked={featuredOnly}
                onChange={(e) => { setFeaturedOnly(e.target.checked); setVisibleCount(10); }}
                className="accent-[#e11d48] rounded"
              />
              <span>Featured Only</span>
            </label>

            <label className="flex items-center gap-2 cursor-pointer text-xs text-slate-300">
              <input
                type="checkbox"
                checked={trendingOnly}
                onChange={(e) => { setTrendingOnly(e.target.checked); setVisibleCount(10); }}
                className="accent-[#e11d48] rounded"
              />
              <span>Trending Only</span>
            </label>
          </div>

          {hasActiveFilters && (
            <button
              onClick={handleResetFilters}
              className="text-xs text-pink-400 hover:text-pink-300 font-semibold flex items-center gap-1.5"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset All Filters</span>
            </button>
          )}
        </div>
      </div>

      {/* Results Header */}
      <div className="flex items-center justify-between">
        <h2 className="text-xl font-bold text-white tracking-tight">
          {searchResults.length} {searchResults.length === 1 ? 'Title' : 'Titles'} Found
          {query && <span className="text-slate-400 font-normal ml-2">for "{query}"</span>}
        </h2>
        <span className="text-xs font-mono text-slate-400">
          Showing {Math.min(visibleCount, searchResults.length)} of {searchResults.length}
        </span>
      </div>

      {/* Results Grid */}
      {displayedMovies.length === 0 ? (
        <div className="cine-card-glass py-24 flex flex-col items-center justify-center text-center gap-3 rounded-3xl p-6">
          <SearchIcon className="w-12 h-12 text-pink-400/50" />
          <h3 className="text-lg font-bold text-white">No matching titles found</h3>
          <p className="text-xs text-slate-400 max-w-sm leading-relaxed">
            We couldn't find any content matching your search and filter criteria. Try adjusting your query or resetting filters.
          </p>
          <button
            onClick={handleResetFilters}
            className="cine-btn-primary mt-2 px-6 py-2.5 rounded-xl text-white font-bold text-xs transition-all"
          >
            Reset Filters
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-6">
          {displayedMovies.map(movie => (
            <MovieCard key={movie.id} movie={movie} onSelect={onSelect} onPlay={onPlay} />
          ))}
        </div>
      )}

      {/* Pagination / Load More Button */}
      {visibleCount < searchResults.length && (
        <div className="flex justify-center pt-4">
          <button
            onClick={() => setVisibleCount(prev => prev + 10)}
            className="px-8 py-3.5 rounded-xl bg-white/10 hover:bg-white/20 text-white font-bold text-sm border border-white/20 transition-all hover:scale-105 shadow-xl"
          >
            Load More Results ({searchResults.length - visibleCount} remaining)
          </button>
        </div>
      )}

    </div>
  );
};
