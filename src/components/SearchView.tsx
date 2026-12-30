import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import {
  Search as SearchIcon, X, RotateCcw, SlidersHorizontal,
  Sparkles, ChevronDown, AlertCircle, Loader2
} from 'lucide-react';
import { MovieItem } from '../types/movie';
import { genresList, languagesList } from '../data/mockMovies';
import {
  executeSmartSearchAsync,
  isPublishedContent,
  SortOption
} from '../services/searchService';
import { getEffectiveMovieCategories } from '../utils/smartCategories';
import { AdaptivePosterGrid } from './AdaptivePosterGrid';

interface SearchViewProps {
  movies: MovieItem[];
  initialQuery?: string;
  initialGenre?: string;
  initialLanguage?: string;
  onSelect: (movie: MovieItem) => void;
  onPlay: (movie: MovieItem) => void;
}

const PAGE_SIZE = 15;

export const SearchView: React.FC<SearchViewProps> = ({
  movies,
  initialQuery = '',
  initialGenre = 'All',
  initialLanguage = 'All',
  onSelect,
  onPlay
}) => {
  const [query, setQuery] = useState(initialQuery);
  const [debouncedQuery, setDebouncedQuery] = useState(initialQuery);
  const [selectedGenre, setSelectedGenre] = useState(initialGenre);
  const [selectedLanguage, setSelectedLanguage] = useState(initialLanguage);
  const [selectedYear, setSelectedYear] = useState('All');
  const [selectedContentType, setSelectedContentType] = useState<'all' | 'movie' | 'tv'>('all');
  const [selectedRating, setSelectedRating] = useState('All');
  const [featuredOnly, setFeaturedOnly] = useState(false);
  const [trendingOnly, setTrendingOnly] = useState(false);
  const [sortBy, setSortBy] = useState<SortOption>(initialQuery.trim() ? 'relevance' : 'recent');
  const [page, setPage] = useState(1);
  const [showFiltersMobile, setShowFiltersMobile] = useState(false);

  // Async search execution state
  const [displayedMovies, setDisplayedMovies] = useState<MovieItem[]>([]);
  const [totalCount, setTotalCount] = useState(0);
  const [hasMore, setHasMore] = useState(false);
  const [usedFuzzy, setUsedFuzzy] = useState(false);
  const [isSearching, setIsSearching] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [retryTick, setRetryTick] = useState(0);

  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (initialQuery !== undefined) {
      setQuery(initialQuery);
      setDebouncedQuery(initialQuery);
      setPage(1);
      if (initialQuery.trim()) {
        setSortBy('relevance');
      }
    }
  }, [initialQuery]);

  useEffect(() => {
    if (initialGenre && initialGenre !== 'All') {
      setSelectedGenre(initialGenre);
      setPage(1);
    }
  }, [initialGenre]);

  useEffect(() => {
    if (initialLanguage && initialLanguage !== 'All') {
      setSelectedLanguage(initialLanguage);
      setPage(1);
    }
  }, [initialLanguage]);

  // Debounce typed queries so fast typing doesn't thrash
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedQuery(query);
      setPage(1);
    }, 150);
    return () => clearTimeout(timer);
  }, [query]);

  // Execute search asynchronously with cancellation and catalog-change auto-refresh
  useEffect(() => {
    const controller = new AbortController();
    setIsSearching(true);
    setSearchError(null);

    executeSmartSearchAsync({
      items: movies,
      options: {
        query: debouncedQuery,
        genre: selectedGenre,
        year: selectedYear,
        language: selectedLanguage,
        contentType: selectedContentType,
        rating: selectedRating,
        featuredOnly,
        trendingOnly,
        sortBy
      },
      page,
      pageSize: PAGE_SIZE,
      signal: controller.signal
    })
      .then(result => {
        if (controller.signal.aborted) return;
        setDisplayedMovies(result.items);
        setTotalCount(result.totalCount);
        setHasMore(result.hasMore);
        setUsedFuzzy(result.usedFuzzy);
        setIsSearching(false);
      })
      .catch(err => {
        if ((err as Error)?.name === 'AbortError') return;
        setSearchError('Unable to complete search right now. Please try again.');
        setIsSearching(false);
      });

    return () => controller.abort();
  }, [
    movies,
    debouncedQuery,
    selectedGenre,
    selectedYear,
    selectedLanguage,
    selectedContentType,
    selectedRating,
    featuredOnly,
    trendingOnly,
    sortBy,
    page,
    retryTick
  ]);

  const ratingOptions = ['All', 'G', 'PG', 'PG-13', 'R', 'TV-14', 'TV-MA'];

  const availableGenres = useMemo(() => {
    const published = movies.filter(isPublishedContent);
    const all = Array.from(
      new Set([
        ...genresList.filter(g => g !== 'All'),
        ...published.flatMap(m => [...getEffectiveMovieCategories(m), ...(m.genres || [])])
      ])
    ).sort();
    return ['All', ...all];
  }, [movies]);

  const availableYears = useMemo(() => {
    const published = movies.filter(isPublishedContent);
    const years = Array.from(
      new Set(published.filter(m => m.releaseYear).map(m => Number(m.releaseYear)))
    ).sort((a, b) => b - a);
    return years.length > 0 ? years : [2026, 2025, 2024];
  }, [movies]);

  const availableLanguages = useMemo(() => {
    const published = movies.filter(isPublishedContent);
    const langs = Array.from(
      new Set([
        ...languagesList.filter(l => l !== 'All'),
        ...published.filter(m => m.language).map(m => m.language as string)
      ])
    ).sort();
    return ['All', ...langs];
  }, [movies]);

  const sortOptions: { id: SortOption; label: string }[] = [
    { id: 'relevance', label: 'Best Match' },
    { id: 'recent', label: 'Recently Added' },
    { id: 'newest', label: 'Newest Releases' },
    { id: 'oldest', label: 'Oldest Releases' },
    { id: 'rating', label: 'Highest Rated' },
    { id: 'alpha_asc', label: 'A–Z' },
    { id: 'alpha_desc', label: 'Z–A' }
  ];

  // Quick search suggestions dynamically pulled from live Firestore catalog
  const quickSuggestionTitles = useMemo(() => {
    return movies
      .filter(isPublishedContent)
      .sort((a, b) => (b.popularity || 0) - (a.popularity || 0))
      .slice(0, 6);
  }, [movies]);

  const handleResetFilters = useCallback(() => {
    setQuery('');
    setDebouncedQuery('');
    setSelectedGenre('All');
    setSelectedLanguage('All');
    setSelectedYear('All');
    setSelectedContentType('all');
    setSelectedRating('All');
    setFeaturedOnly(false);
    setTrendingOnly(false);
    setSortBy('recent');
    setPage(1);
    setSearchError(null);
    inputRef.current?.focus();
  }, []);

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
    <div className="max-w-[1440px] 2xl:max-w-[1600px] mx-auto px-4 sm:px-6 md:px-12 py-8 sm:py-10 flex flex-col gap-6 sm:gap-7">
      {/* Header */}
      <div className="flex flex-col gap-2">
        <div className="flex items-center gap-3">
          <div className="w-1.5 h-8 rounded-full bg-[#7C3AED]" />
          <h1 className="cine-section-heading text-3xl sm:text-5xl text-white">
            Search &amp; Discovery
          </h1>
        </div>
        <p className="text-xs sm:text-sm text-[#B8B4BC]">
          Search across titles, alternative names, genres, release years, languages, cast, directors, and descriptions in real time
        </p>
      </div>

      {/* Main Search Input */}
      <div className="cv-red-search-bar relative flex items-center w-full rounded-full bg-[#09090C] border border-[#7C3AED] hover:border-[#8B5CF6] focus-within:border-[#A855F7] p-[3px] h-[50px] sm:h-[56px] transition-colors duration-150 overflow-hidden">
        <SearchIcon
          className="w-4 h-4 sm:w-5 sm:h-5 text-white ml-4 sm:ml-5 mr-2.5 sm:mr-3.5 shrink-0 pointer-events-none"
          strokeWidth={2.4}
          aria-hidden="true"
        />
        <input
          ref={inputRef}
          type="text"
          inputMode="search"
          enterKeyHint="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              setDebouncedQuery(query);
              setPage(1);
              inputRef.current?.blur();
            }
          }}
          placeholder="Search Movies, TV Shows..."
          aria-label="Search Movies, TV Shows"
          className="w-full min-w-0 flex-1 bg-transparent text-base text-white placeholder-[#9B9CA3] pr-2 focus:outline-none"
        />
        {isSearching && (
          <Loader2
            className="w-4 h-4 text-white/80 animate-spin mr-1.5 shrink-0"
            aria-label="Searching"
          />
        )}
        {query && (
          <button
            type="button"
            onClick={() => {
              setQuery('');
              setDebouncedQuery('');
              setPage(1);
              inputRef.current?.focus();
            }}
            className="p-2 rounded-full text-[#9B9CA3] hover:text-white transition-colors min-h-[38px] min-w-[38px] flex items-center justify-center shrink-0 mr-1 cursor-pointer"
            aria-label="Clear Search"
          >
            <X className="w-4 h-4" />
          </button>
        )}
        <span
          aria-hidden="true"
          className="w-px self-stretch my-2 bg-white/20 mr-[3px] shrink-0"
        />
        <button
          type="button"
          onClick={() => {
            setDebouncedQuery(query);
            setPage(1);
            inputRef.current?.focus();
          }}
          aria-label="Search Movies and TV Shows"
          className="h-full min-w-[54px] sm:min-w-[68px] px-4 sm:px-6 rounded-l-[6px] rounded-r-full bg-[#7C3AED] hover:bg-[#6D28D9] active:bg-[#5B21B6] text-white transition-colors duration-150 shrink-0 flex items-center justify-center cursor-pointer"
        >
          <SearchIcon className="w-4 h-4 sm:w-5 sm:h-5 text-white" strokeWidth={2.5} />
        </button>
      </div>

      {/* Quick Genre Filter Strip */}
      <div className="flex flex-col gap-3">
        <div className="flex items-center gap-2 overflow-x-auto pb-1 scrollbar-none">
          {availableGenres.map(g => (
            <button
              key={g}
              type="button"
              onClick={() => { setSelectedGenre(g); setPage(1); }}
              className={`px-4 py-2 rounded-xl text-xs font-semibold whitespace-nowrap transition-all shrink-0 min-h-[40px] ${
                selectedGenre === g
                  ? 'cine-btn-primary text-white'
                  : 'bg-[#141017] text-[#B8B4BC] border border-white/10 hover:border-[#7C3AED]/50 hover:text-white'
              }`}
            >
              {g === 'All' ? 'All Genres' : g}
            </button>
          ))}
        </div>

        {/* Popular Search Suggestions when query is blank */}
        {!query.trim() && quickSuggestionTitles.length > 0 && (
          <div className="flex items-center gap-2 flex-wrap text-xs text-[#B8B4BC]">
            <span className="inline-flex items-center gap-1 text-white font-semibold mr-1">
              <Sparkles className="w-3.5 h-3.5 text-[#7C3AED] dark:text-[#A78BFA]" />
              <span>Popular Searches:</span>
            </span>
            {quickSuggestionTitles.map(item => (
              <button
                key={item.id}
                type="button"
                onClick={() => setQuery(item.title)}
                className="px-3 py-1.5 rounded-lg bg-[#141017] hover:bg-[#7C3AED]/20 text-[#B8B4BC] hover:text-white border border-white/10 hover:border-[#7C3AED]/40 transition-colors min-h-[34px]"
              >
                {item.title}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Mobile Advanced Filters Toggle */}
      <div className="sm:hidden flex items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => setShowFiltersMobile(!showFiltersMobile)}
          className="px-4 py-2.5 rounded-xl bg-[#141017] border border-white/15 text-xs font-semibold text-white flex items-center gap-2 min-h-[44px]"
        >
          <SlidersHorizontal className="w-4 h-4 text-[#7C3AED]" />
          <span>{showFiltersMobile ? 'Hide Filters' : 'More Filters & Sort'}</span>
          <ChevronDown className={`w-3.5 h-3.5 transition-transform ${showFiltersMobile ? 'rotate-180' : ''}`} />
        </button>

        {hasActiveFilters && (
          <button
            type="button"
            onClick={handleResetFilters}
            className="text-xs text-[#7C3AED] dark:text-[#A78BFA] hover:opacity-80 font-semibold px-3 py-2 min-h-[44px]"
          >
            Reset All
          </button>
        )}
      </div>

      {/* Advanced Filters Panel */}
      <div className={`cine-card-glass p-4 sm:p-6 rounded-2xl flex flex-col gap-5 ${showFiltersMobile ? 'flex' : 'hidden sm:flex'}`}>
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-4 border-b border-white/10">
          <div className="flex flex-col gap-2">
            <label className="text-[11px] font-bold text-[#B8B4BC] uppercase tracking-wider">Content Type</label>
            <div className="flex items-center gap-1.5 p-1 bg-[#09090D] rounded-xl border border-white/10 w-max">
              {[
                { id: 'all', label: 'All' },
                { id: 'movie', label: 'Movies' },
                { id: 'tv', label: 'TV Series' }
              ].map(t => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => { setSelectedContentType(t.id as 'all' | 'movie' | 'tv'); setPage(1); }}
                  className={`px-3.5 py-2 rounded-lg text-xs font-semibold transition-all min-h-[38px] ${
                    selectedContentType === t.id ? 'cine-btn-primary text-white' : 'text-[#B8B4BC] hover:text-white'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-col gap-2">
            <label className="text-[11px] font-bold text-[#B8B4BC] uppercase tracking-wider">Sort Order</label>
            <div className="flex items-center gap-2 flex-wrap">
              {sortOptions.map(sort => (
                <button
                  key={sort.id}
                  type="button"
                  onClick={() => { setSortBy(sort.id); setPage(1); }}
                  className={`px-3 py-2 rounded-xl text-xs font-semibold transition-all min-h-[38px] ${
                    sortBy === sort.id
                      ? 'bg-[#7C3AED] text-white shadow-md shadow-[#7C3AED]/25'
                      : 'bg-[#09090D] text-[#B8B4BC] border border-white/10 hover:text-white'
                  }`}
                >
                  {sort.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="flex flex-col gap-1.5">
            <label className="text-[11px] font-bold text-[#B8B4BC] uppercase">Release Year</label>
            <select
              value={selectedYear}
              onChange={(e) => { setSelectedYear(e.target.value); setPage(1); }}
              className="bg-[#09090D] border border-white/15 rounded-xl px-3 py-2.5 text-xs text-white focus:outline-none focus:border-[#7C3AED] min-h-[42px]"
            >
              <option value="All">All Years</option>
              {availableYears.map(yr => (
                <option key={yr} value={String(yr)}>{yr}</option>
              ))}
            </select>
          </div>

          <div className="flex flex-col gap-1.5">
            <label className="text-[11px] font-bold text-[#B8B4BC] uppercase">Language</label>
            <select
              value={selectedLanguage}
              onChange={(e) => { setSelectedLanguage(e.target.value); setPage(1); }}
              className="bg-[#09090D] border border-white/15 rounded-xl px-3 py-2.5 text-xs text-white focus:outline-none focus:border-[#7C3AED] min-h-[42px]"
            >
              {availableLanguages.map(l => (
                <option key={l} value={l}>{l}</option>
              ))}
            </select>
          </div>

          <div className="flex flex-col gap-1.5">
            <label className="text-[11px] font-bold text-[#B8B4BC] uppercase">Maturity Rating</label>
            <select
              value={selectedRating}
              onChange={(e) => { setSelectedRating(e.target.value); setPage(1); }}
              className="bg-[#09090D] border border-white/15 rounded-xl px-3 py-2.5 text-xs text-white focus:outline-none focus:border-[#7C3AED] min-h-[42px]"
            >
              {ratingOptions.map(r => (
                <option key={r} value={r}>{r}</option>
              ))}
            </select>
          </div>
        </div>

        <div className="flex items-center justify-between pt-2 border-t border-white/10 flex-wrap gap-4">
          <div className="flex items-center gap-6">
            <label className="flex items-center gap-2 cursor-pointer text-xs text-[#B8B4BC] hover:text-white min-h-[36px]">
              <input
                type="checkbox"
                checked={featuredOnly}
                onChange={(e) => { setFeaturedOnly(e.target.checked); setPage(1); }}
                className="accent-[#7C3AED] rounded"
              />
              <span>Featured Only</span>
            </label>

            <label className="flex items-center gap-2 cursor-pointer text-xs text-[#B8B4BC] hover:text-white min-h-[36px]">
              <input
                type="checkbox"
                checked={trendingOnly}
                onChange={(e) => { setTrendingOnly(e.target.checked); setPage(1); }}
                className="accent-[#7C3AED] rounded"
              />
              <span>Trending Only</span>
            </label>
          </div>

          {hasActiveFilters && (
            <button
              type="button"
              onClick={handleResetFilters}
              className="text-xs text-[#7C3AED] dark:text-[#A78BFA] hover:opacity-80 font-semibold flex items-center gap-1.5 min-h-[36px]"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset All Filters</span>
            </button>
          )}
        </div>
      </div>

      {/* Error State Banner */}
      {searchError && (
        <div className="p-4 rounded-2xl bg-[#7C3AED]/15 border border-[#7C3AED]/35 text-white text-xs sm:text-sm flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <AlertCircle className="w-4 h-4 text-[#A78BFA] shrink-0" />
            <span>{searchError}</span>
          </div>
          <button
            type="button"
            onClick={() => setRetryTick(t => t + 1)}
            className="px-3 py-1.5 rounded-lg bg-[#7C3AED] hover:bg-[#6D28D9] text-white text-xs font-bold shrink-0"
          >
            Retry
          </button>
        </div>
      )}

      {/* Results Header */}
      <div className="flex items-center justify-between flex-wrap gap-2">
        <div className="flex flex-col gap-1">
          <h2 className="cine-section-heading text-2xl sm:text-3xl text-white">
            {totalCount} {totalCount === 1 ? 'Title' : 'Titles'} Found
            {debouncedQuery.trim() && (
              <span className="font-sans text-sm sm:text-base normal-case tracking-normal text-[#B8B4BC] font-medium ml-2">
                for &quot;{debouncedQuery.trim()}&quot;
              </span>
            )}
          </h2>
          {usedFuzzy && totalCount > 0 && (
            <p className="text-xs text-[#7C3AED] dark:text-[#A78BFA]">
              Showing closest matches including minor spelling variations.
            </p>
          )}
        </div>
        <span className="text-xs font-mono text-[#B8B4BC]">
          Showing {displayedMovies.length} of {totalCount}
        </span>
      </div>

      {/* Results Grid or Empty State */}
      {displayedMovies.length === 0 ? (
        <div className="cine-card-glass py-16 sm:py-20 px-6 flex flex-col items-center justify-center text-center gap-4 rounded-3xl">
          <div className="w-16 h-16 rounded-2xl bg-[#7C3AED]/15 border border-[#7C3AED]/35 flex items-center justify-center text-[#7C3AED] dark:text-[#A78BFA]">
            <SearchIcon className="w-8 h-8" />
          </div>
          <h3 className="cine-section-heading text-2xl sm:text-3xl text-white">
            No Matching Titles Found
          </h3>
          <p className="text-xs sm:text-sm text-[#B8B4BC] max-w-md leading-relaxed">
            We couldn&apos;t find any published movie or TV series matching your search keywords or filter selection. Try adjusting your keywords or resetting active filters.
          </p>
          {hasActiveFilters && (
            <button
              type="button"
              onClick={handleResetFilters}
              className="cine-btn-primary mt-1 px-6 py-3 rounded-xl text-white font-bold uppercase tracking-wider text-xs min-h-[44px]"
            >
              Reset Search &amp; Filters
            </button>
          )}
        </div>
      ) : (
        <AdaptivePosterGrid
          movies={displayedMovies}
          onSelect={onSelect}
          onPlay={onPlay}
          categoryLabel={selectedGenre !== 'All' ? selectedGenre : undefined}
        />
      )}

      {/* Pagination */}
      {hasMore && (
        <div className="flex justify-center pt-2">
          <button
            type="button"
            onClick={() => setPage(p => p + 1)}
            className="cine-btn-secondary px-8 py-3.5 rounded-xl font-bold text-xs sm:text-sm uppercase tracking-wider min-h-[46px]"
          >
            Load More ({totalCount - displayedMovies.length} remaining)
          </button>
        </div>
      )}
    </div>
  );
};
