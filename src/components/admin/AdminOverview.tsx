import React from 'react';
import { 
  Film, Tv, Layers, Users, Sparkles, Plus, Database, 
  CheckCircle2, Clock, ArrowUpRight, Video 
} from 'lucide-react';
import { MovieItem } from '../../types/movie';

interface AdminOverviewProps {
  movies: MovieItem[];
  userCount: number;
  onNavigateTab: (tab: string) => void;
  onSeedData: () => Promise<void>;
  isSeeding: boolean;
}

export const AdminOverview: React.FC<AdminOverviewProps> = ({
  movies,
  userCount,
  onNavigateTab,
  onSeedData,
  isSeeding
}) => {
  const featureMovies = movies.filter(m => m.type === 'movie');
  const tvSeries = movies.filter(m => m.type === 'tv');
  const featuredCount = movies.filter(m => m.featured || m.heroFeatured).length;
  const trendingCount = movies.filter(m => m.trending).length;

  // Calculate total episodes across all TV series
  const totalEpisodes = tvSeries.reduce((acc, s) => {
    if (!s.seasons) return acc;
    return acc + s.seasons.reduce((sAcc, season) => sAcc + (season.episodes?.length || 0), 0);
  }, 0);

  const recentContent = [...movies].slice(0, 5);

  return (
    <div className="flex flex-col gap-8">
      {/* Top Banner / Actions */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-6 rounded-3xl bg-gradient-to-r from-purple-900/30 via-[#12121c] to-blue-900/20 border border-purple-500/20 shadow-xl">
        <div className="flex flex-col gap-1">
          <div className="flex items-center gap-2">
            <span className="px-2.5 py-0.5 rounded-full bg-purple-600/30 border border-purple-500/40 text-purple-300 font-semibold text-xs tracking-wider uppercase">
              Live Production Database
            </span>
            <span className="text-xs text-slate-400">· Firebase Firestore Connected</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight">
            CINEVERSE CMS & Dashboard
          </h1>
          <p className="text-xs text-slate-400">
            Real-time management for movies, TV series, media assets, streaming URLs, and registered members.
          </p>
        </div>

        <div className="flex items-center gap-3 flex-wrap">
          <button
            onClick={() => onNavigateTab('movies')}
            className="px-4 py-2.5 rounded-xl bg-gradient-to-r from-purple-600 to-blue-600 hover:from-purple-500 hover:to-blue-500 text-white font-bold text-xs flex items-center gap-2 shadow-lg shadow-purple-600/30 transition-all hover:scale-105"
          >
            <Plus className="w-4 h-4" />
            <span>Add Movie</span>
          </button>
          <button
            onClick={() => onNavigateTab('streaming')}
            className="px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-bold text-xs flex items-center gap-2 shadow-lg shadow-blue-600/30 transition-all hover:scale-105"
          >
            <Video className="w-4 h-4" />
            <span>TeraBox & Streaming</span>
          </button>
          <button
            onClick={onSeedData}
            disabled={isSeeding}
            className="px-4 py-2.5 rounded-xl bg-white/5 hover:bg-white/10 text-slate-300 hover:text-white font-semibold text-xs flex items-center gap-2 border border-white/10 transition-colors disabled:opacity-50"
            title="Sync default movies and TV series catalog directly into Firestore"
          >
            <Database className="w-4 h-4 text-purple-400" />
            <span>{isSeeding ? 'Syncing...' : 'Sync Firestore'}</span>
          </button>
        </div>
      </div>

      {/* KPI Stats Grid */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
        <div className="p-5 rounded-2xl bg-[#12121c] border border-white/5 flex flex-col gap-2">
          <div className="flex items-center justify-between text-slate-400">
            <span className="text-xs font-bold uppercase tracking-wider">Movies</span>
            <Film className="w-4 h-4 text-purple-400" />
          </div>
          <div className="text-3xl font-extrabold text-white font-mono tabular-nums">
            {featureMovies.length}
          </div>
          <span className="text-[11px] text-slate-500">Feature length films</span>
        </div>

        <div className="p-5 rounded-2xl bg-[#12121c] border border-white/5 flex flex-col gap-2">
          <div className="flex items-center justify-between text-slate-400">
            <span className="text-xs font-bold uppercase tracking-wider">TV Series</span>
            <Tv className="w-4 h-4 text-blue-400" />
          </div>
          <div className="text-3xl font-extrabold text-white font-mono tabular-nums">
            {tvSeries.length}
          </div>
          <span className="text-[11px] text-slate-500">Episodic series</span>
        </div>

        <div className="p-5 rounded-2xl bg-[#12121c] border border-white/5 flex flex-col gap-2">
          <div className="flex items-center justify-between text-slate-400">
            <span className="text-xs font-bold uppercase tracking-wider">Total Episodes</span>
            <Layers className="w-4 h-4 text-emerald-400" />
          </div>
          <div className="text-3xl font-extrabold text-white font-mono tabular-nums">
            {totalEpisodes}
          </div>
          <span className="text-[11px] text-slate-500">Across all seasons</span>
        </div>

        <div className="p-5 rounded-2xl bg-[#12121c] border border-white/5 flex flex-col gap-2">
          <div className="flex items-center justify-between text-slate-400">
            <span className="text-xs font-bold uppercase tracking-wider">Registered Users</span>
            <Users className="w-4 h-4 text-amber-400" />
          </div>
          <div className="text-3xl font-extrabold text-white font-mono tabular-nums">
            {userCount || 1}
          </div>
          <span className="text-[11px] text-slate-500">Firestore accounts</span>
        </div>

        <div className="p-5 rounded-2xl bg-[#12121c] border border-white/5 flex flex-col gap-2">
          <div className="flex items-center justify-between text-slate-400">
            <span className="text-xs font-bold uppercase tracking-wider">Featured / Trending</span>
            <Sparkles className="w-4 h-4 text-purple-400" />
          </div>
          <div className="text-3xl font-extrabold text-white font-mono tabular-nums">
            {featuredCount} / {trendingCount}
          </div>
          <span className="text-[11px] text-slate-500">Promoted slots</span>
        </div>
      </div>

      {/* Content Distribution & Recently Added */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Recently Added Content Table */}
        <div className="lg:col-span-2 p-6 rounded-3xl bg-[#12121c] border border-white/10 flex flex-col gap-4">
          <div className="flex items-center justify-between">
            <h3 className="text-lg font-bold text-white flex items-center gap-2">
              <Clock className="w-5 h-5 text-purple-400" />
              <span>Recently Cataloged Content</span>
            </h3>
            <button
              onClick={() => onNavigateTab('movies')}
              className="text-xs text-purple-400 hover:text-purple-300 font-semibold flex items-center gap-1"
            >
              <span>View All</span>
              <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="text-slate-400 uppercase tracking-wider border-b border-white/10 text-[10px]">
                <tr>
                  <th className="pb-3">Title</th>
                  <th className="pb-3">Type</th>
                  <th className="pb-3">Year</th>
                  <th className="pb-3">Rating</th>
                  <th className="pb-3">Status</th>
                  <th className="pb-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {recentContent.map(item => (
                  <tr key={item.id} className="hover:bg-white/5 transition-colors">
                    <td className="py-3 font-semibold text-white flex items-center gap-3">
                      {item.posterUrl ? (
                        <img
                          src={item.posterUrl}
                          alt={item.title}
                          className="w-8 h-10 rounded object-cover"
                          referrerPolicy="no-referrer"
                        />
                      ) : (
                        <div className="w-8 h-10 rounded bg-slate-900 border border-white/10 flex items-center justify-center shrink-0">
                          <Film className="w-3.5 h-3.5 text-slate-600" />
                        </div>
                      )}
                      <span className="truncate max-w-[180px]">{item.title}</span>
                    </td>
                    <td className="py-3 text-slate-400 uppercase font-mono text-[10px]">
                      {item.type}
                    </td>
                    <td className="py-3 text-slate-300">{item.releaseYear}</td>
                    <td className="py-3 text-amber-400 font-semibold">{item.imdbRating} ★</td>
                    <td className="py-3">
                      <span className="px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 text-[10px] font-semibold border border-emerald-500/30">
                        {item.status || 'Published'}
                      </span>
                    </td>
                    <td className="py-3 text-right">
                      <button
                        onClick={() => onNavigateTab(item.type === 'movie' ? 'movies' : 'series')}
                        className="px-2.5 py-1 rounded bg-white/5 hover:bg-white/10 text-purple-300 hover:text-white"
                      >
                        Edit
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Quick System & Security Status */}
        <div className="p-6 rounded-3xl bg-[#12121c] border border-white/10 flex flex-col gap-5">
          <h3 className="text-lg font-bold text-white flex items-center gap-2">
            <CheckCircle2 className="w-5 h-5 text-emerald-400" />
            <span>System & Security Health</span>
          </h3>

          <div className="flex flex-col gap-3 text-xs">
            <div className="p-3.5 rounded-xl bg-white/5 border border-white/5 flex items-center justify-between">
              <span className="text-slate-300">Firestore Rules</span>
              <span className="px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-300 font-mono text-[10px]">
                RBAC Protected
              </span>
            </div>

            <div className="p-3.5 rounded-xl bg-white/5 border border-white/5 flex items-center justify-between">
              <span className="text-slate-300">Google OAuth 2.0</span>
              <span className="px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-300 font-mono text-[10px]">
                Active
              </span>
            </div>

            <div className="p-3.5 rounded-xl bg-white/5 border border-white/5 flex items-center justify-between">
              <span className="text-slate-300">HLS Adaptive Engine</span>
              <span className="px-2 py-0.5 rounded bg-blue-500/20 text-blue-300 font-mono text-[10px]">
                hls.js v1.5
              </span>
            </div>

            <div className="p-3.5 rounded-xl bg-white/5 border border-white/5 flex items-center justify-between">
              <span className="text-slate-300">User Progress Tracking</span>
              <span className="px-2 py-0.5 rounded bg-purple-500/20 text-purple-300 font-mono text-[10px]">
                users/{'{uid}'}/watchProgress
              </span>
            </div>
          </div>

          <div className="mt-auto p-3 rounded-xl bg-purple-900/20 border border-purple-500/30 text-[11px] text-purple-300 leading-relaxed">
            All content edits made in this dashboard save synchronously to the active Firestore instance and immediately propagate to global viewers.
          </div>
        </div>
      </div>
    </div>
  );
};
