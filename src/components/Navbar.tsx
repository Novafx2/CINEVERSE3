import React, { useState, useRef, useEffect, useMemo } from 'react';
import {
  Search, Film, Menu, X,
  LogOut, ShieldCheck, Star, ArrowRight,
  Sun, Moon, Monitor, Download, Bell, BellOff, ChevronDown, Check, Crown
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useMembership } from '../context/MembershipContext';
import { useTheme, ThemePreference } from '../context/ThemeContext';
import { formatMembershipDate } from '../utils/membershipPermissions';
import { MovieItem } from '../types/movie';
import { getLiveSuggestions, isPublishedContent } from '../services/searchService';
import { getDescriptivePosterAlt, getOptimizedImageUrl } from '../utils/seoImage';
import { useCountryPreference } from '../utils/countryPreference';
import { CountrySelectorModal } from './CountrySelectorModal';
import { AnnouncementBar } from './AnnouncementBar';
import { ThemeToggleSwitch } from './ThemeToggleSwitch';
import { ProfileDropdownMenu } from './ProfileDropdownMenu';
import { CinverseLogo } from './CinverseLogo';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { DesktopSidebar } from './DesktopSidebar';
import { CineverseMemberCard } from './CineverseMemberCard';
import { MemberCardModal } from './MemberCardModal';
import { PRIMARY_NAV_ITEMS, SECONDARY_NAV_ITEMS, NavEntry } from './navigationConfig';
import { subscribeAppSettings } from '../services/appSettingsService';
import { getAfterDarkHeaderSettings, AfterDarkHeaderSettings } from '../services/afterDarkSettingsService';
import {
  enablePushNotifications,
  getNotificationsFeed,
  getPushSubscriptionState,
  markAllNotificationsRead,
  NOTIFICATION_EVENTS,
  NotificationCategory,
  NotificationItem,
  PushSubscriptionState,
  unsubscribeFromNotifications,
  updateNotificationTopics
} from '../services/pushNotificationService';
import {
  DEFAULT_NOTIFICATION_TOPICS,
  NOTIFICATION_TOPIC_LABELS
} from '../utils/notificationContent';

interface NavbarProps {
  currentTab: string;
  setCurrentTab: (tab: string) => void;
  onSearchClick: () => void;
  movies?: MovieItem[];
  onSelectMovie?: (movie: MovieItem) => void;
  onSearchSubmit?: (query: string) => void;
  onNavigateToCountry?: (slug: string) => void;
  onNavigateToWorldCinema?: () => void;
  onNavigatePath?: (path: string) => void;
  sidebarCollapsed?: boolean;
  onToggleSidebar?: () => void;
}

export const Navbar: React.FC<NavbarProps> = ({
  currentTab,
  setCurrentTab,
  onSearchClick,
  movies = [],
  onSelectMovie,
  onSearchSubmit,
  onNavigateToCountry,
  onNavigateToWorldCinema,
  onNavigatePath,
  sidebarCollapsed = false,
  onToggleSidebar
}) => {
  const { user, watchlist, openAuthModal, signOut, isAdmin } = useAuth();
  const {
    isUniversalPremium,
    membership,
    userNotifications,
    unreadUserNotificationsCount,
    markNotificationRead
  } = useMembership();
  const { theme, themePreference, setThemePreference, toggleTheme } = useTheme();
  const isBasicMember =
    isAdmin ||
    (Boolean(user) &&
      isUniversalPremium &&
      membership.hasDownloadAccess &&
      membership.hasAfterDarkAccess);
  const { canPrompt, isInstalled, isIos, promptInstall } = usePWAInstall();
  const [downloadAppUrl, setDownloadAppUrl] = useState('');
  const [installHint, setInstallHint] = useState<string | null>(null);
  const isLight = theme === 'light';

  const { selectedCountry } = useCountryPreference();
  const [countryModalOpen, setCountryModalOpen] = useState(false);

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [mobileSearchOpen, setMobileSearchOpen] = useState(false);
  const [profileDropdownOpen, setProfileDropdownOpen] = useState(false);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [memberModalOpen, setMemberModalOpen] = useState(false);
  const [isScrolled, setIsScrolled] = useState(false);
  const [brokenSuggestionIds, setBrokenSuggestionIds] = useState<Record<string, boolean>>({});
  const [pushState, setPushState] = useState<PushSubscriptionState | null>(null);
  const [pushBusy, setPushBusy] = useState(false);
  const [pushFeedback, setPushFeedback] = useState<string | null>(null);
  const [notificationsFeed, setNotificationsFeed] = useState<NotificationItem[]>(() =>
    getNotificationsFeed()
  );

  // Live search bar & autocomplete state
  const [searchInput, setSearchInput] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [suggestionsOpen, setSuggestionsOpen] = useState(false);
  const [highlightedIndex, setHighlightedIndex] = useState(-1);

  const dropdownRef = useRef<HTMLDivElement>(null);
  const notificationsRef = useRef<HTMLDivElement>(null);
  const desktopSearchRef = useRef<HTMLDivElement>(null);
  const desktopInputRef = useRef<HTMLInputElement>(null);
  const mobileSearchRef = useRef<HTMLDivElement>(null);
  const mobileInputRef = useRef<HTMLInputElement>(null);

  const [afterDarkHeaderSettings, setAfterDarkHeaderSettings] = useState<AfterDarkHeaderSettings>({
    enabled: true,
    imageUrl: '/assets/aistudio/c574416f-c2ad-42b9-adc8-ffdd626cea83_f932c304.png',
    destinationUrl: '/after-dark',
    buttonSize: 'normal',
    hoverEffect: true,
    updatedAt: ''
  });

  useEffect(() => {
    getAfterDarkHeaderSettings().then(setAfterDarkHeaderSettings).catch(() => {});
    const handleUpdate = (e: Event) => {
      const detail = (e as CustomEvent<AfterDarkHeaderSettings>).detail;
      if (detail) setAfterDarkHeaderSettings(detail);
    };
    window.addEventListener('cineverse_after_dark_settings_updated', handleUpdate as EventListener);
    return () => {
      window.removeEventListener('cineverse_after_dark_settings_updated', handleUpdate as EventListener);
    };
  }, []);

  useEffect(() => {
    const unsubscribe = subscribeAppSettings((settings) => {
      setDownloadAppUrl(settings.downloadAppUrl);
    });
    return unsubscribe;
  }, []);

  useEffect(() => {
    const onScroll = () => setIsScrolled(window.scrollY > 18);
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    void getPushSubscriptionState().then(setPushState);
    const onStateChanged = (e: Event) => {
      const detail = (e as CustomEvent<PushSubscriptionState>).detail;
      if (detail) setPushState(detail);
      else void getPushSubscriptionState().then(setPushState);
    };
    const onFeedUpdated = (e: Event) => {
      const detail = (e as CustomEvent<NotificationItem[]>).detail;
      if (Array.isArray(detail)) setNotificationsFeed(detail);
      else setNotificationsFeed(getNotificationsFeed());
    };
    window.addEventListener(NOTIFICATION_EVENTS.STATE_CHANGED, onStateChanged);
    window.addEventListener(NOTIFICATION_EVENTS.FEED_UPDATED, onFeedUpdated);
    return () => {
      window.removeEventListener(NOTIFICATION_EVENTS.STATE_CHANGED, onStateChanged);
      window.removeEventListener(NOTIFICATION_EVENTS.FEED_UPDATED, onFeedUpdated);
    };
  }, []);

  useEffect(() => {
    const handler = setTimeout(() => {
      setDebouncedQuery(searchInput.trim());
    }, 160);
    return () => clearTimeout(handler);
  }, [searchInput]);

  useEffect(() => {
    if (!mobileMenuOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setMobileMenuOpen(false);
      }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [mobileMenuOpen]);

  const suggestions = useMemo(() => {
    return getLiveSuggestions(movies, debouncedQuery, 6);
  }, [movies, debouncedQuery]);

  const recentPublished = useMemo(() => {
    return movies
      .filter(isPublishedContent)
      .slice()
      .sort((a, b) => {
        const tA = Date.parse(a.updatedAt || a.createdAt || '') || 0;
        const tB = Date.parse(b.updatedAt || b.createdAt || '') || 0;
        if (tB !== tA) return tB - tA;
        return (b.releaseYear || 0) - (a.releaseYear || 0);
      })
      .slice(0, 4);
  }, [movies]);

  const unreadNotificationCount = useMemo(() => {
    const unreadFeed = notificationsFeed.filter(n => !n.read).length;
    const baseCount =
      unreadFeed > 0
        ? unreadFeed
        : notificationsFeed.length === 0
          ? Math.min(3, recentPublished.length)
          : 0;
    return baseCount + unreadUserNotificationsCount;
  }, [notificationsFeed, recentPublished.length, unreadUserNotificationsCount]);

  const handleTogglePushSubscription = async () => {
    setPushBusy(true);
    setPushFeedback(null);
    try {
      if (pushState?.subscribed) {
        const next = await unsubscribeFromNotifications();
        setPushState(next);
        setPushFeedback('Unsubscribed from release alerts.');
      } else {
        const next = await enablePushNotifications(pushState?.topics);
        setPushState(next);
        setPushFeedback(next.statusMessage || (next.subscribed ? 'Notifications enabled!' : 'Permission not granted.'));
      }
    } finally {
      setPushBusy(false);
    }
  };

  const handleToggleTopic = async (topic: NotificationCategory) => {
    const currentTopics = pushState?.topics || [...DEFAULT_NOTIFICATION_TOPICS];
    const exists = currentTopics.includes(topic);
    const nextTopics = exists
      ? currentTopics.filter(t => t !== topic)
      : [...currentTopics, topic];
    if (nextTopics.length === 0) return;
    const updated = await updateNotificationTopics(nextTopics);
    setPushState(updated);
  };

  useEffect(() => {
    if (debouncedQuery.length > 0 && suggestions.length > 0) {
      setSuggestionsOpen(true);
      setHighlightedIndex(-1);
    } else {
      setSuggestionsOpen(false);
    }
  }, [debouncedQuery, suggestions.length]);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      const target = event.target as Node;
      if (dropdownRef.current && !dropdownRef.current.contains(target)) {
        setProfileDropdownOpen(false);
      }
      if (notificationsRef.current && !notificationsRef.current.contains(target)) {
        setNotificationsOpen(false);
      }
      const inDesktopSearch = desktopSearchRef.current?.contains(target);
      const inMobileSearch = mobileSearchRef.current?.contains(target);
      if (!inDesktopSearch && !inMobileSearch) {
        setSuggestionsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const handleFallbackDownloadClick = async () => {
    if (canPrompt) {
      await promptInstall();
      setInstallHint(null);
      return;
    }
    if (isInstalled) {
      setInstallHint('CINEVERSE is already installed on your device.');
    } else if (isIos) {
      setInstallHint('In Safari, tap Share then choose "Add to Home Screen".');
    } else {
      setInstallHint('App download link is not configured yet. Use your browser menu to install CINEVERSE.');
    }
    setTimeout(() => setInstallHint(null), 5000);
  };

  const handleNavigateEntry = (entry: NavEntry) => {
    setMobileMenuOpen(false);
    setMobileSearchOpen(false);
    setNotificationsOpen(false);
    if (entry.action === 'country-modal') {
      setCountryModalOpen(true);
      return;
    }
    if (entry.id === 'country-tv') {
      if (onNavigatePath) onNavigatePath('/world-cinema');
      else if (onNavigateToWorldCinema) onNavigateToWorldCinema();
      else setCurrentTab('world-cinema');
      return;
    }
    if (entry.id === 'live-tv') {
      if (onNavigatePath) onNavigatePath('/world-cinema#live');
      else if (onNavigateToWorldCinema) onNavigateToWorldCinema();
      else setCurrentTab('world-cinema');
      return;
    }
    setCurrentTab(entry.id);
  };

  const handleSubmitSearch = () => {
    setSuggestionsOpen(false);
    setMobileSearchOpen(false);
    if (onSearchSubmit) {
      onSearchSubmit(searchInput);
    } else {
      onSearchClick();
    }
  };

  const handleSelectSuggestion = (item: MovieItem) => {
    setSuggestionsOpen(false);
    setMobileSearchOpen(false);
    setNotificationsOpen(false);
    if (onSelectMovie) {
      onSelectMovie(item);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setHighlightedIndex(prev => (prev < suggestions.length - 1 ? prev + 1 : 0));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setHighlightedIndex(prev => (prev > 0 ? prev - 1 : suggestions.length - 1));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (highlightedIndex >= 0 && suggestions[highlightedIndex]) {
        handleSelectSuggestion(suggestions[highlightedIndex]);
      } else {
        handleSubmitSearch();
      }
    } else if (e.key === 'Escape') {
      setSuggestionsOpen(false);
      setMobileSearchOpen(false);
    }
  };

  const handleClearSearch = (isMobile = false) => {
    setSearchInput('');
    setDebouncedQuery('');
    setSuggestionsOpen(false);
    if (isMobile) {
      mobileInputRef.current?.focus();
    } else {
      desktopInputRef.current?.focus();
    }
  };

  const renderSuggestionsDropdown = (isMobile = false) => {
    if (!suggestionsOpen && !(debouncedQuery.length > 0 && isMobile)) return null;

    return (
      <div
        className={`${
          isMobile
            ? 'mt-2 w-full'
            : 'absolute left-0 mt-2 w-full min-w-[320px] max-w-[460px]'
        } ${
          isLight
            ? 'bg-white border-[#8B5CF6]/20 shadow-2xl shadow-violet-950/10'
            : 'bg-[#110E1A] border-[#8B5CF6]/25 shadow-2xl shadow-black/90'
        } border rounded-2xl overflow-hidden z-50`}
      >
        <div
          className={`px-3.5 py-2.5 border-b flex items-center justify-between text-[11px] ${
            isLight ? 'border-slate-200/80 text-slate-500' : 'border-white/10 text-[#B8B4BC]'
          }`}
        >
          <span className="font-semibold uppercase tracking-wider text-[10px]">
            Instant Catalog Matches
          </span>
          <span className="font-mono">{suggestions.length} found</span>
        </div>

        {suggestions.length === 0 ? (
          <div className={`px-4 py-5 text-center text-xs ${isLight ? 'text-slate-500' : 'text-[#B8B4BC]'}`}>
            No instant matches for &quot;{debouncedQuery}&quot;. Press Enter to run full search.
          </div>
        ) : (
          <div className={`flex flex-col divide-y max-h-[55vh] overflow-y-auto ${isLight ? 'divide-slate-100' : 'divide-white/5'}`}>
            {suggestions.map((item, idx) => (
              <button
                key={item.id}
                type="button"
                onClick={() => handleSelectSuggestion(item)}
                onMouseEnter={() => setHighlightedIndex(idx)}
                className={`flex items-center gap-3 p-3 text-left transition-colors min-h-[56px] ${
                  highlightedIndex === idx
                    ? 'bg-[#8B5CF6]/15'
                    : isLight
                      ? 'hover:bg-violet-50/80'
                      : 'hover:bg-white/5'
                }`}
              >
                {item.posterUrl && !brokenSuggestionIds[item.id] ? (
                  <img
                    src={getOptimizedImageUrl(item.posterUrl, 120)}
                    alt={getDescriptivePosterAlt(item)}
                    width={40}
                    height={58}
                    loading="lazy"
                    decoding="async"
                    onError={() => setBrokenSuggestionIds(prev => ({ ...prev, [item.id]: true }))}
                    className="w-10 h-14 rounded-lg object-cover shrink-0 bg-[#19151B]"
                    referrerPolicy="no-referrer"
                  />
                ) : (
                  <div
                    className={`w-10 h-14 rounded-lg border flex items-center justify-center shrink-0 ${
                      isLight ? 'bg-slate-100 border-black/10' : 'bg-[#19151B] border-white/10'
                    }`}
                  >
                    <Film className="w-4 h-4 text-[#B8B4BC]" />
                  </div>
                )}

                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between gap-2">
                    <h4 className={`text-xs font-bold truncate ${isLight ? 'text-slate-900' : 'text-white'}`}>
                      {item.title}
                    </h4>
                    <span className="text-[10px] px-1.5 py-0.5 rounded bg-[#8B5CF6]/15 text-[#8B5CF6] uppercase font-mono shrink-0 font-semibold">
                      {item.type === 'tv' ? 'TV' : 'Movie'}
                    </span>
                  </div>
                  <div className={`flex items-center gap-2 text-[11px] mt-1 ${isLight ? 'text-slate-500' : 'text-[#B8B4BC]'}`}>
                    <span>{item.releaseYear}</span>
                    <span aria-hidden="true">·</span>
                    <span className="flex items-center gap-0.5 text-amber-500 font-semibold">
                      <Star className="w-3 h-3 fill-amber-500" />
                      {item.imdbRating}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="truncate">{(item.genres || []).slice(0, 2).join(', ')}</span>
                  </div>
                </div>
              </button>
            ))}
          </div>
        )}

        <button
          type="button"
          onClick={handleSubmitSearch}
          className={`w-full py-3 px-4 text-xs font-semibold flex items-center justify-between transition-colors border-t min-h-[44px] ${
            isLight
              ? 'bg-violet-50/70 hover:bg-[#7C3AED] text-slate-900 hover:text-white border-slate-200/80'
              : 'bg-[#161221] hover:bg-[#7C3AED] text-white border-white/10'
          }`}
        >
          <span className="truncate">View all results for &quot;{debouncedQuery}&quot;</span>
          <ArrowRight className="w-3.5 h-3.5 shrink-0" />
        </button>
      </div>
    );
  };

  const renderDrawerNavItem = (entry: NavEntry) => {
    const Icon = entry.icon;
    const isActive =
      currentTab === entry.id ||
      (entry.id === 'categories' && currentTab === 'trending');

    return (
      <a
        key={entry.id}
        href={entry.href}
        aria-current={isActive ? 'page' : undefined}
        onClick={(e) => {
          if (!e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey && e.button === 0) {
            e.preventDefault();
            handleNavigateEntry(entry);
          }
        }}
        className={`text-left py-2.5 px-3.5 rounded-xl text-sm font-semibold transition-all min-h-[44px] flex items-center justify-between ${
          isActive
            ? 'bg-gradient-to-r from-[#7C3AED] via-[#8B5CF6] to-[#6366F1]/90 text-white font-bold shadow-[0_6px_16px_-6px_rgba(124,58,237,0.55)]'
            : isLight
              ? 'text-slate-700 hover:bg-[#8B5CF6]/10 hover:text-[#6D28D9]'
              : 'text-[#D4D0E2] hover:bg-white/[0.06] hover:text-white'
        }`}
      >
        <span className="flex items-center gap-3 min-w-0">
          <Icon className="w-4 h-4 shrink-0" />
          <span className="truncate">{entry.label}</span>
        </span>
        {entry.id === 'watchlist' && watchlist.length > 0 && (
          <span
            className={`text-xs px-2 py-0.5 rounded-full tabular-nums ${
              isActive
                ? 'bg-white/20 text-white'
                : isLight
                  ? 'bg-[#8B5CF6]/15 text-[#6D28D9]'
                  : 'bg-white/15 text-white'
            }`}
          >
            {watchlist.length}
          </span>
        )}
      </a>
    );
  };

  return (
    <>
      {/* Fixed Collapsible Left Vertical Sidebar (Tablet, Laptop, Chromebook, Desktop) */}
      <DesktopSidebar
        collapsed={sidebarCollapsed}
        onToggleCollapse={onToggleSidebar || (() => {})}
        currentTab={currentTab}
        watchlistCount={watchlist.length}
        isAdmin={isAdmin}
        onNavigateEntry={handleNavigateEntry}
        onOpenAdmin={() => setCurrentTab('admin')}
        downloadUrl={downloadAppUrl}
        onFallbackDownloadClick={() => { void handleFallbackDownloadClick(); }}
        downloadHint={installHint}
      />

      {/* Sticky Top Utility Header */}
      <header
        data-testid="global-top-header"
        className={`cv-topbar-surface sticky top-0 inset-x-0 z-30 w-full transition-all duration-200 border-b backdrop-blur-xl ${
          isLight
            ? isScrolled
              ? 'bg-[#FAF8FF]/92 border-[#8B5CF6]/20 shadow-[0_8px_24px_-12px_rgba(109,40,217,0.16)]'
              : 'bg-[#FAF8FF]/85 border-[#8B5CF6]/15'
            : isScrolled
              ? 'bg-[#090710]/94 border-[#8B5CF6]/25 shadow-[0_8px_28px_rgba(0,0,0,0.85)]'
              : 'bg-[#0B0914]/86 border-white/[0.08]'
        }`}
      >
        <div className="w-full max-w-[1600px] mx-auto px-3 sm:px-5 lg:px-6 xl:px-8 py-2.5">
          <div className="flex items-center justify-between gap-2 sm:gap-3 lg:gap-3.5 min-w-0">
            {/* Mobile Left: Hamburger + Official CINEVERSE Logo (< md) */}
            <div className="flex items-center gap-1.5 min-[390px]:gap-2 min-w-0 md:hidden">
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(true);
                  setMobileSearchOpen(false);
                  setNotificationsOpen(false);
                  setProfileDropdownOpen(false);
                }}
                aria-label="Open navigation menu"
                data-testid="mobile-hamburger-btn"
                className={`rounded-xl transition-colors h-9 w-9 flex items-center justify-center border shrink-0 cursor-pointer active:scale-[0.95] ${
                  isLight
                    ? 'bg-white text-slate-800 hover:bg-violet-50 border-[#8B5CF6]/25 shadow-sm'
                    : 'bg-[#14111F] hover:bg-[#1D182C] border-[#8B5CF6]/30 text-white'
                }`}
              >
                <Menu className="w-[18px] h-[18px]" />
              </button>

              <a
                href="/"
                aria-label="CINEVERSE Home"
                onClick={(e) => {
                  if (!e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey && e.button === 0) {
                    e.preventDefault();
                    setCurrentTab('home');
                    setMobileMenuOpen(false);
                    setMobileSearchOpen(false);
                  }
                }}
                className="flex items-center min-w-0 shrink focus:outline-none focus-visible:ring-2 focus-visible:ring-[#8B5CF6] rounded-md"
              >
                <CinverseLogo
                  variant="auto"
                  alt="CINEVERSE"
                  className="h-[24px] min-[390px]:h-[27px] min-[420px]:h-8 w-auto max-w-[108px] min-[390px]:max-w-[128px] min-[420px]:max-w-[150px]"
                />
              </a>
            </div>

            {/* Desktop / Tablet Left: Expanded Pill Search Bar (md+) */}
            <div
              className="relative hidden md:block flex-1 min-w-[160px] max-w-[340px] lg:max-w-[230px] xl:max-w-[320px] 2xl:max-w-[420px]"
              ref={desktopSearchRef}
            >
              <div
                className={`flex items-center rounded-full border h-10 px-3.5 transition-all duration-200 ${
                  isLight
                    ? 'bg-white/95 border-[#8B5CF6]/25 hover:border-[#8B5CF6]/45 focus-within:border-[#7C3AED] focus-within:ring-2 focus-within:ring-[#8B5CF6]/20 shadow-[0_4px_14px_-6px_rgba(109,40,217,0.14)]'
                    : 'bg-[#120F1D]/90 border-[#8B5CF6]/30 hover:border-[#8B5CF6]/55 focus-within:border-[#A78BFA] focus-within:ring-2 focus-within:ring-[#8B5CF6]/25 shadow-[0_4px_18px_-6px_rgba(0,0,0,0.65)]'
                }`}
              >
                <Search
                  className={`w-4 h-4 mr-2.5 shrink-0 pointer-events-none ${
                    isLight ? 'text-[#7C3AED]' : 'text-[#A78BFA]'
                  }`}
                  strokeWidth={2.2}
                  aria-hidden="true"
                />
                <input
                  ref={desktopInputRef}
                  type="text"
                  inputMode="search"
                  enterKeyHint="search"
                  value={searchInput}
                  onChange={(e) => setSearchInput(e.target.value)}
                  onFocus={() => {
                    if (suggestions.length > 0) setSuggestionsOpen(true);
                  }}
                  onKeyDown={handleKeyDown}
                  placeholder="Search movies, TV shows..."
                  aria-label="Search movies, TV shows"
                  className={`w-full min-w-0 flex-1 bg-transparent text-[13px] focus:outline-none ${
                    isLight
                      ? 'text-slate-900 placeholder-slate-400'
                      : 'text-white placeholder-[#9B96AC]'
                  }`}
                />

                {searchInput && (
                  <button
                    type="button"
                    onClick={() => handleClearSearch(false)}
                    aria-label="Clear Search"
                    className={`p-1 rounded-full transition-colors shrink-0 cursor-pointer ${
                      isLight
                        ? 'text-slate-400 hover:text-slate-700'
                        : 'text-[#9B96AC] hover:text-white'
                    }`}
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              {renderSuggestionsDropdown(false)}
            </div>

            {/* Desktop / PC: CINEVERSE Member Card spanning between Search Bar and After Dark 18+ */}
            <CineverseMemberCard
              user={user}
              isAdmin={isAdmin}
              isBasicMember={isBasicMember}
              variant="header"
              onClick={() => {
                setNotificationsOpen(false);
                setProfileDropdownOpen(false);
                setSuggestionsOpen(false);
                setMemberModalOpen(true);
              }}
              className="hidden lg:flex flex-1 min-w-[172px] max-w-[460px]"
            />

            {/* Right Controls */}
            <div className="flex items-center gap-1.5 min-[420px]:gap-2 sm:gap-2.5 shrink-0">
              {/* Mobile Search Trigger (< md) */}
              <button
                type="button"
                onClick={() => {
                  const next = !mobileSearchOpen;
                  setMobileSearchOpen(next);
                  setMobileMenuOpen(false);
                  setNotificationsOpen(false);
                  if (next) {
                    setTimeout(() => mobileInputRef.current?.focus(), 60);
                  }
                }}
                aria-label={mobileSearchOpen ? 'Close search bar' : 'Open search bar'}
                aria-expanded={mobileSearchOpen}
                className={`md:hidden rounded-full transition-colors w-9 h-9 flex items-center justify-center shrink-0 border cursor-pointer ${
                  mobileSearchOpen
                    ? 'bg-[#7C3AED] text-white border-[#7C3AED]'
                    : isLight
                      ? 'bg-white text-slate-700 border-[#8B5CF6]/25 hover:bg-violet-50'
                      : 'bg-[#14111F] text-white border-[#8B5CF6]/30 hover:bg-[#1D182C]'
                }`}
              >
                {mobileSearchOpen ? (
                  <X className="w-4 h-4 shrink-0" />
                ) : (
                  <Search className="w-4 h-4 shrink-0" />
                )}
              </button>

              {/* Mobile Compact Theme Switch (< md) matching mobile screenshot */}
              <div className="md:hidden">
                <ThemeToggleSwitch compactOnMobile />
              </div>

              {/* After Dark Desktop Header Image Button */}
              {afterDarkHeaderSettings.enabled && (
                <a
                  href={afterDarkHeaderSettings.destinationUrl || '/after-dark'}
                  onClick={(e) => {
                    if (!e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey && e.button === 0) {
                      e.preventDefault();
                      const targetUrl = afterDarkHeaderSettings.destinationUrl || '/after-dark';
                      if (onNavigatePath) {
                        onNavigatePath(targetUrl);
                      } else {
                        window.location.href = targetUrl;
                      }
                    }
                  }}
                  aria-label="CINEVERSE After Dark"
                  title="CINEVERSE After Dark (18+)"
                  className={`hidden md:inline-flex items-center justify-center rounded-2xl overflow-hidden transition-all shrink-0 cursor-pointer ${
                    afterDarkHeaderSettings.buttonSize === 'compact' ? 'h-7 px-1' : 'h-9 px-1.5'
                  } ${
                    afterDarkHeaderSettings.hoverEffect
                      ? 'hover:scale-105 hover:shadow-[0_0_22px_rgba(124,58,237,0.85)]'
                      : ''
                  }`}
                >
                  <img
                    src={afterDarkHeaderSettings.imageUrl || '/assets/aistudio/c574416f-c2ad-42b9-adc8-ffdd626cea83_f932c304.png'}
                    alt="After Dark"
                    className="h-full w-auto object-contain max-h-[36px] drop-shadow-[0_2px_10px_rgba(124,58,237,0.5)]"
                  />
                </a>
              )}

              {/* Desktop / Tablet Top-Right Install App / Download CTA (md+) */}
              {downloadAppUrl ? (
                <a
                  href={downloadAppUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  data-testid="topbar-install-app-link"
                  className="hidden md:inline-flex items-center gap-1.5 px-3.5 h-9 rounded-full bg-gradient-to-r from-[#7C3AED] to-[#6D28D9] text-white text-xs font-bold shadow-[0_6px_18px_-5px_rgba(124,58,237,0.55)] hover:brightness-110 active:scale-[0.98] transition-all shrink-0"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Install App</span>
                </a>
              ) : (
                <button
                  type="button"
                  onClick={() => { void handleFallbackDownloadClick(); }}
                  data-testid="topbar-install-app-btn"
                  className="hidden md:inline-flex items-center gap-1.5 px-3.5 h-9 rounded-full bg-gradient-to-r from-[#7C3AED] to-[#6D28D9] text-white text-xs font-bold shadow-[0_6px_18px_-5px_rgba(124,58,237,0.55)] hover:brightness-110 active:scale-[0.98] transition-all shrink-0 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Install App</span>
                </button>
              )}

              {/* Notification Bell Popover */}
              <div className="relative" ref={notificationsRef}>
                <button
                  type="button"
                  onClick={() => {
                    const opening = !notificationsOpen;
                    setNotificationsOpen(opening);
                    setProfileDropdownOpen(false);
                    if (opening) {
                      setNotificationsFeed(markAllNotificationsRead());
                    }
                  }}
                  aria-label="Notifications and release alerts"
                  className={`relative w-9 h-9 rounded-full flex items-center justify-center transition-colors border cursor-pointer ${
                    notificationsOpen
                      ? 'bg-[#7C3AED] border-[#7C3AED] text-white'
                      : isLight
                        ? 'bg-white text-slate-700 hover:bg-violet-50 border-[#8B5CF6]/20 shadow-sm'
                        : 'bg-[#14111F] hover:bg-[#1E192E] border-white/15 text-white/90 hover:text-white'
                  }`}
                >
                  <Bell className="w-4 h-4" />
                  {unreadNotificationCount > 0 && (
                    <span
                      className={`absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-[#7C3AED] border-2 text-[10px] font-extrabold text-white flex items-center justify-center tabular-nums ${
                        isLight ? 'border-[#FAF8FF]' : 'border-[#0B0914]'
                      }`}
                    >
                      {unreadNotificationCount}
                    </span>
                  )}
                </button>

                {notificationsOpen && (
                  <div
                    className={`fixed inset-x-3 top-[64px] sm:inset-x-auto sm:top-auto sm:absolute sm:right-0 sm:mt-2.5 w-auto sm:w-96 border rounded-2xl p-3.5 shadow-2xl z-50 flex flex-col gap-3 max-h-[75vh] overflow-y-auto ${
                      isLight
                        ? 'bg-white border-slate-200 text-slate-900'
                        : 'bg-[#101015] border-white/15 text-white'
                    }`}
                  >
                    <div className="rounded-xl p-3 bg-[#17171F] border border-white/10 flex flex-col gap-2 text-white">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          {pushState?.subscribed ? (
                            <Bell className="w-4 h-4 text-emerald-400 shrink-0" />
                          ) : (
                            <BellOff className="w-4 h-4 text-[#8B5CF6] shrink-0" />
                          )}
                          <div className="min-w-0">
                            <div className="text-xs font-bold truncate">
                              {pushState?.subscribed ? 'Device Push Alerts Active' : 'Release Push Alerts'}
                            </div>
                            {pushState?.capabilities && (
                              <div className="text-[10px] text-[#B8B4BC] truncate">
                                {pushState.subscribed
                                  ? `${pushState.capabilities.browserName} (${pushState.capabilities.platformName})`
                                  : pushState.capabilities.requiresPwaInstallForPush
                                    ? 'iOS requires Add to Home Screen'
                                    : 'No account required'}
                              </div>
                            )}
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={handleTogglePushSubscription}
                          disabled={pushBusy}
                          className={`px-3 py-1 rounded-full text-[11px] font-bold transition-colors shrink-0 ${
                            pushState?.subscribed
                              ? 'bg-white/10 hover:bg-red-600/30 border border-white/20 text-white'
                              : 'bg-[#7C3AED] hover:bg-[#6D28D9] text-white'
                          }`}
                        >
                          {pushBusy
                            ? 'Updating...'
                            : pushState?.subscribed
                              ? 'Unsubscribe'
                              : 'Enable Alerts'}
                        </button>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5">
                        {NOTIFICATION_TOPIC_LABELS.map(cat => {
                          const checked = (pushState?.topics || DEFAULT_NOTIFICATION_TOPICS).includes(cat.id);
                          return (
                            <button
                              key={cat.id}
                              type="button"
                              onClick={() => handleToggleTopic(cat.id)}
                              className={`px-2 py-0.5 rounded-full text-[10px] font-semibold border transition-colors flex items-center gap-1 ${
                                checked
                                  ? 'bg-[#8B5CF6]/20 border-[#8B5CF6]/70 text-white'
                                  : 'bg-white/5 border-white/10 text-white/55'
                              }`}
                            >
                              {checked && <Check className="w-2.5 h-2.5 text-[#A78BFA]" />}
                              <span>{cat.label}</span>
                            </button>
                          );
                        })}
                      </div>

                      {pushState?.capabilities?.requiresPwaInstallForPush && !pushFeedback && (
                        <p className="text-[11px] text-amber-300 leading-snug">
                          {pushState.capabilities.limitationNote}
                        </p>
                      )}

                      {pushFeedback && (
                        <p className="text-[11px] text-slate-300 leading-snug">{pushFeedback}</p>
                      )}
                    </div>

                    {user && userNotifications.length > 0 && (
                      <div
                        className={`rounded-xl border p-2.5 flex flex-col gap-1.5 ${
                          isLight
                            ? 'bg-violet-50/75 border-[#8B5CF6]/20'
                            : 'bg-[#171224] border-[#8B5CF6]/30'
                        }`}
                      >
                        <div className="flex items-center justify-between px-1">
                          <span className="text-[11px] font-bold uppercase tracking-wider text-[#A855F7] flex items-center gap-1.5">
                            <Bell className="w-3.5 h-3.5" />
                            <span>Updates &amp; Release Alerts</span>
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              setNotificationsOpen(false);
                              setCurrentTab('subscription');
                            }}
                            className="text-[11px] font-semibold text-[#8B5CF6] hover:underline cursor-pointer"
                          >
                            View Status →
                          </button>
                        </div>

                        <div className="flex flex-col gap-1 max-h-56 overflow-y-auto">
                          {userNotifications.slice(0, 8).map((n) => {
                            const isMovieRelease = n.type === 'movie_available';
                            return (
                              <button
                                key={n.id}
                                type="button"
                                onClick={() => {
                                  void markNotificationRead(n.id);
                                  setNotificationsOpen(false);
                                  if (isMovieRelease && n.actionUrl) {
                                    if (onNavigatePath) {
                                      onNavigatePath(n.actionUrl);
                                    } else if (typeof window !== 'undefined') {
                                      window.location.assign(n.actionUrl);
                                    }
                                  } else {
                                    setCurrentTab('subscription');
                                  }
                                }}
                                className={`w-full text-left rounded-lg p-2 border transition-colors cursor-pointer flex items-start gap-2.5 ${
                                  !n.read
                                    ? isLight
                                      ? 'bg-white border-[#7C3AED]/30 shadow-xs'
                                      : 'bg-[#211838] border-[#8B5CF6]/45'
                                    : isLight
                                      ? 'bg-white/60 border-slate-200/70 opacity-85'
                                      : 'bg-white/[0.03] border-white/10 opacity-80'
                                }`}
                              >
                                {isMovieRelease && n.moviePoster && (
                                  <img
                                    src={n.moviePoster}
                                    alt={n.movieTitle || n.title}
                                    className="w-9 h-13 rounded-md object-cover border border-white/15 shrink-0"
                                    referrerPolicy="no-referrer"
                                  />
                                )}
                                <div className="min-w-0 flex-1">
                                  <div className="flex items-center justify-between gap-2">
                                    <span className="text-xs font-bold truncate">{n.title}</span>
                                    {!n.read && (
                                      <span className="w-2 h-2 rounded-full bg-[#A855F7] shrink-0" />
                                    )}
                                  </div>
                                  <p
                                    className={`text-[11px] line-clamp-2 mt-0.5 ${
                                      isLight ? 'text-slate-600' : 'text-[#C4BED2]'
                                    }`}
                                  >
                                    {n.message}
                                  </p>
                                  <div className="flex items-center justify-between gap-2 mt-1">
                                    <span className="text-[10px] text-[#8B5CF6] font-mono">
                                      {formatMembershipDate(n.createdAt)}
                                    </span>
                                    {isMovieRelease && n.actionUrl && (
                                      <span className="text-[10px] font-bold text-[#A855F7]">
                                        Watch Now →
                                      </span>
                                    )}
                                  </div>
                                </div>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    <div className="flex items-center justify-between px-1">
                      <span className="text-xs font-bold uppercase tracking-wider text-[#8B5CF6]">
                        {notificationsFeed.length > 0 ? 'Recent Alerts & Releases' : 'Latest on CINEVERSE'}
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          setNotificationsOpen(false);
                          setCurrentTab('trending');
                        }}
                        className={`text-[11px] font-semibold ${
                          isLight ? 'text-slate-600 hover:text-slate-900' : 'text-[#B8B4BC] hover:text-white'
                        }`}
                      >
                        View Trending →
                      </button>
                    </div>

                    {notificationsFeed.length > 0 && (
                      <div className="flex flex-col divide-y divide-white/10 max-h-48 overflow-y-auto">
                        {notificationsFeed.slice(0, 5).map(notif => (
                          <button
                            key={notif.id}
                            type="button"
                            onClick={() => {
                              setNotificationsOpen(false);
                              window.dispatchEvent(
                                new CustomEvent(NOTIFICATION_EVENTS.NAVIGATE, {
                                  detail: { url: notif.url || '/' }
                                })
                              );
                            }}
                            className="flex items-center gap-3 py-2 px-1.5 rounded-lg hover:bg-white/5 text-left transition-colors"
                          >
                            {notif.posterUrl ? (
                              <img
                                src={getOptimizedImageUrl(notif.posterUrl, 100)}
                                alt={notif.title}
                                className="w-9 h-12 rounded object-cover shrink-0 bg-neutral-900"
                                referrerPolicy="no-referrer"
                              />
                            ) : (
                              <div className="w-9 h-12 rounded bg-neutral-900 flex items-center justify-center shrink-0">
                                <Bell className="w-4 h-4 text-[#8B5CF6]" />
                              </div>
                            )}
                            <div className="min-w-0 flex-1">
                              <div className="text-xs font-bold truncate">{notif.title}</div>
                              <div className="text-[11px] text-[#B8B4BC] line-clamp-1">{notif.message}</div>
                            </div>
                          </button>
                        ))}
                      </div>
                    )}

                    <div className="rounded-2xl overflow-hidden">
                      <AnnouncementBar compact onNavigatePath={onNavigatePath} />
                    </div>

                    <div className="flex flex-col divide-y divide-white/10">
                      {recentPublished.map(item => (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => handleSelectSuggestion(item)}
                          className="flex items-center gap-3 py-2 px-1.5 rounded-lg hover:bg-white/5 text-left transition-colors"
                        >
                          {item.posterUrl ? (
                            <img
                              src={getOptimizedImageUrl(item.posterUrl, 100)}
                              alt={item.title}
                              className="w-9 h-12 rounded object-cover shrink-0 bg-neutral-900"
                              referrerPolicy="no-referrer"
                            />
                          ) : (
                            <div className="w-9 h-12 rounded bg-neutral-900 flex items-center justify-center shrink-0">
                              <Film className="w-4 h-4 text-[#8B5CF6]" />
                            </div>
                          )}
                          <div className="min-w-0 flex-1">
                            <div className="text-xs font-bold truncate">{item.title}</div>
                            <div className="text-[11px] text-[#B8B4BC] truncate">
                              {item.releaseYear} · {(item.genres || []).slice(0, 2).join(', ')}
                            </div>
                          </div>
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {/* User Profile / Purple Avatar Circle + Chevron */}
              <div className="relative" ref={dropdownRef}>
                <button
                  type="button"
                  onClick={() => {
                    setProfileDropdownOpen(prev => !prev);
                    setNotificationsOpen(false);
                  }}
                  aria-label={user ? 'User Profile Menu' : 'Account and Preferences Menu'}
                  className="flex items-center gap-1 rounded-full focus:outline-none focus-visible:ring-2 focus-visible:ring-[#8B5CF6] group cursor-pointer"
                >
                  {user?.avatar ? (
                    <img
                      src={user.avatar}
                      alt={`${user.name} profile avatar`}
                      width={36}
                      height={36}
                      decoding="async"
                      className="w-8 h-8 min-[420px]:w-9 min-[420px]:h-9 rounded-full object-cover border-2 border-[#8B3DFF] group-hover:border-[#A78BFA] transition-colors"
                      referrerPolicy="no-referrer"
                    />
                  ) : (
                    <div className="w-8 h-8 min-[420px]:w-9 min-[420px]:h-9 rounded-full bg-gradient-to-br from-[#7C3AED] to-[#6366F1] border border-white/25 flex items-center justify-center text-xs sm:text-sm font-black text-white transition-all group-hover:brightness-110">
                      {user ? (user.name?.[0] || user.email?.[0] || 'C').toUpperCase() : 'C'}
                    </div>
                  )}
                  <ChevronDown
                    className={`hidden sm:block w-3.5 h-3.5 ${
                      isLight ? 'text-slate-700' : 'text-white/80'
                    } transition-colors`}
                  />
                </button>

                {profileDropdownOpen && (
                  <ProfileDropdownMenu
                    user={user}
                    watchlist={watchlist}
                    isLight={isLight}
                    isAdmin={isAdmin}
                    selectedCountry={selectedCountry}
                    setCurrentTab={setCurrentTab}
                    setProfileDropdownOpen={setProfileDropdownOpen}
                    setCountryModalOpen={setCountryModalOpen}
                    toggleTheme={toggleTheme}
                    signOut={signOut}
                    openAuthModal={openAuthModal}
                  />
                )}
              </div>
            </div>
          </div>

          {/* Dedicated Full-Width Mobile Search Bar (< md) */}
          {mobileSearchOpen && (
            <div
              ref={mobileSearchRef}
              className={`md:hidden pt-3 pb-1 border-t mt-2.5 ${
                isLight ? 'border-[#8B5CF6]/15' : 'border-white/10'
              }`}
            >
              <div
                className={`relative flex items-center rounded-full border h-11 px-3.5 transition-colors duration-150 ${
                  isLight
                    ? 'bg-white border-[#8B5CF6]/35 focus-within:border-[#7C3AED]'
                    : 'bg-[#120F1D] border-[#8B5CF6]/40 focus-within:border-[#A78BFA]'
                }`}
              >
                <Search
                  className={`w-4 h-4 mr-2.5 shrink-0 pointer-events-none ${
                    isLight ? 'text-[#7C3AED]' : 'text-[#A78BFA]'
                  }`}
                  strokeWidth={2.2}
                  aria-hidden="true"
                />
                <input
                  ref={mobileInputRef}
                  type="text"
                  inputMode="search"
                  enterKeyHint="search"
                  value={searchInput}
                  onChange={(e) => setSearchInput(e.target.value)}
                  onKeyDown={handleKeyDown}
                  placeholder="Search movies, TV shows..."
                  aria-label="Search movies, TV shows"
                  className={`w-full min-w-0 flex-1 bg-transparent text-base sm:text-sm pr-2 focus:outline-none ${
                    isLight
                      ? 'text-slate-900 placeholder-slate-400'
                      : 'text-white placeholder-[#9B96AC]'
                  }`}
                />
                {searchInput && (
                  <button
                    type="button"
                    onClick={() => handleClearSearch(true)}
                    aria-label="Clear mobile search"
                    className={`p-1.5 mr-1 flex items-center justify-center transition-colors shrink-0 cursor-pointer ${
                      isLight ? 'text-slate-400 hover:text-slate-700' : 'text-[#9B96AC] hover:text-white'
                    }`}
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleSubmitSearch}
                  aria-label="Search Movies and TV Shows"
                  className="h-8 px-3.5 rounded-full bg-gradient-to-r from-[#7C3AED] to-[#6D28D9] text-white text-xs font-bold transition-all shrink-0 flex items-center justify-center cursor-pointer"
                >
                  Search
                </button>
              </div>

              {renderSuggestionsDropdown(true)}
            </div>
          )}
        </div>
      </header>

      {/* Mobile Slide-In Navigation Drawer (< md) */}
      <div
        aria-hidden={!mobileMenuOpen}
        className={`md:hidden fixed inset-0 z-50 transition-opacity duration-300 ${
          mobileMenuOpen ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'
        }`}
      >
        {/* Backdrop overlay */}
        <div
          onClick={() => setMobileMenuOpen(false)}
          data-testid="mobile-drawer-backdrop"
          className="absolute inset-0 bg-black/60 backdrop-blur-sm"
        />

        {/* Slide-in Drawer Panel */}
        <nav
          aria-label="Mobile navigation drawer"
          data-testid="mobile-slide-drawer"
          className={`relative z-10 h-full w-[290px] max-w-[85vw] border-r flex flex-col shadow-2xl transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
            mobileMenuOpen ? 'translate-x-0' : '-translate-x-full'
          } ${
            isLight
              ? 'bg-gradient-to-b from-white via-[#FAF7FF] to-[#F3ECFF] border-[#8B5CF6]/20 text-slate-900'
              : 'bg-gradient-to-b from-[#0E0B18] via-[#0A0812] to-[#07060B] border-[#8B5CF6]/25 text-white'
          }`}
        >
          {/* Drawer Brand Header */}
          <div
            className={`shrink-0 flex items-center justify-between px-4 py-3.5 border-b ${
              isLight ? 'border-[#8B5CF6]/15' : 'border-white/[0.08]'
            }`}
          >
            <a
              href="/"
              aria-label="CINEVERSE Home"
              onClick={(e) => {
                if (!e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey && e.button === 0) {
                  e.preventDefault();
                  handleNavigateEntry(PRIMARY_NAV_ITEMS[0]);
                }
              }}
            >
              <CinverseLogo variant="auto" alt="CINEVERSE" className="h-8 w-auto max-w-[160px]" />
            </a>
            <button
              type="button"
              onClick={() => setMobileMenuOpen(false)}
              aria-label="Close mobile drawer"
              data-testid="mobile-drawer-close-btn"
              className={`p-2 rounded-xl transition-colors cursor-pointer ${
                isLight
                  ? 'text-slate-600 hover:bg-[#8B5CF6]/10 hover:text-slate-900'
                  : 'text-white/75 hover:bg-white/10 hover:text-white'
              }`}
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Drawer Quick Search Trigger */}
          <div className="px-3.5 pt-3 pb-1 shrink-0">
            <button
              type="button"
              onClick={() => {
                setMobileMenuOpen(false);
                setMobileSearchOpen(true);
                setTimeout(() => mobileInputRef.current?.focus(), 80);
              }}
              className={`w-full flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl border text-xs font-medium transition-colors cursor-pointer ${
                isLight
                  ? 'bg-white border-[#8B5CF6]/20 text-slate-500 hover:border-[#8B5CF6]/45'
                  : 'bg-[#14111F] border-white/10 text-[#9B96AC] hover:border-[#8B5CF6]/45'
              }`}
            >
              <Search className="w-4 h-4 text-[#8B5CF6] shrink-0" />
              <span>Search movies, TV shows...</span>
            </button>
          </div>

          {/* Scrollable Navigation Links */}
          <div className="flex-1 overflow-y-auto px-3.5 py-2.5 flex flex-col gap-1">
            {PRIMARY_NAV_ITEMS.map(renderDrawerNavItem)}

            <div className={`my-2 h-px ${isLight ? 'bg-[#8B5CF6]/15' : 'bg-white/10'}`} />

            {SECONDARY_NAV_ITEMS.map(renderDrawerNavItem)}
          </div>

          {/* Drawer Bottom Utility Area */}
          <div
            className={`shrink-0 px-3.5 py-3 border-t flex flex-col gap-2 ${
              isLight ? 'border-[#8B5CF6]/15' : 'border-white/[0.08]'
            }`}
          >
            {/* 3-State Theme Control (Dark / Auto / Light) */}
            <div
              className={`py-2 px-3 rounded-xl border text-xs font-semibold flex items-center justify-between gap-2 ${
                isLight
                  ? 'bg-white border-[#8B5CF6]/15 text-slate-700'
                  : 'bg-[#14111F] border-white/10 text-white/85'
              }`}
            >
              <span className="flex items-center gap-2">
                {themePreference === 'auto' ? (
                  <Monitor className="w-4 h-4 text-[#8B5CF6]" />
                ) : isLight ? (
                  <Sun className="w-4 h-4 text-amber-500" />
                ) : (
                  <Moon className="w-4 h-4 text-[#A78BFA]" />
                )}
                <span>Theme</span>
              </span>
              <div
                className={`inline-flex items-center rounded-lg p-0.5 border ${
                  isLight ? 'bg-[#F3EEFE] border-[#8B5CF6]/15' : 'bg-[#0B0912] border-white/10'
                }`}
              >
                {(['light', 'auto', 'dark'] as ThemePreference[]).map((opt) => {
                  const selected = themePreference === opt;
                  return (
                    <button
                      key={opt}
                      type="button"
                      onClick={() => setThemePreference(opt)}
                      className={`px-2 py-1 rounded-md text-[10px] font-bold capitalize transition-colors cursor-pointer ${
                        selected
                          ? 'bg-[#7C3AED] text-white shadow-sm'
                          : isLight
                            ? 'text-slate-600 hover:text-slate-900'
                            : 'text-white/65 hover:text-white'
                      }`}
                    >
                      {opt}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Download CINEVERSE */}
            {downloadAppUrl ? (
              <a
                href={downloadAppUrl}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => setMobileMenuOpen(false)}
                className="w-full py-2.5 px-3.5 rounded-xl bg-gradient-to-r from-[#6D28D9] via-[#7C3AED] to-[#9333EA] text-white text-xs font-bold shadow-[0_6px_18px_-5px_rgba(124,58,237,0.55)] flex items-center justify-between"
              >
                <span className="flex items-center gap-2.5">
                  <CinverseLogo variant="emblem" className="w-5 h-5" />
                  <span>Download CINEVERSE</span>
                </span>
                <Download className="w-4 h-4" />
              </a>
            ) : (
              <div className="flex flex-col gap-1">
                <button
                  type="button"
                  onClick={() => { void handleFallbackDownloadClick(); }}
                  className="w-full py-2.5 px-3.5 rounded-xl bg-gradient-to-r from-[#6D28D9] via-[#7C3AED] to-[#9333EA] text-white text-xs font-bold shadow-[0_6px_18px_-5px_rgba(124,58,237,0.55)] flex items-center justify-between cursor-pointer"
                >
                  <span className="flex items-center gap-2.5">
                    <CinverseLogo variant="emblem" className="w-5 h-5" />
                    <span>Download CINEVERSE</span>
                  </span>
                  <Download className="w-4 h-4" />
                </button>
                {installHint && (
                  <p className={`px-1 text-[11px] leading-snug ${isLight ? 'text-slate-600' : 'text-slate-300'}`}>
                    {installHint}
                  </p>
                )}
              </div>
            )}

            {/* CINEVERSE Member Card (Compact Mobile Sidebar Account Panel) */}
            <div className="flex flex-col gap-2">
              <CineverseMemberCard
                user={user}
                isAdmin={isAdmin}
                isBasicMember={isBasicMember}
                variant="sidebar"
                onClick={() => {
                  setMobileMenuOpen(false);
                  setMemberModalOpen(true);
                }}
              />

              {user && (
                <button
                  type="button"
                  onClick={() => { signOut(); setMobileMenuOpen(false); }}
                  aria-label="Sign Out"
                  className={`w-full py-2 px-3 rounded-xl text-xs font-semibold border flex items-center justify-center gap-1.5 cursor-pointer ${
                    isLight
                      ? 'text-[#6D28D9] border-[#7C3AED]/30 hover:bg-[#EDE9FE]'
                      : 'text-[#A78BFA] border-[#8B5CF6]/35 hover:bg-[#7C3AED]/15'
                  }`}
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>Sign Out</span>
                </button>
              )}
            </div>

            {isAdmin && (
              <button
                type="button"
                onClick={() => { setCurrentTab('admin'); setMobileMenuOpen(false); }}
                className={`w-full text-left py-2.5 px-3.5 rounded-xl text-xs font-bold border flex items-center justify-between cursor-pointer ${
                  isLight
                    ? 'bg-amber-50 border-amber-300 text-amber-900 hover:bg-amber-100'
                    : 'bg-[#191522] border-[#8B5CF6]/40 text-amber-300 hover:bg-[#231D30]'
                }`}
              >
                <span className="flex items-center gap-2.5">
                  <ShieldCheck className="w-4 h-4 text-[#8B5CF6]" />
                  <span>Admin Panel</span>
                </span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </nav>
      </div>

      {/* Worldwide Country Selector Modal */}
      <CountrySelectorModal
        isOpen={countryModalOpen}
        onClose={() => setCountryModalOpen(false)}
        onNavigateToCountry={onNavigateToCountry}
        onNavigateToWorldCinema={onNavigateToWorldCinema}
      />

      {/* CINEVERSE Member Details Modal */}
      <MemberCardModal
        isOpen={memberModalOpen}
        onClose={() => setMemberModalOpen(false)}
        user={user}
        isAdmin={isAdmin}
        isBasicMember={isBasicMember}
        watchlistCount={watchlist.length}
        onOpenProfile={() => setCurrentTab('profile')}
        onOpenWatchlist={() => setCurrentTab('watchlist')}
        onOpenMembership={() => setCurrentTab('subscription')}
        onOpenAdmin={() => setCurrentTab('admin')}
        onSignIn={openAuthModal}
        onSignOut={() => { void signOut(); }}
      />
    </>
  );
};
