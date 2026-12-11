import React, { useState, useTransition } from 'react';
import { X, Play, Info, Sparkles, RefreshCw, Star, Film } from 'lucide-react';
import { MovieItem } from '../types/movie';
import { isPublishedContent } from '../services/searchService';
import { getDescriptivePosterAlt, getOptimizedImageUrl } from '../utils/seoImage';

interface SurpriseMeWidgetProps {
  movies: MovieItem[];
  onDetails: (movie: MovieItem) => void;
  onPlay: (movie: MovieItem) => void;
}

export const SurpriseMeWidget: React.FC<SurpriseMeWidgetProps> = ({ movies, onDetails, onPlay }) => {
  const [isOpen, setIsOpen] = useState(false);
  const [selectedMovie, setSelectedMovie] = useState<MovieItem | null>(null);
  const [lastMovieId, setLastMovieId] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const publishedMovies = movies.filter(isPublishedContent);

  const pickRandomMovie = () => {
    if (publishedMovies.length === 0) return null;
    const candidates = publishedMovies.filter(m => m.id !== lastMovieId);
    const pool = candidates.length > 0 ? candidates : publishedMovies;
    const randomIndex = Math.floor(Math.random() * pool.length);
    const picked = pool[randomIndex];
    setLastMovieId(picked.id);
    return picked;
  };

  const handleOpen = () => {
    const picked = pickRandomMovie();
    setSelectedMovie(picked);
    setIsOpen(true);
  };

  const handleAnother = () => {
    startTransition(() => {
      const picked = pickRandomMovie();
      setSelectedMovie(picked);
    });
  };

  return (
    <>
      {/* Floating Surprise Me Button */}
      <div className="fixed bottom-[74px] right-4 lg:bottom-6 lg:right-6 z-40 group">
        <button
          type="button"
          onClick={handleOpen}
          aria-label="Surprise Me"
          className="relative flex items-center justify-center w-12 h-12 lg:w-14 lg:h-14 rounded-full bg-gradient-to-r from-[#E50935] to-[#F04478] text-white shadow-[0_4px_24px_rgba(229,9,53,0.65)] hover:shadow-[0_6px_32px_rgba(229,9,53,0.85)] hover:scale-110 active:scale-95 transition-all duration-300 border border-white/25 group-hover:rotate-12"
        >
          <span className="text-xl lg:text-2xl select-none">🎲</span>
        </button>

        {/* Tooltip */}
        <div className="absolute right-full mr-3 top-1/2 -translate-y-1/2 px-3 py-1.5 rounded-xl bg-[#141017]/95 backdrop-blur-md border border-white/15 text-white text-xs font-semibold tracking-wider whitespace-nowrap opacity-0 group-hover:opacity-100 transition-opacity duration-200 pointer-events-none shadow-xl">
          Surprise Me 🎲
        </div>
      </div>

      {/* Cinematic Popup Modal */}
      {isOpen && (
        <div className="fixed inset-0 z-50 bg-black/85 backdrop-blur-xl flex items-center justify-center p-4 animate-in fade-in duration-200">
          <div className="relative w-full max-w-md bg-[#141017]/95 backdrop-blur-2xl rounded-3xl overflow-hidden border border-white/15 shadow-[0_24px_60px_rgba(0,0,0,0.9)] p-6 sm:p-7 flex flex-col gap-5 text-white">
            
            {/* Modal Header */}
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-xs font-bold tracking-widest uppercase text-[#F04478]">
                <Sparkles className="w-4 h-4 text-[#E50935]" />
                <span>Feeling Lucky?</span>
              </div>
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                aria-label="Close"
                className="w-9 h-9 flex items-center justify-center rounded-full bg-white/5 hover:bg-[#E50935] text-white transition-colors border border-white/10"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Movie Card Preview */}
            {selectedMovie ? (
              <div className="flex flex-col gap-4">
                <div className="relative w-full aspect-[16/9] rounded-2xl overflow-hidden bg-[#09090D] border border-white/15 shadow-xl group">
                  {selectedMovie.backdropUrl || selectedMovie.posterUrl ? (
                    <img
                      src={getOptimizedImageUrl(selectedMovie.backdropUrl || selectedMovie.posterUrl, 600)}
                      alt={getDescriptivePosterAlt(selectedMovie)}
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                      referrerPolicy="no-referrer"
                    />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center bg-[#19151B]">
                      <Film className="w-12 h-12 text-[#F04478]" />
                    </div>
                  )}
                  <div className="absolute inset-0 bg-gradient-to-t from-[#141017] via-transparent to-transparent" />
                  
                  <div className="absolute bottom-3 left-3 flex items-center gap-2 text-xs font-semibold">
                    <span className="px-2 py-0.5 rounded bg-[#E50935] text-white uppercase tracking-wider text-[10px] font-bold">
                      {selectedMovie.type === 'movie' ? 'Movie' : 'Series'}
                    </span>
                    {selectedMovie.imdbRating && (
                      <span className="flex items-center gap-1 text-amber-400 bg-black/60 backdrop-blur-md px-2 py-0.5 rounded-md">
                        <Star className="w-3.5 h-3.5 fill-amber-400" />
                        <span>{selectedMovie.imdbRating}</span>
                      </span>
                    )}
                  </div>
                </div>

                <div className="flex flex-col gap-1.5">
                  <div className="flex items-center justify-between">
                    <h3 className="font-cinema uppercase text-xl sm:text-2xl text-white tracking-wide truncate">
                      {selectedMovie.title}
                    </h3>
                    <span className="text-xs text-[#B8B4BC] font-mono shrink-0">
                      {selectedMovie.releaseYear}
                    </span>
                  </div>

                  {selectedMovie.genres?.length > 0 && (
                    <div className="text-xs text-[#F04478] font-semibold">
                      {selectedMovie.genres.join(' · ')}
                    </div>
                  )}

                  <p className="text-xs sm:text-sm text-[#B8B4BC] line-clamp-3 leading-relaxed mt-1">
                    {selectedMovie.synopsis || 'No description available.'}
                  </p>
                </div>
              </div>
            ) : (
              <div className="py-12 text-center text-xs text-[#B8B4BC]">
                No published movies available in catalog.
              </div>
            )}

            {/* Actions */}
            <div className="flex items-center gap-3 pt-2">
              <button
                type="button"
                disabled={isPending || !selectedMovie}
                onClick={handleAnother}
                className="flex-1 py-3 px-4 rounded-xl bg-white/5 hover:bg-white/10 text-white font-semibold text-xs border border-white/15 transition-all flex items-center justify-center gap-2 active:scale-95 disabled:opacity-50"
              >
                <RefreshCw className={`w-4 h-4 text-[#F04478] ${isPending ? 'animate-spin' : ''}`} />
                <span>Try Another 🎲</span>
              </button>

              {selectedMovie && (
                <button
                  type="button"
                  onClick={() => {
                    setIsOpen(false);
                    onDetails(selectedMovie);
                  }}
                  className="cine-btn-primary flex-1 py-3 px-4 rounded-xl text-white font-bold text-xs transition-all flex items-center justify-center gap-2 shadow-[0_4px_20px_rgba(229,9,53,0.5)] hover:scale-[1.02] active:scale-[0.98]"
                >
                  <Info className="w-4 h-4" />
                  <span>Watch Now</span>
                </button>
              )}
            </div>

          </div>
        </div>
      )}
    </>
  );
};
