import React, { useEffect, useMemo, useState } from 'react';
import {
  Search,
  Film,
  Tv,
  Download,
  CheckCircle2,
  AlertCircle,
  Loader2,
  ExternalLink,
  RefreshCw,
  Image as ImageIcon,
  Sparkles,
  Plus
} from 'lucide-react';
import { MovieItem } from '../../types/movie';
import {
  StreamXMediaType,
  StreamXSearchItem,
  buildMovieItemFromStreamX,
  checkStreamXHealth,
  fetchStreamXFullMetadata,
  findDuplicateCatalogItem,
  formatImportErrorMessage,
  optionalCopyPosterToCloudinary,
  searchStreamXCatalog
} from '../../services/streamxService';
import { logAdminActivity } from '../../services/aiAssistantClient';
import { triggerAutoPublishNotificationIfEnabled } from '../../services/pushNotificationService';

interface AdminStreamXImportProps {
  movies: MovieItem[];
  onSaveMovie: (movie: MovieItem) => Promise<boolean>;
  onRefreshMovies?: () => Promise<void> | void;
  onEditImportedItem?: (movie: MovieItem) => void;
}

const CLIENT_PAGE_SIZE = 12;

export const AdminStreamXImport: React.FC<AdminStreamXImportProps> = ({
  movies,
  onSaveMovie,
  onRefreshMovies,
  onEditImportedItem
}) => {
  const [mediaType, setMediaType] = useState<StreamXMediaType>('movie');
  const [queryInput, setQueryInput] = useState('');
  const [activeQuery, setActiveQuery] = useState('');
  const [results, setResults] = useState<StreamXSearchItem[]>([]);
  const [visibleCount, setVisibleCount] = useState(CLIENT_PAGE_SIZE);
  const [upstreamSkip, setUpstreamSkip] = useState(0);
  const [hasMoreUpstream, setHasMoreUpstream] = useState(false);

  const [healthStatus, setHealthStatus] = useState<{
    checked: boolean;
    ok: boolean;
    version?: string;
    message?: string;
  }>({ checked: false, ok: false });

  const [isSearching, setIsSearching] = useState(false);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [importingIds, setImportingIds] = useState<Record<string, boolean>>({});
  const [recentlyImportedIds, setRecentlyImportedIds] = useState<Record<string, MovieItem>>({});
  const [copyPosterToCloudinary, setCopyPosterToCloudinary] = useState(false);
  const [failedPosterKeys, setFailedPosterKeys] = useState<Record<string, boolean>>({});

  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const [successBanner, setSuccessBanner] = useState<string | null>(null);

  const runHealthCheck = () => {
    setHealthStatus((prev) => ({ ...prev, checked: false }));
    void checkStreamXHealth()
      .then((res) => {
        const sourceLabel =
          res.upstream === 'cinemeta'
            ? 'Cinemeta Fallback online'
            : `StreamX Metadata API online (v${res.version || '2.0.0'})`;
        setHealthStatus({
          checked: true,
          ok: Boolean(res.ok),
          version: res.version,
          message: res.ok ? sourceLabel : 'Metadata API reported unhealthy status'
        });
      })
      .catch((err: any) => {
        setHealthStatus({
          checked: true,
          ok: false,
          message: formatImportErrorMessage(err, 'Unable to verify metadata API status')
        });
      });
  };

  useEffect(() => {
    runHealthCheck();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Load initial top popular catalogue on mount or type switch
  useEffect(() => {
    void executeSearch(activeQuery, mediaType, true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mediaType]);

  const executeSearch = async (term: string, targetType: StreamXMediaType, reset = true) => {
    const clean = term.trim();
    if (reset) {
      setIsSearching(true);
      setErrorBanner(null);
      setVisibleCount(CLIENT_PAGE_SIZE);
      setUpstreamSkip(0);
    } else {
      setIsLoadingMore(true);
    }

    try {
      const nextSkip = reset ? 0 : upstreamSkip;
      const resp = await searchStreamXCatalog({
        query: clean,
        type: targetType,
        skip: nextSkip
      });

      if (reset) {
        setResults(resp.items);
        setActiveQuery(clean);
        setUpstreamSkip(resp.items.length);
      } else {
        setResults((prev) => {
          const seen = new Set(prev.map((i) => `${i.type}_${i.imdbId || i.id}`));
          const additions = resp.items.filter(
            (item) => !seen.has(`${item.type}_${item.imdbId || item.id}`)
          );
          return [...prev, ...additions];
        });
        setUpstreamSkip((prev) => prev + resp.items.length);
        setVisibleCount((prev) => prev + CLIENT_PAGE_SIZE);
      }
      setHasMoreUpstream(resp.hasMoreUpstream);
      if (resp.upstream) {
        setHealthStatus((prev) => ({
          ...prev,
          checked: true,
          ok: true,
          message:
            resp.upstream === 'cinemeta'
              ? 'Cinemeta Fallback online'
              : `StreamX Metadata API online${prev.version ? ` (v${prev.version})` : ''}`
        }));
      }
    } catch (err: any) {
      setErrorBanner(
        formatImportErrorMessage(
          err,
          'Unable to reach the movie metadata service. Please check your connection and retry.'
        )
      );
      if (reset) {
        setResults([]);
      }
    } finally {
      setIsSearching(false);
      setIsLoadingMore(false);
    }
  };

  const handleSubmitSearch = (e: React.FormEvent) => {
    e.preventDefault();
    setSuccessBanner(null);
    void executeSearch(queryInput, mediaType, true);
  };

  const handleLoadMore = () => {
    if (visibleCount < results.length) {
      setVisibleCount((prev) => prev + CLIENT_PAGE_SIZE);
      return;
    }
    if (hasMoreUpstream && !isLoadingMore) {
      void executeSearch(activeQuery, mediaType, false);
    }
  };

  const visibleResults = useMemo(
    () => results.slice(0, visibleCount),
    [results, visibleCount]
  );

  const canLoadMore = visibleCount < results.length || hasMoreUpstream;

  const handleImportItem = async (item: StreamXSearchItem) => {
    const key = `${item.type}_${item.imdbId || item.id}`;
    if (importingIds[key]) return;

    const existingDuplicate = findDuplicateCatalogItem(item, movies);
    if (existingDuplicate || recentlyImportedIds[key]) {
      setErrorBanner(
        `"${item.title}" (${item.imdbId || item.id}) is already in your CINEVERSE catalogue.`
      );
      return;
    }

    setImportingIds((prev) => ({ ...prev, [key]: true }));
    setErrorBanner(null);
    setSuccessBanner(null);

    let overallTimer: ReturnType<typeof setTimeout> | undefined;
    try {
      const importTask = async () => {
        const fullMeta = await fetchStreamXFullMetadata(item);

        let posterOverride: { posterUrl: string; publicId?: string } | undefined;
        if (copyPosterToCloudinary && fullMeta.posterUrl) {
          const mirrorResult = await optionalCopyPosterToCloudinary(
            fullMeta.posterUrl,
            fullMeta.title
          );
          if (mirrorResult.copiedToCloudinary) {
            posterOverride = {
              posterUrl: mirrorResult.posterUrl,
              publicId: mirrorResult.publicId
            };
          }
        }

        const movieRecord = buildMovieItemFromStreamX(fullMeta, movies, posterOverride);

        // Re-check duplicate right before writing
        const recheckDup = findDuplicateCatalogItem(fullMeta, movies);
        if (recheckDup) {
          setErrorBanner(
            `"${fullMeta.title}" (${fullMeta.imdbId || fullMeta.id}) already exists in Firestore.`
          );
          return;
        }

        const saved = await onSaveMovie(movieRecord);
        if (!saved) {
          throw new Error('Could not confirm Firestore write for this title.');
        }

        setRecentlyImportedIds((prev) => ({ ...prev, [key]: movieRecord }));

        void logAdminActivity({
          action: 'streamx_import_metadata',
          category: 'content',
          targetId: movieRecord.id,
          summary: `Imported ${movieRecord.type === 'tv' ? 'TV series' : 'movie'} "${movieRecord.title}" (${movieRecord.imdbId || movieRecord.id}) via StreamX metadata`
        }).catch(() => {});

        void triggerAutoPublishNotificationIfEnabled(movieRecord).catch(() => {});
        void onRefreshMovies?.();

        setSuccessBanner(
          `Imported "${movieRecord.title}" (${movieRecord.releaseYear})${
            movieRecord.imdbId ? ` · IMDb ${movieRecord.imdbId}` : ''
          } into Firestore.`
        );
      };

      await Promise.race([
        importTask(),
        new Promise<never>((_, reject) => {
          overallTimer = setTimeout(() => {
            reject(
              new Error(
                `Importing "${item.title}" timed out. Please check your connection and Firestore permissions, then try again.`
              )
            );
          }, 35000);
        })
      ]);
    } catch (err: any) {
      setErrorBanner(
        formatImportErrorMessage(err, `Failed to import "${item.title}". Please try again.`)
      );
    } finally {
      if (overallTimer) clearTimeout(overallTimer);
      setImportingIds((prev) => ({ ...prev, [key]: false }));
    }
  };

  return (
    <div className="flex flex-col gap-6 font-inter">
      {/* Header */}
      <div className="p-5 sm:p-6 rounded-3xl cv-admin-card flex flex-col gap-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <h2 className="text-xl sm:text-2xl font-bold font-space-grotesk cv-admin-text-main tracking-tight flex items-center gap-2.5">
              <Download className="w-6 h-6 text-[#8B5CF6]" />
              <span>Movie &amp; Series Import</span>
            </h2>
            <p className="text-xs cv-admin-text-muted mt-1 max-w-2xl">
              Search and import verified movie &amp; TV series metadata, descriptions, release years, genres, IMDb IDs, and posters directly into CINEVERSE.
            </p>
          </div>

          <div className="flex items-center gap-2.5 flex-wrap">
            {healthStatus.checked && (
              <span
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-[11px] font-semibold border ${
                  healthStatus.ok
                    ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-400'
                    : 'bg-amber-500/10 border-amber-500/30 text-amber-400'
                }`}
              >
                <span
                  className={`w-2 h-2 rounded-full shrink-0 ${
                    healthStatus.ok ? 'bg-emerald-400' : 'bg-amber-400'
                  }`}
                />
                <span>{healthStatus.message}</span>
                {!healthStatus.ok && (
                  <button
                    type="button"
                    onClick={runHealthCheck}
                    className="ml-1 inline-flex items-center gap-1 underline hover:opacity-80 cursor-pointer"
                  >
                    <RefreshCw className="w-3 h-3" />
                    <span>Retry</span>
                  </button>
                )}
              </span>
            )}
          </div>
        </div>

        {/* Separate Movies & TV Series Switcher + Search Form */}
        <form onSubmit={handleSubmitSearch} className="flex flex-col gap-3">
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
            {/* Movie vs TV Series Filter Tabs */}
            <div className="inline-flex p-1 rounded-2xl cv-admin-surface border border-white/10 shrink-0 self-start sm:self-auto">
              <button
                type="button"
                onClick={() => {
                  setMediaType('movie');
                  setSuccessBanner(null);
                }}
                className={`px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-2 transition-all ${
                  mediaType === 'movie'
                    ? 'cv-admin-btn-primary text-white'
                    : 'cv-admin-text-muted hover:cv-admin-text-main'
                }`}
              >
                <Film className="w-3.5 h-3.5" />
                <span>Movies</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setMediaType('series');
                  setSuccessBanner(null);
                }}
                className={`px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-2 transition-all ${
                  mediaType === 'series'
                    ? 'cv-admin-btn-primary text-white'
                    : 'cv-admin-text-muted hover:cv-admin-text-main'
                }`}
              >
                <Tv className="w-3.5 h-3.5" />
                <span>TV Series</span>
              </button>
            </div>

            {/* Search Input */}
            <div className="relative flex-1">
              <Search className="w-4 h-4 cv-admin-text-muted absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={queryInput}
                onChange={(e) => setQueryInput(e.target.value)}
                placeholder={
                  mediaType === 'movie'
                    ? 'Search movies by title (e.g., Inception, Interstellar, Dangal)...'
                    : 'Search TV series by title (e.g., Breaking Bad, Dark, Mirzapur)...'
                }
                className="w-full cv-admin-input rounded-xl pl-10 pr-4 py-2.5 text-xs sm:text-sm placeholder:opacity-60"
              />
            </div>

            <button
              type="submit"
              disabled={isSearching}
              className="px-5 py-2.5 rounded-xl cv-admin-btn-primary text-white text-xs font-bold flex items-center justify-center gap-2 shrink-0 disabled:opacity-60"
            >
              {isSearching ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Search className="w-4 h-4" />
              )}
              <span>Search {mediaType === 'movie' ? 'Movies' : 'TV Series'}</span>
            </button>
          </div>

          {/* Optional Cloudinary Copy Toggle + Browse Helper */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pt-1 text-[11px] cv-admin-text-muted">
            <label className="inline-flex items-center gap-2 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={copyPosterToCloudinary}
                onChange={(e) => setCopyPosterToCloudinary(e.target.checked)}
                className="rounded border-white/20 accent-[#6366F1]"
              />
              <span>Optional: Save a copy of imported posters to Cloudinary</span>
            </label>

            {activeQuery && (
              <button
                type="button"
                onClick={() => {
                  setQueryInput('');
                  void executeSearch('', mediaType, true);
                }}
                className="inline-flex items-center gap-1 text-[#8B5CF6] hover:underline transition-colors self-start sm:self-auto"
              >
                <RefreshCw className="w-3 h-3" />
                <span>Show popular {mediaType === 'movie' ? 'movies' : 'TV series'} catalogue</span>
              </button>
            )}
          </div>
        </form>

        {/* Status Banners */}
        {successBanner && (
          <div className="p-3.5 rounded-2xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 text-xs flex items-center gap-2.5">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{successBanner}</span>
          </div>
        )}

        {errorBanner && (
          <div className="p-3.5 rounded-2xl bg-red-500/10 border border-red-500/30 text-red-400 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
            <div className="flex items-start sm:items-center gap-2.5 min-w-0">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 sm:mt-0" />
              <span>{errorBanner}</span>
            </div>
            <button
              type="button"
              onClick={() => void executeSearch(queryInput || activeQuery, mediaType, true)}
              disabled={isSearching}
              className="inline-flex items-center justify-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-red-500/15 hover:bg-red-500/25 border border-red-500/30 text-red-300 text-[11px] font-bold shrink-0 cursor-pointer disabled:opacity-60"
            >
              <RefreshCw className={`w-3 h-3 ${isSearching ? 'animate-spin' : ''}`} />
              <span>Retry Search</span>
            </button>
          </div>
        )}
      </div>

      {/* Search / Browse Results Grid */}
      <div className="p-5 sm:p-6 rounded-3xl cv-admin-card flex flex-col gap-5">
        <div className="flex items-center justify-between gap-3 flex-wrap">
          <div className="flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-[#8B5CF6]" />
            <h3 className="text-sm sm:text-base font-bold font-space-grotesk cv-admin-text-main">
              {activeQuery
                ? `Search Results for "${activeQuery}"`
                : `Popular ${mediaType === 'movie' ? 'Movies' : 'TV Series'} Catalogue`}
            </h3>
          </div>
          <span className="text-xs cv-admin-text-muted font-mono">
            Showing {visibleResults.length} of {results.length} loaded
          </span>
        </div>

        {isSearching ? (
          <div className="py-16 flex flex-col items-center justify-center gap-3 cv-admin-text-muted">
            <Loader2 className="w-8 h-8 animate-spin text-[#8B5CF6]" />
            <span className="text-xs font-medium">
              Searching {mediaType === 'movie' ? 'movies' : 'TV series'} metadata...
            </span>
          </div>
        ) : visibleResults.length === 0 ? (
          <div className="py-14 text-center rounded-2xl cv-admin-surface border border-white/10 px-6 flex flex-col items-center gap-2.5">
            <Film className="w-8 h-8 cv-admin-text-muted opacity-50" />
            <p className="text-sm font-semibold cv-admin-text-main">
              {errorBanner ? 'Search could not be completed' : 'No results found'}
            </p>
            <p className="text-xs cv-admin-text-muted max-w-md">
              {errorBanner
                ? errorBanner
                : 'Try a different title keyword or switch between Movies and TV Series.'}
            </p>
            <button
              type="button"
              onClick={() => void executeSearch(queryInput || activeQuery, mediaType, true)}
              disabled={isSearching}
              className="mt-1 inline-flex items-center gap-1.5 px-4 py-2 rounded-xl cv-admin-btn-secondary text-xs font-bold cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Retry</span>
            </button>
          </div>
        ) : (
          <>
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-4">
              {visibleResults.map((item) => {
                const key = `${item.type}_${item.imdbId || item.id}`;
                const duplicate =
                  recentlyImportedIds[key] || findDuplicateCatalogItem(item, movies);
                const isImporting = Boolean(importingIds[key]);
                const posterFailed = Boolean(failedPosterKeys[key]);

                return (
                  <div
                    key={key}
                    className="rounded-2xl cv-admin-surface border border-white/10 hover:border-[#8B5CF6]/60 overflow-hidden flex flex-col transition-all"
                  >
                    {/* Poster Artwork with Lazy Loading & Graceful Fallback */}
                    <div className="relative aspect-[2/3] w-full bg-[#0D101B] cv-admin-keep-white overflow-hidden">
                      {item.posterUrl && !posterFailed ? (
                        <img
                          src={item.posterUrl}
                          alt={`${item.title}${item.year ? ` (${item.year})` : ''} poster`}
                          loading="lazy"
                          decoding="async"
                          referrerPolicy="no-referrer"
                          onError={() =>
                            setFailedPosterKeys((prev) => ({ ...prev, [key]: true }))
                          }
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <div className="w-full h-full flex flex-col items-center justify-center p-3 text-center gap-2 text-slate-300 bg-gradient-to-br from-[#14182B] to-[#0A0D18]">
                          <ImageIcon className="w-7 h-7 text-[#8B5CF6]/80" />
                          <span className="text-[11px] font-bold text-white line-clamp-3">
                            {item.title}
                          </span>
                          <span className="text-[10px] text-white/60">Poster Unavailable</span>
                        </div>
                      )}

                      {/* Type Badge */}
                      <span className="absolute top-2 left-2 px-2 py-0.5 rounded-md bg-black/75 backdrop-blur-md border border-white/15 text-[10px] font-bold uppercase text-white">
                        {item.type === 'series' ? 'TV Series' : 'Movie'}
                      </span>

                      {duplicate && (
                        <span className="absolute top-2 right-2 px-2 py-0.5 rounded-md bg-emerald-600/95 text-white text-[10px] font-bold flex items-center gap-1 shadow">
                          <CheckCircle2 className="w-3 h-3" />
                          <span>Imported</span>
                        </span>
                      )}
                    </div>

                    {/* Title, Year & Import CTA */}
                    <div className="p-3 flex-1 flex flex-col justify-between gap-2.5">
                      <div className="min-w-0">
                        <h4
                          className="text-xs font-bold cv-admin-text-main leading-snug line-clamp-2"
                          title={item.title}
                        >
                          {item.title}
                        </h4>
                        <div className="flex items-center justify-between gap-1.5 mt-1 text-[11px] cv-admin-text-muted">
                          <span className="tabular-nums">
                            {item.releaseInfo || item.year || 'Year N/A'}
                          </span>
                          {item.imdbId && (
                            <a
                              href={`https://www.imdb.com/title/${item.imdbId}/`}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-0.5 text-[10px] font-mono text-amber-400 hover:underline"
                            >
                              <span>{item.imdbId}</span>
                              <ExternalLink className="w-2.5 h-2.5" />
                            </a>
                          )}
                        </div>
                      </div>

                      {duplicate ? (
                        <div className="flex flex-col gap-1.5">
                          <button
                            type="button"
                            disabled
                            className="w-full py-2 px-3 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-400 text-[11px] font-bold flex items-center justify-center gap-1.5 cursor-default"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>Already Imported</span>
                          </button>
                          {onEditImportedItem && (
                            <button
                              type="button"
                              onClick={() => onEditImportedItem(duplicate)}
                              className="w-full py-1.5 px-2.5 rounded-lg cv-admin-btn-secondary text-[10px] font-semibold"
                            >
                              Open in Editor
                            </button>
                          )}
                        </div>
                      ) : (
                        <button
                          type="button"
                          disabled={isImporting}
                          onClick={() => void handleImportItem(item)}
                          className="w-full py-2 px-3 rounded-xl cv-admin-btn-primary text-white text-[11px] font-bold flex items-center justify-center gap-1.5 disabled:opacity-60"
                        >
                          {isImporting ? (
                            <>
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                              <span>Importing...</span>
                            </>
                          ) : (
                            <>
                              <Plus className="w-3.5 h-3.5" />
                              <span>Import</span>
                            </>
                          )}
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            {canLoadMore && (
              <div className="pt-2 flex justify-center">
                <button
                  type="button"
                  onClick={handleLoadMore}
                  disabled={isLoadingMore}
                  className="px-6 py-2.5 rounded-xl cv-admin-btn-secondary text-xs font-bold flex items-center gap-2 disabled:opacity-60"
                >
                  {isLoadingMore ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin text-[#8B5CF6]" />
                      <span>Loading more...</span>
                    </>
                  ) : (
                    <span>Load More Results</span>
                  )}
                </button>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
};
