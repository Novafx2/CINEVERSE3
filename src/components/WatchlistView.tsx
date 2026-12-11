import React from 'react';
import { Bookmark, Film } from 'lucide-react';
import { MovieItem } from '../types/movie';
import { useAuth } from '../context/AuthContext';
import { MovieCard } from './MovieCard';
import { isPublishedContent } from '../services/searchService';

interface WatchlistViewProps {
  movies: MovieItem[];
  onSelect: (movie: MovieItem) => void;
  onPlay: (movie: MovieItem) => void;
}

export const WatchlistView: React.FC<WatchlistViewProps> = ({ movies, onSelect, onPlay }) => {
  const { watchlist, user, openAuthModal } = useAuth();

  if (!user) {
    return (
      <div className="max-w-[1440px] 2xl:max-w-[1600px] mx-auto px-4 sm:px-6 md:px-12 py-20 sm:py-24 flex flex-col items-center justify-center text-center gap-6">
        <div className="w-20 h-20 rounded-3xl bg-[#141017] border border-[#E50935]/40 flex items-center justify-center text-[#E50935]">
          <Bookmark className="w-10 h-10" />
        </div>
        <h1 className="cine-section-heading text-3xl sm:text-5xl text-white">Your Watchlist Is Locked</h1>
        <p className="text-[#B8B4BC] max-w-md text-sm">
          Sign in to save your favorite movies and TV series across all your devices.
        </p>
        <button
          type="button"
          onClick={openAuthModal}
          className="cine-btn-primary px-8 py-3.5 rounded-xl text-white font-bold uppercase tracking-wider text-xs sm:text-sm min-h-[46px] hover:scale-105"
        >
          Sign In to View Watchlist
        </button>
      </div>
    );
  }

  const savedMovies = movies.filter(m => watchlist.includes(m.id) && isPublishedContent(m));

  return (
    <div className="max-w-[1440px] 2xl:max-w-[1600px] mx-auto px-4 sm:px-6 md:px-12 py-8 sm:py-12 flex flex-col gap-7 sm:gap-8">
      <div className="flex flex-col gap-2">
        <div className="flex items-center gap-3">
          <div className="w-1.5 h-8 rounded-full bg-[#E50935]" />
          <h1 className="cine-section-heading text-3xl sm:text-5xl text-white">My Watchlist</h1>
        </div>
        <p className="text-xs sm:text-sm text-[#B8B4BC]">
          Saved titles ready for viewing ({savedMovies.length} {savedMovies.length === 1 ? 'item' : 'items'})
        </p>
      </div>

      {savedMovies.length === 0 ? (
        <div className="cine-card-glass py-16 sm:py-20 px-6 flex flex-col items-center justify-center text-center gap-4 rounded-3xl">
          <Film className="w-12 h-12 text-[#E50935]" />
          <h3 className="cine-section-heading text-2xl text-white">Your Watchlist Is Empty</h3>
          <p className="text-xs sm:text-sm text-[#B8B4BC] max-w-sm">
            Explore movies and TV series and click the bookmark icon to save titles here.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 2xl:grid-cols-7 gap-3.5 sm:gap-5 lg:gap-6">
          {savedMovies.map(movie => (
            <MovieCard key={movie.id} movie={movie} fluid onSelect={onSelect} onPlay={onPlay} />
          ))}
        </div>
      )}
    </div>
  );
};
