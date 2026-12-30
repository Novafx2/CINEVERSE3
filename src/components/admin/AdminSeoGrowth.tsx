import React, { useEffect, useMemo, useState } from 'react';
import {
  TrendingUp,
  Search,
  CheckCircle2,
  AlertTriangle,
  ExternalLink,
  FileText,
  Sparkles,
  Copy,
  Check,
  Trash2,
  Edit3,
  Globe,
  RefreshCw,
  Loader2,
  ShieldCheck,
  Send,
  LogOut,
  Info,
  ChevronDown,
  ChevronUp,
  Network,
  ArrowRight,
  Plus
} from 'lucide-react';
import { MovieItem } from '../../types/movie';
import { getMovieCanonicalPath } from '../../data/seoKeywords';
import { computeRouteSeoMeta } from '../../services/seoService';
import {
  AdminActivityEntry,
  ResearchPostDraft,
  deleteResearchPostDraft,
  listAdminActivity,
  listResearchPostDrafts,
  saveResearchPostDraft
} from '../../services/aiAssistantClient';
import {
  DEFAULT_GSC_ACCOUNT_EMAIL,
  GSC_OAUTH_DIAGNOSTICS,
  GscConnectionError,
  GscErrorCategory,
  GscSiteEntry,
  GscSitemapInfo,
  GscUrlInspectionResult,
  connectGoogleSearchConsole,
  disconnectGoogleSearchConsole,
  fetchLiveSitemapUrls,
  getCachedGscSites,
  getConnectedGscEmail,
  getGscSitemaps,
  getSelectedGscSiteUrl,
  hasActiveGscToken,
  inspectUrlWithGsc,
  listGscSites,
  resolveSitePropertyForOrigin,
  setSelectedGscSiteUrl,
  submitSitemapToGsc
} from '../../services/gscService';

interface AdminSeoGrowthProps {
  movies: MovieItem[];
  onEditContent: (movie: MovieItem) => void;
  onOpenAiResearchPost: () => void;
}

export const AdminSeoGrowth: React.FC<AdminSeoGrowthProps> = ({
  movies,
  onEditContent,
  onOpenAiResearchPost
}) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [onlyNeedsWork, setOnlyNeedsWork] = useState(false);
  const [drafts, setDrafts] = useState<ResearchPostDraft[]>([]);
  const [seoActivity, setSeoActivity] = useState<AdminActivityEntry[]>([]);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  // Google Search Console live state (hydrated from strict in-memory session cache)
  const [gscConnected, setGscConnected] = useState(() => hasActiveGscToken());
  const [connectedGscEmail, setConnectedGscEmail] = useState<string | null>(() =>
    getConnectedGscEmail()
  );
  const [gscAccountHint, setGscAccountHint] = useState<string>(DEFAULT_GSC_ACCOUNT_EMAIL);
  const [gscSites, setGscSites] = useState<GscSiteEntry[]>(() => getCachedGscSites());
  const [selectedSiteUrl, setSelectedSiteUrlState] = useState<string>(() =>
    getSelectedGscSiteUrl()
  );
  const [gscSitemaps, setGscSitemaps] = useState<GscSitemapInfo[]>([]);
  const [gscLoading, setGscLoading] = useState(false);
  const [gscError, setGscError] = useState<string | null>(null);
  const [gscErrorCategory, setGscErrorCategory] = useState<GscErrorCategory | null>(null);
  const [showOAuthDiagnostics, setShowOAuthDiagnostics] = useState(false);
  const [sitemapUrls, setSitemapUrls] = useState<string[]>([]);
  const [inspectionResults, setInspectionResults] = useState<GscUrlInspectionResult[]>([]);
  const [isInspectingBatch, setIsInspectingBatch] = useState(false);
  const [inspectProgress, setInspectProgress] = useState({ done: 0, total: 0 });
  const [isSubmittingSitemap, setIsSubmittingSitemap] = useState(false);

  const updateSelectedSiteUrl = (siteUrl: string) => {
    setSelectedSiteUrlState(siteUrl);
    setSelectedGscSiteUrl(siteUrl);
  };

  const loadDraftsAndActivity = async () => {
    try {
      const [list, acts] = await Promise.all([
        listResearchPostDrafts().catch(() => []),
        listAdminActivity(25).catch(() => [])
      ]);
      setDrafts(list);
      setSeoActivity(acts.filter((a) => a.category === 'seo'));
    } catch {
      // Ignore if empty
    }
  };

  useEffect(() => {
    void loadDraftsAndActivity();
    void fetchLiveSitemapUrls()
      .then((urls) => setSitemapUrls(urls))
      .catch(() => {});

    if (hasActiveGscToken() && getCachedGscSites().length === 0) {
      void listGscSites()
        .then((sites) => {
          setGscSites(sites);
          const origin =
            typeof window !== 'undefined' && window.location?.origin
              ? window.location.origin
              : GSC_OAUTH_DIAGNOSTICS.productionOrigin;
          const best = resolveSitePropertyForOrigin(sites, origin);
          if (best) updateSelectedSiteUrl(best);
        })
        .catch(() => {});
    }
  }, []);

  useEffect(() => {
    if (hasActiveGscToken() && selectedSiteUrl) {
      void getGscSitemaps(selectedSiteUrl)
        .then(setGscSitemaps)
        .catch(() => {});
    }
  }, [selectedSiteUrl]);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 3500);
  };

  const handleConnectGsc = async () => {
    setGscLoading(true);
    setGscError(null);
    setGscErrorCategory(null);
    try {
      const { email } = await connectGoogleSearchConsole(gscAccountHint);
      setGscConnected(true);
      setConnectedGscEmail(email);

      const sites = await listGscSites();
      setGscSites(sites);

      const origin =
        typeof window !== 'undefined' && window.location?.origin
          ? window.location.origin
          : GSC_OAUTH_DIAGNOSTICS.productionOrigin;
      const best = resolveSitePropertyForOrigin(sites, origin);
      updateSelectedSiteUrl(best);

      const urls = await fetchLiveSitemapUrls().catch(() => []);
      if (urls.length > 0) setSitemapUrls(urls);

      showToast(
        email
          ? `Connected Google Search Console (${email}).`
          : 'Connected to Google Search Console.'
      );
    } catch (err: any) {
      const category =
        err instanceof GscConnectionError ? err.category : ('generic' as GscErrorCategory);
      setGscError(err?.message || 'Failed to connect to Google Search Console.');
      setGscErrorCategory(category);
      if (
        category === 'unverified_testing' ||
        category === 'unauthorized_domain' ||
        category === 'api_disabled'
      ) {
        setShowOAuthDiagnostics(true);
      }
      setGscConnected(hasActiveGscToken());
      setConnectedGscEmail(getConnectedGscEmail());
    } finally {
      setGscLoading(false);
    }
  };

  const handleDisconnectGsc = async () => {
    await disconnectGoogleSearchConsole();
    setGscConnected(false);
    setConnectedGscEmail(null);
    setGscSites([]);
    setSelectedSiteUrlState('');
    setGscSitemaps([]);
    setInspectionResults([]);
    setGscError(null);
    setGscErrorCategory(null);
    showToast('Disconnected Google Search Console session.');
  };

  const handleSubmitSitemap = async () => {
    if (!selectedSiteUrl) {
      setGscError('Select a verified Search Console property first.');
      return;
    }
    setIsSubmittingSitemap(true);
    setGscError(null);
    setGscErrorCategory(null);
    try {
      const origin = selectedSiteUrl.startsWith('http')
        ? selectedSiteUrl.replace(/\/+$/, '')
        : typeof window !== 'undefined' && window.location?.origin
          ? window.location.origin
          : GSC_OAUTH_DIAGNOSTICS.productionOrigin;
      const feedUrl = `${origin}/sitemap.xml`;
      await submitSitemapToGsc(selectedSiteUrl, feedUrl);
      const updatedSitemaps = await getGscSitemaps(selectedSiteUrl).catch(() => []);
      setGscSitemaps(updatedSitemaps);
      showToast(`Submitted ${feedUrl} to Google Search Console.`);
    } catch (err: any) {
      setGscError(err?.message || 'Failed to submit sitemap.');
      if (err instanceof GscConnectionError) {
        setGscErrorCategory(err.category);
        if (err.category === 'api_disabled' || err.category === 'insufficient_scope') {
          setShowOAuthDiagnostics(true);
        }
      }
    } finally {
      setIsSubmittingSitemap(false);
    }
  };

  const handleInspectAllUrls = async () => {
    if (!selectedSiteUrl) {
      setGscError('Select a Search Console property first.');
      return;
    }
    setIsInspectingBatch(true);
    setGscError(null);
    setInspectionResults([]);

    try {
      const baseOrigin = selectedSiteUrl.startsWith('http')
        ? selectedSiteUrl.replace(/\/+$/, '')
        : typeof window !== 'undefined' && window.location?.origin
          ? window.location.origin
          : 'https://cinversemovies.netlify.app';

      const liveLocs = await fetchLiveSitemapUrls().catch(() => sitemapUrls);
      // Normalize domain to match selected property when inspecting
      const targetUrls = liveLocs.map((rawLoc) => {
        try {
          const parsed = new URL(rawLoc);
          return `${baseOrigin}${parsed.pathname}${parsed.search}`;
        } catch {
          return rawLoc;
        }
      });

      setInspectProgress({ done: 0, total: targetUrls.length });

      const results: GscUrlInspectionResult[] = [];
      for (let i = 0; i < targetUrls.length; i++) {
        const res = await inspectUrlWithGsc(targetUrls[i], selectedSiteUrl);
        results.push(res);
        setInspectionResults([...results]);
        setInspectProgress({ done: i + 1, total: targetUrls.length });
      }
      showToast(`Inspected ${results.length} URLs via Google Search Console API.`);
    } catch (err: any) {
      setGscError(err?.message || 'Batch URL inspection failed.');
    } finally {
      setIsInspectingBatch(false);
    }
  };

  const inspectionSummary = useMemo(() => {
    const indexed = inspectionResults.filter((r) => r.verdict === 'PASS').length;
    const notIndexed = inspectionResults.filter((r) => r.verdict !== 'PASS' && !r.error).length;
    const errors = inspectionResults.filter((r) => Boolean(r.error)).length;
    return { indexed, notIndexed, errors };
  }, [inspectionResults]);

  const seoAuditRows = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return movies
      .map((m) => {
        const meta = computeRouteSeoMeta({ kind: 'movie', slugOrId: m.id }, movies, {
          activeDetailMovie: m
        });
        const issues: string[] = [];
        if (!m.posterUrl) issues.push('Missing poster');
        if (!m.synopsis || m.synopsis.trim().length < 40) issues.push('Short or empty synopsis');
        if (!m.genres || m.genres.length === 0) issues.push('Missing genres');
        if (!m.director) issues.push('Missing director');
        return {
          movie: m,
          canonicalPath: getMovieCanonicalPath(m),
          seoTitle: m.seoTitle || meta.title,
          seoDescription: m.seoDescription || meta.description,
          issues
        };
      })
      .filter((row) => {
        if (onlyNeedsWork && row.issues.length === 0) return false;
        if (!q) return true;
        return (
          row.movie.title.toLowerCase().includes(q) ||
          row.seoTitle.toLowerCase().includes(q) ||
          row.canonicalPath.toLowerCase().includes(q)
        );
      });
  }, [movies, searchTerm, onlyNeedsWork]);

  const healthyCount = useMemo(
    () => seoAuditRows.filter((r) => r.issues.length === 0).length,
    [seoAuditRows]
  );

  const handleCopy = (key: string, text: string) => {
    navigator.clipboard.writeText(text);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 2000);
  };

  const handleToggleDraftStatus = async (draft: ResearchPostDraft) => {
    const nextStatus: ResearchPostDraft['status'] =
      draft.status === 'draft' ? 'ready' : draft.status === 'ready' ? 'archived' : 'draft';
    await saveResearchPostDraft({ ...draft, status: nextStatus });
    await loadDraftsAndActivity();
    showToast(`Updated "${draft.seoTitle}" status to ${nextStatus.toUpperCase()}.`);
  };

  const handleDeleteDraft = async (id: string) => {
    await deleteResearchPostDraft(id);
    await loadDraftsAndActivity();
    showToast('Removed research post draft.');
  };

  return (
    <div className="flex flex-col gap-6">
      {toast && (
        <div className="fixed top-20 right-6 z-50 p-4 rounded-2xl bg-emerald-600 text-white font-bold text-xs shadow-2xl flex items-center gap-2">
          <Check className="w-4 h-4" />
          <span>{toast}</span>
        </div>
      )}

      {/* Header (Matching Panel 3) */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-extrabold cv-admin-text-main tracking-tight flex items-center gap-2.5 font-space-grotesk">
            <div className="w-9 h-9 rounded-xl bg-cyan-500/20 border border-cyan-500/30 flex items-center justify-center text-[#06B6D4]">
              <Search className="w-5 h-5" />
            </div>
            <span>SEO &amp; Website Growth</span>
          </h2>
          <p className="text-xs cv-admin-text-muted mt-1 font-inter">
            Grow your website visibility, monitor Search Console coverage, and audit catalog metadata.
          </p>
        </div>

        <div className="flex items-center gap-2.5 self-start sm:self-auto">
          <button
            type="button"
            onClick={() => {
              showToast('Running live SEO & Catalog Audit...');
              void loadDraftsAndActivity();
              document.getElementById('seo-audit-table')?.scrollIntoView({ behavior: 'smooth' });
            }}
            className="px-5 py-2.5 rounded-full cv-admin-btn-primary font-bold text-xs flex items-center gap-2 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Run Audit</span>
          </button>
        </div>
      </div>

      {/* 4 Top Metric Cards (Panel 3) */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Card 1: SEO Coverage */}
        <div className="p-5 rounded-2xl cv-admin-card flex flex-col gap-2.5">
          <div className="flex items-center justify-between cv-admin-text-muted">
            <span className="text-xs font-bold">SEO Coverage</span>
            <div className="w-8 h-8 rounded-xl bg-cyan-500/20 border border-cyan-500/30 flex items-center justify-center text-[#06B6D4]">
              <Search className="w-4 h-4" />
            </div>
          </div>
          <div className="text-2xl font-black cv-admin-text-main font-space-grotesk tabular-nums">
            {healthyCount} / {seoAuditRows.length}
          </div>
          <div className="text-[11px] text-emerald-500 font-semibold tabular-nums">
            {seoAuditRows.length > 0 ? Math.round((healthyCount / seoAuditRows.length) * 100) : 0}% metadata optimized
          </div>
        </div>

        {/* Card 2: Sitemap URLs */}
        <div className="p-5 rounded-2xl cv-admin-card flex flex-col gap-2.5">
          <div className="flex items-center justify-between cv-admin-text-muted">
            <span className="text-xs font-bold">Sitemap URLs</span>
            <div className="w-8 h-8 rounded-xl bg-blue-500/20 border border-blue-500/30 flex items-center justify-center text-blue-500">
              <Network className="w-4 h-4" />
            </div>
          </div>
          <div className="text-2xl font-black cv-admin-text-main font-space-grotesk tabular-nums">
            {sitemapUrls.length} URLs
          </div>
          <div className="text-[11px] text-blue-500 font-semibold">
            Live routes indexed
          </div>
        </div>

        {/* Card 3: Search Console */}
        <div className="p-5 rounded-2xl cv-admin-card flex flex-col gap-2.5">
          <div className="flex items-center justify-between cv-admin-text-muted">
            <span className="text-xs font-bold">Search Console</span>
            <div className="w-8 h-8 rounded-xl cv-admin-surface border flex items-center justify-center">
              <svg className="w-4 h-4" viewBox="0 0 24 24">
                <path fill="#4285F4" d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z" />
                <path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.1-6.72-4.93H1.25v3.15C3.26 21.36 7.33 24 12 24Z" />
                <path fill="#FBBC05" d="M5.28 14.27c-.25-.72-.38-1.49-.38-2.27s.13-1.55.38-2.27V6.58H1.25C.45 8.18 0 9.98 0 12s.45 3.82 1.25 5.42l4.03-3.15Z" />
                <path fill="#EA4335" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.33 0 3.26 2.64 1.25 6.58l4.03 3.15c.95-2.83 3.6-4.98 6.72-4.98Z" />
              </svg>
            </div>
          </div>
          <div className={`text-2xl font-black font-space-grotesk ${gscConnected ? 'text-emerald-500' : 'text-amber-500'}`}>
            {gscConnected ? 'Connected' : 'Ready to Link'}
          </div>
          <div className="text-[11px] cv-admin-text-muted font-medium truncate">
            {connectedGscEmail || DEFAULT_GSC_ACCOUNT_EMAIL}
          </div>
        </div>

        {/* Card 4: Indexing Activity */}
        <div className="p-5 rounded-2xl cv-admin-card flex flex-col gap-2.5">
          <div className="flex items-center justify-between cv-admin-text-muted">
            <span className="text-xs font-bold">Indexing &amp; Drafts</span>
            <div className="w-8 h-8 rounded-xl bg-teal-500/20 border border-teal-500/30 flex items-center justify-center text-teal-500">
              <TrendingUp className="w-4 h-4" />
            </div>
          </div>
          <div className="text-2xl font-black cv-admin-text-main font-space-grotesk tabular-nums">
            {seoActivity.length + drafts.length}
          </div>
          <div className="text-[11px] text-teal-500 font-semibold">
            {seoActivity.length} index logs · {drafts.length} drafts
          </div>
        </div>
      </div>

      {/* Main 3 Cards Row (Panel 3) */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
        {/* Card 1: Google Search Console */}
        <div className="p-6 rounded-3xl cv-admin-card flex flex-col justify-between gap-4">
          <div className="flex flex-col gap-3">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-2xl cv-admin-surface border flex items-center justify-center">
                <svg className="w-5 h-5" viewBox="0 0 24 24">
                  <path fill="#4285F4" d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z" />
                  <path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.1-6.72-4.93H1.25v3.15C3.26 21.36 7.33 24 12 24Z" />
                  <path fill="#FBBC05" d="M5.28 14.27c-.25-.72-.38-1.49-.38-2.27s.13-1.55.38-2.27V6.58H1.25C.45 8.18 0 9.98 0 12s.45 3.82 1.25 5.42l4.03-3.15Z" />
                  <path fill="#EA4335" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.33 0 3.26 2.64 1.25 6.58l4.03 3.15c.95-2.83 3.6-4.98 6.72-4.98Z" />
                </svg>
              </div>
              <div>
                <h3 className="text-sm font-bold cv-admin-text-main font-space-grotesk">
                  Google Search Console
                </h3>
                <div className={`text-[11px] font-semibold ${gscConnected ? 'text-emerald-500' : 'text-amber-500'}`}>
                  {gscConnected ? 'Session Connected' : 'Connect OAuth Below'}
                </div>
              </div>
            </div>
            <div className="text-xs cv-admin-text-muted truncate">
              Property: {selectedSiteUrl || 'Not selected yet'}
            </div>
          </div>

          <a
            href="https://search.google.com/search-console"
            target="_blank"
            rel="noopener noreferrer"
            className="w-full py-2.5 rounded-xl cv-admin-btn-secondary text-xs font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer"
          >
            <span>Open Search Console</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </a>
        </div>

        {/* Card 2: Sitemap Management */}
        <div className="p-6 rounded-3xl cv-admin-card flex flex-col justify-between gap-4">
          <div className="flex flex-col gap-3">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-2xl bg-blue-500/20 border border-blue-500/30 flex items-center justify-center text-blue-500">
                <Network className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-sm font-bold cv-admin-text-main font-space-grotesk">
                  Sitemap Management
                </h3>
                <div className="text-[11px] text-emerald-500 font-semibold">
                  Auto-Update Enabled
                </div>
              </div>
            </div>
            <div className="text-xs cv-admin-text-muted">
              {sitemapUrls.length} verified routes in live sitemap.xml
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              void fetchLiveSitemapUrls().then((urls) => {
                setSitemapUrls(urls);
                showToast(`Sitemap refreshed with ${urls.length} verified URLs.`);
              });
            }}
            className="w-full py-2.5 rounded-xl cv-admin-btn-secondary text-xs font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer"
          >
            <span>Regenerate</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Card 3: Automatic Indexing Log */}
        <div className="p-6 rounded-3xl cv-admin-card flex flex-col justify-between gap-4">
          <div className="flex flex-col gap-3">
            <h3 className="text-sm font-bold cv-admin-text-main font-space-grotesk">
              Automatic Indexing Log
            </h3>
            {seoActivity.length === 0 ? (
              <p className="text-xs cv-admin-text-muted">
                Automatic sitemap and URL inspection events will appear here.
              </p>
            ) : (
              <div className="flex flex-col gap-2 text-xs">
                {seoActivity.slice(0, 2).map((act) => (
                  <div key={act.id} className="flex items-start gap-2">
                    <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
                    <div className="min-w-0">
                      <div className="cv-admin-text-main font-medium truncate">{act.summary}</div>
                      <div className="text-[10px] cv-admin-text-muted">
                        {new Date(act.createdAt).toLocaleString()}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={() => document.getElementById('gsc-panel')?.scrollIntoView({ behavior: 'smooth' })}
            className="w-full py-2.5 rounded-xl cv-admin-btn-secondary text-xs font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer"
          >
            <span>View All</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Google Search Console URL Inspection & Auto-Indexing Panel */}
      <div id="gsc-panel" className="p-6 rounded-3xl cv-admin-card flex flex-col gap-4">
        <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
          <div className="space-y-1">
            <h3 className="text-base font-bold cv-admin-text-main flex items-center gap-2 font-space-grotesk">
              <Globe className="w-4 h-4 text-sky-500" />
              <span>Google Search Console Inspection &amp; Sitemap Sync</span>
            </h3>
            <p className="text-xs cv-admin-text-muted">
              Connect your Google Search Console account (<span className="cv-admin-text-main font-mono">{DEFAULT_GSC_ACCOUNT_EMAIL}</span>) without signing out of your admin session.
            </p>
          </div>

          <div className="flex items-center gap-2.5 flex-wrap">
            {!gscConnected ? (
              <>
                <input
                  type="email"
                  value={gscAccountHint}
                  onChange={(e) => setGscAccountHint(e.target.value)}
                  aria-label="Google Search Console account email"
                  placeholder={DEFAULT_GSC_ACCOUNT_EMAIL}
                  className="cv-admin-input rounded-xl px-3 py-2 text-xs font-mono w-64"
                />
                <button
                  type="button"
                  onClick={() => void handleConnectGsc()}
                  disabled={gscLoading}
                  className="px-4 py-2 rounded-xl cv-admin-btn-primary text-xs font-bold flex items-center gap-2 disabled:opacity-60 transition-colors cursor-pointer"
                >
                  {gscLoading ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <ShieldCheck className="w-3.5 h-3.5" />
                  )}
                  <span>Connect Google Search Console</span>
                </button>
              </>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => void handleSubmitSitemap()}
                  disabled={isSubmittingSitemap || !selectedSiteUrl}
                  className="cv-admin-keep-white px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold flex items-center gap-1.5 disabled:opacity-60 transition-colors cursor-pointer"
                >
                  {isSubmittingSitemap ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Send className="w-3.5 h-3.5" />
                  )}
                  <span>Submit Sitemap to Google</span>
                </button>
                <button
                  type="button"
                  onClick={() => void handleInspectAllUrls()}
                  disabled={isInspectingBatch || !selectedSiteUrl}
                  className="px-4 py-2 rounded-xl cv-admin-btn-primary text-xs font-bold flex items-center gap-1.5 disabled:opacity-60 cursor-pointer"
                >
                  {isInspectingBatch ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <RefreshCw className="w-3.5 h-3.5" />
                  )}
                  <span>
                    {isInspectingBatch
                      ? `Inspecting ${inspectProgress.done}/${inspectProgress.total}...`
                      : `Inspect All Sitemap URLs (${sitemapUrls.length})`}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => void handleDisconnectGsc()}
                  className="px-3 py-2 rounded-xl cv-admin-btn-secondary text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>Disconnect</span>
                </button>
              </>
            )}

            <button
              type="button"
              onClick={() => setShowOAuthDiagnostics((prev) => !prev)}
              className="px-3 py-2 rounded-xl cv-admin-btn-secondary text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <Info className="w-3.5 h-3.5 text-sky-500" />
              <span>OAuth Config</span>
              {showOAuthDiagnostics ? (
                <ChevronUp className="w-3.5 h-3.5" />
              ) : (
                <ChevronDown className="w-3.5 h-3.5" />
              )}
            </button>
          </div>
        </div>

        {gscError && (
          <div className="p-3.5 rounded-xl bg-red-600/15 border border-red-500/30 text-red-400 text-xs flex flex-col gap-2">
            <div className="flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 text-red-400 mt-0.5" />
              <span>{gscError}</span>
            </div>
            {(gscErrorCategory === 'unverified_testing' ||
              gscErrorCategory === 'unauthorized_domain' ||
              gscErrorCategory === 'api_disabled') && (
              <div className="pl-6 text-[11px] text-red-100/90 space-y-1">
                <p>
                  Because OAuth consent verification &amp; Test Users belong to Google Cloud Project{' '}
                  <span className="font-mono font-bold">{GSC_OAUTH_DIAGNOSTICS.projectId}</span>, review the checklist below in your Google Cloud / Firebase Console (signed in as project owner) and click Connect again.
                </p>
              </div>
            )}
          </div>
        )}

        {showOAuthDiagnostics && (
          <div className="p-4 rounded-2xl cv-admin-surface border border-sky-500/25 text-xs flex flex-col gap-3">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <span className="font-bold text-sky-400 flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4" />
                <span>Google Search Console OAuth Configuration</span>
              </span>
              <span className="text-[11px] cv-admin-text-muted">
                Firebase Google Provider Active · Isolated in-memory session
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 text-[11px]">
              <div className="p-2.5 rounded-xl cv-admin-card border flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="cv-admin-text-muted">GCP / Firebase Project ID</div>
                  <div className="font-mono cv-admin-text-main truncate">{GSC_OAUTH_DIAGNOSTICS.projectId}</div>
                </div>
                <button
                  type="button"
                  onClick={() => handleCopy('gcp-project', GSC_OAUTH_DIAGNOSTICS.projectId)}
                  className="px-2 py-1 rounded cv-admin-btn-secondary shrink-0 cursor-pointer"
                >
                  {copiedKey === 'gcp-project' ? 'Copied' : 'Copy'}
                </button>
              </div>

              <div className="p-2.5 rounded-xl cv-admin-card border flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="cv-admin-text-muted">Test User / GSC Owner Email</div>
                  <div className="font-mono cv-admin-text-main truncate">{GSC_OAUTH_DIAGNOSTICS.recommendedGscEmail}</div>
                </div>
                <button
                  type="button"
                  onClick={() => handleCopy('gsc-email', GSC_OAUTH_DIAGNOSTICS.recommendedGscEmail)}
                  className="px-2 py-1 rounded cv-admin-btn-secondary shrink-0 cursor-pointer"
                >
                  {copiedKey === 'gsc-email' ? 'Copied' : 'Copy'}
                </button>
              </div>

              <div className="p-2.5 rounded-xl cv-admin-card border flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="cv-admin-text-muted">OAuth Client ID</div>
                  <div className="font-mono cv-admin-text-main truncate">{GSC_OAUTH_DIAGNOSTICS.oAuthClientId}</div>
                </div>
                <button
                  type="button"
                  onClick={() => handleCopy('oauth-client', GSC_OAUTH_DIAGNOSTICS.oAuthClientId)}
                  className="px-2 py-1 rounded cv-admin-btn-secondary shrink-0 cursor-pointer"
                >
                  {copiedKey === 'oauth-client' ? 'Copied' : 'Copy'}
                </button>
              </div>

              <div className="p-2.5 rounded-xl cv-admin-card border flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="cv-admin-text-muted">OAuth Redirect URI</div>
                  <div className="font-mono cv-admin-text-main truncate">{GSC_OAUTH_DIAGNOSTICS.firebaseHandlerUri}</div>
                </div>
                <button
                  type="button"
                  onClick={() => handleCopy('redirect-uri', GSC_OAUTH_DIAGNOSTICS.firebaseHandlerUri)}
                  className="px-2 py-1 rounded cv-admin-btn-secondary shrink-0 cursor-pointer"
                >
                  {copiedKey === 'redirect-uri' ? 'Copied' : 'Copy'}
                </button>
              </div>

              <div className="p-2.5 rounded-xl cv-admin-card border flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="cv-admin-text-muted">Requested OAuth Scope</div>
                  <div className="font-mono cv-admin-text-main truncate">{GSC_OAUTH_DIAGNOSTICS.scope}</div>
                </div>
                <button
                  type="button"
                  onClick={() => handleCopy('gsc-scope', GSC_OAUTH_DIAGNOSTICS.scope)}
                  className="px-2 py-1 rounded cv-admin-btn-secondary shrink-0 cursor-pointer"
                >
                  {copiedKey === 'gsc-scope' ? 'Copied' : 'Copy'}
                </button>
              </div>

              <div className="p-2.5 rounded-xl cv-admin-card border flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="cv-admin-text-muted">Current App Hostname (Authorized Domain)</div>
                  <div className="font-mono cv-admin-text-main truncate">
                    {typeof window !== 'undefined' ? window.location.hostname : 'cinversemovies.netlify.app'}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    handleCopy(
                      'current-host',
                      typeof window !== 'undefined' ? window.location.hostname : 'cinversemovies.netlify.app'
                    )
                  }
                  className="px-2 py-1 rounded cv-admin-btn-secondary shrink-0 cursor-pointer"
                >
                  {copiedKey === 'current-host' ? 'Copied' : 'Copy'}
                </button>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 pt-1 text-[11px]">
              <a
                href={GSC_OAUTH_DIAGNOSTICS.gcpConsentAudienceUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="px-3 py-1.5 rounded-lg bg-sky-500/15 hover:bg-sky-500/25 border border-sky-500/30 text-sky-400 font-semibold flex items-center gap-1.5"
              >
                <span>1. Add Test User in GCP Audience</span>
                <ExternalLink className="w-3 h-3" />
              </a>
              <a
                href={GSC_OAUTH_DIAGNOSTICS.gcpSearchConsoleApiUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="px-3 py-1.5 rounded-lg cv-admin-btn-secondary font-semibold flex items-center gap-1.5"
              >
                <span>2. Verify Search Console API Enabled</span>
                <ExternalLink className="w-3 h-3" />
              </a>
              <a
                href={GSC_OAUTH_DIAGNOSTICS.firebaseAuthDomainsUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="px-3 py-1.5 rounded-lg cv-admin-btn-secondary font-semibold flex items-center gap-1.5"
              >
                <span>3. Firebase Authorized Domains</span>
                <ExternalLink className="w-3 h-3" />
              </a>
            </div>
          </div>
        )}

        {gscConnected && (
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3.5 rounded-2xl cv-admin-surface border text-xs">
            <div className="flex items-center gap-2.5 flex-wrap">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-500/15 text-emerald-500 font-semibold text-[11px]">
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>{connectedGscEmail || 'Search Console Connected'}</span>
              </span>
              {gscSites.length > 0 ? (
                <>
                  <span className="cv-admin-text-muted font-semibold">Property:</span>
                  <select
                    value={selectedSiteUrl}
                    onChange={(e) => updateSelectedSiteUrl(e.target.value)}
                    className="cv-admin-input rounded-lg px-3 py-1.5 text-xs"
                  >
                    {gscSites.map((s) => (
                      <option key={s.siteUrl} value={s.siteUrl}>
                        {s.siteUrl} ({s.permissionLevel})
                      </option>
                    ))}
                  </select>
                </>
              ) : (
                <span className="text-amber-500 text-[11px]">
                  No Search Console properties found for {connectedGscEmail || 'this account'}. Disconnect and sign in with {DEFAULT_GSC_ACCOUNT_EMAIL}.
                </span>
              )}
            </div>

            {gscSitemaps.length > 0 && (
              <div className="text-[11px] text-emerald-500 font-mono">
                GSC Sitemap synced: {gscSitemaps[0].lastSubmitted ? new Date(gscSitemaps[0].lastSubmitted).toLocaleString() : 'Active'}
              </div>
            )}
          </div>
        )}

        {inspectionResults.length > 0 && (
          <div className="flex flex-col gap-3">
            <div className="flex items-center gap-4 text-xs flex-wrap">
              <span className="px-2.5 py-1 rounded-lg bg-emerald-500/15 text-emerald-500 font-bold">
                Indexed (PASS): {inspectionSummary.indexed}
              </span>
              <span className="px-2.5 py-1 rounded-lg bg-amber-500/15 text-amber-500 font-bold">
                Not Indexed / Pending: {inspectionSummary.notIndexed}
              </span>
              {inspectionSummary.errors > 0 && (
                <span className="px-2.5 py-1 rounded-lg bg-red-500/15 text-red-500 font-bold">
                  Errors: {inspectionSummary.errors}
                </span>
              )}
            </div>

            <div className="overflow-x-auto max-h-96 overflow-y-auto border border-white/10 rounded-2xl">
              <table className="w-full text-left text-xs">
                <thead className="cv-admin-surface cv-admin-text-muted uppercase text-[10px] sticky top-0">
                  <tr>
                    <th className="p-3">URL</th>
                    <th className="p-3">Coverage State</th>
                    <th className="p-3">Canonical</th>
                    <th className="p-3">Robots / Fetch</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/5">
                  {inspectionResults.map((row) => (
                    <tr key={row.inspectionUrl} className="hover:bg-indigo-500/5">
                      <td className="p-3 font-mono text-[11px] cv-admin-text-main max-w-[260px] truncate">
                        {row.inspectionUrl}
                      </td>
                      <td className="p-3">
                        <span
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold ${
                            row.verdict === 'PASS'
                              ? 'bg-emerald-500/15 text-emerald-500'
                              : row.error
                                ? 'bg-red-500/15 text-red-500'
                                : 'bg-amber-500/15 text-amber-500'
                          }`}
                        >
                          {row.error || row.coverageState}
                        </span>
                      </td>
                      <td className="p-3 text-[11px] cv-admin-text-muted max-w-[220px] truncate">
                        {row.googleCanonical || row.userCanonical || '—'}
                      </td>
                      <td className="p-3 text-[11px] cv-admin-text-muted">
                        {row.robotsTxtState} · {row.pageFetchState}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {seoActivity.length > 0 && (
          <div className="pt-2 border-t border-white/10">
            <div className="text-[11px] font-bold uppercase tracking-wider cv-admin-text-muted mb-2">
              Automatic Indexing Activity Log
            </div>
            <div className="space-y-1.5 max-h-40 overflow-y-auto">
              {seoActivity.slice(0, 8).map((act) => (
                <div
                  key={act.id}
                  className="text-[11px] cv-admin-text-main flex items-center justify-between gap-3 px-3 py-1.5 rounded-xl cv-admin-surface border"
                >
                  <span className="truncate">{act.summary}</span>
                  <span className="text-[10px] cv-admin-text-muted font-mono shrink-0">
                    {new Date(act.createdAt).toLocaleString()}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Metadata Audit Table */}
      <div id="seo-audit-table" className="p-6 rounded-3xl cv-admin-card flex flex-col gap-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <h3 className="text-base font-bold cv-admin-text-main font-space-grotesk">Catalog Metadata &amp; Optimization Audit</h3>
          <div className="flex items-center gap-3 flex-wrap">
            <div className="relative">
              <Search className="w-3.5 h-3.5 cv-admin-text-muted absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Filter titles or slugs..."
                className="cv-admin-input rounded-xl pl-8 pr-3 py-1.5 text-xs"
              />
            </div>
            <button
              type="button"
              onClick={() => setOnlyNeedsWork((p) => !p)}
              className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition-colors cursor-pointer ${
                onlyNeedsWork
                  ? 'cv-admin-btn-warning'
                  : 'cv-admin-btn-secondary'
              }`}
            >
              Needs Attention Only
            </button>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="cv-admin-text-muted uppercase tracking-wider border-b border-white/10 text-[10px]">
              <tr>
                <th className="pb-3 pr-4">Title &amp; Canonical Path</th>
                <th className="pb-3 pr-4">SEO Title Preview</th>
                <th className="pb-3 pr-4">Audit</th>
                <th className="pb-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5">
              {seoAuditRows.slice(0, 25).map(({ movie, canonicalPath, seoTitle, issues }) => (
                <tr key={movie.id} className="hover:bg-indigo-500/5">
                  <td className="py-3 pr-4">
                    <div className="font-bold cv-admin-text-main">{movie.title}</div>
                    <div className="text-[10px] font-mono cv-admin-text-muted">{canonicalPath}</div>
                  </td>
                  <td className="py-3 pr-4 cv-admin-text-muted max-w-[320px] truncate">{seoTitle}</td>
                  <td className="py-3 pr-4">
                    {issues.length === 0 ? (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-500 text-[10px] font-semibold">
                        <CheckCircle2 className="w-3 h-3" />
                        <span>Optimized</span>
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-500 text-[10px] font-semibold">
                        <AlertTriangle className="w-3 h-3" />
                        <span>{issues.join(', ')}</span>
                      </span>
                    )}
                  </td>
                  <td className="py-3 text-right">
                    <button
                      type="button"
                      onClick={() => onEditContent(movie)}
                      className="px-3 py-1 rounded-lg cv-admin-btn-secondary hover:border-[#8B5CF6]/50 text-[11px] font-semibold inline-flex items-center gap-1 transition-colors cursor-pointer"
                    >
                      <Edit3 className="w-3 h-3" />
                      <span>Edit</span>
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Saved Research Post Drafts */}
      <div className="p-6 rounded-3xl cv-admin-card flex flex-col gap-4">
        <div className="flex items-center justify-between">
          <h3 className="text-base font-bold cv-admin-text-main font-space-grotesk flex items-center gap-2">
            <FileText className="w-4 h-4 text-[#8B5CF6]" />
            <span>Research Posts &amp; Editorial Drafts</span>
          </h3>
          <button
            type="button"
            onClick={onOpenAiResearchPost}
            className="px-3 py-1.5 rounded-xl cv-admin-btn-secondary text-[11px] font-semibold flex items-center gap-1.5 cursor-pointer"
          >
            <Sparkles className="w-3.5 h-3.5 text-[#8B5CF6]" />
            <span>New Research Draft</span>
          </button>
        </div>

        {drafts.length === 0 ? (
          <p className="text-xs cv-admin-text-muted">
            No research drafts saved yet. Click New Research Draft to generate and save SEO editorial articles.
          </p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {drafts.map((d) => (
              <div
                key={d.id}
                className="p-4 rounded-2xl cv-admin-surface border flex flex-col gap-3"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h4 className="text-xs font-bold cv-admin-text-main truncate">{d.seoTitle}</h4>
                    <p className="text-[11px] cv-admin-text-muted line-clamp-2 mt-1">{d.seoDescription}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleToggleDraftStatus(d)}
                    className="px-2 py-0.5 rounded-full bg-indigo-500/15 hover:bg-indigo-500/25 text-[10px] font-bold uppercase text-[#8B5CF6] shrink-0 cursor-pointer"
                    title="Click to cycle status"
                  >
                    {d.status}
                  </button>
                </div>

                <div className="flex items-center justify-between pt-2 border-t border-white/5 text-[11px]">
                  <span className="cv-admin-text-muted">Topic: {d.topic}</span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        handleCopy(
                          d.id,
                          `# ${d.seoTitle}\n\n${d.introduction}\n\n${d.movieInfo}\n\n${d.storyOverview}\n\n${d.castAndProduction}\n\n${d.conclusion}`
                        )
                      }
                      className="px-2.5 py-1 rounded-lg cv-admin-btn-secondary flex items-center gap-1 cursor-pointer"
                    >
                      {copiedKey === d.id ? (
                        <Check className="w-3 h-3 text-emerald-500" />
                      ) : (
                        <Copy className="w-3 h-3" />
                      )}
                      <span>{copiedKey === d.id ? 'Copied' : 'Copy'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleDeleteDraft(d.id)}
                      className="p-1.5 rounded-lg cv-admin-btn-danger cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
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
