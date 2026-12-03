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
      // Surface older/classic releases and documentaries/mysteries/adventure entries accurately
      return [...published].sort((a, b) => (a.releaseYear || 9999) - (b.releaseYear || 9999));
    }

    // 'free-movies': all published catalog titles ordered by popularity & rating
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
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-10 flex flex-col gap-8">
      {/* Visible Breadcrumbs */}
      <nav aria-label="Breadcrumb" className="flex items-center gap-2 text-xs text-slate-400 flex-wrap">
        <a
          href="/"
          onClick={(e) => handleLinkClick(e, '/')}
          className="hover:text-white transition-colors"
        >
          Home
        </a>
        <ChevronRight className="w-3.5 h-3.5 text-slate-600" />
        <a
          href="/categories"
          onClick={(e) => handleLinkClick(e, '/categories')}
          className="hover:text-white transition-colors"
        >
          {mode === 'genre' ? 'Categories' : 'Collections'}
        </a>
        <ChevronRight className="w-3.5 h-3.5 text-slate-600" />
        <span className="text-pink-300 font-semibold">
          {mode === 'genre' ? `${genreProfile.name} Movies` : collectionDef.title}
        </span>
      </nav>

      {/* Editorial Header */}
      <header className="cine-card-glass rounded-3xl p-6 sm:p-8 flex flex-col gap-4">
        <div className="flex items-center justify-between gap-4 flex-wrap">
          <div className="flex items-center gap-2 text-xs font-semibold text-pink-300">
            <Compass className="w-4 h-4 text-[#ff2e88]" />
            <span>{mode === 'genre' ? `${genreProfile.name} Catalog` : 'Curated Collection'}</span>
          </div>
          <a
            href="/movies"
            onClick={(e) => handleLinkClick(e, '/movies')}
            className="inline-flex items-center gap-1.5 text-xs text-white/90 hover:text-pink-300 font-semibold"
          >
            <ArrowLeft className="w-3.5 h-3.5 text-pink-400" />
            <span>All Movies</span>
          </a>
        </div>

        <h1 className="text-2xl sm:text-4xl font-extrabold text-white tracking-tight text-balance">
          {title}
        </h1>

        <p className="text-sm sm:text-base text-slate-200 max-w-3xl leading-relaxed">
          {intro}
        </p>

        {mode === 'collection' && (
          <p className="text-xs text-slate-300 max-w-3xl leading-relaxed border-t border-red-500/15 pt-3">
            {collectionDef.legalNote}
          </p>
        )}

        <div className="flex items-center gap-3 text-xs text-slate-300 pt-1 flex-wrap">
          <span>{matchingTitles.length} published {matchingTitles.length === 1 ? 'title' : 'titles'}</span>
          <span aria-hidden="true">·</span>
          <a
            href="/collections/free-movies"
            onClick={(e) => handleLinkClick(e, '/collections/free-movies')}
            className="text-pink-300 hover:text-white underline underline-offset-4 decoration-[#e11d48]/50"
          >
            Free &amp; Authorized Movies
          </a>
          <span aria-hidden="true">·</span>
          <a
            href="/collections/public-domain-classics"
            onClick={(e) => handleLinkClick(e, '/collections/public-domain-classics')}
            className="text-pink-300 hover:text-white underline underline-offset-4 decoration-[#e11d48]/50"
          >
            Classic Cinema
          </a>
          <span aria-hidden="true">·</span>
          <a
            href="/collections/latest-releases"
            onClick={(e) => handleLinkClick(e, '/collections/latest-releases')}
            className="text-pink-300 hover:text-white underline underline-offset-4 decoration-[#e11d48]/50"
          >
            Latest Releases
          </a>
        </div>
      </header>

      {/* Catalog Grid */}
      {matchingTitles.length === 0 ? (
        <section className="cine-card-glass py-16 px-6 rounded-3xl text-center flex flex-col items-center gap-4">
          <Sparkles className="w-10 h-10 text-pink-400" />
          <h2 className="text-xl font-bold text-white">
            No {mode === 'genre' ? genreProfile.name : ''} titles published yet
          </h2>
          <p className="text-sm text-slate-300 max-w-md">
            New titles are added through the CINEVERSE catalog as administrators publish them. Explore other genres or browse the full catalog below.
          </p>
          <div className="flex items-center gap-3 flex-wrap justify-center pt-2">
            <a
              href="/movies"
              onClick={(e) => handleLinkClick(e, '/movies')}
              className="cine-btn-primary px-5 py-2.5 rounded-xl text-xs font-bold flex items-center gap-2"
            >
              <Film className="w-4 h-4" />
              <span>Browse All Movies</span>
            </a>
            <a
              href="/tv-series"
              onClick={(e) => handleLinkClick(e, '/tv-series')}
              className="px-5 py-2.5 rounded-xl bg-[#18070f] hover:bg-red-950/60 text-white text-xs font-semibold flex items-center gap-2 border border-red-500/25 hover:border-pink-500/50 transition-colors"
            >
              <Tv className="w-4 h-4" />
              <span>Browse TV Series</span>
            </a>
          </div>
        </section>
      ) : (
        <section aria-label={`${title} titles`} className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-5 sm:gap-6">
          {matchingTitles.map(movie => (
            <MovieCard
              key={movie.id}
              movie={movie}
              onSelect={onSelectMovie}
              onPlay={onPlayMovie}
            />
          ))}
        </section>
      )}

      {/* Related Genres Internal Linking Section */}
      <section className="cine-card-glass rounded-3xl p-6 flex flex-col gap-4">
        <h2 className="text-base sm:text-lg font-bold text-white">
          Explore Related Movie Genres
        </h2>
        <div className="flex items-center gap-2.5 flex-wrap">
          {relatedGenres.map(g => (
            <a
              key={g}
              href={getGenrePath(g)}
              onClick={(e) => handleLinkClick(e, getGenrePath(g))}
              className="px-4 py-2 rounded-xl bg-[#18070f] hover:bg-[#dc143c]/25 text-white border border-red-500/25 hover:border-pink-500/55 text-xs font-semibold transition-colors"
            >
              {g} Movies
            </a>
          ))}
          <a
            href="/categories"
            onClick={(e) => handleLinkClick(e, '/categories')}
            className="cine-btn-primary px-4 py-2 rounded-xl text-xs font-semibold"
          >
            View All Genres
          </a>
        </div>
      </section>
    </div>
  );
};
