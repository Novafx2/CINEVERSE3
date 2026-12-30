import React, { useMemo, useState, useEffect, useCallback } from 'react';
import {
  ArrowLeft, Tv, Play, Globe, Star,
  ChevronRight, Plus, Edit2, Trash2, Hash,
  RefreshCw, CheckCircle2, Clock, Flame, Radio
} from 'lucide-react';
import { MovieItem } from '../types/movie';
import { getAllCountries, getCountryBySlug } from '../data/worldwideCountries';
import { useCountryPreference } from '../utils/countryPreference';
import { getOptimizedImageUrl } from '../utils/seoImage';
import { CountryFlag } from './CountryFlag';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import {
  CountryContentItem,
  CountryTopicItem,
  CountryFeedSource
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
import { fetchTvChannels, fetchTvCountries } from '../services/tvChannelService';
import { triggerAutoPublishCountryContentNotificationIfEnabled } from '../services/pushNotificationService';
import { CountryAdminBar } from './country/CountryAdminBar';
import {
  AddEditItemModal,
  DeleteConfirmModal,
  ManageSourcesModal,
  ManageTopicsModal,
  PlayCountryVideoModal
} from './country/CountryContentModals';
import { CountryTvChannelsSection } from './world/CountryTvChannelsSection';

interface CountryLandingPageProps {
  countrySlug: string;
  movies: MovieItem[];
  onSelectMovie?: (movie: MovieItem) => void;
  onNavigateHome: () => void;
  onNavigateToCountry: (slug: string) => void;
  onNavigateToWorldCinema?: () => void;
  onOpenAdminCountryTv?: () => void;
}

type CountrySectionTab =
  | 'overview'
  | 'dramas'
  | 'channels'
  | 'topics'
  | 'review';

export const CountryLandingPage: React.FC<CountryLandingPageProps> = ({
  countrySlug,
  movies: _movies,
  onSelectMovie: _onSelectMovie,
  onNavigateHome,
  onNavigateToCountry,
  onNavigateToWorldCinema,
  onOpenAdminCountryTv
}) => {
  const country = useMemo(() => getCountryBySlug(countrySlug), [countrySlug]);
  const { updateCountry } = useCountryPreference();
  const { isAdmin, firebaseUser } = useAuth();
  const { theme } = useTheme();
  const isLight = theme === 'light';

  // Active section tab
  const [activeTab, setActiveTab] = useState<CountrySectionTab>('overview');

  // Country-specific content state
  const [contentItems, setContentItems] = useState<CountryContentItem[]>([]);
  const [pendingItems, setPendingItems] = useState<CountryContentItem[]>([]);
  const [topics, setTopics] = useState<CountryTopicItem[]>([]);
  const [sources, setSources] = useState<CountryFeedSource[]>([]);
  const [countryTvChannelsCount, setCountryTvChannelsCount] = useState<number>(0);
  const [, setLoadingContent] = useState(true);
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

  // Strict country isolation data loader
  const loadCountryData = useCallback(async () => {
    if (!country) return;
    setLoadingContent(true);
    const code = country.code.toUpperCase();
    try {
      const [items, pendings, topList, srcList, tvCountriesList, tvChannelsList] = await Promise.all([
        getCountryContentItems(code, undefined, false),
        isAdmin ? getCountryPendingItems(code) : Promise.resolve([]),
        getCountryTopics(code),
        isAdmin ? getCountrySources(code) : Promise.resolve([]),
        fetchTvCountries(false).catch(() => []),
        fetchTvChannels(false).catch(() => [])
      ]);
      setContentItems(items);
      setPendingItems(pendings);
      setTopics(topList);
      setSources(srcList);

      const matchedCountry = tvCountriesList.find(
        (c) =>
          c.slug.toLowerCase() === country.slug.toLowerCase() ||
          c.countryCode?.toUpperCase() === code ||
          c.name.toLowerCase() === country.name.toLowerCase()
      );
      if (matchedCountry) {
        setCountryTvChannelsCount(
          tvChannelsList.filter((ch) => ch.countryId === matchedCountry.id).length
        );
      } else {
        setCountryTvChannelsCount(0);
      }
    } catch (e) {
      console.error('Error loading country entertainment data:', e);
    } finally {
      setLoadingContent(false);
    }
  }, [country, isAdmin]);

  useEffect(() => {
    void loadCountryData();
  }, [loadCountryData]);

  // Derived content by categories
  const trendingDramas = useMemo(
    () => contentItems.filter((i) => i.category === 'drama'),
    [contentItems]
  );
  const liveNewsUpdates = useMemo(
    () => contentItems.filter((i) => i.category === 'live_news'),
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
    const isNewPublish = !editingItem && item.status === 'published';
    await saveCountryContentItem(item);
    if (isNewPublish) {
      void triggerAutoPublishCountryContentNotificationIfEnabled(item, country.slug, country.name);
    }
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
    const approvedItem = pendingItems.find((p) => p.id === id);
    await approveCountryItem(id, country.code);
    if (approvedItem) {
      void triggerAutoPublishCountryContentNotificationIfEnabled(
        { ...approvedItem, status: 'published' },
        country.slug,
        country.name
      );
    }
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
    <div
      className={`min-h-screen transition-colors duration-300 ${
        isLight ? 'bg-transparent text-[#111216]' : 'bg-[#09090D] text-white'
      }`}
    >
      {/* Breadcrumb Navigation */}
      <div className="max-w-[1440px] 2xl:max-w-[1600px] mx-auto px-4 sm:px-6 md:px-12 pt-4 pb-2">
        <nav
          aria-label="Breadcrumb"
          className={`flex items-center gap-2 text-xs ${isLight ? 'text-[#565B68]' : 'text-[#B8B4BC]'}`}
        >
          <a
            href="/"
            onClick={(e) => {
              if (!e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey && e.button === 0) {
                e.preventDefault();
                onNavigateHome();
              }
            }}
            className={`transition-colors flex items-center gap-1 ${
              isLight ? 'hover:text-[#111216]' : 'hover:text-white'
            }`}
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Home</span>
          </a>
          <ChevronRight className={`w-3 h-3 ${isLight ? 'text-slate-400' : 'text-white/30'}`} />
          <span className={isLight ? 'text-[#565B68]' : 'text-[#B8B4BC]'}>Worldwide Cinema</span>
          <ChevronRight className={`w-3 h-3 ${isLight ? 'text-slate-400' : 'text-white/30'}`} />
          <span className={`font-semibold ${isLight ? 'text-[#6D28D9]' : 'text-[#A78BFA]'}`}>
            {country.name}
          </span>
        </nav>
      </div>

      {/* Hero Banner Section */}
      <div
        className={`relative overflow-hidden border-b ${
          isLight ? 'border-[#7C3AED]/15' : 'border-white/10'
        }`}
      >
        <div className="absolute inset-0 z-0">
          <img
            src={getOptimizedImageUrl(
              country.bannerUrl || 'https://images.unsplash.com/photo-1502602898657-3e91760cbb34?auto=format&fit=crop&w=1600&q=80',
              1600
            )}
            alt={`${country.name} Cinema Background`}
            className={`w-full h-full object-cover filter blur-[1px] ${
              isLight ? 'opacity-20' : 'opacity-25'
            }`}
          />
          <div
            className={`absolute inset-0 bg-gradient-to-t ${
              isLight
                ? 'from-[#FAF8FF] via-[#FAF8FF]/92 to-[#F3EEFC]/80'
                : 'from-[#09090D] via-[#09090D]/85 to-transparent'
            }`}
          />
        </div>

        <div className="relative z-10 max-w-[1440px] 2xl:max-w-[1600px] mx-auto px-4 sm:px-6 md:px-12 py-8 md:py-14">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-6">
            <div className="space-y-3 max-w-3xl">
              <div
                className={`inline-flex items-center gap-2 px-3 py-1 rounded-full border text-xs font-semibold ${
                  isLight
                    ? 'bg-[#EDE9FE] border-[#7C3AED]/30 text-[#5B21B6]'
                    : 'bg-[#7C3AED]/20 border-[#8B5CF6]/40 text-[#C4B5FD]'
                }`}
              >
                <CountryFlag
                  code={country.code}
                  name={country.name}
                  className="w-5 h-3.5 rounded-[2px] shrink-0 overflow-hidden ring-1 ring-white/25"
                />
                <span>{country.filmIndustry}</span>
                <span className={isLight ? 'text-[#7C3AED]/50' : 'text-white/40'}>•</span>
                <span>{country.region}</span>
              </div>

              <h1
                className={`text-3xl sm:text-4xl md:text-5xl font-black tracking-tight flex items-center gap-3 ${
                  isLight ? 'text-[#111216]' : 'text-white'
                }`}
              >
                <span>{country.name}</span>
                <span
                  className={`text-2xl sm:text-3xl font-normal ${
                    isLight ? 'text-[#565B68]' : 'text-white/60'
                  }`}
                >
                  ({country.nativeName})
                </span>
              </h1>

              <p
                className={`text-base sm:text-lg font-medium leading-relaxed ${
                  isLight ? 'text-[#252832]' : 'text-white/90'
                }`}
              >
                {country.tagline}
              </p>

              <p
                className={`text-xs sm:text-sm max-w-2xl leading-relaxed ${
                  isLight ? 'text-[#565B68]' : 'text-[#B8B4BC]'
                }`}
              >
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
                className="px-5 py-2.5 rounded-xl cine-btn-primary text-white font-bold text-xs flex items-center justify-center gap-2 transition-all shadow-lg shadow-[#7C3AED]/30"
              >
                <CountryFlag
                  code={country.code}
                  name={country.name}
                  className="w-5 h-3.5 rounded-[2px] shrink-0 overflow-hidden ring-1 ring-white/25"
                />
                <span>Personalize Homepage For {country.name}</span>
              </button>

              <div
                className={`grid grid-cols-3 gap-2 border p-3 rounded-xl text-center ${
                  isLight
                    ? 'bg-white border-[#7C3AED]/20 shadow-sm'
                    : 'bg-[#141017]/80 border-white/10'
                }`}
              >
                <div>
                  <div className={`text-base font-bold tabular-nums ${isLight ? 'text-[#111216]' : 'text-white'}`}>
                    {trendingDramas.length}
                  </div>
                  <div className={`text-[10px] ${isLight ? 'text-[#565B68]' : 'text-[#B8B4BC]'}`}>Dramas</div>
                </div>
                <div>
                  <div className={`text-base font-bold tabular-nums ${isLight ? 'text-[#6D28D9]' : 'text-sky-400'}`}>
                    {countryTvChannelsCount}
                  </div>
                  <div className={`text-[10px] ${isLight ? 'text-[#565B68]' : 'text-[#B8B4BC]'}`}>TV Channels</div>
                </div>
                <div>
                  <div className={`text-base font-bold tabular-nums ${isLight ? 'text-[#111216]' : 'text-white'}`}>
                    {topics.length}
                  </div>
                  <div className={`text-[10px] ${isLight ? 'text-[#565B68]' : 'text-[#B8B4BC]'}`}>Topics</div>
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
        <div
          className={`flex items-center gap-2 overflow-x-auto scrollbar-none pb-2 border-b ${
            isLight ? 'border-[#7C3AED]/15' : 'border-white/10'
          }`}
        >
          {[
            { id: 'overview', label: 'Overview', icon: Globe },
            { id: 'channels', label: `Country TV Channels (${countryTvChannelsCount})`, icon: Radio },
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
                    ? 'cine-btn-primary text-white shadow-md shadow-[#7C3AED]/25'
                    : isLight
                      ? 'bg-[#F5F2FF] text-[#4B505C] hover:text-[#111216] hover:bg-[#EDE9FE]'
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
              <div className="p-4 rounded-2xl bg-gradient-to-r from-[#2E1065]/45 via-[#0F0C1A]/75 to-purple-950/30 border border-[#8B5CF6]/35 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <span className="flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#7C3AED] text-white text-[10px] font-black uppercase tracking-wider animate-pulse shrink-0">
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

            {/* Country TV Channels Showcase */}
            <div className="space-y-3">
              <CountryTvChannelsSection
                mode="country"
                compactPreview
                countrySlug={country.slug}
                countryCode={country.code}
                countryName={country.name}
                onViewAllCountryChannels={() => setActiveTab('channels')}
                onNavigateToWorldCinema={onNavigateToWorldCinema}
                onOpenAdminCountryTv={onOpenAdminCountryTv}
                onLoadedChannelCount={setCountryTvChannelsCount}
              />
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
                  className="group relative rounded-2xl overflow-hidden bg-[#141017] border border-white/10 hover:border-[#8B5CF6]/60 transition-all flex flex-col"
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
                        <div className="w-12 h-12 rounded-full bg-[#7C3AED] text-white flex items-center justify-center shadow-lg">
                          <Play className="w-5 h-5 fill-white ml-0.5" />
                        </div>
                      </button>
                    )}
                  </div>

                  <div className="p-3 flex-1 flex flex-col justify-between">
                    <div>
                      <h3 className="text-xs font-bold text-white group-hover:text-[#A78BFA] transition-colors truncate">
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

        {/* TAB 3: COUNTRY TV CHANNELS */}
        {activeTab === 'channels' && (
          <CountryTvChannelsSection
            mode="country"
            countrySlug={country.slug}
            countryCode={country.code}
            countryName={country.name}
            onNavigateToWorldCinema={onNavigateToWorldCinema}
            onOpenAdminCountryTv={onOpenAdminCountryTv}
            onLoadedChannelCount={setCountryTvChannelsCount}
          />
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
        <div
          className={`mt-16 pt-10 border-t space-y-4 ${
            isLight ? 'border-[#7C3AED]/15' : 'border-white/10'
          }`}
        >
          <div className="flex items-center justify-between">
            <div>
              <h2
                className={`text-lg font-bold flex items-center gap-2 ${
                  isLight ? 'text-[#111216]' : 'text-white'
                }`}
              >
                <span>🌍</span>
                <span>Explore Other Countries</span>
              </h2>
              <p className={`text-xs ${isLight ? 'text-[#565B68]' : 'text-[#B8B4BC]'}`}>
                Discover world cinema across 20+ countries and cultural film industries
              </p>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-3">
            {getAllCountries()
              .filter((c) => c.code !== country.code)
              .slice(0, 12)
              .map((otherCountry) => (
                <a
                  key={otherCountry.code}
                  href={`/country/${otherCountry.slug}`}
                  onClick={(e) => {
                    if (!e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey && e.button === 0) {
                      e.preventDefault();
                      onNavigateToCountry(otherCountry.slug);
                    }
                  }}
                  className={`p-3 rounded-xl border transition-all text-left flex items-start gap-2.5 group ${
                    isLight
                      ? 'bg-white border-[#7C3AED]/15 hover:border-[#7C3AED]/55 hover:bg-[#FAF8FF] shadow-sm'
                      : 'bg-[#141017]/80 border-white/5 hover:border-[#8B5CF6]/45 hover:bg-white/5'
                  }`}
                >
                  <CountryFlag
                    code={otherCountry.code}
                    name={otherCountry.name}
                    className="w-7 h-5 rounded-[3px] shrink-0 overflow-hidden ring-1 ring-white/20 mt-0.5"
                  />
                  <div className="overflow-hidden">
                    <div
                      className={`text-xs font-bold transition-colors truncate ${
                        isLight
                          ? 'text-[#111216] group-hover:text-[#6D28D9]'
                          : 'text-white group-hover:text-[#A78BFA]'
                      }`}
                    >
                      {otherCountry.name}
                    </div>
                    <div className={`text-[10px] truncate ${isLight ? 'text-[#565B68]' : 'text-[#B8B4BC]'}`}>
                      {otherCountry.primaryLanguage}
                    </div>
                  </div>
                </a>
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
