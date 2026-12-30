import React, { useState, useEffect } from 'react';
import { Search, Play, ShieldAlert, Sparkles, AlertCircle, Crown, Lock, Star } from 'lucide-react';
import { AfterDarkItem } from '../../types/afterDark';
import { fetchAuthorizedAfterDarkCatalog } from '../../services/afterDarkService';
import { useTheme } from '../../context/ThemeContext';
import { useMembership } from '../../context/MembershipContext';

interface AfterDarkViewProps {
  onNavigateHome: () => void;
  onNavigatePath: (path: string) => void;
}

export const AfterDarkView: React.FC<AfterDarkViewProps> = ({ onNavigateHome, onNavigatePath }) => {
  const [items, setItems] = useState<AfterDarkItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [accessDenied, setAccessDenied] = useState<{
    code: 'AUTH_REQUIRED' | 'PREMIUM_REQUIRED' | 'ERROR';
    message: string;
  } | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedGenre, setSelectedGenre] = useState('All');
  const [selectedCountry, setSelectedCountry] = useState('All');
  const [reloadKey, setReloadKey] = useState(0);
  const { theme } = useTheme();
  const { openPremiumModal } = useMembership();
  const isLight = theme === 'light';

  useEffect(() => {
    let mounted = true;
    setLoading(true);
    setAccessDenied(null);
    fetchAuthorizedAfterDarkCatalog()
      .then((res) => {
        if (!mounted) return;
        if (res.ok) {
          setItems(res.items);
          setAccessDenied(null);
        } else {
          setItems([]);
          setAccessDenied({ code: res.code, message: res.message });
        }
        setLoading(false);
      })
      .catch((err) => {
        console.warn('[after-dark] unexpected view error:', err);
        if (mounted) {
          setItems([]);
          setAccessDenied({
            code: 'ERROR',
            message: 'Unable to load After Dark 18+ catalog right now.'
          });
          setLoading(false);
        }
      });
    return () => {
      mounted = false;
    };
  }, [reloadKey]);

  if (!loading && accessDenied) {
    const isCatalogError = accessDenied.code === 'ERROR';
    return (
      <div
        className={`min-h-[75vh] px-4 py-16 flex items-center justify-center ${
          isLight ? 'bg-[#FAF8FF] text-[#111216]' : 'bg-[#07060B] text-white'
        }`}
      >
        <div
          className={`max-w-lg w-full rounded-3xl border p-8 flex flex-col items-center text-center gap-5 ${
            isLight
              ? 'bg-white border-violet-200 shadow-xl'
              : 'bg-gradient-to-b from-[#170F2D] to-[#0A0714] border-[#8B5CF6]/45 shadow-2xl'
          }`}
        >
          <div className="w-14 h-14 rounded-2xl bg-[#7C3AED]/20 border border-[#A855F7]/40 flex items-center justify-center">
            {isCatalogError ? (
              <AlertCircle className="w-7 h-7 text-[#A855F7]" />
            ) : (
              <Lock className="w-7 h-7 text-[#A855F7]" />
            )}
          </div>
          <div className="flex flex-col gap-2">
            <h1 className="text-2xl font-black tracking-tight">AFTER DARK 18+</h1>
            <p className={`text-sm leading-relaxed ${isLight ? 'text-slate-600' : 'text-[#C8C2DA]'}`}>
              {accessDenied.message}
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-3 w-full">
            {isCatalogError ? (
              <button
                type="button"
                onClick={() => setReloadKey((k) => k + 1)}
                className="cv-keep-white px-6 py-3 rounded-xl bg-gradient-to-r from-[#7C3AED] via-[#8B5CF6] to-[#A855F7] text-white text-xs font-extrabold uppercase tracking-wider flex items-center gap-2 cursor-pointer"
              >
                <span>Retry Loading Catalog</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => openPremiumModal({ reason: 'after_dark' })}
                className="cv-keep-white px-6 py-3 rounded-xl bg-gradient-to-r from-[#7C3AED] via-[#8B5CF6] to-[#A855F7] text-white text-xs font-extrabold uppercase tracking-wider flex items-center gap-2 cursor-pointer"
              >
                <Crown className="w-4 h-4 text-amber-300" />
                <span>Get CINEVERSE PREMIUM ACCESS</span>
              </button>
            )}
            <button
              type="button"
              onClick={onNavigateHome}
              className={`px-5 py-3 rounded-xl border text-xs font-semibold cursor-pointer ${
                isLight
                  ? 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                  : 'bg-white/5 border-white/15 text-white hover:bg-white/10'
              }`}
            >
              Back to Home
            </button>
          </div>
        </div>
      </div>
    );
  }

  // Extract unique genres and countries
  const genresSet = new Set<string>();
  const countriesSet = new Set<string>();
  items.forEach((item) => {
    if (Array.isArray(item.genre)) {
      item.genre.forEach((g) => genresSet.add(g));
    } else if (item.genre) {
      genresSet.add(item.genre);
    }
    if (item.country) countriesSet.add(item.country);
  });
  const allGenres = ['All', ...Array.from(genresSet)];
  const allCountries = ['All', ...Array.from(countriesSet)];

  const filteredItems = items.filter((item) => {
    const matchesSearch =
      item.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
      item.description.toLowerCase().includes(searchQuery.toLowerCase());
    const matchesGenre =
      selectedGenre === 'All' ||
      (Array.isArray(item.genre) ? item.genre.includes(selectedGenre) : item.genre === selectedGenre);
    const matchesCountry = selectedCountry === 'All' || item.country === selectedCountry;
    return matchesSearch && matchesGenre && matchesCountry;
  });

  const featuredItems = items.filter((i) => i.featured);
  const heroItem = featuredItems[0] || items[0];

  const handleCardClick = (item: AfterDarkItem) => {
    onNavigatePath(`/after-dark/watch/${item.id}`);
  };

  return (
    <div className={`min-h-screen pb-28 md:pb-16 transition-colors duration-300 ${isLight ? 'bg-[#FAF8FF] text-[#111216]' : 'bg-[#07060B] text-white'}`}>
      {/* Hero Section */}
      {heroItem && (
        <div className="cv-dark-hero relative w-full h-[380px] sm:h-[460px] md:h-[520px] overflow-hidden bg-[#090611]">
          <div className="absolute inset-0">
            <img
              src={heroItem.thumbnailUrl || heroItem.poster}
              alt={heroItem.title}
              className="w-full h-full object-cover object-center filter blur-[1px] brightness-75 scale-105"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-[#090611]/95 via-[#090611]/60 to-[#090611]/25" />
            <div className="absolute inset-0 bg-gradient-to-r from-[#090611]/85 via-[#090611]/40 to-transparent" />
          </div>

          <div className="relative max-w-7xl mx-auto h-full px-4 sm:px-8 flex flex-col justify-end pb-8 sm:pb-12">
            <div className="flex flex-wrap items-center gap-2 mb-3">
              <span className="px-2.5 py-1 rounded-full bg-[#7C3AED] text-white text-[11px] sm:text-xs font-extrabold flex items-center gap-1.5 shadow-[0_0_15px_rgba(124,58,237,0.7)]">
                <ShieldAlert className="w-3.5 h-3.5" />
                18+ AFTER DARK
              </span>
              <span className="px-2.5 py-1 rounded-full bg-black/45 border border-white/15 backdrop-blur-md text-white text-[11px] sm:text-xs font-semibold">
                {heroItem.releaseYear}
              </span>
              <span className="px-2.5 py-1 rounded-full bg-black/45 border border-white/15 backdrop-blur-md text-white text-[11px] sm:text-xs font-semibold">
                {heroItem.country}
              </span>
            </div>

            <h1 className="text-3xl sm:text-5xl font-black tracking-tight text-white mb-2.5 drop-shadow-[0_4px_16px_rgba(0,0,0,0.85)]">
              {heroItem.title}
            </h1>

            <p className="text-[13px] sm:text-base text-white/85 max-w-2xl line-clamp-2 mb-5 drop-shadow">
              {heroItem.description}
            </p>

            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => handleCardClick(heroItem)}
                className="cine-btn-primary px-6 py-3 sm:px-7 sm:py-3.5 rounded-2xl text-white font-extrabold text-sm flex items-center gap-2 shadow-[0_8px_28px_rgba(124,58,237,0.6)] transition-transform hover:scale-105 active:scale-[0.98] cursor-pointer"
              >
                <Play className="w-4 h-4 sm:w-5 sm:h-5 fill-white" />
                WATCH NOW
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Content Filter & Search Bar */}
      <div className="max-w-7xl mx-auto px-4 sm:px-8 pt-8 pb-6">
        <div className="flex flex-col md:flex-row items-stretch md:items-center justify-between gap-4">
          <div className="relative flex-1 max-w-md">
            <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search After Dark movies & content..."
              className={`w-full pl-11 pr-4 py-3 rounded-2xl text-sm font-medium border transition-all outline-none ${
                isLight
                  ? 'bg-white border-violet-200 text-[#111216] focus:border-[#7C3AED] focus:ring-2 focus:ring-[#7C3AED]/20'
                  : 'bg-[#130F1A] border-white/10 text-white focus:border-[#8B5CF6] focus:ring-2 focus:ring-[#8B5CF6]/30'
              }`}
            />
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <select
              value={selectedGenre}
              onChange={(e) => setSelectedGenre(e.target.value)}
              className={`px-4 py-3 rounded-2xl text-xs sm:text-sm font-semibold border outline-none cursor-pointer ${
                isLight
                  ? 'bg-white border-violet-200 text-[#111216]'
                  : 'bg-[#130F1A] border-white/10 text-white'
              }`}
            >
              {allGenres.map((g) => (
                <option key={g} value={g}>{g === 'All' ? 'All Genres' : g}</option>
              ))}
            </select>

            <select
              value={selectedCountry}
              onChange={(e) => setSelectedCountry(e.target.value)}
              className={`px-4 py-3 rounded-2xl text-xs sm:text-sm font-semibold border outline-none cursor-pointer ${
                isLight
                  ? 'bg-white border-violet-200 text-[#111216]'
                  : 'bg-[#130F1A] border-white/10 text-white'
              }`}
            >
              {allCountries.map((c) => (
                <option key={c} value={c}>{c === 'All' ? 'All Countries' : c}</option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* Movie Grid using 16:9 Thumbnail */}
      <div className="max-w-7xl mx-auto px-4 sm:px-8">
        <div className="flex items-center justify-between mb-6">
          <h2 className="text-xl sm:text-2xl font-extrabold tracking-tight flex items-center gap-2">
            <Sparkles className="w-5 h-5 text-[#A78BFA]" />
            Catalog ({filteredItems.length})
          </h2>
        </div>

        {loading ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4 sm:gap-6">
            {[1, 2, 3, 4].map((n) => (
              <div key={n} className="aspect-video rounded-2xl bg-white/5 animate-pulse" />
            ))}
          </div>
        ) : filteredItems.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-20 text-center gap-3">
            <AlertCircle className="w-12 h-12 text-[#8B5CF6]" />
            <h3 className="text-lg font-bold">No After Dark Content Found</h3>
            <p className="text-sm text-gray-400 max-w-md">
              No movies match your current search or filters. Admins can add content via the CINEVERSE AFTER DARK CMS.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4 sm:gap-6">
            {filteredItems.map((item) => (
              <div
                key={item.id}
                onClick={() => handleCardClick(item)}
                className={`group relative flex flex-col rounded-2xl overflow-hidden border transition-all duration-300 md:hover:scale-[1.02] md:hover:shadow-[0_12px_40px_rgba(124,58,237,0.35)] cursor-pointer ${
                  isLight
                    ? 'bg-white border-violet-200 shadow-sm'
                    : 'bg-[#120E18] border-white/10'
                }`}
              >
                {/* 16:9 Landscape Thumbnail Container */}
                <div className="relative aspect-video w-full overflow-hidden bg-gray-900">
                  <img
                    src={item.thumbnailUrl || item.poster}
                    alt={item.title}
                    className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
                    loading="lazy"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-transparent to-transparent opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
                    <div className="w-12 h-12 rounded-full bg-[#7C3AED] text-white flex items-center justify-center shadow-[0_0_20px_rgba(124,58,237,0.9)] transform scale-90 group-hover:scale-100 transition-transform">
                      <Play className="w-5 h-5 fill-white ml-0.5" />
                    </div>
                  </div>

                  <div className="absolute top-2.5 left-2.5 px-2 py-0.5 rounded-md bg-black/70 backdrop-blur-md text-amber-300 text-[10px] font-extrabold flex items-center gap-1">
                    <Star className="w-3 h-3 fill-amber-300" />
                    {item.rating}
                  </div>

                  <div className="absolute top-2.5 right-2.5 px-2 py-0.5 rounded-md bg-[#7C3AED] text-white text-[10px] font-black">
                    18+
                  </div>
                </div>

                <div className="p-4 flex flex-col gap-1.5 flex-1 justify-between">
                  <div>
                    <h3 className={`font-bold text-sm sm:text-base line-clamp-1 group-hover:text-[#A78BFA] transition-colors ${isLight ? 'text-[#111216]' : 'text-white'}`}>
                      {item.title}
                    </h3>
                    <div className="flex items-center gap-2 text-xs text-gray-400 mt-1">
                      <span>{item.releaseYear}</span>
                      <span>•</span>
                      <span>{item.country}</span>
                      <span>•</span>
                      <span className="truncate">{Array.isArray(item.genre) ? item.genre.join(', ') : item.genre}</span>
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
