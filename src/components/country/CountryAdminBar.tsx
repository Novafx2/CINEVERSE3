import React from 'react';
import {
  ShieldCheck, Plus, Rss, Hash, RefreshCw, CheckCircle2,
  Clock, AlertCircle, Sparkles, Settings
} from 'lucide-react';
import { CountryDefinition } from '../../types/country';
import { CountryFlag } from '../CountryFlag';

interface CountryAdminBarProps {
  country: CountryDefinition;
  publishedCount: number;
  pendingCount: number;
  sourcesCount: number;
  topicsCount: number;
  isSyncing: boolean;
  onOpenAddModal: () => void;
  onOpenSourcesModal: () => void;
  onOpenTopicsModal: () => void;
  onOpenReviewQueue: () => void;
  onTriggerSync: () => void;
}

export const CountryAdminBar: React.FC<CountryAdminBarProps> = ({
  country,
  publishedCount,
  pendingCount,
  sourcesCount,
  topicsCount,
  isSyncing,
  onOpenAddModal,
  onOpenSourcesModal,
  onOpenTopicsModal,
  onOpenReviewQueue,
  onTriggerSync
}) => {
  return (
    <div className="w-full relative z-30 mb-6">
      <div className="rounded-2xl bg-gradient-to-r from-[#170e22] via-[#0f1224] to-[#1e0d16] border border-[#3B82F6]/40 p-4 sm:p-5 shadow-[0_8px_32px_rgba(59,130,246,0.15)] relative overflow-hidden backdrop-blur-xl">
        {/* Ambient Glows */}
        <div className="pointer-events-none absolute -top-12 -left-12 w-48 h-32 rounded-full bg-[#E50935]/20 blur-2xl" />
        <div className="pointer-events-none absolute -bottom-12 right-12 w-48 h-32 rounded-full bg-[#3B82F6]/20 blur-2xl" />

        <div className="relative z-10 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          {/* Left Title & Status */}
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-[#E50935] to-[#8B5CF6] flex items-center justify-center shadow-md shadow-[#E50935]/30 shrink-0">
              <ShieldCheck className="w-5 h-5 text-white" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-xs font-black uppercase tracking-wider text-white">
                  Country Entertainment Management Engine
                </span>
                <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 font-bold">
                  Admin Active
                </span>
              </div>
              <p className="text-xs text-[#B8B4BC] mt-0.5 flex items-center gap-1.5">
                <span>Managing dedicated entertainment, RSS feeds &amp; dramas for</span>
                <strong className="text-white flex items-center gap-1">
                  <CountryFlag code={country.code} name={country.name} className="w-4 h-3 rounded-[2px]" />
                  {country.name}
                </strong>
              </p>
            </div>
          </div>

          {/* Quick Metrics Badges */}
          <div className="flex items-center gap-2 overflow-x-auto scrollbar-none py-1">
            <div className="px-3 py-1.5 rounded-xl bg-black/40 border border-white/10 text-center shrink-0">
              <span className="text-xs font-bold text-white block">{publishedCount}</span>
              <span className="text-[10px] text-[#B8B4BC]">Published</span>
            </div>
            <div className="px-3 py-1.5 rounded-xl bg-black/40 border border-white/10 text-center shrink-0">
              <span className="text-xs font-bold text-[#3B82F6] block">{sourcesCount}</span>
              <span className="text-[10px] text-[#B8B4BC]">Feeds &amp; APIs</span>
            </div>
            <div className="px-3 py-1.5 rounded-xl bg-black/40 border border-white/10 text-center shrink-0">
              <span className="text-xs font-bold text-[#8B5CF6] block">{topicsCount}</span>
              <span className="text-[10px] text-[#B8B4BC]">Topics</span>
            </div>
            {pendingCount > 0 && (
              <button
                onClick={onOpenReviewQueue}
                className="px-3 py-1.5 rounded-xl bg-amber-500/20 border border-amber-500/40 text-center shrink-0 hover:bg-amber-500/30 transition-colors"
              >
                <span className="text-xs font-bold text-amber-300 block">{pendingCount}</span>
                <span className="text-[10px] text-amber-200">Review Queue</span>
              </button>
            )}
          </div>

          {/* Action Buttons */}
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              onClick={onOpenAddModal}
              className="px-3.5 py-2 rounded-xl cine-btn-primary text-white text-xs font-bold flex items-center gap-1.5 shadow-md shadow-[#E50935]/25 transition-all"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add Content</span>
            </button>

            <button
              onClick={onOpenSourcesModal}
              className="px-3 py-2 rounded-xl bg-white/5 hover:bg-white/10 text-white text-xs font-semibold border border-white/10 flex items-center gap-1.5 transition-colors"
            >
              <Rss className="w-3.5 h-3.5 text-orange-400" />
              <span>RSS &amp; APIs</span>
            </button>

            <button
              onClick={onOpenTopicsModal}
              className="px-3 py-2 rounded-xl bg-white/5 hover:bg-white/10 text-white text-xs font-semibold border border-white/10 flex items-center gap-1.5 transition-colors"
            >
              <Hash className="w-3.5 h-3.5 text-[#3B82F6]" />
              <span>Topics</span>
            </button>

            <button
              onClick={onTriggerSync}
              disabled={isSyncing}
              className="px-3 py-2 rounded-xl bg-blue-600/30 hover:bg-blue-600/40 text-blue-200 text-xs font-semibold border border-blue-500/30 flex items-center gap-1.5 transition-colors disabled:opacity-50"
              title="Fetch latest headlines and playlists from configured country sources"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isSyncing ? 'animate-spin' : ''}`} />
              <span className="hidden sm:inline">{isSyncing ? 'Syncing...' : 'Sync Sources'}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
