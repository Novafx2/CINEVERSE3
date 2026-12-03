import React from 'react';
import { Bookmark, Film, Play, Trash2 } from 'lucide-react';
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
      <div className="max-w-7xl mx-auto px-6 py-24 flex flex-col items-center justify-center text-center gap-6">
        <div className="w-20 h-20 rounded-3xl bg-[#dc143c]/20 border border-red-500/35 flex items-center justify-center text-pink-400">
          <Bookmark className="w-10 h-10" />
        </div>
        <h2 className="text-3xl font-extrabold text-white">Your Watchlist is Locked</h2>
        <p className="text-slate-300 max-w-md text-sm">
          Sign in to save your favorite movies and TV series across all your devices and enjoy instant 4K HDR streaming.
        </p>
        <button
          onClick={openAuthModal}
          className="cine-btn-primary px-8 py-3.5 rounded-xl text-white font-bold text-sm hover:scale-105 transition-all"
        >
          Sign In to View Watchlist
        </button>
      </div>
    );
  }

  const savedMovies = movies.filter(m => watchlist.includes(m.id) && isPublishedContent(m));

  return (
    <div className="max-w-7xl mx-auto px-6 py-12 flex flex-col gap-8">
      <div className="flex flex-col gap-2">
        <div className="flex items-center gap-3">
          <div className="w-1.5 h-7 rounded-full bg-gradient-to-b from-[#dc143c] to-[#ff2e88]" />
          <h1 className="text-3xl font-extrabold text-white tracking-tight">My Watchlist</h1>
        </div>
        <p className="text-sm text-slate-300">
          Saved titles ready for streaming ({savedMovies.length} items)
        </p>
      </div>

      {savedMovies.length === 0 ? (
        <div className="cine-card-glass py-24 flex flex-col items-center justify-center text-center gap-4 rounded-3xl">
          <Film className="w-12 h-12 text-pink-400/50" />
          <h3 className="text-lg font-bold text-white">Your watchlist is empty</h3>
          <p className="text-xs text-slate-400 max-w-sm">
            Explore movies and TV series and click the bookmark icon to save titles here.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-6">
          {savedMovies.map(movie => (
            <MovieCard key={movie.id} movie={movie} onSelect={onSelect} onPlay={onPlay} />
          ))}
        </div>
      )}
    </div>
  );
};
