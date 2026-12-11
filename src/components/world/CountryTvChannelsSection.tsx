import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  ChevronDown,
  ChevronUp,
  Globe,
  RefreshCw,
  Search,
  Settings,
  Tv,
  X
} from 'lucide-react';
import { TvChannel, TvCountry } from '../../types/tvChannel';
import { fetchTvChannels, fetchTvCountries } from '../../services/tvChannelService';
import { useAuth } from '../../context/AuthContext';
import { CountryFlag } from '../CountryFlag';
import { TvChannelCard } from './TvChannelCard';
import { TvChannelPlayerModal } from './TvChannelPlayerModal';

interface CountryTvChannelsSectionProps {
  mode: 'worldwide' | 'country';
  /** When mode === 'country', filters directory to the matching country */
  countrySlug?: string;
  countryCode?: string;
  countryName?: string;
  /** Optional compact preview mode (shows first 5 cards + CTA) */
  compactPreview?: boolean;
  onViewAllCountryChannels?: () => void;
  onNavigateToWorldCinema?: () => void;
  onOpenAdminCountryTv?: () => void;
  onLoadedChannelCount?: (count: number) => void;
}

const DEFAULT_CARDS_PER_COUNTRY = 5;

export const CountryTvChannelsSection: React.FC<CountryTvChannelsSectionProps> = ({
  mode,
  countrySlug,
  countryCode,
  countryName,
  compactPreview = false,
  onViewAllCountryChannels,
  onNavigateToWorldCinema,
  onOpenAdminCountryTv,
  onLoadedChannelCount
}) => {
  const { isAdmin } = useAuth();

  const [countries, setCountries] = useState<TvCountry[]>([]);
  const [channels, setChannels] = useState<TvChannel[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [selectedCountryId, setSelectedCountryId] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [expandedCountryIds, setExpandedCountryIds] = useState<Record<string, boolean>>({});
  const [failedFlagIds, setFailedFlagIds] = useState<Record<string, boolean>>({});
  const [activePlayerState, setActivePlayerState] = useState<{
    channel: TvChannel;
    country?: TvCountry | null;
  } | null>(null);

  const loadDirectory = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      // Public queries strictly include where('enabled', '==', true) to stay synchronized with Firestore rules.
      const [fetchedCountries, fetchedChannels] = await Promise.all([
        fetchTvCountries(false),
        fetchTvChannels(false)
      ]);
      setCountries(fetchedCountries);
      setChannels(fetchedChannels);
    } catch (err: any) {
      setError(err?.message || 'Unable to load Country TV Channels directory right now.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadDirectory();
  }, [loadDirectory]);

  // Match country when inside a single country World Cinema page
  const matchedSingleCountry = useMemo(() => {
    if (mode !== 'country') return null;
    const normSlug = (countrySlug || '').toLowerCase().trim();
    const normCode = (countryCode || '').toUpperCase().trim();
    const normName = (countryName || '').toLowerCase().trim();

    return (
      countries.find((c) => {
        if (normSlug && c.slug.toLowerCase() === normSlug) return true;
        if (normCode && c.countryCode?.toUpperCase() === normCode) return true;
        if (normName && c.name.toLowerCase() === normName) return true;
        return false;
      }) || null
    );
  }, [mode, countries, countrySlug, countryCode, countryName]);

  // Notify parent page (e.g., CountryLandingPage tab badge) of channel count
  useEffect(() => {
    if (!onLoadedChannelCount) return;
    if (mode === 'country') {
      if (!matchedSingleCountry) {
        onLoadedChannelCount(0);
      } else {
        const count = channels.filter((ch) => ch.countryId === matchedSingleCountry.id).length;
        onLoadedChannelCount(count);
      }
    } else {
      onLoadedChannelCount(channels.length);
    }
  }, [mode, matchedSingleCountry, channels, onLoadedChannelCount]);

  // Pre-build channels grouped by countryId
  const channelsByCountryId = useMemo(() => {
    const map = new Map<string, TvChannel[]>();
    channels.forEach((ch) => {
      const bucket = map.get(ch.countryId) || [];
      bucket.push(ch);
      map.set(ch.countryId, bucket);
    });
    return map;
  }, [channels]);

  const normalizedSearch = searchQuery.trim().toLowerCase();

  // Dynamic country containers to render after applying country filter + search query
  const visibleCountryGroups = useMemo(() => {
    if (mode === 'country') {
      if (!matchedSingleCountry) return [];
      const list = channelsByCountryId.get(matchedSingleCountry.id) || [];
      const filteredList = normalizedSearch
        ? list.filter(
            (ch) =>
              ch.name.toLowerCase().includes(normalizedSearch) ||
              ch.description.toLowerCase().includes(normalizedSearch) ||
              (ch.category || '').toLowerCase().includes(normalizedSearch)
          )
        : list;
      return [{ country: matchedSingleCountry, channels: filteredList }];
    }

    return countries
      .filter((c) => selectedCountryId === 'ALL' || c.id === selectedCountryId)
      .map((c) => {
        const allForCountry = channelsByCountryId.get(c.id) || [];
        if (!normalizedSearch) {
          return { country: c, channels: allForCountry };
        }
        const countryMatches =
          c.name.toLowerCase().includes(normalizedSearch) ||
          (c.subtitle || '').toLowerCase().includes(normalizedSearch);
        const matchingChannels = allForCountry.filter(
          (ch) =>
            countryMatches ||
            ch.name.toLowerCase().includes(normalizedSearch) ||
            ch.description.toLowerCase().includes(normalizedSearch) ||
            (ch.category || '').toLowerCase().includes(normalizedSearch)
        );
        return { country: c, channels: matchingChannels };
      })
      .filter((group) => {
        if (normalizedSearch) {
          const countryMatches =
            group.country.name.toLowerCase().includes(normalizedSearch) ||
            (group.country.subtitle || '').toLowerCase().includes(normalizedSearch);
          return countryMatches || group.channels.length > 0;
        }
        return true;
      });
  }, [
    mode,
    matchedSingleCountry,
    countries,
    selectedCountryId,
    channelsByCountryId,
    normalizedSearch
  ]);

  const renderCountryFlagVisual = (c: TvCountry, sizeClass = 'w-6 h-4') => {
    if (c.flagUrl && !failedFlagIds[c.id]) {
      return (
        <img
          src={c.flagUrl}
          alt={`${c.name} flag`}
          className={`${sizeClass} rounded-[3px] object-cover shrink-0 ring-1 ring-white/25`}
          loading="lazy"
          onError={() => setFailedFlagIds((prev) => ({ ...prev, [c.id]: true }))}
        />
      );
    }
    if (c.countryCode) {
      return (
        <CountryFlag
          code={c.countryCode}
          name={c.name}
          className={`${sizeClass} rounded-[3px] shrink-0 overflow-hidden ring-1 ring-white/25`}
        />
      );
    }
    return (
      <span className={`${sizeClass} rounded-[3px] bg-sky-500/25 border border-sky-400/40 flex items-center justify-center shrink-0`}>
        <Globe className="w-3 h-3 text-sky-300" />
      </span>
    );
  };

  const toggleExpandCountry = (countryId: string) => {
    setExpandedCountryIds((prev) => ({ ...prev, [countryId]: !prev[countryId] }));
  };

  return (
    <section
      aria-label="Country TV Channels Directory"
      className="cv-tv-glass-surface w-full text-white space-y-5 sm:space-y-6"
    >
      {/* Full Liquid Glass Hero Banner in Worldwide Directory Mode */}
      {mode === 'worldwide' && (
        <div className="cv-tv-glass-hero relative rounded-3xl overflow-hidden px-5 sm:px-8 py-6 sm:py-9">
          {/* Ambient Atmospheric Gradients */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -top-24 -left-16 w-72 h-72 rounded-full bg-sky-400/20 blur-3xl"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -bottom-24 right-1/4 w-80 h-72 rounded-full bg-blue-600/25 blur-3xl"
          />

          {/* Crisp Inline SVG Orbital Globe & Broadcast Mosaic Artwork */}
          <svg
            aria-hidden="true"
            viewBox="0 0 600 260"
            className="pointer-events-none absolute right-0 top-0 h-full w-auto opacity-35 sm:opacity-55 select-none"
            preserveAspectRatio="xMaxYMid slice"
          >
            <defs>
              <radialGradient id="cvGlobeGlow" cx="50%" cy="50%" r="50%">
                <stop offset="0%" stopColor="#38BDF8" stopOpacity="0.65" />
                <stop offset="65%" stopColor="#2563EB" stopOpacity="0.22" />
                <stop offset="100%" stopColor="#040B1B" stopOpacity="0" />
              </radialGradient>
              <linearGradient id="cvScreenTile" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stopColor="#38BDF8" stopOpacity="0.32" />
                <stop offset="100%" stopColor="#1E3A8A" stopOpacity="0.1" />
              </linearGradient>
            </defs>
            <circle cx="310" cy="130" r="118" fill="url(#cvGlobeGlow)" />
            <circle cx="310" cy="130" r="90" fill="none" stroke="#38BDF8" strokeOpacity="0.38" strokeWidth="1.2" />
            <ellipse cx="310" cy="130" rx="48" ry="90" fill="none" stroke="#7DD3FC" strokeOpacity="0.3" strokeWidth="1" />
            <ellipse cx="310" cy="130" rx="90" ry="34" fill="none" stroke="#7DD3FC" strokeOpacity="0.3" strokeWidth="1" />
            <ellipse cx="310" cy="130" rx="90" ry="66" fill="none" stroke="#38BDF8" strokeOpacity="0.2" strokeWidth="0.8" />
            <path d="M180 155 Q310 45 470 115" fill="none" stroke="#38BDF8" strokeOpacity="0.45" strokeWidth="1.5" strokeDasharray="4 4" />
            {/* Perspective Broadcast Grid */}
            <g transform="translate(425, 30)">
              <rect x="0" y="10" width="46" height="30" rx="5" fill="url(#cvScreenTile)" stroke="#38BDF8" strokeOpacity="0.35" />
              <rect x="54" y="4" width="52" height="34" rx="5" fill="url(#cvScreenTile)" stroke="#38BDF8" strokeOpacity="0.3" />
              <rect x="114" y="0" width="52" height="36" rx="5" fill="url(#cvScreenTile)" stroke="#38BDF8" strokeOpacity="0.25" />
              <rect x="0" y="48" width="46" height="30" rx="5" fill="url(#cvScreenTile)" stroke="#60A5FA" strokeOpacity="0.35" />
              <rect x="54" y="46" width="52" height="34" rx="5" fill="url(#cvScreenTile)" stroke="#38BDF8" strokeOpacity="0.4" />
              <rect x="114" y="44" width="52" height="36" rx="5" fill="url(#cvScreenTile)" stroke="#60A5FA" strokeOpacity="0.28" />
              <rect x="0" y="86" width="46" height="30" rx="5" fill="url(#cvScreenTile)" stroke="#38BDF8" strokeOpacity="0.3" />
              <rect x="54" y="88" width="52" height="34" rx="5" fill="url(#cvScreenTile)" stroke="#60A5FA" strokeOpacity="0.35" />
              <rect x="114" y="88" width="52" height="36" rx="5" fill="url(#cvScreenTile)" stroke="#38BDF8" strokeOpacity="0.22" />
            </g>
          </svg>

          <div className="relative z-10 flex flex-col lg:flex-row lg:items-end justify-between gap-6">
            <div className="space-y-3 max-w-2xl">
              <div className="flex items-center gap-2.5 text-xs font-extrabold uppercase tracking-[0.22em] text-sky-300">
                <span>WORLD CINEMA</span>
                <span className="h-px w-10 bg-sky-400/50" aria-hidden="true" />
              </div>

              <h1 className="text-3xl sm:text-4xl lg:text-5xl font-black tracking-tight text-white leading-[1.08]">
                Country <span className="text-sky-400">TV Channels</span>
              </h1>

              <p className="text-xs sm:text-sm text-sky-100/85 max-w-xl leading-relaxed">
                Explore official country-wise television channels, cultural broadcasts, and verified live streams from around the world.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 shrink-0">
              {isAdmin && onOpenAdminCountryTv && (
                <button
                  type="button"
                  onClick={onOpenAdminCountryTv}
                  className="min-h-[44px] px-4 py-2 rounded-xl bg-sky-500/20 hover:bg-sky-500/30 border border-sky-400/45 text-xs font-bold text-sky-100 inline-flex items-center gap-2 transition-colors"
                >
                  <Settings className="w-4 h-4 text-sky-300" />
                  <span>Manage Country TV Channels</span>
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Compact Section Header when embedded inside a single Country page */}
      {mode === 'country' && (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <Tv className="w-4 h-4 text-sky-400" />
              <h2 className="text-base sm:text-lg font-bold text-white">
                {countryName ? `${countryName} TV Channels` : 'Country TV Channels'}
              </h2>
            </div>
            <p className="text-xs text-sky-200/75 mt-0.5">
              Official television networks &amp; live streams from {countryName || 'this region'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {compactPreview && onViewAllCountryChannels && (
              <button
                type="button"
                onClick={onViewAllCountryChannels}
                className="min-h-[40px] px-3.5 py-1.5 rounded-xl bg-sky-500/15 hover:bg-sky-500/25 border border-sky-400/35 text-xs font-semibold text-sky-200 inline-flex items-center gap-1.5 transition-colors"
              >
                <span>View All</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            )}
            {onNavigateToWorldCinema && (
              <button
                type="button"
                onClick={onNavigateToWorldCinema}
                className="min-h-[40px] px-3.5 py-1.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/15 text-xs font-semibold text-white inline-flex items-center gap-1.5 transition-colors"
              >
                <Globe className="w-3.5 h-3.5 text-sky-400" />
                <span>All Countries TV Directory</span>
              </button>
            )}
            {isAdmin && onOpenAdminCountryTv && (
              <button
                type="button"
                onClick={onOpenAdminCountryTv}
                className="min-h-[40px] px-3.5 py-1.5 rounded-xl bg-sky-500/20 hover:bg-sky-500/30 border border-sky-400/40 text-xs font-bold text-sky-100 inline-flex items-center gap-1.5 transition-colors"
              >
                <Settings className="w-3.5 h-3.5 text-sky-300" />
                <span>Manage Channels</span>
              </button>
            )}
          </div>
        </div>
      )}

      {/* Search & Dynamic Country Quick-Filter Strip */}
      {!loading && !error && (countries.length > 0 || (mode === 'country' && channels.length > 0)) && (
        <div className="cv-tv-glass-container rounded-2xl p-3 sm:p-4 space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            {/* Search Input */}
            <div className="relative flex-1 max-w-md">
              <Search className="w-4 h-4 text-sky-300 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={
                  mode === 'worldwide'
                    ? 'Search channels or countries...'
                    : `Search ${countryName || 'country'} TV channels...`
                }
                className="w-full min-h-[44px] pl-10 pr-9 py-2 rounded-xl bg-[#040B1B]/90 border border-sky-400/30 focus:border-sky-300 text-xs sm:text-sm text-white placeholder-slate-400 focus:outline-none transition-colors"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label="Clear TV search"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 text-slate-400 hover:text-white"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            {mode === 'worldwide' && (
              <div className="text-xs text-sky-200/80 font-medium tabular-nums shrink-0">
                Showing {visibleCountryGroups.length}{' '}
                {visibleCountryGroups.length === 1 ? 'Country' : 'Countries'} •{' '}
                {visibleCountryGroups.reduce((sum, g) => sum + g.channels.length, 0)} Channels
              </div>
            )}
          </div>

          {/* Dynamic Country Selector Bar (Worldwide mode only) */}
          {mode === 'worldwide' && countries.length > 0 && (
            <div className="flex items-center gap-2 overflow-x-auto scrollbar-none pb-0.5 pt-1">
              <span className="text-[11px] font-semibold text-sky-200/75 whitespace-nowrap shrink-0 flex items-center gap-1.5 pr-1">
                <Globe className="w-3.5 h-3.5 text-sky-400" />
                <span>Select Country:</span>
              </span>

              <button
                type="button"
                onClick={() => setSelectedCountryId('ALL')}
                className={`min-h-[40px] px-3.5 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap transition-all shrink-0 ${
                  selectedCountryId === 'ALL'
                    ? 'cv-tv-watch-btn text-white'
                    : 'bg-[#071530]/80 hover:bg-[#0B224B] border border-sky-400/25 text-sky-100/90'
                }`}
              >
                All Countries
              </button>

              {countries.map((c) => {
                const count = (channelsByCountryId.get(c.id) || []).length;
                const active = selectedCountryId === c.id;
                return (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => setSelectedCountryId(c.id)}
                    className={`min-h-[40px] px-3 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap flex items-center gap-2 transition-all shrink-0 ${
                      active
                        ? 'cv-tv-watch-btn text-white'
                        : 'bg-[#071530]/80 hover:bg-[#0B224B] border border-sky-400/25 text-sky-100/90'
                    }`}
                  >
                    {renderCountryFlagVisual(c, 'w-5 h-3.5')}
                    <span>{c.name}</span>
                    <span className="text-[10px] font-mono opacity-80 tabular-nums">({count})</span>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Loading Skeleton State */}
      {loading && (
        <div className="space-y-5">
          {[1, 2].map((sectionIdx) => (
            <div key={sectionIdx} className="cv-tv-glass-container rounded-3xl p-4 sm:p-6 space-y-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-7 rounded-md bg-sky-400/15 animate-pulse" />
                  <div className="space-y-1.5">
                    <div className="h-4 w-40 rounded bg-sky-400/20 animate-pulse" />
                    <div className="h-3 w-28 rounded bg-sky-400/10 animate-pulse" />
                  </div>
                </div>
                <div className="h-8 w-24 rounded-xl bg-sky-400/15 animate-pulse" />
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-3 sm:gap-4">
                {[1, 2, 3, 4, 5].map((cardIdx) => (
                  <div
                    key={cardIdx}
                    className="h-64 rounded-2xl bg-[#071530]/75 border border-sky-400/15 animate-pulse"
                  />
                ))}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Error State */}
      {!loading && error && (
        <div className="cv-tv-glass-container rounded-3xl p-6 sm:p-8 text-center flex flex-col items-center gap-3">
          <AlertCircle className="w-8 h-8 text-rose-400" />
          <div className="space-y-1">
            <h3 className="text-sm sm:text-base font-bold text-white">Unable to Load Country TV Channels</h3>
            <p className="text-xs text-slate-300 max-w-md">{error}</p>
          </div>
          <button
            type="button"
            onClick={() => void loadDirectory()}
            className="cv-tv-watch-btn min-h-[44px] px-4 py-2 rounded-xl text-xs font-bold text-white inline-flex items-center gap-2"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Retry</span>
          </button>
        </div>
      )}

      {/* Empty Directory State (Zero hardcoded dummy data) */}
      {!loading && !error && visibleCountryGroups.length === 0 && (
        <div className="cv-tv-glass-container rounded-3xl p-8 sm:p-10 text-center flex flex-col items-center gap-3">
          <div className="w-14 h-14 rounded-2xl bg-sky-500/15 border border-sky-400/30 flex items-center justify-center">
            <Tv className="w-7 h-7 text-sky-300" />
          </div>
          {normalizedSearch ? (
            <>
              <h3 className="text-base font-bold text-white">No Matching Countries or Channels</h3>
              <p className="text-xs text-slate-300 max-w-md">
                No TV channels matched &quot;{searchQuery}&quot;. Try another channel or country name.
              </p>
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setSelectedCountryId('ALL');
                }}
                className="cv-tv-watch-btn min-h-[44px] px-4 py-2 rounded-xl text-xs font-bold text-white"
              >
                Reset Search &amp; Filter
              </button>
            </>
          ) : (
            <>
              <h3 className="text-base font-bold text-white">
                {mode === 'country' && countryName
                  ? `No TV Channels Configured for ${countryName} Yet`
                  : 'No Country TV Channels Published Yet'}
              </h3>
              <p className="text-xs text-slate-300 max-w-md leading-relaxed">
                {mode === 'country'
                  ? 'Channels added and enabled by the site administrator for this country will appear here automatically.'
                  : 'Countries and television channels added in the Admin Panel will appear here dynamically.'}
              </p>
              <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
                {mode === 'country' && onNavigateToWorldCinema && countries.length > 0 && (
                  <button
                    type="button"
                    onClick={onNavigateToWorldCinema}
                    className="cv-tv-watch-btn min-h-[44px] px-4 py-2 rounded-xl text-xs font-bold text-white inline-flex items-center gap-2"
                  >
                    <Globe className="w-4 h-4" />
                    <span>Explore All Country TV Channels</span>
                  </button>
                )}
                {isAdmin && onOpenAdminCountryTv && (
                  <button
                    type="button"
                    onClick={onOpenAdminCountryTv}
                    className="min-h-[44px] px-4 py-2 rounded-xl bg-sky-500/20 hover:bg-sky-500/30 border border-sky-400/40 text-xs font-bold text-sky-100 inline-flex items-center gap-2"
                  >
                    <Settings className="w-4 h-4 text-sky-300" />
                    <span>Manage Country TV Channels</span>
                  </button>
                )}
              </div>
            </>
          )}
        </div>
      )}

      {/* Country-Wise Liquid Glass Containers */}
      {!loading && !error && visibleCountryGroups.length > 0 && (
        <div className="space-y-5 sm:space-y-6">
          {visibleCountryGroups.map(({ country, channels: countryChannels }) => {
            const isExpanded =
              Boolean(expandedCountryIds[country.id]) ||
              (mode === 'worldwide' && selectedCountryId === country.id) ||
              (mode === 'country' && !compactPreview);

            const hasMore = countryChannels.length > DEFAULT_CARDS_PER_COUNTRY;
            const visibleChannels = isExpanded
              ? countryChannels
              : countryChannels.slice(0, DEFAULT_CARDS_PER_COUNTRY);

            return (
              <div
                key={country.id}
                className="cv-tv-glass-container rounded-3xl p-4 sm:p-5 lg:p-6 space-y-4"
              >
                {/* Country Header */}
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    {renderCountryFlagVisual(country, 'w-9 h-6 sm:w-10 sm:h-7')}
                    <div className="min-w-0">
                      <h2 className="text-base sm:text-lg lg:text-xl font-extrabold text-white tracking-tight truncate">
                        {country.name} TV Channels
                      </h2>
                      <p className="text-[11px] sm:text-xs text-sky-200/75 truncate">
                        {country.subtitle || `Television broadcasts & channels from ${country.name}`}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2.5 shrink-0">
                    <span className="px-2.5 py-1 rounded-full bg-emerald-500/15 border border-emerald-400/35 text-emerald-300 text-[11px] font-bold tabular-nums">
                      {countryChannels.length}{' '}
                      {countryChannels.length === 1 ? 'Channel' : 'Channels'}
                    </span>

                    {compactPreview && onViewAllCountryChannels ? (
                      <button
                        type="button"
                        onClick={onViewAllCountryChannels}
                        className="min-h-[38px] px-3.5 py-1.5 rounded-xl bg-sky-500/15 hover:bg-sky-500/25 border border-sky-400/40 text-xs font-bold text-white inline-flex items-center gap-1.5 transition-colors"
                      >
                        <span>View All</span>
                        <ArrowRight className="w-3.5 h-3.5 text-sky-300" />
                      </button>
                    ) : hasMore ? (
                      <button
                        type="button"
                        onClick={() => toggleExpandCountry(country.id)}
                        className="min-h-[38px] px-3.5 py-1.5 rounded-xl bg-sky-500/15 hover:bg-sky-500/25 border border-sky-400/40 text-xs font-bold text-white inline-flex items-center gap-1.5 transition-colors"
                      >
                        <span>{isExpanded ? 'Show Less' : 'View All'}</span>
                        {isExpanded ? (
                          <ChevronUp className="w-3.5 h-3.5 text-sky-300" />
                        ) : (
                          <ChevronDown className="w-3.5 h-3.5 text-sky-300" />
                        )}
                      </button>
                    ) : null}
                  </div>
                </div>

                {/* Channel Grid (Desktop 4-5, Tablet 3, Mobile 2) */}
                {visibleChannels.length > 0 ? (
                  <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-3 sm:gap-4">
                    {visibleChannels.map((ch) => (
                      <TvChannelCard
                        key={ch.id}
                        channel={ch}
                        country={country}
                        onWatchChannel={(selected) =>
                          setActivePlayerState({ channel: selected, country })
                        }
                      />
                    ))}
                  </div>
                ) : (
                  <div className="rounded-2xl bg-[#040B1B]/65 border border-sky-400/15 py-6 px-4 text-center text-xs text-slate-300">
                    No channels have been added under {country.name} yet.
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Embedded Liquid Glass Live Player Modal */}
      <TvChannelPlayerModal
        channel={activePlayerState?.channel || null}
        country={activePlayerState?.country}
        onClose={() => setActivePlayerState(null)}
      />
    </section>
  );
};
