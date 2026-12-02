import React from 'react';
import { User, ShieldCheck, Film, Bookmark, Settings, LogOut, Crown, CheckCircle2 } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

export const ProfileView: React.FC = () => {
  const { user, signOut, watchlist, openAuthModal } = useAuth();

  if (!user) {
    return (
      <div className="max-w-7xl mx-auto px-6 py-24 flex flex-col items-center justify-center text-center gap-6">
        <div className="w-20 h-20 rounded-3xl bg-purple-600/20 border border-purple-500/30 flex items-center justify-center text-purple-400">
          <User className="w-10 h-10" />
        </div>
        <h2 className="text-3xl font-extrabold text-white">Not Signed In</h2>
        <p className="text-slate-400 max-w-md text-sm">
          Sign in to access your user profile, active subscription plan, and customized streaming preferences.
        </p>
        <button
          onClick={openAuthModal}
          className="px-8 py-3.5 rounded-xl bg-gradient-to-r from-purple-600 to-blue-600 text-white font-bold text-sm shadow-xl shadow-purple-600/30 hover:scale-105 transition-all"
        >
          Sign In Now
        </button>
      </div>
    );
  }

  return (
    <div className="max-w-4xl mx-auto px-6 py-12 flex flex-col gap-8">
      {/* Profile Header Card */}
      <div className="relative p-8 rounded-3xl bg-gradient-to-r from-[#12121c] to-[#1a1829] border border-white/10 shadow-2xl flex flex-col sm:flex-row items-center gap-6">
        {user.avatar ? (
          <img
            src={user.avatar}
            alt={user.name}
            className="w-24 h-24 rounded-2xl object-cover border-2 border-purple-500 shadow-xl"
            referrerPolicy="no-referrer"
          />
        ) : (
          <div className="w-24 h-24 rounded-2xl bg-purple-600/30 border-2 border-purple-500 shadow-xl flex items-center justify-center text-2xl font-bold text-white">
            {user.name?.[0] || 'U'}
          </div>
        )}

        <div className="flex flex-col items-center sm:items-start gap-2 flex-1 text-center sm:text-left">
          <div className="flex items-center gap-2 px-3 py-1 rounded-full bg-purple-600/20 border border-purple-500/30 text-purple-300 text-xs font-semibold">
            <Crown className="w-3.5 h-3.5" />
            <span>{user.subscriptionTier}</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-white">{user.name}</h1>
          <p className="text-xs text-slate-400 font-mono">{user.email}</p>
        </div>

        <button
          onClick={signOut}
          className="px-5 py-2.5 rounded-xl bg-red-600/20 hover:bg-red-600/30 text-red-400 font-semibold text-xs border border-red-500/30 transition-colors flex items-center gap-2"
        >
          <LogOut className="w-4 h-4" />
          <span>Sign Out</span>
        </button>
      </div>

      {/* Stats Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-6">
        <div className="p-6 rounded-2xl bg-[#12121c] border border-white/5 flex flex-col gap-2">
          <div className="text-xs font-bold text-slate-400 uppercase tracking-wider">Saved Watchlist</div>
          <div className="text-3xl font-extrabold text-white flex items-center gap-3">
            <Bookmark className="w-6 h-6 text-purple-400" />
            <span>{watchlist.length} Titles</span>
          </div>
        </div>

        <div className="p-6 rounded-2xl bg-[#12121c] border border-white/5 flex flex-col gap-2">
          <div className="text-xs font-bold text-slate-400 uppercase tracking-wider">Streaming Resolution</div>
          <div className="text-3xl font-extrabold text-white flex items-center gap-3">
            <Crown className="w-6 h-6 text-amber-400" />
            <span>4K HDR</span>
          </div>
        </div>

        <div className="p-6 rounded-2xl bg-[#12121c] border border-white/5 flex flex-col gap-2">
          <div className="text-xs font-bold text-slate-400 uppercase tracking-wider">Account Status</div>
          <div className="text-3xl font-extrabold text-white flex items-center gap-3">
            <CheckCircle2 className="w-6 h-6 text-emerald-400" />
            <span>Active</span>
          </div>
        </div>
      </div>

      {/* Account Settings Section */}
      <div className="p-8 rounded-3xl bg-[#12121c] border border-white/10 flex flex-col gap-6">
        <h3 className="text-lg font-bold text-white flex items-center gap-3">
          <Settings className="w-5 h-5 text-purple-400" />
          <span>Streaming Preferences & Plan</span>
        </h3>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
          <div className="flex flex-col gap-2 p-4 rounded-2xl bg-white/5 border border-white/5">
            <div className="text-xs font-bold text-slate-400 uppercase">Video Quality</div>
            <div className="text-sm font-semibold text-white">Always Maximum (4K UHD Dolby Vision)</div>
          </div>
          <div className="flex flex-col gap-2 p-4 rounded-2xl bg-white/5 border border-white/5">
            <div className="text-xs font-bold text-slate-400 uppercase">Audio Output</div>
            <div className="text-sm font-semibold text-white">Dolby Atmos Spatial Audio</div>
          </div>
        </div>
      </div>
    </div>
  );
};
