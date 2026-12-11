import React, { useMemo, useState } from 'react';
import { ArrowLeft, Film, Tv, Play, ExternalLink, Globe, Star, Sparkles, Filter, ChevronRight, Info } from 'lucide-react';
import { CountryDefinition } from '../types/country';
import { MovieItem } from '../types/movie';
import { getAllCountries, getCountryBySlug } from '../data/worldwideCountries';
import { useCountryPreference } from '../utils/countryPreference';
import { getOptimizedImageUrl } from '../utils/seoImage';
import { CountryFlag } from './CountryFlag';

interface CountryLandingPageProps {
  countrySlug: string;
  movies: MovieItem[];
  onSelectMovie: (movie: MovieItem) => void;
  onNavigateHome: () => void;
  onNavigateToCountry: (slug: string) => void;
}

export const CountryLandingPage: React.FC<CountryLandingPageProps> = ({
  countrySlug,
  movies,
  onSelectMovie,
  onNavigateHome,
  onNavigateToCountry,
}) => {
  const country = useMemo(() => getCountryBySlug(countrySlug), [countrySlug]);
  const { updateCountry } = useCountryPreference();

  const [activeTypeFilter, setActiveTypeFilter] = useState<'all' | 'movie' | 'tv' | 'public_domain'>('all');
  const [selectedGenre, setSelectedGenre] = useState<string>('All');

  // Filter titles belonging to this country
  const countryTitles = useMemo(() => {
    if (!country) return [];
    const code = country.code.toUpperCase();
    const nameLower = country.name.toLowerCase();

    return movies.filter((m) => {
      // Direct country code match
      if (m.countryOfOrigin && m.countryOfOrigin.toUpperCase() === code) return true;
      // Production countries array match
      if (m.productionCountries && m.productionCountries.some((c) => c.toLowerCase().includes(nameLower))) return true;
      // Film industry match
      if (m.filmIndustry && country.industryAliases.some((alias) => m.filmIndustry?.toLowerCase().includes(alias.toLowerCase()))) {
        return true;
      }
      // Language match if specific to country (e.g. Urdu for PK, Korean for KR, Turkish for TR, Japanese for JP)
      if (
        ['KR', 'JP', 'TR', 'FR', 'IT', 'DE', 'TH', 'ID'].includes(code) &&
        m.language?.toLowerCase() === country.primaryLanguage.toLowerCase()
      ) {
        return true;
      }
      return false;
    });
  }, [country, movies]);

  // Extract all unique genres for this country
  const availableGenres = useMemo(() => {
    const set = new Set<string>();
    countryTitles.forEach((m) => {
      m.genres.forEach((g) => set.add(g));
    });
    return ['All', ...Array.from(set)];
  }, [countryTitles]);

  // Apply active filters
  const filteredTitles = useMemo(() => {
    return countryTitles.filter((m) => {
      if (activeTypeFilter === 'movie' && m.type !== 'movie') return false;
      if (activeTypeFilter === 'tv' && m.type !== 'tv') return false;
      if (activeTypeFilter === 'public_domain' && !m.isPublicDomain) return false;
      if (selectedGenre !== 'All' && !m.genres.includes(selectedGenre)) return false;
      return true;
    });
  }, [countryTitles, activeTypeFilter, selectedGenre]);

  const moviesCount = useMemo(() => countryTitles.filter((m) => m.type === 'movie').length, [countryTitles]);
  const seriesCount = useMemo(() => countryTitles.filter((m) => m.type === 'tv').length, [countryTitles]);
  const publicDomainCount = useMemo(() => countryTitles.filter((m) => m.isPublicDomain).length, [countryTitles]);

  if (!country) {
    return (
      <div className="min-h-screen bg-neutral-950 text-white flex flex-col items-center justify-center p-6 text-center">
        <span className="text-5xl mb-4">🌍</span>
        <h1 className="text-2xl font-bold mb-2">Country Not Found</h1>
        <p className="text-neutral-400 text-sm max-w-md mb-6">
          The requested country catalogue does not exist or has not yet been enabled in CINEVERSE.
        </p>
        <button
          onClick={onNavigateHome}
          className="px-5 py-2.5 rounded-xl bg-red-600 hover:bg-red-700 text-white font-medium text-sm transition-colors"
        >
          Return to Worldwide Discovery
        </button>
      </div>
    );
  }

  const handleSetAsActivePreference = () => {
    updateCountry(country.code);
  };

  return (
    <div className="min-h-screen bg-[#0e0c10] text-white">
      {/* Breadcrumb Navigation */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-4 pb-2">
        <nav aria-label="Breadcrumb" className="flex items-center gap-2 text-xs text-neutral-400">
          <button onClick={onNavigateHome} className="hover:text-white transition-colors flex items-center gap-1">
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Home</span>
          </button>
          <ChevronRight className="w-3 h-3 text-neutral-600" />
          <span className="text-neutral-400">Worldwide Cinema</span>
          <ChevronRight className="w-3 h-3 text-neutral-600" />
          <span className="text-red-400 font-semibold">{country.name}</span>
        </nav>
      </div>

      {/* Hero Banner Section */}
      <div className="relative overflow-hidden border-b border-white/10">
        <div className="absolute inset-0 z-0">
          <img
            src={getOptimizedImageUrl(country.bannerUrl || 'https://images.unsplash.com/photo-1502602898657-3e91760cbb34?auto=format&fit=crop&w=1600&q=80', 1600)}
            alt={`${country.name} Cinema Background`}
            className="w-full h-full object-cover opacity-25 filter blur-[1px]"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#0e0c10] via-[#0e0c10]/80 to-transparent" />
        </div>

        <div className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 md:py-16">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-6">
            <div className="space-y-3 max-w-3xl">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-red-600/20 border border-red-500/30 text-red-400 text-xs font-semibold">
                <CountryFlag
                  code={country.code}
                  name={country.name}
                  className="w-5 h-3.5 rounded-[2px] shrink-0 overflow-hidden ring-1 ring-white/25"
                />
                <span>{country.filmIndustry}</span>
                <span className="text-white/40">•</span>
                <span>{country.region}</span>
              </div>

              <h1 className="text-3xl sm:text-4xl md:text-5xl font-black tracking-tight text-white flex items-center gap-3">
                <span>{country.name}</span>
                <span className="text-2xl sm:text-3xl font-normal text-neutral-400">
                  ({country.nativeName})
                </span>
              </h1>

              <p className="text-base sm:text-lg text-neutral-300 font-medium leading-relaxed">
                {country.tagline}
              </p>

              <p className="text-xs sm:text-sm text-neutral-400 max-w-2xl leading-relaxed">
                {country.description}
              </p>

              {/* Cultural & Industry Metadata Tags */}
              <div className="pt-2 flex flex-wrap items-center gap-3 text-xs text-neutral-300">
                <div className="flex items-center gap-1.5 bg-white/5 border border-white/10 px-2.5 py-1 rounded-lg">
                  <span className="text-neutral-400">Language:</span>
                  <span className="font-semibold text-white">{country.primaryLanguage} ({country.primaryLanguageNative})</span>
                </div>

                {country.prominentDirectors && country.prominentDirectors.length > 0 && (
                  <div className="flex items-center gap-1.5 bg-white/5 border border-white/10 px-2.5 py-1 rounded-lg">
                    <span className="text-neutral-400">Key Directors:</span>
                    <span className="font-semibold text-white">{country.prominentDirectors.slice(0, 3).join(', ')}</span>
                  </div>
                )}

                {country.prominentCast && country.prominentCast.length > 0 && (
                  <div className="flex items-center gap-1.5 bg-white/5 border border-white/10 px-2.5 py-1 rounded-lg">
                    <span className="text-neutral-400">Key Stars:</span>
                    <span className="font-semibold text-white">{country.prominentCast.slice(0, 3).join(', ')}</span>
                  </div>
                )}
              </div>
            </div>

            {/* Quick Actions & Stats Card */}
            <div className="shrink-0 flex flex-col gap-3">
              <button
                onClick={handleSetAsActivePreference}
                className="px-5 py-2.5 rounded-xl bg-red-600 hover:bg-red-700 text-white font-bold text-xs flex items-center justify-center gap-2 transition-all shadow-lg shadow-red-600/30"
              >
                <CountryFlag
                  code={country.code}
                  name={country.name}
                  className="w-5 h-3.5 rounded-[2px] shrink-0 overflow-hidden ring-1 ring-white/25"
                />
                <span>Personalize Homepage For {country.name}</span>
              </button>

              <div className="grid grid-cols-3 gap-2 bg-neutral-900/80 border border-white/10 p-3 rounded-xl text-center">
                <div>
                  <div className="text-base font-bold text-white">{countryTitles.length}</div>
                  <div className="text-[10px] text-neutral-400">Total Titles</div>
                </div>
                <div>
                  <div className="text-base font-bold text-white">{moviesCount}</div>
                  <div className="text-[10px] text-neutral-400">Movies</div>
                </div>
                <div>
                  <div className="text-base font-bold text-white">{seriesCount}</div>
                  <div className="text-[10px] text-neutral-400">Series</div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Main Content Area */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
        {/* Filters & Tabs Bar */}
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 border-b border-white/10 pb-4">
          {/* Content Type Filter */}
          <div className="flex items-center gap-2">
            <button
              onClick={() => setActiveTypeFilter('all')}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold transition-colors ${
                activeTypeFilter === 'all'
                  ? 'bg-red-600 text-white shadow'
                  : 'bg-white/5 text-neutral-400 hover:text-white hover:bg-white/10'
              }`}
            >
              All Catalog ({countryTitles.length})
            </button>
            <button
              onClick={() => setActiveTypeFilter('movie')}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-colors ${
                activeTypeFilter === 'movie'
                  ? 'bg-red-600 text-white shadow'
                  : 'bg-white/5 text-neutral-400 hover:text-white hover:bg-white/10'
              }`}
            >
              <Film className="w-3.5 h-3.5" />
              <span>Movies ({moviesCount})</span>
            </button>
            <button
              onClick={() => setActiveTypeFilter('tv')}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-colors ${
                activeTypeFilter === 'tv'
                  ? 'bg-red-600 text-white shadow'
                  : 'bg-white/5 text-neutral-400 hover:text-white hover:bg-white/10'
              }`}
            >
              <Tv className="w-3.5 h-3.5" />
              <span>Series / Dizi ({seriesCount})</span>
            </button>
            {publicDomainCount > 0 && (
              <button
                onClick={() => setActiveTypeFilter('public_domain')}
                className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-colors ${
                  activeTypeFilter === 'public_domain'
                    ? 'bg-emerald-600 text-white shadow'
                    : 'bg-emerald-950/40 border border-emerald-500/30 text-emerald-400 hover:bg-emerald-900/50'
                }`}
              >
                <Play className="w-3.5 h-3.5" />
                <span>Free Open Streams ({publicDomainCount})</span>
              </button>
            )}
          </div>

          {/* Genre Filter Chips */}
          <div className="flex items-center gap-1.5 overflow-x-auto scrollbar-none max-w-full">
            <span className="text-xs text-neutral-500 mr-1 flex items-center gap-1">
              <Filter className="w-3 h-3" />
              <span>Genre:</span>
            </span>
            {availableGenres.slice(0, 8).map((g) => (
              <button
                key={g}
                onClick={() => setSelectedGenre(g)}
                className={`px-2.5 py-1 rounded-lg text-xs font-medium whitespace-nowrap transition-colors ${
                  selectedGenre === g
                    ? 'bg-white text-black font-bold'
                    : 'bg-white/5 text-neutral-400 hover:text-white hover:bg-white/10'
                }`}
              >
                {g}
              </button>
            ))}
          </div>
        </div>

        {/* Titles Grid */}
        {filteredTitles.length > 0 ? (
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4">
            {filteredTitles.map((item) => (
              <div
                key={item.id}
                onClick={() => onSelectMovie(item)}
                className="group relative cursor-pointer flex flex-col rounded-xl overflow-hidden bg-neutral-900/70 border border-white/5 hover:border-red-500/50 hover:shadow-2xl transition-all duration-300"
              >
                {/* Poster Container */}
                <div className="relative aspect-[2/3] w-full overflow-hidden bg-neutral-800">
                  <img
                    src={getOptimizedImageUrl(item.posterUrl, 500)}
                    alt={`${item.title} poster`}
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                    loading="lazy"
                  />

                  {/* Badges Overlay */}
                  <div className="absolute top-2 left-2 flex flex-col gap-1 z-10">
                    {item.isPublicDomain && (
                      <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-600 text-white shadow-md">
                        Free Stream
                      </span>
                    )}
                    {item.type === 'tv' && (
                      <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-purple-600 text-white shadow-md">
                        Series
                      </span>
                    )}
                  </div>

                  <div className="absolute top-2 right-2 z-10">
                    <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-black/70 backdrop-blur-md text-amber-400 border border-white/10 flex items-center gap-1">
                      <Star className="w-2.5 h-2.5 fill-current" />
                      <span>{item.imdbRating.toFixed(1)}</span>
                    </span>
                  </div>

                  {/* Play / Inspect Overlay */}
                  <div className="absolute inset-0 bg-black/60 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center p-4">
                    <div className="w-12 h-12 rounded-full bg-red-600 text-white flex items-center justify-center transform group-hover:scale-110 transition-transform shadow-lg shadow-red-600/50">
                      <Play className="w-5 h-5 fill-current ml-0.5" />
                    </div>
                  </div>
                </div>

                {/* Content Info */}
                <div className="p-3 flex-1 flex flex-col justify-between">
                  <div className="space-y-1">
                    <h3 className="text-sm font-bold text-white group-hover:text-red-400 transition-colors line-clamp-1">
                      {item.title}
                    </h3>

                    {/* Authentic Native Script Title if different from English title */}
                    {item.originalTitle && item.originalTitle !== item.title && (
                      <p className="text-xs text-neutral-400 font-medium line-clamp-1">
                        {item.originalTitle}
                      </p>
                    )}

                    <div className="flex items-center gap-2 text-[11px] text-neutral-400">
                      <span>{item.releaseYear}</span>
                      <span>•</span>
                      <span>{item.duration}</span>
                      <span>•</span>
                      <span className="text-emerald-400 font-semibold">{item.matchScore}% Match</span>
                    </div>

                    <p className="text-[11px] text-neutral-400 line-clamp-1">
                      {item.genres.join(', ')}
                    </p>
                  </div>

                  {/* Open Data Source Attribution / Stream Note */}
                  <div className="mt-2.5 pt-2 border-t border-white/5 flex items-center justify-between text-[10px] text-neutral-500">
                    {item.isPublicDomain ? (
                      <span className="text-emerald-400 font-medium flex items-center gap-1">
                        <span>▶</span>
                        <span>Direct Player Ready</span>
                      </span>
                    ) : item.hasStreamingSource ? (
                      <span className="text-neutral-400 flex items-center gap-1">
                        <span>🔗</span>
                        <span>Stream Destination</span>
                      </span>
                    ) : (
                      <span className="text-neutral-500 flex items-center gap-1">
                        <Info className="w-2.5 h-2.5" />
                        <span>Information &amp; Cast</span>
                      </span>
                    )}

                    {item.dataSource && (
                      <span className="text-[9px] uppercase tracking-wider text-neutral-500">
                        {item.dataSource.provider}
                      </span>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="py-16 text-center text-neutral-400 bg-neutral-900/30 rounded-2xl border border-white/5 p-8">
            <span className="text-4xl mb-3 block">🎞️</span>
            <p className="text-base font-semibold text-white">No titles match the selected filters</p>
            <p className="text-xs text-neutral-400 mt-1 max-w-md mx-auto">
              Try switching your filter or resetting the genre. Admins can also import titles for {country.name} directly via the Admin Panel.
            </p>
            <button
              onClick={() => {
                setActiveTypeFilter('all');
                setSelectedGenre('All');
              }}
              className="mt-4 px-4 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-semibold transition-colors"
            >
              Reset Filters
            </button>
          </div>
        )}

        {/* Other Worldwide Countries Carousel / Grid */}
        <div className="mt-16 pt-10 border-t border-white/10 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-lg font-bold text-white flex items-center gap-2">
                <span>🌍</span>
                <span>Explore Other Countries</span>
              </h2>
              <p className="text-xs text-neutral-400">
                Discover world cinema across 20+ countries and cultural film industries
              </p>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-3">
            {getAllCountries()
              .filter((c) => c.code !== country.code)
              .slice(0, 12)
              .map((otherCountry) => (
                <button
                  key={otherCountry.code}
                  onClick={() => onNavigateToCountry(otherCountry.slug)}
                  className="p-3 rounded-xl bg-neutral-900/60 border border-white/5 hover:border-red-500/40 hover:bg-neutral-800/80 transition-all text-left flex items-start gap-2.5 group"
                >
                  <CountryFlag
                    code={otherCountry.code}
                    name={otherCountry.name}
                    className="w-7 h-5 rounded-[3px] shrink-0 overflow-hidden ring-1 ring-white/20 mt-0.5"
                  />
                  <div className="overflow-hidden">
                    <div className="text-xs font-bold text-white group-hover:text-red-400 transition-colors truncate">
                      {otherCountry.name}
                    </div>
                    <div className="text-[10px] text-neutral-400 truncate">
                      {otherCountry.primaryLanguage}
                    </div>
                  </div>
                </button>
              ))}
          </div>
        </div>
      </div>
    </div>
  );
};
