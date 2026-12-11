import React, { useEffect, useMemo, useState } from 'react';
import {
  Film,
  Tv,
  Layers,
  Users,
  Sparkles,
  Plus,
  Database,
  CheckCircle2,
  Clock,
  ArrowUpRight,
  Activity,
  FileText,
  TrendingUp
} from 'lucide-react';
import { MovieItem } from '../../types/movie';
import { AdminActivityEntry, listAdminActivity } from '../../services/aiAssistantClient';

interface AdminOverviewProps {
  movies: MovieItem[];
  userCount: number;
  onNavigateTab: (tab: string, options?: { contentSubTab?: string; openCreate?: boolean; aiSubTab?: 'details' | 'poster' | 'research' }) => void;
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

  useEffect(() => {
    void listAdminActivity(12)
      .then(setActivityLogs)
      .catch(() => {
        // Ignore if empty
      });
  }, []);

  const featureMovies = useMemo(() => movies.filter((m) => m.type === 'movie'), [movies]);
  const webSeriesList = useMemo(() => movies.filter((m) => isWebSeriesItem(m)), [movies]);
  const tvSeriesList = useMemo(
    () => movies.filter((m) => m.type === 'tv' && !isWebSeriesItem(m)),
    [movies]
  );

  const recentContent = useMemo(() => {
    return [...movies]
      .sort((a, b) => {
        const ta = new Date(a.updatedAt || a.createdAt || 0).getTime();
        const tb = new Date(b.updatedAt || b.createdAt || 0).getTime();
        return tb - ta;
      })
      .slice(0, 6);
  }, [movies]);

  return (
    <div className="flex flex-col gap-6">
      {/* Top Banner & Quick Actions */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-5 p-6 rounded-3xl bg-gradient-to-r from-[#dc143c]/20 via-[#141017] to-[#E50935]/10 border border-white/10 shadow-xl">
        <div className="flex flex-col gap-1.5">
          <div className="flex items-center gap-2">
            <span className="px-2.5 py-0.5 rounded-full bg-[#E50935]/20 border border-[#E50935]/40 text-pink-200 font-semibold text-[10px] tracking-wider uppercase">
              Live Production Catalog
            </span>
            <span className="text-xs text-[#B8B4BC]">· Firebase Firestore Synced</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight">
            CINEVERSE Admin Dashboard
          </h1>
          <p className="text-xs text-[#B8B4BC]">
            Manage movies, TV series, web series, AI-assisted cataloging, SEO growth, and Cloudinary media from one streamlined workspace.
          </p>
        </div>

        <div className="flex items-center gap-2.5 flex-wrap">
          <button
            type="button"
            onClick={() => onNavigateTab('content', { contentSubTab: 'movies', openCreate: true })}
            className="px-4 py-2.5 rounded-xl cine-btn-primary text-white font-bold text-xs flex items-center gap-2 transition-all hover:scale-105"
          >
            <Plus className="w-4 h-4" />
            <span>Add New Content</span>
          </button>

          <button
            type="button"
            onClick={() => onNavigateTab('ai-assistant', { aiSubTab: 'details' })}
            className="px-4 py-2.5 rounded-xl bg-white/10 hover:bg-white/15 text-white border border-white/15 font-bold text-xs flex items-center gap-2 transition-colors"
          >
            <Sparkles className="w-4 h-4 text-pink-400" />
            <span>AI Movie Assistant</span>
          </button>

          <button
            type="button"
            onClick={() => onNavigateTab('ai-assistant', { aiSubTab: 'research' })}
            className="px-4 py-2.5 rounded-xl bg-white/5 hover:bg-white/10 text-slate-200 border border-white/10 font-semibold text-xs flex items-center gap-2 transition-colors"
          >
            <FileText className="w-4 h-4 text-pink-300" />
            <span>Create Research Post</span>
          </button>

          <button
            type="button"
            onClick={onSeedData}
            disabled={isSeeding}
            className="px-3.5 py-2.5 rounded-xl bg-white/5 hover:bg-white/10 text-slate-300 hover:text-white font-semibold text-xs flex items-center gap-2 border border-white/10 transition-colors disabled:opacity-50"
          >
            <Database className="w-4 h-4 text-pink-400" />
            <span>{isSeeding ? 'Syncing...' : 'Sync Firestore'}</span>
          </button>
        </div>
      </div>

      {/* KPI Metrics Row */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <button
          type="button"
          onClick={() => onNavigateTab('content', { contentSubTab: 'movies' })}
          className="text-left p-5 rounded-2xl bg-[#141017] border border-white/10 hover:border-[#E50935]/40 transition-colors flex flex-col gap-2"
        >
          <div className="flex items-center justify-between text-[#B8B4BC]">
            <span className="text-xs font-bold uppercase tracking-wider">Total Movies</span>
            <Film className="w-4 h-4 text-[#E50935]" />
          </div>
          <div className="text-3xl font-extrabold text-white font-mono tabular-nums">
            {featureMovies.length}
          </div>
          <span className="text-[11px] text-[#B8B4BC]">Feature films in catalog</span>
        </button>

        <button
          type="button"
          onClick={() => onNavigateTab('content', { contentSubTab: 'tv' })}
          className="text-left p-5 rounded-2xl bg-[#141017] border border-white/10 hover:border-[#E50935]/40 transition-colors flex flex-col gap-2"
        >
          <div className="flex items-center justify-between text-[#B8B4BC]">
            <span className="text-xs font-bold uppercase tracking-wider">Total TV Series</span>
            <Tv className="w-4 h-4 text-pink-400" />
          </div>
          <div className="text-3xl font-extrabold text-white font-mono tabular-nums">
            {tvSeriesList.length}
          </div>
          <span className="text-[11px] text-[#B8B4BC]">Episodic television &amp; dramas</span>
        </button>

        <button
          type="button"
          onClick={() => onNavigateTab('content', { contentSubTab: 'web' })}
          className="text-left p-5 rounded-2xl bg-[#141017] border border-white/10 hover:border-[#E50935]/40 transition-colors flex flex-col gap-2"
        >
          <div className="flex items-center justify-between text-[#B8B4BC]">
            <span className="text-xs font-bold uppercase tracking-wider">Total Web Series</span>
            <Layers className="w-4 h-4 text-emerald-400" />
          </div>
          <div className="text-3xl font-extrabold text-white font-mono tabular-nums">
            {webSeriesList.length}
          </div>
          <span className="text-[11px] text-[#B8B4BC]">Original digital web series</span>
        </button>

        <button
          type="button"
          onClick={() => onNavigateTab('users')}
          className="text-left p-5 rounded-2xl bg-[#141017] border border-white/10 hover:border-[#E50935]/40 transition-colors flex flex-col gap-2"
        >
          <div className="flex items-center justify-between text-[#B8B4BC]">
            <span className="text-xs font-bold uppercase tracking-wider">Registered Users</span>
            <Users className="w-4 h-4 text-amber-400" />
          </div>
          <div className="text-3xl font-extrabold text-white font-mono tabular-nums">
            {userCount || 1}
          </div>
          <span className="text-[11px] text-[#B8B4BC]">Verified accounts &amp; admins</span>
        </button>
      </div>

      {/* Recently Added Content & Website Activity */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Recently Added Content */}
        <div className="lg:col-span-7 p-6 rounded-3xl bg-[#141017] border border-white/10 flex flex-col gap-4">
          <div className="flex items-center justify-between">
            <h3 className="text-base font-bold text-white flex items-center gap-2">
              <Clock className="w-4 h-4 text-[#E50935]" />
              <span>Recently Added Content</span>
            </h3>
            <button
              type="button"
              onClick={() => onNavigateTab('content', { contentSubTab: 'movies' })}
              className="text-xs text-pink-400 hover:text-pink-300 font-semibold flex items-center gap-1"
            >
              <span>Manage Content</span>
              <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="text-[#B8B4BC] uppercase tracking-wider border-b border-white/10 text-[10px]">
                <tr>
                  <th className="pb-3">Title</th>
                  <th className="pb-3">Format</th>
                  <th className="pb-3">Year</th>
                  <th className="pb-3">Status</th>
                  <th className="pb-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {recentContent.map((item) => {
                  const formatLabel =
                    item.type === 'movie'
                      ? 'Movie'
                      : isWebSeriesItem(item)
                        ? 'Web Series'
                        : 'TV Series';
                  const targetSubTab =
                    item.type === 'movie'
                      ? 'movies'
                      : isWebSeriesItem(item)
                        ? 'web'
                        : 'tv';
                  return (
                    <tr key={item.id} className="hover:bg-white/5 transition-colors">
                      <td className="py-3 font-semibold text-white flex items-center gap-3">
                        {item.posterUrl ? (
                          <img
                            src={item.posterUrl}
                            alt={item.title}
                            className="w-8 h-11 rounded object-cover shrink-0"
                            referrerPolicy="no-referrer"
                          />
                        ) : (
                          <div className="w-8 h-11 rounded bg-white/5 border border-white/10 flex items-center justify-center shrink-0">
                            <Film className="w-3.5 h-3.5 text-[#B8B4BC]" />
                          </div>
                        )}
                        <span className="truncate max-w-[180px]">{item.title}</span>
                      </td>
                      <td className="py-3 text-[#B8B4BC] text-[11px]">{formatLabel}</td>
                      <td className="py-3 text-slate-300 font-mono">{item.releaseYear}</td>
                      <td className="py-3">
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-semibold border ${
                            item.status === 'draft'
                              ? 'bg-amber-500/15 text-amber-300 border-amber-500/30'
                              : 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                          }`}
                        >
                          {item.status || 'published'}
                        </span>
                      </td>
                      <td className="py-3 text-right">
                        <button
                          type="button"
                          onClick={() => onNavigateTab('content', { contentSubTab: targetSubTab })}
                          className="px-2.5 py-1 rounded-lg bg-white/5 hover:bg-[#E50935] text-slate-200 hover:text-white transition-colors"
                        >
                          Open
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>

        {/* Website Activity & Quick Shortcuts */}
        <div className="lg:col-span-5 flex flex-col gap-5">
          <div className="p-6 rounded-3xl bg-[#141017] border border-white/10 flex flex-col gap-4 flex-1">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-white flex items-center gap-2">
                <Activity className="w-4 h-4 text-emerald-400" />
                <span>Website Activity</span>
              </h3>
              <button
                type="button"
                onClick={() => onNavigateTab('users')}
                className="text-xs text-pink-400 hover:text-pink-300 font-semibold flex items-center gap-1"
              >
                <span>All Activity</span>
                <ArrowUpRight className="w-3.5 h-3.5" />
              </button>
            </div>

            {activityLogs.length > 0 ? (
              <div className="flex flex-col gap-2.5">
                {activityLogs.slice(0, 6).map((act) => (
                  <div
                    key={act.id}
                    className="p-3 rounded-xl bg-[#09090D] border border-white/5 flex items-start justify-between gap-3 text-xs"
                  >
                    <div className="min-w-0">
                      <div className="text-white font-medium truncate">{act.summary}</div>
                      <div className="text-[10px] text-[#B8B4BC] mt-0.5">
                        {act.category.toUpperCase()} · {new Date(act.createdAt).toLocaleString()}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="flex flex-col gap-2.5 text-xs">
                {recentContent.slice(0, 4).map((item) => (
                  <div
                    key={item.id}
                    className="p-3 rounded-xl bg-[#09090D] border border-white/5 flex items-center justify-between gap-2"
                  >
                    <span className="text-slate-200 truncate">Cataloged: {item.title}</span>
                    <span className="text-[10px] text-[#B8B4BC] shrink-0">
                      {item.updatedAt ? new Date(item.updatedAt).toLocaleDateString() : 'Active'}
                    </span>
                  </div>
                ))}
              </div>
            )}

            {/* Quick SEO / Media Links */}
            <div className="mt-auto pt-3 border-t border-white/10 grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => onNavigateTab('seo')}
                className="p-3 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-left flex items-center gap-2 text-xs text-white font-semibold"
              >
                <TrendingUp className="w-4 h-4 text-pink-400 shrink-0" />
                <span>SEO &amp; Growth</span>
              </button>
              <button
                type="button"
                onClick={() => onNavigateTab('settings')}
                className="p-3 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-left flex items-center gap-2 text-xs text-white font-semibold"
              >
                <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                <span>System Status</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
