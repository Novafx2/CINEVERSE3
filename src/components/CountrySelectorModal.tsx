import React, { useMemo, useState } from 'react';
import { Radio, ArrowRight } from 'lucide-react';
import { getAllCountries } from '../data/worldwideCountries';
import { CountryDefinition, WorldwideRegion } from '../types/country';
import { useCountryPreference } from '../utils/countryPreference';
import { CountryFlag } from './CountryFlag';

interface CountrySelectorModalProps {
  isOpen: boolean;
  onClose: () => void;
  onNavigateToCountry?: (slug: string) => void;
  onNavigateToWorldCinema?: () => void;
}

export const CountrySelectorModal: React.FC<CountrySelectorModalProps> = ({
  isOpen,
  onClose,
  onNavigateToCountry,
  onNavigateToWorldCinema,
}) => {
  const { countryCode, updateCountry } = useCountryPreference();
  const [search, setSearch] = useState('');
  const [selectedRegion, setSelectedRegion] = useState<string>('All');

  const allCountries = useMemo(() => getAllCountries(), []);

  const regions: (string | WorldwideRegion)[] = ['All', 'Asia', 'Europe', 'Americas', 'Middle East', 'Africa', 'Oceania'];

  const filteredCountries = useMemo(() => {
    return allCountries.filter((c) => {
      if (selectedRegion !== 'All' && c.region !== selectedRegion) {
        return false;
      }
      if (!search.trim()) return true;
      const q = search.toLowerCase().trim();
      return (
        c.name.toLowerCase().includes(q) ||
        c.nativeName.toLowerCase().includes(q) ||
        c.primaryLanguage.toLowerCase().includes(q) ||
        c.filmIndustry.toLowerCase().includes(q) ||
        c.industryAliases.some((a) => a.toLowerCase().includes(q))
      );
    });
  }, [allCountries, search, selectedRegion]);

  if (!isOpen) return null;

  const handleSelectCountry = (code: string, slug?: string) => {
    updateCountry(code);
    if (slug && onNavigateToCountry) {
      onNavigateToCountry(slug);
    }
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-black/80 backdrop-blur-md animate-fadeIn">
      <div
        className="relative w-full max-w-3xl max-h-[90vh] bg-neutral-900/95 border border-white/10 rounded-2xl shadow-2xl flex flex-col overflow-hidden text-white"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="p-5 border-b border-white/10 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-red-600/20 border border-red-500/30 flex items-center justify-center text-xl">
              🌐
            </div>
            <div>
              <h2 className="text-xl font-bold tracking-tight text-white flex items-center gap-2">
                Worldwide Cinema & Country Selector
              </h2>
              <p className="text-xs text-neutral-400">
                Personalize your discovery or explore authentic cinema from 20+ countries
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            aria-label="Close country selector"
            className="w-9 h-9 rounded-full bg-white/5 hover:bg-white/10 flex items-center justify-center text-neutral-400 hover:text-white transition-colors"
          >
            ✕
          </button>
        </div>

        {/* Search & Region Filter Bar */}
        <div className="p-4 border-b border-white/10 space-y-3 bg-neutral-950/40">
          <div className="relative">
            <span className="absolute left-3 top-1/2 -translate-y-1/2 text-neutral-400 text-sm">🔍</span>
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by country, language, or industry (e.g. Korea, K-Drama, French, Anime, Bollywood, Nollywood)..."
              className="w-full pl-9 pr-4 py-2.5 bg-neutral-800/80 border border-white/10 rounded-xl text-sm text-white placeholder-neutral-500 focus:outline-none focus:border-red-500 transition-colors"
              autoFocus
            />
            {search && (
              <button
                onClick={() => setSearch('')}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-neutral-400 hover:text-white"
              >
                Clear
              </button>
            )}
          </div>

          {/* Region Tabs */}
          <div className="flex items-center gap-1.5 overflow-x-auto scrollbar-none pb-1">
            {regions.map((reg) => (
              <button
                key={reg}
                onClick={() => setSelectedRegion(reg)}
                className={`px-3 py-1 rounded-lg text-xs font-medium whitespace-nowrap transition-colors ${
                  selectedRegion === reg
                    ? 'bg-red-600 text-white shadow-sm'
                    : 'bg-white/5 text-neutral-400 hover:text-white hover:bg-white/10'
                }`}
              >
                {reg}
              </button>
            ))}
          </div>
        </div>

        {/* Global Reset & World Cinema Country TV Directory */}
        <div className="px-5 pt-3 flex flex-col gap-2">
          {onNavigateToWorldCinema && (
            <button
              type="button"
              onClick={() => {
                onNavigateToWorldCinema();
                onClose();
              }}
              className="w-full flex items-center justify-between gap-3 p-3 rounded-xl border border-sky-400/40 bg-gradient-to-r from-sky-500/20 via-blue-600/15 to-cyan-500/15 hover:from-sky-500/30 hover:to-blue-600/25 text-left transition-all shadow-[0_6px_22px_-8px_rgba(14,165,233,0.5)]"
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-9 h-9 rounded-lg bg-sky-500/25 border border-sky-300/40 flex items-center justify-center shrink-0">
                  <Radio className="w-4 h-4 text-sky-300" />
                </div>
                <div className="min-w-0">
                  <div className="text-sm font-bold text-white truncate">
                    World Cinema — Country TV Channels Directory
                  </div>
                  <div className="text-xs text-sky-200/80 truncate">
                    Browse international live &amp; official TV channels organized by country
                  </div>
                </div>
              </div>
              <span className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-sky-500 text-white text-xs font-bold shrink-0">
                <span>Open</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </span>
            </button>
          )}
          <button
            onClick={() => handleSelectCountry('GLOBAL')}
            className={`w-full flex items-center justify-between p-3 rounded-xl border transition-all text-left ${
              countryCode === 'GLOBAL'
                ? 'bg-red-600/15 border-red-500/50 text-white'
                : 'bg-neutral-800/50 border-white/5 text-neutral-300 hover:bg-neutral-800 hover:border-white/20'
            }`}
          >
            <div className="flex items-center gap-3">
              <span className="text-2xl">🌍</span>
              <div>
                <div className="text-sm font-semibold flex items-center gap-2">
                  Worldwide (Global Discovery)
                  {countryCode === 'GLOBAL' && (
                    <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-red-600 text-white">
                      Active
                    </span>
                  )}
                </div>
                <div className="text-xs text-neutral-400">
                  Show all international cinema, global trending, and unconstrained catalog
                </div>
              </div>
            </div>
            <span className="text-xs font-medium text-neutral-400">Default</span>
          </button>
        </div>

        {/* Countries Grid */}
        <div className="flex-1 overflow-y-auto p-5 grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          {filteredCountries.map((country: CountryDefinition) => {
            const isSelected = countryCode === country.code;
            return (
              <div
                key={country.code}
                className={`group relative flex items-start justify-between p-3.5 rounded-xl border transition-all ${
                  isSelected
                    ? 'bg-red-950/30 border-red-500/60 shadow-lg ring-1 ring-red-500/30'
                    : 'bg-neutral-800/40 border-white/5 hover:bg-neutral-800/80 hover:border-white/20'
                }`}
              >
                <button
                  onClick={() => handleSelectCountry(country.code, country.slug)}
                  className="flex-1 flex items-start gap-3 text-left"
                >
                  <CountryFlag
                    code={country.code}
                    name={country.name}
                    className="w-9 h-6 rounded-[4px] shrink-0 overflow-hidden shadow-md ring-1 ring-white/20 mt-0.5"
                  />
                  <div className="space-y-0.5">
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-bold text-white group-hover:text-red-400 transition-colors">
                        {country.name}
                      </span>
                      <span className="text-xs text-neutral-400 font-normal">
                        ({country.nativeName})
                      </span>
                      {isSelected && (
                        <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-red-600 text-white">
                          Active
                        </span>
                      )}
                    </div>
                    <div className="text-xs text-neutral-300 font-medium">
                      {country.filmIndustry}
                    </div>
                    <div className="text-[11px] text-neutral-400">
                      Language: {country.primaryLanguage} ({country.primaryLanguageNative})
                    </div>
                  </div>
                </button>

                {/* Direct Page Link */}
                {onNavigateToCountry && (
                  <button
                    onClick={() => {
                      onNavigateToCountry(country.slug);
                      onClose();
                    }}
                    title={`View dedicated ${country.name} Cinema page`}
                    className="ml-2 p-1.5 rounded-lg text-neutral-400 hover:text-white hover:bg-white/10 transition-colors text-xs flex items-center gap-1"
                  >
                    <span>Explore</span>
                    <span>→</span>
                  </button>
                )}
              </div>
            );
          })}

          {filteredCountries.length === 0 && (
            <div className="col-span-full py-12 text-center text-neutral-400">
              <p className="text-base font-semibold text-white">No countries found for "{search}"</p>
              <p className="text-xs mt-1">Try searching for a language like "Urdu", "Hindi", "French", "Korean", or "Spanish".</p>
            </div>
          )}
        </div>

        {/* Footer info note */}
        <div className="p-3.5 border-t border-white/10 bg-neutral-950/60 flex items-center justify-between text-xs text-neutral-400">
          <span>💡 Selection is remembered across visits. You can switch anytime.</span>
          <button
            onClick={onClose}
            className="px-4 py-1.5 rounded-lg bg-neutral-800 hover:bg-neutral-700 text-white font-medium text-xs transition-colors"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
};
