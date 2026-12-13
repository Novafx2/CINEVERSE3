import React, { useEffect, useState } from 'react';
import {
  LayoutDashboard,
  Film,
  Sparkles,
  TrendingUp,
  HardDrive,
  Users,
  Settings,
  ArrowLeft,
  LogOut,
  ShieldCheck,
  AlertOctagon,
  Menu,
  X,
  CheckCircle2,
  Tv,
  Layers,
  Plus,
  LayoutGrid,
  Video,
  Globe,
  Compass,
  Radio,
  Image as ImageIcon
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useFirestoreData } from '../../hooks/useFirestoreData';
import { MovieItem } from '../../types/movie';
import { AdminOverview, isWebSeriesItem } from './AdminOverview';
import { AdminMovies } from './AdminMovies';
import { AdminSeries } from './AdminSeries';
import { AdminCardManagement } from './AdminCardManagement';
import { AdminHeroBanners } from './AdminHeroBanners';
import { AdminCategories } from './AdminCategories';
import { AdminUsers } from './AdminUsers';
import { AdminMedia } from './AdminMedia';
import { AdminSettings } from './AdminSettings';
import { AdminStreaming } from './AdminStreaming';
import { AdminWorldwideCatalogue } from './AdminWorldwideCatalogue';
import { AdminCountryTvChannels } from './AdminCountryTvChannels';
import { AdminAiAssistant, AiAssistantSubTab } from './AdminAiAssistant';
import { AdminSeoGrowth } from './AdminSeoGrowth';
import { AssistantFormDraft, logAdminActivity } from '../../services/aiAssistantClient';
import { MovieDetailsModal } from '../MovieDetailsModal';
import { VideoPlayerModal } from '../VideoPlayerModal';

export type AdminSectionId =
  | 'dashboard'
  | 'content'
  | 'ai-assistant'
  | 'seo'
  | 'media'
  | 'users'
  | 'settings';

export type ContentSubTabId =
  | 'movies'
  | 'tv'
  | 'web'
  | 'add-new'
  | 'hero-banners'
  | 'cards'
  | 'categories'
  | 'streaming'
  | 'worldwide'
  | 'country-tv';

interface AdminDashboardProps {
  onExitAdmin: () => void;
  initialTab?: AdminSectionId;
  initialContentSubTab?: ContentSubTabId;
  onOpenWorldCinema?: () => void;
}

export const AdminDashboard: React.FC<AdminDashboardProps> = ({
  onExitAdmin,
  initialTab,
  initialContentSubTab,
  onOpenWorldCinema
}) => {
  const { user, isAdmin, openAuthModal, signOut } = useAuth();
  const { movies, isLoading: moviesLoading, saveMovie, removeMovie, seedInitialData, reloadMovies } = useFirestoreData();

  const [activeTab, setActiveTab] = useState<AdminSectionId>(initialTab || 'dashboard');
  const [contentSubTab, setContentSubTab] = useState<ContentSubTabId>(initialContentSubTab || 'movies');
  const [aiSubTab, setAiSubTab] = useState<AiAssistantSubTab>('details');

  useEffect(() => {
    if (initialTab) {
      setActiveTab(initialTab);
    }
    if (initialContentSubTab) {
      setContentSubTab(initialContentSubTab);
    }
  }, [initialTab, initialContentSubTab]);

  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [isSeeding, setIsSeeding] = useState(false);
  const [seedNotice, setSeedNotice] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const [streamingTargetId, setStreamingTargetId] = useState<string | null>(null);
  const [editTargetId, setEditTargetId] = useState<string | null>(null);
  const [assistantDraft, setAssistantDraft] = useState<AssistantFormDraft | null>(null);
  const [openCreateMovie, setOpenCreateMovie] = useState(false);
  const [openCreateSeries, setOpenCreateSeries] = useState(false);

  const [previewMovie, setPreviewMovie] = useState<MovieItem | null>(null);
  const [playingMovieState, setPlayingMovieState] = useState<{
    movie: MovieItem;
    seasonIdx?: number;
    episodeIdx?: number;
  } | null>(null);

  const handleSeed = async () => {
    setIsSeeding(true);
    setSeedNotice(null);
    try {
      await seedInitialData();
      setSeedNotice({
        type: 'success',
        text: 'Firestore populated with initial CINEVERSE movie and TV series records.'
      });
    } catch (e: any) {
      setSeedNotice({
        type: 'error',
        text: `Seed error: ${e.message || 'Permission denied'}`
      });
    } finally {
      setIsSeeding(false);
    }
  };

  const handleOpenStreaming = (movieId: string) => {
    setStreamingTargetId(movieId);
    setActiveTab('content');
    setContentSubTab('streaming');
  };

  const handleNavigateFromDashboard = (
    tab: string,
    options?: {
      contentSubTab?: string;
      openCreate?: boolean;
      aiSubTab?: AiAssistantSubTab;
    }
  ) => {
    setActiveTab(tab as AdminSectionId);
    if (options?.contentSubTab) {
      setContentSubTab(options.contentSubTab as ContentSubTabId);
    }
    if (options?.aiSubTab) {
      setAiSubTab(options.aiSubTab);
    }
    if (options?.openCreate) {
      if (options.contentSubTab === 'tv' || options.contentSubTab === 'web') {
        setOpenCreateSeries(true);
      } else {
        setOpenCreateMovie(true);
      }
    }
  };

  const handleApplyAssistantDraft = (draft: AssistantFormDraft) => {
    setAssistantDraft(draft);
    setActiveTab('content');
    if (draft.targetType === 'web_series') {
      setContentSubTab('web');
    } else if (draft.targetType === 'tv') {
      setContentSubTab('tv');
    } else {
      setContentSubTab('movies');
    }
  };

  const handleEditContentItem = (item: MovieItem) => {
    setEditTargetId(item.id);
    setActiveTab('content');
    if (item.type === 'movie') {
      setContentSubTab('movies');
    } else if (isWebSeriesItem(item)) {
      setContentSubTab('web');
    } else {
      setContentSubTab('tv');
    }
  };

  const handleSavePosterToExistingMovie = async (movieId: string, posterUrl: string) => {
    const target = movies.find((m) => m.id === movieId);
    if (!target) {
      throw new Error('Selected movie or series was not found in the catalog.');
    }
    await saveMovie({
      ...target,
      posterUrl,
      backdropUrl: target.backdropUrl || posterUrl
    });
    await logAdminActivity({
      action: 'update_poster_ai',
      category: 'content',
      targetId: target.id,
      summary: `Updated poster for "${target.title}" from AI Poster Generator`
    });
  };

  // Guard against non-admin visitors
  if (!isAdmin) {
    return (
      <div className="min-h-screen bg-[#09090D] flex items-center justify-center p-6 text-center">
        <div className="max-w-md w-full bg-[#141017] border border-white/10 rounded-3xl p-8 flex flex-col items-center gap-6 shadow-2xl">
          <div className="w-16 h-16 rounded-2xl bg-[#E50935]/15 text-[#E50935] flex items-center justify-center">
            <AlertOctagon className="w-8 h-8" />
          </div>
          <div>
            <h2 className="text-2xl font-extrabold text-white">Access Restricted</h2>
            <p className="text-xs text-[#B8B4BC] mt-2 leading-relaxed">
              This area is restricted to authorized CINEVERSE Administrators. Access requires an authenticated session with verified admin privileges.
            </p>
          </div>

          <div className="flex flex-col sm:flex-row items-center gap-3 w-full">
            <button
              onClick={onExitAdmin}
              className="w-full min-h-[44px] py-3 rounded-xl bg-white/5 hover:bg-white/10 text-white font-semibold text-xs border border-white/10 transition-colors"
            >
              Return to Streaming
            </button>
            <button
              onClick={openAuthModal}
              className="w-full min-h-[44px] py-3 rounded-xl cine-btn-primary text-white font-bold text-xs transition-all"
            >
              Sign In with Admin Account
            </button>
          </div>
        </div>
      </div>
    );
  }

  // Exact 7-item professional Admin Panel navigation sequence
  const navItems: ReadonlyArray<{ id: AdminSectionId; label: string; icon: React.ComponentType<{ className?: string }> }> = [
    { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { id: 'content', label: 'Content Management', icon: Film },
    { id: 'ai-assistant', label: 'AI Movie Assistant', icon: Sparkles },
    { id: 'seo', label: 'SEO & Website Growth', icon: TrendingUp },
    { id: 'media', label: 'Media Library', icon: HardDrive },
    { id: 'users', label: 'Users & Activity', icon: Users },
    { id: 'settings', label: 'Settings', icon: Settings }
  ];

  const contentSubTabs: ReadonlyArray<{
    id: ContentSubTabId;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
  }> = [
    { id: 'movies', label: 'All Movies', icon: Film },
    { id: 'tv', label: 'TV Series', icon: Tv },
    { id: 'web', label: 'Web Series', icon: Layers },
    { id: 'add-new', label: 'Add New Content', icon: Plus },
    { id: 'hero-banners', label: 'Hero Banners', icon: ImageIcon },
    { id: 'cards', label: 'Card Manager', icon: LayoutGrid },
    { id: 'categories', label: 'Categories', icon: Compass },
    { id: 'streaming', label: 'Streaming & TeraBox', icon: Video },
    { id: 'worldwide', label: 'Worldwide Cinema', icon: Globe },
    { id: 'country-tv', label: 'Country TV Channels', icon: Radio }
  ];

  return (
    <div className="min-h-screen bg-[#09090D] text-white flex flex-col md:flex-row">
      {/* Mobile Sticky Top Header */}
      <div className="md:hidden sticky top-0 z-40 flex items-center justify-between px-4 py-3 bg-[#141017]/95 backdrop-blur-xl border-b border-white/10">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-xl bg-gradient-to-tr from-[#E50935] to-[#C8102E] flex items-center justify-center shadow-md shadow-[#E50935]/30 shrink-0">
            <ShieldCheck className="w-4 h-4 text-white" />
          </div>
          <div className="flex flex-col">
            <span className="font-extrabold text-white text-xs tracking-wider">CINEVERSE CMS</span>
            <span className="text-[10px] text-[#F04478] font-semibold">
              {navItems.find((n) => n.id === activeTab)?.label || 'Admin'}
            </span>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={onExitAdmin}
            title="Exit to Site"
            className="min-h-[40px] px-2.5 py-1.5 rounded-xl bg-white/5 hover:bg-white/10 text-[#B8B4BC] hover:text-white text-[11px] font-semibold border border-white/10 flex items-center gap-1.5"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span className="hidden xs:inline">Exit</span>
          </button>
          <button
            onClick={() => setSidebarOpen(!sidebarOpen)}
            aria-label="Toggle navigation drawer"
            className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl bg-white/5 hover:bg-white/10 text-white border border-white/10"
          >
            {sidebarOpen ? <X className="w-5 h-5 text-[#E50935]" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {/* Mobile Drawer Backdrop Overlay */}
      {sidebarOpen && (
        <div
          onClick={() => setSidebarOpen(false)}
          className="fixed inset-0 z-40 bg-black/80 backdrop-blur-sm md:hidden animate-in fade-in duration-200"
        />
      )}

      {/* Mobile Slide-Out Navigation Drawer */}
      <aside
        className={`fixed inset-y-0 left-0 z-50 w-72 max-w-[85vw] bg-[#141017] border-r border-white/10 p-5 flex flex-col justify-between shadow-2xl transition-transform duration-300 ease-out md:hidden ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="flex flex-col gap-5 overflow-y-auto">
          <div className="flex items-center justify-between pb-3 border-b border-white/10">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-gradient-to-tr from-[#E50935] to-[#C8102E] flex items-center justify-center shadow-lg shadow-[#E50935]/30">
                <ShieldCheck className="w-5 h-5 text-white" />
              </div>
              <div>
                <div className="font-extrabold text-white tracking-wider text-sm">CINEVERSE</div>
                <div className="text-[10px] text-[#F04478] font-mono tracking-widest uppercase">Admin Panel</div>
              </div>
            </div>

            <button
              onClick={() => setSidebarOpen(false)}
              className="p-2 rounded-xl bg-white/5 hover:bg-white/10 text-[#B8B4BC] hover:text-white"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <nav className="flex flex-col gap-1.5">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() => {
                    setActiveTab(item.id);
                    setSidebarOpen(false);
                  }}
                  className={`w-full min-h-[46px] flex items-center gap-3 px-4 py-3 rounded-xl text-xs font-semibold transition-all ${
                    active ? 'cine-btn-primary text-white' : 'text-[#B8B4BC] hover:text-white hover:bg-white/5'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>
        </div>

        <div className="flex flex-col gap-3 pt-4 border-t border-white/10 mt-auto">
          <button
            onClick={onExitAdmin}
            className="w-full min-h-[44px] flex items-center justify-center gap-2 px-3.5 py-2.5 rounded-xl bg-white/5 hover:bg-[#E50935]/15 text-white text-xs font-semibold border border-white/10 transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Return to Site</span>
          </button>

          <div className="p-3 rounded-2xl bg-white/5 flex items-center justify-between">
            <div className="flex items-center gap-2.5 truncate">
              <img
                src={user?.avatar || 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150'}
                alt={user?.name || 'Admin'}
                className="w-8 h-8 rounded-lg object-cover border border-white/10"
                referrerPolicy="no-referrer"
              />
              <div className="truncate text-left">
                <div className="text-xs font-bold text-white truncate">{user?.name}</div>
                <div className="text-[10px] text-emerald-400 font-mono">Verified Admin</div>
              </div>
            </div>
            <button
              onClick={signOut}
              title="Sign Out"
              className="p-2 rounded-lg text-[#B8B4BC] hover:text-[#E50935] hover:bg-white/10"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      </aside>

      {/* Desktop Left Sidebar (Exact 7-Item Sequence) */}
      <aside className="hidden md:flex md:w-60 lg:w-64 xl:w-72 shrink-0 bg-[#141017] border-r border-white/10 p-4 lg:p-5 flex-col justify-between sticky top-0 h-screen overflow-y-auto">
        <div className="flex flex-col gap-6">
          <div className="flex items-center gap-2.5 px-1">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-tr from-[#E50935] to-[#C8102E] flex items-center justify-center shadow-lg shadow-[#E50935]/30">
              <ShieldCheck className="w-5 h-5 text-white" />
            </div>
            <div>
              <div className="font-extrabold text-white tracking-wider text-sm">CINEVERSE</div>
              <div className="text-[10px] text-[#F04478] font-mono tracking-widest uppercase">Admin Panel</div>
            </div>
          </div>

          <nav className="flex flex-col gap-1.5">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() => setActiveTab(item.id)}
                  className={`w-full min-h-[44px] flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-xs font-semibold transition-all ${
                    active
                      ? 'cine-btn-primary text-white shadow-md shadow-[#E50935]/25'
                      : 'text-[#B8B4BC] hover:text-white hover:bg-white/5'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>
        </div>

        <div className="flex flex-col gap-3 pt-4 border-t border-white/10">
          <button
            onClick={onExitAdmin}
            className="w-full min-h-[44px] flex items-center justify-center gap-2 px-3.5 py-2.5 rounded-xl bg-white/5 hover:bg-[#E50935]/15 text-[#B8B4BC] hover:text-white text-xs font-semibold border border-white/10 transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Return to Site</span>
          </button>

          <div className="p-3 rounded-2xl bg-white/5 flex items-center justify-between">
            <div className="flex items-center gap-2.5 truncate">
              <img
                src={user?.avatar || 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150'}
                alt={user?.name || 'Admin'}
                className="w-7 h-7 rounded-lg object-cover"
                referrerPolicy="no-referrer"
              />
              <div className="truncate text-left">
                <div className="text-xs font-bold text-white truncate">{user?.name}</div>
                <div className="text-[10px] text-emerald-400 font-mono">Verified Admin</div>
              </div>
            </div>
            <button
              onClick={signOut}
              title="Sign Out"
              className="p-1.5 rounded-lg text-[#B8B4BC] hover:text-[#E50935] hover:bg-white/5"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      </aside>

      {/* Main Content Area */}
      <main className="flex-1 min-w-0 min-h-screen bg-[#09090D] p-3 sm:p-6 lg:p-8 xl:p-10 pb-28 md:pb-10 overflow-y-auto overflow-x-hidden w-full max-w-full">
        <div className="max-w-[1440px] mx-auto flex flex-col gap-6">
          {seedNotice && (
            <div
              className={`p-4 rounded-2xl border text-xs flex items-center justify-between gap-3 ${
                seedNotice.type === 'success'
                  ? 'bg-emerald-600/15 border-emerald-500/30 text-emerald-300'
                  : 'bg-red-600/15 border-red-500/30 text-red-300'
              }`}
            >
              <div className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>{seedNotice.text}</span>
              </div>
              <button onClick={() => setSeedNotice(null)} className="p-1 hover:bg-white/10 rounded-lg">
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          {/* 1. DASHBOARD */}
          {activeTab === 'dashboard' && (
            <AdminOverview
              movies={movies}
              userCount={1}
              onNavigateTab={handleNavigateFromDashboard}
              onSeedData={handleSeed}
              isSeeding={isSeeding}
            />
          )}

          {/* 2. CONTENT MANAGEMENT */}
          {activeTab === 'content' && (
            <div className="flex flex-col gap-6">
              {/* Sub-Navigation Bar for Content Management */}
              <div className="flex items-center gap-1.5 bg-[#141017] p-1.5 rounded-2xl border border-white/10 overflow-x-auto">
                {contentSubTabs.map((st) => {
                  const Icon = st.icon;
                  const active = contentSubTab === st.id;
                  return (
                    <button
                      key={st.id}
                      type="button"
                      onClick={() => setContentSubTab(st.id)}
                      className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-2 whitespace-nowrap transition-all shrink-0 ${
                        active
                          ? 'cine-btn-primary text-white shadow-md shadow-[#E50935]/20'
                          : 'text-[#B8B4BC] hover:text-white hover:bg-white/5'
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5" />
                      <span>{st.label}</span>
                    </button>
                  );
                })}
              </div>

              {contentSubTab === 'movies' && (
                <AdminMovies
                  movies={movies}
                  onSaveMovie={saveMovie}
                  onRemoveMovie={removeMovie}
                  onRefreshMovies={reloadMovies}
                  onConfigureStreaming={handleOpenStreaming}
                  onPreviewMovie={(m) => setPreviewMovie(m)}
                  initialEditMovieId={editTargetId}
                  onClearInitialEdit={() => setEditTargetId(null)}
                  initialAssistantDraft={assistantDraft}
                  onClearAssistantDraft={() => setAssistantDraft(null)}
                  initialOpenCreate={openCreateMovie}
                  onClearInitialOpenCreate={() => setOpenCreateMovie(false)}
                />
              )}

              {contentSubTab === 'tv' && (
                <AdminSeries
                  seriesScope="tv_series"
                  movies={movies}
                  onSaveMovie={saveMovie}
                  onRemoveMovie={removeMovie}
                  onConfigureStreaming={handleOpenStreaming}
                  onPreviewMovie={(m) => setPreviewMovie(m)}
                  initialEditMovieId={editTargetId}
                  onClearInitialEdit={() => setEditTargetId(null)}
                  initialAssistantDraft={assistantDraft}
                  onClearAssistantDraft={() => setAssistantDraft(null)}
                  initialOpenCreate={openCreateSeries}
                  onClearInitialOpenCreate={() => setOpenCreateSeries(false)}
                />
              )}

              {contentSubTab === 'web' && (
                <AdminSeries
                  seriesScope="web_series"
                  movies={movies}
                  onSaveMovie={saveMovie}
                  onRemoveMovie={removeMovie}
                  onConfigureStreaming={handleOpenStreaming}
                  onPreviewMovie={(m) => setPreviewMovie(m)}
                  initialEditMovieId={editTargetId}
                  onClearInitialEdit={() => setEditTargetId(null)}
                  initialAssistantDraft={assistantDraft}
                  onClearAssistantDraft={() => setAssistantDraft(null)}
                  initialOpenCreate={openCreateSeries}
                  onClearInitialOpenCreate={() => setOpenCreateSeries(false)}
                />
              )}

              {contentSubTab === 'add-new' && (
                <div className="p-6 rounded-3xl bg-[#141017] border border-white/10 flex flex-col gap-6">
                  <div>
                    <h2 className="text-xl font-extrabold text-white">Add New Content</h2>
                    <p className="text-xs text-[#B8B4BC] mt-1">
                      Choose a content format to publish manually, or auto-fill verified metadata using the AI Movie Assistant.
                    </p>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    <button
                      type="button"
                      onClick={() => {
                        setContentSubTab('movies');
                        setOpenCreateMovie(true);
                      }}
                      className="p-5 rounded-2xl bg-[#09090D] hover:bg-white/5 border border-white/10 hover:border-[#E50935]/40 text-left flex flex-col gap-2 transition-all"
                    >
                      <Film className="w-6 h-6 text-[#E50935]" />
                      <div className="text-sm font-bold text-white">Add Movie</div>
                      <p className="text-xs text-[#B8B4BC]">
                        Create a feature film entry with poster, cast, and TeraBox/stream link.
                      </p>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setContentSubTab('tv');
                        setOpenCreateSeries(true);
                      }}
                      className="p-5 rounded-2xl bg-[#09090D] hover:bg-white/5 border border-white/10 hover:border-[#E50935]/40 text-left flex flex-col gap-2 transition-all"
                    >
                      <Tv className="w-6 h-6 text-pink-400" />
                      <div className="text-sm font-bold text-white">Add TV Series</div>
                      <p className="text-xs text-[#B8B4BC]">
                        Add a multi-season television show or drama with episode watch links.
                      </p>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setContentSubTab('web');
                        setOpenCreateSeries(true);
                      }}
                      className="p-5 rounded-2xl bg-[#09090D] hover:bg-white/5 border border-white/10 hover:border-[#E50935]/40 text-left flex flex-col gap-2 transition-all"
                    >
                      <Layers className="w-6 h-6 text-emerald-400" />
                      <div className="text-sm font-bold text-white">Add Web Series</div>
                      <p className="text-xs text-[#B8B4BC]">
                        Publish an original digital web series with seasons and episode sources.
                      </p>
                    </button>
                  </div>

                  <div className="p-4 rounded-2xl bg-[#E50935]/10 border border-[#E50935]/30 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div className="flex items-center gap-3">
                      <Sparkles className="w-5 h-5 text-pink-400 shrink-0" />
                      <div>
                        <div className="text-xs font-bold text-white">Save time with AI Movie Assistant</div>
                        <div className="text-[11px] text-[#B8B4BC]">
                          Generate verified title details, synopsis, cast, runtime, and SEO metadata, then apply straight to the form.
                        </div>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setAiSubTab('details');
                        setActiveTab('ai-assistant');
                      }}
                      className="px-4 py-2 rounded-xl cine-btn-primary text-white text-xs font-bold shrink-0"
                    >
                      Open AI Movie Assistant
                    </button>
                  </div>
                </div>
              )}

              {contentSubTab === 'hero-banners' && (
                <AdminHeroBanners
                  movies={movies}
                  moviesLoading={moviesLoading}
                  onSaveMovie={saveMovie}
                  onRefreshMovies={reloadMovies}
                />
              )}

              {contentSubTab === 'cards' && (
                <AdminCardManagement
                  movies={movies}
                  onRemoveMovie={removeMovie}
                  onRefreshMovies={reloadMovies}
                  onPreviewCard={(m) => setPreviewMovie(m)}
                  onEditCard={handleEditContentItem}
                />
              )}

              {contentSubTab === 'categories' && (
                <AdminCategories movies={movies} onSaveMovie={saveMovie} />
              )}

              {contentSubTab === 'streaming' && (
                <AdminStreaming
                  movies={movies}
                  initialSelectedMovieId={streamingTargetId}
                  onSaveMovie={saveMovie}
                  onRefreshMovies={reloadMovies}
                />
              )}

              {contentSubTab === 'worldwide' && (
                <AdminWorldwideCatalogue
                  movies={movies}
                  onSaveMovie={saveMovie}
                  onRefreshMovies={reloadMovies}
                />
              )}

              {contentSubTab === 'country-tv' && (
                <AdminCountryTvChannels onOpenWorldCinema={onOpenWorldCinema} />
              )}
            </div>
          )}

          {/* 3. AI MOVIE ASSISTANT */}
          {activeTab === 'ai-assistant' && (
            <AdminAiAssistant
              initialSubTab={aiSubTab}
              movies={movies}
              onApplyToContentForm={handleApplyAssistantDraft}
              onSavePosterToExistingMovie={handleSavePosterToExistingMovie}
            />
          )}

          {/* 4. SEO & WEBSITE GROWTH */}
          {activeTab === 'seo' && (
            <AdminSeoGrowth
              movies={movies}
              onEditContent={handleEditContentItem}
              onOpenAiResearchPost={() => {
                setAiSubTab('research');
                setActiveTab('ai-assistant');
              }}
            />
          )}

          {/* 5. MEDIA LIBRARY */}
          {activeTab === 'media' && <AdminMedia />}

          {/* 6. USERS & ACTIVITY */}
          {activeTab === 'users' && <AdminUsers />}

          {/* 7. SETTINGS */}
          {activeTab === 'settings' && <AdminSettings movies={movies} />}
        </div>
      </main>

      {/* Mobile Bottom Quick-Switch Navigation Bar */}
      <nav
        aria-label="Mobile Admin Navigation"
        className="md:hidden fixed bottom-0 inset-x-0 z-30 bg-[#141017]/95 backdrop-blur-xl border-t border-white/10 px-2 py-1.5 flex items-center justify-around shadow-[0_-8px_30px_rgba(0,0,0,0.8)]"
      >
        <button
          onClick={() => {
            setActiveTab('dashboard');
            setSidebarOpen(false);
          }}
          className={`flex flex-col items-center justify-center gap-1 min-w-[56px] min-h-[44px] px-2 py-1 rounded-xl transition-colors ${
            activeTab === 'dashboard' ? 'text-[#E50935]' : 'text-[#B8B4BC] hover:text-white'
          }`}
        >
          <LayoutDashboard className="w-4 h-4" />
          <span className="text-[10px] font-bold">Dashboard</span>
        </button>

        <button
          onClick={() => {
            setActiveTab('content');
            setSidebarOpen(false);
          }}
          className={`flex flex-col items-center justify-center gap-1 min-w-[56px] min-h-[44px] px-2 py-1 rounded-xl transition-colors ${
            activeTab === 'content' ? 'text-[#E50935]' : 'text-[#B8B4BC] hover:text-white'
          }`}
        >
          <Film className="w-4 h-4" />
          <span className="text-[10px] font-bold">Content</span>
        </button>

        <button
          onClick={() => {
            setActiveTab('ai-assistant');
            setSidebarOpen(false);
          }}
          className={`flex flex-col items-center justify-center gap-1 min-w-[56px] min-h-[44px] px-2 py-1 rounded-xl transition-colors ${
            activeTab === 'ai-assistant' ? 'text-[#E50935]' : 'text-[#B8B4BC] hover:text-white'
          }`}
        >
          <Sparkles className="w-4 h-4" />
          <span className="text-[10px] font-bold">AI Assist</span>
        </button>

        <button
          onClick={() => {
            setActiveTab('seo');
            setSidebarOpen(false);
          }}
          className={`flex flex-col items-center justify-center gap-1 min-w-[56px] min-h-[44px] px-2 py-1 rounded-xl transition-colors ${
            activeTab === 'seo' ? 'text-[#E50935]' : 'text-[#B8B4BC] hover:text-white'
          }`}
        >
          <TrendingUp className="w-4 h-4" />
          <span className="text-[10px] font-bold">SEO</span>
        </button>

        <button
          onClick={() => setSidebarOpen((prev) => !prev)}
          className={`flex flex-col items-center justify-center gap-1 min-w-[56px] min-h-[44px] px-2 py-1 rounded-xl transition-colors ${
            sidebarOpen || ['media', 'users', 'settings'].includes(activeTab)
              ? 'text-[#F04478]'
              : 'text-[#B8B4BC] hover:text-white'
          }`}
        >
          <Menu className="w-4 h-4" />
          <span className="text-[10px] font-bold">More</span>
        </button>
      </nav>

      {previewMovie && (
        <MovieDetailsModal
          movie={previewMovie}
          onClose={() => setPreviewMovie(null)}
          onPlay={(m, sIdx, eIdx) =>
            setPlayingMovieState({ movie: m, seasonIdx: sIdx, episodeIdx: eIdx })
          }
        />
      )}

      {playingMovieState && (
        <VideoPlayerModal
          movie={playingMovieState.movie}
          initialSeasonIdx={playingMovieState.seasonIdx}
          initialEpisodeIdx={playingMovieState.episodeIdx}
          isTestPreview={true}
          onClose={() => setPlayingMovieState(null)}
        />
      )}
    </div>
  );
};
