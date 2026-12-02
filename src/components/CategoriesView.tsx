import React from 'react';
import { Film, Compass } from 'lucide-react';
import { MovieItem } from '../types/movie';
import { genresList } from '../data/mockMovies';
import { MovieCard } from './MovieCard';
import { isPublishedContent } from '../services/searchService';

interface CategoriesViewProps {
  movies: MovieItem[];
  onSelect: (movie: MovieItem) => void;
  onPlay: (movie: MovieItem) => void;
}

export const CategoriesView: React.FC<CategoriesViewProps> = ({ movies, onSelect, onPlay }) => {
  const activeGenres = genresList.filter(g => g !== 'All');

  return (
    <div className="max-w-7xl mx-auto px-6 py-12 flex flex-col gap-12">
      <div className="flex flex-col gap-2">
        <div className="flex items-center gap-3">
          <div className="w-1.5 h-7 rounded-full bg-gradient-to-b from-purple-500 to-blue-500" />
          <h1 className="text-3xl font-extrabold text-white tracking-tight">Movie & TV Categories</h1>
        </div>
        <p className="text-sm text-slate-400">
          Explore curated cinematic worlds by genre
        </p>
      </div>

      <div className="flex flex-col gap-10">
        {activeGenres.map(genre => {
          const genreMovies = movies.filter(m => (m.genres || []).includes(genre) && isPublishedContent(m));
          if (genreMovies.length === 0) return null;

          return (
            <div key={genre} className="flex flex-col gap-4">
              <div className="flex items-center justify-between">
                <h2 className="text-2xl font-bold text-white flex items-center gap-2">
                  <Compass className="w-5 h-5 text-purple-400" />
                  <span>{genre}</span>
                </h2>
                <span className="text-xs text-slate-400 font-mono">{genreMovies.length} titles</span>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-6">
                {genreMovies.map(movie => (
                  <MovieCard key={movie.id} movie={movie} onSelect={onSelect} onPlay={onPlay} />
                ))}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
