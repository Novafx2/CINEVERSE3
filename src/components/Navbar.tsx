import React, { useState, useRef, useEffect, useMemo } from 'react';
import {
  Search, Bookmark, User as UserIcon, Film, LogIn, Menu, X,
  LogOut, Clock, ShieldCheck, Star, ArrowRight, Home, Tv,
  Crown, Sun, Moon, Bell, BellOff, Clapperboard, LayoutGrid, Globe, ChevronDown, Check, Play
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { MovieItem } from '../types/movie';
import { getLiveSuggestions, isPublishedContent } from '../services/searchService';
import { getDescriptivePosterAlt, getOptimizedImageUrl } from '../utils/seoImage';
import { useCountryPreference } from '../utils/countryPreference';
import { CountrySelectorModal } from './CountrySelectorModal';
import { AnnouncementBar } from './AnnouncementBar';
import { CountryFlag } from './CountryFlag';
import {
  enablePushNotifications,
  getNotificationsFeed,
  getPushSubscriptionState,
  markAllNotificationsRead,
  NOTIFICATION_EVENTS,
  NotificationCategory,
  NotificationItem,
  PushSubscriptionState,
  unsubscribeFromNotifications,
  updateNotificationTopics
} from '../services/pushNotificationService';

interface NavbarProps {
  currentTab: string;
  setCurrentTab: (tab: string) => void;
  onSearchClick: () => void;
  movies?: MovieItem[];
  onSelectMovie?: (movie: MovieItem) => void;
  onSearchSubmit?: (query: string) => void;
  onNavigateToCountry?: (slug: string) => void;
  onNavigateToWorldCinema?: () => void;
}

const NAV_ITEMS = [
  { id: 'home', href: '/', label: 'Home', icon: Home },
  { id: 'movies', href: '/movies', label: 'Movies', icon: Film },
  { id: 'tv', href: '/tv-series', label: 'TV Series', icon: Tv },
  { id: 'web-series', href: '/tv-series?view=web-series', label: 'Web Series', icon: Play },
  { id: 'categories', href: '/categories', label: 'Browse', icon: LayoutGrid },
  { id: 'worldwide', href: '#worldwide', label: 'Worldwide Cinema', icon: Globe },
  { id: 'watchlist', href: '/watchlist', label: 'Watchlist', icon: Bookmark }
] as const;

export const Navbar: React.FC<NavbarProps> = ({
  currentTab,
  setCurrentTab,
  onSearchClick,
  movies = [],
  onSelectMovie,
  onSearchSubmit,
  onNavigateToCountry,
  onNavigateToWorldCinema
}) => {
  const { user, watchlist, openAuthModal, signOut, isAdmin } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const isLight = theme === 'light';

  const { selectedCountry } = useCountryPreference();
  const [countryModalOpen, setCountryModalOpen] = useState(false);

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [mobileSearchOpen, setMobileSearchOpen] = useState(false);
  const [profileDropdownOpen, setProfileDropdownOpen] = useState(false);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [isScrolled, setIsScrolled] = useState(false);
  const [brokenSuggestionIds, setBrokenSuggestionIds] = useState<Record<string, boolean>>({});
  const [pushState, setPushState] = useState<PushSubscriptionState | null>(null);
  const [pushBusy, setPushBusy] = useState(false);
  const [pushFeedback, setPushFeedback] = useState<string | null>(null);
  const [notificationsFeed, setNotificationsFeed] = useState<NotificationItem[]>(() =>
    getNotificationsFeed()
  );

  // Live search bar & autocomplete state
  const [searchInput, setSearchInput] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [suggestionsOpen, setSuggestionsOpen] = useState(false);
  const [highlightedIndex, setHighlightedIndex] = useState(-1);

  const dropdownRef = useRef<HTMLDivElement>(null);
  const notificationsRef = useRef<HTMLDivElement>(null);
  const desktopSearchRef = useRef<HTMLDivElement>(null);
  const desktopInputRef = useRef<HTMLInputElement>(null);
  const mobileSearchRef = useRef<HTMLDivElement>(null);
  const mobileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const onScroll = () => setIsScrolled(window.scrollY > 18);
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    void getPushSubscriptionState().then(setPushState);
    const onStateChanged = (e: Event) => {
      const detail = (e as CustomEvent<PushSubscriptionState>).detail;
      if (detail) setPushState(detail);
      else void getPushSubscriptionState().then(setPushState);
    };
    const onFeedUpdated = (e: Event) => {
      const detail = (e as CustomEvent<NotificationItem[]>).detail;
      if (Array.isArray(detail)) setNotificationsFeed(detail);
      else setNotificationsFeed(getNotificationsFeed());
    };
    window.addEventListener(NOTIFICATION_EVENTS.STATE_CHANGED, onStateChanged);
    window.addEventListener(NOTIFICATION_EVENTS.FEED_UPDATED, onFeedUpdated);
    return () => {
      window.removeEventListener(NOTIFICATION_EVENTS.STATE_CHANGED, onStateChanged);
      window.removeEventListener(NOTIFICATION_EVENTS.FEED_UPDATED, onFeedUpdated);
    };
  }, []);

  useEffect(() => {
    const handler = setTimeout(() => {
      setDebouncedQuery(searchInput.trim());
    }, 160);
    return () => clearTimeout(handler);
  }, [searchInput]);

  const suggestions = useMemo(() => {
    return getLiveSuggestions(movies, debouncedQuery, 6);
  }, [movies, debouncedQuery]);

  const recentPublished = useMemo(() => {
    return movies
      .filter(isPublishedContent)
      .slice()
      .sort((a, b) => {
        const tA = Date.parse(a.updatedAt || a.createdAt || '') || 0;
        const tB = Date.parse(b.updatedAt || b.createdAt || '') || 0;
        if (tB !== tA) return tB - tA;
        return (b.releaseYear || 0) - (a.releaseYear || 0);
      })
      .slice(0, 4);
  }, [movies]);

  const unreadNotificationCount = useMemo(() => {
    const unreadFeed = notificationsFeed.filter(n => !n.read).length;
    if (unreadFeed > 0) return unreadFeed;
    return notificationsFeed.length === 0 ? Math.min(3, recentPublished.length) : 0;
  }, [notificationsFeed, recentPublished.length]);

  const handleTogglePushSubscription = async () => {
    setPushBusy(true);
    setPushFeedback(null);
    try {
      if (pushState?.subscribed) {
        const next = await unsubscribeFromNotifications();
        setPushState(next);
        setPushFeedback('Unsubscribed from release alerts.');
      } else {
        const next = await enablePushNotifications(pushState?.topics);
        setPushState(next);
        setPushFeedback(next.statusMessage || (next.subscribed ? 'Notifications enabled!' : 'Permission not granted.'));
      }
    } finally {
      setPushBusy(false);
    }
  };

  const handleToggleTopic = async (topic: NotificationCategory) => {
    const currentTopics = pushState?.topics || ['movies', 'tv', 'web-series', 'episodes'];
    const exists = currentTopics.includes(topic);
    const nextTopics = exists
      ? currentTopics.filter(t => t !== topic)
      : [...currentTopics, topic];
    if (nextTopics.length === 0) return;
    const updated = await updateNotificationTopics(nextTopics);
    setPushState(updated);
  };

  useEffect(() => {
    if (debouncedQuery.length > 0 && suggestions.length > 0) {
      setSuggestionsOpen(true);
      setHighlightedIndex(-1);
    } else {
      setSuggestionsOpen(false);
    }
  }, [debouncedQuery, suggestions.length]);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      const target = event.target as Node;
      if (dropdownRef.current && !dropdownRef.current.contains(target)) {
        setProfileDropdownOpen(false);
      }
      if (notificationsRef.current && !notificationsRef.current.contains(target)) {
        setNotificationsOpen(false);
      }
      const inDesktopSearch = desktopSearchRef.current?.contains(target);
      const inMobileSearch = mobileSearchRef.current?.contains(target);
      if (!inDesktopSearch && !inMobileSearch) {
        setSuggestionsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const handleSubmitSearch = () => {
    setSuggestionsOpen(false);
    setMobileSearchOpen(false);
    if (onSearchSubmit) {
      onSearchSubmit(searchInput);
    } else {
      onSearchClick();
    }
  };

  const handleSelectSuggestion = (item: MovieItem) => {
    setSuggestionsOpen(false);
    setMobileSearchOpen(false);
    setNotificationsOpen(false);
    if (onSelectMovie) {
      onSelectMovie(item);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setHighlightedIndex(prev => (prev < suggestions.length - 1 ? prev + 1 : 0));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setHighlightedIndex(prev => (prev > 0 ? prev - 1 : suggestions.length - 1));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (highlightedIndex >= 0 && suggestions[highlightedIndex]) {
        handleSelectSuggestion(suggestions[highlightedIndex]);
      } else {
        handleSubmitSearch();
      }
    } else if (e.key === 'Escape') {
      setSuggestionsOpen(false);
      setMobileSearchOpen(false);
    }
  };

  const handleClearSearch = (isMobile = false) => {
    setSearchInput('');
    setDebouncedQuery('');
    setSuggestionsOpen(false);
    if (isMobile) {
      mobileInputRef.current?.focus();
    } else {
      desktopInputRef.current?.focus();
    }
  };

  const renderSuggestionsDropdown = (isMobile = false) => {
    if (!suggestionsOpen && !(debouncedQuery.length > 0 && isMobile)) return null;

    return (
      <div
        className={`${
          isMobile
            ? 'mt-2 w-full'
            : 'absolute right-0 mt-2 w-80 sm:w-96'
        } ${
          isLight
            ? 'bg-white/95 border-black/10 shadow-2xl shadow-black/15'
            : 'bg-[#101016]/95 border-white/15 shadow-2xl shadow-black/80'
        } backdrop-blur-2xl border rounded-2xl overflow-hidden z-50`}
      >
        <div
          className={`px-3.5 py-2.5 border-b flex items-center justify-between text-[11px] ${
            isLight ? 'border-black/10 text-slate-500' : 'border-white/10 text-[#B8B4BC]'
          }`}
        >
          <span className="font-semibold uppercase tracking-wider text-[10px]">
            Instant Catalog Matches
          </span>
          <span className="font-mono">{suggestions.length} found</span>
        </div>

        {suggestions.length === 0 ? (
          <div className={`px-4 py-5 text-center text-xs ${isLight ? 'text-slate-500' : 'text-[#B8B4BC]'}`}>
            No instant matches for &quot;{debouncedQuery}&quot;. Press Enter to run full search.
          </div>
        ) : (
          <div className={`flex flex-col divide-y max-h-[55vh] overflow-y-auto ${isLight ? 'divide-black/5' : 'divide-white/5'}`}>
            {suggestions.map((item, idx) => (
              <button
                key={item.id}
                type="button"
                onClick={() => handleSelectSuggestion(item)}
                onMouseEnter={() => setHighlightedIndex(idx)}
                className={`flex items-center gap-3 p-3 text-left transition-colors min-h-[56px] ${
                  highlightedIndex === idx
                    ? 'bg-[#E50935]/15'
                    : isLight
                      ? 'hover:bg-black/5'
                      : 'hover:bg-white/5'
                }`}
              >
                {item.posterUrl && !brokenSuggestionIds[item.id] ? (
                  <img
                    src={getOptimizedImageUrl(item.posterUrl, 120)}
                    alt={getDescriptivePosterAlt(item)}
                    width={40}
                    height={58}
                    loading="lazy"
                    decoding="async"
                    onError={() => setBrokenSuggestionIds(prev => ({ ...prev, [item.id]: true }))}
                    className="w-10 h-14 rounded-lg object-cover shrink-0 bg-[#19151B]"
                    referrerPolicy="no-referrer"
                  />
                ) : (
                  <div
                    className={`w-10 h-14 rounded-lg border flex items-center justify-center shrink-0 ${
                      isLight ? 'bg-slate-100 border-black/10' : 'bg-[#19151B] border-white/10'
                    }`}
                  >
                    <Film className="w-4 h-4 text-[#B8B4BC]" />
                  </div>
                )}

                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between gap-2">
                    <h4 className={`text-xs font-bold truncate ${isLight ? 'text-slate-900' : 'text-white'}`}>
                      {item.title}
                    </h4>
                    <span className="text-[10px] px-1.5 py-0.5 rounded bg-[#E50935]/15 text-[#E50935] uppercase font-mono shrink-0 font-semibold">
                      {item.type === 'tv' ? 'TV' : 'Movie'}
                    </span>
                  </div>
                  <div className={`flex items-center gap-2 text-[11px] mt-1 ${isLight ? 'text-slate-500' : 'text-[#B8B4BC]'}`}>
                    <span>{item.releaseYear}</span>
                    <span aria-hidden="true">·</span>
                    <span className="flex items-center gap-0.5 text-amber-500 font-semibold">
                      <Star className="w-3 h-3 fill-amber-500" />
                      {item.imdbRating}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="truncate">{(item.genres || []).slice(0, 2).join(', ')}</span>
                  </div>
                </div>
              </button>
            ))}
          </div>
        )}

        <button
          type="button"
          onClick={handleSubmitSearch}
          className={`w-full py-3 px-4 text-xs font-semibold flex items-center justify-between transition-colors border-t min-h-[44px] ${
            isLight
              ? 'bg-slate-50 hover:bg-[#E50935] text-slate-900 hover:text-white border-black/10'
              : 'bg-[#141017] hover:bg-[#E50935] text-white border-white/10'
          }`}
        >
          <span className="truncate">View all results for &quot;{debouncedQuery}&quot;</span>
          <ArrowRight className="w-3.5 h-3.5 shrink-0" />
        </button>
      </div>
    );
  };

  return (
    <header className="fixed top-0 inset-x-0 z-40 px-2.5 sm:px-6 md:px-12 pt-2.5 sm:pt-3 pointer-events-none">
      <div
        className={`pointer-events-auto max-w-[1440px] 2xl:max-w-[1600px] mx-auto rounded-2xl sm:rounded-full transition-all duration-300 relative ${
          isLight
            ? isScrolled
              ? 'bg-white/86 backdrop-blur-2xl backdrop-saturate-150 border border-black/10 shadow-[0_12px_34px_rgba(15,15,25,0.14)]'
              : 'bg-white/76 backdrop-blur-xl backdrop-saturate-150 border border-black/10 shadow-[0_8px_24px_rgba(15,15,25,0.08)]'
            : isScrolled
              ? 'cv-liquid-navbar-scrolled'
              : 'cv-liquid-navbar'
        } px-3.5 sm:px-6 py-2 sm:py-2.5`}
      >
        {/* Subtle Liquid Glass Top Specular Line */}
        {!isLight && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-10 top-0 h-px bg-gradient-to-r from-transparent via-white/35 to-transparent"
          />
        )}
        <div className="flex items-center justify-between gap-2 sm:gap-4 relative z-10">
          {/* Left: Official CINEVERSE MOVIES Logo + Bold CINEVERSE Wordmark */}
          <a
            href="/"
            aria-label="CINEVERSE MOVIES Home"
            onClick={(e) => {
              if (!e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey && e.button === 0) {
                e.preventDefault();
                setCurrentTab('home');
                setMobileMenuOpen(false);
                setMobileSearchOpen(false);
              }
            }}
            className="flex items-center gap-2 sm:gap-2.5 whitespace-nowrap shrink-0 group focus:outline-none"
          >
            {/* Official CINEVERSE MOVIES Logo */}
            <img
              src="/assets/aistudio/icon-192_0c55eb1d.png"
              alt="CINEVERSE MOVIES"
              width={36}
              height={36}
              className="w-8 h-8 sm:w-9 sm:h-9 object-contain shrink-0 rounded-lg shadow-[0_0_14px_rgba(229,9,53,0.45)] transition-transform duration-200 group-hover:scale-105 select-none"
            />
            <span className="text-[17px] sm:text-xl font-black tracking-tight leading-none flex items-center select-none">
              <span className={isLight ? 'text-slate-950' : 'text-white'}>CINE</span>
              <span className="text-transparent bg-clip-text bg-gradient-to-r from-[#A855F7] via-[#C026D3] to-[#E8117F]">VERSE</span>
            </span>
          </a>

          {/* Center: Floating Glass Navigation Pills */}
          <nav
            aria-label="Main navigation"
            className="hidden lg:flex items-center justify-center lg:gap-1.5 xl:gap-2 text-[12px] xl:text-[13px] font-semibold"
          >
            {NAV_ITEMS.map(nav => {
              const Icon = nav.icon;
              const active = currentTab === nav.id;
              return (
                <a
                  key={nav.id}
                  href={nav.href}
                  onClick={(e) => {
                    if (!e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey && e.button === 0) {
                      e.preventDefault();
                      if (nav.id === 'worldwide') {
                        setCountryModalOpen(true);
                      } else {
                        setCurrentTab(nav.id);
                      }
                    }
                  }}
                  className={`lg:px-3 xl:px-4 py-2 rounded-full flex items-center gap-1.5 transition-all duration-200 whitespace-nowrap shrink-0 ${
                    active
                      ? 'cv-liquid-active text-white'
                      : isLight
                        ? 'text-slate-700 hover:text-slate-950 hover:bg-black/5 border border-black/10'
                        : 'text-white/80 hover:text-white bg-white/[0.04] hover:bg-white/[0.09] border border-white/10 hover:border-[#8B5CF6]/50 backdrop-blur-md shadow-[inset_0_1px_0_rgba(255,255,255,0.12)] hover:shadow-[0_0_16px_rgba(139,92,246,0.25)]'
                  }`}
                >
                  <Icon
                    className={`w-3.5 h-3.5 shrink-0 ${
                      active ? 'text-white' : isLight ? 'text-slate-500' : 'text-white/80'
                    }`}
                  />
                  <span>{nav.label}</span>
                  {nav.id === 'watchlist' && watchlist.length > 0 && (
                    <span
                      className={`text-[10px] font-mono px-1.5 py-0.2 rounded-full tabular-nums ${
                        active
                          ? 'bg-white/20 text-white'
                          : isLight
                            ? 'bg-black/10 text-slate-800'
                            : 'bg-white/15 text-white'
                      }`}
                    >
                      {watchlist.length}
                    </span>
                  )}
                </a>
              );
            })}
          </nav>

          {/* Right: Search Bar, Notification Bell & Purple Profile Avatar */}
          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            {/* Desktop / Tablet Live Search Pill */}
            <div className="relative hidden md:block" ref={desktopSearchRef}>
              <div
                className={`flex items-center rounded-full border transition-all duration-200 w-44 lg:w-40 xl:w-56 2xl:w-64 pl-4 pr-2 py-1.5 backdrop-blur-xl ${
                  isLight
                    ? 'bg-white/75 border-black/15 focus-within:border-[#8B5CF6]/70'
                    : 'bg-[#12101F]/85 hover:bg-[#181528] border-white/10 shadow-[inset_0_1px_0_rgba(255,255,255,0.14)] focus-within:border-[#8B5CF6]/70 focus-within:shadow-[0_0_18px_rgba(139,92,246,0.35)]'
                }`}
              >
                <input
                  ref={desktopInputRef}
                  type="text"
                  value={searchInput}
                  onChange={(e) => setSearchInput(e.target.value)}
                  onFocus={() => {
                    if (suggestions.length > 0) setSuggestionsOpen(true);
                  }}
                  onKeyDown={handleKeyDown}
                  placeholder="Search movies, TV shows..."
                  className={`w-full bg-transparent text-xs focus:outline-none ${
                    isLight
                      ? 'text-slate-900 placeholder-slate-500'
                      : 'text-white placeholder-white/50'
                  }`}
                />

                {searchInput && (
                  <button
                    type="button"
                    onClick={() => handleClearSearch(false)}
                    aria-label="Clear Search"
                    className={`p-1 rounded-full shrink-0 ${
                      isLight
                        ? 'text-slate-500 hover:text-slate-900 hover:bg-black/5'
                        : 'text-white/60 hover:text-white hover:bg-white/10'
                    }`}
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}

                <button
                  type="button"
                  onClick={handleSubmitSearch}
                  aria-label="Search catalog"
                  className={`p-1.5 rounded-full transition-colors shrink-0 min-h-[30px] min-w-[30px] flex items-center justify-center ${
                    isLight ? 'text-slate-600 hover:text-slate-950' : 'text-white/80 hover:text-white'
                  }`}
                >
                  <Search className="w-3.5 h-3.5" />
                </button>
              </div>

              {renderSuggestionsDropdown(false)}
            </div>

          {/* Mobile Search Control (< md) — compact button on phones so brand lockup stays full-size */}
          <button
            type="button"
            onClick={() => {
              const next = !mobileSearchOpen;
              setMobileSearchOpen(next);
              setMobileMenuOpen(false);
              setNotificationsOpen(false);
              if (next) {
                setTimeout(() => mobileInputRef.current?.focus(), 60);
              }
            }}
            aria-label={mobileSearchOpen ? 'Close search bar' : 'Open search bar'}
            aria-expanded={mobileSearchOpen}
            className={`md:hidden rounded-full transition-all w-9 h-9 sm:w-36 sm:px-3 sm:gap-1.5 flex items-center justify-center sm:justify-between shrink-0 ${
              mobileSearchOpen
                ? isLight
                  ? 'bg-black/10 text-slate-950 border border-black/15'
                  : 'bg-[#E50935]/20 text-white border border-[#E50935]/60'
                : isLight
                  ? 'bg-white/70 text-slate-600 hover:bg-white/95 border border-black/10'
                  : 'cv-liquid-control text-white'
            }`}
          >
            <span className="hidden sm:inline text-xs text-white/75 truncate">
              {searchInput.trim() ? searchInput : 'Search...'}
            </span>
            {mobileSearchOpen ? (
              <X className="w-4 h-4 shrink-0 text-white" />
            ) : (
              <Search className="w-4 h-4 shrink-0 text-white/90" />
            )}
          </button>

          {/* Notification Bell Popover (Push Alerts Opt-In/Unsubscribe + Live Notifications) */}
          <div className="relative" ref={notificationsRef}>
            <button
              type="button"
              onClick={() => {
                const opening = !notificationsOpen;
                setNotificationsOpen(opening);
                setProfileDropdownOpen(false);
                if (opening) {
                  setNotificationsFeed(markAllNotificationsRead());
                }
              }}
              aria-label="Notifications and release alerts"
              className={`relative w-9 h-9 sm:w-10 sm:h-10 rounded-full flex items-center justify-center transition-all ${
                notificationsOpen
                  ? 'cv-liquid-active text-white'
                  : isLight
                    ? 'bg-white/60 text-slate-700 hover:bg-white/90 border border-black/10'
                    : 'bg-white/[0.04] hover:bg-white/[0.1] border border-white/10 hover:border-[#8B5CF6]/60 text-white/90 hover:text-white hover:shadow-[0_0_16px_rgba(139,92,246,0.3)]'
              }`}
            >
              <Bell className="w-4 h-4 fill-white/90 text-white/90" />
              {unreadNotificationCount > 0 && (
                <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-[#E50935] border-2 border-[#0B0914] text-[10px] font-extrabold text-white flex items-center justify-center tabular-nums shadow-[0_0_10px_rgba(229,9,53,0.85)]">
                  {unreadNotificationCount}
                </span>
              )}
            </button>

            {notificationsOpen && (
              <div
                className={`fixed inset-x-3 top-[66px] sm:inset-x-auto sm:top-auto sm:absolute sm:right-0 sm:mt-2.5 w-auto sm:w-96 backdrop-blur-2xl border rounded-2xl p-3.5 shadow-2xl z-50 flex flex-col gap-3 max-h-[75vh] overflow-y-auto ${
                  isLight
                    ? 'bg-white/95 border-black/10 text-slate-900'
                    : 'bg-[#0C0D18]/96 border-[#8B5CF6]/35 text-white'
                }`}
              >
                {/* Web Push Subscription Control Panel */}
                <div className="rounded-xl p-3 bg-gradient-to-r from-[#E50935]/12 via-[#3B82F6]/10 to-[#8B5CF6]/14 border border-white/12 flex flex-col gap-2">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      {pushState?.subscribed ? (
                        <Bell className="w-4 h-4 text-emerald-400 shrink-0" />
                      ) : (
                        <BellOff className="w-4 h-4 text-[#F04478] shrink-0" />
                      )}
                      <span className="text-xs font-bold truncate">
                        {pushState?.subscribed ? 'Release Alerts Active' : 'Release Push Alerts'}
                      </span>
                    </div>

                    <button
                      type="button"
                      onClick={handleTogglePushSubscription}
                      disabled={pushBusy}
                      className={`px-3 py-1 rounded-full text-[11px] font-bold transition-all shrink-0 ${
                        pushState?.subscribed
                          ? 'bg-white/10 hover:bg-red-500/25 border border-white/20 text-white'
                          : 'bg-[#E50935] hover:bg-[#C8102E] text-white shadow-[0_4px_12px_rgba(229,9,53,0.5)]'
                      }`}
                    >
                      {pushBusy
                        ? 'Updating...'
                        : pushState?.subscribed
                          ? 'Unsubscribe'
                          : 'Enable Alerts'}
                    </button>
                  </div>

                  {/* Topic Preferences */}
                  <div className="flex flex-wrap items-center gap-1.5">
                    {(
                      [
                        { id: 'movies', label: 'Movies' },
                        { id: 'tv', label: 'TV Series' },
                        { id: 'web-series', label: 'Web Series' },
                        { id: 'episodes', label: 'Episodes' }
                      ] as const
                    ).map(cat => {
                      const checked = (pushState?.topics || ['movies', 'tv', 'web-series', 'episodes']).includes(cat.id);
                      return (
                        <button
                          key={cat.id}
                          type="button"
                          onClick={() => handleToggleTopic(cat.id)}
                          className={`px-2 py-0.5 rounded-full text-[10px] font-semibold border transition-colors flex items-center gap-1 ${
                            checked
                              ? 'bg-[#3B82F6]/20 border-[#3B82F6]/50 text-white'
                              : 'bg-white/5 border-white/10 text-white/55'
                          }`}
                        >
                          {checked && <Check className="w-2.5 h-2.5 text-[#60A5FA]" />}
                          <span>{cat.label}</span>
                        </button>
                      );
                    })}
                  </div>

                  {pushFeedback && (
                    <p className="text-[11px] text-[#93C5FD] leading-snug">{pushFeedback}</p>
                  )}
                </div>

                <div className="flex items-center justify-between px-1">
                  <span className="text-xs font-bold uppercase tracking-wider text-[#F04478]">
                    {notificationsFeed.length > 0 ? 'Recent Alerts & Releases' : 'Latest on CINEVERSE'}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setNotificationsOpen(false);
                      setCurrentTab('trending');
                    }}
                    className="text-[11px] font-semibold text-[#B8B4BC] hover:text-white"
                  >
                    View Trending →
                  </button>
                </div>

                {notificationsFeed.length > 0 && (
                  <div className="flex flex-col divide-y divide-white/10 max-h-48 overflow-y-auto">
                    {notificationsFeed.slice(0, 5).map(notif => (
                      <button
                        key={notif.id}
                        type="button"
                        onClick={() => {
                          setNotificationsOpen(false);
                          window.dispatchEvent(
                            new CustomEvent(NOTIFICATION_EVENTS.NAVIGATE, {
                              detail: { url: notif.url || '/' }
                            })
                          );
                        }}
                        className="flex items-center gap-3 py-2 px-1.5 rounded-lg hover:bg-white/5 text-left transition-colors"
                      >
                        {notif.posterUrl ? (
                          <img
                            src={getOptimizedImageUrl(notif.posterUrl, 100)}
                            alt={notif.title}
                            className="w-9 h-12 rounded object-cover shrink-0 bg-neutral-900"
                            referrerPolicy="no-referrer"
                          />
                        ) : (
                          <div className="w-9 h-12 rounded bg-neutral-900 flex items-center justify-center shrink-0">
                            <Bell className="w-4 h-4 text-[#E50935]" />
                          </div>
                        )}
                        <div className="min-w-0 flex-1">
                          <div className="text-xs font-bold truncate">{notif.title}</div>
                          <div className="text-[11px] text-[#B8B4BC] line-clamp-1">{notif.message}</div>
                        </div>
                      </button>
                    ))}
                  </div>
                )}

                {/* Streaming Platform Tip */}
                <div className="rounded-xl overflow-hidden">
                  <AnnouncementBar />
                </div>

                <div className="flex flex-col divide-y divide-white/10">
                  {recentPublished.map(item => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => handleSelectSuggestion(item)}
                      className="flex items-center gap-3 py-2 px-1.5 rounded-lg hover:bg-white/5 text-left transition-colors"
                    >
                      {item.posterUrl ? (
                        <img
                          src={getOptimizedImageUrl(item.posterUrl, 100)}
                          alt={item.title}
                          className="w-9 h-12 rounded object-cover shrink-0 bg-neutral-900"
                          referrerPolicy="no-referrer"
                        />
                      ) : (
                        <div className="w-9 h-12 rounded bg-neutral-900 flex items-center justify-center shrink-0">
                          <Film className="w-4 h-4 text-[#E50935]" />
                        </div>
                      )}
                      <div className="min-w-0 flex-1">
                        <div className="text-xs font-bold truncate">{item.title}</div>
                        <div className="text-[11px] text-[#B8B4BC] truncate">
                          {item.releaseYear} · {(item.genres || []).slice(0, 2).join(', ')}
                        </div>
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* User Profile / Purple Avatar Circle + Chevron */}
          <div className="relative" ref={dropdownRef}>
            <button
              type="button"
              onClick={() => {
                setProfileDropdownOpen(prev => !prev);
                setNotificationsOpen(false);
              }}
              aria-label={user ? 'User Profile Menu' : 'Account and Preferences Menu'}
              className="flex items-center gap-1.5 rounded-full focus:outline-none focus-visible:ring-2 focus-visible:ring-[#8B5CF6] group cursor-pointer"
            >
              {user?.avatar ? (
                <img
                  src={user.avatar}
                  alt={`${user.name} profile avatar`}
                  width={40}
                  height={40}
                  decoding="async"
                  className="w-9 h-9 sm:w-10 sm:h-10 rounded-full object-cover border-2 border-[#8B5CF6] hover:border-[#D946EF] shadow-[0_0_14px_rgba(139,92,246,0.5)] transition-all"
                  referrerPolicy="no-referrer"
                />
              ) : (
                <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-full bg-gradient-to-br from-[#7C3AED] to-[#A855F7] border border-white/30 flex items-center justify-center text-sm font-black text-white shadow-[0_0_16px_rgba(139,92,246,0.5)] transition-all group-hover:scale-105">
                  {user ? (user.name?.[0] || user.email?.[0] || 'N').toUpperCase() : 'N'}
                </div>
              )}
              <ChevronDown className={`w-3.5 h-3.5 ${isLight ? 'text-slate-700' : 'text-white/80'} group-hover:text-white transition-colors`} />
            </button>

            {profileDropdownOpen && (
              <div
                className={`absolute right-0 mt-2 w-64 backdrop-blur-2xl border rounded-2xl p-2 shadow-2xl flex flex-col gap-1 z-50 ${
                  isLight
                    ? 'bg-white/95 border-black/10 text-slate-900'
                    : 'bg-[#101016]/95 border-white/15 text-white'
                }`}
              >
                {user ? (
                  <>
                    <div
                      className={`px-3 py-2.5 border-b flex flex-col gap-0.5 ${
                        isLight ? 'border-black/10' : 'border-white/10'
                      }`}
                    >
                      <span className="text-sm font-bold truncate">{user.name}</span>
                      <span className={`text-xs truncate ${isLight ? 'text-slate-500' : 'text-[#B8B4BC]'}`}>
                        {user.email}
                      </span>
                    </div>

                    <button
                      type="button"
                      onClick={() => { setCurrentTab('profile'); setProfileDropdownOpen(false); }}
                      className={`flex items-center gap-3 px-3 py-2.5 rounded-xl text-xs font-medium transition-colors text-left min-h-[42px] ${
                        isLight ? 'text-slate-700 hover:bg-black/5' : 'text-[#B8B4BC] hover:text-white hover:bg-white/5'
                      }`}
                    >
                      <UserIcon className="w-4 h-4 text-[#E50935]" />
                      <span>My Profile</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => { setCurrentTab('watchlist'); setProfileDropdownOpen(false); }}
                      className={`flex items-center gap-3 px-3 py-2.5 rounded-xl text-xs font-medium transition-colors text-left min-h-[42px] ${
                        isLight ? 'text-slate-700 hover:bg-black/5' : 'text-[#B8B4BC] hover:text-white hover:bg-white/5'
                      }`}
                    >
                      <Bookmark className="w-4 h-4 text-[#E50935]" />
                      <span>My Watchlist ({watchlist.length})</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => { setCurrentTab('home'); setProfileDropdownOpen(false); }}
                      className={`flex items-center gap-3 px-3 py-2.5 rounded-xl text-xs font-medium transition-colors text-left min-h-[42px] ${
                        isLight ? 'text-slate-700 hover:bg-black/5' : 'text-[#B8B4BC] hover:text-white hover:bg-white/5'
                      }`}
                    >
                      <Clock className="w-4 h-4 text-[#F04478]" />
                      <span>Continue Watching</span>
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    onClick={() => { openAuthModal(); setProfileDropdownOpen(false); }}
                    className="flex items-center gap-3 px-3 py-2.5 rounded-xl text-xs font-bold bg-[#E50935] hover:bg-[#C8102E] text-white transition-colors text-left min-h-[42px]"
                  >
                    <LogIn className="w-4 h-4" />
                    <span>Sign In / Create Account</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => { setCurrentTab('subscription'); setProfileDropdownOpen(false); }}
                  className={`flex items-center gap-3 px-3 py-2.5 rounded-xl text-xs font-medium transition-colors text-left min-h-[42px] ${
                    isLight ? 'text-slate-700 hover:bg-black/5' : 'text-[#B8B4BC] hover:text-white hover:bg-white/5'
                  }`}
                >
                  <Crown className="w-4 h-4 text-[#E50935]" />
                  <span>Subscription Plans</span>
                </button>

                <button
                  type="button"
                  onClick={() => { setCountryModalOpen(true); setProfileDropdownOpen(false); }}
                  className={`flex items-center justify-between px-3 py-2.5 rounded-xl text-xs font-medium transition-colors text-left min-h-[42px] ${
                    isLight ? 'text-slate-700 hover:bg-black/5' : 'text-[#B8B4BC] hover:text-white hover:bg-white/5'
                  }`}
                >
                  <span className="flex items-center gap-3">
                    <Globe className="w-4 h-4 text-[#E50935]" />
                    <span>Region / Country</span>
                  </span>
                  <span className="text-[11px] font-bold flex items-center gap-1.5">
                    {selectedCountry ? (
                      <>
                        <CountryFlag code={selectedCountry.code} name={selectedCountry.name} className="w-4 h-3 rounded-[2px] overflow-hidden" />
                        <span>{selectedCountry.code}</span>
                      </>
                    ) : (
                      <span>Global</span>
                    )}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={toggleTheme}
                  className={`flex items-center justify-between px-3 py-2.5 rounded-xl text-xs font-medium transition-colors text-left min-h-[42px] ${
                    isLight ? 'text-slate-700 hover:bg-black/5' : 'text-[#B8B4BC] hover:text-white hover:bg-white/5'
                  }`}
                >
                  <span className="flex items-center gap-3">
                    {isLight ? <Moon className="w-4 h-4 text-[#E50935]" /> : <Sun className="w-4 h-4 text-[#E50935]" />}
                    <span>Appearance</span>
                  </span>
                  <span className="text-[11px] opacity-75">{isLight ? 'Light' : 'Dark'}</span>
                </button>

                {isAdmin && (
                  <button
                    type="button"
                    onClick={() => { setCurrentTab('admin'); setProfileDropdownOpen(false); }}
                    className={`flex items-center gap-3 px-3 py-2.5 rounded-xl text-xs font-bold border transition-colors text-left min-h-[42px] ${
                      isLight
                        ? 'text-amber-700 bg-amber-50 hover:bg-amber-100 border-amber-200'
                        : 'text-amber-300 bg-[#19151B] hover:bg-[#E50935]/20 border-[#E50935]/35'
                    }`}
                  >
                    <ShieldCheck className="w-4 h-4 text-amber-500" />
                    <span>Admin CMS Dashboard</span>
                  </button>
                )}

                {user && (
                  <>
                    <div className={`h-px my-1 ${isLight ? 'bg-black/10' : 'bg-white/10'}`} />
                    <button
                      type="button"
                      onClick={() => { signOut(); setProfileDropdownOpen(false); }}
                      className="flex items-center gap-3 px-3 py-2.5 rounded-xl text-xs font-medium text-[#E50935] hover:bg-[#E50935]/10 transition-colors text-left min-h-[42px]"
                    >
                      <LogOut className="w-4 h-4" />
                      <span>Sign Out</span>
                    </button>
                  </>
                )}
              </div>
            )}
          </div>

          {/* Mobile / Tablet Menu Toggle (< lg) */}
          <button
            type="button"
            onClick={() => {
              setMobileMenuOpen(!mobileMenuOpen);
              setMobileSearchOpen(false);
              setNotificationsOpen(false);
            }}
            aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
            className={`lg:hidden rounded-xl transition-all min-h-[40px] min-w-[40px] flex items-center justify-center ${
              isLight
                ? 'bg-white/60 text-slate-800 hover:bg-white/90 border border-black/10'
                : 'cv-liquid-control text-white'
            }`}
          >
            {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {/* Dedicated Full-Width Mobile Search Interface (< md) */}
      {mobileSearchOpen && (
        <div
          ref={mobileSearchRef}
          className={`md:hidden pt-3 pb-1 border-t mt-2.5 animate-in fade-in duration-150 ${
            isLight ? 'border-black/10' : 'border-white/10'
          }`}
        >
          <div
            className={`relative flex items-center rounded-full border ${
              isLight
                ? 'bg-slate-100 border-black/15 focus-within:border-[#E50935]'
                : 'bg-white/5 border-white/20 focus-within:border-[#E50935]'
            }`}
          >
            <Search className="w-4 h-4 text-[#E50935] ml-3.5 shrink-0" />
            <input
              ref={mobileInputRef}
              type="search"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder="Search movies, TV shows..."
              className={`w-full bg-transparent text-base px-3 py-2 focus:outline-none ${
                isLight ? 'text-slate-900 placeholder-slate-500' : 'text-white placeholder-white/50'
              }`}
            />
            {searchInput ? (
              <button
                type="button"
                onClick={() => handleClearSearch(true)}
                aria-label="Clear mobile search"
                className={`p-2 mr-1 min-h-[42px] min-w-[42px] flex items-center justify-center ${
                  isLight ? 'text-slate-500 hover:text-slate-900' : 'text-white/70 hover:text-white'
                }`}
              >
                <X className="w-4 h-4" />
              </button>
            ) : (
              <button
                type="button"
                onClick={handleSubmitSearch}
                aria-label="Open full search"
                className="px-3.5 py-2 mr-1 text-xs font-semibold text-[#E50935] min-h-[42px] flex items-center shrink-0"
              >
                Filters
              </button>
            )}
          </div>

          {renderSuggestionsDropdown(true)}
        </div>
      )}

      {/* Purpose-Built Mobile Navigation Menu Drawer (< lg) */}
      {mobileMenuOpen && (
        <nav
          aria-label="Mobile navigation"
          className={`lg:hidden absolute top-full left-0 right-0 backdrop-blur-2xl border-b px-4 sm:px-6 py-4 flex flex-col gap-1.5 shadow-2xl max-h-[82vh] overflow-y-auto ${
            isLight
              ? 'bg-white/95 border-black/10 text-slate-900'
              : 'bg-[#050509]/95 border-white/10 text-white'
          }`}
        >
          {NAV_ITEMS.map(nav => {
            const Icon = nav.icon;
            const active = currentTab === nav.id;
            return (
              <a
                key={nav.id}
                href={nav.href}
                onClick={(e) => {
                  if (!e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey && e.button === 0) {
                    e.preventDefault();
                    if (nav.id === 'worldwide') {
                      setCountryModalOpen(true);
                    } else {
                      setCurrentTab(nav.id);
                    }
                    setMobileMenuOpen(false);
                  }
                }}
                className={`text-left py-3 px-4 rounded-xl text-sm font-semibold transition-colors min-h-[48px] flex items-center justify-between ${
                  active
                    ? 'bg-gradient-to-r from-[#9E0E2A] to-[#6A0C20] border border-[#E50935]/50 text-white'
                    : isLight
                      ? 'text-slate-600 hover:bg-black/5 hover:text-slate-950'
                      : 'text-white/80 hover:bg-white/5 hover:text-white'
                }`}
              >
                <span className="flex items-center gap-3">
                  <Icon className="w-4 h-4" />
                  <span>{nav.label}</span>
                </span>
                {nav.id === 'watchlist' && (
                  <span className="text-xs px-2.5 py-0.5 rounded-full bg-white/15 tabular-nums">
                    {watchlist.length}
                  </span>
                )}
              </a>
            );
          })}

          <div className={`h-px my-1 ${isLight ? 'bg-black/10' : 'bg-white/10'}`} />

          <button
            type="button"
            onClick={() => { setCountryModalOpen(true); setMobileMenuOpen(false); }}
            className={`text-left py-3 px-4 rounded-xl text-sm font-semibold transition-colors min-h-[48px] flex items-center justify-between ${
              isLight ? 'text-slate-700 hover:bg-black/5' : 'text-white/80 hover:bg-white/5'
            }`}
          >
            <span className="flex items-center gap-3">
              {selectedCountry ? (
                <CountryFlag code={selectedCountry.code} name={selectedCountry.name} className="w-5 h-3.5 rounded-[2px] overflow-hidden" />
              ) : (
                <Globe className="w-4 h-4 text-[#E50935]" />
              )}
              <span>Worldwide Cinema</span>
            </span>
            <span className={`text-xs font-bold px-2 py-0.5 rounded ${isLight ? 'bg-black/5 text-slate-800' : 'bg-white/10 text-white'}`}>
              {selectedCountry ? selectedCountry.name : 'Worldwide'}
            </span>
          </button>

          <button
            type="button"
            onClick={toggleTheme}
            className={`text-left py-3 px-4 rounded-xl text-sm font-semibold transition-colors min-h-[48px] flex items-center justify-between ${
              isLight ? 'text-slate-700 hover:bg-black/5' : 'text-white/80 hover:bg-white/5'
            }`}
          >
            <span className="flex items-center gap-3">
              {isLight ? <Moon className="w-4 h-4 text-[#E50935]" /> : <Sun className="w-4 h-4 text-[#E50935]" />}
              <span>Appearance</span>
            </span>
            <span className="text-xs font-mono opacity-75">
              {isLight ? 'Light Mode' : 'Dark Mode'}
            </span>
          </button>

          {user ? (
            <button
              type="button"
              onClick={() => { setCurrentTab('profile'); setMobileMenuOpen(false); }}
              className={`text-left py-3 px-4 rounded-xl text-sm font-semibold transition-colors min-h-[48px] flex items-center justify-between ${
                isLight ? 'text-slate-700 hover:bg-black/5' : 'text-white/80 hover:bg-white/5'
              }`}
            >
              <span className="flex items-center gap-3 min-w-0">
                <UserIcon className="w-4 h-4 text-[#E50935] shrink-0" />
                <span className="truncate">{user.name}</span>
              </span>
              <span className="text-xs opacity-70">Profile</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => { openAuthModal(); setMobileMenuOpen(false); }}
              className={`text-left py-3 px-4 rounded-xl text-sm font-semibold transition-colors min-h-[48px] flex items-center gap-3 ${
                isLight ? 'text-slate-900 hover:bg-black/5' : 'text-white hover:bg-white/5'
              }`}
            >
              <LogIn className="w-4 h-4 text-[#E50935]" />
              <span>Sign In / Account</span>
            </button>
          )}

          {isAdmin && (
            <button
              type="button"
              onClick={() => { setCurrentTab('admin'); setMobileMenuOpen(false); }}
              className="text-left py-3 px-4 rounded-xl text-sm font-bold border text-amber-300 bg-[#19151B] border-[#E50935]/35 flex items-center gap-3 mt-1 min-h-[48px]"
            >
              <ShieldCheck className="w-4 h-4" />
              <span>Admin Dashboard</span>
            </button>
          )}

          {user && (
            <button
              type="button"
              onClick={() => { signOut(); setMobileMenuOpen(false); }}
              className="text-left py-3 px-4 rounded-xl text-sm font-semibold text-[#E50935] hover:bg-[#E50935]/10 min-h-[48px] flex items-center gap-3"
            >
              <LogOut className="w-4 h-4" />
              <span>Sign Out</span>
            </button>
          )}
        </nav>
      )}

      {/* Worldwide Country Selector Modal */}
      <CountrySelectorModal
        isOpen={countryModalOpen}
        onClose={() => setCountryModalOpen(false)}
        onNavigateToCountry={onNavigateToCountry}
        onNavigateToWorldCinema={onNavigateToWorldCinema}
      />
      </div>
    </header>
  );
};
