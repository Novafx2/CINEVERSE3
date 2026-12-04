import React, { useState, useRef, useEffect, useMemo } from 'react';
import {
  Search, Bookmark, User as UserIcon, Film, LogIn, Menu, X,
  LogOut, Clock, ShieldCheck, Star, ArrowRight, Home, Tv,
  Crown, Sun, Moon
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { MovieItem } from '../types/movie';
import { getLiveSuggestions } from '../services/searchService';
import { getDescriptivePosterAlt, getOptimizedImageUrl } from '../utils/seoImage';

interface NavbarProps {
  currentTab: string;
  setCurrentTab: (tab: string) => void;
  onSearchClick: () => void;
  movies?: MovieItem[];
  onSelectMovie?: (movie: MovieItem) => void;
  onSearchSubmit?: (query: string) => void;
}

const NAV_ITEMS = [
  { id: 'home', href: '/', label: 'Home', icon: Home },
  { id: 'movies', href: '/movies', label: 'Movies', icon: Film },
  { id: 'tv', href: '/tv-series', label: 'TV Shows', icon: Tv },
  { id: 'watchlist', href: '/watchlist', label: 'My List', icon: Bookmark },
  { id: 'subscription', href: '/subscription', label: 'Subscription', icon: Crown }
] as const;

export const Navbar: React.FC<NavbarProps> = ({
  currentTab,
  setCurrentTab,
  onSearchClick,
  movies = [],
  onSelectMovie,
  onSearchSubmit
}) => {
  const { user, watchlist, openAuthModal, signOut, isAdmin } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const isLight = theme === 'light';

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [mobileSearchOpen, setMobileSearchOpen] = useState(false);
  const [profileDropdownOpen, setProfileDropdownOpen] = useState(false);
  const [isScrolled, setIsScrolled] = useState(false);
  const [brokenSuggestionIds, setBrokenSuggestionIds] = useState<Record<string, boolean>>({});

  // Live search bar & autocomplete state
  const [searchInput, setSearchInput] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [suggestionsOpen, setSuggestionsOpen] = useState(false);
  const [highlightedIndex, setHighlightedIndex] = useState(-1);

  const dropdownRef = useRef<HTMLDivElement>(null);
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
    const handler = setTimeout(() => {
      setDebouncedQuery(searchInput.trim());
    }, 160);
    return () => clearTimeout(handler);
  }, [searchInput]);

  const suggestions = useMemo(() => {
    return getLiveSuggestions(movies, debouncedQuery, 6);
  }, [movies, debouncedQuery]);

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
            : 'bg-[#141017]/95 border-white/15 shadow-2xl shadow-black/80'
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
              : 'bg-[#19151B] hover:bg-[#E50935] text-white border-white/10'
          }`}
        >
          <span className="truncate">View all results for &quot;{debouncedQuery}&quot;</span>
          <ArrowRight className="w-3.5 h-3.5 shrink-0" />
        </button>
      </div>
    );
  };

  return (
    <header
      className={`sticky top-0 z-40 transition-all duration-300 border-b ${
        isLight
          ? isScrolled
            ? 'bg-white/85 backdrop-blur-2xl border-black/10 shadow-[0_8px_30px_rgba(15,15,25,0.08)]'
            : 'bg-white/70 backdrop-blur-xl border-black/10'
          : isScrolled
            ? 'bg-[#09090D]/75 backdrop-blur-2xl border-white/10 shadow-[0_12px_36px_-14px_rgba(0,0,0,0.85)]'
            : 'bg-[#09090D]/45 backdrop-blur-xl border-white/10'
      } px-3.5 sm:px-6 py-2.5`}
    >
      <div className="max-w-7xl mx-auto flex items-center justify-between gap-2 sm:gap-4 lg:gap-6">
        {/* Left: Brand Wordmark & Logo */}
        <a
          href="/"
          onClick={(e) => {
            if (!e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey && e.button === 0) {
              e.preventDefault();
              setCurrentTab('home');
              setMobileMenuOpen(false);
              setMobileSearchOpen(false);
            }
          }}
          className={`flex items-center gap-2.5 whitespace-nowrap shrink-0 group focus:outline-none min-h-[42px] ${
            isLight ? 'text-slate-900' : 'text-white'
          }`}
        >
          <img
            src="/icon-192.png"
            alt="Cinverse Movies logo"
            width={34}
            height={34}
            decoding="async"
            className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl object-cover border border-white/15 group-hover:scale-105 transition-transform"
          />
          <span
            className={`font-cinema text-2xl sm:text-[26px] tracking-[0.08em] ${
              isLight ? 'text-slate-900' : 'text-white'
            }`}
          >
            CINEVERSE
          </span>
        </a>

        {/* Center: Clean Transparent Desktop Navigation Links (No Solid Red Buttons) */}
        <nav
          aria-label="Main navigation"
          className="hidden lg:flex items-center justify-center gap-5 xl:gap-7 text-[13px] font-medium"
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
                    setCurrentTab(nav.id);
                  }
                }}
                className={`relative py-2 px-1 flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 ${
                  active
                    ? isLight
                      ? 'text-slate-950 font-semibold'
                      : 'text-white font-semibold'
                    : isLight
                      ? 'text-slate-600 hover:text-slate-950'
                      : 'text-white/75 hover:text-white'
                }`}
              >
                <Icon
                  className={`w-3.5 h-3.5 transition-colors ${
                    active ? 'text-[#E50935]' : 'opacity-80'
                  }`}
                />
                <span>{nav.label}</span>
                {nav.id === 'watchlist' && watchlist.length > 0 && (
                  <span
                    className={`text-[10px] font-mono px-1.5 py-0.2 rounded-full ${
                      isLight
                        ? 'bg-black/5 text-slate-700'
                        : 'bg-white/10 text-white/90'
                    }`}
                  >
                    {watchlist.length}
                  </span>
                )}
                {active && (
                  <span
                    aria-hidden="true"
                    className="absolute inset-x-0 -bottom-0.5 h-[2px] rounded-full bg-[#E50935]"
                  />
                )}
              </a>
            );
          })}
        </nav>

        {/* Right: Search Bar, Theme Toggle, Profile / Account & Mobile Controls */}
        <div className="flex items-center gap-1.5 sm:gap-2.5 shrink-0">
          {/* Desktop / Tablet Live Search Input */}
          <div className="relative hidden md:block" ref={desktopSearchRef}>
            <div
              className={`flex items-center rounded-xl border transition-all duration-200 w-48 lg:w-56 xl:w-64 ${
                isLight
                  ? 'bg-black/[0.04] border-black/10 focus-within:border-[#E50935]/70 focus-within:bg-white'
                  : 'bg-white/[0.06] border-white/15 focus-within:border-white/35 focus-within:bg-black/45'
              }`}
            >
              <button
                type="button"
                onClick={() => desktopInputRef.current?.focus()}
                aria-label="Focus search input"
                className={`p-2 transition-colors shrink-0 min-h-[38px] min-w-[38px] flex items-center justify-center ${
                  isLight ? 'text-slate-500 hover:text-slate-900' : 'text-white/70 hover:text-white'
                }`}
              >
                <Search className="w-4 h-4" />
              </button>

              <input
                ref={desktopInputRef}
                type="text"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                onFocus={() => {
                  if (suggestions.length > 0) setSuggestionsOpen(true);
                }}
                onKeyDown={handleKeyDown}
                placeholder="Search movies..."
                className={`w-full bg-transparent text-xs focus:outline-none pr-7 ${
                  isLight
                    ? 'text-slate-900 placeholder-slate-500'
                    : 'text-white placeholder-white/55'
                }`}
              />

              {searchInput && (
                <button
                  type="button"
                  onClick={() => handleClearSearch(false)}
                  aria-label="Clear Search"
                  className={`absolute right-1.5 p-1 rounded-full ${
                    isLight
                      ? 'text-slate-500 hover:text-slate-900 hover:bg-black/5'
                      : 'text-white/70 hover:text-white hover:bg-white/10'
                  }`}
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            {renderSuggestionsDropdown(false)}
          </div>

          {/* Mobile Search Icon Button (< md) */}
          <button
            type="button"
            onClick={() => {
              const next = !mobileSearchOpen;
              setMobileSearchOpen(next);
              setMobileMenuOpen(false);
              if (next) {
                setTimeout(() => mobileInputRef.current?.focus(), 60);
              }
            }}
            aria-label={mobileSearchOpen ? 'Close search bar' : 'Open search bar'}
            aria-expanded={mobileSearchOpen}
            className={`md:hidden rounded-xl transition-colors min-h-[42px] min-w-[42px] flex items-center justify-center ${
              mobileSearchOpen
                ? isLight
                  ? 'bg-black/10 text-slate-950'
                  : 'bg-white/15 text-white'
                : isLight
                  ? 'text-slate-700 hover:bg-black/5 hover:text-slate-950'
                  : 'text-white/85 hover:bg-white/10 hover:text-white'
            }`}
          >
            {mobileSearchOpen ? <X className="w-4 h-4" /> : <Search className="w-4 h-4" />}
          </button>

          {/* Dark / Light Theme Toggle */}
          <button
            type="button"
            onClick={toggleTheme}
            aria-label={isLight ? 'Switch to Dark Mode' : 'Switch to Light Mode'}
            title={isLight ? 'Switch to Dark Mode' : 'Switch to Light Mode'}
            className={`rounded-xl transition-colors min-h-[42px] min-w-[42px] flex items-center justify-center ${
              isLight
                ? 'text-slate-700 hover:bg-black/5 hover:text-slate-950'
                : 'text-white/85 hover:bg-white/10 hover:text-white'
            }`}
          >
            {isLight ? <Moon className="w-4 h-4" /> : <Sun className="w-4 h-4" />}
          </button>

          {/* User Profile / Account Icon */}
          {user ? (
            <div className="relative" ref={dropdownRef}>
              <button
                type="button"
                onClick={() => setProfileDropdownOpen(!profileDropdownOpen)}
                aria-label="User Profile Menu"
                className={`flex items-center gap-2 px-2 py-1.5 rounded-xl transition-colors focus:outline-none min-h-[42px] min-w-[42px] justify-center ${
                  isLight
                    ? 'hover:bg-black/5 text-slate-900'
                    : 'hover:bg-white/10 text-white'
                }`}
              >
                {user.avatar ? (
                  <img
                    src={user.avatar}
                    alt={`${user.name} profile avatar`}
                    width={28}
                    height={28}
                    decoding="async"
                    className="w-7 h-7 rounded-full object-cover border border-white/20"
                    referrerPolicy="no-referrer"
                  />
                ) : (
                  <div
                    className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold border ${
                      isLight
                        ? 'bg-slate-200 text-slate-900 border-black/15'
                        : 'bg-white/15 text-white border-white/20'
                    }`}
                  >
                    {user.name?.[0] || user.email?.[0] || 'U'}
                  </div>
                )}
                <span className="text-xs font-semibold hidden xl:inline max-w-[100px] truncate">
                  {user.name.split(' ')[0]}
                </span>
              </button>

              {profileDropdownOpen && (
                <div
                  className={`absolute right-0 mt-2 w-64 backdrop-blur-2xl border rounded-2xl p-2 shadow-2xl flex flex-col gap-1 z-50 ${
                    isLight
                      ? 'bg-white/95 border-black/10 text-slate-900'
                      : 'bg-[#141017]/95 border-white/15 text-white'
                  }`}
                >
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
                    className={`flex items-center gap-3 px-3 py-2.5 rounded-xl text-xs font-medium transition-colors text-left min-h-[44px] ${
                      isLight
                        ? 'text-slate-700 hover:text-slate-950 hover:bg-black/5'
                        : 'text-[#B8B4BC] hover:text-white hover:bg-white/5'
                    }`}
                  >
                    <UserIcon className="w-4 h-4 text-[#E50935]" />
                    <span>My Profile</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => { setCurrentTab('watchlist'); setProfileDropdownOpen(false); }}
                    className={`flex items-center gap-3 px-3 py-2.5 rounded-xl text-xs font-medium transition-colors text-left min-h-[44px] ${
                      isLight
                        ? 'text-slate-700 hover:text-slate-950 hover:bg-black/5'
                        : 'text-[#B8B4BC] hover:text-white hover:bg-white/5'
                    }`}
                  >
                    <Bookmark className="w-4 h-4 text-[#E50935]" />
                    <span>My List ({watchlist.length})</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => { setCurrentTab('subscription'); setProfileDropdownOpen(false); }}
                    className={`flex items-center gap-3 px-3 py-2.5 rounded-xl text-xs font-medium transition-colors text-left min-h-[44px] ${
                      isLight
                        ? 'text-slate-700 hover:text-slate-950 hover:bg-black/5'
                        : 'text-[#B8B4BC] hover:text-white hover:bg-white/5'
                    }`}
                  >
                    <Crown className="w-4 h-4 text-[#E50935]" />
                    <span>Subscription Plans</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => { setCurrentTab('home'); setProfileDropdownOpen(false); }}
                    className={`flex items-center gap-3 px-3 py-2.5 rounded-xl text-xs font-medium transition-colors text-left min-h-[44px] ${
                      isLight
                        ? 'text-slate-700 hover:text-slate-950 hover:bg-black/5'
                        : 'text-[#B8B4BC] hover:text-white hover:bg-white/5'
                    }`}
                  >
                    <Clock className="w-4 h-4 text-[#F04478]" />
                    <span>Continue Watching</span>
                  </button>

                  {isAdmin && (
                    <button
                      type="button"
                      onClick={() => { setCurrentTab('admin'); setProfileDropdownOpen(false); }}
                      className={`flex items-center gap-3 px-3 py-2.5 rounded-xl text-xs font-bold border transition-colors text-left min-h-[44px] ${
                        isLight
                          ? 'text-amber-700 bg-amber-50 hover:bg-amber-100 border-amber-200'
                          : 'text-amber-300 bg-[#19151B] hover:bg-[#E50935]/20 border-[#E50935]/35'
                      }`}
                    >
                      <ShieldCheck className="w-4 h-4 text-amber-500" />
                      <span>Admin CMS Dashboard</span>
                    </button>
                  )}

                  <div className={`h-px my-1 ${isLight ? 'bg-black/10' : 'bg-white/10'}`} />

                  <button
                    type="button"
                    onClick={() => { signOut(); setProfileDropdownOpen(false); }}
                    className="flex items-center gap-3 px-3 py-2.5 rounded-xl text-xs font-medium text-[#E50935] hover:bg-[#E50935]/10 transition-colors text-left min-h-[44px]"
                  >
                    <LogOut className="w-4 h-4" />
                    <span>Sign Out</span>
                  </button>
                </div>
              )}
            </div>
          ) : (
            <button
              type="button"
              onClick={openAuthModal}
              aria-label="Sign In or Account"
              className={`px-2.5 sm:px-3 py-2 rounded-xl text-xs font-semibold transition-colors whitespace-nowrap flex items-center gap-1.5 min-h-[42px] border ${
                isLight
                  ? 'text-slate-800 hover:text-slate-950 border-black/10 hover:bg-black/5'
                  : 'text-white/90 hover:text-white border-white/15 hover:bg-white/10'
              }`}
            >
              <UserIcon className="w-4 h-4" />
              <span className="hidden sm:inline">Sign In</span>
            </button>
          )}

          {/* Mobile / Tablet Menu Toggle (< lg) */}
          <button
            type="button"
            onClick={() => {
              setMobileMenuOpen(!mobileMenuOpen);
              setMobileSearchOpen(false);
            }}
            aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
            className={`lg:hidden rounded-xl transition-colors min-h-[42px] min-w-[42px] flex items-center justify-center ${
              isLight
                ? 'text-slate-800 hover:bg-black/5'
                : 'text-white hover:bg-white/10'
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
            className={`relative flex items-center rounded-xl border ${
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
              placeholder="Search movies, genres, year..."
              className={`w-full bg-transparent text-base px-3 py-2.5 focus:outline-none ${
                isLight ? 'text-slate-900 placeholder-slate-500' : 'text-white placeholder-white/50'
              }`}
            />
            {searchInput ? (
              <button
                type="button"
                onClick={() => handleClearSearch(true)}
                aria-label="Clear mobile search"
                className={`p-2.5 mr-1 min-h-[44px] min-w-[44px] flex items-center justify-center ${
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
                className="px-3 py-2 mr-1 text-xs font-semibold text-[#E50935] min-h-[44px] flex items-center shrink-0"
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
              : 'bg-[#09090D]/95 border-white/10 text-white'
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
                    setCurrentTab(nav.id);
                    setMobileMenuOpen(false);
                  }
                }}
                className={`text-left py-3 px-4 rounded-xl text-sm font-semibold transition-colors min-h-[48px] flex items-center justify-between ${
                  active
                    ? isLight
                      ? 'bg-black/5 text-slate-950 border border-black/10'
                      : 'bg-white/10 text-white border border-white/15'
                    : isLight
                      ? 'text-slate-600 hover:bg-black/5 hover:text-slate-950'
                      : 'text-white/75 hover:bg-white/5 hover:text-white'
                }`}
              >
                <span className="flex items-center gap-3">
                  <Icon className={`w-4 h-4 ${active ? 'text-[#E50935]' : ''}`} />
                  <span>{nav.label}</span>
                </span>
                {nav.id === 'watchlist' && (
                  <span
                    className={`text-xs px-2.5 py-0.5 rounded-full tabular-nums ${
                      isLight ? 'bg-black/10 text-slate-800' : 'bg-white/15 text-white'
                    }`}
                  >
                    {watchlist.length}
                  </span>
                )}
              </a>
            );
          })}

          <a
            href="/search"
            onClick={(e) => {
              if (!e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey && e.button === 0) {
                e.preventDefault();
                onSearchClick();
                setMobileMenuOpen(false);
              }
            }}
            className={`text-left py-3 px-4 rounded-xl text-sm font-semibold transition-colors min-h-[48px] flex items-center gap-3 ${
              currentTab === 'search'
                ? isLight
                  ? 'bg-black/5 text-slate-950 border border-black/10'
                  : 'bg-white/10 text-white border border-white/15'
                : isLight
                  ? 'text-slate-600 hover:bg-black/5 hover:text-slate-950'
                  : 'text-white/75 hover:bg-white/5 hover:text-white'
            }`}
          >
            <Search className={`w-4 h-4 ${currentTab === 'search' ? 'text-[#E50935]' : ''}`} />
            <span>Search &amp; Filters</span>
          </a>

          <div className={`h-px my-1 ${isLight ? 'bg-black/10' : 'bg-white/10'}`} />

          {/* Mobile Theme Switch Row */}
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
            <span className={`text-xs font-mono ${isLight ? 'text-slate-500' : 'text-[#B8B4BC]'}`}>
              {isLight ? 'Light Mode' : 'Dark Mode'}
            </span>
          </button>

          {/* Mobile Account / Profile Row */}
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
              <span className={`text-xs ${isLight ? 'text-slate-500' : 'text-[#B8B4BC]'}`}>Profile</span>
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
              className={`text-left py-3 px-4 rounded-xl text-sm font-bold border flex items-center gap-3 mt-1 min-h-[48px] ${
                isLight
                  ? 'text-amber-700 bg-amber-50 border-amber-200'
                  : 'text-amber-300 bg-[#19151B] border-[#E50935]/35'
              }`}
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
    </header>
  );
};
