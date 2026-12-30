import React, { Suspense, useEffect, useState } from 'react';
import {
  LayoutDashboard,
  Film,
  TrendingUp,
  HardDrive,
  Users,
  Settings,
  ArrowLeft,
  LogOut,
  ShieldCheck,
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
  Image as ImageIcon,
  Star,
  Download,
  Sun,
  Moon,
  Bell,
  Search,
  Headphones,
  ShieldAlert,
  Crown
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/ThemeContext';
import { useFirestoreData } from '../../hooks/useFirestoreData';
import { MovieItem } from '../../types/movie';
import type { AiAssistantSubTab } from './AdminAiAssistant';
import {
  subscribeAllConversationsAdmin,
  subscribeContactRequestsAdmin
} from '../../services/supportService';
import { subscribeAllPaymentRequestsAdmin } from '../../services/paymentService';
import type { AssistantFormDraft } from '../../services/aiAssistantClient';
import { ErrorBoundary } from '../ErrorBoundary';
import { lazyWithRetry } from '../../utils/lazyWithRetry';
import { CinverseLogo } from '../CinverseLogo';

const AdminOverview = lazyWithRetry(() =>
  import('./AdminOverview').then((m) => ({ default: m.AdminOverview }))
);
const AdminMovies = lazyWithRetry(() =>
  import('./AdminMovies').then((m) => ({ default: m.AdminMovies }))
);
const AdminSeries = lazyWithRetry(() =>
  import('./AdminSeries').then((m) => ({ default: m.AdminSeries }))
);
const AdminCardManagement = lazyWithRetry(() =>
  import('./AdminCardManagement').then((m) => ({ default: m.AdminCardManagement }))
);
const AdminHeroBanners = lazyWithRetry(() =>
  import('./AdminHeroBanners').then((m) => ({ default: m.AdminHeroBanners }))
);
const AdminCategories = lazyWithRetry(() =>
  import('./AdminCategories').then((m) => ({ default: m.AdminCategories }))
);
const AdminUsers = lazyWithRetry(() =>
  import('./AdminUsers').then((m) => ({ default: m.AdminUsers }))
);
const AdminMedia = lazyWithRetry(() =>
  import('./AdminMedia').then((m) => ({ default: m.AdminMedia }))
);
const AdminSettings = lazyWithRetry(() =>
  import('./AdminSettings').then((m) => ({ default: m.AdminSettings }))
);
const AdminStreaming = lazyWithRetry(() =>
  import('./AdminStreaming').then((m) => ({ default: m.AdminStreaming }))
);
const AdminWorldwideCatalogue = lazyWithRetry(() =>
  import('./AdminWorldwideCatalogue').then((m) => ({ default: m.AdminWorldwideCatalogue }))
);
const AdminCountryTvChannels = lazyWithRetry(() =>
  import('./AdminCountryTvChannels').then((m) => ({ default: m.AdminCountryTvChannels }))
);
const AdminReviews = lazyWithRetry(() =>
  import('./AdminReviews').then((m) => ({ default: m.AdminReviews }))
);
const AdminAiAssistant = lazyWithRetry(() =>
  import('./AdminAiAssistant').then((m) => ({ default: m.AdminAiAssistant }))
);
const AdminSeoGrowth = lazyWithRetry(() =>
  import('./AdminSeoGrowth').then((m) => ({ default: m.AdminSeoGrowth }))
);
const AdminStreamXImport = lazyWithRetry(() =>
  import('./AdminStreamXImport').then((m) => ({ default: m.AdminStreamXImport }))
);
const AdminSupport = lazyWithRetry(() =>
  import('./AdminSupport').then((m) => ({ default: m.AdminSupport }))
);
const AdminAfterDark = lazyWithRetry(() =>
  import('./AdminAfterDark').then((m) => ({ default: m.AdminAfterDark }))
);
const AdminSubscriptionSection = lazyWithRetry(() =>
  import('./AdminSubscriptionSection').then((m) => ({ default: m.AdminSubscriptionSection }))
);
const MovieDetailsModal = lazyWithRetry(() =>
  import('../MovieDetailsModal').then((m) => ({ default: m.MovieDetailsModal }))
);
const AdminStreamPreviewModal = lazyWithRetry(() =>
  import('./AdminStreamPreviewModal').then((m) => ({ default: m.AdminStreamPreviewModal }))
);

function isWebSeriesItem(item: MovieItem): boolean {
  if (item.type !== 'tv') return false;
  if (item.contentFormat === 'web_series') return true;
  const genreMatch = (item.genres || []).some((g) => g.toLowerCase().includes('web series'));
  const industryMatch = (item.filmIndustry || '').toLowerCase().includes('web series');
  return genreMatch || industryMatch;
}

function AdminSectionFallback() {
  return (
    <div className="p-10 rounded-3xl cv-admin-card flex items-center justify-center min-h-[240px]">
      <div className="flex flex-col items-center gap-3">
        <CinverseLogo variant="emblem" alt="CINEVERSE" className="w-9 h-9 animate-pulse" />
        <div className="w-6 h-6 rounded-full border-2 border-[#8B5CF6]/30 border-t-[#8B5CF6] animate-spin" />
        <span className="text-xs cv-admin-text-muted font-medium">Loading section…</span>
      </div>
    </div>
  );
}

export type AdminSectionId =
  | 'dashboard'
  | 'subscription'
  | 'content'
  | 'support'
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
  | 'country-tv'
  | 'reviews'
  | 'streamx-import'
  | 'after-dark';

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
  const { theme, toggleTheme } = useTheme();
  const { movies, isLoading: moviesLoading, saveMovie, removeMovie, seedInitialData, reloadMovies } = useFirestoreData();

  const [activeTab, setActiveTab] = useState<AdminSectionId>(initialTab || 'dashboard');
  const [contentSubTab, setContentSubTab] = useState<ContentSubTabId>(initialContentSubTab || 'movies');
  const [aiSubTab, setAiSubTab] = useState<AiAssistantSubTab>('details');
  const [settingsSubTab, setSettingsSubTab] = useState<'general' | 'notifications'>('general');

  useEffect(() => {
    if (initialTab) {
      setActiveTab(initialTab);
    }
    if (initialContentSubTab) {
      setContentSubTab(initialContentSubTab);
    }
  }, [initialTab, initialContentSubTab]);

  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [adminQuery, setAdminQuery] = useState('');
  const [searchFocused, setSearchFocused] = useState(false);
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
  const [unreadChatCount, setUnreadChatCount] = useState(0);
  const [unreadContactCount, setUnreadContactCount] = useState(0);
  const [pendingPaymentRequestsCount, setPendingPaymentRequestsCount] = useState(0);

  useEffect(() => {
    if (!isAdmin) return;
    const unsubChats = subscribeAllConversationsAdmin((list) => {
      setUnreadChatCount(list.reduce((sum, c) => sum + (c.unreadCount || 0), 0));
    });
    const unsubRequests = subscribeContactRequestsAdmin((list) => {
      setUnreadContactCount(list.filter((r) => r.status === 'unread').length);
    });
    const unsubPayments = subscribeAllPaymentRequestsAdmin((rows) => {
      setPendingPaymentRequestsCount(
        rows.filter((r) => r.status === 'pending_verification').length
      );
    });
    return () => {
      unsubChats();
      unsubRequests();
      unsubPayments();
    };
  }, [isAdmin]);

  const totalSupportUnread = unreadChatCount + unreadContactCount;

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
      settingsSubTab?: 'general' | 'notifications';
    }
  ) => {
    setActiveTab(tab as AdminSectionId);
    if (options?.contentSubTab) {
      setContentSubTab(options.contentSubTab as ContentSubTabId);
    }
    if (options?.aiSubTab) {
      setAiSubTab(options.aiSubTab);
    }
    if (options?.settingsSubTab) {
      setSettingsSubTab(options.settingsSubTab);
    } else if (tab === 'settings') {
      setSettingsSubTab('general');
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
    const { logAdminActivity } = await import('../../services/aiAssistantClient');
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
      <div className="cv-admin-scope min-h-screen cv-admin-bg cv-admin-text-main flex items-center justify-center p-6 text-center">
        <div className="max-w-md w-full cv-admin-card rounded-3xl p-8 flex flex-col items-center gap-6 shadow-2xl">
          <CinverseLogo
            variant="auto"
            alt="CINEVERSE"
            className="h-10 sm:h-11 w-auto"
          />
          <div>
            <h2 className="text-xl font-extrabold cv-admin-text-main font-space-grotesk">Admin CMS Access</h2>
            <p className="text-xs cv-admin-text-muted mt-2 leading-relaxed">
              This area is restricted to authorized CINEVERSE Administrators. Access requires an authenticated session with verified admin privileges.
            </p>
          </div>

          <div className="flex flex-col sm:flex-row items-center gap-3 w-full">
            <button
              onClick={onExitAdmin}
              className="w-full min-h-[44px] py-3 rounded-xl cv-admin-btn-secondary font-semibold text-xs transition-colors cursor-pointer"
            >
              Return to Streaming
            </button>
            <button
              onClick={openAuthModal}
              className="w-full min-h-[44px] py-3 rounded-xl cv-admin-btn-primary font-bold text-xs transition-all cursor-pointer"
            >
              Sign In with Admin Account
            </button>
          </div>
        </div>
      </div>
    );
  }

  // Professional Admin Panel navigation sequence with Subscription entry
  const navItems: ReadonlyArray<{
    id: AdminSectionId;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    badgeCount?: number;
  }> = [
    { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { id: 'subscription', label: 'Subscription', icon: Crown, badgeCount: pendingPaymentRequestsCount },
    { id: 'content', label: 'Content Management', icon: Film },
    { id: 'support', label: 'Contact & Support', icon: Headphones, badgeCount: totalSupportUnread },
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
    { id: 'streamx-import', label: 'Movie & Series Import', icon: Download },
    { id: 'hero-banners', label: 'Hero Banners', icon: ImageIcon },
    { id: 'cards', label: 'Card Manager', icon: LayoutGrid },
    { id: 'categories', label: 'Categories', icon: Compass },
    { id: 'streaming', label: 'Streaming & TeraBox', icon: Video },
    { id: 'worldwide', label: 'Worldwide Cinema', icon: Globe },
    { id: 'country-tv', label: 'Country TV Channels', icon: Radio },
    { id: 'reviews', label: 'Reviews & Ratings', icon: Star },
    { id: 'after-dark', label: 'After Dark (18+)', icon: ShieldAlert }
  ];

  const trimmedQuery = adminQuery.trim().toLowerCase();
  const quickNavMatches = trimmedQuery
    ? [
        ...navItems.map((n) => ({ kind: 'section' as const, id: n.id, label: n.label })),
        ...contentSubTabs.map((c) => ({ kind: 'content' as const, id: c.id, label: `Content → ${c.label}` }))
      ].filter((entry) => entry.label.toLowerCase().includes(trimmedQuery)).slice(0, 5)
    : [];
  const quickMovieMatches = trimmedQuery
    ? movies.filter((m) => m.title.toLowerCase().includes(trimmedQuery)).slice(0, 5)
    : [];

  return (
    <div className="cv-admin-scope min-h-screen cv-admin-bg cv-admin-text-main font-inter flex flex-col md:flex-row">
      {/* Mobile Sticky Top Header */}
      <div className="md:hidden sticky top-0 z-40 flex items-center justify-between px-4 py-3 cv-admin-sidebar border-b backdrop-blur-xl">
        <div className="flex items-center gap-2.5 min-w-0">
          <CinverseLogo variant="auto" alt="CINEVERSE" className="h-7 w-auto" />
          <span className="text-[10px] px-2 py-0.5 rounded-full bg-[#8B5CF6]/15 border border-[#8B5CF6]/35 text-[#8B5CF6] font-bold uppercase tracking-wider truncate">
            {navItems.find((n) => n.id === activeTab)?.label || 'CMS'}
          </span>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={toggleTheme}
            title={`Switch to ${theme === 'dark' ? 'Light' : 'Dark'} Mode`}
            className="min-h-[40px] w-10 flex items-center justify-center rounded-xl cv-admin-btn-secondary"
          >
            {theme === 'dark' ? <Moon className="w-4 h-4 text-violet-400" /> : <Sun className="w-4 h-4 text-amber-500" />}
          </button>
          <button
            onClick={onExitAdmin}
            title="Exit to Site"
            className="min-h-[40px] px-2.5 py-1.5 rounded-xl cv-admin-btn-secondary text-[11px] font-semibold flex items-center gap-1.5"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span className="hidden xs:inline">Exit</span>
          </button>
          <button
            onClick={() => setSidebarOpen(!sidebarOpen)}
            aria-label="Toggle navigation drawer"
            className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl cv-admin-btn-secondary"
          >
            {sidebarOpen ? <X className="w-5 h-5 text-[#8B5CF6]" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {/* Mobile Drawer Backdrop Overlay */}
      {sidebarOpen && (
        <div
          onClick={() => setSidebarOpen(false)}
          className="fixed inset-0 z-40 bg-black/70 backdrop-blur-sm md:hidden animate-in fade-in duration-200"
        />
      )}

      {/* Mobile Slide-Out Navigation Drawer */}
      <aside
        className={`fixed inset-y-0 left-0 z-50 w-72 max-w-[85vw] cv-admin-sidebar border-r p-5 flex flex-col justify-between shadow-2xl transition-transform duration-300 ease-out md:hidden ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="flex flex-col gap-5 overflow-y-auto">
          <div className="flex items-center justify-between pb-3 border-b border-white/10">
            <div className="flex flex-col gap-0.5">
              <CinverseLogo variant="auto" alt="CINEVERSE" className="h-8 w-auto" />
              <div className="text-[10px] text-[#8B5CF6] font-bold tracking-widest uppercase pl-0.5">Admin Panel</div>
            </div>

            <button
              onClick={() => setSidebarOpen(false)}
              className="p-2 rounded-xl cv-admin-btn-secondary"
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
                  className={`w-full min-h-[46px] flex items-center justify-between gap-3 px-4 py-3 rounded-2xl text-xs font-semibold transition-all ${
                    active ? 'cv-admin-btn-primary' : 'cv-admin-text-muted hover:bg-indigo-500/10 hover:text-indigo-400'
                  }`}
                >
                  <span className="flex items-center gap-3 min-w-0">
                    <Icon className="w-4 h-4 shrink-0" />
                    <span className="truncate">{item.label}</span>
                  </span>
                  {item.badgeCount && item.badgeCount > 0 ? (
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold tabular-nums shrink-0 ${
                        active ? 'bg-white/25 text-white' : 'bg-[#8B5CF6] text-white'
                      }`}
                    >
                      {item.badgeCount}
                    </span>
                  ) : null}
                </button>
              );
            })}
          </nav>
        </div>

        <div className="flex flex-col gap-3 pt-4 border-t border-white/10 mt-auto">
          <button
            onClick={onExitAdmin}
            className="w-full min-h-[44px] flex items-center justify-center gap-2 px-3.5 py-2.5 rounded-xl cv-admin-btn-secondary text-xs font-semibold transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Return to Site</span>
          </button>

          <div className="p-3 rounded-2xl cv-admin-surface border flex items-center justify-between">
            <div className="flex items-center gap-2.5 truncate">
              <img
                src={user?.avatar || 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150'}
                alt={user?.name || 'Admin'}
                className="w-8 h-8 rounded-lg object-cover border border-white/10"
                referrerPolicy="no-referrer"
              />
              <div className="truncate text-left">
                <div className="text-xs font-bold cv-admin-text-main truncate">{user?.name}</div>
                <div className="text-[10px] text-emerald-500 font-mono">Verified Admin</div>
              </div>
            </div>
            <button
              onClick={signOut}
              title="Sign Out"
              className="p-2 rounded-lg cv-admin-text-muted hover:text-red-500 hover:bg-red-500/10"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      </aside>

      {/* Desktop Left Sidebar */}
      <aside className="hidden md:flex md:w-60 lg:w-64 xl:w-72 shrink-0 cv-admin-sidebar border-r p-4 lg:p-5 flex-col justify-between sticky top-0 h-screen overflow-y-auto">
        <div className="flex flex-col gap-6">
          <div className="flex flex-col gap-1 px-1">
            <CinverseLogo variant="auto" alt="CINEVERSE" className="h-8 lg:h-9 w-auto self-start" />
            <div className="text-[10px] text-[#8B5CF6] font-bold tracking-widest uppercase pl-1">
              Admin Panel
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
                  className={`w-full min-h-[46px] flex items-center justify-between gap-3 px-4 py-3 rounded-2xl text-xs font-semibold transition-all cursor-pointer ${
                    active
                      ? 'cv-admin-btn-primary'
                      : 'cv-admin-text-muted hover:bg-indigo-500/10 hover:text-indigo-400'
                  }`}
                >
                  <span className="flex items-center gap-3 min-w-0">
                    <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-white' : ''}`} />
                    <span className="truncate">{item.label}</span>
                  </span>
                  {item.badgeCount && item.badgeCount > 0 ? (
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold tabular-nums shrink-0 ${
                        active ? 'bg-white/25 text-white' : 'bg-[#8B5CF6] text-white'
                      }`}
                    >
                      {item.badgeCount}
                    </span>
                  ) : null}
                </button>
              );
            })}
          </nav>
        </div>

        <div className="flex flex-col gap-3 pt-4 border-t border-white/10">
          <button
            onClick={onExitAdmin}
            className="w-full min-h-[44px] flex items-center justify-center gap-2 px-3.5 py-2.5 rounded-xl cv-admin-btn-secondary text-xs font-semibold transition-colors cursor-pointer shadow-sm"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Return to Site</span>
          </button>

          <div className="p-3 rounded-2xl cv-admin-surface border flex items-center justify-between">
            <div className="flex items-center gap-2.5 truncate">
              <img
                src={user?.avatar || 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150'}
                alt={user?.name || 'Admin'}
                className="w-8 h-8 rounded-xl object-cover border border-white/15"
                referrerPolicy="no-referrer"
              />
              <div className="truncate text-left">
                <div className="text-xs font-bold cv-admin-text-main truncate">{user?.name || 'Admin'}</div>
                <div className="text-[10px] text-emerald-500 font-mono">
                  Online · Admin
                </div>
              </div>
            </div>
            <button
              onClick={signOut}
              title="Sign Out"
              className="p-2 rounded-xl cv-admin-text-muted hover:text-red-500 hover:bg-red-500/10 transition-colors cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      </aside>

      {/* Main Content Area */}
      <main className="flex-1 min-w-0 min-h-screen cv-admin-bg cv-admin-text-main font-inter p-3 sm:p-6 lg:p-8 xl:p-10 pb-28 md:pb-10 overflow-y-auto overflow-x-hidden w-full max-w-full">
        <div className="max-w-[1440px] mx-auto flex flex-col gap-6">
          {/* Unified Admin Top Header Bar (Matching Reference Panels 1–6) */}
          <header className="flex items-center justify-between gap-4 pb-4 border-b border-white/10">
            <div className="relative flex-1 max-w-md">
              <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 cv-admin-text-muted pointer-events-none" />
              <input
                type="text"
                value={adminQuery}
                onFocus={() => setSearchFocused(true)}
                onBlur={() => setTimeout(() => setSearchFocused(false), 180)}
                onChange={(e) => setAdminQuery(e.target.value)}
                placeholder="Jump to section or catalog title..."
                className="w-full cv-admin-input rounded-xl pl-10 pr-8 py-2 text-xs placeholder-slate-400 transition-colors"
              />
              {adminQuery && (
                <button
                  type="button"
                  onClick={() => setAdminQuery('')}
                  aria-label="Clear search"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 cv-admin-text-muted hover:text-indigo-400"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}

              {searchFocused && trimmedQuery.length > 0 && (quickNavMatches.length > 0 || quickMovieMatches.length > 0) && (
                <div className="absolute left-0 right-0 top-full mt-2 z-50 cv-admin-card rounded-2xl p-2 shadow-2xl flex flex-col gap-1 max-h-72 overflow-y-auto">
                  {quickNavMatches.map((match) => (
                    <button
                      key={`${match.kind}-${match.id}`}
                      type="button"
                      onMouseDown={(e) => {
                        e.preventDefault();
                        if (match.kind === 'section') {
                          setActiveTab(match.id as AdminSectionId);
                        } else {
                          setActiveTab('content');
                          setContentSubTab(match.id as ContentSubTabId);
                        }
                        setAdminQuery('');
                      }}
                      className="w-full px-3 py-2 rounded-xl text-left text-xs font-semibold cv-admin-text-main hover:bg-indigo-500/15 flex items-center justify-between cursor-pointer"
                    >
                      <span>{match.label}</span>
                      <span className="text-[10px] cv-admin-text-muted uppercase">Section</span>
                    </button>
                  ))}
                  {quickMovieMatches.map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onMouseDown={(e) => {
                        e.preventDefault();
                        handleEditContentItem(m);
                        setAdminQuery('');
                      }}
                      className="w-full px-3 py-2 rounded-xl text-left text-xs font-semibold cv-admin-text-main hover:bg-indigo-500/15 flex items-center justify-between gap-2 cursor-pointer"
                    >
                      <span className="truncate">{m.title}</span>
                      <span className="text-[10px] text-[#8B5CF6] uppercase shrink-0">{m.type === 'tv' ? 'Series' : 'Movie'}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={() => {
                  setActiveTab('settings');
                  setSettingsSubTab('general');
                }}
                title="Settings"
                className="w-9 h-9 rounded-xl cv-admin-btn-secondary flex items-center justify-center transition-colors cursor-pointer"
              >
                <Settings className="w-4 h-4" />
              </button>

              <button
                type="button"
                onClick={() => {
                  setActiveTab('settings');
                  setSettingsSubTab('notifications');
                }}
                title="Push Notifications"
                className="relative w-9 h-9 rounded-xl cv-admin-btn-secondary flex items-center justify-center transition-colors cursor-pointer"
              >
                <Bell className="w-4 h-4" />
              </button>

              {/* Theme Toggle Button */}
              <button
                type="button"
                onClick={toggleTheme}
                title={`Switch to ${theme === 'dark' ? 'Light' : 'Dark'} Mode`}
                className="w-9 h-9 rounded-xl cv-admin-btn-secondary flex items-center justify-center transition-colors cursor-pointer"
              >
                {theme === 'dark' ? (
                  <Moon className="w-4 h-4 text-violet-400" />
                ) : (
                  <Sun className="w-4 h-4 text-amber-500" />
                )}
              </button>

              {/* Admin Avatar Circle */}
              <div className="flex items-center gap-2 pl-2 border-l border-white/10">
                <div className="cv-admin-keep-white w-9 h-9 rounded-full bg-gradient-to-tr from-[#8B5CF6] to-[#6366F1] flex items-center justify-center text-white font-bold text-sm shadow-md shadow-[#8B5CF6]/30">
                  {user?.name ? user.name.charAt(0).toUpperCase() : 'A'}
                </div>
              </div>
            </div>
          </header>

          {seedNotice && (
            <div
              className={`p-4 rounded-2xl border text-xs flex items-center justify-between gap-3 ${
                seedNotice.type === 'success'
                  ? 'bg-emerald-600/15 border-emerald-500/30 text-emerald-400'
                  : 'bg-red-600/15 border-red-500/30 text-red-400'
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

          <ErrorBoundary scope="admin" resetKey={`${activeTab}:${contentSubTab}`} onNavigateHome={onExitAdmin}>
          <Suspense fallback={<AdminSectionFallback />}>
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

          {/* 1B. SUBSCRIPTION & PREMIUM ACCESS */}
          {activeTab === 'subscription' && <AdminSubscriptionSection />}

          {/* 2. CONTENT MANAGEMENT */}
          {activeTab === 'content' && (
            <div className="flex flex-col gap-6">
              {/* Responsive Two-Row Sub-Navigation Bar for Content Management */}
              <nav
                aria-label="Content Management Sections"
                className="cv-admin-surface border border-[#8B5CF6]/20 rounded-2xl p-2.5 sm:p-3 flex flex-col gap-2.5"
              >
                {/* Row 1: Core Catalog & Import Actions */}
                <div className="grid grid-cols-2 sm:flex sm:flex-wrap sm:items-center gap-2">
                  {contentSubTabs.slice(0, 5).map((st) => {
                    const Icon = st.icon;
                    const active = contentSubTab === st.id;
                    return (
                      <button
                        key={st.id}
                        type="button"
                        onClick={() => setContentSubTab(st.id)}
                        aria-current={active ? 'page' : undefined}
                        className={`min-h-[40px] px-3.5 py-2 rounded-xl text-xs font-bold flex items-center justify-center sm:justify-start gap-2 text-center sm:text-left leading-tight transition-all cursor-pointer ${
                          active
                            ? 'cv-admin-btn-primary'
                            : 'cv-admin-btn-secondary'
                        }`}
                      >
                        <Icon className="w-3.5 h-3.5 shrink-0" />
                        <span>{st.label}</span>
                      </button>
                    );
                  })}
                </div>

                <div aria-hidden="true" className="h-px w-full bg-[#8B5CF6]/15" />

                {/* Row 2: Layout, Streaming, Channels & Remaining Sections */}
                <div className="grid grid-cols-2 sm:flex sm:flex-wrap sm:items-center gap-2">
                  {contentSubTabs.slice(5).map((st) => {
                    const Icon = st.icon;
                    const active = contentSubTab === st.id;
                    return (
                      <button
                        key={st.id}
                        type="button"
                        onClick={() => setContentSubTab(st.id)}
                        aria-current={active ? 'page' : undefined}
                        className={`min-h-[40px] px-3.5 py-2 rounded-xl text-xs font-bold flex items-center justify-center sm:justify-start gap-2 text-center sm:text-left leading-tight transition-all cursor-pointer ${
                          active
                            ? 'cv-admin-btn-primary'
                            : 'cv-admin-btn-secondary'
                        }`}
                      >
                        <Icon className="w-3.5 h-3.5 shrink-0" />
                        <span>{st.label}</span>
                      </button>
                    );
                  })}
                </div>
              </nav>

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
                <div className="p-6 rounded-3xl cv-admin-card flex flex-col gap-6">
                  <div>
                    <h2 className="text-xl font-extrabold cv-admin-text-main font-space-grotesk">Add New Content</h2>
                    <p className="text-xs cv-admin-text-muted mt-1">
                      Choose a content format to publish manually or import catalog entries in one click.
                    </p>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    <button
                      type="button"
                      onClick={() => {
                        setContentSubTab('movies');
                        setOpenCreateMovie(true);
                      }}
                      className="p-5 rounded-2xl cv-admin-surface border hover:border-[#8B5CF6]/50 text-left flex flex-col gap-2 transition-all cursor-pointer"
                    >
                      <Film className="w-6 h-6 text-[#8B5CF6]" />
                      <div className="text-sm font-bold cv-admin-text-main">Add Movie</div>
                      <p className="text-xs cv-admin-text-muted">
                        Create a feature film entry with poster, cast, and TeraBox/stream link.
                      </p>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setContentSubTab('tv');
                        setOpenCreateSeries(true);
                      }}
                      className="p-5 rounded-2xl cv-admin-surface border hover:border-[#06B6D4]/50 text-left flex flex-col gap-2 transition-all cursor-pointer"
                    >
                      <Tv className="w-6 h-6 text-cyan-400" />
                      <div className="text-sm font-bold cv-admin-text-main">Add TV Series</div>
                      <p className="text-xs cv-admin-text-muted">
                        Add a multi-season television show or drama with episode watch links.
                      </p>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setContentSubTab('web');
                        setOpenCreateSeries(true);
                      }}
                      className="p-5 rounded-2xl cv-admin-surface border hover:border-emerald-400/50 text-left flex flex-col gap-2 transition-all cursor-pointer"
                    >
                      <Layers className="w-6 h-6 text-emerald-400" />
                      <div className="text-sm font-bold cv-admin-text-main">Add Web Series</div>
                      <p className="text-xs cv-admin-text-muted">
                        Publish an original digital web series with seasons and episode sources.
                      </p>
                    </button>
                  </div>

                  <div className="p-4 rounded-2xl bg-sky-500/10 border border-sky-500/30 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div className="flex items-center gap-3">
                      <Download className="w-5 h-5 text-sky-400 shrink-0" />
                      <div>
                        <div className="text-xs font-bold cv-admin-text-main">Movie &amp; Series Import</div>
                        <div className="text-[11px] cv-admin-text-muted">
                          Search movies or TV series with posters, release years, genres, and IMDb IDs and import them in one click.
                        </div>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setContentSubTab('streamx-import')}
                      className="px-4 py-2 rounded-xl cv-admin-btn-primary text-xs font-bold shrink-0 transition-colors cursor-pointer"
                    >
                      Open Movie &amp; Series Import
                    </button>
                  </div>
                </div>
              )}

              {contentSubTab === 'streamx-import' && (
                <AdminStreamXImport
                  movies={movies}
                  onSaveMovie={saveMovie}
                  onRefreshMovies={reloadMovies}
                  onEditImportedItem={handleEditContentItem}
                />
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

              {contentSubTab === 'reviews' && <AdminReviews movies={movies} />}
              {contentSubTab === 'after-dark' && <AdminAfterDark />}
            </div>
          )}

          {/* 3. CONTACT & SUPPORT */}
          {activeTab === 'support' && <AdminSupport />}

          {/* 4. AI MOVIE ASSISTANT */}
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
          {activeTab === 'settings' && (
            <AdminSettings movies={movies} initialSubTab={settingsSubTab} />
          )}
          </Suspense>
          </ErrorBoundary>
        </div>
      </main>

      {/* Mobile Bottom Quick-Switch Navigation Bar */}
      <nav
        aria-label="Mobile Admin Navigation"
        className="md:hidden fixed bottom-0 inset-x-0 z-30 cv-admin-sidebar backdrop-blur-xl border-t px-2 py-1.5 flex items-center justify-around shadow-[0_-8px_30px_rgba(0,0,0,0.4)]"
      >
        <button
          onClick={() => {
            setActiveTab('dashboard');
            setSidebarOpen(false);
          }}
          className={`flex flex-col items-center justify-center gap-1 min-w-[56px] min-h-[44px] px-2 py-1 rounded-xl transition-colors ${
            activeTab === 'dashboard' ? 'text-[#8B5CF6]' : 'cv-admin-text-muted hover:text-[#8B5CF6]'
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
            activeTab === 'content' ? 'text-[#8B5CF6]' : 'cv-admin-text-muted hover:text-[#8B5CF6]'
          }`}
        >
          <Film className="w-4 h-4" />
          <span className="text-[10px] font-bold">Content</span>
        </button>

        <button
          onClick={() => {
            setActiveTab('support');
            setSidebarOpen(false);
          }}
          className={`relative flex flex-col items-center justify-center gap-1 min-w-[56px] min-h-[44px] px-2 py-1 rounded-xl transition-colors ${
            activeTab === 'support' ? 'text-[#8B5CF6]' : 'cv-admin-text-muted hover:text-[#8B5CF6]'
          }`}
        >
          <Headphones className="w-4 h-4" />
          <span className="text-[10px] font-bold">Support</span>
          {totalSupportUnread > 0 && (
            <span className="absolute top-0.5 right-1.5 min-w-[14px] h-[14px] px-1 rounded-full bg-[#8B5CF6] text-white text-[9px] font-extrabold flex items-center justify-center tabular-nums">
              {totalSupportUnread}
            </span>
          )}
        </button>

        <button
          onClick={() => setSidebarOpen((prev) => !prev)}
          className={`flex flex-col items-center justify-center gap-1 min-w-[56px] min-h-[44px] px-2 py-1 rounded-xl transition-colors ${
            sidebarOpen || ['subscription', 'seo', 'media', 'users', 'settings'].includes(activeTab)
              ? 'text-[#8B5CF6]'
              : 'cv-admin-text-muted hover:text-[#8B5CF6]'
          }`}
        >
          <Menu className="w-4 h-4" />
          <span className="text-[10px] font-bold">More</span>
        </button>
      </nav>

      {previewMovie && (
        <Suspense fallback={null}>
          <MovieDetailsModal
            movie={previewMovie}
            onClose={() => setPreviewMovie(null)}
            onPlay={(m, sIdx, eIdx) =>
              setPlayingMovieState({ movie: m, seasonIdx: sIdx, episodeIdx: eIdx })
            }
          />
        </Suspense>
      )}

      {playingMovieState && (
        <Suspense fallback={null}>
          <AdminStreamPreviewModal
            movie={playingMovieState.movie}
            initialSeasonIdx={playingMovieState.seasonIdx}
            initialEpisodeIdx={playingMovieState.episodeIdx}
            onClose={() => setPlayingMovieState(null)}
          />
        </Suspense>
      )}
    </div>
  );
};
