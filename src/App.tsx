import React, { useState } from 'react';
import { AuthProvider, useAuth } from './context/AuthContext';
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

function isPrivacyPolicyPathname(): boolean {
  if (typeof window === 'undefined') return false;
  return window.location.pathname.replace(/\/+$/, '') === '/privacy-policy';
}

function MainAppContent() {
  const [currentTab, setCurrentTabState] = useState<string>(() =>
    isPrivacyPolicyPathname() ? 'privacy-policy' : 'home'
  );
  const [selectedMovie, setSelectedMovie] = useState<MovieItem | null>(null);
  const [playingState, setPlayingState] = useState<{
    movie: MovieItem;
    seasonIdx?: number;
    episodeIdx?: number;
  } | null>(null);
  const [isWelcomeNoticeOpen, setIsWelcomeNoticeOpen] = useState<boolean>(() =>
    isPrivacyPolicyPathname() ? false : !hasDismissedWelcomeNotice()
  );

  const setCurrentTab = (nextTab: string) => {
    setCurrentTabState(nextTab);
    try {
      const currentlyPrivacy = isPrivacyPolicyPathname();
      if (nextTab === 'privacy-policy' && !currentlyPrivacy) {
        window.history.pushState({}, '', '/privacy-policy');
      } else if (nextTab !== 'privacy-policy' && currentlyPrivacy) {
        window.history.pushState({}, '', '/');
      }
      if (nextTab === 'privacy-policy') {
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
    } catch {
      // Ignore history/scroll restrictions in sandboxed environments
    }
  };

  React.useEffect(() => {
    const handlePopState = () => {
      setCurrentTabState(isPrivacyPolicyPathname() ? 'privacy-policy' : 'home');
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  React.useEffect(() => {
    document.title =
      currentTab === 'privacy-policy'
        ? 'Privacy Policy — CINEVERSE'
        : 'CINEVERSE — Premium Movie & TV Streaming';
  }, [currentTab]);

  const handleCloseWelcomeNotice = () => {
    markWelcomeNoticeDismissed();
    setIsWelcomeNoticeOpen(false);
  };

  // Search & discovery routing state
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [searchGenre, setSearchGenre] = useState<string>('All');
  const [searchLanguage, setSearchLanguage] = useState<string>('All');

  const { movies, isLoading } = useFirestoreData();
  const { watchProgress } = useAuth();

  const publishedMovies = movies.filter(isPublishedContent);

  // Open ?title=<movieId> automatically if present in URL
  React.useEffect(() => {
    if (isLoading) return;
    const params = new URLSearchParams(window.location.search);
    const titleId = params.get('title');
    if (titleId && !selectedMovie && publishedMovies.length > 0) {
      const match = publishedMovies.find(m => m.id === titleId || m.slug === titleId);
      if (match) {
        setSelectedMovie(match);
      }
    }
  }, [isLoading, movies]);

  const handleOpenDetails = (movie: MovieItem) => {
    setSelectedMovie(movie);
    try {
      const url = new URL(window.location.href);
      url.searchParams.set('title', movie.id);
      window.history.replaceState({}, '', url.toString());
    } catch {
      // Ignore history restrictions in sandboxed environments
    }
  };

  const handleCloseDetails = () => {
    setSelectedMovie(null);
    try {
      const url = new URL(window.location.href);
      url.searchParams.delete('title');
      window.history.replaceState({}, '', url.toString());
    } catch {
      // Ignore history restrictions
    }
  };

  const handleStartPlay = (movie: MovieItem, seasonIdx = 0, episodeIdx = 0) => {
    setPlayingState({ movie, seasonIdx, episodeIdx });
  };

  // If in Admin Dashboard view, render full-screen Admin CMS
  if (currentTab === 'admin') {
    return <AdminDashboard onExitAdmin={() => setCurrentTab('home')} />;
  }

  const heroMovie = publishedMovies.find(m => m.heroFeatured) ||
                    publishedMovies[0] ||
                    movies[0];

  const continueWatchingMovies = publishedMovies.filter(m => watchProgress[m.id]);
  const trendingMovies = publishedMovies.filter(m => m.trending);

  return (
    <div className="min-h-screen bg-[#050509] text-slate-100 flex flex-col selection:bg-purple-600 selection:text-white">
      {/* Top Navbar with live multi-field search and instant suggestions */}
      <Navbar
        currentTab={currentTab}
        setCurrentTab={setCurrentTab}
        onSearchClick={() => {
          setSearchQuery('');
          setSearchGenre('All');
          setSearchLanguage('All');
          setCurrentTab('search');
        }}
        movies={movies}
        onSelectMovie={handleOpenDetails}
        onSearchSubmit={(q) => {
          setSearchQuery(q);
          setSearchGenre('All');
          setSearchLanguage('All');
          setCurrentTab('search');
        }}
      />

      {/* Main Content Router */}
      <main className="flex-1">
        {currentTab === 'home' && (
          <div className="flex flex-col gap-2 pb-12">
            <HeroBanner
              movie={heroMovie}
              onPlay={(m) => handleStartPlay(m)}
              onDetails={handleOpenDetails}
            />

            <div className="-mt-16">
              <DiscoverySections
                movies={movies}
                continueWatchingMovies={continueWatchingMovies}
                onSelect={handleOpenDetails}
                onPlay={(m) => handleStartPlay(m)}
                onFilterByGenre={(genre) => {
                  setSearchGenre(genre);
                  setSearchLanguage('All');
                  setSearchQuery('');
                  setCurrentTab('search');
                }}
                onFilterByLanguage={(lang) => {
                  setSearchLanguage(lang);
                  setSearchGenre('All');
                  setSearchQuery('');
                  setCurrentTab('search');
                }}
              />
            </div>
          </div>
        )}

        {currentTab === 'movies' && (
          <MoviesView movies={movies} onSelect={handleOpenDetails} onPlay={(m) => handleStartPlay(m)} />
        )}

        {currentTab === 'tv' && (
          <TvSeriesView movies={movies} onSelect={handleOpenDetails} onPlay={(m) => handleStartPlay(m)} />
        )}

        {currentTab === 'trending' && (
          <div className="max-w-7xl mx-auto px-6 py-12 flex flex-col gap-8">
            <div className="flex flex-col gap-2">
              <div className="flex items-center gap-3">
                <div className="w-1.5 h-7 rounded-full bg-gradient-to-b from-purple-500 to-blue-500" />
                <h1 className="text-3xl font-extrabold text-white tracking-tight">Trending Worldwide</h1>
              </div>
              <p className="text-sm text-slate-400">Most streamed content across all global territories</p>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-6">
              {trendingMovies.map(movie => (
                <div key={movie.id}>
                  <MovieCard movie={movie} onSelect={handleOpenDetails} onPlay={(m) => handleStartPlay(m)} />
                </div>
              ))}
            </div>
          </div>
        )}

        {currentTab === 'categories' && (
          <CategoriesView movies={movies} onSelect={handleOpenDetails} onPlay={(m) => handleStartPlay(m)} />
        )}

        {currentTab === 'search' && (
          <SearchView
            movies={movies}
            initialQuery={searchQuery}
            initialGenre={searchGenre}
            initialLanguage={searchLanguage}
            onSelect={handleOpenDetails}
            onPlay={(m) => handleStartPlay(m)}
          />
        )}

        {currentTab === 'watchlist' && (
          <WatchlistView movies={movies} onSelect={handleOpenDetails} onPlay={(m) => handleStartPlay(m)} />
        )}

        {currentTab === 'profile' && (
          <ProfileView />
        )}

        {currentTab === 'privacy-policy' && (
          <PrivacyPolicyView
            onBackHome={() => {
              setCurrentTab('home');
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            onOpenTeraBoxNotice={() => setIsWelcomeNoticeOpen(true)}
          />
        )}
      </main>

      {/* Modals */}
      {selectedMovie && (
        <MovieDetailsModal
          movie={selectedMovie}
          onClose={handleCloseDetails}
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

      {/* Footer */}
      <Footer
        onOpenAdmin={() => setCurrentTab('admin')}
        onOpenWelcomeNotice={() => setIsWelcomeNoticeOpen(true)}
        onOpenPrivacyPolicy={() => setCurrentTab('privacy-policy')}
      />
    </div>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <MainAppContent />
    </AuthProvider>
  );
}
