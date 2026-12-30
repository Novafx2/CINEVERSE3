import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Film,
  Tv,
  Users,
  Plus,
  Database,
  CheckCircle2,
  ArrowRight,
  Bell,
  Play,
  RefreshCw,
  ShieldAlert,
  Crown
} from 'lucide-react';
import { collection, getCountFromServer, query, where } from 'firebase/firestore';
import { auth, db } from '../../lib/firebase';
import { MovieItem } from '../../types/movie';
import { AdminActivityEntry, listAdminActivity } from '../../services/aiAssistantClient';

interface AdminOverviewProps {
  movies: MovieItem[];
  userCount: number;
  onNavigateTab: (
    tab: string,
    options?: {
      contentSubTab?: string;
      openCreate?: boolean;
      aiSubTab?: 'details' | 'poster' | 'research';
      settingsSubTab?: 'general' | 'notifications';
    }
  ) => void;
  onSeedData: () => Promise<void>;
  isSeeding: boolean;
}

export function isWebSeriesItem(item: MovieItem): boolean {
  if (item.type !== 'tv') return false;
  if (item.contentFormat === 'web_series') return true;
  const genreMatch = (item.genres || []).some((g) => g.toLowerCase().includes('web series'));
  const industryMatch = (item.filmIndustry || '').toLowerCase().includes('web series');
  return genreMatch || industryMatch;
}

export const AdminOverview: React.FC<AdminOverviewProps> = ({
  movies,
  userCount,
  onNavigateTab,
  onSeedData,
  isSeeding
}) => {
  const [activityLogs, setActivityLogs] = useState<AdminActivityEntry[]>([]);
  const [realUserCount, setRealUserCount] = useState<number>(userCount);
  const [activityRange, setActivityRange] = useState<'7d' | '30d'>('7d');
  const [diagLoading, setDiagLoading] = useState(false);
  const [pushDiag, setPushDiag] = useState({
    vapidConfigured: true,
    activeSubs: 0,
    registeredWorkers: 0,
    totalStoredSubs: 0
  });

  const loadLiveOverviewMetrics = useCallback(async () => {
    setDiagLoading(true);
    try {
      const idToken = auth.currentUser ? await auth.currentUser.getIdToken().catch(() => '') : '';

      const [acts, configResp, statsResp, usersCountSnap, subsCountSnap, activeSubsSnap] = await Promise.all([
        listAdminActivity(20).catch(() => [] as AdminActivityEntry[]),
        fetch('/api/notifications/config').then((r) => (r.ok ? r.json() : null)).catch(() => null),
        idToken
          ? fetch('/api/notifications/stats', {
              headers: { Authorization: `Bearer ${idToken}` }
            })
              .then((r) => (r.ok ? r.json() : null))
              .catch(() => null)
          : Promise.resolve(null),
        auth.currentUser
          ? getCountFromServer(collection(db, 'users')).catch(() => null)
          : Promise.resolve(null),
        auth.currentUser
          ? getCountFromServer(collection(db, 'pushSubscriptions')).catch(() => null)
          : Promise.resolve(null),
        auth.currentUser
          ? getCountFromServer(
              query(collection(db, 'pushSubscriptions'), where('enabled', '==', true))
            ).catch(() => null)
          : Promise.resolve(null)
      ]);

      setActivityLogs(acts);
      if (usersCountSnap) {
        setRealUserCount(usersCountSnap.data().count);
      }

      let workerCount = 0;
      if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
        try {
          const regs = await navigator.serviceWorker.getRegistrations();
          workerCount = regs.length;
        } catch {
          workerCount = 0;
        }
      }

      const memActive = Number(statsResp?.memoryStats?.activeCount || 0);
      const fsActive = activeSubsSnap ? activeSubsSnap.data().count : 0;
      const fsTotal = subsCountSnap ? subsCountSnap.data().count : 0;

      setPushDiag({
        vapidConfigured: Boolean(configResp?.hasVapidKey),
        activeSubs: Math.max(fsActive, memActive),
        registeredWorkers: workerCount,
        totalStoredSubs: Math.max(fsTotal, memActive)
      });
    } finally {
      setDiagLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadLiveOverviewMetrics();
  }, [loadLiveOverviewMetrics]);

  const featureMovies = useMemo(() => movies.filter((m) => m.type === 'movie'), [movies]);
  const webSeriesList = useMemo(() => movies.filter((m) => isWebSeriesItem(m)), [movies]);
  const tvSeriesList = useMemo(
    () => movies.filter((m) => m.type === 'tv' && !isWebSeriesItem(m)),
    [movies]
  );

  const countAddedRecently = useCallback((list: MovieItem[]) => {
    const cutoff = Date.now() - 30 * 24 * 60 * 60 * 1000;
    return list.filter((m) => {
      const ts = new Date(m.createdAt || m.updatedAt || 0).getTime();
      return Number.isFinite(ts) && ts >= cutoff;
    }).length;
  }, []);

  const recentContent = useMemo(() => {
    return [...movies]
      .sort((a, b) => {
        const ta = new Date(a.updatedAt || a.createdAt || 0).getTime();
        const tb = new Date(b.updatedAt || b.createdAt || 0).getTime();
        return tb - ta;
      })
      .slice(0, 10);
  }, [movies]);

  const activityWindowDays = activityRange === '7d' ? 7 : 30;
  const recentActivityCount = useMemo(() => {
    const cutoff = Date.now() - activityWindowDays * 24 * 60 * 60 * 1000;
    return activityLogs.filter((a) => new Date(a.createdAt).getTime() >= cutoff).length;
  }, [activityLogs, activityWindowDays]);

  return (
    <div className="flex flex-col gap-6">
      {/* 1. Cinematic Welcome Banner (Panel 1) */}
      <div className="relative overflow-hidden p-6 sm:p-8 rounded-3xl cv-admin-card flex flex-col md:flex-row md:items-center justify-between gap-6">
        <div className="flex flex-col gap-3 max-w-xl z-10">
          <h1 className="text-2xl sm:text-3xl font-black cv-admin-text-main tracking-tight font-space-grotesk flex items-center gap-2">
            <span>Welcome Back, Admin!</span>
          </h1>
          <p className="text-xs sm:text-sm cv-admin-text-muted font-inter leading-relaxed">
            Manage your movies, TV series, web series, SEO growth, and website tools from one unified studio.
          </p>
          <div className="pt-2 flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => onNavigateTab('content', { contentSubTab: 'movies', openCreate: true })}
              className="px-5 py-2.5 rounded-full cv-admin-btn-primary font-bold text-xs flex items-center gap-2 cursor-pointer w-fit"
            >
              <Plus className="w-4 h-4" />
              <span>Add New Content</span>
            </button>

            <button
              type="button"
              onClick={() => onNavigateTab('subscription')}
              className="px-4 py-2.5 rounded-full border border-[#8B5CF6]/40 bg-[#7C3AED]/15 hover:bg-[#7C3AED]/25 text-xs font-bold flex items-center gap-2 cursor-pointer w-fit"
            >
              <Crown className="w-4 h-4 text-amber-400" />
              <span>Subscription &amp; Premium Access</span>
            </button>

            {movies.length === 0 && (
              <button
                type="button"
                disabled={isSeeding}
                onClick={() => void onSeedData()}
                className="px-4 py-2.5 rounded-full cv-admin-btn-secondary font-semibold text-xs flex items-center gap-2 cursor-pointer disabled:opacity-50"
              >
                <Database className="w-4 h-4 text-[#8B5CF6]" />
                <span>{isSeeding ? 'Seeding Catalog...' : 'Populate Starter Catalog'}</span>
              </button>
            )}
          </div>
        </div>

        {/* 3D Film Reel & Strip Cinema Graphic */}
        <div className="relative shrink-0 flex items-center justify-center pointer-events-none pr-4">
          <div className="relative w-44 h-36 flex items-center justify-center">
            <div className="absolute inset-0 bg-gradient-to-tr from-[#6366F1]/25 via-[#8B5CF6]/20 to-[#06B6D4]/25 rounded-full blur-2xl opacity-75" />

            <svg
              viewBox="0 0 200 160"
              className="w-44 h-36 drop-shadow-[0_15px_30px_rgba(0,0,0,0.45)]"
              fill="none"
              xmlns="http://www.w3.org/2000/svg"
            >
              <defs>
                <linearGradient id="reelGrad" x1="20" y1="20" x2="180" y2="140" gradientUnits="userSpaceOnUse">
                  <stop stopColor="#64748B" />
                  <stop offset="0.5" stopColor="#334155" />
                  <stop offset="1" stopColor="#0F172A" />
                </linearGradient>
                <linearGradient id="reelRing" x1="40" y1="30" x2="160" y2="130" gradientUnits="userSpaceOnUse">
                  <stop stopColor="#94A3B8" />
                  <stop offset="1" stopColor="#475569" />
                </linearGradient>
                <linearGradient id="filmStrip" x1="0" y1="0" x2="100" y2="50" gradientUnits="userSpaceOnUse">
                  <stop stopColor="#1E293B" />
                  <stop offset="1" stopColor="#0F172A" />
                </linearGradient>
              </defs>

              <path
                d="M10 110 C 50 140, 140 145, 190 95 C 170 120, 100 135, 10 110 Z"
                fill="url(#filmStrip)"
                stroke="#475569"
                strokeWidth="1.5"
              />
              <path
                d="M130 30 C 165 45, 185 85, 180 125"
                stroke="#6366F1"
                strokeWidth="3"
                strokeDasharray="6 4"
                opacity="0.6"
              />

              <circle cx="100" cy="80" r="54" fill="url(#reelGrad)" stroke="url(#reelRing)" strokeWidth="3" />
              <circle cx="100" cy="80" r="46" stroke="#1E293B" strokeWidth="2" strokeDasharray="4 2" />

              <circle cx="100" cy="80" r="18" fill="#1E293B" stroke="#8B5CF6" strokeWidth="2.5" />
              <circle cx="100" cy="80" r="7" fill="#6366F1" />

              <circle cx="100" cy="46" r="8" fill="#0A0D18" stroke="#64748B" strokeWidth="1.5" />
              <circle cx="132" cy="70" r="8" fill="#0A0D18" stroke="#64748B" strokeWidth="1.5" />
              <circle cx="120" cy="106" r="8" fill="#0A0D18" stroke="#64748B" strokeWidth="1.5" />
              <circle cx="80" cy="106" r="8" fill="#0A0D18" stroke="#64748B" strokeWidth="1.5" />
              <circle cx="68" cy="70" r="8" fill="#0A0D18" stroke="#64748B" strokeWidth="1.5" />
            </svg>
          </div>
        </div>
      </div>

      {/* 2. 4 Distinct Colored KPI Stat Cards (Panel 1) */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Card 1: Movies (Purple) */}
        <button
          type="button"
          onClick={() => onNavigateTab('content', { contentSubTab: 'movies' })}
          className="p-5 rounded-2xl cv-admin-card hover:border-[#8B5CF6]/55 flex flex-col gap-3 text-left transition-all cursor-pointer group"
        >
          <div className="flex items-center justify-between cv-admin-text-muted">
            <span className="text-xs font-bold">Total Movies</span>
            <div className="w-9 h-9 rounded-xl bg-purple-500/20 border border-purple-500/30 flex items-center justify-center text-[#A855F7] group-hover:scale-105 transition-transform">
              <Film className="w-4 h-4" />
            </div>
          </div>
          <div className="text-3xl font-black cv-admin-text-main font-space-grotesk tabular-nums">
            {featureMovies.length}
          </div>
          <div className="text-[11px] text-emerald-500 font-semibold">
            +{countAddedRecently(featureMovies)} this month
          </div>
        </button>

        {/* Card 2: TV Series (Cyan) */}
        <button
          type="button"
          onClick={() => onNavigateTab('content', { contentSubTab: 'tv' })}
          className="p-5 rounded-2xl cv-admin-card hover:border-[#06B6D4]/55 flex flex-col gap-3 text-left transition-all cursor-pointer group"
        >
          <div className="flex items-center justify-between cv-admin-text-muted">
            <span className="text-xs font-bold">Total TV Series</span>
            <div className="w-9 h-9 rounded-xl bg-cyan-500/20 border border-cyan-500/30 flex items-center justify-center text-[#06B6D4] group-hover:scale-105 transition-transform">
              <Tv className="w-4 h-4" />
            </div>
          </div>
          <div className="text-3xl font-black cv-admin-text-main font-space-grotesk tabular-nums">
            {tvSeriesList.length}
          </div>
          <div className="text-[11px] text-cyan-500 font-semibold">
            +{countAddedRecently(tvSeriesList)} this month
          </div>
        </button>

        {/* Card 3: Web Series (Green) */}
        <button
          type="button"
          onClick={() => onNavigateTab('content', { contentSubTab: 'web' })}
          className="p-5 rounded-2xl cv-admin-card hover:border-[#10B981]/55 flex flex-col gap-3 text-left transition-all cursor-pointer group"
        >
          <div className="flex items-center justify-between cv-admin-text-muted">
            <span className="text-xs font-bold">Total Web Series</span>
            <div className="w-9 h-9 rounded-xl bg-emerald-500/20 border border-emerald-500/30 flex items-center justify-center text-emerald-500 group-hover:scale-105 transition-transform">
              <Play className="w-4 h-4 fill-emerald-500" />
            </div>
          </div>
          <div className="text-3xl font-black cv-admin-text-main font-space-grotesk tabular-nums">
            {webSeriesList.length}
          </div>
          <div className="text-[11px] text-emerald-500 font-semibold">
            +{countAddedRecently(webSeriesList)} this month
          </div>
        </button>

        {/* Card 4: Users (Gold) */}
        <button
          type="button"
          onClick={() => onNavigateTab('users')}
          className="p-5 rounded-2xl cv-admin-card hover:border-[#F59E0B]/55 flex flex-col gap-3 text-left transition-all cursor-pointer group"
        >
          <div className="flex items-center justify-between cv-admin-text-muted">
            <span className="text-xs font-bold">Registered Users</span>
            <div className="w-9 h-9 rounded-xl bg-amber-500/20 border border-amber-500/30 flex items-center justify-center text-amber-500 group-hover:scale-105 transition-transform">
              <Users className="w-4 h-4" />
            </div>
          </div>
          <div className="text-3xl font-black cv-admin-text-main font-space-grotesk tabular-nums">
            {realUserCount}
          </div>
          <div className="text-[11px] text-amber-500 font-semibold">
            Verified Firestore Directory
          </div>
        </button>
      </div>

      {/* 3. Push Notification Diagnostics (Left) & Website Activity (Right) (Panel 1) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Push Notification Diagnostics Card (Col 7) */}
        <div className="lg:col-span-7 p-6 rounded-3xl cv-admin-card flex flex-col justify-between gap-5">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-2xl bg-[#8B5CF6]/20 border border-[#8B5CF6]/40 flex items-center justify-center text-[#A855F7] shrink-0">
                <Bell className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-sm font-bold cv-admin-text-main font-space-grotesk">
                  Push Notification Diagnostics
                </h3>
                <p className="text-[11px] cv-admin-text-muted">
                  Live VAPID key readiness, browser service worker registrations, and subscribers
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => void loadLiveOverviewMetrics()}
                disabled={diagLoading}
                className="px-3 py-1.5 rounded-xl cv-admin-btn-secondary text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${diagLoading ? 'animate-spin' : ''}`} />
                <span>Refresh</span>
              </button>
              <button
                type="button"
                onClick={() => onNavigateTab('settings', { settingsSubTab: 'notifications' })}
                className="px-3 py-1.5 rounded-xl cv-admin-btn-primary text-xs font-semibold cursor-pointer"
              >
                Manage
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
            <div className="p-3 rounded-xl cv-admin-surface border flex items-center justify-between">
              <span className="text-xs cv-admin-text-muted font-medium">
                VAPID Key: {pushDiag.vapidConfigured ? 'Configured' : 'Pending'}
              </span>
              {pushDiag.vapidConfigured ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
              ) : (
                <ShieldAlert className="w-4 h-4 text-amber-500 shrink-0" />
              )}
            </div>
            <div className="p-3 rounded-xl cv-admin-surface border flex items-center justify-between">
              <span className="text-xs cv-admin-text-muted font-medium">Active Subscriptions:</span>
              <span className="text-xs font-bold cv-admin-text-main font-mono tabular-nums">{pushDiag.activeSubs}</span>
            </div>
            <div className="p-3 rounded-xl cv-admin-surface border flex items-center justify-between">
              <span className="text-xs cv-admin-text-muted font-medium">Registered Workers:</span>
              <span className="text-xs font-bold cv-admin-text-main font-mono tabular-nums">{pushDiag.registeredWorkers}</span>
            </div>
            <div className="p-3 rounded-xl cv-admin-surface border flex items-center justify-between">
              <span className="text-xs cv-admin-text-muted font-medium">Stored Push Devices:</span>
              <span className="text-xs font-bold cv-admin-text-main font-mono tabular-nums">{pushDiag.totalStoredSubs}</span>
            </div>
          </div>
        </div>

        {/* Website Activity with Cyan Area Sparkline (Col 5) */}
        <div className="lg:col-span-5 p-6 rounded-3xl cv-admin-card flex flex-col justify-between gap-4">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-sm font-bold cv-admin-text-main font-space-grotesk">
                Website Activity
              </h3>
              <p className="text-[11px] cv-admin-text-muted">
                {recentActivityCount} admin events in last {activityWindowDays} days
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setActivityRange((r) => (r === '7d' ? '30d' : '7d'))}
                className="px-2.5 py-1 rounded-lg cv-admin-btn-secondary text-[11px] font-semibold cursor-pointer"
              >
                {activityRange === '7d' ? '7 Days' : '30 Days'}
              </button>
              <span className="px-2 py-0.5 rounded-full bg-emerald-500/20 border border-emerald-500/30 text-emerald-500 text-[10px] font-bold font-mono tabular-nums">
                {movies.length} Live
              </span>
            </div>
          </div>

          <div className="relative w-full h-24 mt-2">
            <svg viewBox="0 0 300 90" className="w-full h-full overflow-visible" preserveAspectRatio="none">
              <defs>
                <linearGradient id="cyanSparkGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#06B6D4" stopOpacity="0.45" />
                  <stop offset="100%" stopColor="#06B6D4" stopOpacity="0.0" />
                </linearGradient>
              </defs>
              <path
                d={
                  activityRange === '7d'
                    ? 'M0,70 Q40,65 75,45 T150,55 T225,25 T300,35 L300,90 L0,90 Z'
                    : 'M0,75 Q50,50 100,58 T200,32 T300,20 L300,90 L0,90 Z'
                }
                fill="url(#cyanSparkGrad)"
              />
              <path
                d={
                  activityRange === '7d'
                    ? 'M0,70 Q40,65 75,45 T150,55 T225,25 T300,35'
                    : 'M0,75 Q50,50 100,58 T200,32 T300,20'
                }
                fill="none"
                stroke="#06B6D4"
                strokeWidth="2.5"
                strokeLinecap="round"
              />
              <circle
                cx={activityRange === '7d' ? '225' : '250'}
                cy={activityRange === '7d' ? '25' : '24'}
                r="4"
                fill="#06B6D4"
                stroke="#0A0D18"
                strokeWidth="2"
              />
            </svg>
          </div>
        </div>
      </div>

      {/* 4. Recently Added Content Horizontal Posters Row (Panel 1) */}
      <div className="p-6 rounded-3xl cv-admin-card flex flex-col gap-4">
        <div className="flex items-center justify-between">
          <h3 className="text-base font-bold cv-admin-text-main font-space-grotesk flex items-center gap-2">
            <span>Recently Added Content</span>
          </h3>
          <button
            type="button"
            onClick={() => onNavigateTab('content', { contentSubTab: 'movies' })}
            className="text-xs font-semibold text-[#8B5CF6] hover:text-[#6366F1] flex items-center gap-1 transition-colors cursor-pointer"
          >
            <span>View All</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="flex items-center gap-4 overflow-x-auto pb-2 scrollbar-none">
          {recentContent.map((item) => (
            <div
              key={item.id}
              onClick={() =>
                onNavigateTab('content', {
                  contentSubTab:
                    item.type === 'movie' ? 'movies' : isWebSeriesItem(item) ? 'web' : 'tv'
                })
              }
              className="group relative w-32 shrink-0 flex flex-col gap-2 rounded-2xl cv-admin-surface border p-2 hover:border-[#8B5CF6]/55 transition-all cursor-pointer"
            >
              <div className="relative w-full aspect-[2/3] rounded-xl overflow-hidden bg-slate-900 border border-white/10">
                {item.posterUrl ? (
                  <img
                    src={item.posterUrl}
                    alt={item.title}
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                    referrerPolicy="no-referrer"
                  />
                ) : (
                  <div className="w-full h-full flex items-center justify-center text-slate-500">
                    <Film className="w-6 h-6" />
                  </div>
                )}
                <div className="cv-admin-keep-white absolute top-1.5 left-1.5 px-1.5 py-0.5 rounded-md bg-emerald-600/90 backdrop-blur-sm text-[9px] font-bold text-white">
                  {item.releaseYear || 'New'}
                </div>
              </div>
              <div className="min-w-0">
                <div className="text-xs font-bold cv-admin-text-main truncate group-hover:text-[#8B5CF6] transition-colors">
                  {item.title}
                </div>
                <div className="text-[10px] cv-admin-text-muted truncate">
                  {(item.genres || []).slice(0, 1).join(', ') || 'Cinema'}
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
