import React, { Suspense, useState, useEffect, useMemo, useRef } from 'react';
import { AuthProvider, useAuth } from './context/AuthContext';
import { MembershipProvider, useMembership } from './context/MembershipContext';
import { ThemeProvider, useTheme } from './context/ThemeContext';
import { LightModeBackdrop } from './components/LightModeBackdrop';
import { useFirestoreData } from './hooks/useFirestoreData';
import { MovieItem } from './types/movie';
import { Navbar } from './components/Navbar';
import { MobileBottomNav } from './components/MobileBottomNav';
import { HeroBanner } from './components/HeroBanner';
import { HeroBannerMigrationState, HeroBannerRecord } from './types/heroBanner';
import {
  subscribeHeroBannerMigrationState,
  subscribeHeroBanners
} from './services/heroBannerService';
import { DiscoverySections } from './components/DiscoverySections';
import { Footer } from './components/Footer';
import type { AdminSectionId, ContentSubTabId } from './components/admin/AdminDashboard';
import { MovieCard } from './components/MovieCard';
import { isPublishedContent } from './services/searchService';
import { getActiveContinueWatchingEntries } from './services/watchProgressService';
import { AnnouncementBar } from './components/AnnouncementBar';
import { SupportWidget } from './components/SupportWidget';
import {
  COLLECTION_DEFINITIONS,
  getMovieCanonicalPath,
  getMovieSlug,
  slugifyText
} from './data/seoKeywords';
import {
  applySeoHead,
  computeRouteSeoMeta
} from './services/seoService';
import {
  NotificationPromptCard,
  LiveNotificationToast
} from './components/NotificationPromptCard';
import { CookieConsentBanner } from './components/CookieConsentBanner';
import {
  attachForegroundPushListener,
  NOTIFICATION_EVENTS,
  syncExistingPushSubscription
} from './services/pushNotificationService';
import { ErrorBoundary } from './components/ErrorBoundary';
import { lazyWithRetry } from './utils/lazyWithRetry';
import { getSafeServiceWorker } from './utils/safeBrowser';
import { CinverseLogo } from './components/CinverseLogo';
import { isAfterDarkVerified } from './components/afterdark/AfterDarkAgeGate';
import { MonetagInPagePush } from './components/MonetagInPagePush';

const AfterDarkView = lazyWithRetry(() =>
  import('./components/afterdark/AfterDarkView').then((m) => ({ default: m.AfterDarkView }))
);
const AfterDarkAgeGate = lazyWithRetry(() =>
  import('./components/afterdark/AfterDarkAgeGate').then((m) => ({ default: m.AfterDarkAgeGate }))
);
const AfterDarkWatchPage = lazyWithRetry(() =>
  import('./components/afterdark/AfterDarkWatchPage').then((m) => ({ default: m.AfterDarkWatchPage }))
);

const MovieDetailsModal = lazyWithRetry(() =>
  import('./components/MovieDetailsModal').then((m) => ({ default: m.MovieDetailsModal }))
);
const WatchPage = lazyWithRetry(() =>
  import('./components/WatchPage').then((m) => ({ default: m.WatchPage }))
);
const AuthModal = lazyWithRetry(() =>
  import('./components/AuthModal').then((m) => ({ default: m.AuthModal }))
);
const WatchlistView = lazyWithRetry(() =>
  import('./components/WatchlistView').then((m) => ({ default: m.WatchlistView }))
);
const SubscriptionView = lazyWithRetry(() =>
  import('./components/SubscriptionView').then((m) => ({ default: m.SubscriptionView }))
);
const PremiumPaymentModal = lazyWithRetry(() =>
  import('./components/PremiumPaymentModal').then((m) => ({ default: m.PremiumPaymentModal }))
);
const ProfileView = lazyWithRetry(() =>
  import('./components/ProfileView').then((m) => ({ default: m.ProfileView }))
);
const SearchView = lazyWithRetry(() =>
  import('./components/SearchView').then((m) => ({ default: m.SearchView }))
);
const CategoriesView = lazyWithRetry(() =>
  import('./components/CategoriesView').then((m) => ({ default: m.CategoriesView }))
);
const MoviesView = lazyWithRetry(() =>
  import('./components/MoviesView').then((m) => ({ default: m.MoviesView }))
);
const TvSeriesView = lazyWithRetry(() =>
  import('./components/TvSeriesView').then((m) => ({ default: m.TvSeriesView }))
);
const AdminDashboard = lazyWithRetry(() =>
  import('./components/admin/AdminDashboard').then((m) => ({ default: m.AdminDashboard }))
);
const WelcomeNoticeModal = lazyWithRetry(() =>
  import('./components/WelcomeNoticeModal').then((m) => ({ default: m.WelcomeNoticeModal }))
);
const PrivacyPolicyView = lazyWithRetry(() =>
  import('./components/PrivacyPolicyView').then((m) => ({ default: m.PrivacyPolicyView }))
);
const TermsOfServiceView = lazyWithRetry(() =>
  import('./components/TermsOfServiceView').then((m) => ({ default: m.TermsOfServiceView }))
);
const GenreCollectionView = lazyWithRetry(() =>
  import('./components/GenreCollectionView').then((m) => ({ default: m.GenreCollectionView }))
);
const MovieDetailPage = lazyWithRetry(() =>
  import('./components/MovieDetailPage').then((m) => ({ default: m.MovieDetailPage }))
);
const CountryLandingPage = lazyWithRetry(() =>
  import('./components/CountryLandingPage').then((m) => ({ default: m.CountryLandingPage }))
);
const WorldCinemaTvDirectoryPage = lazyWithRetry(() =>
  import('./components/world/WorldCinemaTvDirectoryPage').then((m) => ({
    default: m.WorldCinemaTvDirectoryPage
  }))
);
const AboutView = lazyWithRetry(() =>
  import('./components/AboutView').then((m) => ({ default: m.AboutView }))
);
const ContactView = lazyWithRetry(() =>
  import('./components/ContactView').then((m) => ({ default: m.ContactView }))
);

const WELCOME_NOTICE_STORAGE_KEY = 'cineverse_welcome_notice_dismissed_v1';

function hasDismissedWelcomeNotice(): boolean {
  try {
    return window.localStorage.getItem(WELCOME_NOTICE_STORAGE_KEY) === 'true';
  } catch {
    return false;
  }
}

function markWelcomeNoticeDismissed(): void {
  try {
    window.localStorage.setItem(WELCOME_NOTICE_STORAGE_KEY, 'true');
  } catch {
    // Ignore storage access errors in restricted browsing modes
  }
}

function RouteLoadingFallback() {
  const { theme } = useTheme();
  const isLight = theme === 'light';
  return (
    <div
      role="status"
      aria-label="Loading view"
      className="max-w-[1440px] 2xl:max-w-[1600px] mx-auto w-full px-4 sm:px-6 md:px-12 py-8 sm:py-10 flex flex-col gap-6 min-h-[60vh]"
    >
      <div className="flex items-center justify-between gap-4">
        <div className="cine-skeleton h-8 w-44 sm:w-56 rounded-xl" />
        <div className="w-6 h-6 rounded-full border-2 border-[#8B5CF6]/30 border-t-[#8B5CF6] animate-spin shrink-0" />
      </div>
      <div
        className={`cine-skeleton w-full h-44 sm:h-64 rounded-2xl border ${
          isLight ? 'border-slate-200/80' : 'border-white/10'
        }`}
      />
      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-3.5 sm:gap-5">
        {Array.from({ length: 6 }).map((_, idx) => (
          <div
            key={idx}
            className={`cine-skeleton aspect-[2/3] w-full rounded-2xl border ${
              isLight ? 'border-slate-200/70' : 'border-white/10'
            }`}
          />
        ))}
      </div>
    </div>
  );
}

type RouteState =
  | { kind: 'home' }
  | { kind: 'movies' }
  | { kind: 'tv' }
  | { kind: 'trending' }
  | { kind: 'categories' }
  | { kind: 'genre'; slug: string }
  | { kind: 'collection'; slug: string }
  | { kind: 'world-cinema' }
  | { kind: 'country'; slug: string }
  | { kind: 'movie'; slugOrId: string }
  | { kind: 'watch'; slugOrId: string; seasonIdx?: number; episodeIdx?: number }
  | { kind: 'search'; q?: string; lang?: string; genre?: string }
  | { kind: 'watchlist' }
  | { kind: 'subscription' }
  | { kind: 'profile' }
  | { kind: 'about' }
  | { kind: 'contact' }
  | { kind: 'privacy-policy' }
  | { kind: 'terms' }
  | { kind: 'admin' }
  | { kind: 'after-dark' }
  | { kind: 'after-dark-watch'; itemId: string }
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
  if (pathname === '/after-dark') return { kind: 'after-dark' };

  if (pathname.startsWith('/after-dark/watch/')) {
    const itemId = decodeURIComponent(pathname.slice('/after-dark/watch/'.length));
    if (itemId) return { kind: 'after-dark-watch', itemId };
  }
  if (pathname === '/search') {
    return {
      kind: 'search',
      q: params.get('q') || '',
      lang: params.get('lang') || 'All',
      genre: params.get('genre') || 'All'
    };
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

  if (pathname === '/world-cinema' || pathname === '/world-cinema/tv-channels') {
    return { kind: 'world-cinema' };
  }

  if (pathname.startsWith('/country/')) {
    const slug = decodeURIComponent(pathname.slice('/country/'.length)).toLowerCase().trim();
    if (slug) return { kind: 'country', slug };
  }

  if (pathname.startsWith('/movie/')) {
    const slugOrId = decodeURIComponent(pathname.slice('/movie/'.length));
    if (slugOrId) return { kind: 'movie', slugOrId };
  }

  if (pathname.startsWith('/watch/')) {
    const slugOrId = decodeURIComponent(pathname.slice('/watch/'.length));
    if (slugOrId) {
      const parsedSeason = Number.parseInt(params.get('s') || '0', 10);
      const parsedEpisode = Number.parseInt(params.get('e') || '0', 10);
      return {
        kind: 'watch',
        slugOrId,
        seasonIdx: Number.isFinite(parsedSeason) && parsedSeason >= 0 ? parsedSeason : 0,
        episodeIdx: Number.isFinite(parsedEpisode) && parsedEpisode >= 0 ? parsedEpisode : 0
      };
    }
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
    case 'after-dark':
    case 'privacy-policy':
    case 'terms':
      return route.kind;
    case 'genre':
    case 'collection':
      return 'categories';
    case 'world-cinema':
      return typeof window !== 'undefined' && window.location.hash === '#live'
        ? 'live-tv'
        : 'country-tv';
    case 'country':
      return 'worldwide';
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
    case 'web-series':
      return '/tv-series?view=web-series';
    case 'world-cinema':
      return '/world-cinema';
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
    case 'after-dark':
      return '/after-dark';
    default:
      return '/';
  }
}

function MainAppContent() {
  const [route, setRoute] = useState<RouteState>(() => parseRouteFromLocation());
  const [sidebarCollapsed, setSidebarCollapsed] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return window.innerWidth >= 768 && window.innerWidth < 1024;
  });
  const [adminEntryTarget, setAdminEntryTarget] = useState<{
    tab?: AdminSectionId;
    contentSubTab?: ContentSubTabId;
  } | null>(null);
  const [modalMovie, setModalMovie] = useState<MovieItem | null>(null);
  const [isAfterDarkVerifiedState, setIsAfterDarkVerifiedState] = useState<boolean>(() => isAfterDarkVerified());

  const [isWelcomeNoticeOpen, setIsWelcomeNoticeOpen] = useState<boolean>(() => {
    const initial = parseRouteFromLocation();
    return initial.kind === 'home' ? !hasDismissedWelcomeNotice() : false;
  });

  // Search & discovery state
  const [searchQuery, setSearchQuery] = useState<string>(() => {
    const initial = parseRouteFromLocation();
    return initial.kind === 'search' ? initial.q || '' : '';
  });
  const [searchGenre, setSearchGenre] = useState<string>(() => {
    const initial = parseRouteFromLocation();
    return initial.kind === 'search' ? initial.genre || 'All' : 'All';
  });
  const [searchLanguage, setSearchLanguage] = useState<string>(() => {
    const initial = parseRouteFromLocation();
    return initial.kind === 'search' ? initial.lang || 'All' : 'All';
  });

  const { movies, isLoading } = useFirestoreData();
  const { user, isAdmin, watchProgress, isAuthModalOpen } = useAuth();
  const {
    membership,
    config: membershipConfig,
    activePlan,
    paymentSettings,
    isLoading: membershipLoading,
    premiumModalOpen,
    premiumModalReason,
    premiumModalStartAtForm,
    premiumModalPlan,
    closePremiumModal,
    refreshMembership
  } = useMembership();
  const previousNonAfterDarkPathRef = useRef<string>('/');
  const [customHeroBanners, setCustomHeroBanners] = useState<HeroBannerRecord[]>([]);
  const [heroMigrationState, setHeroMigrationState] = useState<HeroBannerMigrationState | null>(null);

  useEffect(() => {
    if (route.kind !== 'home') return;
    const unsubscribeBanners = subscribeHeroBanners(
      false,
      (banners) => setCustomHeroBanners(banners),
      () => {}
    );
    const unsubscribeMigration = subscribeHeroBannerMigrationState(
      (state) => setHeroMigrationState(state),
      () => {}
    );
    return () => {
      unsubscribeBanners();
      unsubscribeMigration();
    };
  }, [route.kind]);

  const publishedMovies = useMemo(
    () => movies.filter(isPublishedContent),
    [movies]
  );

  const navigateToPath = (rawPath: string, replace = false) => {
    const targetPath = rawPath.startsWith('/') ? rawPath : `/${rawPath}`;
    try {
      const currentFull = `${window.location.pathname}${window.location.search}`;
      const currentNormalized = normalizePathname(window.location.pathname);
      const targetNormalized = normalizePathname(targetPath);
      if (targetNormalized === '/after-dark' && currentNormalized !== '/after-dark') {
        previousNonAfterDarkPathRef.current = currentFull || '/';
      }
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
    if (nextRoute.kind === 'search') {
      if (nextRoute.q !== undefined) setSearchQuery(nextRoute.q);
      if (nextRoute.lang !== undefined) setSearchLanguage(nextRoute.lang);
      if (nextRoute.genre !== undefined) setSearchGenre(nextRoute.genre);
    }
  };

  const setCurrentTab = (nextTab: string) => {
    navigateToPath(tabToPath(nextTab));
  };

  useEffect(() => {
    const handlePopState = () => {
      const next = parseRouteFromLocation();
      setRoute(next);
      if (next.kind === 'search') {
        if (next.q !== undefined) setSearchQuery(next.q);
        if (next.lang !== undefined) setSearchLanguage(next.lang);
        if (next.genre !== undefined) setSearchGenre(next.genre);
      }
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  // Attach foreground push listener & sync existing subscription silently when permission already granted
  useEffect(() => {
    void attachForegroundPushListener();
    void syncExistingPushSubscription();

    const handleNotificationNavigate = (event: Event) => {
      const url = (event as CustomEvent<{ url?: string }>)?.detail?.url;
      if (typeof url === 'string' && url.startsWith('/')) {
        navigateToPath(url);
      }
    };

    const handleServiceWorkerMessage = (event: MessageEvent) => {
      if (
        event.data?.type === 'CINEVERSE_NOTIFICATION_NAVIGATE' &&
        typeof event.data.url === 'string' &&
        event.data.url.startsWith('/')
      ) {
        navigateToPath(event.data.url);
      }
    };

    window.addEventListener(NOTIFICATION_EVENTS.NAVIGATE, handleNotificationNavigate);
    const swContainer = getSafeServiceWorker();
    if (swContainer) {
      try {
        swContainer.addEventListener('message', handleServiceWorkerMessage);
      } catch {
        // Ignore service worker restrictions in cross-origin previews
      }
    }

    return () => {
      window.removeEventListener(NOTIFICATION_EVENTS.NAVIGATE, handleNotificationNavigate);
      if (swContainer) {
        try {
          swContainer.removeEventListener('message', handleServiceWorkerMessage);
        } catch {
          // Ignore service worker restrictions in cross-origin previews
        }
      }
    };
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
    const pool = publishedMovies.length > 0 ? publishedMovies : movies;
    return (
      pool.find(
        m =>
          getMovieSlug(m).toLowerCase() === needle ||
          m.id.toLowerCase() === needle ||
          (m.slug && m.slug.toLowerCase() === needle)
      ) || null
    );
  }, [route, publishedMovies, movies]);

  // Resolve current movie on /watch/:slugOrId
  const activeWatchMovie = useMemo(() => {
    if (route.kind !== 'watch') return null;
    const needle = route.slugOrId.toLowerCase();
    const pool = publishedMovies.length > 0 ? publishedMovies : movies;
    return (
      pool.find(
        m =>
          getMovieSlug(m).toLowerCase() === needle ||
          m.id.toLowerCase() === needle ||
          (m.slug && m.slug.toLowerCase() === needle)
      ) || null
    );
  }, [route, publishedMovies, movies]);

  // Canonicalize /movie/:id -> /movie/:slug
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

  // Canonicalize /watch/:id -> /watch/:slug preserving ?s=&e=
  useEffect(() => {
    if (route.kind === 'watch' && activeWatchMovie) {
      const canonicalBase = `/watch/${encodeURIComponent(getMovieSlug(activeWatchMovie))}`;
      const current = normalizePathname();
      if (current !== canonicalBase) {
        try {
          const search = typeof window !== 'undefined' ? window.location.search : '';
          window.history.replaceState({}, '', `${canonicalBase}${search}`);
        } catch {
          // Ignore sandboxed history errors
        }
      }
    }
  }, [route, activeWatchMovie]);

  // Apply complete dynamic SEO head metadata & JSON-LD structured data per route
  useEffect(() => {
    if (route.kind === 'movie' && isLoading && !activeDetailMovie) {
      const readableTitle = decodeURIComponent(route.slugOrId)
        .replace(/[-_]+/g, ' ')
        .replace(/\b\w/g, (c) => c.toUpperCase());
      applySeoHead({
        title: `${readableTitle} – Details & Where to Watch | CINEVERSE`,
        description: `Explore ${readableTitle} details, cast, genres, release year, and watch options on CINEVERSE.`,
        canonicalPath: `/movie/${encodeURIComponent(route.slugOrId)}`,
        robots: 'index, follow'
      });
      return;
    }

    if (route.kind === 'watch' && isLoading && !activeWatchMovie) {
      const readableTitle = decodeURIComponent(route.slugOrId)
        .replace(/[-_]+/g, ' ')
        .replace(/\b\w/g, (c) => c.toUpperCase());
      applySeoHead({
        title: `Watch ${readableTitle} — CINEVERSE Movies`,
        description: `Watch ${readableTitle} on CINEVERSE Movies with comments and recommendations.`,
        canonicalPath: `/watch/${encodeURIComponent(route.slugOrId)}`,
        robots: 'index, follow'
      });
      return;
    }

    const seoRoute =
      route.kind === 'watch'
        ? { kind: 'watch' as const, slugOrId: route.slugOrId }
        : route;

    const seoConfig = computeRouteSeoMeta(seoRoute, publishedMovies, {
      isLoading,
      searchQuery,
      activeDetailMovie: route.kind === 'watch' ? activeWatchMovie : activeDetailMovie
    });
    applySeoHead(seoConfig);
  }, [route, activeDetailMovie, activeWatchMovie, isLoading, publishedMovies, searchQuery]);

  const handleCloseWelcomeNotice = () => {
    markWelcomeNoticeDismissed();
    setIsWelcomeNoticeOpen(false);
  };

  const handleOpenMoviePage = (movie: MovieItem) => {
    setModalMovie(null);
    navigateToPath(getMovieCanonicalPath(movie));
  };

  const handleStartPlay = (movie: MovieItem, seasonIdx = 0, episodeIdx = 0) => {
    setModalMovie(null);
    const slug = encodeURIComponent(getMovieSlug(movie));
    const hasEpisodeQuery = movie.type === 'tv' || seasonIdx > 0 || episodeIdx > 0;
    const watchPath = hasEpisodeQuery
      ? `/watch/${slug}?s=${Math.max(0, seasonIdx)}&e=${Math.max(0, episodeIdx)}`
      : `/watch/${slug}`;
    navigateToPath(watchPath);
  };

  const openAdminCountryTv = () => {
    setAdminEntryTarget({ tab: 'content', contentSubTab: 'country-tv' });
    navigateToPath('/admin');
  };

  const continueWatchingEntries = useMemo(
    () => getActiveContinueWatchingEntries(publishedMovies, watchProgress),
    [publishedMovies, watchProgress]
  );
  const continueWatchingMovies = useMemo(
    () => continueWatchingEntries.map(entry => entry.movie),
    [continueWatchingEntries]
  );
  const { theme } = useTheme();
  const isLight = theme === 'light';

  if (route.kind === 'admin') {
    return (
      <ErrorBoundary scope="admin" resetKey="admin" onNavigateHome={() => navigateToPath('/')}>
        <Suspense fallback={<RouteLoadingFallback />}>
          <AdminDashboard
            initialTab={adminEntryTarget?.tab}
            initialContentSubTab={adminEntryTarget?.contentSubTab}
            onExitAdmin={() => {
              setAdminEntryTarget(null);
              navigateToPath('/');
            }}
            onOpenWorldCinema={() => navigateToPath('/world-cinema')}
          />
          {isAuthModalOpen && (
            <Suspense fallback={null}>
              <AuthModal />
            </Suspense>
          )}
        </Suspense>
      </ErrorBoundary>
    );
  }

  const heroMovie =
    publishedMovies.find(m => m.heroFeatured) ||
    publishedMovies[0] ||
    movies[0];

  const trendingMovies = publishedMovies.filter(m => m.trending);
  const isWebSeriesView =
    route.kind === 'tv' &&
    typeof window !== 'undefined' &&
    new URLSearchParams(window.location.search).get('view') === 'web-series';

  const currentTab = isWebSeriesView ? 'web-series' : routeToNavTab(route);

  return (
    <div
      className={`relative isolate min-h-screen bg-transparent flex flex-col selection:bg-[#7C3AED] selection:text-white ${
        isLight ? 'text-[#111216]' : 'text-white'
      }`}
    >
      {isLight && route.kind !== 'watch' ? (
        <LightModeBackdrop zClass="-z-10" />
      ) : route.kind === 'home' ? (
        /* Deep Charcoal-Purple Rocky Cinematic Background behind homepage content sections */
        <div
          className="cv-ambient-backdrop pointer-events-none fixed inset-0 -z-10 overflow-hidden select-none bg-[#07060B]"
          aria-hidden="true"
        >
          <img
            src="/assets/aistudio/OO_4d546f7f.jpg"
            alt=""
            decoding="async"
            className="w-full h-full object-cover object-center"
          />
          <div
            className="absolute inset-0"
            style={{
              background:
                'linear-gradient(180deg, rgba(10, 7, 18, 0.72) 0%, rgba(8, 6, 15, 0.76) 50%, rgba(7, 5, 13, 0.80) 100%)',
            }}
          />
        </div>
      ) : route.kind !== 'watch' ? (
        /* Subtle Fixed Cinematic Backdrop for secondary pages */
        <div
          className="cv-ambient-backdrop pointer-events-none fixed inset-0 -z-10 overflow-hidden"
          aria-hidden="true"
        >
          <div className="absolute -top-36 left-[6%] w-[540px] h-[540px] rounded-full bg-indigo-700/10 blur-[150px]" />
          <div className="absolute top-[20%] right-[4%] w-[500px] h-[500px] rounded-full bg-blue-700/10 blur-[155px]" />
          <div className="absolute bottom-[-140px] left-[30%] w-[580px] h-[440px] rounded-full bg-purple-800/10 blur-[165px]" />
          <div className="absolute inset-0 bg-[radial-gradient(ellipse_80%_55%_at_50%_0%,rgba(30,41,59,0.22),transparent_70%)]" />
          <div className="absolute inset-0 bg-[radial-gradient(rgba(255,255,255,0.035)_1px,transparent_0)] [background-size:28px_28px] opacity-30" />
        </div>
      ) : null}

      <div
        className={`flex-1 flex flex-col min-w-0 transition-[padding-left] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
          route.kind === 'watch'
            ? ''
            : sidebarCollapsed
              ? 'md:pl-[76px]'
              : 'md:pl-[244px]'
        }`}
      >
        {route.kind !== 'watch' && (
          <>
            <ErrorBoundary scope="widget" silent>
              <AnnouncementBar onNavigatePath={navigateToPath} />
            </ErrorBoundary>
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
            onNavigateToCountry={(slug) => navigateToPath(`/country/${slug}`)}
            onNavigateToWorldCinema={() => navigateToPath('/world-cinema')}
            onNavigatePath={navigateToPath}
            sidebarCollapsed={sidebarCollapsed}
            onToggleSidebar={() => setSidebarCollapsed((prev) => !prev)}
            onSearchSubmit={(q) => {
              setSearchQuery(q);
              setSearchGenre('All');
              setSearchLanguage('All');
              navigateToPath(q.trim() ? `/search?q=${encodeURIComponent(q.trim())}` : '/search');
            }}
          />
          </>
        )}

        <main className="flex-1 min-w-0">
          <ErrorBoundary
            scope="route"
            resetKey={`${route.kind}:${'slugOrId' in route ? route.slugOrId : 'slug' in route ? route.slug : ''}`}
            onNavigateHome={() => navigateToPath('/')}
          >
        <Suspense fallback={<RouteLoadingFallback />}>
          {route.kind === 'home' && (
            <div className="flex flex-col pb-12">
              <HeroBanner
                movie={heroMovie}
                movies={publishedMovies.length > 0 ? publishedMovies : movies}
                customHeroBanners={customHeroBanners}
                migrationState={heroMigrationState}
                onPlay={(m) => handleStartPlay(m)}
                onDetails={handleOpenMoviePage}
                onNavigatePath={(path) => navigateToPath(path)}
                onSearchTitle={(title) => {
                  setSearchQuery(title);
                  setSearchGenre('All');
                  setSearchLanguage('All');
                  navigateToPath(`/search?q=${encodeURIComponent(title)}`);
                }}
              />

              <DiscoverySections
                movies={movies}
                continueWatchingMovies={continueWatchingMovies}
                continueWatchingEntries={continueWatchingEntries}
                onSelect={handleOpenMoviePage}
                onPlay={(m, sIdx, eIdx) => handleStartPlay(m, sIdx, eIdx)}
                onFilterByGenre={(genre) => {
                  navigateToPath(`/genre/${slugifyText(genre)}`);
                }}
                onFilterByLanguage={(lang) => {
                  setSearchLanguage(lang);
                  setSearchGenre('All');
                  setSearchQuery('');
                  navigateToPath(`/search?lang=${encodeURIComponent(lang)}`);
                }}
                onNavigatePath={(path) => navigateToPath(path)}
                onNavigateToCountry={(slug) => navigateToPath(`/country/${slug}`)}
                onNavigateToWorldCinema={() => navigateToPath('/world-cinema')}
              />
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
              mode={isWebSeriesView ? 'web-series' : 'tv'}
              onSelect={handleOpenMoviePage}
              onPlay={(m) => handleStartPlay(m)}
            />
          )}

          {route.kind === 'trending' && (
            <div className="max-w-[1440px] 2xl:max-w-[1600px] mx-auto px-4 sm:px-6 md:px-12 py-8 sm:py-12 flex flex-col gap-7 sm:gap-8">
              <div className="flex flex-col gap-2">
                <div className="flex items-center gap-3">
                  <div className="w-1.5 h-8 rounded-full bg-[#7C3AED]" />
                  <h1 className="cine-section-heading text-3xl sm:text-5xl text-white">
                    Trending Worldwide
                  </h1>
                </div>
                <p className="text-xs sm:text-sm text-[#B8B4BC]">
                  Most popular featured movies and TV series across CINEVERSE
                </p>
              </div>
              {isLoading && trendingMovies.length === 0 ? (
                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 2xl:grid-cols-7 gap-3.5 sm:gap-5 lg:gap-6">
                  {Array.from({ length: 12 }).map((_, idx) => (
                    <div key={idx} className="cine-skeleton aspect-[2/3] w-full rounded-2xl border border-white/10" />
                  ))}
                </div>
              ) : (
                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 2xl:grid-cols-7 gap-3.5 sm:gap-5 lg:gap-6">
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

          {route.kind === 'world-cinema' && (
            <WorldCinemaTvDirectoryPage
              onNavigateHome={() => navigateToPath('/')}
              onOpenAdminCountryTv={openAdminCountryTv}
            />
          )}

          {route.kind === 'country' && (
            <CountryLandingPage
              countrySlug={route.slug}
              movies={movies}
              onSelectMovie={handleOpenMoviePage}
              onNavigateHome={() => navigateToPath('/')}
              onNavigateToCountry={(slug) => navigateToPath(`/country/${slug}`)}
              onNavigateToWorldCinema={() => navigateToPath('/world-cinema')}
              onOpenAdminCountryTv={openAdminCountryTv}
            />
          )}

          {route.kind === 'after-dark' && (() => {
            const hasAfterDarkEntitlement =
              isAdmin || (Boolean(user) && membership.hasAfterDarkAccess);

            if (user && membershipLoading && !isAdmin) {
              return (
                <div className="max-w-xl mx-auto px-4 py-20 flex items-center justify-center">
                  <div className="w-10 h-10 rounded-full border-2 border-[#7C3AED] border-t-transparent animate-spin" />
                </div>
              );
            }

            if (!hasAfterDarkEntitlement || !isAfterDarkVerifiedState) {
              return (
                <AfterDarkAgeGate
                  onVerified={() => {
                    setIsAfterDarkVerifiedState(true);
                    if (!hasAfterDarkEntitlement) {
                      navigateToPath('/subscription', true);
                    }
                  }}
                  onExit={() => navigateToPath(previousNonAfterDarkPathRef.current || '/')}
                />
              );
            }

            return (
              <AfterDarkView
                onNavigateHome={() => navigateToPath('/')}
                onNavigatePath={(path) => navigateToPath(path)}
              />
            );
          })()}

          {route.kind === 'after-dark-watch' && (() => {
            const hasAfterDarkEntitlement =
              isAdmin || (Boolean(user) && membership.hasAfterDarkAccess);

            if (user && membershipLoading && !isAdmin) {
              return (
                <div className="max-w-xl mx-auto px-4 py-20 flex items-center justify-center">
                  <div className="w-10 h-10 rounded-full border-2 border-[#7C3AED] border-t-transparent animate-spin" />
                </div>
              );
            }

            if (!hasAfterDarkEntitlement || !isAfterDarkVerifiedState) {
              return (
                <AfterDarkAgeGate
                  onVerified={() => {
                    setIsAfterDarkVerifiedState(true);
                    if (!hasAfterDarkEntitlement) {
                      navigateToPath('/subscription', true);
                    }
                  }}
                  onExit={() => navigateToPath('/after-dark')}
                />
              );
            }

            return (
              <AfterDarkWatchPage
                itemId={route.itemId}
                onNavigateBack={() => navigateToPath('/after-dark')}
                onNavigateWatch={(id) => navigateToPath(`/after-dark/watch/${id}`)}
              />
            );
          })()}

          {route.kind === 'movie' && (
            isLoading && !activeDetailMovie ? (
              <div className="max-w-[1440px] 2xl:max-w-[1600px] mx-auto px-4 sm:px-6 md:px-12 py-12 flex flex-col gap-8">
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

          {route.kind === 'watch' && (
            <WatchPage
              movie={activeWatchMovie}
              allMovies={movies}
              isLoading={isLoading}
              initialSeasonIdx={route.seasonIdx ?? 0}
              initialEpisodeIdx={route.episodeIdx ?? 0}
              onEpisodeChange={(sIdx, eIdx) => {
                if (!activeWatchMovie) return;
                const slug = encodeURIComponent(getMovieSlug(activeWatchMovie));
                const nextUrl = `/watch/${slug}?s=${sIdx}&e=${eIdx}`;
                try {
                  window.history.replaceState({}, '', nextUrl);
                } catch {
                  // Ignore sandboxed history restrictions
                }
                setRoute({
                  kind: 'watch',
                  slugOrId: route.slugOrId,
                  seasonIdx: sIdx,
                  episodeIdx: eIdx
                });
              }}
              onNavigateHome={() => navigateToPath('/')}
              onNavigatePath={(path) => navigateToPath(path)}
              onWatchMovie={(m) => handleStartPlay(m)}
              onOpenMovieDetails={handleOpenMoviePage}
              onSearchSubmit={(q) => {
                setSearchQuery(q);
                setSearchGenre('All');
                setSearchLanguage('All');
                navigateToPath(q.trim() ? `/search?q=${encodeURIComponent(q.trim())}` : '/search');
              }}
            />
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
            <SubscriptionView
              onBackHome={() => navigateToPath('/')}
              onNavigatePath={(path) => navigateToPath(path)}
            />
          )}

          {route.kind === 'profile' && (
            <ProfileView onOpenMembership={() => navigateToPath('/subscription')} />
          )}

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
                The page <span className="font-mono text-[#7C3AED] dark:text-[#A78BFA]">{route.path}</span> does not exist on CINEVERSE. Explore our movies, TV series, and genre hubs below.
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
        </Suspense>
        </ErrorBoundary>
      </main>

      {modalMovie && (
        <Suspense fallback={null}>
          <MovieDetailsModal
            movie={modalMovie}
            onClose={() => setModalMovie(null)}
            onPlay={(m, sIdx, eIdx) => handleStartPlay(m, sIdx, eIdx)}
          />
        </Suspense>
      )}

      {isAuthModalOpen && (
        <Suspense fallback={null}>
          <AuthModal />
        </Suspense>
      )}

      {premiumModalOpen && (
        <Suspense fallback={null}>
          <PremiumPaymentModal
            open={premiumModalOpen}
            onClose={closePremiumModal}
            membershipConfig={membershipConfig}
            paymentSettings={paymentSettings}
            selectedPlan={premiumModalPlan || activePlan}
            reason={premiumModalReason}
            startAtForm={premiumModalStartAtForm}
            onOpenSubscription={() => {
              closePremiumModal();
              navigateToPath('/subscription');
            }}
            onSubmitted={() => {
              void refreshMembership();
            }}
          />
        </Suspense>
      )}

      {isWelcomeNoticeOpen && (
        <Suspense fallback={null}>
          <WelcomeNoticeModal
            isOpen={isWelcomeNoticeOpen}
            onClose={handleCloseWelcomeNotice}
          />
        </Suspense>
      )}

      <Footer
        onOpenAdmin={() => navigateToPath('/admin')}
        onOpenWelcomeNotice={() => setIsWelcomeNoticeOpen(true)}
        onOpenPrivacyPolicy={() => navigateToPath('/privacy-policy')}
        onOpenTerms={() => navigateToPath('/terms')}
        onNavigatePath={(path) => navigateToPath(path)}
      />
      </div>

      <ErrorBoundary scope="widget" silent>
        <LiveNotificationToast onNavigateUrl={(url) => navigateToPath(url)} />
      </ErrorBoundary>

      <ErrorBoundary scope="widget" silent>
        <NotificationPromptCard
          isBlockedByOverlay={
            isWelcomeNoticeOpen || route.kind === 'watch' || Boolean(modalMovie)
          }
        />
      </ErrorBoundary>

      <ErrorBoundary scope="widget" silent>
        <MonetagInPagePush
          isBlockedRoute={
            route.kind === 'watch' || route.kind === 'after-dark-watch'
          }
        />
      </ErrorBoundary>

      <ErrorBoundary scope="widget" silent>
        <CookieConsentBanner
          onOpenPrivacyPolicy={() => navigateToPath('/privacy-policy')}
          sidebarOffsetClass={
            route.kind === 'watch'
              ? 'md:left-4'
              : sidebarCollapsed
                ? 'md:left-[92px]'
                : 'md:left-[260px]'
          }
        />
      </ErrorBoundary>

      <ErrorBoundary scope="widget" silent>
        <SupportWidget onNavigatePath={(path) => navigateToPath(path)} />
      </ErrorBoundary>

      <MobileBottomNav
        currentTab={currentTab}
        onNavigateTab={setCurrentTab}
      />
    </div>
  );
}

export default function App() {
  return (
    <ThemeProvider>
      <ErrorBoundary scope="app">
        <AuthProvider>
          <MembershipProvider>
            <MainAppContent />
          </MembershipProvider>
        </AuthProvider>
      </ErrorBoundary>
    </ThemeProvider>
  );
}
