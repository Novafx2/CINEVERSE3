import React, { useState, useRef, useEffect, useMemo } from 'react';
import { 
  Search, Bookmark, User as UserIcon, Film, LogIn, Menu, X, 
  LogOut, Clock, ShieldCheck, Star, Tv, ArrowRight 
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
  const [profileDropdownOpen, setProfileDropdownOpen] = useState(false);
  
  // Search bar & suggestions state
  const [searchExpanded, setSearchExpanded] = useState(false);
  const [searchInput, setSearchInput] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [suggestionsOpen, setSuggestionsOpen] = useState(false);
  const [highlightedIndex, setHighlightedIndex] = useState(-1);

  const dropdownRef = useRef<HTMLDivElement>(null);
  const searchContainerRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);

  // Debounce search query by 250ms
  useEffect(() => {
    const handler = setTimeout(() => {
      setDebouncedQuery(searchInput.trim());
    }, 250);
    return () => clearTimeout(handler);
  }, [searchInput]);

  // Compute live suggestions
  const suggestions = useMemo(() => {
    return getLiveSuggestions(movies, debouncedQuery, 5);
  }, [movies, debouncedQuery]);

  // Open suggestions when there's an active query and matches
  useEffect(() => {
    if (debouncedQuery.length > 0 && suggestions.length > 0) {
      setSuggestionsOpen(true);
      setHighlightedIndex(-1);
    } else {
      setSuggestionsOpen(false);
    }
  }, [debouncedQuery, suggestions.length]);

  // Click outside listener for dropdowns
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setProfileDropdownOpen(false);
      }
      if (searchContainerRef.current && !searchContainerRef.current.contains(event.target as Node)) {
        setSuggestionsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Handle Search Input Keydown (Keyboard navigation)
  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setHighlightedIndex(prev => (prev < suggestions.length - 1 ? prev + 1 : 0));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setHighlightedIndex(prev => (prev > 0 ? prev - 1 : suggestions.length - 1));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (highlightedIndex >= 0 && suggestions[highlightedIndex] && onSelectMovie) {
        onSelectMovie(suggestions[highlightedIndex]);
        setSuggestionsOpen(false);
      } else {
        handleSubmitSearch();
      }
    } else if (e.key === 'Escape') {
      setSuggestionsOpen(false);
      setSearchExpanded(false);
    }
  };

  const handleSubmitSearch = () => {
    setSuggestionsOpen(false);
    if (onSearchSubmit) {
      onSearchSubmit(searchInput);
    } else {
      onSearchClick();
    }
  };

  const handleClearSearch = () => {
    setSearchInput('');
    setDebouncedQuery('');
    setSuggestionsOpen(false);
    if (searchInputRef.current) {
      searchInputRef.current.focus();
    }
  };

  return (
    <header className="sticky top-0 z-40 bg-[#090205]/92 backdrop-blur-xl border-b border-red-500/20 px-6 py-4 transition-all shadow-[0_10px_30px_-15px_rgba(220,20,60,0.35)]">
      <div className="max-w-7xl mx-auto flex items-center justify-between gap-6">
        
        {/* Zone 1: Brand Wordmark with Uploaded Logo */}
        <a
          href="/"
          onClick={(e) => {
            if (!e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey && e.button === 0) {
              e.preventDefault();
              setCurrentTab('home');
            }
          }}
          className="flex items-center gap-2.5 text-xl font-bold tracking-wider text-white whitespace-nowrap shrink-0 group focus:outline-none"
        >
          <img
            src="/icon-192.png"
            alt="Cinverse Movies logo"
            width={36}
            height={36}
            decoding="async"
            className="w-9 h-9 rounded-xl object-cover shadow-lg shadow-red-600/35 border border-pink-500/35 group-hover:scale-105 transition-transform"
          />
          <span className="bg-gradient-to-r from-white via-rose-100 to-pink-300 bg-clip-text text-transparent font-extrabold">
            CINEVERSE
          </span>
        </a>

        {/* Zone 2: Navigation Links */}
        <nav aria-label="Main navigation" className="hidden lg:flex items-center gap-7 text-sm font-medium text-white/80">
          {[
            { id: 'home', href: '/', label: 'Home' },
            { id: 'movies', href: '/movies', label: 'Movies' },
            { id: 'tv', href: '/tv-series', label: 'TV Series' },
            { id: 'trending', href: '/trending', label: 'Trending' },
            { id: 'categories', href: '/categories', label: 'Categories' }
          ].map(nav => (
            <a
              key={nav.id}
              href={nav.href}
              onClick={(e) => {
                if (!e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey && e.button === 0) {
                  e.preventDefault();
                  setCurrentTab(nav.id);
                }
              }}
              className={`hover:text-white transition-colors whitespace-nowrap shrink-0 ${currentTab === nav.id ? 'text-white font-semibold border-b-2 border-[#ff2e88] pb-1 shadow-[0_4px_12px_-4px_rgba(255,46,136,0.7)]' : ''}`}
            >
              {nav.label}
            </a>
          ))}
        </nav>

        {/* Zone 3: Search, Watchlist, User Profile Controls */}
        <div className="flex items-center gap-3 shrink-0">
          
          {/* Integrated Interactive Live Search Bar */}
          <div className="relative" ref={searchContainerRef}>
            <div className={`flex items-center rounded-2xl bg-[#16070d]/90 border transition-all duration-200 ${searchExpanded ? 'w-56 sm:w-72 border-[#e11d48] shadow-[0_0_24px_-4px_rgba(225,29,72,0.55)]' : 'w-10 sm:w-60 border-red-500/25 focus-within:border-[#e11d48] focus-within:shadow-[0_0_24px_-4px_rgba(225,29,72,0.55)]'}`}>
              <button
                onClick={() => {
                  setSearchExpanded(true);
                  if (searchInputRef.current) searchInputRef.current.focus();
                }}
                aria-label="Search"
                className="p-2.5 text-slate-400 hover:text-white transition-colors shrink-0"
              >
                <Search className="w-4 h-4" />
              </button>

              <input
                ref={searchInputRef}
                type="text"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                onFocus={() => {
                  setSearchExpanded(true);
                  if (suggestions.length > 0) setSuggestionsOpen(true);
                }}
                onKeyDown={handleKeyDown}
                placeholder="Search movies, actors, directors..."
                className={`w-full bg-transparent text-xs text-white placeholder-slate-500 focus:outline-none pr-8 transition-opacity ${searchExpanded ? 'opacity-100 block' : 'hidden sm:block opacity-70'}`}
              />

              {searchInput && (
                <button
                  onClick={handleClearSearch}
                  aria-label="Clear Search"
                  className="absolute right-2.5 p-1 rounded-full text-slate-400 hover:text-white hover:bg-white/10"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            {/* Live Search Suggestions Dropdown */}
            {suggestionsOpen && suggestions.length > 0 && (
              <div className="absolute right-0 mt-2 w-80 sm:w-96 bg-[#11050a]/95 backdrop-blur-2xl border border-red-500/30 rounded-2xl shadow-2xl shadow-red-950/50 overflow-hidden z-50 animate-in fade-in slide-in-from-top-2 duration-150">
                <div className="p-3 border-b border-red-500/15 flex items-center justify-between text-[11px] text-rose-200/75">
                  <span className="font-semibold uppercase tracking-wider text-[10px]">Top Results</span>
                  <span className="font-mono">{suggestions.length} matches</span>
                </div>

                <div className="flex flex-col divide-y divide-red-500/10">
                  {suggestions.map((item, idx) => (
                    <button
                      key={item.id}
                      onClick={() => {
                        if (onSelectMovie) onSelectMovie(item);
                        setSuggestionsOpen(false);
                      }}
                      onMouseEnter={() => setHighlightedIndex(idx)}
                      className={`flex items-center gap-3 p-3 text-left transition-colors ${highlightedIndex === idx ? 'bg-red-900/35' : 'hover:bg-white/5'}`}
                    >
                      {item.posterUrl ? (
                        <img
                          src={getOptimizedImageUrl(item.posterUrl, 120)}
                          alt={getDescriptivePosterAlt(item)}
                          width={40}
                          height={56}
                          loading="lazy"
                          decoding="async"
                          className="w-10 h-14 rounded-lg object-cover shrink-0 bg-[#18070f]"
                          referrerPolicy="no-referrer"
                        />
                      ) : (
                        <div className="w-10 h-14 rounded-lg bg-[#18070f] border border-red-500/20 flex items-center justify-center shrink-0">
                          <Film className="w-4 h-4 text-pink-400/70" />
                        </div>
                      )}
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center justify-between gap-1">
                          <h4 className="text-xs font-bold text-white truncate">{item.title}</h4>
                          <span className="text-[10px] px-1.5 py-0.5 rounded bg-red-500/20 text-pink-200 uppercase font-mono shrink-0">
                            {item.type === 'tv' ? 'TV' : 'Movie'}
                          </span>
                        </div>
                        <div className="flex items-center gap-2 text-[10px] text-slate-300 mt-1">
                          <span>{item.releaseYear}</span>
                          <span aria-hidden="true">·</span>
                          <span className="flex items-center gap-0.5 text-amber-400 font-semibold">
                            <Star className="w-3 h-3 fill-amber-400" />
                            {item.imdbRating}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className="truncate text-pink-300">{(item.genres || []).slice(0, 2).join(', ')}</span>
                        </div>
                      </div>
                    </button>
                  ))}
                </div>

                <button
                  onClick={handleSubmitSearch}
                  className="w-full py-2.5 px-4 bg-[#1a0710] hover:bg-[#dc143c]/30 text-pink-300 hover:text-white text-xs font-semibold flex items-center justify-between transition-colors border-t border-red-500/15"
                >
                  <span>View all results for "{debouncedQuery}"</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            )}
          </div>

          {/* Watchlist Quick Button */}
          <button
            onClick={() => setCurrentTab('watchlist')}
            aria-label="My Watchlist"
            className="relative p-2.5 rounded-xl bg-[#16070d]/90 hover:bg-red-950/60 border border-red-500/20 text-white/90 hover:text-white transition-colors hidden sm:flex items-center gap-2"
          >
            <Bookmark className="w-4 h-4" />
            <span className="text-xs font-semibold px-1.5 py-0.5 rounded-full bg-[#dc143c] text-white">
              {watchlist.length}
            </span>
          </button>

          {/* Profile Dropdown */}
          {user ? (
            <div className="relative" ref={dropdownRef}>
              <button
                onClick={() => setProfileDropdownOpen(!profileDropdownOpen)}
                aria-label="User Menu"
                className="flex items-center gap-2.5 p-1 rounded-xl bg-white/5 hover:bg-white/10 transition-colors border border-white/10 focus:outline-none"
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
                  <div className="w-7 h-7 rounded-lg bg-[#dc143c]/35 flex items-center justify-center text-xs font-bold text-white">
                    {user.name?.[0] || 'U'}
                  </div>
                )}
                <span className="text-xs font-medium text-white hidden md:inline pr-1">
                  {user.name.split(' ')[0]}
                </span>
              </button>

              {/* Profile Dropdown Menu */}
              {profileDropdownOpen && (
                <div className="absolute right-0 mt-2 w-64 bg-[#12050a]/95 backdrop-blur-xl border border-red-500/25 rounded-2xl p-2 shadow-2xl flex flex-col gap-1 z-50 animate-in fade-in slide-in-from-top-2 duration-150">
                  <div className="px-3 py-2.5 border-b border-red-500/15 flex flex-col gap-0.5">
                    <span className="text-sm font-bold text-white truncate">{user.name}</span>
                    <span className="text-xs text-rose-200/70 truncate">{user.email}</span>
                  </div>

                  <button
                    onClick={() => { setCurrentTab('profile'); setProfileDropdownOpen(false); }}
                    className="flex items-center gap-3 px-3 py-2.5 rounded-xl text-xs font-medium text-white/85 hover:text-white hover:bg-red-950/50 transition-colors text-left"
                  >
                    <UserIcon className="w-4 h-4 text-pink-400" />
                    <span>My Profile</span>
                  </button>

                  <button
                    onClick={() => { setCurrentTab('watchlist'); setProfileDropdownOpen(false); }}
                    className="flex items-center gap-3 px-3 py-2.5 rounded-xl text-xs font-medium text-white/85 hover:text-white hover:bg-red-950/50 transition-colors text-left"
                  >
                    <Bookmark className="w-4 h-4 text-pink-400" />
                    <span>My Watchlist ({watchlist.length})</span>
                  </button>

                  <button
                    onClick={() => { setCurrentTab('home'); setProfileDropdownOpen(false); }}
                    className="flex items-center gap-3 px-3 py-2.5 rounded-xl text-xs font-medium text-white/85 hover:text-white hover:bg-red-950/50 transition-colors text-left"
                  >
                    <Clock className="w-4 h-4 text-pink-400" />
                    <span>Continue Watching</span>
                  </button>

                  {isAdmin && (
                    <button
                      onClick={() => { setCurrentTab('admin'); setProfileDropdownOpen(false); }}
                      className="flex items-center gap-3 px-3 py-2.5 rounded-xl text-xs font-bold text-amber-300 bg-red-950/50 hover:bg-red-900/60 border border-pink-500/35 transition-colors text-left"
                    >
                      <ShieldCheck className="w-4 h-4 text-amber-400" />
                      <span>Admin CMS Dashboard</span>
                    </button>
                  )}

                  <div className="h-px bg-red-500/15 my-1" />

                  <button
                    onClick={() => { signOut(); setProfileDropdownOpen(false); }}
                    className="flex items-center gap-3 px-3 py-2.5 rounded-xl text-xs font-medium text-rose-400 hover:bg-red-500/15 transition-colors text-left"
                  >
                    <LogOut className="w-4 h-4" />
                    <span>Sign Out</span>
                  </button>
                </div>
              )}
            </div>
          ) : (
            <button
              onClick={openAuthModal}
              className="cine-btn-primary px-4 py-2 text-xs font-semibold rounded-xl whitespace-nowrap flex items-center gap-2"
            >
              <LogIn className="w-4 h-4" />
              <span>Sign In</span>
            </button>
          )}

          {/* Mobile menu toggle */}
          <button
            onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
            aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
            className="p-2 rounded-xl bg-[#16070d] border border-red-500/20 text-white/85 hover:text-white lg:hidden"
          >
            {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {/* Mobile Navigation Drawer */}
      {mobileMenuOpen && (
        <nav aria-label="Mobile navigation" className="lg:hidden absolute top-full left-0 right-0 bg-[#0d0308]/95 backdrop-blur-xl border-b border-red-500/25 px-6 py-5 flex flex-col gap-4 shadow-2xl animate-in fade-in slide-in-from-top-4 duration-200">
          {[
            { id: 'home', href: '/', label: 'Home' },
            { id: 'movies', href: '/movies', label: 'Movies' },
            { id: 'tv', href: '/tv-series', label: 'TV Series' },
            { id: 'trending', href: '/trending', label: 'Trending' },
            { id: 'categories', href: '/categories', label: 'Categories' }
          ].map(nav => (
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
              className={`text-left py-2 text-base font-medium ${currentTab === nav.id ? 'text-[#ff2e88] font-semibold' : 'text-white/85'}`}
            >
              {nav.label}
            </a>
          ))}
          <button
            onClick={() => { setCurrentTab('watchlist'); setMobileMenuOpen(false); }}
            className={`text-left py-2 text-base font-medium flex items-center justify-between ${currentTab === 'watchlist' ? 'text-[#ff2e88] font-semibold' : 'text-white/85'}`}
          >
            <span>Watchlist</span>
            <span className="text-xs px-2 py-0.5 rounded-full bg-[#dc143c] text-white">{watchlist.length}</span>
          </button>
          {isAdmin && (
            <button
              onClick={() => { setCurrentTab('admin'); setMobileMenuOpen(false); }}
              className="text-left py-2 text-base font-bold text-amber-400 flex items-center gap-2"
            >
              <ShieldCheck className="w-4 h-4" />
              <span>Admin Dashboard</span>
            </button>
          )}
          {user && (
            <button
              onClick={() => { signOut(); setMobileMenuOpen(false); }}
              className="text-left py-2 text-base font-medium text-rose-400"
            >
              Sign Out
            </button>
          )}
        </nav>
      )}
    </header>
  );
};
