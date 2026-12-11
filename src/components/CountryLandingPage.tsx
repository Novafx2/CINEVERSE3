import React, { useMemo, useState, useEffect, useCallback } from 'react';
import {
  ArrowLeft, Film, Tv, Play, ExternalLink, Globe, Star, Sparkles,
  Filter, ChevronRight, Info, Plus, Edit2, Trash2, Rss, Hash,
  RefreshCw, CheckCircle2, Clock, Flame, Radio, Music, Eye
} from 'lucide-react';
import { CountryDefinition } from '../types/country';
import { MovieItem } from '../types/movie';
import { getAllCountries, getCountryBySlug } from '../data/worldwideCountries';
import { useCountryPreference } from '../utils/countryPreference';
import { getOptimizedImageUrl } from '../utils/seoImage';
import { CountryFlag } from './CountryFlag';
import { useAuth } from '../context/AuthContext';
import {
  CountryContentItem,
  CountryTopicItem,
  CountryFeedSource,
  CountryCategory
} from '../types/countryContent';
import {
  getCountryContentItems,
  getCountryPendingItems,
  saveCountryContentItem,
  deleteCountryContentItem,
  approveCountryItem,
  rejectCountryItem,
  getCountryTopics,
  saveCountryTopic,
  deleteCountryTopic,
  getCountrySources,
  saveCountrySource,
  deleteCountrySource,
  triggerCountrySourceSync
} from '../services/countryContentService';
import { CountryAdminBar } from './country/CountryAdminBar';
import {
  AddEditItemModal,
  DeleteConfirmModal,
  ManageSourcesModal,
  ManageTopicsModal,
  PlayCountryVideoModal
} from './country/CountryContentModals';

interface CountryLandingPageProps {
  countrySlug: string;
  movies: MovieItem[];
  onSelectMovie: (movie: MovieItem) => void;
  onNavigateHome: () => void;
  onNavigateToCountry: (slug: string) => void;
}

type CountrySectionTab =
  | 'overview'
  | 'dramas'
  | 'news'
  | 'topics'
  | 'movies'
  | 'playlists'
  | 'episodes'
  | 'review';

export const CountryLandingPage: React.FC<CountryLandingPageProps> = ({
  countrySlug,
  movies,
  onSelectMovie,
  onNavigateHome,
  onNavigateToCountry
}) => {
  const country = useMemo(() => getCountryBySlug(countrySlug), [countrySlug]);
  const { updateCountry } = useCountryPreference();
  const { isAdmin, firebaseUser } = useAuth();

  // Active section tab
  const [activeTab, setActiveTab] = useState<CountrySectionTab>('overview');

  // Country-specific content state
  const [contentItems, setContentItems] = useState<CountryContentItem[]>([]);
  const [pendingItems, setPendingItems] = useState<CountryContentItem[]>([]);
  const [topics, setTopics] = useState<CountryTopicItem[]>([]);
  const [sources, setSources] = useState<CountryFeedSource[]>([]);
  const [loadingContent, setLoadingContent] = useState(true);
  const [isSyncing, setIsSyncing] = useState(false);
  const [actionNotice, setActionNotice] = useState<string | null>(null);

  // Modals state
  const [isAddEditModalOpen, setIsAddEditModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<CountryContentItem | null>(null);
  const [deleteModalItem, setDeleteModalItem] = useState<CountryContentItem | null>(null);
  const [isSourcesModalOpen, setIsSourcesModalOpen] = useState(false);
  const [isTopicsModalOpen, setIsTopicsModalOpen] = useState(false);

  // Video playback modal state
  const [playingVideo, setPlayingVideo] = useState<{ title: string; url?: string } | null>(null);

  // Movie catalog filtering
  const [activeMovieTypeFilter, setActiveMovieTypeFilter] = useState<'all' | 'movie' | 'tv' | 'public_domain'>('all');
  const [selectedGenre, setSelectedGenre] = useState<string>('All');

  // Strict country isolation data loader
  const loadCountryData = useCallback(async () => {
    if (!country) return;
    setLoadingContent(true);
    const code = country.code.toUpperCase();
    try {
      const [items, pendings, topList, srcList] = await Promise.all([
        getCountryContentItems(code, undefined, false),
        isAdmin ? getCountryPendingItems(code) : Promise.resolve([]),
        getCountryTopics(code),
        isAdmin ? getCountrySources(code) : Promise.resolve([])
      ]);
      setContentItems(items);
      setPendingItems(pendings);
      setTopics(topList);
      setSources(srcList);
    } catch (e) {
      console.error('Error loading country entertainment data:', e);
    } finally {
      setLoadingContent(false);
    }
  }, [country, isAdmin]);

  useEffect(() => {
    void loadCountryData();
  }, [loadCountryData]);

  // Filtered titles belonging to this country from main movies catalog
  const countryMovies = useMemo(() => {
    if (!country) return [];
    const code = country.code.toUpperCase();
    const nameLower = country.name.toLowerCase();

    return movies.filter((m) => {
      if (m.countryOfOrigin && m.countryOfOrigin.toUpperCase() === code) return true;
      if (m.productionCountries && m.productionCountries.some((c) => c.toLowerCase().includes(nameLower))) return true;
      if (m.filmIndustry && country.industryAliases.some((alias) => m.filmIndustry?.toLowerCase().includes(alias.toLowerCase()))) {
        return true;
      }
      if (
        ['KR', 'JP', 'TR', 'FR', 'IT', 'DE', 'TH', 'ID'].includes(code) &&
        m.language?.toLowerCase() === country.primaryLanguage.toLowerCase()
      ) {
        return true;
      }
      return false;
    });
  }, [country, movies]);

  const availableGenres = useMemo(() => {
    const set = new Set<string>();
    countryMovies.forEach((m) => {
      m.genres.forEach((g) => set.add(g));
    });
    return ['All', ...Array.from(set)];
  }, [countryMovies]);

  const filteredMovies = useMemo(() => {
    return countryMovies.filter((m) => {
      if (activeMovieTypeFilter === 'movie' && m.type !== 'movie') return false;
      if (activeMovieTypeFilter === 'tv' && m.type !== 'tv') return false;
      if (activeMovieTypeFilter === 'public_domain' && !m.isPublicDomain) return false;
      if (selectedGenre !== 'All' && !m.genres.includes(selectedGenre)) return false;
      return true;
    });
  }, [countryMovies, activeMovieTypeFilter, selectedGenre]);

  // Derived content by categories
  const trendingDramas = useMemo(
    () => contentItems.filter((i) => i.category === 'drama'),
    [contentItems]
  );
  const entertainmentNews = useMemo(
    () => contentItems.filter((i) => i.category === 'news'),
    [contentItems]
  );
  const liveNewsUpdates = useMemo(
    () => contentItems.filter((i) => i.category === 'live_news'),
    [contentItems]
  );
  const dramaPlaylists = useMemo(
    () => contentItems.filter((i) => i.category === 'playlist'),
    [contentItems]
  );
  const latestEpisodes = useMemo(
    () => contentItems.filter((i) => i.category === 'episode'),
    [contentItems]
  );

  // Fallback if country code is invalid
  if (!country) {
    return (
      <div className="min-h-screen bg-[#09090D] text-white flex flex-col items-center justify-center p-6 text-center">
        <span className="text-5xl mb-4">🌍</span>
        <h1 className="text-2xl font-bold mb-2">Country Not Found</h1>
        <p className="text-neutral-400 text-sm max-w-md mb-6">
          The requested country catalogue does not exist or has not yet been enabled in CINEVERSE.
        </p>
        <button
          onClick={onNavigateHome}
          className="px-5 py-2.5 rounded-xl cine-btn-primary text-white font-medium text-sm transition-colors"
        >
          Return to Worldwide Discovery
        </button>
      </div>
    );
  }

  // Admin Actions Handlers
  const handleSaveItem = async (item: CountryContentItem) => {
    await saveCountryContentItem(item);
    setActionNotice(`Saved "${item.title}" successfully.`);
    setTimeout(() => setActionNotice(null), 3000);
    await loadCountryData();
  };

  const handleDeleteItem = async () => {
    if (!deleteModalItem) return;
    const title = deleteModalItem.title;
    await deleteCountryContentItem(deleteModalItem.id, country.code);
    setActionNotice(`Deleted "${title}" from catalogue.`);
    setTimeout(() => setActionNotice(null), 3000);
    await loadCountryData();
  };

  const handleApprovePending = async (id: string) => {
    await approveCountryItem(id, country.code);
    setActionNotice('Approved automated content record.');
    setTimeout(() => setActionNotice(null), 3000);
    await loadCountryData();
  };

  const handleRejectPending = async (id: string) => {
    await rejectCountryItem(id, country.code);
    setActionNotice('Rejected automated content record.');
    setTimeout(() => setActionNotice(null), 3000);
    await loadCountryData();
  };

  const handleTriggerSync = async () => {
    setIsSyncing(true);
    try {
      const token = firebaseUser ? await firebaseUser.getIdToken() : undefined;
      const res = await triggerCountrySourceSync(country.code, token);
      setActionNotice(res.message);
      setTimeout(() => setActionNotice(null), 4000);
      await loadCountryData();
    } finally {
      setIsSyncing(false);
    }
  };

  const handlePlayMedia = (title: string, streamUrl?: string) => {
    if (streamUrl) {
      setPlayingVideo({ title, url: streamUrl });
    }
  };

  return (
    <div className="min-h-screen bg-[#09090D] text-white">
      {/* Breadcrumb Navigation */}
      <div className="max-w-[1440px] 2xl:max-w-[1600px] mx-auto px-4 sm:px-6 md:px-12 pt-4 pb-2">
        <nav aria-label="Breadcrumb" className="flex items-center gap-2 text-xs text-[#B8B4BC]">
          <button onClick={onNavigateHome} className="hover:text-white transition-colors flex items-center gap-1">
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Home</span>
          </button>
          <ChevronRight className="w-3 h-3 text-white/30" />
          <span className="text-[#B8B4BC]">Worldwide Cinema</span>
          <ChevronRight className="w-3 h-3 text-white/30" />
          <span className="text-[#E50935] font-semibold">{country.name}</span>
        </nav>
      </div>

      {/* Hero Banner Section */}
      <div className="relative overflow-hidden border-b border-white/10">
        <div className="absolute inset-0 z-0">
          <img
            src={getOptimizedImageUrl(
              country.bannerUrl || 'https://images.unsplash.com/photo-1502602898657-3e91760cbb34?auto=format&fit=crop&w=1600&q=80',
              1600
            )}
            alt={`${country.name} Cinema Background`}
            className="w-full h-full object-cover opacity-25 filter blur-[1px]"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#09090D] via-[#09090D]/85 to-transparent" />
        </div>

        <div className="relative z-10 max-w-[1440px] 2xl:max-w-[1600px] mx-auto px-4 sm:px-6 md:px-12 py-8 md:py-14">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-6">
            <div className="space-y-3 max-w-3xl">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#E50935]/20 border border-[#E50935]/40 text-[#E50935] text-xs font-semibold">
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
                <span className="text-2xl sm:text-3xl font-normal text-white/60">
                  ({country.nativeName})
                </span>
              </h1>

              <p className="text-base sm:text-lg text-white/90 font-medium leading-relaxed">
                {country.tagline}
              </p>

              <p className="text-xs sm:text-sm text-[#B8B4BC] max-w-2xl leading-relaxed">
                {country.description}
              </p>

              {/* Cultural & Industry Metadata Tags */}
              <div className="pt-2 flex flex-wrap items-center gap-2.5 text-xs text-white/80">
                <div className="flex items-center gap-1.5 bg-white/5 border border-white/10 px-2.5 py-1 rounded-lg">
                  <span className="text-[#B8B4BC]">Language:</span>
                  <span className="font-semibold text-white">{country.primaryLanguage} ({country.primaryLanguageNative})</span>
                </div>

                {country.prominentDirectors && country.prominentDirectors.length > 0 && (
                  <div className="flex items-center gap-1.5 bg-white/5 border border-white/10 px-2.5 py-1 rounded-lg">
                    <span className="text-[#B8B4BC]">Key Directors:</span>
                    <span className="font-semibold text-white">{country.prominentDirectors.slice(0, 3).join(', ')}</span>
                  </div>
                )}

                {country.prominentCast && country.prominentCast.length > 0 && (
                  <div className="flex items-center gap-1.5 bg-white/5 border border-white/10 px-2.5 py-1 rounded-lg">
                    <span className="text-[#B8B4BC]">Key Stars:</span>
                    <span className="font-semibold text-white">{country.prominentCast.slice(0, 3).join(', ')}</span>
                  </div>
                )}
              </div>
            </div>

            {/* Quick Actions & Stats Card */}
            <div className="shrink-0 flex flex-col gap-3">
              <button
                onClick={() => updateCountry(country.code)}
                className="px-5 py-2.5 rounded-xl cine-btn-primary text-white font-bold text-xs flex items-center justify-center gap-2 transition-all shadow-lg shadow-[#E50935]/30"
              >
                <CountryFlag
                  code={country.code}
                  name={country.name}
                  className="w-5 h-3.5 rounded-[2px] shrink-0 overflow-hidden ring-1 ring-white/25"
                />
                <span>Personalize Homepage For {country.name}</span>
              </button>

              <div className="grid grid-cols-3 gap-2 bg-[#141017]/80 border border-white/10 p-3 rounded-xl text-center">
                <div>
                  <div className="text-base font-bold text-white">{trendingDramas.length}</div>
                  <div className="text-[10px] text-[#B8B4BC]">Dramas</div>
                </div>
                <div>
                  <div className="text-base font-bold text-white">{entertainmentNews.length}</div>
                  <div className="text-[10px] text-[#B8B4BC]">News Articles</div>
                </div>
                <div>
                  <div className="text-base font-bold text-white">{countryMovies.length}</div>
                  <div className="text-[10px] text-[#B8B4BC]">Cinema Films</div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Main Container */}
      <div className="max-w-[1440px] 2xl:max-w-[1600px] mx-auto px-4 sm:px-6 md:px-12 py-6 sm:py-8 space-y-6">
        {/* Action Notice */}
        {actionNotice && (
          <div className="p-3.5 rounded-2xl bg-emerald-600/15 border border-emerald-500/30 text-emerald-300 text-xs flex items-center justify-between animate-fadeIn">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-400" />
              <span>{actionNotice}</span>
            </div>
            <button onClick={() => setActionNotice(null)} className="p-1 text-emerald-300 hover:text-white">✕</button>
          </div>
        )}

        {/* INTEGRATED ADMIN CONTROLS (Rendered in-situ when isAdmin is true) */}
        {isAdmin && (
          <CountryAdminBar
            country={country}
            publishedCount={contentItems.length}
            pendingCount={pendingItems.length}
            sourcesCount={sources.length}
            topicsCount={topics.length}
            isSyncing={isSyncing}
            onOpenAddModal={() => {
              setEditingItem(null);
              setIsAddEditModalOpen(true);
            }}
            onOpenSourcesModal={() => setIsSourcesModalOpen(true)}
            onOpenTopicsModal={() => setIsTopicsModalOpen(true)}
            onOpenReviewQueue={() => setActiveTab('review')}
            onTriggerSync={handleTriggerSync}
          />
        )}

        {/* Dashboard Navigation Tabs */}
        <div className="flex items-center gap-2 overflow-x-auto scrollbar-none pb-2 border-b border-white/10">
          {[
            { id: 'overview', label: 'Overview', icon: Globe },
            { id: 'dramas', label: `Trending Dramas (${trendingDramas.length})`, icon: Tv },
            { id: 'news', label: `News & Live Updates (${entertainmentNews.length + liveNewsUpdates.length})`, icon: Radio },
            { id: 'topics', label: `Trending Topics (${topics.length})`, icon: Hash },
            { id: 'movies', label: `Movies (${countryMovies.length})`, icon: Film },
            { id: 'playlists', label: `Playlists (${dramaPlaylists.length})`, icon: Music },
            { id: 'episodes', label: `Episodes (${latestEpisodes.length})`, icon: Play },
            ...(isAdmin && pendingItems.length > 0
              ? [{ id: 'review', label: `Review Queue (${pendingItems.length})`, icon: Clock }]
              : [])
          ].map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id as CountrySectionTab)}
                className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-2 whitespace-nowrap transition-colors ${
                  active
                    ? 'cine-btn-primary text-white shadow-md shadow-[#E50935]/25'
                    : 'bg-white/5 text-[#B8B4BC] hover:text-white hover:bg-white/10'
                }`}
              >
                <Icon className="w-3.5 h-3.5 shrink-0" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        {/* TAB 1: OVERVIEW (Unified Highlights of All Country Modules) */}
        {activeTab === 'overview' && (
          <div className="space-y-10">
            {/* Live News Updates Ticker / Breaking Banner */}
            {liveNewsUpdates.length > 0 && (
              <div className="p-4 rounded-2xl bg-gradient-to-r from-red-950/40 via-black/60 to-purple-950/30 border border-red-500/30 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <span className="flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#E50935] text-white text-[10px] font-black uppercase tracking-wider animate-pulse shrink-0">
                    <Radio className="w-3 h-3" />
                    <span>Live Wire</span>
                  </span>
                  <div className="min-w-0">
                    <h3 className="text-xs sm:text-sm font-bold text-white truncate">
                      {liveNewsUpdates[0].title}
                    </h3>
                    <p className="text-[11px] text-[#B8B4BC] line-clamp-1">{liveNewsUpdates[0].description}</p>
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <span className="text-[10px] text-white/50">{liveNewsUpdates[0].sourceName}</span>
                  {isAdmin && (
                    <button
                      onClick={() => {
                        setEditingItem(liveNewsUpdates[0]);
                        setIsAddEditModalOpen(true);
                      }}
                      className="p-1 rounded bg-white/10 hover:bg-white/20 text-white text-xs"
                      title="Edit Live Update"
                    >
                      <Edit2 className="w-3 h-3" />
                    </button>
                  )}
                </div>
              </div>
            )}

            {/* Trending Dramas Section */}
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Flame className="w-4 h-4 text-[#E50935]" />
                  <h2 className="text-base sm:text-lg font-bold text-white">Trending Dramas &amp; Serials</h2>
                </div>
                <button
                  onClick={() => setActiveTab('dramas')}
                  className="text-xs text-[#E50935] hover:underline font-semibold"
                >
                  View All ({trendingDramas.length}) →
                </button>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-4">
                {trendingDramas.slice(0, 4).map((drama) => (
                  <div
                    key={drama.id}
                    className="group relative rounded-2xl overflow-hidden bg-[#141017] border border-white/10 hover:border-[#E50935]/60 transition-all flex flex-col"
                  >
                    <div className="relative aspect-[16/10] w-full overflow-hidden bg-neutral-900">
                      <img
                        src={drama.thumbnailUrl}
                        alt={drama.title}
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                        loading="lazy"
                      />
                      <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-transparent to-transparent" />
                      <div className="absolute top-2 right-2">
                        <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-black/70 backdrop-blur-md text-amber-400 border border-white/10 flex items-center gap-1">
                          <Star className="w-2.5 h-2.5 fill-current" />
                          <span>{drama.rating || '9.0'}</span>
                        </span>
                      </div>
                      {drama.streamUrl && (
                        <button
                          onClick={() => handlePlayMedia(drama.title, drama.streamUrl)}
                          className="absolute inset-0 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity bg-black/50"
                        >
                          <div className="w-10 h-10 rounded-full bg-[#E50935] text-white flex items-center justify-center shadow-lg">
                            <Play className="w-4 h-4 fill-white ml-0.5" />
                          </div>
                        </button>
                      )}
                    </div>

                    <div className="p-3 flex-1 flex flex-col justify-between">
                      <div>
                        <div className="flex items-center justify-between gap-1">
                          <h3 className="text-xs font-bold text-white group-hover:text-[#E50935] transition-colors truncate">
                            {drama.title}
                          </h3>
                        </div>
                        {drama.originalTitle && (
                          <p className="text-[11px] text-[#B8B4BC] truncate">{drama.originalTitle}</p>
                        )}
                        <p className="text-[11px] text-[#B8B4BC] line-clamp-2 mt-1">{drama.description}</p>
                      </div>

                      <div className="mt-2.5 pt-2 border-t border-white/5 flex items-center justify-between text-[10px] text-white/50">
                        <span>{drama.duration || drama.sourceName}</span>
                        {/* Admin-only In-Situ Edit & Delete */}
                        {isAdmin && (
                          <div className="flex items-center gap-1.5">
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                setEditingItem(drama);
                                setIsAddEditModalOpen(true);
                              }}
                              className="p-1 rounded hover:bg-white/10 text-white/70 hover:text-white"
                              title="Edit record"
                            >
                              <Edit2 className="w-3 h-3" />
                            </button>
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                setDeleteModalItem(drama);
                              }}
                              className="p-1 rounded hover:bg-white/10 text-red-400"
                              title="Delete record"
                            >
                              <Trash2 className="w-3 h-3" />
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Trending Topics & News Columns */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              {/* Left: Latest Entertainment News */}
              <div className="lg:col-span-8 space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Radio className="w-4 h-4 text-[#3B82F6]" />
                    <h2 className="text-base sm:text-lg font-bold text-white">Latest Entertainment News</h2>
                  </div>
                  <button
                    onClick={() => setActiveTab('news')}
                    className="text-xs text-[#3B82F6] hover:underline font-semibold"
                  >
                    View All ({entertainmentNews.length}) →
                  </button>
                </div>

                <div className="space-y-3">
                  {entertainmentNews.slice(0, 3).map((news) => (
                    <div
                      key={news.id}
                      className="p-3.5 rounded-2xl bg-[#141017] border border-white/10 hover:border-[#3B82F6]/50 transition-all flex flex-col sm:flex-row gap-3.5"
                    >
                      <img
                        src={news.thumbnailUrl}
                        alt={news.title}
                        className="w-full sm:w-36 aspect-video sm:aspect-square object-cover rounded-xl shrink-0"
                      />
                      <div className="flex-1 flex flex-col justify-between">
                        <div>
                          <div className="flex items-center gap-2 mb-1">
                            <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-[#3B82F6]/20 text-[#3B82F6]">
                              {news.sourceName || 'News Wire'}
                            </span>
                            <span className="text-[10px] text-[#B8B4BC]">
                              {new Date(news.publishedAt).toLocaleDateString()}
                            </span>
                          </div>
                          <h3 className="text-sm font-bold text-white hover:text-[#3B82F6] transition-colors leading-snug">
                            {news.title}
                          </h3>
                          <p className="text-xs text-[#B8B4BC] line-clamp-2 mt-1 leading-relaxed">
                            {news.description}
                          </p>
                        </div>

                        <div className="mt-2 flex items-center justify-between pt-2 border-t border-white/5 text-[11px]">
                          {news.sourceUrl && (
                            <a
                              href={news.sourceUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="text-[#3B82F6] hover:underline flex items-center gap-1 font-semibold"
                            >
                              <span>Read Full Story</span>
                              <ExternalLink className="w-3 h-3" />
                            </a>
                          )}
                          {isAdmin && (
                            <div className="flex items-center gap-2 ml-auto">
                              <button
                                onClick={() => {
                                  setEditingItem(news);
                                  setIsAddEditModalOpen(true);
                                }}
                                className="p-1 rounded hover:bg-white/10 text-white/70"
                                title="Edit"
                              >
                                <Edit2 className="w-3 h-3" />
                              </button>
                              <button
                                onClick={() => setDeleteModalItem(news)}
                                className="p-1 rounded hover:bg-white/10 text-red-400"
                                title="Delete"
                              >
                                <Trash2 className="w-3 h-3" />
                              </button>
                            </div>
                          )}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Right: Trending Topics Sidebar */}
              <div className="lg:col-span-4 space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Hash className="w-4 h-4 text-[#8B5CF6]" />
                    <h2 className="text-base sm:text-lg font-bold text-white">Trending in {country.name}</h2>
                  </div>
                  {isAdmin && (
                    <button
                      onClick={() => setIsTopicsModalOpen(true)}
                      className="text-xs text-[#8B5CF6] hover:underline font-semibold"
                    >
                      Manage
                    </button>
                  )}
                </div>

                <div className="p-4 rounded-2xl bg-[#141017] border border-white/10 divide-y divide-white/5 space-y-3">
                  {topics.slice(0, 5).map((topic, idx) => (
                    <div key={topic.id} className="pt-2 first:pt-0 flex items-center justify-between">
                      <div>
                        <span className="text-[10px] text-[#B8B4BC] block">{idx + 1} • {topic.category}</span>
                        <span className="text-xs font-bold text-white hover:text-[#8B5CF6] cursor-pointer transition-colors">
                          {topic.topic}
                        </span>
                        <span className="text-[10px] text-white/50 block mt-0.5">{topic.volume}</span>
                      </div>
                      <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-white/5 text-emerald-400">
                        {topic.trendDirection === 'up' ? '▲ Trending' : '— Active'}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* Drama Playlists & Latest Episodes Preview */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {/* Drama Playlists */}
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-bold text-white flex items-center gap-2">
                    <Music className="w-4 h-4 text-[#E50935]" />
                    <span>Curated Drama Playlists</span>
                  </h3>
                  <button onClick={() => setActiveTab('playlists')} className="text-xs text-[#E50935] hover:underline">
                    All Playlists →
                  </button>
                </div>

                <div className="space-y-2.5">
                  {dramaPlaylists.slice(0, 2).map((playlist) => (
                    <div
                      key={playlist.id}
                      onClick={() => handlePlayMedia(playlist.title, playlist.streamUrl)}
                      className="p-3 rounded-2xl bg-[#141017] border border-white/10 hover:border-[#E50935]/50 cursor-pointer flex items-center gap-3 transition-colors group"
                    >
                      <div className="relative w-20 aspect-video rounded-xl overflow-hidden shrink-0 bg-black">
                        <img src={playlist.thumbnailUrl} alt={playlist.title} className="w-full h-full object-cover" />
                        <div className="absolute inset-0 bg-black/40 flex items-center justify-center">
                          <Play className="w-4 h-4 fill-white" />
                        </div>
                      </div>
                      <div className="min-w-0 flex-1">
                        <h4 className="text-xs font-bold text-white truncate group-hover:text-[#E50935]">
                          {playlist.title}
                        </h4>
                        <p className="text-[11px] text-[#B8B4BC] line-clamp-1">{playlist.description}</p>
                        <span className="text-[10px] text-white/50 mt-1 block">
                          {playlist.playlistVideoCount || 24} Videos • {playlist.sourceName}
                        </span>
                      </div>
                      {isAdmin && (
                        <div className="flex items-center gap-1 shrink-0" onClick={(e) => e.stopPropagation()}>
                          <button
                            onClick={() => {
                              setEditingItem(playlist);
                              setIsAddEditModalOpen(true);
                            }}
                            className="p-1 rounded text-white/60 hover:text-white"
                          >
                            <Edit2 className="w-3 h-3" />
                          </button>
                          <button
                            onClick={() => setDeleteModalItem(playlist)}
                            className="p-1 rounded text-red-400"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>

              {/* Latest Released Episodes */}
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-bold text-white flex items-center gap-2">
                    <Play className="w-4 h-4 text-[#3B82F6]" />
                    <span>Latest Released Episodes</span>
                  </h3>
                  <button onClick={() => setActiveTab('episodes')} className="text-xs text-[#3B82F6] hover:underline">
                    All Episodes →
                  </button>
                </div>

                <div className="space-y-2.5">
                  {latestEpisodes.slice(0, 2).map((ep) => (
                    <div
                      key={ep.id}
                      onClick={() => handlePlayMedia(ep.title, ep.streamUrl)}
                      className="p-3 rounded-2xl bg-[#141017] border border-white/10 hover:border-[#3B82F6]/50 cursor-pointer flex items-center gap-3 transition-colors group"
                    >
                      <div className="relative w-20 aspect-video rounded-xl overflow-hidden shrink-0 bg-black">
                        <img src={ep.thumbnailUrl} alt={ep.title} className="w-full h-full object-cover" />
                        <div className="absolute inset-0 bg-black/40 flex items-center justify-center">
                          <Play className="w-4 h-4 fill-white" />
                        </div>
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5">
                          <span className="text-[10px] font-bold px-1.5 py-0.2 rounded bg-blue-500/20 text-blue-400">
                            Ep {ep.episodeNumber || 1}
                          </span>
                          <span className="text-[10px] text-white/60">{ep.duration}</span>
                        </div>
                        <h4 className="text-xs font-bold text-white truncate group-hover:text-[#3B82F6] mt-0.5">
                          {ep.title}
                        </h4>
                        <p className="text-[11px] text-[#B8B4BC] line-clamp-1">{ep.description}</p>
                      </div>
                      {isAdmin && (
                        <div className="flex items-center gap-1 shrink-0" onClick={(e) => e.stopPropagation()}>
                          <button
                            onClick={() => {
                              setEditingItem(ep);
                              setIsAddEditModalOpen(true);
                            }}
                            className="p-1 rounded text-white/60 hover:text-white"
                          >
                            <Edit2 className="w-3 h-3" />
                          </button>
                          <button
                            onClick={() => setDeleteModalItem(ep)}
                            className="p-1 rounded text-red-400"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* TAB 2: TRENDING DRAMAS */}
        {activeTab === 'dramas' && (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-lg font-bold text-white">All Trending Dramas &amp; Serials — {country.name}</h2>
                <p className="text-xs text-[#B8B4BC]">Top televised series and streaming hits in {country.name}</p>
              </div>
              {isAdmin && (
                <button
                  onClick={() => {
                    setEditingItem(null);
                    setIsAddEditModalOpen(true);
                  }}
                  className="px-3.5 py-1.5 rounded-xl cine-btn-primary text-white text-xs font-bold flex items-center gap-1.5"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add Drama</span>
                </button>
              )}
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 2xl:grid-cols-7 gap-4">
              {trendingDramas.map((drama) => (
                <div
                  key={drama.id}
                  className="group relative rounded-2xl overflow-hidden bg-[#141017] border border-white/10 hover:border-[#E50935]/60 transition-all flex flex-col"
                >
                  <div className="relative aspect-[2/3] w-full overflow-hidden bg-neutral-900">
                    <img
                      src={drama.thumbnailUrl}
                      alt={drama.title}
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                    />
                    <div className="absolute top-2 right-2">
                      <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-black/70 backdrop-blur-md text-amber-400 border border-white/10 flex items-center gap-1">
                        <Star className="w-2.5 h-2.5 fill-current" />
                        <span>{drama.rating || '9.0'}</span>
                      </span>
                    </div>
                    {drama.streamUrl && (
                      <button
                        onClick={() => handlePlayMedia(drama.title, drama.streamUrl)}
                        className="absolute inset-0 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity bg-black/50"
                      >
                        <div className="w-12 h-12 rounded-full bg-[#E50935] text-white flex items-center justify-center shadow-lg">
                          <Play className="w-5 h-5 fill-white ml-0.5" />
                        </div>
                      </button>
                    )}
                  </div>

                  <div className="p-3 flex-1 flex flex-col justify-between">
                    <div>
                      <h3 className="text-xs font-bold text-white group-hover:text-[#E50935] transition-colors truncate">
                        {drama.title}
                      </h3>
                      {drama.originalTitle && (
                        <p className="text-[11px] text-[#B8B4BC] truncate">{drama.originalTitle}</p>
                      )}
                      <p className="text-[11px] text-[#B8B4BC] line-clamp-2 mt-1">{drama.description}</p>
                    </div>

                    <div className="mt-2.5 pt-2 border-t border-white/5 flex items-center justify-between text-[10px] text-white/50">
                      <span>{drama.duration}</span>
                      {isAdmin && (
                        <div className="flex items-center gap-1.5">
                          <button
                            onClick={() => {
                              setEditingItem(drama);
                              setIsAddEditModalOpen(true);
                            }}
                            className="p-1 rounded text-white/70 hover:text-white"
                          >
                            <Edit2 className="w-3 h-3" />
                          </button>
                          <button
                            onClick={() => setDeleteModalItem(drama)}
                            className="p-1 rounded text-red-400"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* TAB 3: ENTERTAINMENT NEWS & LIVE UPDATES */}
        {activeTab === 'news' && (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-lg font-bold text-white">Entertainment News &amp; Live Updates — {country.name}</h2>
                <p className="text-xs text-[#B8B4BC]">Coverage from verified publications and live feeds</p>
              </div>
              {isAdmin && (
                <button
                  onClick={() => {
                    setEditingItem(null);
                    setIsAddEditModalOpen(true);
                  }}
                  className="px-3.5 py-1.5 rounded-xl cine-btn-primary text-white text-xs font-bold flex items-center gap-1.5"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add Article</span>
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {[...liveNewsUpdates, ...entertainmentNews].map((item) => (
                <div
                  key={item.id}
                  className="p-4 rounded-2xl bg-[#141017] border border-white/10 hover:border-[#3B82F6]/50 transition-all flex flex-col sm:flex-row gap-4"
                >
                  <img
                    src={item.thumbnailUrl}
                    alt={item.title}
                    className="w-full sm:w-40 aspect-video object-cover rounded-xl shrink-0"
                  />
                  <div className="flex-1 flex flex-col justify-between">
                    <div>
                      <div className="flex items-center gap-2 mb-1">
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-[#3B82F6]/20 text-[#3B82F6]">
                          {item.sourceName}
                        </span>
                        <span className="text-[10px] text-[#B8B4BC]">
                          {new Date(item.publishedAt).toLocaleDateString()}
                        </span>
                      </div>
                      <h3 className="text-sm font-bold text-white hover:text-[#3B82F6] transition-colors leading-snug">
                        {item.title}
                      </h3>
                      <p className="text-xs text-[#B8B4BC] line-clamp-2 mt-1 leading-relaxed">
                        {item.description}
                      </p>
                    </div>

                    <div className="mt-3 flex items-center justify-between pt-2 border-t border-white/5 text-[11px]">
                      {item.sourceUrl ? (
                        <a
                          href={item.sourceUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-[#3B82F6] hover:underline flex items-center gap-1 font-semibold"
                        >
                          <span>Read Source</span>
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      ) : <span />}

                      {isAdmin && (
                        <div className="flex items-center gap-2">
                          <button
                            onClick={() => {
                              setEditingItem(item);
                              setIsAddEditModalOpen(true);
                            }}
                            className="p-1 rounded text-white/70 hover:text-white"
                          >
                            <Edit2 className="w-3 h-3" />
                          </button>
                          <button
                            onClick={() => setDeleteModalItem(item)}
                            className="p-1 rounded text-red-400"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* TAB 4: TRENDING TOPICS */}
        {activeTab === 'topics' && (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-lg font-bold text-white">Trending Topics — {country.name}</h2>
                <p className="text-xs text-[#B8B4BC]">Hashtags and conversations dominating local social &amp; entertainment media</p>
              </div>
              {isAdmin && (
                <button
                  onClick={() => setIsTopicsModalOpen(true)}
                  className="px-3.5 py-1.5 rounded-xl cine-btn-primary text-white text-xs font-bold flex items-center gap-1.5"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Manage Topics</span>
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
              {topics.map((t, idx) => (
                <div
                  key={t.id}
                  className="p-4 rounded-2xl bg-[#141017] border border-white/10 hover:border-[#8B5CF6]/50 flex items-center justify-between transition-colors"
                >
                  <div>
                    <span className="text-[10px] text-[#B8B4BC] block">{idx + 1} • {t.category}</span>
                    <h3 className="text-sm font-bold text-white hover:text-[#8B5CF6] mt-0.5">{t.topic}</h3>
                    <span className="text-xs text-white/50">{t.volume}</span>
                  </div>
                  <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-white/5 text-emerald-400">
                    {t.trendDirection === 'up' ? '▲ Trending' : '— Active'}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* TAB 5: MOVIES & CINEMA CATALOG (Strictly Preserved Existing Catalog View) */}
        {activeTab === 'movies' && (
          <div className="space-y-6">
            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 border-b border-white/10 pb-4">
              <div className="flex items-center gap-2">
                <button
                  onClick={() => setActiveMovieTypeFilter('all')}
                  className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold transition-colors ${
                    activeMovieTypeFilter === 'all'
                      ? 'cine-btn-primary text-white shadow'
                      : 'bg-white/5 text-[#B8B4BC] hover:text-white hover:bg-white/10'
                  }`}
                >
                  All Films ({countryMovies.length})
                </button>
                <button
                  onClick={() => setActiveMovieTypeFilter('movie')}
                  className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-colors ${
                    activeMovieTypeFilter === 'movie'
                      ? 'cine-btn-primary text-white shadow'
                      : 'bg-white/5 text-[#B8B4BC] hover:text-white hover:bg-white/10'
                  }`}
                >
                  <Film className="w-3.5 h-3.5" />
                  <span>Feature Films</span>
                </button>
                <button
                  onClick={() => setActiveMovieTypeFilter('tv')}
                  className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-colors ${
                    activeMovieTypeFilter === 'tv'
                      ? 'cine-btn-primary text-white shadow'
                      : 'bg-white/5 text-[#B8B4BC] hover:text-white hover:bg-white/10'
                  }`}
                >
                  <Tv className="w-3.5 h-3.5" />
                  <span>TV &amp; Web Series</span>
                </button>
              </div>

              {/* Genre Filter Chips */}
              <div className="flex items-center gap-1.5 overflow-x-auto scrollbar-none max-w-full">
                <span className="text-xs text-white/50 mr-1 flex items-center gap-1">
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
                        : 'bg-white/5 text-[#B8B4BC] hover:text-white hover:bg-white/10'
                    }`}
                  >
                    {g}
                  </button>
                ))}
              </div>
            </div>

            {filteredMovies.length > 0 ? (
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 2xl:grid-cols-7 gap-4">
                {filteredMovies.map((item) => (
                  <div
                    key={item.id}
                    onClick={() => onSelectMovie(item)}
                    className="group relative cursor-pointer flex flex-col rounded-2xl overflow-hidden bg-[#141017] border border-white/5 hover:border-[#E50935]/50 transition-all duration-300"
                  >
                    <div className="relative aspect-[2/3] w-full overflow-hidden bg-neutral-800">
                      <img
                        src={getOptimizedImageUrl(item.posterUrl, 500)}
                        alt={`${item.title} poster`}
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                        loading="lazy"
                      />
                      <div className="absolute top-2 right-2">
                        <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-black/70 backdrop-blur-md text-amber-400 border border-white/10 flex items-center gap-1">
                          <Star className="w-2.5 h-2.5 fill-current" />
                          <span>{item.imdbRating?.toFixed(1) || '8.5'}</span>
                        </span>
                      </div>
                      <div className="absolute inset-0 bg-black/60 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
                        <div className="w-12 h-12 rounded-full bg-[#E50935] text-white flex items-center justify-center transform group-hover:scale-110 transition-transform">
                          <Play className="w-5 h-5 fill-current ml-0.5" />
                        </div>
                      </div>
                    </div>

                    <div className="p-3 flex-1 flex flex-col justify-between">
                      <div>
                        <h3 className="text-sm font-bold text-white group-hover:text-[#E50935] transition-colors truncate">
                          {item.title}
                        </h3>
                        {item.originalTitle && item.originalTitle !== item.title && (
                          <p className="text-xs text-[#B8B4BC] truncate">{item.originalTitle}</p>
                        )}
                        <div className="flex items-center gap-2 text-[11px] text-[#B8B4BC] mt-1">
                          <span>{item.releaseYear}</span>
                          <span>•</span>
                          <span>{item.duration}</span>
                        </div>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="py-16 text-center text-[#B8B4BC] bg-[#141017]/50 rounded-3xl border border-white/5 p-8">
                <span className="text-4xl mb-3 block">🎞️</span>
                <p className="text-base font-semibold text-white">No cinema titles match filters</p>
                <button
                  onClick={() => {
                    setActiveMovieTypeFilter('all');
                    setSelectedGenre('All');
                  }}
                  className="mt-4 px-4 py-2 rounded-xl bg-white/10 text-white text-xs font-semibold"
                >
                  Reset Filters
                </button>
              </div>
            )}
          </div>
        )}

        {/* TAB 6: DRAMA PLAYLISTS */}
        {activeTab === 'playlists' && (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-lg font-bold text-white">Curated Drama Playlists — {country.name}</h2>
                <p className="text-xs text-[#B8B4BC]">Complete serial playlists, official soundtracks, and special editions</p>
              </div>
              {isAdmin && (
                <button
                  onClick={() => {
                    setEditingItem(null);
                    setIsAddEditModalOpen(true);
                  }}
                  className="px-3.5 py-1.5 rounded-xl cine-btn-primary text-white text-xs font-bold flex items-center gap-1.5"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add Playlist</span>
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
              {dramaPlaylists.map((pl) => (
                <div
                  key={pl.id}
                  onClick={() => handlePlayMedia(pl.title, pl.streamUrl)}
                  className="group rounded-2xl overflow-hidden bg-[#141017] border border-white/10 hover:border-[#E50935]/60 cursor-pointer flex flex-col transition-all"
                >
                  <div className="relative aspect-video w-full overflow-hidden bg-neutral-900">
                    <img src={pl.thumbnailUrl} alt={pl.title} className="w-full h-full object-cover group-hover:scale-105 transition-transform" />
                    <div className="absolute inset-0 bg-black/40 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity">
                      <div className="w-12 h-12 rounded-full bg-[#E50935] text-white flex items-center justify-center">
                        <Play className="w-5 h-5 fill-white ml-0.5" />
                      </div>
                    </div>
                    <div className="absolute bottom-2 right-2 px-2 py-0.5 rounded bg-black/80 text-[10px] text-white font-mono">
                      {pl.playlistVideoCount || 30} Videos
                    </div>
                  </div>
                  <div className="p-3.5 flex-1 flex flex-col justify-between">
                    <div>
                      <h3 className="text-xs font-bold text-white group-hover:text-[#E50935] truncate">{pl.title}</h3>
                      <p className="text-[11px] text-[#B8B4BC] line-clamp-2 mt-1">{pl.description}</p>
                    </div>
                    <div className="mt-2 pt-2 border-t border-white/5 flex items-center justify-between text-[10px] text-white/50">
                      <span>{pl.sourceName}</span>
                      {isAdmin && (
                        <div className="flex items-center gap-1.5" onClick={(e) => e.stopPropagation()}>
                          <button
                            onClick={() => {
                              setEditingItem(pl);
                              setIsAddEditModalOpen(true);
                            }}
                            className="p-1 rounded text-white/70 hover:text-white"
                          >
                            <Edit2 className="w-3 h-3" />
                          </button>
                          <button onClick={() => setDeleteModalItem(pl)} className="p-1 rounded text-red-400">
                            <Trash2 className="w-3 h-3" />
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* TAB 7: LATEST EPISODES */}
        {activeTab === 'episodes' && (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-lg font-bold text-white">Latest Released Episodes — {country.name}</h2>
                <p className="text-xs text-[#B8B4BC]">Newly broadcast drama episodes and streaming updates</p>
              </div>
              {isAdmin && (
                <button
                  onClick={() => {
                    setEditingItem(null);
                    setIsAddEditModalOpen(true);
                  }}
                  className="px-3.5 py-1.5 rounded-xl cine-btn-primary text-white text-xs font-bold flex items-center gap-1.5"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add Episode</span>
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
              {latestEpisodes.map((ep) => (
                <div
                  key={ep.id}
                  onClick={() => handlePlayMedia(ep.title, ep.streamUrl)}
                  className="group rounded-2xl overflow-hidden bg-[#141017] border border-white/10 hover:border-[#3B82F6]/60 cursor-pointer flex flex-col transition-all"
                >
                  <div className="relative aspect-video w-full overflow-hidden bg-neutral-900">
                    <img src={ep.thumbnailUrl} alt={ep.title} className="w-full h-full object-cover group-hover:scale-105 transition-transform" />
                    <div className="absolute inset-0 bg-black/40 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity">
                      <div className="w-12 h-12 rounded-full bg-[#3B82F6] text-white flex items-center justify-center">
                        <Play className="w-5 h-5 fill-white ml-0.5" />
                      </div>
                    </div>
                    <div className="absolute top-2 left-2 px-2 py-0.5 rounded bg-[#3B82F6] text-[10px] text-white font-bold">
                      Ep {ep.episodeNumber || 1}
                    </div>
                    <div className="absolute bottom-2 right-2 px-2 py-0.5 rounded bg-black/80 text-[10px] text-white font-mono">
                      {ep.duration}
                    </div>
                  </div>
                  <div className="p-3.5 flex-1 flex flex-col justify-between">
                    <div>
                      <h3 className="text-xs font-bold text-white group-hover:text-[#3B82F6] truncate">{ep.title}</h3>
                      <p className="text-[11px] text-[#B8B4BC] line-clamp-2 mt-1">{ep.description}</p>
                    </div>
                    <div className="mt-2 pt-2 border-t border-white/5 flex items-center justify-between text-[10px] text-white/50">
                      <span>{ep.sourceName}</span>
                      {isAdmin && (
                        <div className="flex items-center gap-1.5" onClick={(e) => e.stopPropagation()}>
                          <button
                            onClick={() => {
                              setEditingItem(ep);
                              setIsAddEditModalOpen(true);
                            }}
                            className="p-1 rounded text-white/70 hover:text-white"
                          >
                            <Edit2 className="w-3 h-3" />
                          </button>
                          <button onClick={() => setDeleteModalItem(ep)} className="p-1 rounded text-red-400">
                            <Trash2 className="w-3 h-3" />
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* TAB 8: REVIEW QUEUE (Admin-Only Automated Ingestion Approvals) */}
        {isAdmin && activeTab === 'review' && (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-lg font-bold text-white">Automated Review Queue — {country.name}</h2>
                <p className="text-xs text-[#B8B4BC]">
                  Content retrieved automatically from configured RSS feeds &amp; APIs requiring approval before public display
                </p>
              </div>
              <button
                onClick={handleTriggerSync}
                disabled={isSyncing}
                className="px-3.5 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold flex items-center gap-1.5 transition-colors"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isSyncing ? 'animate-spin' : ''}`} />
                <span>{isSyncing ? 'Fetching...' : 'Fetch Feeds Now'}</span>
              </button>
            </div>

            {pendingItems.length > 0 ? (
              <div className="space-y-3">
                {pendingItems.map((p) => (
                  <div
                    key={p.id}
                    className="p-4 rounded-2xl bg-[#141017] border border-amber-500/30 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4"
                  >
                    <div className="flex items-center gap-3.5 min-w-0">
                      <img src={p.thumbnailUrl} alt={p.title} className="w-16 h-16 rounded-xl object-cover shrink-0" />
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 mb-0.5">
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-amber-500/20 text-amber-300 uppercase">
                            Pending Review
                          </span>
                          <span className="text-[10px] text-white/50">{p.sourceName}</span>
                          <span className="text-[10px] text-white/40">{new Date(p.publishedAt).toLocaleDateString()}</span>
                        </div>
                        <h4 className="text-xs font-bold text-white truncate">{p.title}</h4>
                        <p className="text-[11px] text-[#B8B4BC] line-clamp-1 mt-0.5">{p.description}</p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0 w-full sm:w-auto justify-end">
                      <button
                        onClick={() => handleRejectPending(p.id)}
                        className="px-3.5 py-1.5 rounded-xl bg-white/5 hover:bg-red-600/20 text-red-400 text-xs font-semibold border border-white/10 transition-colors"
                      >
                        Reject
                      </button>
                      <button
                        onClick={() => handleApprovePending(p.id)}
                        className="px-4 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition-colors"
                      >
                        Approve &amp; Publish
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="py-12 text-center text-[#B8B4BC] bg-[#141017]/60 rounded-3xl border border-white/10 p-6">
                <CheckCircle2 className="w-8 h-8 mx-auto text-emerald-400 mb-2" />
                <h3 className="text-sm font-bold text-white">Review Queue is Clear</h3>
                <p className="text-xs text-[#B8B4BC] mt-1">
                  All automatically ingested items for {country.name} have been processed.
                </p>
              </div>
            )}
          </div>
        )}

        {/* Other Worldwide Countries Grid */}
        <div className="mt-16 pt-10 border-t border-white/10 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-lg font-bold text-white flex items-center gap-2">
                <span>🌍</span>
                <span>Explore Other Countries</span>
              </h2>
              <p className="text-xs text-[#B8B4BC]">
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
                  className="p-3 rounded-xl bg-[#141017]/80 border border-white/5 hover:border-[#E50935]/40 hover:bg-white/5 transition-all text-left flex items-start gap-2.5 group"
                >
                  <CountryFlag
                    code={otherCountry.code}
                    name={otherCountry.name}
                    className="w-7 h-5 rounded-[3px] shrink-0 overflow-hidden ring-1 ring-white/20 mt-0.5"
                  />
                  <div className="overflow-hidden">
                    <div className="text-xs font-bold text-white group-hover:text-[#E50935] transition-colors truncate">
                      {otherCountry.name}
                    </div>
                    <div className="text-[10px] text-[#B8B4BC] truncate">
                      {otherCountry.primaryLanguage}
                    </div>
                  </div>
                </button>
              ))}
          </div>
        </div>
      </div>

      {/* Interactive Admin Modals */}
      <AddEditItemModal
        isOpen={isAddEditModalOpen}
        onClose={() => {
          setIsAddEditModalOpen(false);
          setEditingItem(null);
        }}
        onSave={handleSaveItem}
        country={country}
        initialItem={editingItem}
      />

      <DeleteConfirmModal
        isOpen={Boolean(deleteModalItem)}
        onClose={() => setDeleteModalItem(null)}
        onConfirm={handleDeleteItem}
        item={deleteModalItem}
        countryName={country.name}
      />

      <ManageSourcesModal
        isOpen={isSourcesModalOpen}
        onClose={() => setIsSourcesModalOpen(false)}
        country={country}
        sources={sources}
        onSaveSource={async (src) => {
          await saveCountrySource(src);
          await loadCountryData();
        }}
        onDeleteSource={async (id) => {
          await deleteCountrySource(id, country.code);
          await loadCountryData();
        }}
        onTriggerSync={handleTriggerSync}
      />

      <ManageTopicsModal
        isOpen={isTopicsModalOpen}
        onClose={() => setIsTopicsModalOpen(false)}
        country={country}
        topics={topics}
        onSaveTopic={async (top) => {
          await saveCountryTopic(top);
          await loadCountryData();
        }}
        onDeleteTopic={async (id) => {
          await deleteCountryTopic(id, country.code);
          await loadCountryData();
        }}
      />

      <PlayCountryVideoModal
        isOpen={Boolean(playingVideo)}
        onClose={() => setPlayingVideo(null)}
        title={playingVideo?.title || ''}
        url={playingVideo?.url}
        countryName={country.name}
      />
    </div>
  );
};
