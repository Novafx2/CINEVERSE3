import React, { useState, useRef, useEffect, useMemo } from 'react';
import {
  Search, Bookmark, User as UserIcon, Film, LogIn, Menu, X,
  LogOut, Clock, ShieldCheck, Star, ArrowRight
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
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
  { id: 'home', href: '/', label: 'Home' },
  { id: 'movies', href: '/movies', label: 'Movies' },
  { id: 'categories', href: '/categories', label: 'Genres' },
  { id: 'trending', href: '/trending', label: 'Trending' },
  { id: 'tv', href: '/tv-series', label: 'TV Series' }
];

export const Navbar: React.FC<NavbarProps> = ({
  currentTab,
  setCurrentTab,
  onSearchClick,
  movies = [],
  onSelectMovie,
  onSearchSubmit
}) => {
  const { user, watchlist, openAuthModal, signOut, isAdmin } = useAuth();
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
        } bg-[#141017]/98 backdrop-blur-2xl border border-white/15 rounded-2xl shadow-2xl shadow-black/80 overflow-hidden z-50`}
      >
        <div className="px-3.5 py-2.5 border-b border-white/10 flex items-center justify-between text-[11px] text-[#B8B4BC]">
          <span className="font-semibold uppercase tracking-wider text-[10px]">
            Instant Catalog Matches
          </span>
          <span className="font-mono">{suggestions.length} found</span>
        </div>

        {suggestions.length === 0 ? (
          <div className="px-4 py-5 text-center text-xs text-[#B8B4BC]">
            No instant matches for &quot;{debouncedQuery}&quot;. Press Enter to run full search.
          </div>
        ) : (
          <div className="flex flex-col divide-y divide-white/5 max-h-[55vh] overflow-y-auto">
            {suggestions.map((item, idx) => (
              <button
                key={item.id}
                type="button"
                onClick={() => handleSelectSuggestion(item)}
                onMouseEnter={() => setHighlightedIndex(idx)}
                className={`flex items-center gap-3 p-3 text-left transition-colors min-h-[56px] ${
                  highlightedIndex === idx ? 'bg-[#E50935]/20' : 'hover:bg-white/5'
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
                  <div className="w-10 h-14 rounded-lg bg-[#19151B] border border-white/10 flex items-center justify-center shrink-0">
                    <Film className="w-4 h-4 text-[#B8B4BC]" />
                  </div>
                )}

                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between gap-2">
                    <h4 className="text-xs font-bold text-white truncate">{item.title}</h4>
                    <span className="text-[10px] px-1.5 py-0.5 rounded bg-[#E50935]/20 text-white uppercase font-mono shrink-0">
                      {item.type === 'tv' ? 'TV' : 'Movie'}
                    </span>
                  </div>
                  <div className="flex items-center gap-2 text-[11px] text-[#B8B4BC] mt-1">
                    <span>{item.releaseYear}</span>
                    <span aria-hidden="true">·</span>
                    <span className="flex items-center gap-0.5 text-amber-400 font-semibold">
                      <Star className="w-3 h-3 fill-amber-400" />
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
          className="w-full py-3 px-4 bg-[#19151B] hover:bg-[#E50935] text-white text-xs font-semibold flex items-center justify-between transition-colors border-t border-white/10 min-h-[44px]"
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
        isScrolled
          ? 'bg-[#09090D]/95 backdrop-blur-2xl border-white/10 shadow-[0_12px_36px_-14px_rgba(0,0,0,0.85)]'
          : 'bg-[#09090D]/88 backdrop-blur-xl border-white/10'
      } px-4 sm:px-6 py-3`}
    >
      <div className="max-w-7xl mx-auto flex items-center justify-between gap-3 lg:gap-6">
        {/* Zone 1: Brand Wordmark with Uploaded Logo */}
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
          className="flex items-center gap-2.5 text-white whitespace-nowrap shrink-0 group focus:outline-none min-h-[44px]"
        >
          <img
            src="/icon-192.png"
            alt="Cinverse Movies logo"
            width={36}
            height={36}
            decoding="async"
            className="w-9 h-9 rounded-xl object-cover shadow-md shadow-[#E50935]/30 border border-[#E50935]/40 group-hover:scale-105 transition-transform"
          />
          <span className="font-cinema text-2xl sm:text-[26px] tracking-[0.08em] text-white">
            CINEVERSE
          </span>
        </a>

        {/* Zone 2: Primary Streaming Navigation Links (Desktop) */}
        <nav aria-label="Main navigation" className="hidden lg:flex items-center gap-6 text-sm font-medium text-[#B8B4BC]">
          {NAV_ITEMS.map(nav => {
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
                className={`relative py-2 transition-colors whitespace-nowrap shrink-0 ${
                  active ? 'text-white font-semibold' : 'hover:text-white'
                }`}
              >
                <span>{nav.label}</span>
                {active && (
                  <span
                    aria-hidden="true"
                    className="absolute inset-x-0 -bottom-0.5 h-0.5 rounded-full bg-[#E50935] shadow-[0_0_8px_rgba(229,9,53,0.75)]"
                  />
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
              }
            }}
            className={`relative py-2 transition-colors whitespace-nowrap shrink-0 ${
              currentTab === 'search' ? 'text-white font-semibold' : 'hover:text-white'
            }`}
          >
            <span>Search</span>
            {currentTab === 'search' && (
              <span
                aria-hidden="true"
                className="absolute inset-x-0 -bottom-0.5 h-0.5 rounded-full bg-[#E50935] shadow-[0_0_8px_rgba(229,9,53,0.75)]"
              />
            )}
          </a>
        </nav>

        {/* Zone 3: Search, Watchlist & Profile Controls */}
        <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
          {/* Desktop Interactive Live Search Bar */}
          <div className="relative hidden sm:block" ref={desktopSearchRef}>
            <div className="flex items-center rounded-xl bg-[#141017] border border-white/15 focus-within:border-[#E50935] focus-within:shadow-[0_0_18px_-4px_rgba(229,9,53,0.45)] w-52 md:w-64 transition-all duration-200">
              <button
                type="button"
                onClick={() => desktopInputRef.current?.focus()}
                aria-label="Focus search input"
                className="p-2.5 text-[#B8B4BC] hover:text-white transition-colors shrink-0 min-h-[42px] min-w-[42px] flex items-center justify-center"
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
                placeholder="Search title, genre, year..."
                className="w-full bg-transparent text-xs text-white placeholder-[#B8B4BC]/70 focus:outline-none pr-8"
              />

              {searchInput && (
                <button
                  type="button"
                  onClick={() => handleClearSearch(false)}
                  aria-label="Clear Search"
                  className="absolute right-2 p-1.5 rounded-full text-[#B8B4BC] hover:text-white hover:bg-white/10"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            {renderSuggestionsDropdown(false)}
          </div>

          {/* Mobile Search Toggle Button (opens dedicated full-width mobile search bar) */}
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
            className={`sm:hidden rounded-xl border transition-colors min-h-[44px] min-w-[44px] flex items-center justify-center ${
              mobileSearchOpen
                ? 'bg-[#E50935] border-[#E50935] text-white'
                : 'bg-[#141017] border-white/15 text-[#B8B4BC] hover:text-white'
            }`}
          >
            {mobileSearchOpen ? <X className="w-4 h-4" /> : <Search className="w-4 h-4" />}
          </button>

          {/* Watchlist Quick Button (Tablet+) */}
          <button
            type="button"
            onClick={() => setCurrentTab('watchlist')}
            aria-label={`My Watchlist (${watchlist.length})`}
            className="relative px-3 py-2 rounded-xl bg-[#141017] hover:bg-[#19151B] border border-white/15 hover:border-[#E50935]/50 text-white transition-colors hidden sm:flex items-center gap-2 min-h-[44px]"
          >
            <Bookmark className="w-4 h-4 text-[#E50935]" />
            <span className="text-xs font-semibold tabular-nums">{watchlist.length}</span>
          </button>

          {/* Profile / Sign In Controls */}
          {user ? (
            <div className="relative" ref={dropdownRef}>
              <button
                type="button"
                onClick={() => setProfileDropdownOpen(!profileDropdownOpen)}
                aria-label="User Profile Menu"
                className="flex items-center gap-2 p-1.5 rounded-xl bg-[#141017] hover:bg-[#19151B] transition-colors border border-white/15 hover:border-[#E50935]/50 focus:outline-none min-h-[44px] min-w-[44px] justify-center"
              >
                {user.avatar ? (
                  <img
                    src={user.avatar}
                    alt={`${user.name} profile avatar`}
                    width={28}
                    height={28}
                    decoding="async"
                    className="w-7 h-7 rounded-lg object-cover"
                    referrerPolicy="no-referrer"
                  />
                ) : (
                  <div className="w-7 h-7 rounded-lg bg-[#E50935]/30 flex items-center justify-center text-xs font-bold text-white">
                    {user.name?.[0] || 'U'}
                  </div>
                )}
                <span className="text-xs font-semibold text-white hidden md:inline pr-1">
                  {user.name.split(' ')[0]}
                </span>
              </button>

              {profileDropdownOpen && (
                <div className="absolute right-0 mt-2 w-64 bg-[#141017]/98 backdrop-blur-2xl border border-white/15 rounded-2xl p-2 shadow-2xl flex flex-col gap-1 z-50">
                  <div className="px-3 py-2.5 border-b border-white/10 flex flex-col gap-0.5">
                    <span className="text-sm font-bold text-white truncate">{user.name}</span>
                    <span className="text-xs text-[#B8B4BC] truncate">{user.email}</span>
                  </div>

                  <button
                    type="button"
                    onClick={() => { setCurrentTab('profile'); setProfileDropdownOpen(false); }}
                    className="flex items-center gap-3 px-3 py-2.5 rounded-xl text-xs font-medium text-[#B8B4BC] hover:text-white hover:bg-white/5 transition-colors text-left min-h-[44px]"
                  >
                    <UserIcon className="w-4 h-4 text-[#E50935]" />
                    <span>My Profile</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => { setCurrentTab('watchlist'); setProfileDropdownOpen(false); }}
                    className="flex items-center gap-3 px-3 py-2.5 rounded-xl text-xs font-medium text-[#B8B4BC] hover:text-white hover:bg-white/5 transition-colors text-left min-h-[44px]"
                  >
                    <Bookmark className="w-4 h-4 text-[#E50935]" />
                    <span>My Watchlist ({watchlist.length})</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => { setCurrentTab('home'); setProfileDropdownOpen(false); }}
                    className="flex items-center gap-3 px-3 py-2.5 rounded-xl text-xs font-medium text-[#B8B4BC] hover:text-white hover:bg-white/5 transition-colors text-left min-h-[44px]"
                  >
                    <Clock className="w-4 h-4 text-[#F04478]" />
                    <span>Continue Watching</span>
                  </button>

                  {isAdmin && (
                    <button
                      type="button"
                      onClick={() => { setCurrentTab('admin'); setProfileDropdownOpen(false); }}
                      className="flex items-center gap-3 px-3 py-2.5 rounded-xl text-xs font-bold text-amber-300 bg-[#19151B] hover:bg-[#E50935]/20 border border-[#E50935]/35 transition-colors text-left min-h-[44px]"
                    >
                      <ShieldCheck className="w-4 h-4 text-amber-400" />
                      <span>Admin CMS Dashboard</span>
                    </button>
                  )}

                  <div className="h-px bg-white/10 my-1" />

                  <button
                    type="button"
                    onClick={() => { signOut(); setProfileDropdownOpen(false); }}
                    className="flex items-center gap-3 px-3 py-2.5 rounded-xl text-xs font-medium text-[#F04478] hover:bg-[#E50935]/15 transition-colors text-left min-h-[44px]"
                  >
                    <LogOut className="w-4 h-4" />
                    <span>Sign Out</span>
                  </button>
                </div>
              )}
            </div>
          ) : (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setCurrentTab('profile')}
                aria-label="Profile"
                title="Profile"
                className={`p-2 rounded-xl border transition-colors min-h-[44px] min-w-[44px] hidden sm:flex items-center justify-center ${
                  currentTab === 'profile'
                    ? 'bg-[#E50935]/20 border-[#E50935]/60 text-white'
                    : 'bg-[#141017] border-white/15 text-[#B8B4BC] hover:text-white hover:border-[#E50935]/50'
                }`}
              >
                <UserIcon className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={openAuthModal}
                className="cine-btn-primary px-3.5 sm:px-4 py-2 text-xs font-bold uppercase tracking-wider rounded-xl whitespace-nowrap flex items-center gap-1.5 sm:gap-2 min-h-[44px]"
              >
                <LogIn className="w-4 h-4" />
                <span>Sign In</span>
              </button>
            </div>
          )}

          {/* Mobile Menu Toggle */}
          <button
            type="button"
            onClick={() => {
              setMobileMenuOpen(!mobileMenuOpen);
              setMobileSearchOpen(false);
            }}
            aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
            className="p-2 rounded-xl bg-[#141017] border border-white/15 text-white hover:border-[#E50935]/50 lg:hidden min-h-[44px] min-w-[44px] flex items-center justify-center"
          >
            {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {/* Dedicated Full-Width Mobile Search Bar (< sm) */}
      {mobileSearchOpen && (
        <div
          ref={mobileSearchRef}
          className="sm:hidden pt-3 pb-1 border-t border-white/10 mt-3 animate-in fade-in duration-150"
        >
          <div className="relative flex items-center rounded-xl bg-[#141017] border border-[#E50935]/60 focus-within:border-[#E50935]">
            <Search className="w-4 h-4 text-[#E50935] ml-3.5 shrink-0" />
            <input
              ref={mobileInputRef}
              type="search"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder="Search movies, genres, year, cast..."
              className="w-full bg-transparent text-base text-white placeholder-[#B8B4BC]/70 px-3 py-3 focus:outline-none"
            />
            {searchInput ? (
              <button
                type="button"
                onClick={() => handleClearSearch(true)}
                aria-label="Clear mobile search"
                className="p-2.5 mr-1 text-[#B8B4BC] hover:text-white min-h-[44px] min-w-[44px] flex items-center justify-center"
              >
                <X className="w-4 h-4" />
              </button>
            ) : (
              <button
                type="button"
                onClick={handleSubmitSearch}
                aria-label="Open full search"
                className="px-3 py-2 mr-1 text-xs font-semibold text-[#F04478] hover:text-white min-h-[44px] flex items-center shrink-0"
              >
                Filters
              </button>
            )}
          </div>

          {renderSuggestionsDropdown(true)}
        </div>
      )}

      {/* Mobile Navigation Drawer */}
      {mobileMenuOpen && (
        <nav
          aria-label="Mobile navigation"
          className="lg:hidden absolute top-full left-0 right-0 bg-[#09090D]/98 backdrop-blur-2xl border-b border-white/10 px-4 sm:px-6 py-4 flex flex-col gap-1.5 shadow-2xl max-h-[82vh] overflow-y-auto"
        >
          {NAV_ITEMS.map(nav => (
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
              className={`text-left py-3 px-4 rounded-xl text-sm font-semibold transition-colors min-h-[46px] flex items-center ${
                currentTab === nav.id
                  ? 'bg-[#E50935]/15 text-white border border-[#E50935]/40'
                  : 'text-[#B8B4BC] hover:bg-white/5 hover:text-white'
              }`}
            >
              {nav.label}
            </a>
          ))}

          <a
            href="/search"
            onClick={(e) => {
              if (!e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey && e.button === 0) {
                e.preventDefault();
                onSearchClick();
                setMobileMenuOpen(false);
              }
            }}
            className={`text-left py-3 px-4 rounded-xl text-sm font-semibold transition-colors min-h-[46px] flex items-center ${
              currentTab === 'search'
                ? 'bg-[#E50935]/15 text-white border border-[#E50935]/40'
                : 'text-[#B8B4BC] hover:bg-white/5 hover:text-white'
            }`}
          >
            Search &amp; Filters
          </a>

          <button
            type="button"
            onClick={() => { setCurrentTab('watchlist'); setMobileMenuOpen(false); }}
            className={`text-left py-3 px-4 rounded-xl text-sm font-semibold flex items-center justify-between transition-colors min-h-[46px] ${
              currentTab === 'watchlist'
                ? 'bg-[#E50935]/15 text-white border border-[#E50935]/40'
                : 'text-[#B8B4BC] hover:bg-white/5 hover:text-white'
            }`}
          >
            <span>Watchlist</span>
            <span className="text-xs px-2.5 py-0.5 rounded-full bg-[#E50935] text-white tabular-nums">{watchlist.length}</span>
          </button>

          <button
            type="button"
            onClick={() => { setCurrentTab('profile'); setMobileMenuOpen(false); }}
            className={`text-left py-3 px-4 rounded-xl text-sm font-semibold transition-colors min-h-[46px] flex items-center ${
              currentTab === 'profile'
                ? 'bg-[#E50935]/15 text-white border border-[#E50935]/40'
                : 'text-[#B8B4BC] hover:bg-white/5 hover:text-white'
            }`}
          >
            Profile
          </button>

          {isAdmin && (
            <button
              type="button"
              onClick={() => { setCurrentTab('admin'); setMobileMenuOpen(false); }}
              className="text-left py-3 px-4 rounded-xl text-sm font-bold text-amber-300 bg-[#19151B] border border-[#E50935]/35 flex items-center gap-2 mt-1 min-h-[46px]"
            >
              <ShieldCheck className="w-4 h-4" />
              <span>Admin Dashboard</span>
            </button>
          )}

          {user && (
            <button
              type="button"
              onClick={() => { signOut(); setMobileMenuOpen(false); }}
              className="text-left py-3 px-4 rounded-xl text-sm font-semibold text-[#F04478] hover:bg-[#E50935]/10 min-h-[46px] flex items-center"
            >
              Sign Out
            </button>
          )}
        </nav>
      )}
    </header>
  );
};
