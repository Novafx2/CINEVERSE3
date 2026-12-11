import React, { useMemo } from 'react';
import { ArrowLeft, Compass, Film, Tv, Sparkles, ChevronRight } from 'lucide-react';
import { MovieItem } from '../types/movie';
import { isPublishedContent } from '../services/searchService';
import {
  COLLECTION_DEFINITIONS,
  getGenrePath,
  resolveGenreProfile,
  slugifyText
} from '../data/seoKeywords';
import { MovieCard } from './MovieCard';

interface GenreCollectionViewProps {
  mode: 'genre' | 'collection';
  slug: string;
  movies: MovieItem[];
  onSelectMovie: (movie: MovieItem) => void;
  onPlayMovie: (movie: MovieItem) => void;
  onNavigatePath: (path: string) => void;
}

export const GenreCollectionView: React.FC<GenreCollectionViewProps> = ({
  mode,
  slug,
  movies,
  onSelectMovie,
  onPlayMovie,
  onNavigatePath
}) => {
  const published = useMemo(() => movies.filter(isPublishedContent), [movies]);
  const genreProfile = useMemo(() => resolveGenreProfile(slug), [slug]);
  const collectionDef = COLLECTION_DEFINITIONS[slug] || COLLECTION_DEFINITIONS['free-movies'];

  const matchingTitles = useMemo(() => {
    if (mode === 'genre') {
      const targetSlug = slugifyText(genreProfile.name);
      return published.filter(m =>
        (m.genres || []).some(g => slugifyText(g) === targetSlug)
      );
    }

    if (collectionDef.slug === 'latest-releases') {
      return [...published].sort((a, b) => {
        if ((b.releaseYear || 0) !== (a.releaseYear || 0)) {
          return (b.releaseYear || 0) - (a.releaseYear || 0);
        }
        const timeA = new Date(a.createdAt || a.updatedAt || 0).getTime();
        const timeB = new Date(b.createdAt || b.updatedAt || 0).getTime();
        return timeB - timeA;
      });
    }

    if (collectionDef.slug === 'public-domain-classics') {
      return [...published].sort((a, b) => (a.releaseYear || 9999) - (b.releaseYear || 9999));
    }

    return [...published].sort((a, b) => (b.popularity || 0) - (a.popularity || 0));
  }, [mode, published, genreProfile.name, collectionDef.slug]);

  const handleLinkClick = (e: React.MouseEvent<HTMLAnchorElement>, path: string) => {
    if (!e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey && e.button === 0) {
      e.preventDefault();
      onNavigatePath(path);
    }
  };

  const title = mode === 'genre' ? genreProfile.headline : collectionDef.heading;
  const intro = mode === 'genre' ? genreProfile.intro : collectionDef.intro;

  const relatedGenres =
    mode === 'genre'
      ? genreProfile.relatedGenres
      : ['Action', 'Sci-Fi', 'Thriller', 'Adventure', 'Documentary'];

  return (
    <div className="max-w-[1440px] 2xl:max-w-[1600px] mx-auto px-4 sm:px-6 md:px-12 py-8 sm:py-10 flex flex-col gap-7 sm:gap-8">
      <nav aria-label="Breadcrumb" className="flex items-center gap-2 text-xs text-[#B8B4BC] flex-wrap">
        <a href="/" onClick={(e) => handleLinkClick(e, '/')} className="hover:text-white transition-colors">
          Home
        </a>
        <ChevronRight className="w-3.5 h-3.5 text-[#B8B4BC]/50" />
        <a
          href="/categories"
          onClick={(e) => handleLinkClick(e, '/categories')}
          className="hover:text-white transition-colors"
        >
          {mode === 'genre' ? 'Genres' : 'Collections'}
        </a>
        <ChevronRight className="w-3.5 h-3.5 text-[#B8B4BC]/50" />
        <span className="text-[#F04478] font-semibold">
          {mode === 'genre' ? `${genreProfile.name} Movies` : collectionDef.title}
        </span>
      </nav>

      <header className="cine-card-glass rounded-2xl p-5 sm:p-8 flex flex-col gap-4">
        <div className="flex items-center justify-between gap-4 flex-wrap">
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-[#F04478]">
            <Compass className="w-4 h-4 text-[#E50935]" />
            <span>{mode === 'genre' ? `${genreProfile.name} Catalog` : 'Curated Collection'}</span>
          </div>
          <a
            href="/movies"
            onClick={(e) => handleLinkClick(e, '/movies')}
            className="inline-flex items-center gap-1.5 text-xs text-white hover:text-[#F04478] font-semibold"
          >
            <ArrowLeft className="w-3.5 h-3.5 text-[#E50935]" />
            <span>All Movies</span>
          </a>
        </div>

        <h1 className="cine-section-heading text-3xl sm:text-5xl text-white text-balance">
          {title}
        </h1>

        <p className="text-sm sm:text-base text-[#B8B4BC] max-w-3xl leading-relaxed">
          {intro}
        </p>

        {mode === 'collection' && (
          <p className="text-xs text-[#B8B4BC]/85 max-w-3xl leading-relaxed border-t border-white/10 pt-3">
            {collectionDef.legalNote}
          </p>
        )}

        <div className="flex items-center gap-3 text-xs text-[#B8B4BC] pt-1 flex-wrap">
          <span className="text-white font-semibold">{matchingTitles.length} published {matchingTitles.length === 1 ? 'title' : 'titles'}</span>
          <span aria-hidden="true">·</span>
          <a
            href="/collections/free-movies"
            onClick={(e) => handleLinkClick(e, '/collections/free-movies')}
            className="text-[#B8B4BC] hover:text-white underline underline-offset-4 decoration-[#E50935]/60"
          >
            Free &amp; Authorized Movies
          </a>
          <span aria-hidden="true">·</span>
          <a
            href="/collections/public-domain-classics"
            onClick={(e) => handleLinkClick(e, '/collections/public-domain-classics')}
            className="text-[#B8B4BC] hover:text-white underline underline-offset-4 decoration-[#E50935]/60"
          >
            Classic Cinema
          </a>
          <span aria-hidden="true">·</span>
          <a
            href="/collections/latest-releases"
            onClick={(e) => handleLinkClick(e, '/collections/latest-releases')}
            className="text-[#B8B4BC] hover:text-white underline underline-offset-4 decoration-[#E50935]/60"
          >
            Latest Releases
          </a>
        </div>
      </header>

      {matchingTitles.length === 0 ? (
        <section className="cine-card-glass py-16 px-6 rounded-3xl text-center flex flex-col items-center gap-4">
          <Sparkles className="w-10 h-10 text-[#E50935]" />
          <h2 className="cine-section-heading text-2xl sm:text-3xl text-white">
            No {mode === 'genre' ? genreProfile.name : ''} Titles Published Yet
          </h2>
          <p className="text-sm text-[#B8B4BC] max-w-md">
            New titles are added to the CINEVERSE catalog as administrators publish them. Explore other genres or browse all movies below.
          </p>
          <div className="flex items-center gap-3 flex-wrap justify-center pt-2">
            <a
              href="/movies"
              onClick={(e) => handleLinkClick(e, '/movies')}
              className="cine-btn-primary px-5 py-3 rounded-xl text-xs font-bold uppercase tracking-wider flex items-center gap-2 min-h-[44px]"
            >
              <Film className="w-4 h-4" />
              <span>Browse All Movies</span>
            </a>
            <a
              href="/tv-series"
              onClick={(e) => handleLinkClick(e, '/tv-series')}
              className="cine-btn-secondary px-5 py-3 rounded-xl text-xs font-semibold flex items-center gap-2 min-h-[44px]"
            >
              <Tv className="w-4 h-4 text-[#E50935]" />
              <span>Browse TV Series</span>
            </a>
          </div>
        </section>
      ) : (
        <section aria-label={`${title} titles`} className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 2xl:grid-cols-7 gap-3.5 sm:gap-5 lg:gap-6">
          {matchingTitles.map(movie => (
            <MovieCard
              key={movie.id}
              movie={movie}
              fluid
              onSelect={onSelectMovie}
              onPlay={onPlayMovie}
            />
          ))}
        </section>
      )}

      <section className="cine-card-glass rounded-2xl p-5 sm:p-6 flex flex-col gap-4">
        <h2 className="cine-section-heading text-xl sm:text-2xl text-white">
          Explore Related Genres
        </h2>
        <div className="flex items-center gap-2.5 flex-wrap">
          {relatedGenres.map(g => (
            <a
              key={g}
              href={getGenrePath(g)}
              onClick={(e) => handleLinkClick(e, getGenrePath(g))}
              className="cine-btn-secondary px-4 py-2.5 rounded-xl text-xs font-semibold min-h-[40px] inline-flex items-center"
            >
              {g} Movies
            </a>
          ))}
          <a
            href="/categories"
            onClick={(e) => handleLinkClick(e, '/categories')}
            className="cine-btn-primary px-4 py-2.5 rounded-xl text-xs font-bold uppercase tracking-wider min-h-[40px] inline-flex items-center"
          >
            View All Genres
          </a>
        </div>
      </section>
    </div>
  );
};
