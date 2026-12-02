import React, { useMemo } from 'react';
import { 
  Compass, Globe, ArrowRight 
} from 'lucide-react';
import { MovieItem } from '../types/movie';
import { MovieRow } from './MovieRow';
import { genresList, languagesList } from '../data/mockMovies';
import { isPublishedContent } from '../services/searchService';

interface DiscoverySectionsProps {
  movies: MovieItem[];
  continueWatchingMovies?: MovieItem[];
  onSelect: (movie: MovieItem) => void;
  onPlay: (movie: MovieItem) => void;
  onFilterByGenre: (genre: string) => void;
  onFilterByLanguage: (language: string) => void;
}

export const DiscoverySections: React.FC<DiscoverySectionsProps> = ({
  movies,
  continueWatchingMovies = [],
  onSelect,
  onPlay,
  onFilterByGenre,
  onFilterByLanguage
}) => {
  // Only published content (exclude drafts and archived items)
  // Published titles appear here even without streaming links configured
  const published = useMemo(() => {
    return movies.filter(isPublishedContent);
  }, [movies]);

  const publishedMovies = useMemo(
    () => published.filter(m => m.type === 'movie'),
    [published]
  );

  const publishedSeries = useMemo(
    () => published.filter(m => m.type === 'tv'),
    [published]
  );

  // 1. Trending Movies (falls back cleanly if admin marks movies as trending)
  const trendingMovies = useMemo(() => {
    return publishedMovies.filter(m => m.trending);
  }, [publishedMovies]);

  // 2. Popular Movies (all published movies sorted by popularity & rating)
  const popularMovies = useMemo(() => {
    return [...publishedMovies].sort((a, b) => {
      const popDiff = (b.popularity || 0) - (a.popularity || 0);
      if (popDiff !== 0) return popDiff;
      return (b.imdbRating || 0) - (a.imdbRating || 0);
    });
  }, [publishedMovies]);

  // 3. Latest Movies (sorted by releaseYear, releaseDate, then createdAt)
  const latestMovies = useMemo(() => {
    return [...publishedMovies].sort((a, b) => {
      if ((b.releaseYear || 0) !== (a.releaseYear || 0)) {
        return (b.releaseYear || 0) - (a.releaseYear || 0);
      }
      const dateCompare = (b.releaseDate || '').localeCompare(a.releaseDate || '');
      if (dateCompare !== 0) return dateCompare;
      const timeA = new Date(a.createdAt || a.updatedAt || 0).getTime();
      const timeB = new Date(b.createdAt || b.updatedAt || 0).getTime();
      return timeB - timeA;
    });
  }, [publishedMovies]);

  // 4. Popular TV Series
  const popularTvSeries = useMemo(() => {
    return [...publishedSeries].sort((a, b) => {
      const popDiff = (b.popularity || 0) - (a.popularity || 0);
      if (popDiff !== 0) return popDiff;
      return (b.imdbRating || 0) - (a.imdbRating || 0);
    });
  }, [publishedSeries]);

  // 5. Latest TV Series
  const latestTvSeries = useMemo(() => {
    return [...publishedSeries].sort((a, b) => {
      if ((b.releaseYear || 0) !== (a.releaseYear || 0)) {
        return (b.releaseYear || 0) - (a.releaseYear || 0);
      }
      const dateCompare = (b.releaseDate || '').localeCompare(a.releaseDate || '');
      if (dateCompare !== 0) return dateCompare;
      const timeA = new Date(a.createdAt || a.updatedAt || 0).getTime();
      const timeB = new Date(b.createdAt || b.updatedAt || 0).getTime();
      return timeB - timeA;
    });
  }, [publishedSeries]);

  // 6. Featured Blockbusters
  const featuredMovies = useMemo(() => {
    return publishedMovies.filter(m => m.featured || m.heroFeatured);
  }, [publishedMovies]);

  // 7. Top Rated Across CINEVERSE
  const topRated = useMemo(() => {
    return [...published].sort((a, b) => (b.imdbRating || 0) - (a.imdbRating || 0));
  }, [published]);

  // 8. Recently Added (sorted by createdAt / updatedAt)
  const recentlyAdded = useMemo(() => {
    return [...published].sort((a, b) => {
      const timeA = new Date(a.createdAt || a.updatedAt || 0).getTime();
      const timeB = new Date(b.createdAt || b.updatedAt || 0).getTime();
      return timeB - timeA;
    });
  }, [published]);

  // Dynamic Genres & Languages merged with base lists
  const activeGenres = useMemo(() => {
    const set = new Set(genresList.filter(g => g !== 'All'));
    published.forEach(item => (item.genres || []).forEach(g => set.add(g)));
    return Array.from(set).slice(0, 10);
  }, [published]);

  const activeLanguages = useMemo(() => {
    const set = new Set(languagesList.filter(l => l !== 'All'));
    published.forEach(item => {
      if (item.language) set.add(item.language);
    });
    return Array.from(set).slice(0, 8);
  }, [published]);

  return (
    <div className="flex flex-col gap-6 relative z-20">
      
      {/* Continue Watching (Persistent User Queue) */}
      {continueWatchingMovies.length > 0 && (
        <MovieRow
          title="Continue Watching"
          movies={continueWatchingMovies}
          onSelect={onSelect}
          onPlay={onPlay}
        />
      )}

      {/* 1. Trending Movies */}
      {trendingMovies.length > 0 && (
        <MovieRow
          title="Trending Movies"
          movies={trendingMovies}
          onSelect={onSelect}
          onPlay={onPlay}
        />
      )}

      {/* 2. Popular Movies */}
      {popularMovies.length > 0 && (
        <MovieRow
          title="Popular Movies"
          movies={popularMovies}
          onSelect={onSelect}
          onPlay={onPlay}
        />
      )}

      {/* 3. Latest Movies */}
      {latestMovies.length > 0 && (
        <MovieRow
          title="Latest Movies"
          movies={latestMovies}
          onSelect={onSelect}
          onPlay={onPlay}
        />
      )}

      {/* 4. Featured Blockbusters */}
      {featuredMovies.length > 0 && (
        <MovieRow
          title="Featured Blockbusters"
          movies={featuredMovies}
          onSelect={onSelect}
          onPlay={onPlay}
        />
      )}

      {/* 5. Browse by Genre (Interactive Shortcuts) */}
      <section className="py-8 px-6 max-w-7xl mx-auto w-full">
        <div className="flex items-center justify-between mb-5">
          <div className="flex items-center gap-3">
            <div className="w-1.5 h-6 rounded-full bg-gradient-to-b from-purple-500 to-blue-500" />
            <h2 className="text-xl sm:text-2xl font-bold text-white tracking-tight flex items-center gap-2">
              <Compass className="w-5 h-5 text-purple-400" />
              <span>Browse by Genre</span>
            </h2>
          </div>
          <span className="text-xs text-slate-400 font-mono hidden sm:inline">Explore curated film universes</span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-5 gap-3.5">
          {activeGenres.map(genre => {
            const count = published.filter(m => (m.genres || []).includes(genre)).length;
            return (
              <button
                key={genre}
                onClick={() => onFilterByGenre(genre)}
                className="group p-4 rounded-2xl bg-[#12121c] border border-white/5 hover:border-purple-500/50 hover:bg-[#1a1829] transition-all text-left flex flex-col justify-between h-24 hover:scale-[1.02] shadow-lg shadow-black/40"
              >
                <div className="flex items-center justify-between w-full">
                  <span className="text-xs font-mono text-purple-400/80 group-hover:text-purple-300">
                    {count} {count === 1 ? 'title' : 'titles'}
                  </span>
                  <ArrowRight className="w-3.5 h-3.5 text-slate-600 group-hover:text-purple-400 group-hover:translate-x-0.5 transition-all" />
                </div>
                <span className="text-sm font-bold text-white group-hover:text-purple-200 transition-colors">
                  {genre}
                </span>
              </button>
            );
          })}
        </div>
      </section>

      {/* 6. Popular TV Series */}
      {popularTvSeries.length > 0 && (
        <MovieRow
          title="Popular TV Series"
          movies={popularTvSeries}
          onSelect={onSelect}
          onPlay={onPlay}
        />
      )}

      {/* 7. Latest TV Series */}
      {latestTvSeries.length > 0 && (
        <MovieRow
          title="Latest TV Series"
          movies={latestTvSeries}
          onSelect={onSelect}
          onPlay={onPlay}
        />
      )}

      {/* 8. Top Rated Titles */}
      {topRated.length > 0 && (
        <MovieRow
          title="Top Rated Across CINEVERSE"
          movies={topRated}
          onSelect={onSelect}
          onPlay={onPlay}
        />
      )}

      {/* 9. Browse by Language (Global Cinema) */}
      <section className="py-6 px-6 max-w-7xl mx-auto w-full">
        <div className="flex items-center justify-between mb-5">
          <div className="flex items-center gap-3">
            <div className="w-1.5 h-6 rounded-full bg-gradient-to-b from-purple-500 to-blue-500" />
            <h2 className="text-xl sm:text-2xl font-bold text-white tracking-tight flex items-center gap-2">
              <Globe className="w-5 h-5 text-blue-400" />
              <span>Browse by Language</span>
            </h2>
          </div>
          <span className="text-xs text-slate-400 font-mono hidden sm:inline">International catalog</span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
          {activeLanguages.map(lang => {
            const count = published.filter(m => m.language === lang).length;
            return (
              <button
                key={lang}
                onClick={() => onFilterByLanguage(lang)}
                className="group p-4 rounded-2xl bg-[#12121c] border border-white/5 hover:border-blue-500/50 hover:bg-[#121729] transition-all text-left flex items-center justify-between shadow-lg shadow-black/40 hover:scale-[1.02]"
              >
                <div className="flex flex-col">
                  <span className="text-sm font-bold text-white group-hover:text-blue-200 transition-colors">
                    {lang}
                  </span>
                  <span className="text-xs text-slate-400 font-mono">
                    {count} {count === 1 ? 'title' : 'titles'} available
                  </span>
                </div>
                <div className="w-8 h-8 rounded-xl bg-white/5 group-hover:bg-blue-600/20 flex items-center justify-center transition-colors">
                  <ArrowRight className="w-4 h-4 text-slate-400 group-hover:text-blue-400 group-hover:translate-x-0.5 transition-all" />
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* 10. Recently Added */}
      {recentlyAdded.length > 0 && (
        <MovieRow
          title="Recently Added"
          movies={recentlyAdded}
          onSelect={onSelect}
          onPlay={onPlay}
        />
      )}

    </div>
  );
};
