import React, { useState, useEffect, useMemo } from 'react';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ThemeProvider } from './context/ThemeContext';
import { useFirestoreData } from './hooks/useFirestoreData';
import { MovieItem } from './types/movie';
import { Navbar } from './components/Navbar';
import { HeroBanner } from './components/HeroBanner';
import { MovieDetailsModal } from './components/MovieDetailsModal';
import { VideoPlayerModal } from './components/VideoPlayerModal';
import { AuthModal } from './components/AuthModal';
import { WatchlistView } from './components/WatchlistView';
import { ProfileView } from './components/ProfileView';
import { SearchView } from './components/SearchView';
import { CategoriesView } from './components/CategoriesView';
import { MoviesView } from './components/MoviesView';
import { TvSeriesView } from './components/TvSeriesView';
import { DiscoverySections } from './components/DiscoverySections';
import { Footer } from './components/Footer';
import { AdminDashboard } from './components/admin/AdminDashboard';
import { MovieCard } from './components/MovieCard';
import { isPublishedContent } from './services/searchService';
import {
  WelcomeNoticeModal,
  hasDismissedWelcomeNotice,
  markWelcomeNoticeDismissed
} from './components/WelcomeNoticeModal';
import { PrivacyPolicyView } from './components/PrivacyPolicyView';
import { TermsOfServiceView } from './components/TermsOfServiceView';
import { GenreCollectionView } from './components/GenreCollectionView';
import { MovieDetailPage } from './components/MovieDetailPage';
import { AboutView } from './components/AboutView';
import { ContactView } from './components/ContactView';
import { SurpriseMeWidget } from './components/SurpriseMeWidget';
import { AnnouncementBar } from './components/AnnouncementBar';
import { SubscriptionView } from './components/SubscriptionView';
import {
  COLLECTION_DEFINITIONS,
  GENRE_SEO_PROFILES,
  getMovieCanonicalPath,
  getMovieSlug,
  resolveGenreProfile,
  slugifyText
} from './data/seoKeywords';
import {
  applySeoHead,
  buildBreadcrumbSchema,
  buildMovieSchemas
} from './services/seoService';

type RouteState =
  | { kind: 'home' }
  | { kind: 'movies' }
  | { kind: 'tv' }
  | { kind: 'trending' }
  | { kind: 'categories' }
  | { kind: 'genre'; slug: string }
  | { kind: 'collection'; slug: string }
  | { kind: 'movie'; slugOrId: string }
  | { kind: 'search'; q?: string }
  | { kind: 'watchlist' }
  | { kind: 'subscription' }
  | { kind: 'profile' }
  | { kind: 'about' }
  | { kind: 'contact' }
  | { kind: 'privacy-policy' }
  | { kind: 'terms' }
  | { kind: 'admin' }
  | { kind: 'not-found'; path: string };

function normalizePathname(rawPath?: string): string {
  const input =
    rawPath !== undefined
      ? rawPath.split('?')[0].split('#')[0]
      : typeof window !== 'undefined'
        ? window.location.pathname
        : '/';
  return input.replace(/\/+$/, '') || '/';
}

function parseRouteFromLocation(): RouteState {
  const pathname = normalizePathname();
  const search = typeof window !== 'undefined' ? window.location.search : '';
  const params = new URLSearchParams(search);

  if (pathname === '/') return { kind: 'home' };
  if (pathname === '/movies') return { kind: 'movies' };
  if (pathname === '/tv-series') return { kind: 'tv' };
  if (pathname === '/trending') return { kind: 'trending' };
  if (pathname === '/categories' || pathname === '/genres') return { kind: 'categories' };
  if (pathname === '/about') return { kind: 'about' };
  if (pathname === '/contact') return { kind: 'contact' };
  if (pathname === '/privacy-policy') return { kind: 'privacy-policy' };
  if (pathname === '/terms') return { kind: 'terms' };
  if (pathname === '/watchlist') return { kind: 'watchlist' };
  if (pathname === '/subscription') return { kind: 'subscription' };
  if (pathname === '/profile') return { kind: 'profile' };
  if (pathname === '/admin') return { kind: 'admin' };
  if (pathname === '/search') {
    return { kind: 'search', q: params.get('q') || '' };
  }

  if (pathname.startsWith('/genre/')) {
    const slug = decodeURIComponent(pathname.slice('/genre/'.length));
    if (slug) return { kind: 'genre', slug: slugifyText(slug) || slug };
  }

  if (pathname.startsWith('/collections/')) {
    const slug = decodeURIComponent(pathname.slice('/collections/'.length));
    if (slug && COLLECTION_DEFINITIONS[slug]) {
      return { kind: 'collection', slug };
    }
    return { kind: 'not-found', path: pathname };
  }

  if (pathname.startsWith('/movie/')) {
    const slugOrId = decodeURIComponent(pathname.slice('/movie/'.length));
    if (slugOrId) return { kind: 'movie', slugOrId };
  }

  return { kind: 'not-found', path: pathname };
}

function routeToNavTab(route: RouteState): string {
  switch (route.kind) {
    case 'home':
    case 'movies':
    case 'tv':
    case 'trending':
    case 'categories':
    case 'search':
    case 'watchlist':
    case 'subscription':
    case 'profile':
    case 'admin':
    case 'privacy-policy':
    case 'terms':
      return route.kind;
    case 'genre':
    case 'collection':
      return 'categories';
    default:
      return '';
  }
}

function tabToPath(tab: string): string {
  switch (tab) {
    case 'home':
      return '/';
    case 'movies':
      return '/movies';
    case 'tv':
      return '/tv-series';
    case 'trending':
      return '/trending';
    case 'categories':
      return '/categories';
    case 'search':
      return '/search';
    case 'watchlist':
      return '/watchlist';
    case 'subscription':
      return '/subscription';
    case 'profile':
      return '/profile';
    case 'privacy-policy':
      return '/privacy-policy';
    case 'terms':
      return '/terms';
    case 'admin':
      return '/admin';
    default:
      return '/';
  }
}

function MainAppContent() {
  const [route, setRoute] = useState<RouteState>(() => parseRouteFromLocation());
  const [modalMovie, setModalMovie] = useState<MovieItem | null>(null);
  const [playingState, setPlayingState] = useState<{
    movie: MovieItem;
    seasonIdx?: number;
    episodeIdx?: number;
  } | null>(null);

  const [isWelcomeNoticeOpen, setIsWelcomeNoticeOpen] = useState<boolean>(() => {
    const initial = parseRouteFromLocation();
    return initial.kind === 'home' ? !hasDismissedWelcomeNotice() : false;
  });

  // Search & discovery state
  const [searchQuery, setSearchQuery] = useState<string>(() => {
    const initial = parseRouteFromLocation();
    return initial.kind === 'search' ? initial.q || '' : '';
  });
  const [searchGenre, setSearchGenre] = useState<string>('All');
  const [searchLanguage, setSearchLanguage] = useState<string>('All');

  const { movies, isLoading } = useFirestoreData();
  const { watchProgress } = useAuth();

  const publishedMovies = useMemo(
    () => movies.filter(isPublishedContent),
    [movies]
  );

  const navigateToPath = (rawPath: string, replace = false) => {
    const targetPath = rawPath.startsWith('/') ? rawPath : `/${rawPath}`;
    try {
      const currentFull = `${window.location.pathname}${window.location.search}`;
      if (currentFull !== targetPath) {
        if (replace) {
          window.history.replaceState({}, '', targetPath);
        } else {
          window.history.pushState({}, '', targetPath);
        }
      }
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch {
      // Ignore history/scroll restrictions in sandboxed environments
    }

    const nextRoute = parseRouteFromLocation();
    setRoute(nextRoute);
    if (nextRoute.kind === 'search' && nextRoute.q !== undefined) {
      setSearchQuery(nextRoute.q);
    }
  };

  const setCurrentTab = (nextTab: string) => {
    navigateToPath(tabToPath(nextTab));
  };

  useEffect(() => {
    const handlePopState = () => {
      const next = parseRouteFromLocation();
      setRoute(next);
      if (next.kind === 'search' && next.q !== undefined) {
        setSearchQuery(next.q);
      }
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  // Canonicalize legacy ?title=<movieId> URLs to clean /movie/<slug> pages
  useEffect(() => {
    if (isLoading || publishedMovies.length === 0) return;
    const params = new URLSearchParams(window.location.search);
    const legacyTitleId = params.get('title');
    if (legacyTitleId) {
      const match = publishedMovies.find(
        m => m.id === legacyTitleId || m.slug === legacyTitleId || getMovieSlug(m) === legacyTitleId
      );
      if (match) {
        navigateToPath(getMovieCanonicalPath(match), true);
      }
    }
  }, [isLoading, publishedMovies]);

  // Resolve current movie on /movie/:slugOrId
  const activeDetailMovie = useMemo(() => {
    if (route.kind !== 'movie') return null;
    const needle = route.slugOrId.toLowerCase();
    return (
      publishedMovies.find(
        m =>
          getMovieSlug(m).toLowerCase() === needle ||
          m.id.toLowerCase() === needle ||
          (m.slug && m.slug.toLowerCase() === needle)
      ) || null
    );
  }, [route, publishedMovies]);

  // If /movie/:id was opened using raw Firestore ID, canonicalize to /movie/:slug
  useEffect(() => {
    if (route.kind === 'movie' && activeDetailMovie) {
      const canonical = getMovieCanonicalPath(activeDetailMovie);
      const current = normalizePathname();
      if (current !== canonical) {
        try {
          window.history.replaceState({}, '', canonical);
        } catch {
          // Ignore sandboxed history errors
        }
      }
    }
  }, [route, activeDetailMovie]);

  // Apply complete dynamic SEO head metadata & JSON-LD structured data per route
  useEffect(() => {
    if (route.kind === 'home') {
      applySeoHead({
        title: 'CINEVERSE — Free & Authorized Movies and TV Series Discovery',
        description:
          'Discover free and authorized movies, public-domain classics, and TV series on CINEVERSE. Explore genres, cast credits, trailers, and verified watch links.',
        canonicalPath: '/',
        robots: 'index, follow',
        keywords:
          'free movies online, watch movies online free legally, public domain movies, free classic movies, action movies, sci-fi movies, documentary movies'
      });
      return;
    }

    if (route.kind === 'movies') {
      applySeoHead({
        title: 'Free & Authorized Movies Catalog — Browse Online | CINEVERSE',
        description:
          'Browse published feature films on CINEVERSE by genre, language, and release year with synopses, trailers, and direct or TeraBox watch links.',
        canonicalPath: '/movies',
        robots: 'index, follow',
        keywords: 'free movies online, watch movies online free legally, movie catalog, feature films',
        structuredData: [
          buildBreadcrumbSchema([
            { name: 'Home', path: '/' },
            { name: 'Movies', path: '/movies' }
          ])
        ]
      });
      return;
    }

    if (route.kind === 'tv') {
      applySeoHead({
        title: 'TV Series & Episodic Catalog — Seasons & Guides | CINEVERSE',
        description:
          'Explore multi-season TV series on CINEVERSE with complete episode synopses, cast credits, trailers, and verified watch options.',
        canonicalPath: '/tv-series',
        robots: 'index, follow',
        structuredData: [
          buildBreadcrumbSchema([
            { name: 'Home', path: '/' },
            { name: 'TV Series', path: '/tv-series' }
          ])
        ]
      });
      return;
    }

    if (route.kind === 'trending') {
      applySeoHead({
        title: 'Trending Movies & Featured Releases — CINEVERSE',
        description:
          'Browse featured and trending movies and TV series currently highlighted in the CINEVERSE catalog.',
        canonicalPath: '/trending',
        robots: 'index, follow',
        structuredData: [
          buildBreadcrumbSchema([
            { name: 'Home', path: '/' },
            { name: 'Trending', path: '/trending' }
          ])
        ]
      });
      return;
    }

    if (route.kind === 'categories') {
      applySeoHead({
        title: 'Movie Genres & Categories — Action, Horror, Sci-Fi & More | CINEVERSE',
        description:
          'Explore curated movie and TV genres on CINEVERSE including Action, Sci-Fi, Thriller, Horror, Comedy, Romance, Adventure, and Documentary.',
        canonicalPath: '/categories',
        robots: 'index, follow',
        structuredData: [
          buildBreadcrumbSchema([
            { name: 'Home', path: '/' },
            { name: 'Categories', path: '/categories' }
          ])
        ]
      });
      return;
    }

    if (route.kind === 'genre') {
      const profile = resolveGenreProfile(route.slug);
      const isKnown = Boolean(GENRE_SEO_PROFILES[profile.slug]);
      const hasMatches = publishedMovies.some(m =>
        (m.genres || []).some(g => slugifyText(g) === profile.slug)
      );
      applySeoHead({
        title: `${profile.name} Movies — Discover ${profile.name} Titles | CINEVERSE`,
        description: profile.metaDescription,
        canonicalPath: `/genre/${profile.slug}`,
        robots: isKnown || hasMatches ? 'index, follow' : 'noindex, follow',
        keywords: `${profile.name.toLowerCase()} movies, watch ${profile.name.toLowerCase()} films online, CINEVERSE ${profile.name.toLowerCase()}`,
        structuredData: [
          buildBreadcrumbSchema([
            { name: 'Home', path: '/' },
            { name: 'Categories', path: '/categories' },
            { name: `${profile.name} Movies`, path: `/genre/${profile.slug}` }
          ])
        ]
      });
      return;
    }

    if (route.kind === 'collection') {
      const col = COLLECTION_DEFINITIONS[route.slug];
      if (col) {
        applySeoHead({
          title: col.seoTitle,
          description: col.metaDescription,
          canonicalPath: `/collections/${col.slug}`,
          robots: 'index, follow',
          structuredData: [
            buildBreadcrumbSchema([
              { name: 'Home', path: '/' },
              { name: col.title, path: `/collections/${col.slug}` }
            ])
          ]
        });
      }
      return;
    }

    if (route.kind === 'movie') {
      if (activeDetailMovie) {
        const yearPart = activeDetailMovie.releaseYear ? ` (${activeDetailMovie.releaseYear})` : '';
        const mediaLabel = activeDetailMovie.type === 'tv' ? 'TV Series' : 'Movie';
        const canonical = getMovieCanonicalPath(activeDetailMovie);
        const breadcrumb = buildBreadcrumbSchema([
          { name: 'Home', path: '/' },
          {
            name: activeDetailMovie.type === 'tv' ? 'TV Series' : 'Movies',
            path: activeDetailMovie.type === 'tv' ? '/tv-series' : '/movies'
          },
          { name: activeDetailMovie.title, path: canonical }
        ]);
        applySeoHead({
          title: `${activeDetailMovie.title}${yearPart} — ${mediaLabel} Details & Watch Links | CINEVERSE`,
          description:
            activeDetailMovie.synopsis?.trim() ||
            `Explore ${activeDetailMovie.title}${yearPart} on CINEVERSE including cast credits, genres, trailers, and viewing options.`,
          canonicalPath: canonical,
          robots: 'index, follow',
          ogType: activeDetailMovie.type === 'tv' ? 'video.tv_show' : 'video.movie',
          image: activeDetailMovie.posterUrl || activeDetailMovie.backdropUrl,
          keywords: [
            activeDetailMovie.title,
            ...(activeDetailMovie.genres || []),
            activeDetailMovie.language || 'English',
            mediaLabel
          ].join(', '),
          structuredData: [breadcrumb, ...buildMovieSchemas(activeDetailMovie)]
        });
      } else if (!isLoading) {
        applySeoHead({
          title: 'Title Not Found — CINEVERSE',
          description: 'The requested movie or TV series could not be found in the CINEVERSE catalog.',
          canonicalPath: `/movie/${route.slugOrId}`,
          robots: 'noindex, nofollow'
        });
      }
      return;
    }

    if (route.kind === 'about') {
      applySeoHead({
        title: 'About CINEVERSE — Free & Authorized Movie Discovery Platform',
        description:
          'Learn how CINEVERSE helps viewers discover free and authorized movies, classic cinema, trailers, and external watch links.',
        canonicalPath: '/about',
        robots: 'index, follow',
        structuredData: [
          buildBreadcrumbSchema([
            { name: 'Home', path: '/' },
            { name: 'About Us', path: '/about' }
          ])
        ]
      });
      return;
    }

    if (route.kind === 'contact') {
      applySeoHead({
        title: 'Contact Us — CINEVERSE Support & Inquiries',
        description:
          'Contact the CINEVERSE site administrator for catalog updates, external link feedback, copyright notices, or privacy inquiries.',
        canonicalPath: '/contact',
        robots: 'index, follow',
        structuredData: [
          buildBreadcrumbSchema([
            { name: 'Home', path: '/' },
            { name: 'Contact Us', path: '/contact' }
          ])
        ]
      });
      return;
    }

    if (route.kind === 'privacy-policy') {
      applySeoHead({
        title: 'Privacy Policy — CINEVERSE',
        description:
          'Read how CINEVERSE handles Google Sign-In, Firebase Authentication, Cloud Firestore data, Cloudinary poster assets, and third-party TeraBox links.',
        canonicalPath: '/privacy-policy',
        robots: 'index, follow',
        structuredData: [
          buildBreadcrumbSchema([
            { name: 'Home', path: '/' },
            { name: 'Privacy Policy', path: '/privacy-policy' }
          ])
        ]
      });
      return;
    }

    if (route.kind === 'terms') {
      applySeoHead({
        title: 'Terms of Service — CINEVERSE',
        description:
          'Review CINEVERSE Terms of Service covering catalog access, user accounts, Google Sign-In, third-party TeraBox links, and service limitations.',
        canonicalPath: '/terms',
        robots: 'index, follow',
        structuredData: [
          buildBreadcrumbSchema([
            { name: 'Home', path: '/' },
            { name: 'Terms of Service', path: '/terms' }
          ])
        ]
      });
      return;
    }

    if (route.kind === 'search') {
      applySeoHead({
        title: searchQuery
          ? `Search: ${searchQuery} — CINEVERSE`
          : 'Search Movies & TV Series — CINEVERSE',
        description: 'Search movies, TV series, actors, directors, and genres across the CINEVERSE catalog.',
        canonicalPath: '/search',
        robots: 'noindex, follow'
      });
      return;
    }

    if (route.kind === 'subscription') {
      applySeoHead({
        title: 'Subscriptions & Plans — CINEVERSE',
        description:
          'Explore CINEVERSE membership tiers and features preview.',
        canonicalPath: '/subscription',
        robots: 'index, follow',
        structuredData: [
          buildBreadcrumbSchema([
            { name: 'Home', path: '/' },
            { name: 'Subscription', path: '/subscription' }
          ])
        ]
      });
      return;
    }

    if (route.kind === 'watchlist' || route.kind === 'profile' || route.kind === 'admin') {
      applySeoHead({
        title: `${route.kind.charAt(0).toUpperCase() + route.kind.slice(1)} — CINEVERSE`,
        description: 'User account and catalog management area on CINEVERSE.',
        canonicalPath: `/${route.kind}`,
        robots: 'noindex, nofollow'
      });
      return;
    }

    applySeoHead({
      title: 'Page Not Found — CINEVERSE',
      description: 'The requested page could not be found on CINEVERSE.',
      canonicalPath: '/',
      robots: 'noindex, nofollow'
    });
  }, [route, activeDetailMovie, isLoading, publishedMovies, searchQuery]);

  const handleCloseWelcomeNotice = () => {
    markWelcomeNoticeDismissed();
    setIsWelcomeNoticeOpen(false);
  };

  const handleOpenMoviePage = (movie: MovieItem) => {
    setModalMovie(null);
    navigateToPath(getMovieCanonicalPath(movie));
  };

  const handleStartPlay = (movie: MovieItem, seasonIdx = 0, episodeIdx = 0) => {
    setPlayingState({ movie, seasonIdx, episodeIdx });
  };

  if (route.kind === 'admin') {
    return <AdminDashboard onExitAdmin={() => navigateToPath('/')} />;
  }

  const heroMovie =
    publishedMovies.find(m => m.heroFeatured) ||
    publishedMovies[0] ||
    movies[0];

  const continueWatchingMovies = publishedMovies.filter(m => watchProgress[m.id]);
  const trendingMovies = publishedMovies.filter(m => m.trending);
  const currentTab = routeToNavTab(route);

  return (
    <div className="min-h-screen bg-transparent text-white flex flex-col selection:bg-[#E50935] selection:text-white">
      <AnnouncementBar />
      <Navbar
        currentTab={currentTab}
        setCurrentTab={setCurrentTab}
        onSearchClick={() => {
          setSearchQuery('');
          setSearchGenre('All');
          setSearchLanguage('All');
          navigateToPath('/search');
        }}
        movies={movies}
        onSelectMovie={handleOpenMoviePage}
        onSearchSubmit={(q) => {
          setSearchQuery(q);
          setSearchGenre('All');
          setSearchLanguage('All');
          navigateToPath(q.trim() ? `/search?q=${encodeURIComponent(q.trim())}` : '/search');
        }}
      />

      <main className="flex-1">
        {route.kind === 'home' && (
          <div className="flex flex-col gap-2 pb-12">
            <HeroBanner
              movie={heroMovie}
              movies={publishedMovies.length > 0 ? publishedMovies : movies}
              onPlay={(m) => handleStartPlay(m)}
              onDetails={handleOpenMoviePage}
            />

            <div className="mt-2 sm:mt-4">
              <DiscoverySections
                movies={movies}
                continueWatchingMovies={continueWatchingMovies}
                onSelect={handleOpenMoviePage}
                onPlay={(m) => handleStartPlay(m)}
                onFilterByGenre={(genre) => {
                  navigateToPath(`/genre/${slugifyText(genre)}`);
                }}
                onFilterByLanguage={(lang) => {
                  setSearchLanguage(lang);
                  setSearchGenre('All');
                  setSearchQuery('');
                  navigateToPath('/search');
                }}
                onNavigatePath={(path) => navigateToPath(path)}
              />
            </div>
          </div>
        )}

        {route.kind === 'movies' && (
          <MoviesView
            movies={movies}
            onSelect={handleOpenMoviePage}
            onPlay={(m) => handleStartPlay(m)}
          />
        )}

        {route.kind === 'tv' && (
          <TvSeriesView
            movies={movies}
            onSelect={handleOpenMoviePage}
            onPlay={(m) => handleStartPlay(m)}
          />
        )}

        {route.kind === 'trending' && (
          <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 sm:py-12 flex flex-col gap-7 sm:gap-8">
            <div className="flex flex-col gap-2">
              <div className="flex items-center gap-3">
                <div className="w-1.5 h-8 rounded-full bg-[#E50935]" />
                <h1 className="cine-section-heading text-3xl sm:text-5xl text-white">
                  Trending Worldwide
                </h1>
              </div>
              <p className="text-xs sm:text-sm text-[#B8B4BC]">
                Most popular featured movies and TV series across CINEVERSE
              </p>
            </div>
            {isLoading && trendingMovies.length === 0 ? (
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3.5 sm:gap-5 lg:gap-6">
                {Array.from({ length: 10 }).map((_, idx) => (
                  <div key={idx} className="cine-skeleton aspect-[2/3] w-full rounded-2xl border border-white/10" />
                ))}
              </div>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3.5 sm:gap-5 lg:gap-6">
                {trendingMovies.map(movie => (
                  <div key={movie.id} className="min-w-0">
                    <MovieCard
                      movie={movie}
                      fluid
                      onSelect={handleOpenMoviePage}
                      onPlay={(m) => handleStartPlay(m)}
                    />
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {route.kind === 'categories' && (
          <CategoriesView
            movies={movies}
            onSelect={handleOpenMoviePage}
            onPlay={(m) => handleStartPlay(m)}
            onNavigatePath={(path) => navigateToPath(path)}
          />
        )}

        {route.kind === 'genre' && (
          <GenreCollectionView
            mode="genre"
            slug={route.slug}
            movies={movies}
            onSelectMovie={handleOpenMoviePage}
            onPlayMovie={(m) => handleStartPlay(m)}
            onNavigatePath={(path) => navigateToPath(path)}
          />
        )}

        {route.kind === 'collection' && (
          <GenreCollectionView
            mode="collection"
            slug={route.slug}
            movies={movies}
            onSelectMovie={handleOpenMoviePage}
            onPlayMovie={(m) => handleStartPlay(m)}
            onNavigatePath={(path) => navigateToPath(path)}
          />
        )}

        {route.kind === 'movie' && (
          isLoading && !activeDetailMovie ? (
            <div className="max-w-6xl mx-auto px-4 sm:px-6 py-12 flex flex-col gap-8">
              <div className="cine-skeleton h-5 w-48 rounded-lg" />
              <div className="grid grid-cols-1 md:grid-cols-12 gap-8">
                <div className="md:col-span-4 lg:col-span-3 aspect-[2/3] rounded-2xl cine-skeleton border border-white/10" />
                <div className="md:col-span-8 lg:col-span-9 flex flex-col gap-4">
                  <div className="cine-skeleton h-5 w-40 rounded-lg" />
                  <div className="cine-skeleton h-14 w-3/4 rounded-xl" />
                  <div className="cine-skeleton h-24 w-full max-w-2xl rounded-xl" />
                  <div className="flex gap-3 pt-2">
                    <div className="cine-skeleton h-12 w-36 rounded-xl" />
                    <div className="cine-skeleton h-12 w-36 rounded-xl" />
                  </div>
                </div>
              </div>
            </div>
          ) : (
            <MovieDetailPage
              movie={activeDetailMovie}
              allMovies={movies}
              onSelectMovie={handleOpenMoviePage}
              onPlay={(m, sIdx, eIdx) => handleStartPlay(m, sIdx, eIdx)}
              onNavigatePath={(path) => navigateToPath(path)}
            />
          )
        )}

        {route.kind === 'search' && (
          <SearchView
            movies={movies}
            initialQuery={searchQuery}
            initialGenre={searchGenre}
            initialLanguage={searchLanguage}
            onSelect={handleOpenMoviePage}
            onPlay={(m) => handleStartPlay(m)}
          />
        )}

        {route.kind === 'watchlist' && (
          <WatchlistView
            movies={movies}
            onSelect={handleOpenMoviePage}
            onPlay={(m) => handleStartPlay(m)}
          />
        )}

        {route.kind === 'subscription' && (
          <SubscriptionView onBackHome={() => navigateToPath('/')} />
        )}

        {route.kind === 'profile' && <ProfileView />}

        {route.kind === 'about' && (
          <AboutView
            onBackHome={() => navigateToPath('/')}
            onNavigatePath={(path) => navigateToPath(path)}
          />
        )}

        {route.kind === 'contact' && (
          <ContactView
            onBackHome={() => navigateToPath('/')}
            onNavigatePath={(path) => navigateToPath(path)}
          />
        )}

        {route.kind === 'privacy-policy' && (
          <PrivacyPolicyView
            onBackHome={() => navigateToPath('/')}
            onOpenTeraBoxNotice={() => setIsWelcomeNoticeOpen(true)}
          />
        )}

        {route.kind === 'terms' && (
          <TermsOfServiceView
            onBackHome={() => navigateToPath('/')}
            onOpenPrivacyPolicy={() => navigateToPath('/privacy-policy')}
          />
        )}

        {route.kind === 'not-found' && (
          <div className="max-w-3xl mx-auto px-4 sm:px-6 py-24 text-center flex flex-col items-center gap-5">
            <h1 className="text-3xl sm:text-5xl font-extrabold text-white tracking-tight">
              Page Not Found (404)
            </h1>
            <p className="text-sm text-[#B8B4BC] max-w-md leading-relaxed">
              The page <span className="font-mono text-[#F04478]">{route.path}</span> does not exist on CINEVERSE. Explore our movies, TV series, and genre hubs below.
            </p>
            <div className="flex items-center gap-3 flex-wrap justify-center pt-2">
              <a
                href="/"
                onClick={(e) => { e.preventDefault(); navigateToPath('/'); }}
                className="cine-btn-primary px-5 py-3 rounded-xl text-xs font-bold min-h-[44px] inline-flex items-center"
              >
                Back to Home
              </a>
              <a
                href="/movies"
                onClick={(e) => { e.preventDefault(); navigateToPath('/movies'); }}
                className="cine-btn-secondary px-5 py-3 rounded-xl text-xs font-semibold min-h-[44px] inline-flex items-center"
              >
                Browse Movies
              </a>
              <a
                href="/categories"
                onClick={(e) => { e.preventDefault(); navigateToPath('/categories'); }}
                className="cine-btn-secondary px-5 py-3 rounded-xl text-xs font-semibold min-h-[44px] inline-flex items-center"
              >
                Browse Genres
              </a>
            </div>
          </div>
        )}
      </main>

      {modalMovie && (
        <MovieDetailsModal
          movie={modalMovie}
          onClose={() => setModalMovie(null)}
          onPlay={(m, sIdx, eIdx) => handleStartPlay(m, sIdx, eIdx)}
        />
      )}

      {playingState && (
        <VideoPlayerModal
          movie={playingState.movie}
          initialSeasonIdx={playingState.seasonIdx}
          initialEpisodeIdx={playingState.episodeIdx}
          onClose={() => setPlayingState(null)}
        />
      )}

      <AuthModal />

      <WelcomeNoticeModal
        isOpen={isWelcomeNoticeOpen}
        onClose={handleCloseWelcomeNotice}
      />

      <SurpriseMeWidget
        movies={movies}
        onDetails={(m) => setModalMovie(m)}
        onPlay={(m) => handleStartPlay(m)}
      />

      <Footer
        onOpenAdmin={() => navigateToPath('/admin')}
        onOpenWelcomeNotice={() => setIsWelcomeNoticeOpen(true)}
        onOpenPrivacyPolicy={() => navigateToPath('/privacy-policy')}
        onOpenTerms={() => navigateToPath('/terms')}
        onNavigatePath={(path) => navigateToPath(path)}
      />
    </div>
  );
}

export default function App() {
  return (
    <ThemeProvider>
      <AuthProvider>
        <MainAppContent />
      </AuthProvider>
    </ThemeProvider>
  );
}
