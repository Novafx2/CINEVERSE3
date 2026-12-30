import React, { useState, useEffect, useMemo } from 'react';
import {
  Globe, Search, Download, Check, AlertCircle, RefreshCw,
  ExternalLink, Layers, Eye, Shield, Sparkles, Filter, Database, Play
} from 'lucide-react';
import { MovieItem } from '../../types/movie';
import { CountryDefinition } from '../../types/country';
import { getAllCountries, WORLDWIDE_COUNTRIES } from '../../data/worldwideCountries';
import { WORLDWIDE_SEED_TITLES } from '../../data/worldwideSeedCatalog';
import { dataSourceManager, DataSourceSearchResult, DataSourceStatus } from '../../services/dataSources';

interface AdminWorldwideCatalogueProps {
  movies: MovieItem[];
  onSaveMovie: (movie: MovieItem) => Promise<boolean | void>;
  onRefreshMovies?: () => void;
}

export const AdminWorldwideCatalogue: React.FC<AdminWorldwideCatalogueProps> = ({
  movies,
  onSaveMovie,
  onRefreshMovies,
}) => {
  const [countriesList, setCountriesList] = useState<CountryDefinition[]>(() => getAllCountries());
  const [statuses, setStatuses] = useState<DataSourceStatus[]>([]);
  const [isLoadingStatus, setIsLoadingStatus] = useState(false);

  // Search & Import state
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedImportCountry, setSelectedImportCountry] = useState('ALL');
  const [isSearching, setIsSearching] = useState(false);
  const [searchResults, setSearchResults] = useState<DataSourceSearchResult[]>([]);
  const [importingId, setImportingId] = useState<string | null>(null);
  const [batchImporting, setBatchImporting] = useState(false);
  const [notice, setNotice] = useState<{ type: 'success' | 'error' | 'info'; text: string } | null>(null);

  // Active view tab
  const [activeSubTab, setActiveSubTab] = useState<'countries' | 'import' | 'sources' | 'dedup'>('countries');

  // Load provider health statuses
  const checkProviderStatuses = async () => {
    setIsLoadingStatus(true);
    try {
      const liveStatuses = await dataSourceManager.getAllStatuses();
      setStatuses(liveStatuses);
    } catch {
      // Ignore
    } finally {
      setIsLoadingStatus(false);
    }
  };

  useEffect(() => {
    checkProviderStatuses();
  }, []);

  // Compute title stats per country
  const countryStats = useMemo(() => {
    const stats: Record<string, { total: number; movies: number; series: number; pd: number }> = {};
    for (const c of countriesList) {
      stats[c.code] = { total: 0, movies: 0, series: 0, pd: 0 };
    }

    for (const m of movies) {
      if (m.countryOfOrigin && stats[m.countryOfOrigin.toUpperCase()]) {
        const entry = stats[m.countryOfOrigin.toUpperCase()];
        entry.total += 1;
        if (m.type === 'movie') entry.movies += 1;
        if (m.type === 'tv') entry.series += 1;
        if (m.isPublicDomain) entry.pd += 1;
      }
    }
    return stats;
  }, [countriesList, movies]);

  // Search across Wikidata, TVmaze, Archive.org
  const handleSearch = async () => {
    if (!searchQuery.trim()) return;
    setIsSearching(true);
    setNotice(null);
    try {
      const code = selectedImportCountry === 'ALL' ? undefined : selectedImportCountry;
      const results = await dataSourceManager.searchAll(searchQuery.trim(), code);
      setSearchResults(results);
      if (results.length === 0) {
        setNotice({ type: 'info', text: `No results found for "${searchQuery}". Try another title or keyword.` });
      }
    } catch (e: any) {
      setNotice({ type: 'error', text: `Search error: ${e.message || 'Network request failed'}` });
    } finally {
      setIsSearching(false);
    }
  };

  // Import single search result into Firestore
  const handleImportSingle = async (result: DataSourceSearchResult) => {
    setImportingId(result.sourceId);
    setNotice(null);
    try {
      const movieItem = dataSourceManager.convertToMovieItem(result);
      await onSaveMovie(movieItem);
      setNotice({
        type: 'success',
        text: `Successfully imported "${movieItem.title}" (${result.provider.toUpperCase()} under ${result.license}).`,
      });
      onRefreshMovies?.();
    } catch (e: any) {
      setNotice({ type: 'error', text: `Import failed: ${e.message || 'Permission denied'}` });
    } finally {
      setImportingId(null);
    }
  };

  // Batch import worldwide seed catalogue
  const handleBatchImportSeed = async () => {
    setBatchImporting(true);
    setNotice(null);
    try {
      const existingIds = new Set(movies.map((m) => m.id));
      const existingTitles = new Set(movies.map((m) => m.title.toLowerCase().trim()));

      const toImport = WORLDWIDE_SEED_TITLES.filter(
        (m) => !existingIds.has(m.id) && !existingTitles.has(m.title.toLowerCase().trim())
      );

      let importedCount = 0;
      for (const item of toImport) {
        await onSaveMovie(item);
        importedCount += 1;
      }

      setNotice({
        type: 'success',
        text: `Batch imported ${importedCount} authentic worldwide titles across 20+ countries!`,
      });
      onRefreshMovies?.();
    } catch (e: any) {
      setNotice({ type: 'error', text: `Batch import error: ${e.message || 'Permission denied'}` });
    } finally {
      setBatchImporting(false);
    }
  };

  // Detect duplicate titles in existing catalog
  const duplicateReport = useMemo(() => {
    const titleMap = new Map<string, MovieItem[]>();
    for (const m of movies) {
      const key = m.title.toLowerCase().trim();
      const list = titleMap.get(key) || [];
      list.push(m);
      titleMap.set(key, list);
    }

    const dupes: { title: string; count: number; items: MovieItem[] }[] = [];
    titleMap.forEach((items, title) => {
      if (items.length > 1) {
        dupes.push({ title, count: items.length, items });
      }
    });
    return dupes;
  }, [movies]);

  // Toggle Country Enablement in local view state
  const handleToggleCountry = (code: string) => {
    setCountriesList((prev) =>
      prev.map((c) => (c.code === code ? { ...c, enabled: !c.enabled } : c))
    );
  };

  // Toggle Homepage Featured status
  const handleToggleFeatured = (code: string) => {
    setCountriesList((prev) =>
      prev.map((c) => (c.code === code ? { ...c, featuredOnHome: !c.featuredOnHome } : c))
    );
  };

  return (
    <div className="space-y-6 font-inter">
      {/* Top Header Card */}
      <div className="cv-admin-card rounded-3xl p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#6366F1]/15 border border-[#8B5CF6]/30 text-[#8B5CF6] text-xs font-semibold mb-2">
            <Globe className="w-3.5 h-3.5" />
            <span>Worldwide Entertainment CMS</span>
          </div>
          <h1 className="text-2xl font-bold font-space-grotesk cv-admin-text-main tracking-tight">
            Worldwide Catalogue &amp; Country Management
          </h1>
          <p className="text-xs cv-admin-text-muted mt-1 max-w-2xl">
            Configure 20+ country sections, import open-license datasets from Wikidata, TVmaze and Archive.org, and manage authentic multi-language entertainment without paid APIs.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <button
            onClick={handleBatchImportSeed}
            disabled={batchImporting}
            className="px-4 py-2.5 rounded-xl cv-admin-btn-primary disabled:opacity-50 text-white font-bold text-xs flex items-center gap-2"
          >
            {batchImporting ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Download className="w-3.5 h-3.5" />}
            <span>Sync 20+ Country Essentials</span>
          </button>
        </div>
      </div>

      {/* Notice Banner */}
      {notice && (
        <div
          className={`p-4 rounded-xl border flex items-center justify-between text-xs font-medium ${
            notice.type === 'success'
              ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-400'
              : notice.type === 'error'
              ? 'bg-red-500/10 border-red-500/30 text-red-400'
              : 'bg-sky-500/10 border-sky-500/30 text-sky-400'
          }`}
        >
          <div className="flex items-center gap-2">
            {notice.type === 'success' ? (
              <Check className="w-4 h-4 shrink-0" />
            ) : notice.type === 'error' ? (
              <AlertCircle className="w-4 h-4 shrink-0" />
            ) : (
              <Globe className="w-4 h-4 shrink-0" />
            )}
            <span>{notice.text}</span>
          </div>
          <button onClick={() => setNotice(null)} className="cv-admin-text-muted hover:cv-admin-text-main">✕</button>
        </div>
      )}

      {/* Sub Tabs */}
      <div className="flex items-center gap-2 border-b border-white/10 pb-3 flex-wrap">
        <button
          onClick={() => setActiveSubTab('countries')}
          className={`px-4 py-2 rounded-xl text-xs font-bold transition-colors flex items-center gap-2 ${
            activeSubTab === 'countries'
              ? 'cv-admin-btn-primary text-white'
              : 'cv-admin-btn-secondary'
          }`}
        >
          <Globe className="w-3.5 h-3.5" />
          <span>Countries &amp; Rails ({countriesList.length})</span>
        </button>

        <button
          onClick={() => setActiveSubTab('import')}
          className={`px-4 py-2 rounded-xl text-xs font-bold transition-colors flex items-center gap-2 ${
            activeSubTab === 'import'
              ? 'cv-admin-btn-primary text-white'
              : 'cv-admin-btn-secondary'
          }`}
        >
          <Search className="w-3.5 h-3.5" />
          <span>Search &amp; Import Open Data</span>
        </button>

        <button
          onClick={() => setActiveSubTab('sources')}
          className={`px-4 py-2 rounded-xl text-xs font-bold transition-colors flex items-center gap-2 ${
            activeSubTab === 'sources'
              ? 'cv-admin-btn-primary text-white'
              : 'cv-admin-btn-secondary'
          }`}
        >
          <Database className="w-3.5 h-3.5" />
          <span>Data Sources &amp; Licenses</span>
        </button>

        <button
          onClick={() => setActiveSubTab('dedup')}
          className={`px-4 py-2 rounded-xl text-xs font-bold transition-colors flex items-center gap-2 ${
            activeSubTab === 'dedup'
              ? 'cv-admin-btn-primary text-white'
              : 'cv-admin-btn-secondary'
          }`}
        >
          <Layers className="w-3.5 h-3.5" />
          <span>Deduplication ({duplicateReport.length})</span>
        </button>
      </div>

      {/* TAB 1: Countries & Homepage Rails Management */}
      {activeSubTab === 'countries' && (
        <div className="space-y-4">
          <div className="cv-admin-card rounded-2xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="cv-admin-surface border-b border-white/10 cv-admin-text-muted uppercase tracking-wider text-[10px]">
                  <tr>
                    <th className="py-3 px-4">Country &amp; Native Name</th>
                    <th className="py-3 px-4">Film Industry / Aliases</th>
                    <th className="py-3 px-4">Language</th>
                    <th className="py-3 px-4 text-center">Titles in Catalog</th>
                    <th className="py-3 px-4 text-center">Catalog Status</th>
                    <th className="py-3 px-4 text-center">Homepage Rail</th>
                    <th className="py-3 px-4 text-right">Preview Page</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/5">
                  {countriesList.map((country) => {
                    const stats = countryStats[country.code] || { total: 0, movies: 0, series: 0, pd: 0 };
                    return (
                      <tr key={country.code} className="hover:bg-[#6366F1]/5 transition-colors">
                        <td className="py-3.5 px-4 font-semibold cv-admin-text-main">
                          <div className="flex items-center gap-2.5">
                            <span className="text-2xl leading-none">{country.flagEmoji}</span>
                            <div>
                              <div className="text-sm font-bold cv-admin-text-main flex items-center gap-1.5">
                                <span>{country.name}</span>
                                <span className="cv-admin-text-muted font-normal">({country.nativeName})</span>
                              </div>
                              <div className="text-[10px] cv-admin-text-muted font-mono">
                                ISO: {country.code} • /country/{country.slug}
                              </div>
                            </div>
                          </div>
                        </td>

                        <td className="py-3.5 px-4 cv-admin-text-muted">
                          <div className="font-medium cv-admin-text-main">{country.filmIndustry}</div>
                          <div className="text-[10px] cv-admin-text-muted">
                            {country.industryAliases.join(', ')}
                          </div>
                        </td>

                        <td className="py-3.5 px-4">
                          <span className="px-2 py-0.5 rounded cv-admin-surface border border-white/10 cv-admin-text-main font-medium">
                            {country.primaryLanguage} ({country.primaryLanguageNative})
                          </span>
                        </td>

                        <td className="py-3.5 px-4 text-center">
                          <div className="font-bold font-space-grotesk cv-admin-text-main text-sm">{stats.total}</div>
                          <div className="text-[10px] cv-admin-text-muted">
                            {stats.movies}m • {stats.series}s {stats.pd > 0 && `• ${stats.pd} stream`}
                          </div>
                        </td>

                        <td className="py-3.5 px-4 text-center">
                          <button
                            type="button"
                            onClick={() => handleToggleCountry(country.code)}
                            className={`px-2.5 py-1 rounded-full text-[10px] font-bold uppercase transition-colors ${
                              country.enabled
                                ? 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/30'
                                : 'cv-admin-surface cv-admin-text-muted border border-white/10'
                            }`}
                          >
                            {country.enabled ? 'Enabled' : 'Disabled'}
                          </button>
                        </td>

                        <td className="py-3.5 px-4 text-center">
                          <button
                            type="button"
                            onClick={() => handleToggleFeatured(country.code)}
                            className={`px-2.5 py-1 rounded-full text-[10px] font-bold uppercase transition-colors ${
                              country.featuredOnHome
                                ? 'bg-[#8B5CF6]/15 text-[#8B5CF6] border border-[#8B5CF6]/30'
                                : 'cv-admin-surface cv-admin-text-muted border border-white/10'
                            }`}
                          >
                            {country.featuredOnHome ? 'Featured Rail' : 'Hidden Rail'}
                          </button>
                        </td>

                        <td className="py-3.5 px-4 text-right">
                          <a
                            href={`/country/${country.slug}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="p-1.5 rounded-lg cv-admin-btn-secondary inline-flex items-center gap-1 text-[11px]"
                          >
                            <span>Open</span>
                            <ExternalLink className="w-3 h-3" />
                          </a>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: Search & Import Open Datasets */}
      {activeSubTab === 'import' && (
        <div className="space-y-6">
          <div className="cv-admin-card rounded-2xl p-5 space-y-4">
            <h2 className="text-base font-bold font-space-grotesk cv-admin-text-main flex items-center gap-2">
              <Search className="w-4 h-4 text-[#8B5CF6]" />
              <span>Search Free Open Datasets (Wikidata, TVmaze, Internet Archive)</span>
            </h2>
            <p className="text-xs cv-admin-text-muted leading-relaxed">
              Search millions of open-license movie and TV titles. Imported titles are automatically converted into CINEVERSE’s cinema schema with complete original scripts, languages, and open license attributions.
            </p>

            <div className="flex flex-col sm:flex-row gap-3">
              <div className="relative flex-1">
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && handleSearch()}
                  placeholder="Enter title (e.g. Parasite, Amelie, Lupin, Dark, Seven Samurai, Night of the Living Dead)..."
                  className="w-full px-4 py-2.5 cv-admin-input rounded-xl text-xs placeholder:opacity-60"
                />
              </div>

              <select
                value={selectedImportCountry}
                onChange={(e) => setSelectedImportCountry(e.target.value)}
                className="px-3 py-2.5 cv-admin-input rounded-xl text-xs"
              >
                <option value="ALL">All Countries</option>
                {countriesList.map((c) => (
                  <option key={c.code} value={c.code}>
                    {c.flagEmoji} {c.name} ({c.code})
                  </option>
                ))}
              </select>

              <button
                type="button"
                onClick={handleSearch}
                disabled={isSearching}
                className="px-5 py-2.5 rounded-xl cv-admin-btn-primary disabled:opacity-50 text-white font-bold text-xs flex items-center justify-center gap-2 shrink-0"
              >
                {isSearching ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Search className="w-3.5 h-3.5" />}
                <span>Search Sources</span>
              </button>
            </div>
          </div>

          {/* Search Results Table */}
          {searchResults.length > 0 && (
            <div className="cv-admin-card rounded-2xl overflow-hidden">
              <div className="p-4 border-b border-white/10 flex items-center justify-between">
                <span className="text-xs font-bold font-space-grotesk cv-admin-text-main">
                  Found {searchResults.length} matching titles
                </span>
                <span className="text-[11px] cv-admin-text-muted">Zero paid APIs used</span>
              </div>

              <div className="divide-y divide-white/5">
                {searchResults.map((result) => {
                  const isImporting = importingId === result.sourceId;
                  const alreadyInCatalog = movies.some(
                    (m) => m.title.toLowerCase().trim() === result.title.toLowerCase().trim()
                  );

                  return (
                    <div key={`${result.provider}-${result.sourceId}`} className="p-4 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 hover:bg-[#6366F1]/5 transition-colors">
                      <div className="space-y-1 max-w-2xl">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-sm font-bold cv-admin-text-main">{result.title}</span>
                          {result.originalTitle && result.originalTitle !== result.title && (
                            <span className="text-xs cv-admin-text-muted font-medium">
                              ({result.originalTitle})
                            </span>
                          )}
                          <span className="text-[10px] font-mono px-2 py-0.5 rounded cv-admin-surface border border-white/10 cv-admin-text-muted">
                            {result.releaseYear} • {result.type.toUpperCase()}
                          </span>
                          <span className="text-[10px] font-semibold px-2 py-0.5 rounded bg-sky-500/15 text-sky-400 border border-sky-500/30">
                            {result.provider.toUpperCase()} ({result.license})
                          </span>
                          {result.isPublicDomain && (
                            <span className="text-[10px] font-semibold px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-400 border border-emerald-500/30">
                              Public Domain Stream
                            </span>
                          )}
                        </div>

                        {result.synopsis && (
                          <p className="text-xs cv-admin-text-muted line-clamp-2">
                            {result.synopsis}
                          </p>
                        )}

                        <div className="text-[10px] cv-admin-text-muted flex items-center gap-2">
                          <span>Attribution: {result.attribution}</span>
                          {result.permalink && (
                            <a
                              href={result.permalink}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="text-[#8B5CF6] hover:underline flex items-center gap-0.5"
                            >
                              <span>Verify Link</span>
                              <ExternalLink className="w-2.5 h-2.5" />
                            </a>
                          )}
                        </div>
                      </div>

                      <div className="shrink-0 flex items-center gap-2">
                        {alreadyInCatalog ? (
                          <span className="px-3 py-1.5 rounded-xl cv-admin-surface cv-admin-text-muted text-xs font-semibold flex items-center gap-1 border border-white/10">
                            <Check className="w-3.5 h-3.5 text-emerald-400" />
                            <span>In Catalog</span>
                          </span>
                        ) : (
                          <button
                            type="button"
                            onClick={() => handleImportSingle(result)}
                            disabled={isImporting}
                            className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white cv-admin-keep-white font-bold text-xs flex items-center gap-1.5 transition-colors shadow"
                          >
                            {isImporting ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Download className="w-3.5 h-3.5" />}
                            <span>Import to CINEVERSE</span>
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 3: Data Sources, Licensing Disclosures & Cost Control */}
      {activeSubTab === 'sources' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {statuses.map((status) => (
              <div key={status.id} className="cv-admin-card rounded-2xl p-5 space-y-3 flex flex-col justify-between">
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold uppercase tracking-wider cv-admin-text-muted">
                      Open Data Provider
                    </span>
                    <span className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                      status.status === 'active' ? 'bg-emerald-500/15 text-emerald-400' : 'bg-amber-500/15 text-amber-400'
                    }`}>
                      {status.status}
                    </span>
                  </div>

                  <h3 className="text-base font-bold font-space-grotesk cv-admin-text-main">{status.name}</h3>
                  <p className="text-xs cv-admin-text-muted leading-relaxed">{status.description}</p>
                </div>

                <div className="pt-3 border-t border-white/10 space-y-1.5 text-[11px] cv-admin-text-muted">
                  <div className="flex justify-between">
                    <span>License:</span>
                    <span className="font-semibold cv-admin-text-main">{status.license}</span>
                  </div>
                  <div className="flex justify-between">
                    <span>Cost:</span>
                    <span className="font-semibold text-emerald-400">100% Free (No API Key Required)</span>
                  </div>
                  <div className="flex justify-between">
                    <span>Stream Playback:</span>
                    <span className="font-semibold cv-admin-text-main">{status.supportsPlayback ? 'Supported (Direct MP4)' : 'Metadata & Synopsis'}</span>
                  </div>
                  <div className="mt-2 pt-2 border-t border-white/10">
                    <a
                      href={status.termsUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-[#8B5CF6] hover:underline flex items-center gap-1 text-[11px]"
                    >
                      <span>Read Terms &amp; Attribution</span>
                      <ExternalLink className="w-2.5 h-2.5" />
                    </a>
                  </div>
                </div>
              </div>
            ))}
          </div>

          {/* TMDB & Commercial Licensing Disclosures Card */}
          <div className="cv-admin-card border border-amber-500/30 rounded-2xl p-6 space-y-3 text-xs cv-admin-text-muted leading-relaxed">
            <div className="flex items-center gap-2 text-amber-400 font-bold font-space-grotesk text-sm">
              <Shield className="w-4 h-4" />
              <span>Modular Architecture &amp; Third-Party API Licensing Disclosures</span>
            </div>
            <p>
              • <strong className="cv-admin-text-main">Zero Mandatory Paid APIs:</strong> CINEVERSE operates completely independently without requiring any paid API subscriptions or commercial developer tiers.
            </p>
            <p>
              • <strong className="cv-admin-text-main">TMDB Non-Commercial Terms:</strong> If TMDB metadata is ever connected, note that TMDB developer API keys are strictly for non-commercial use. Commercial platforms require a direct commercial license from TMDB.
            </p>
            <p>
              • <strong className="cv-admin-text-main">Wikidata (CC0 1.0 Universal):</strong> Public domain dedication allows unrestricted commercial and non-commercial cataloging worldwide.
            </p>
            <p>
              • <strong className="cv-admin-text-main">TVmaze (CC BY-SA 4.0):</strong> Free REST API requiring only standard attribution, perfect for TV dramas, episodes, and cast lists.
            </p>
            <p>
              • <strong className="cv-admin-text-main">Internet Archive:</strong> Serves public domain feature films with direct streaming video without DRM, geo-blocks, or licensing violations.
            </p>
          </div>
        </div>
      )}

      {/* TAB 4: Deduplication Tool */}
      {activeSubTab === 'dedup' && (
        <div className="space-y-4">
          <div className="cv-admin-card rounded-2xl p-5 space-y-2">
            <h2 className="text-base font-bold font-space-grotesk cv-admin-text-main flex items-center gap-2">
              <Layers className="w-4 h-4 text-[#8B5CF6]" />
              <span>Catalog Deduplication &amp; Integrity Audit</span>
            </h2>
            <p className="text-xs cv-admin-text-muted">
              Scans all movies and TV series across CINEVERSE to detect title collisions, redundant duplicates, or overlapping records.
            </p>
          </div>

          {duplicateReport.length > 0 ? (
            <div className="cv-admin-card rounded-2xl overflow-hidden divide-y divide-white/5">
              {duplicateReport.map((dupe) => (
                <div key={dupe.title} className="p-4 flex items-center justify-between">
                  <div>
                    <div className="text-sm font-bold cv-admin-text-main">{dupe.title}</div>
                    <div className="text-xs text-amber-400 mt-0.5">
                      {dupe.count} duplicate records detected (IDs: {dupe.items.map((i) => i.id).join(', ')})
                    </div>
                  </div>
                  <span className="px-3 py-1 rounded-xl bg-amber-500/15 text-amber-400 border border-amber-500/30 text-xs font-semibold">
                    Collision Warning
                  </span>
                </div>
              ))}
            </div>
          ) : (
            <div className="cv-admin-card rounded-2xl p-12 text-center cv-admin-text-muted">
              <Check className="w-10 h-10 text-emerald-400 mx-auto mb-2" />
              <p className="text-base font-bold font-space-grotesk cv-admin-text-main">No Duplicate Titles Found</p>
              <p className="text-xs cv-admin-text-muted mt-1">Your worldwide catalog is clean and fully deduplicated.</p>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
