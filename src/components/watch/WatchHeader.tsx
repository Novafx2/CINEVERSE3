import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  Crown,
  Film,
  LogIn,
  Moon,
  Play,
  Search,
  Sun,
  Tv,
  X
} from 'lucide-react';
import { MovieItem } from '../../types/movie';
import { useTheme } from '../../context/ThemeContext';
import { useAuth } from '../../context/AuthContext';
import { getLiveSuggestions } from '../../services/searchService';
import { getOptimizedImageUrl } from '../../utils/seoImage';
import { CinverseLogo } from '../CinverseLogo';

interface WatchHeaderProps {
  movies: MovieItem[];
  onNavigateHome: () => void;
  onWatchMovie: (movie: MovieItem) => void;
  onOpenMovieDetails: (movie: MovieItem) => void;
  onSearchSubmit: (query: string) => void;
  uiSubscribed: boolean;
  onToggleUiSubscribe: () => void;
}

export const WatchHeader: React.FC<WatchHeaderProps> = React.memo(({
  movies,
  onNavigateHome,
  onWatchMovie,
  onOpenMovieDetails,
  onSearchSubmit,
  uiSubscribed,
  onToggleUiSubscribe
}) => {
  const { theme, toggleTheme } = useTheme();
  const { user, openAuthModal } = useAuth();
  const isLight = theme === 'light';

  const [query, setQuery] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [mobileSearchOpen, setMobileSearchOpen] = useState(false);
  const [brokenThumbs, setBrokenThumbs] = useState<Record<string, boolean>>({});
  const searchBoxRef = useRef<HTMLDivElement>(null);
  const mobileSearchRef = useRef<HTMLDivElement>(null);
  const mobileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const t = setTimeout(() => setDebouncedQuery(query.trim()), 150);
    return () => clearTimeout(t);
  }, [query]);

  const suggestions = useMemo(
    () => getLiveSuggestions(movies, debouncedQuery, 6),
    [movies, debouncedQuery]
  );

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      if (
        searchBoxRef.current &&
        !searchBoxRef.current.contains(target) &&
        (!mobileSearchRef.current || !mobileSearchRef.current.contains(target))
      ) {
        setDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setDropdownOpen(false);
    setMobileSearchOpen(false);
    onSearchSubmit(query);
  };

  const renderSuggestionsList = () => {
    if (!dropdownOpen || !debouncedQuery) return null;

    return (
      <div
        className={`absolute left-0 right-0 top-full mt-2 rounded-2xl border shadow-2xl z-50 overflow-hidden ${
          isLight
            ? 'bg-white border-slate-200 text-[#111216]'
            : 'bg-[#110E1C]/98 border-white/15 text-white'
        }`}
      >
        {suggestions.length === 0 ? (
          <div className={`px-4 py-4 text-xs ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>
            No matching movies found for &ldquo;{debouncedQuery}&rdquo;. Press Enter for full search.
          </div>
        ) : (
          <div className={`divide-y max-h-[360px] overflow-y-auto ${isLight ? 'divide-slate-100' : 'divide-white/5'}`}>
            {suggestions.map((item) => {
              const thumb = getOptimizedImageUrl(item.posterUrl || item.backdropUrl, 120);
              const thumbBroken = brokenThumbs[item.id];
              return (
                <div
                  key={item.id}
                  className={`flex items-center justify-between gap-3 px-3 py-2.5 transition-colors ${
                    isLight ? 'hover:bg-slate-50' : 'hover:bg-white/[0.08]'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => {
                      setDropdownOpen(false);
                      setMobileSearchOpen(false);
                      setQuery('');
                      onOpenMovieDetails(item);
                    }}
                    className="flex items-center gap-3 min-w-0 flex-1 text-left cursor-pointer"
                  >
                    <div
                      className={`w-9 h-12 rounded-lg overflow-hidden shrink-0 flex items-center justify-center border ${
                        isLight ? 'border-slate-200 bg-slate-100' : 'border-white/10 bg-[#181B2B]'
                      }`}
                    >
                      {thumb && !thumbBroken ? (
                        <img
                          src={thumb}
                          alt={item.title}
                          width={36}
                          height={48}
                          loading="lazy"
                          decoding="async"
                          onError={() =>
                            setBrokenThumbs(prev => ({ ...prev, [item.id]: true }))
                          }
                          className="w-full h-full object-cover"
                          referrerPolicy="no-referrer"
                        />
                      ) : item.type === 'tv' ? (
                        <Tv className="w-4 h-4 text-[#8B5CF6]" />
                      ) : (
                        <Film className="w-4 h-4 text-[#8B5CF6]" />
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="text-xs font-bold truncate">{item.title}</div>
                      <div
                        className={`text-[11px] truncate ${
                          isLight ? 'text-slate-500' : 'text-slate-400'
                        }`}
                      >
                        {item.releaseYear} · {(item.genres || []).slice(0, 2).join(', ') || 'Cinema'}
                      </div>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setDropdownOpen(false);
                      setMobileSearchOpen(false);
                      setQuery('');
                      onWatchMovie(item);
                    }}
                    className="px-2.5 py-1.5 rounded-lg bg-[#7C3AED] hover:bg-[#6D28D9] text-white text-[11px] font-bold flex items-center gap-1 shrink-0 cursor-pointer whitespace-nowrap active:scale-95 transition-all"
                  >
                    <Play className="w-3 h-3 fill-white" />
                    <span>Watch</span>
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </div>
    );
  };

  return (
    <header
      className={`sticky top-0 z-40 border-b transition-colors duration-300 ${
        isLight
          ? 'bg-[#FAF8FF]/95 backdrop-blur-md border-[#7C3AED]/15 text-[#111216] shadow-[0_6px_22px_-12px_rgba(124,58,237,0.16)]'
          : 'bg-[#090711]/95 border-[#8B5CF6]/30 text-white shadow-[0_10px_28px_-8px_rgba(0,0,0,0.88)]'
      }`}
    >
      <div className="max-w-[1520px] mx-auto px-2.5 sm:px-6 lg:px-8 h-14 sm:h-16 flex items-center justify-between gap-2 sm:gap-4">
        {/* Zone 1 (Left): Theme-Aware CINEVERSE Brand */}
        <a
          href="/"
          onClick={(e) => {
            if (!e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey && e.button === 0) {
              e.preventDefault();
              onNavigateHome();
            }
          }}
          aria-label="CINEVERSE Home"
          className="flex items-center whitespace-nowrap shrink-0 group focus:outline-none focus-visible:ring-2 focus-visible:ring-[#8B5CF6] rounded-lg"
        >
          <CinverseLogo
            variant="emblem"
            alt="CINEVERSE"
            className="w-8 h-8 min-[420px]:hidden transition-transform duration-150 group-hover:scale-105"
          />
          <CinverseLogo
            variant={isLight ? 'light' : 'dark'}
            alt="CINEVERSE"
            className="hidden min-[420px]:block h-8 sm:h-9 w-auto max-w-[155px] transition-transform duration-150 group-hover:scale-[1.02]"
          />
        </a>

        {/* Zone 2 (Center): Live Search Bar */}
        <div ref={searchBoxRef} className="flex-1 max-w-xl relative min-w-[90px] mx-0.5 sm:mx-3">
          <form
            onSubmit={handleSubmit}
            className={`flex items-center rounded-full px-3 sm:px-4 py-1.5 transition-colors ${
              isLight
                ? 'bg-[#F5F2FF] border border-[#7C3AED]/20 focus-within:bg-white focus-within:border-[#7C3AED]'
                : 'cv-glass-input border-white/20'
            }`}
          >
            <Search
              className={`w-3.5 h-3.5 shrink-0 mr-1.5 ${
                isLight ? 'text-slate-500' : 'text-white/55'
              }`}
            />
            <input
              type="text"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setDropdownOpen(true);
              }}
              onFocus={() => {
                if (query.trim()) setDropdownOpen(true);
              }}
              placeholder="Search movies..."
              aria-label="Search CINEVERSE catalog"
              className={`w-full min-w-0 bg-transparent text-xs sm:text-sm focus:outline-none ${
                isLight
                  ? 'text-[#111216] placeholder-slate-500'
                  : 'text-white placeholder-white/45'
              }`}
            />
            {query && (
              <button
                type="button"
                onClick={() => {
                  setQuery('');
                  setDebouncedQuery('');
                  setDropdownOpen(false);
                }}
                aria-label="Clear search"
                className={`p-1 rounded-full mr-0.5 cursor-pointer transition-colors ${
                  isLight ? 'text-slate-500 hover:text-[#111216]' : 'text-white/55 hover:text-white'
                }`}
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </form>

          {renderSuggestionsList()}
        </div>

        {/* Zone 3 (Right): Theme Toggle, Subscribe, User Avatar */}
        <div className="flex items-center gap-1.5 sm:gap-2.5 shrink-0">
          {/* Dark/Light Mode Theme Toggle */}
          <button
            type="button"
            onClick={toggleTheme}
            aria-label={isLight ? 'Switch to dark mode' : 'Switch to light mode'}
            title={isLight ? 'Switch to dark mode' : 'Switch to light mode'}
            className={`w-8 h-8 sm:w-9 sm:h-9 rounded-full flex items-center justify-center transition-all cursor-pointer active:scale-95 ${
              isLight
                ? 'bg-[#F5F2FF] hover:bg-white border border-[#7C3AED]/25 text-[#6D28D9] shadow-sm'
                : 'cv-glass-pill text-white/90 hover:text-white border-white/20'
            }`}
          >
            {isLight ? (
              <Sun className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-[#6D28D9]" />
            ) : (
              <Moon className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-slate-200" />
            )}
          </button>

          {/* Premium Subscribe Button (Reference Gradient & Crown) */}
          <button
            type="button"
            onClick={onToggleUiSubscribe}
            aria-pressed={uiSubscribed}
            className={`h-8 sm:h-9 px-2.5 sm:px-3.5 rounded-full text-[11px] sm:text-xs font-bold flex items-center gap-1.5 transition-all whitespace-nowrap shrink-0 cursor-pointer active:scale-95 shadow-md ${
              uiSubscribed
                ? isLight
                  ? 'bg-[#ECEEF3] border border-slate-300 text-[#111216]'
                  : 'cv-glass-pill text-white/95 border-white/25'
                : 'cv-ref-subscribe-btn text-white'
            }`}
          >
            {uiSubscribed ? (
              <Check className={`w-3.5 h-3.5 shrink-0 ${isLight ? 'text-emerald-600' : 'text-emerald-400'}`} />
            ) : (
              <Crown className="w-3.5 h-3.5 shrink-0 text-white fill-white/20" />
            )}
            <span>{uiSubscribed ? 'Subscribed' : 'Subscribe'}</span>
          </button>

          {/* User Avatar (Purple 'N' or user profile, matching Reference) */}
          <button
            type="button"
            onClick={openAuthModal}
            title={user ? `${user.name} (${user.email})` : 'Sign in'}
            aria-label={user ? `Signed in as ${user.name}` : 'Sign in'}
            className="w-8 h-8 sm:w-9 sm:h-9 rounded-full bg-gradient-to-br from-[#9333EA] to-[#7C3AED] border border-white/30 shadow-[0_0_12px_rgba(147,51,234,0.45)] flex items-center justify-center text-xs font-black text-white shrink-0 cursor-pointer active:scale-95 transition-transform overflow-hidden"
          >
            {user?.avatar ? (
              <img
                src={user.avatar}
                alt={user.name}
                className="w-full h-full object-cover"
                referrerPolicy="no-referrer"
              />
            ) : (
              (user?.name?.[0] || 'N').toUpperCase()
            )}
          </button>
        </div>
      </div>
    </header>
  );
});
