import React, { useState, useRef, useEffect, useMemo } from 'react';
import { 
  Search, Bookmark, User as UserIcon, Film, LogIn, Menu, X, 
  LogOut, Clock, ShieldCheck, Star, Tv, ArrowRight 
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { MovieItem } from '../types/movie';
import { getLiveSuggestions } from '../services/searchService';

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
    <header className="sticky top-0 z-40 bg-[#050509]/90 backdrop-blur-md border-b border-white/10 px-6 py-4 transition-all">
      <div className="max-w-7xl mx-auto flex items-center justify-between gap-6">
        
        {/* Zone 1: Brand Wordmark */}
        <button
          onClick={() => setCurrentTab('home')}
          className="flex items-center gap-2 text-xl font-bold tracking-wider text-white whitespace-nowrap shrink-0 group focus:outline-none"
        >
          <div className="w-9 h-9 rounded-xl bg-gradient-to-tr from-purple-600 to-blue-500 flex items-center justify-center shadow-lg shadow-purple-500/20 group-hover:scale-105 transition-transform">
            <Film className="w-5 h-5 text-white" />
          </div>
          <span className="bg-gradient-to-r from-white via-slate-200 to-purple-300 bg-clip-text text-transparent">
            CINEVERSE
          </span>
        </button>

        {/* Zone 2: Navigation Links */}
        <nav className="hidden lg:flex items-center gap-7 text-sm font-medium text-slate-300">
          <button
            onClick={() => setCurrentTab('home')}
            className={`hover:text-white transition-colors whitespace-nowrap shrink-0 ${currentTab === 'home' ? 'text-white font-semibold border-b-2 border-purple-500 pb-1' : ''}`}
          >
            Home
          </button>
          <button
            onClick={() => setCurrentTab('movies')}
            className={`hover:text-white transition-colors whitespace-nowrap shrink-0 ${currentTab === 'movies' ? 'text-white font-semibold border-b-2 border-purple-500 pb-1' : ''}`}
          >
            Movies
          </button>
          <button
            onClick={() => setCurrentTab('tv')}
            className={`hover:text-white transition-colors whitespace-nowrap shrink-0 ${currentTab === 'tv' ? 'text-white font-semibold border-b-2 border-purple-500 pb-1' : ''}`}
          >
            TV Series
          </button>
          <button
            onClick={() => setCurrentTab('trending')}
            className={`hover:text-white transition-colors whitespace-nowrap shrink-0 ${currentTab === 'trending' ? 'text-white font-semibold border-b-2 border-purple-500 pb-1' : ''}`}
          >
            Trending
          </button>
          <button
            onClick={() => setCurrentTab('categories')}
            className={`hover:text-white transition-colors whitespace-nowrap shrink-0 ${currentTab === 'categories' ? 'text-white font-semibold border-b-2 border-purple-500 pb-1' : ''}`}
          >
            Categories
          </button>
        </nav>

        {/* Zone 3: Search, Watchlist, User Profile Controls */}
        <div className="flex items-center gap-3 shrink-0">
          
          {/* Integrated Interactive Live Search Bar */}
          <div className="relative" ref={searchContainerRef}>
            <div className={`flex items-center rounded-2xl bg-white/5 border border-white/10 transition-all ${searchExpanded ? 'w-56 sm:w-72 bg-[#12121c] border-purple-500/50 shadow-lg shadow-purple-900/20' : 'w-10 sm:w-60'}`}>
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
              <div className="absolute right-0 mt-2 w-80 sm:w-96 bg-[#09090e]/95 backdrop-blur-2xl border border-white/10 rounded-2xl shadow-2xl overflow-hidden z-50 animate-in fade-in slide-in-from-top-2 duration-150">
                <div className="p-3 border-b border-white/5 flex items-center justify-between text-[11px] text-slate-400">
                  <span className="font-semibold uppercase tracking-wider text-[10px]">Top Results</span>
                  <span className="font-mono">{suggestions.length} matches</span>
                </div>

                <div className="flex flex-col divide-y divide-white/5">
                  {suggestions.map((item, idx) => (
                    <button
                      key={item.id}
                      onClick={() => {
                        if (onSelectMovie) onSelectMovie(item);
                        setSuggestionsOpen(false);
                      }}
                      onMouseEnter={() => setHighlightedIndex(idx)}
                      className={`flex items-center gap-3 p-3 text-left transition-colors ${highlightedIndex === idx ? 'bg-purple-900/30' : 'hover:bg-white/5'}`}
                    >
                      {item.posterUrl ? (
                        <img
                          src={item.posterUrl}
                          alt={item.title}
                          className="w-10 h-14 rounded-lg object-cover shrink-0 bg-slate-900"
                          referrerPolicy="no-referrer"
                        />
                      ) : (
                        <div className="w-10 h-14 rounded-lg bg-slate-900 border border-white/10 flex items-center justify-center shrink-0">
                          <Film className="w-4 h-4 text-purple-400/60" />
                        </div>
                      )}
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center justify-between gap-1">
                          <h4 className="text-xs font-bold text-white truncate">{item.title}</h4>
                          <span className="text-[10px] px-1.5 py-0.5 rounded bg-white/10 text-slate-300 uppercase font-mono shrink-0">
                            {item.type === 'tv' ? 'TV' : 'Movie'}
                          </span>
                        </div>
                        <div className="flex items-center gap-2 text-[10px] text-slate-400 mt-1">
                          <span>{item.releaseYear}</span>
                          <span aria-hidden="true">·</span>
                          <span className="flex items-center gap-0.5 text-amber-400 font-semibold">
                            <Star className="w-3 h-3 fill-amber-400" />
                            {item.imdbRating}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className="truncate text-purple-300">{(item.genres || []).slice(0, 2).join(', ')}</span>
                        </div>
                      </div>
                    </button>
                  ))}
                </div>

                <button
                  onClick={handleSubmitSearch}
                  className="w-full py-2.5 px-4 bg-white/5 hover:bg-purple-600/30 text-purple-300 hover:text-white text-xs font-semibold flex items-center justify-between transition-colors border-t border-white/5"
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
            className="relative p-2.5 rounded-xl bg-white/5 hover:bg-white/10 text-slate-300 hover:text-white transition-colors hidden sm:flex items-center gap-2"
          >
            <Bookmark className="w-4 h-4" />
            <span className="text-xs font-semibold px-1.5 py-0.5 rounded-full bg-purple-600 text-white">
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
                    alt={user.name}
                    className="w-7 h-7 rounded-lg object-cover"
                    referrerPolicy="no-referrer"
                  />
                ) : (
                  <div className="w-7 h-7 rounded-lg bg-purple-600/30 flex items-center justify-center text-xs font-bold text-white">
                    {user.name?.[0] || 'U'}
                  </div>
                )}
                <span className="text-xs font-medium text-white hidden md:inline pr-1">
                  {user.name.split(' ')[0]}
                </span>
              </button>

              {/* Profile Dropdown Menu */}
              {profileDropdownOpen && (
                <div className="absolute right-0 mt-2 w-64 bg-[#12121c] border border-white/10 rounded-2xl p-2 shadow-2xl flex flex-col gap-1 z-50 animate-in fade-in slide-in-from-top-2 duration-150">
                  <div className="px-3 py-2.5 border-b border-white/5 flex flex-col gap-0.5">
                    <span className="text-sm font-bold text-white truncate">{user.name}</span>
                    <span className="text-xs text-slate-400 truncate">{user.email}</span>
                  </div>

                  <button
                    onClick={() => { setCurrentTab('profile'); setProfileDropdownOpen(false); }}
                    className="flex items-center gap-3 px-3 py-2.5 rounded-xl text-xs font-medium text-slate-300 hover:text-white hover:bg-white/5 transition-colors text-left"
                  >
                    <UserIcon className="w-4 h-4 text-purple-400" />
                    <span>My Profile</span>
                  </button>

                  <button
                    onClick={() => { setCurrentTab('watchlist'); setProfileDropdownOpen(false); }}
                    className="flex items-center gap-3 px-3 py-2.5 rounded-xl text-xs font-medium text-slate-300 hover:text-white hover:bg-white/5 transition-colors text-left"
                  >
                    <Bookmark className="w-4 h-4 text-purple-400" />
                    <span>My Watchlist ({watchlist.length})</span>
                  </button>

                  <button
                    onClick={() => { setCurrentTab('home'); setProfileDropdownOpen(false); }}
                    className="flex items-center gap-3 px-3 py-2.5 rounded-xl text-xs font-medium text-slate-300 hover:text-white hover:bg-white/5 transition-colors text-left"
                  >
                    <Clock className="w-4 h-4 text-purple-400" />
                    <span>Continue Watching</span>
                  </button>

                  {isAdmin && (
                    <button
                      onClick={() => { setCurrentTab('admin'); setProfileDropdownOpen(false); }}
                      className="flex items-center gap-3 px-3 py-2.5 rounded-xl text-xs font-bold text-amber-300 bg-purple-900/30 hover:bg-purple-900/50 border border-purple-500/40 transition-colors text-left"
                    >
                      <ShieldCheck className="w-4 h-4 text-amber-400" />
                      <span>Admin CMS Dashboard</span>
                    </button>
                  )}

                  <div className="h-px bg-white/5 my-1" />

                  <button
                    onClick={() => { signOut(); setProfileDropdownOpen(false); }}
                    className="flex items-center gap-3 px-3 py-2.5 rounded-xl text-xs font-medium text-red-400 hover:bg-red-500/10 transition-colors text-left"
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
              className="px-4 py-2 text-xs font-semibold text-white bg-gradient-to-r from-purple-600 to-blue-600 hover:from-purple-500 hover:to-blue-500 rounded-xl shadow-lg shadow-purple-600/25 transition-all whitespace-nowrap flex items-center gap-2"
            >
              <LogIn className="w-4 h-4" />
              <span>Sign In</span>
            </button>
          )}

          {/* Mobile menu toggle */}
          <button
            onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
            className="p-2 rounded-xl bg-white/5 text-slate-300 hover:text-white lg:hidden"
          >
            {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {/* Mobile Navigation Drawer */}
      {mobileMenuOpen && (
        <div className="lg:hidden absolute top-full left-0 right-0 bg-[#09090e]/95 backdrop-blur-xl border-b border-white/10 px-6 py-5 flex flex-col gap-4 shadow-2xl animate-in fade-in slide-in-from-top-4 duration-200">
          <button
            onClick={() => { setCurrentTab('home'); setMobileMenuOpen(false); }}
            className={`text-left py-2 text-base font-medium ${currentTab === 'home' ? 'text-purple-400 font-semibold' : 'text-slate-300'}`}
          >
            Home
          </button>
          <button
            onClick={() => { setCurrentTab('movies'); setMobileMenuOpen(false); }}
            className={`text-left py-2 text-base font-medium ${currentTab === 'movies' ? 'text-purple-400 font-semibold' : 'text-slate-300'}`}
          >
            Movies
          </button>
          <button
            onClick={() => { setCurrentTab('tv'); setMobileMenuOpen(false); }}
            className={`text-left py-2 text-base font-medium ${currentTab === 'tv' ? 'text-purple-400 font-semibold' : 'text-slate-300'}`}
          >
            TV Series
          </button>
          <button
            onClick={() => { setCurrentTab('trending'); setMobileMenuOpen(false); }}
            className={`text-left py-2 text-base font-medium ${currentTab === 'trending' ? 'text-purple-400 font-semibold' : 'text-slate-300'}`}
          >
            Trending
          </button>
          <button
            onClick={() => { setCurrentTab('categories'); setMobileMenuOpen(false); }}
            className={`text-left py-2 text-base font-medium ${currentTab === 'categories' ? 'text-purple-400 font-semibold' : 'text-slate-300'}`}
          >
            Categories
          </button>
          <button
            onClick={() => { setCurrentTab('watchlist'); setMobileMenuOpen(false); }}
            className={`text-left py-2 text-base font-medium flex items-center justify-between ${currentTab === 'watchlist' ? 'text-purple-400 font-semibold' : 'text-slate-300'}`}
          >
            <span>Watchlist</span>
            <span className="text-xs px-2 py-0.5 rounded-full bg-purple-600 text-white">{watchlist.length}</span>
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
              className="text-left py-2 text-base font-medium text-red-400"
            >
              Sign Out
            </button>
          )}
        </div>
      )}
    </header>
  );
};
