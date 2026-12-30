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
import { useTheme } from '../../context/ThemeContext';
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
  const { theme } = useTheme();
  const isLight = theme === 'light';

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
      <span className={`${sizeClass} rounded-[3px] bg-[#7C3AED]/20 border border-[#8B5CF6]/45 flex items-center justify-center shrink-0`}>
        <Globe className="w-3 h-3 text-[#A78BFA]" />
      </span>
    );
  };

  const toggleExpandCountry = (countryId: string) => {
    setExpandedCountryIds((prev) => ({ ...prev, [countryId]: !prev[countryId] }));
  };

  return (
    <section
      aria-label="Country TV Channels Directory"
      className={`w-full space-y-5 sm:space-y-6 ${isLight ? 'text-[#111216]' : 'text-white'}`}
    >
      {/* Solid Hero Banner in Worldwide Directory Mode */}
      {mode === 'worldwide' && (
        <div className="cv-tv-glass-hero relative rounded-2xl overflow-hidden px-5 sm:px-8 py-6 sm:py-8 border-t-2 border-t-[#7C3AED]">
          <div className="relative z-10 flex flex-col lg:flex-row lg:items-end justify-between gap-6">
            <div className="space-y-3 max-w-2xl">
              <div
                className={`flex items-center gap-2.5 text-xs font-extrabold uppercase tracking-[0.22em] ${
                  isLight ? 'text-[#6D28D9]' : 'text-[#A78BFA]'
                }`}
              >
                <span>WORLD CINEMA</span>
                <span
                  className={`h-px w-10 ${isLight ? 'bg-[#7C3AED]/60' : 'bg-[#8B5CF6]/70'}`}
                  aria-hidden="true"
                />
              </div>

              <h1
                className={`text-3xl sm:text-4xl lg:text-5xl font-black tracking-tight leading-[1.08] ${
                  isLight ? 'text-[#111216]' : 'text-white'
                }`}
              >
                Country{' '}
                <span className={isLight ? 'text-[#7C3AED]' : 'text-[#A78BFA]'}>TV Channels</span>
              </h1>

              <p
                className={`text-xs sm:text-sm max-w-xl leading-relaxed ${
                  isLight ? 'text-[#565B68]' : 'text-white/75'
                }`}
              >
                Explore official country-wise television channels, cultural broadcasts, and verified live streams from around the world.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 shrink-0">
              {isAdmin && onOpenAdminCountryTv && (
                <button
                  type="button"
                  onClick={onOpenAdminCountryTv}
                  className={`min-h-[44px] px-4 py-2 rounded-xl border text-xs font-bold inline-flex items-center gap-2 transition-colors ${
                    isLight
                      ? 'bg-[#F5F2FF] hover:bg-[#EDE9FE] border-[#7C3AED]/25 text-[#111216]'
                      : 'bg-[#181820] hover:bg-[#22222D] border-white/20 text-white'
                  }`}
                >
                  <Settings className={`w-4 h-4 ${isLight ? 'text-[#7C3AED]' : 'text-[#A78BFA]'}`} />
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
              <Tv className={`w-4 h-4 ${isLight ? 'text-[#7C3AED]' : 'text-[#A78BFA]'}`} />
              <h2 className={`text-base sm:text-lg font-bold ${isLight ? 'text-[#111216]' : 'text-white'}`}>
                {countryName ? `${countryName} TV Channels` : 'Country TV Channels'}
              </h2>
            </div>
            <p className={`text-xs mt-0.5 ${isLight ? 'text-[#565B68]' : 'text-white/65'}`}>
              Official television networks &amp; live streams from {countryName || 'this region'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {compactPreview && onViewAllCountryChannels && (
              <button
                type="button"
                onClick={onViewAllCountryChannels}
                className="min-h-[40px] px-3.5 py-1.5 rounded-xl bg-[#7C3AED] hover:bg-[#6D28D9] text-xs font-semibold text-white inline-flex items-center gap-1.5 transition-colors"
              >
                <span>View All</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            )}
            {onNavigateToWorldCinema && (
              <button
                type="button"
                onClick={onNavigateToWorldCinema}
                className={`min-h-[40px] px-3.5 py-1.5 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 transition-colors ${
                  isLight
                    ? 'bg-white hover:bg-[#F5F2FF] border-[#7C3AED]/25 text-[#111216]'
                    : 'bg-[#14141B] hover:bg-[#1E1E28] border-white/15 text-white'
                }`}
              >
                <Globe className={`w-3.5 h-3.5 ${isLight ? 'text-[#7C3AED]' : 'text-[#A78BFA]'}`} />
                <span>All Countries TV Directory</span>
              </button>
            )}
            {isAdmin && onOpenAdminCountryTv && (
              <button
                type="button"
                onClick={onOpenAdminCountryTv}
                className={`min-h-[40px] px-3.5 py-1.5 rounded-xl border text-xs font-bold inline-flex items-center gap-1.5 transition-colors ${
                  isLight
                    ? 'bg-[#F5F2FF] hover:bg-[#EDE9FE] border-[#7C3AED]/25 text-[#111216]'
                    : 'bg-[#181820] hover:bg-[#22222D] border-white/20 text-white'
                }`}
              >
                <Settings className={`w-3.5 h-3.5 ${isLight ? 'text-[#7C3AED]' : 'text-[#A78BFA]'}`} />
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
              <Search
                className={`w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none ${
                  isLight ? 'text-[#646874]' : 'text-white/55'
                }`}
              />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={
                  mode === 'worldwide'
                    ? 'Search channels or countries...'
                    : `Search ${countryName || 'country'} TV channels...`
                }
                className={`w-full min-h-[44px] pl-10 pr-9 py-2 rounded-xl border text-xs sm:text-sm focus:outline-none transition-colors ${
                  isLight
                    ? 'bg-[#F5F2FF] border-[#7C3AED]/20 focus:bg-white focus:border-[#7C3AED] text-[#111216] placeholder-[#646874]'
                    : 'bg-[#09090D] border-white/15 focus:border-[#8B5CF6] text-white placeholder-white/45'
                }`}
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label="Clear TV search"
                  className={`absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 ${
                    isLight ? 'text-[#646874] hover:text-[#111216]' : 'text-white/55 hover:text-white'
                  }`}
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            {mode === 'worldwide' && (
              <div
                className={`text-xs font-medium tabular-nums shrink-0 ${
                  isLight ? 'text-[#565B68]' : 'text-white/65'
                }`}
              >
                Showing {visibleCountryGroups.length}{' '}
                {visibleCountryGroups.length === 1 ? 'Country' : 'Countries'} •{' '}
                {visibleCountryGroups.reduce((sum, g) => sum + g.channels.length, 0)} Channels
              </div>
            )}
          </div>

          {/* Dynamic Country Selector Bar (Worldwide mode only) */}
          {mode === 'worldwide' && countries.length > 0 && (
            <div className="flex items-center gap-2 overflow-x-auto scrollbar-none pb-0.5 pt-1">
              <span
                className={`text-[11px] font-semibold whitespace-nowrap shrink-0 flex items-center gap-1.5 pr-1 ${
                  isLight ? 'text-[#565B68]' : 'text-white/70'
                }`}
              >
                <Globe className={`w-3.5 h-3.5 ${isLight ? 'text-[#7C3AED]' : 'text-[#A78BFA]'}`} />
                <span>Select Country:</span>
              </span>

              <button
                type="button"
                onClick={() => setSelectedCountryId('ALL')}
                className={`min-h-[40px] px-3.5 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap transition-colors shrink-0 ${
                  selectedCountryId === 'ALL'
                    ? 'cv-tv-watch-btn text-white'
                    : isLight
                      ? 'bg-[#F5F2FF] hover:bg-[#EDE9FE] border border-[#7C3AED]/20 text-[#111216]'
                      : 'bg-[#14141B] hover:bg-[#1E1E28] border border-white/15 text-white/85'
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
                    className={`min-h-[40px] px-3 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap flex items-center gap-2 transition-colors shrink-0 border ${
                      active
                        ? isLight
                          ? 'bg-[#EDE9FE] border-[#7C3AED] text-[#5B21B6]'
                          : 'bg-[#2E1065]/70 border-[#8B5CF6] text-white'
                        : isLight
                          ? 'bg-[#F5F2FF] hover:bg-[#EDE9FE] border-[#7C3AED]/20 text-[#111216]'
                          : 'bg-[#14141B] hover:bg-[#1E1E28] border-white/15 text-white/85'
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
            <div key={sectionIdx} className="cv-tv-glass-container rounded-2xl p-4 sm:p-6 space-y-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-7 rounded-md bg-white/10 animate-pulse" />
                  <div className="space-y-1.5">
                    <div className="h-4 w-40 rounded bg-white/15 animate-pulse" />
                    <div className="h-3 w-28 rounded bg-white/10 animate-pulse" />
                  </div>
                </div>
                <div className="h-8 w-24 rounded-xl bg-white/10 animate-pulse" />
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-3 sm:gap-4">
                {[1, 2, 3, 4, 5].map((cardIdx) => (
                  <div
                    key={cardIdx}
                    className="h-64 rounded-2xl bg-[#14141B] border border-white/10 animate-pulse"
                  />
                ))}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Error State */}
      {!loading && error && (
        <div className="cv-tv-glass-container rounded-2xl p-6 sm:p-8 text-center flex flex-col items-center gap-3">
          <AlertCircle className={`w-8 h-8 ${isLight ? 'text-[#7C3AED]' : 'text-[#A78BFA]'}`} />
          <div className="space-y-1">
            <h3 className={`text-sm sm:text-base font-bold ${isLight ? 'text-[#111216]' : 'text-white'}`}>
              Unable to Load Country TV Channels
            </h3>
            <p className={`text-xs max-w-md ${isLight ? 'text-[#565B68]' : 'text-white/70'}`}>{error}</p>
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
        <div className="cv-tv-glass-container rounded-2xl p-8 sm:p-10 text-center flex flex-col items-center gap-3">
          <div className="w-14 h-14 rounded-2xl bg-[#7C3AED]/15 border border-[#8B5CF6]/35 flex items-center justify-center">
            <Tv className={`w-7 h-7 ${isLight ? 'text-[#7C3AED]' : 'text-[#A78BFA]'}`} />
          </div>
          {normalizedSearch ? (
            <>
              <h3 className={`text-base font-bold ${isLight ? 'text-[#111216]' : 'text-white'}`}>
                No Matching Countries or Channels
              </h3>
              <p className={`text-xs max-w-md ${isLight ? 'text-[#565B68]' : 'text-white/70'}`}>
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
              <h3 className={`text-base font-bold ${isLight ? 'text-[#111216]' : 'text-white'}`}>
                {mode === 'country' && countryName
                  ? `No TV Channels Configured for ${countryName} Yet`
                  : 'No Country TV Channels Published Yet'}
              </h3>
              <p className={`text-xs max-w-md leading-relaxed ${isLight ? 'text-[#565B68]' : 'text-white/70'}`}>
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
                    className={`min-h-[44px] px-4 py-2 rounded-xl border text-xs font-bold inline-flex items-center gap-2 ${
                      isLight
                        ? 'bg-[#F5F2FF] hover:bg-[#EDE9FE] border-[#7C3AED]/25 text-[#111216]'
                        : 'bg-[#181820] hover:bg-[#22222D] border-white/20 text-white'
                    }`}
                  >
                    <Settings className={`w-4 h-4 ${isLight ? 'text-[#7C3AED]' : 'text-[#A78BFA]'}`} />
                    <span>Manage Country TV Channels</span>
                  </button>
                )}
              </div>
            </>
          )}
        </div>
      )}

      {/* Country-Wise Channel Containers */}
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
                className="cv-tv-glass-container rounded-2xl p-4 sm:p-5 lg:p-6 space-y-4"
              >
                {/* Country Header */}
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    {renderCountryFlagVisual(country, 'w-9 h-6 sm:w-10 sm:h-7')}
                    <div className="min-w-0">
                      <h2
                        className={`text-base sm:text-lg lg:text-xl font-extrabold tracking-tight truncate ${
                          isLight ? 'text-[#111216]' : 'text-white'
                        }`}
                      >
                        {country.name} TV Channels
                      </h2>
                      <p
                        className={`text-[11px] sm:text-xs truncate ${
                          isLight ? 'text-[#565B68]' : 'text-white/65'
                        }`}
                      >
                        {country.subtitle || `Television broadcasts & channels from ${country.name}`}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2.5 shrink-0">
                    <span
                      className={`px-2.5 py-1 rounded-full border text-[11px] font-bold tabular-nums ${
                        isLight
                          ? 'bg-emerald-50 border-emerald-300 text-emerald-700'
                          : 'bg-emerald-500/15 border-emerald-400/35 text-emerald-300'
                      }`}
                    >
                      {countryChannels.length}{' '}
                      {countryChannels.length === 1 ? 'Channel' : 'Channels'}
                    </span>

                    {compactPreview && onViewAllCountryChannels ? (
                      <button
                        type="button"
                        onClick={onViewAllCountryChannels}
                        className={`min-h-[38px] px-3.5 py-1.5 rounded-xl border text-xs font-bold inline-flex items-center gap-1.5 transition-colors ${
                          isLight
                            ? 'bg-[#F5F2FF] hover:bg-[#EDE9FE] border-[#7C3AED]/25 text-[#111216]'
                            : 'bg-[#181820] hover:bg-[#22222D] border-white/20 text-white'
                        }`}
                      >
                        <span>View All</span>
                        <ArrowRight className={`w-3.5 h-3.5 ${isLight ? 'text-[#7C3AED]' : 'text-[#A78BFA]'}`} />
                      </button>
                    ) : hasMore ? (
                      <button
                        type="button"
                        onClick={() => toggleExpandCountry(country.id)}
                        className={`min-h-[38px] px-3.5 py-1.5 rounded-xl border text-xs font-bold inline-flex items-center gap-1.5 transition-colors ${
                          isLight
                            ? 'bg-[#F5F2FF] hover:bg-[#EDE9FE] border-[#7C3AED]/25 text-[#111216]'
                            : 'bg-[#181820] hover:bg-[#22222D] border-white/20 text-white'
                        }`}
                      >
                        <span>{isExpanded ? 'Show Less' : 'View All'}</span>
                        {isExpanded ? (
                          <ChevronUp className={`w-3.5 h-3.5 ${isLight ? 'text-[#7C3AED]' : 'text-[#A78BFA]'}`} />
                        ) : (
                          <ChevronDown className={`w-3.5 h-3.5 ${isLight ? 'text-[#7C3AED]' : 'text-[#A78BFA]'}`} />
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
                  <div
                    className={`rounded-xl border py-6 px-4 text-center text-xs ${
                      isLight
                        ? 'bg-[#F5F2FF] border-[#7C3AED]/15 text-[#565B68]'
                        : 'bg-[#09090D] border-white/10 text-white/60'
                    }`}
                  >
                    No channels have been added under {country.name} yet.
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Embedded Live Player Modal */}
      <TvChannelPlayerModal
        channel={activePlayerState?.channel || null}
        country={activePlayerState?.country}
        onClose={() => setActivePlayerState(null)}
      />
    </section>
  );
};
