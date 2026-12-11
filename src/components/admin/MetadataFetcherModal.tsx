import React, { useState, useEffect, useRef } from 'react';
import {
  Search,
  Sparkles,
  X,
  RefreshCw,
  Film,
  Tv,
  Globe,
  ShieldCheck,
  AlertTriangle,
  ExternalLink,
  Image as ImageIcon,
  Link2,
  Edit3,
  ChevronDown,
  Calendar,
  Languages,
  MapPin,
  CheckCircle2,
  PlusCircle
} from 'lucide-react';
import { MovieItem } from '../../types/movie';
import type {
  ExternalMetadataResult,
  MetadataSearchResponse,
  ProviderStatusInfo
} from '../../services/serverMetadataService';

export type FetcherPostAction = 'edit' | 'poster' | 'watch_link';

interface MetadataFetcherModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSelectResult: (result: ExternalMetadataResult, postAction?: FetcherPostAction) => void;
  defaultTypeFilter?: 'all' | 'movie' | 'tv';
  existingMovies?: MovieItem[];
  onOpenExisting?: (movie: MovieItem) => void;
}

export const MetadataFetcherModal: React.FC<MetadataFetcherModalProps> = ({
  isOpen,
  onClose,
  onSelectResult,
  defaultTypeFilter = 'all',
  existingMovies = [],
  onOpenExisting
}) => {
  const [query, setQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState<'all' | 'movie' | 'tv'>(defaultTypeFilter);
  const [isSearching, setIsSearching] = useState(false);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [isLoadingDetails, setIsLoadingDetails] = useState(false);
  const [results, setResults] = useState<ExternalMetadataResult[]>([]);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [providers, setProviders] = useState<ProviderStatusInfo[]>([]);
  const [warnings, setWarnings] = useState<string[]>([]);
  const [showLicenseInfo, setShowLicenseInfo] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [selectedPreview, setSelectedPreview] = useState<ExternalMetadataResult | null>(null);
  const [failedPosterIds, setFailedPosterIds] = useState<Set<string>>(new Set());

  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    setTypeFilter(defaultTypeFilter);
  }, [defaultTypeFilter]);

  useEffect(() => {
    if (!isOpen) {
      setQuery('');
      setResults([]);
      setSelectedPreview(null);
      setError(null);
      setWarnings([]);
      setPage(1);
      setHasMore(false);
      abortRef.current?.abort();
      return;
    }

    // Fetch live provider licensing statuses cleanly from backend
    fetch('/api/metadata/providers')
      .then(r => (r.ok ? r.json() : null))
      .then(data => {
        if (data?.providers) setProviders(data.providers);
      })
      .catch(() => {});
  }, [isOpen]);

  const executeSearch = async (searchText: string, targetPage: number, filter: 'all' | 'movie' | 'tv', append: boolean) => {
    const clean = searchText.trim();
    if (!clean) {
      setResults([]);
      setError(null);
      setWarnings([]);
      setHasMore(false);
      return;
    }

    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    if (append) {
      setIsLoadingMore(true);
    } else {
      setIsSearching(true);
    }
    setError(null);

    try {
      const res = await fetch(
        `/api/metadata/search?q=${encodeURIComponent(clean)}&page=${targetPage}&type=${filter}`,
        { signal: controller.signal }
      );
      if (!res.ok) {
        const errBody = await res.json().catch(() => null);
        throw new Error(errBody?.message || `Metadata search failed (HTTP ${res.status}).`);
      }
      const data: MetadataSearchResponse = await res.json();
      if (data.providers) setProviders(data.providers);
      setWarnings(Array.isArray(data.warnings) ? data.warnings : []);
      setPage(data.page || targetPage);
      setHasMore(Boolean(data.hasMore));

      const incoming = Array.isArray(data.results) ? data.results : [];
      if (append) {
        setResults(prev => {
          const seen = new Set(prev.map(x => x.id));
          return [...prev, ...incoming.filter(x => !seen.has(x.id))];
        });
      } else {
        setResults(incoming);
        if (incoming.length === 0) {
          setError(`No matching titles found for "${clean}". Check spelling, try the original/English title, or switch the type filter.`);
        }
      }
    } catch (err: any) {
      if (err?.name === 'AbortError') return;
      setError(err?.message || 'Unable to connect to metadata providers. Please try again.');
    } finally {
      setIsSearching(false);
      setIsLoadingMore(false);
    }
  };

  // Debounced live autocomplete search (380ms)
  useEffect(() => {
    if (!isOpen) return;
    if (debounceRef.current) clearTimeout(debounceRef.current);

    if (!query.trim()) {
      setResults([]);
      setError(null);
      setWarnings([]);
      setHasMore(false);
      return;
    }

    debounceRef.current = setTimeout(() => {
      void executeSearch(query, 1, typeFilter, false);
    }, 380);

    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
    };
  }, [query, typeFilter, isOpen]);

  const handleSelectSuggestion = async (item: ExternalMetadataResult) => {
    setSelectedPreview(item);
    setIsLoadingDetails(true);
    try {
      const res = await fetch(`/api/metadata/details?id=${encodeURIComponent(item.id)}`);
      if (res.ok) {
        const fullDetails: ExternalMetadataResult = await res.json();
        setSelectedPreview(fullDetails);
      }
    } catch {
      // Keep base search item if details request fails
    } finally {
      setIsLoadingDetails(false);
    }
  };

  const findExistingDuplicate = (item: ExternalMetadataResult): MovieItem | undefined => {
    return existingMovies.find(m => {
      if (m.dataSource?.sourceId && m.dataSource.sourceId === item.sourceId && m.dataSource.provider === item.provider) {
        return true;
      }
      if (m.id === item.id) return true;
      return false;
    });
  };

  const markPosterFailed = (id: string) => {
    setFailedPosterIds(prev => {
      const next = new Set(prev);
      next.add(id);
      return next;
    });
  };

  if (!isOpen) return null;

  const tmdbProvider = providers.find(p => p.id === 'tmdb');
  const selectedDuplicate = selectedPreview ? findExistingDuplicate(selectedPreview) : undefined;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-black/85 backdrop-blur-md animate-in fade-in duration-150">
      <div className="relative w-full max-w-5xl max-h-[92vh] bg-[#141017] border border-white/15 rounded-3xl shadow-2xl flex flex-col overflow-hidden text-white">
        {/* Header */}
        <div className="p-4 sm:p-5 border-b border-white/10 flex items-center justify-between gap-3 bg-neutral-950/60 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-2xl bg-red-600/20 border border-red-500/30 flex items-center justify-center text-red-500 shrink-0">
              <Sparkles className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-base sm:text-lg font-extrabold tracking-tight text-white">
                  Worldwide Movie &amp; TV Metadata Fetcher
                </h2>
                <button
                  type="button"
                  onClick={() => setShowLicenseInfo(prev => !prev)}
                  className="px-2.5 py-0.5 rounded-full text-[10px] font-semibold bg-white/5 hover:bg-white/10 text-neutral-300 border border-white/10 flex items-center gap-1 transition-colors"
                >
                  <ShieldCheck className="w-3 h-3 text-emerald-400" />
                  <span>Provider Licensing</span>
                  <ChevronDown className={`w-3 h-3 transition-transform ${showLicenseInfo ? 'rotate-180' : ''}`} />
                </button>
              </div>
              <p className="text-xs text-neutral-400 truncate">
                Live international search across Wikidata (CC0), TVmaze (CC BY-SA 4.0) &amp; Internet Archive.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Metadata Fetcher"
            className="w-9 h-9 rounded-full bg-white/5 hover:bg-white/10 flex items-center justify-center text-neutral-400 hover:text-white transition-colors shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Provider Licensing & Commercial Compliance Drawer */}
        {showLicenseInfo && (
          <div className="px-5 py-3.5 bg-neutral-950/90 border-b border-white/10 text-[11px] space-y-2 shrink-0">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {providers.map(p => (
                <div
                  key={p.id}
                  className={`p-2.5 rounded-xl border ${
                    p.enabled
                      ? 'bg-emerald-950/20 border-emerald-500/25 text-neutral-300'
                      : 'bg-amber-950/20 border-amber-500/25 text-amber-200/90'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 font-bold text-white">
                    <span>{p.name}</span>
                    <span className={`px-1.5 py-0.5 rounded text-[9px] uppercase ${p.enabled ? 'bg-emerald-500/20 text-emerald-300' : 'bg-amber-500/20 text-amber-300'}`}>
                      {p.status.replace(/_/g, ' ')}
                    </span>
                  </div>
                  <div className="text-[10px] text-neutral-400 mt-0.5">{p.message}</div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* TMDB Commercial Notice (Compact inline banner when unconfigured) */}
        {tmdbProvider && !tmdbProvider.enabled && !showLicenseInfo && (
          <div className="px-5 py-2 bg-amber-950/25 border-b border-amber-500/20 text-[11px] text-amber-200/90 flex items-center justify-between gap-2 shrink-0">
            <span className="truncate">
              <strong>Open-License Active:</strong> Using Wikidata (CC0), Wikipedia &amp; TVmaze (CC BY-SA 4.0). Commercial TMDB posters require commercial TMDB permission + server env config.
            </span>
            <button
              type="button"
              onClick={() => setShowLicenseInfo(true)}
              className="text-amber-300 underline shrink-0 font-semibold"
            >
              Details
            </button>
          </div>
        )}

        {/* Search Input + Content Type Filter */}
        <div className="p-4 border-b border-white/10 bg-neutral-950/40 flex flex-col sm:flex-row items-stretch sm:items-center gap-3 shrink-0">
          <div className="relative flex-1">
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-neutral-400" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  void executeSearch(query, 1, typeFilter, false);
                }
              }}
              placeholder="Search worldwide: Pushpa, Parasite, Spirited Away, Amélie, Dark Knight, Train to Busan, Your Name, Ertuğrul..."
              className="w-full pl-10 pr-20 py-2.5 bg-neutral-900 border border-white/15 rounded-xl text-xs sm:text-sm text-white placeholder-neutral-500 focus:outline-none focus:border-red-500 transition-colors"
              autoFocus
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-neutral-400 hover:text-white text-[11px] px-2 py-1 bg-white/5 rounded-lg"
              >
                Clear
              </button>
            )}
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {(['all', 'movie', 'tv'] as const).map(t => (
              <button
                key={t}
                type="button"
                onClick={() => setTypeFilter(t)}
                className={`px-3 py-2 rounded-xl text-xs font-bold capitalize transition-colors ${
                  typeFilter === t
                    ? 'bg-red-600 text-white shadow'
                    : 'bg-white/5 text-neutral-300 hover:bg-white/10'
                }`}
              >
                {t === 'tv' ? 'TV Shows' : t === 'movie' ? 'Movies' : 'All'}
              </button>
            ))}

            <button
              type="button"
              onClick={() => void executeSearch(query, 1, typeFilter, false)}
              disabled={isSearching || !query.trim()}
              className="px-4 py-2 rounded-xl bg-white/10 hover:bg-white/15 disabled:opacity-40 text-white text-xs font-bold flex items-center gap-1.5 transition-colors"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isSearching ? 'animate-spin' : ''}`} />
              <span>Search</span>
            </button>
          </div>
        </div>

        {/* Rate Limit / Provider Warnings */}
        {warnings.length > 0 && (
          <div className="mx-5 mt-3 p-3 rounded-xl bg-amber-950/40 border border-amber-500/30 text-amber-200 text-xs flex items-center gap-2 shrink-0">
            <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
            <span>{warnings.join(' · ')}</span>
          </div>
        )}

        {/* Main Split Area: Suggestions List + Real Movie Card Preview */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5 grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Left Column: Live Search Suggestions */}
          <div className="lg:col-span-7 flex flex-col gap-3">
            <div className="flex items-center justify-between text-[11px] text-neutral-400 uppercase tracking-wider font-bold px-1">
              <span>Live Search Suggestions ({results.length})</span>
              {isSearching && (
                <span className="text-red-400 flex items-center gap-1.5">
                  <RefreshCw className="w-3 h-3 animate-spin" />
                  <span>Querying worldwide catalog...</span>
                </span>
              )}
            </div>

            {error && results.length === 0 && !isSearching && (
              <div className="p-5 rounded-2xl bg-red-950/35 border border-red-500/30 text-red-200 text-xs flex flex-col gap-3">
                <div className="flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 text-red-400 shrink-0" />
                  <span>{error}</span>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void executeSearch(query, 1, 'all', false)}
                    className="px-3.5 py-1.5 rounded-xl bg-red-600/30 hover:bg-red-600/50 text-white font-semibold text-xs transition-colors"
                  >
                    Search Again
                  </button>
                  {typeFilter !== 'all' && (
                    <button
                      type="button"
                      onClick={() => setTypeFilter('all')}
                      className="px-3.5 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-white font-semibold text-xs transition-colors"
                    >
                      Search All Types
                    </button>
                  )}
                </div>
              </div>
            )}

            {results.map((item) => {
              const isSelected = selectedPreview?.id === item.id;
              const duplicate = findExistingDuplicate(item);
              const showPoster = Boolean(item.posterUrl) && !failedPosterIds.has(item.id);

              return (
                <div
                  key={item.id}
                  onClick={() => void handleSelectSuggestion(item)}
                  className={`p-3.5 rounded-2xl border transition-all cursor-pointer flex items-start gap-3.5 ${
                    isSelected
                      ? 'bg-red-600/15 border-red-500 shadow-lg shadow-red-600/15'
                      : 'bg-neutral-900/60 border-white/5 hover:border-red-500/40 hover:bg-neutral-900'
                  }`}
                >
                  {/* Actual Provider Poster or Missing Placeholder */}
                  <div className="w-14 h-20 rounded-xl overflow-hidden bg-neutral-950 border border-white/10 shrink-0 flex items-center justify-center">
                    {showPoster ? (
                      <img
                        src={item.posterUrl}
                        alt={item.title}
                        onError={() => markPosterFailed(item.id)}
                        className="w-full h-full object-cover"
                        referrerPolicy="no-referrer"
                      />
                    ) : (
                      <div className="flex flex-col items-center justify-center text-neutral-600 p-1 text-center">
                        {item.type === 'tv' ? <Tv className="w-4 h-4" /> : <Film className="w-4 h-4" />}
                        <span className="text-[8px] leading-tight mt-0.5">No Poster</span>
                      </div>
                    )}
                  </div>

                  {/* Suggestion Info */}
                  <div className="flex-1 min-w-0 space-y-1">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="text-sm font-bold text-white leading-tight">{item.title}</span>
                      {item.originalTitle && (
                        <span className="text-xs text-neutral-400">({item.originalTitle})</span>
                      )}
                      {duplicate && (
                        <span className="px-2 py-0.5 rounded-full text-[9px] font-bold bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                          Already in Catalog
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-1.5 flex-wrap text-[10px] font-mono">
                      <span className="px-1.5 py-0.5 rounded bg-white/10 text-white font-semibold">
                        {item.releaseYear || 'Year N/A'}
                      </span>
                      <span className="px-1.5 py-0.5 rounded bg-red-600/20 text-red-300 border border-red-500/25 uppercase font-bold">
                        {item.type}
                      </span>
                      {(item.countryName || item.countryOfOrigin) && (
                        <span className="px-1.5 py-0.5 rounded bg-white/5 text-neutral-300">
                          {item.countryName || item.countryOfOrigin}
                        </span>
                      )}
                      {item.language && (
                        <span className="px-1.5 py-0.5 rounded bg-white/5 text-neutral-300">
                          {item.language}
                        </span>
                      )}
                      <span className="px-1.5 py-0.5 rounded bg-blue-950/60 text-blue-300 border border-blue-500/20 uppercase">
                        {item.provider}
                      </span>
                    </div>

                    {item.synopsis ? (
                      <p className="text-xs text-neutral-400 line-clamp-2 leading-relaxed">
                        {item.synopsis}
                      </p>
                    ) : (
                      <p className="text-[11px] text-neutral-500 italic">
                        Click to fetch full description and details...
                      </p>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      void handleSelectSuggestion(item);
                    }}
                    className="px-3 py-2 rounded-xl bg-white/10 hover:bg-red-600 text-white text-[11px] font-bold shrink-0 transition-colors"
                  >
                    Select Result
                  </button>
                </div>
              );
            })}

            {hasMore && (
              <button
                type="button"
                disabled={isLoadingMore}
                onClick={() => void executeSearch(query, page + 1, typeFilter, true)}
                className="w-full py-3 rounded-2xl bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-bold text-white flex items-center justify-center gap-2 transition-colors disabled:opacity-50"
              >
                {isLoadingMore ? (
                  <RefreshCw className="w-4 h-4 animate-spin" />
                ) : (
                  <PlusCircle className="w-4 h-4 text-red-400" />
                )}
                <span>{isLoadingMore ? 'Loading more worldwide results...' : 'Load More Results'}</span>
              </button>
            )}

            {!query.trim() && results.length === 0 && !isSearching && (
              <div className="py-14 px-6 text-center bg-neutral-900/30 rounded-3xl border border-white/5">
                <Globe className="w-10 h-10 text-red-500/70 mx-auto mb-3" />
                <p className="text-sm font-bold text-white">Search Real Worldwide Movies &amp; TV Series</p>
                <p className="text-xs text-neutral-400 mt-1 max-w-md mx-auto">
                  Start typing any film, drama, or anime title from any country or language. Live suggestions appear automatically.
                </p>
              </div>
            )}
          </div>

          {/* Right Column: Real Movie Card Preview & Workflow Actions */}
          <div className="lg:col-span-5">
            <div className="bg-neutral-900/80 border border-white/10 rounded-2xl p-4 sm:p-5 flex flex-col gap-4 sticky top-0">
              <div className="flex items-center justify-between border-b border-white/10 pb-3">
                <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-neutral-200">
                  <Sparkles className="w-4 h-4 text-red-400" />
                  <span>Real Metadata Card Preview</span>
                </div>
                {isLoadingDetails && (
                  <span className="text-[11px] text-red-300 flex items-center gap-1">
                    <RefreshCw className="w-3 h-3 animate-spin" />
                    <span>Loading details...</span>
                  </span>
                )}
              </div>

              {selectedPreview ? (
                <div className="flex flex-col gap-4">
                  {/* Duplicate Prevention Alert */}
                  {selectedDuplicate && (
                    <div className="p-3 rounded-xl bg-amber-950/40 border border-amber-500/30 text-amber-200 text-xs flex flex-col gap-2">
                      <div className="flex items-center gap-2 font-bold">
                        <CheckCircle2 className="w-4 h-4 text-amber-400 shrink-0" />
                        <span>Already in Catalog ({selectedDuplicate.title})</span>
                      </div>
                      <p className="text-[11px] text-amber-200/80">
                        This provider ID is already saved in CINEVERSE. You can open the existing record instead of creating a duplicate.
                      </p>
                      {onOpenExisting && (
                        <button
                          type="button"
                          onClick={() => {
                            onOpenExisting(selectedDuplicate);
                            onClose();
                          }}
                          className="self-start px-3 py-1.5 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 text-amber-200 font-bold text-[11px]"
                        >
                          Open Existing Record
                        </button>
                      )}
                    </div>
                  )}

                  {/* Poster + Core Card Summary */}
                  <div className="flex gap-4">
                    <div className="w-28 aspect-[2/3] rounded-xl overflow-hidden bg-neutral-950 border border-white/15 shrink-0 flex items-center justify-center">
                      {selectedPreview.posterUrl && !failedPosterIds.has(selectedPreview.id) ? (
                        <img
                          src={selectedPreview.posterUrl}
                          alt={selectedPreview.title}
                          onError={() => markPosterFailed(selectedPreview.id)}
                          className="w-full h-full object-cover"
                          referrerPolicy="no-referrer"
                        />
                      ) : (
                        <div className="p-2 text-center flex flex-col items-center justify-center gap-1.5 text-neutral-500">
                          <ImageIcon className="w-6 h-6 text-neutral-600" />
                          <span className="text-[10px] font-semibold text-neutral-400 leading-tight">
                            Poster Unavailable
                          </span>
                          <span className="text-[9px] text-neutral-500 leading-tight">
                            Use Replace Poster
                          </span>
                        </div>
                      )}
                    </div>

                    <div className="flex-1 min-w-0 space-y-1.5">
                      <span className="inline-block px-2 py-0.5 rounded bg-red-600/20 text-red-300 border border-red-500/30 text-[10px] font-bold uppercase">
                        {selectedPreview.type === 'tv' ? 'TV Show' : 'Movie'}
                      </span>
                      <h3 className="text-base font-extrabold text-white leading-snug">
                        {selectedPreview.title}
                      </h3>
                      {selectedPreview.originalTitle && (
                        <div className="text-xs text-neutral-400">
                          Original: {selectedPreview.originalTitle}
                        </div>
                      )}

                      <div className="space-y-1 text-[11px] text-neutral-300 pt-1">
                        <div className="flex items-center gap-1.5">
                          <Calendar className="w-3.5 h-3.5 text-neutral-500 shrink-0" />
                          <span>
                            {selectedPreview.releaseDate || selectedPreview.releaseYear || 'Release date unavailable'}
                            {selectedPreview.releaseYear && selectedPreview.releaseDate && !selectedPreview.releaseDate.startsWith(String(selectedPreview.releaseYear))
                              ? ` (${selectedPreview.releaseYear})`
                              : ''}
                          </span>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <Languages className="w-3.5 h-3.5 text-neutral-500 shrink-0" />
                          <span>{selectedPreview.language || 'Language unavailable'}</span>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <MapPin className="w-3.5 h-3.5 text-neutral-500 shrink-0" />
                          <span>
                            {selectedPreview.countryName || selectedPreview.countryOfOrigin || 'Country unavailable'}
                          </span>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Genres */}
                  <div className="flex items-center gap-1.5 flex-wrap">
                    {selectedPreview.genres && selectedPreview.genres.length > 0 ? (
                      selectedPreview.genres.map(g => (
                        <span
                          key={g}
                          className="px-2 py-0.5 rounded-lg bg-white/5 border border-white/10 text-[11px] text-neutral-200 font-medium"
                        >
                          {g}
                        </span>
                      ))
                    ) : (
                      <span className="text-[11px] text-neutral-500 italic">Genres unavailable from provider</span>
                    )}
                  </div>

                  {/* Overview / Synopsis */}
                  <div className="p-3 rounded-xl bg-neutral-950/60 border border-white/5 text-xs text-neutral-300 leading-relaxed max-h-36 overflow-y-auto">
                    {selectedPreview.synopsis || (
                      <span className="text-neutral-500 italic">
                        No overview provided by source. You can write or edit the description after selecting.
                      </span>
                    )}
                  </div>

                  {/* Cast & Director */}
                  {(selectedPreview.director || (selectedPreview.cast && selectedPreview.cast.length > 0)) && (
                    <div className="text-[11px] text-neutral-400 space-y-1">
                      {selectedPreview.director && (
                        <div>
                          <strong className="text-neutral-200">Director:</strong> {selectedPreview.director}
                        </div>
                      )}
                      {selectedPreview.cast && selectedPreview.cast.length > 0 && (
                        <div className="line-clamp-2">
                          <strong className="text-neutral-200">Cast:</strong>{' '}
                          {selectedPreview.cast.map(c => c.name).join(', ')}
                        </div>
                      )}
                    </div>
                  )}

                  {/* Attribution & Source Link */}
                  <div className="text-[10px] text-neutral-400 flex items-center justify-between gap-2 pt-1 border-t border-white/10">
                    <span>{selectedPreview.attribution}</span>
                    {selectedPreview.permalink && (
                      <a
                        href={selectedPreview.permalink}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-red-400 hover:underline flex items-center gap-1 shrink-0"
                      >
                        <span>Source</span>
                        <ExternalLink className="w-2.5 h-2.5" />
                      </a>
                    )}
                  </div>

                  {/* Workflow Actions */}
                  <div className="flex flex-col gap-2 pt-1">
                    <button
                      type="button"
                      disabled={isLoadingDetails}
                      onClick={() => {
                        onSelectResult(selectedPreview, 'watch_link');
                        onClose();
                      }}
                      className="w-full py-2.5 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white font-bold text-xs flex items-center justify-center gap-2 transition-colors shadow-lg shadow-emerald-600/25"
                    >
                      <Link2 className="w-4 h-4" />
                      <span>Use Metadata &amp; Add Watch Link</span>
                    </button>

                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        disabled={isLoadingDetails}
                        onClick={() => {
                          onSelectResult(selectedPreview, 'edit');
                          onClose();
                        }}
                        className="py-2 px-3 rounded-xl bg-white/10 hover:bg-white/15 text-white font-semibold text-xs flex items-center justify-center gap-1.5 transition-colors"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                        <span>Edit Details</span>
                      </button>

                      <button
                        type="button"
                        disabled={isLoadingDetails}
                        onClick={() => {
                          onSelectResult(selectedPreview, 'poster');
                          onClose();
                        }}
                        className="py-2 px-3 rounded-xl bg-white/10 hover:bg-white/15 text-white font-semibold text-xs flex items-center justify-center gap-1.5 transition-colors"
                      >
                        <ImageIcon className="w-3.5 h-3.5" />
                        <span>Replace Poster</span>
                      </button>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="py-20 text-center text-neutral-500">
                  <Film className="w-10 h-10 mx-auto mb-2 text-neutral-700" />
                  <p className="text-xs font-medium text-neutral-400 max-w-xs mx-auto">
                    Select any suggestion on the left to load its real poster, release date, language, country, and overview.
                  </p>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="p-3.5 border-t border-white/10 bg-neutral-950/80 flex items-center justify-between text-[11px] text-neutral-400 shrink-0">
          <span>Watch Links remain manually entered and are never auto-downloaded or overwritten.</span>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-1.5 rounded-xl bg-neutral-800 hover:bg-neutral-700 text-white font-semibold text-xs transition-colors"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
};
