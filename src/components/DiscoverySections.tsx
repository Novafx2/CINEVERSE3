import React, { useMemo } from 'react';
import { Compass, Globe, ArrowRight } from 'lucide-react';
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

function matchesGenreKeywords(item: MovieItem, keywords: string[]): boolean {
  const genres = (item.genres || []).map(g => g.trim().toLowerCase());
  return keywords.some(kw => genres.some(g => g.includes(kw)));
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
  const published = useMemo(() => movies.filter(isPublishedContent), [movies]);

  const publishedMovies = useMemo(
    () => published.filter(m => m.type === 'movie'),
    [published]
  );

  const publishedSeries = useMemo(
    () => published.filter(m => m.type === 'tv'),
    [published]
  );

  const trendingNow = useMemo(() => {
    const flagged = published.filter(m => m.trending);
    return flagged.length > 0
      ? flagged
      : [...published].sort((a, b) => (b.popularity || 0) - (a.popularity || 0)).slice(0, 12);
  }, [published]);

  const popularMovies = useMemo(() => {
    return [...publishedMovies].sort((a, b) => {
      const popDiff = (b.popularity || 0) - (a.popularity || 0);
      if (popDiff !== 0) return popDiff;
      return (b.imdbRating || 0) - (a.imdbRating || 0);
    });
  }, [publishedMovies]);

  const newReleases = useMemo(() => {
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

  const actionMovies = useMemo(
    () => publishedMovies.filter(m => matchesGenreKeywords(m, ['action'])),
    [publishedMovies]
  );
  const horrorMovies = useMemo(
    () => publishedMovies.filter(m => matchesGenreKeywords(m, ['horror'])),
    [publishedMovies]
  );
  const comedyMovies = useMemo(
    () => publishedMovies.filter(m => matchesGenreKeywords(m, ['comedy', 'rom-com'])),
    [publishedMovies]
  );
  const thrillerMovies = useMemo(
    () => publishedMovies.filter(m => matchesGenreKeywords(m, ['thriller', 'mystery', 'crime'])),
    [publishedMovies]
  );
  const romanceMovies = useMemo(
    () => publishedMovies.filter(m => matchesGenreKeywords(m, ['romance', 'romantic'])),
    [publishedMovies]
  );
  const sciFiMovies = useMemo(
    () => publishedMovies.filter(m => matchesGenreKeywords(m, ['sci-fi', 'science fiction', 'cyberpunk', 'space'])),
    [publishedMovies]
  );

  const editorsPicks = useMemo(() => {
    return [...published]
      .filter(m => m.featured || m.heroFeatured || (m.imdbRating || 0) >= 8.7)
      .sort((a, b) => (b.imdbRating || 0) - (a.imdbRating || 0));
  }, [published]);

  const popularTvSeries = useMemo(() => {
    return [...publishedSeries].sort((a, b) => {
      const popDiff = (b.popularity || 0) - (a.popularity || 0);
      if (popDiff !== 0) return popDiff;
      return (b.imdbRating || 0) - (a.imdbRating || 0);
    });
  }, [publishedSeries]);

  const latestTvSeries = useMemo(() => {
    return [...publishedSeries].sort((a, b) => {
      if ((b.releaseYear || 0) !== (a.releaseYear || 0)) {
        return (b.releaseYear || 0) - (a.releaseYear || 0);
      }
      const timeA = new Date(a.createdAt || a.updatedAt || 0).getTime();
      const timeB = new Date(b.createdAt || b.updatedAt || 0).getTime();
      return timeB - timeA;
    });
  }, [publishedSeries]);

  const hindiAndUrduTitles = useMemo(() => {
    return published.filter(item => {
      const lang = `${item.language || ''} ${item.originalLanguage || ''}`.toLowerCase();
      return lang.includes('hindi') || lang.includes('urdu') || lang.includes('punjabi');
    });
  }, [published]);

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

  const navigateTo = (path: string) => {
    if (onNavigatePath) onNavigatePath(path);
  };

  return (
    <div className="flex flex-col gap-3 relative z-20">
      {/* Editorial Overview Ribbon (preserves single homepage H1 + SEO links) */}
      <section aria-label="Catalog Overview" className="px-4 sm:px-6 pt-3 pb-2 max-w-7xl mx-auto w-full">
        <div className="cine-card-glass rounded-2xl p-5 sm:p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-5">
          <div className="flex flex-col gap-1.5 max-w-2xl">
            <h1 className="cine-section-heading text-2xl sm:text-3xl text-white text-balance">
              CINEVERSE — Hindi Movies, TV Series &amp; International Cinema
            </h1>
            <p className="text-xs sm:text-sm text-[#B8B4BC] leading-relaxed">
              Discover Bollywood movies, Hindi dubbed films, Pakistani dramas, Urdu web series, and international cinema with cast details, genres, trailers, and verified watch links.
            </p>
          </div>
          <div className="flex items-center gap-2.5 flex-wrap shrink-0">
            <a
              href="/collections/free-movies"
              onClick={(e) => handleNavClick(e, '/collections/free-movies')}
              className="cine-btn-primary px-4 py-2.5 rounded-xl text-xs font-bold uppercase tracking-wider min-h-[42px] inline-flex items-center"
            >
              Authorized Catalog
            </a>
            <a
              href="/collections/public-domain-classics"
              onClick={(e) => handleNavClick(e, '/collections/public-domain-classics')}
              className="cine-btn-secondary px-4 py-2.5 rounded-xl text-xs font-semibold min-h-[42px] inline-flex items-center"
            >
              Classic Cinema
            </a>
            <a
              href="/collections/latest-releases"
              onClick={(e) => handleNavClick(e, '/collections/latest-releases')}
              className="cine-btn-secondary px-4 py-2.5 rounded-xl text-xs font-semibold min-h-[42px] inline-flex items-center"
            >
              Latest Releases
            </a>
          </div>
        </div>
      </section>

      {continueWatchingMovies.length > 0 && (
        <MovieRow
          title="Continue Watching"
          movies={continueWatchingMovies}
          onSelect={onSelect}
          onPlay={onPlay}
        />
      )}

      <MovieRow
        title="Trending Now"
        movies={trendingNow}
        onSelect={onSelect}
        onPlay={onPlay}
        viewAllHref="/trending"
        onViewAll={() => navigateTo('/trending')}
      />

      {hindiAndUrduTitles.length > 0 && (
        <MovieRow
          title="Hindi & Urdu Cinema"
          movies={hindiAndUrduTitles}
          onSelect={onSelect}
          onPlay={onPlay}
          viewAllHref="/search?lang=Hindi"
          onViewAll={() => onFilterByLanguage('Hindi')}
        />
      )}

      <MovieRow
        title="Popular Movies"
        movies={popularMovies}
        onSelect={onSelect}
        onPlay={onPlay}
        viewAllHref="/movies"
        onViewAll={() => navigateTo('/movies')}
      />

      <MovieRow
        title="New Releases"
        movies={newReleases}
        onSelect={onSelect}
        onPlay={onPlay}
        viewAllHref="/collections/latest-releases"
        onViewAll={() => navigateTo('/collections/latest-releases')}
      />

      <MovieRow
        title="Action Movies"
        movies={actionMovies}
        onSelect={onSelect}
        onPlay={onPlay}
        viewAllHref={getGenrePath('Action')}
        onViewAll={() => navigateTo(getGenrePath('Action'))}
      />

      <MovieRow
        title="Horror Movies"
        movies={horrorMovies}
        onSelect={onSelect}
        onPlay={onPlay}
        viewAllHref={getGenrePath('Horror')}
        onViewAll={() => navigateTo(getGenrePath('Horror'))}
      />

      <MovieRow
        title="Comedy Movies"
        movies={comedyMovies}
        onSelect={onSelect}
        onPlay={onPlay}
        viewAllHref={getGenrePath('Comedy')}
        onViewAll={() => navigateTo(getGenrePath('Comedy'))}
      />

      <MovieRow
        title="Thriller Movies"
        movies={thrillerMovies}
        onSelect={onSelect}
        onPlay={onPlay}
        viewAllHref={getGenrePath('Thriller')}
        onViewAll={() => navigateTo(getGenrePath('Thriller'))}
      />

      <MovieRow
        title="Romance Movies"
        movies={romanceMovies}
        onSelect={onSelect}
        onPlay={onPlay}
        viewAllHref={getGenrePath('Romance')}
        onViewAll={() => navigateTo(getGenrePath('Romance'))}
      />

      <MovieRow
        title="Sci-Fi Movies"
        movies={sciFiMovies}
        onSelect={onSelect}
        onPlay={onPlay}
        viewAllHref={getGenrePath('Sci-Fi')}
        onViewAll={() => navigateTo(getGenrePath('Sci-Fi'))}
      />

      <MovieRow
        title="Editor's Picks"
        movies={editorsPicks}
        onSelect={onSelect}
        onPlay={onPlay}
      />

      {/* Browse by Genre Grid */}
      <section className="py-6 sm:py-8 px-4 sm:px-6 max-w-7xl mx-auto w-full">
        <div className="flex items-center justify-between mb-5">
          <div className="flex items-center gap-3">
            <div className="w-1.5 h-6 sm:h-7 rounded-full bg-[#E50935]" />
            <h2 className="cine-section-heading text-2xl sm:text-3xl text-white flex items-center gap-2.5">
              <Compass className="w-5 h-5 text-[#E50935]" />
              <span>Browse by Genre</span>
            </h2>
          </div>
          <a
            href="/categories"
            onClick={(e) => handleNavClick(e, '/categories')}
            className="text-xs text-[#F04478] hover:text-white font-semibold flex items-center gap-1 transition-colors"
          >
            <span>All Genres</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </a>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-3 sm:gap-4">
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
                  <span className="text-[11px] font-mono text-[#B8B4BC] group-hover:text-[#F04478] transition-colors">
                    {count} {count === 1 ? 'title' : 'titles'}
                  </span>
                  <ArrowRight className="w-3.5 h-3.5 text-[#B8B4BC] group-hover:text-[#E50935] group-hover:translate-x-0.5 transition-all" />
                </div>
                <span className="font-cinema text-xl uppercase tracking-wide text-white transition-colors">
                  {genre}
                </span>
              </a>
            );
          })}
        </div>
      </section>

      <MovieRow
        title="Popular TV Series"
        movies={popularTvSeries}
        onSelect={onSelect}
        onPlay={onPlay}
        viewAllHref="/tv-series"
        onViewAll={() => navigateTo('/tv-series')}
      />

      <MovieRow
        title="Latest TV Series"
        movies={latestTvSeries}
        onSelect={onSelect}
        onPlay={onPlay}
        viewAllHref="/tv-series"
        onViewAll={() => navigateTo('/tv-series')}
      />

      {/* Browse by Language */}
      <section className="py-6 px-4 sm:px-6 max-w-7xl mx-auto w-full">
        <div className="flex items-center justify-between mb-5">
          <div className="flex items-center gap-3">
            <div className="w-1.5 h-6 sm:h-7 rounded-full bg-[#E50935]" />
            <h2 className="cine-section-heading text-2xl sm:text-3xl text-white flex items-center gap-2.5">
              <Globe className="w-5 h-5 text-[#E50935]" />
              <span>Browse by Language</span>
            </h2>
          </div>
          <span className="text-xs text-[#B8B4BC] font-mono hidden sm:inline">Global catalog</span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3.5 sm:gap-4">
          {activeLanguages.map(lang => {
            const count = published.filter(m =>
              (m.language || '').toLowerCase() === lang.toLowerCase() ||
              (m.originalLanguage || '').toLowerCase() === lang.toLowerCase()
            ).length;
            return (
              <button
                key={lang}
                type="button"
                onClick={() => onFilterByLanguage(lang)}
                className="cine-card-glass group p-4 rounded-2xl text-left flex items-center justify-between hover:scale-[1.02] min-h-[72px]"
              >
                <div className="flex flex-col">
                  <span className="font-cinema text-xl uppercase tracking-wide text-white transition-colors">
                    {lang}
                  </span>
                  <span className="text-xs text-[#B8B4BC] font-mono">
                    {count > 0 ? `${count} ${count === 1 ? 'title' : 'titles'}` : 'Filter language'}
                  </span>
                </div>
                <div className="w-8 h-8 rounded-xl bg-[#141017] border border-white/10 group-hover:bg-[#E50935]/20 group-hover:border-[#E50935]/50 flex items-center justify-center transition-colors">
                  <ArrowRight className="w-4 h-4 text-[#B8B4BC] group-hover:text-white group-hover:translate-x-0.5 transition-all" />
                </div>
              </button>
            );
          })}
        </div>
      </section>
    </div>
  );
};
