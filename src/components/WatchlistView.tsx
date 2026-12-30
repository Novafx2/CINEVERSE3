import React, { useMemo, useState } from 'react';
import { Film, Search } from 'lucide-react';
import { MovieItem } from '../types/movie';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { MovieCard } from './MovieCard';
import { isPublishedContent } from '../services/searchService';
import { CinverseLogo } from './CinverseLogo';

interface WatchlistViewProps {
  movies: MovieItem[];
  onSelect: (movie: MovieItem) => void;
  onPlay: (movie: MovieItem) => void;
  onOpenMembership?: () => void;
}

export const WatchlistView: React.FC<WatchlistViewProps> = ({
  movies,
  onSelect,
  onPlay
}) => {
  const { watchlist, user, openAuthModal } = useAuth();
  const { theme } = useTheme();
  const isLight = theme === 'light';

  const [formatFilter, setFormatFilter] = useState<'all' | 'movie' | 'tv'>('all');
  const [searchQuery, setSearchQuery] = useState('');

  const savedMovies = useMemo(
    () => movies.filter((m) => watchlist.includes(m.id) && isPublishedContent(m)),
    [movies, watchlist]
  );

  const visibleMovies = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return savedMovies.filter((m) => {
      if (formatFilter === 'movie' && m.type !== 'movie') return false;
      if (formatFilter === 'tv' && m.type !== 'tv') return false;
      if (q && !m.title.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [savedMovies, formatFilter, searchQuery]);

  if (!user) {
    return (
      <div className="max-w-[1440px] 2xl:max-w-[1600px] mx-auto px-4 sm:px-6 md:px-12 py-20 sm:py-24 flex flex-col items-center justify-center text-center gap-6">
        <CinverseLogo
          variant="auto"
          alt="CINEVERSE"
          className="h-11 sm:h-12 w-auto"
        />
        <h1 className="cine-section-heading text-3xl sm:text-5xl text-white">Sign In for Your Watchlist</h1>
        <p className="text-[#B8B4BC] max-w-md text-sm">
          Sign in to CINEVERSE MOVIES to save your favorite movies and TV series across all your devices.
        </p>
        <button
          type="button"
          onClick={openAuthModal}
          className="cine-btn-primary px-8 py-3.5 rounded-xl text-white font-bold uppercase tracking-wider text-xs sm:text-sm min-h-[46px] hover:scale-105"
        >
          Sign In to CINEVERSE MOVIES
        </button>
      </div>
    );
  }

  return (
    <div className="max-w-[1440px] 2xl:max-w-[1600px] mx-auto px-4 sm:px-6 md:px-12 py-8 sm:py-12 pb-28 md:pb-14 flex flex-col gap-7 sm:gap-8">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div className="flex flex-col gap-2">
          <div className="flex items-center gap-3">
            <div className="w-1.5 h-8 rounded-full bg-[#7C3AED]" />
            <h1 className="cine-section-heading text-3xl sm:text-5xl text-white">My Watchlist</h1>
          </div>
          <p className="text-xs sm:text-sm text-[#B8B4BC]">
            Saved titles ready for free viewing ({savedMovies.length} {savedMovies.length === 1 ? 'item' : 'items'})
          </p>
        </div>
      </div>

      {savedMovies.length > 0 && (
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
          <div className="relative flex-1 max-w-sm">
            <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-[#9B96AC] pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Filter your saved watchlist..."
              className={`w-full rounded-xl border pl-10 pr-4 py-2.5 text-xs sm:text-sm focus:outline-none focus:ring-2 focus:ring-[#7C3AED] ${
                isLight
                  ? 'bg-white border-slate-200 text-[#12101D] placeholder:text-slate-400'
                  : 'bg-[#120E1D] border-white/10 text-white placeholder:text-white/40'
              }`}
            />
          </div>

          <div className="flex items-center gap-2">
            {(['all', 'movie', 'tv'] as const).map((fmt) => (
              <button
                key={fmt}
                type="button"
                onClick={() => setFormatFilter(fmt)}
                className={`px-3.5 py-2 rounded-xl text-xs font-bold border transition-colors cursor-pointer ${
                  formatFilter === fmt
                    ? 'bg-[#7C3AED] border-[#7C3AED] text-white'
                    : isLight
                      ? 'bg-white border-slate-200 text-slate-700 hover:bg-violet-50'
                      : 'bg-[#120E1D] border-white/10 text-[#C4BFD0] hover:bg-white/5'
                }`}
              >
                {fmt === 'all' ? 'All' : fmt === 'movie' ? 'Movies' : 'Series'}
              </button>
            ))}
          </div>
        </div>
      )}

      {savedMovies.length === 0 ? (
        <div className="cine-card-glass py-16 sm:py-20 px-6 flex flex-col items-center justify-center text-center gap-4 rounded-3xl">
          <Film className="w-12 h-12 text-[#7C3AED]" />
          <h3 className="cine-section-heading text-2xl text-white">Your Watchlist Is Empty</h3>
          <p className="text-xs sm:text-sm text-[#B8B4BC] max-w-sm">
            Explore movies and TV series and click the bookmark icon to save titles here.
          </p>
        </div>
      ) : visibleMovies.length === 0 ? (
        <div className="cine-card-glass py-12 px-6 flex flex-col items-center justify-center text-center gap-3 rounded-3xl">
          <p className="text-sm text-[#B8B4BC]">No saved titles match your current filter.</p>
          <button
            type="button"
            onClick={() => {
              setSearchQuery('');
              setFormatFilter('all');
            }}
            className="text-xs font-bold text-[#7C3AED] dark:text-[#C4B5FD] hover:underline cursor-pointer"
          >
            Reset Filters
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 2xl:grid-cols-7 gap-3.5 sm:gap-5 lg:gap-6">
          {visibleMovies.map((movie) => (
            <MovieCard key={movie.id} movie={movie} fluid onSelect={onSelect} onPlay={onPlay} />
          ))}
        </div>
      )}
    </div>
  );
};
