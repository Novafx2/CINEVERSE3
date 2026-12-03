import React, { useMemo } from 'react';
import { 
  Compass, Globe, ArrowRight 
} from 'lucide-react';
import { MovieItem } from '../types/movie';
import { MovieRow } from './MovieRow';
import { genresList, languagesList } from '../data/mockMovies';
import { isPublishedContent } from '../services/searchService';
import { getGenrePath } from '../data/seoKeywords';

interface DiscoverySectionsProps {
  movies: MovieItem[];
  continueWatchingMovies?: MovieItem[];
  onSelect: (movie: MovieItem) => void;
  onPlay: (movie: MovieItem) => void;
  onFilterByGenre: (genre: string) => void;
  onFilterByLanguage: (language: string) => void;
  onNavigatePath?: (path: string) => void;
}

export const DiscoverySections: React.FC<DiscoverySectionsProps> = ({
  movies,
  continueWatchingMovies = [],
  onSelect,
  onPlay,
  onFilterByGenre,
  onFilterByLanguage,
  onNavigatePath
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

  const handleNavClick = (e: React.MouseEvent<HTMLAnchorElement>, path: string, fallback?: () => void) => {
    if (!e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey && e.button === 0) {
      e.preventDefault();
      if (onNavigatePath) {
        onNavigatePath(path);
      } else {
        fallback?.();
      }
    }
  };

  return (
    <div className="flex flex-col gap-6 relative z-20">
      {/* Editorial Homepage H1 & Curated Collection Links */}
      <section aria-label="Catalog Overview" className="px-6 pt-6 pb-2 max-w-7xl mx-auto w-full">
        <div className="cine-card-glass rounded-3xl p-6 sm:p-8 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="flex flex-col gap-2 max-w-2xl">
            <h1 className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight text-balance">
              CINEVERSE — Free &amp; Authorized Movies and TV Series Discovery
            </h1>
            <p className="text-xs sm:text-sm text-slate-200 leading-relaxed">
              Explore curated action, sci-fi, thriller, documentary, and classic cinema with full
              synopses, cast credits, trailers, and verified watch links.
            </p>
          </div>
          <div className="flex items-center gap-2.5 flex-wrap shrink-0">
            <a
              href="/collections/free-movies"
              onClick={(e) => handleNavClick(e, '/collections/free-movies')}
              className="cine-btn-primary px-4 py-2 rounded-xl text-xs font-semibold"
            >
              Free &amp; Authorized Movies
            </a>
            <a
              href="/collections/public-domain-classics"
              onClick={(e) => handleNavClick(e, '/collections/public-domain-classics')}
              className="px-4 py-2 rounded-xl bg-[#18070f] hover:bg-red-950/60 text-white border border-red-500/25 hover:border-pink-500/50 text-xs font-semibold transition-colors"
            >
              Classic Cinema
            </a>
            <a
              href="/collections/latest-releases"
              onClick={(e) => handleNavClick(e, '/collections/latest-releases')}
              className="px-4 py-2 rounded-xl bg-[#18070f] hover:bg-red-950/60 text-white border border-red-500/25 hover:border-pink-500/50 text-xs font-semibold transition-colors"
            >
              Latest Releases
            </a>
          </div>
        </div>
      </section>
      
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
            <div className="w-1.5 h-6 rounded-full bg-gradient-to-b from-[#dc143c] to-[#ff2e88]" />
            <h2 className="text-xl sm:text-2xl font-bold text-white tracking-tight flex items-center gap-2">
              <Compass className="w-5 h-5 text-pink-400" />
              <span>Browse by Genre</span>
            </h2>
          </div>
          <span className="text-xs text-slate-300 font-mono hidden sm:inline">Explore curated film universes</span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-5 gap-3.5">
          {activeGenres.map(genre => {
            const count = published.filter(m => (m.genres || []).includes(genre)).length;
            const genreHref = getGenrePath(genre);
            return (
              <a
                key={genre}
                href={genreHref}
                onClick={(e) => handleNavClick(e, genreHref, () => onFilterByGenre(genre))}
                className="cine-card-glass group p-4 rounded-2xl text-left flex flex-col justify-between h-24 hover:scale-[1.02]"
              >
                <div className="flex items-center justify-between w-full">
                  <span className="text-xs font-mono text-pink-300 group-hover:text-pink-200">
                    {count} {count === 1 ? 'title' : 'titles'}
                  </span>
                  <ArrowRight className="w-3.5 h-3.5 text-rose-300/60 group-hover:text-pink-400 group-hover:translate-x-0.5 transition-all" />
                </div>
                <span className="text-sm font-bold text-white group-hover:text-pink-200 transition-colors">
                  {genre}
                </span>
              </a>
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
            <div className="w-1.5 h-6 rounded-full bg-gradient-to-b from-[#dc143c] to-[#ff2e88]" />
            <h2 className="text-xl sm:text-2xl font-bold text-white tracking-tight flex items-center gap-2">
              <Globe className="w-5 h-5 text-pink-400" />
              <span>Browse by Language</span>
            </h2>
          </div>
          <span className="text-xs text-slate-300 font-mono hidden sm:inline">International catalog</span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
          {activeLanguages.map(lang => {
            const count = published.filter(m => m.language === lang).length;
            return (
              <button
                key={lang}
                onClick={() => onFilterByLanguage(lang)}
                className="cine-card-glass group p-4 rounded-2xl text-left flex items-center justify-between hover:scale-[1.02]"
              >
                <div className="flex flex-col">
                  <span className="text-sm font-bold text-white group-hover:text-pink-200 transition-colors">
                    {lang}
                  </span>
                  <span className="text-xs text-slate-300 font-mono">
                    {count} {count === 1 ? 'title' : 'titles'} available
                  </span>
                </div>
                <div className="w-8 h-8 rounded-xl bg-red-500/15 group-hover:bg-[#dc143c]/35 flex items-center justify-center transition-colors">
                  <ArrowRight className="w-4 h-4 text-pink-300 group-hover:text-white group-hover:translate-x-0.5 transition-all" />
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
