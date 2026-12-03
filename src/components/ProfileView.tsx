import React from 'react';
import { User, Bookmark, Settings, LogOut, Crown, CheckCircle2 } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

export const ProfileView: React.FC = () => {
  const { user, signOut, watchlist, openAuthModal } = useAuth();

  if (!user) {
    return (
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-20 sm:py-24 flex flex-col items-center justify-center text-center gap-6">
        <div className="w-20 h-20 rounded-3xl bg-[#141017] border border-[#E50935]/40 flex items-center justify-center text-[#E50935]">
          <User className="w-10 h-10" />
        </div>
        <h1 className="cine-section-heading text-3xl sm:text-5xl text-white">Profile &amp; Preferences</h1>
        <p className="text-[#B8B4BC] max-w-md text-sm">
          Sign in to access your CINEVERSE profile, watchlist sync, and personalized playback preferences.
        </p>
        <button
          type="button"
          onClick={openAuthModal}
          className="cine-btn-primary px-8 py-3.5 rounded-xl text-white font-bold uppercase tracking-wider text-xs sm:text-sm min-h-[46px] hover:scale-105"
        >
          Sign In Now
        </button>
      </div>
    );
  }

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 py-8 sm:py-12 flex flex-col gap-7 sm:gap-8">
      <div className="cine-card-glass relative p-6 sm:p-8 rounded-3xl shadow-2xl flex flex-col sm:flex-row items-center gap-6">
        {user.avatar ? (
          <img
            src={user.avatar}
            alt={user.name}
            className="w-24 h-24 rounded-2xl object-cover border-2 border-[#E50935] shadow-xl"
            referrerPolicy="no-referrer"
          />
        ) : (
          <div className="w-24 h-24 rounded-2xl bg-[#141017] border-2 border-[#E50935] shadow-xl flex items-center justify-center text-2xl font-bold text-white">
            {user.name?.[0] || 'U'}
          </div>
        )}

        <div className="flex flex-col items-center sm:items-start gap-2 flex-1 text-center sm:text-left">
          <div className="flex items-center gap-2 text-[#F04478] text-xs font-bold uppercase tracking-widest">
            <Crown className="w-3.5 h-3.5 text-[#E50935]" />
            <span>{user.subscriptionTier}</span>
          </div>
          <h1 className="cine-section-heading text-3xl sm:text-4xl text-white">{user.name}</h1>
          <p className="text-xs text-[#B8B4BC] font-mono">{user.email}</p>
        </div>

        <button
          type="button"
          onClick={signOut}
          className="px-5 py-3 rounded-xl bg-[#E50935]/15 hover:bg-[#E50935]/30 text-white font-semibold text-xs border border-[#E50935]/35 transition-colors flex items-center gap-2 min-h-[44px]"
        >
          <LogOut className="w-4 h-4" />
          <span>Sign Out</span>
        </button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 sm:gap-6">
        <div className="cine-card-glass p-6 rounded-2xl flex flex-col gap-2">
          <div className="text-[11px] font-bold text-[#B8B4BC] uppercase tracking-wider">Saved Watchlist</div>
          <div className="cine-section-heading text-3xl text-white flex items-center gap-3">
            <Bookmark className="w-6 h-6 text-[#E50935] shrink-0" />
            <span>{watchlist.length} Titles</span>
          </div>
        </div>

        <div className="cine-card-glass p-6 rounded-2xl flex flex-col gap-2">
          <div className="text-[11px] font-bold text-[#B8B4BC] uppercase tracking-wider">Playback Profile</div>
          <div className="cine-section-heading text-3xl text-white flex items-center gap-3">
            <Crown className="w-6 h-6 text-amber-400 shrink-0" />
            <span>4K HDR</span>
          </div>
        </div>

        <div className="cine-card-glass p-6 rounded-2xl flex flex-col gap-2">
          <div className="text-[11px] font-bold text-[#B8B4BC] uppercase tracking-wider">Account Status</div>
          <div className="cine-section-heading text-3xl text-white flex items-center gap-3">
            <CheckCircle2 className="w-6 h-6 text-emerald-400 shrink-0" />
            <span>Active</span>
          </div>
        </div>
      </div>

      <div className="cine-card-glass p-6 sm:p-8 rounded-3xl flex flex-col gap-6">
        <h2 className="cine-section-heading text-2xl text-white flex items-center gap-3">
          <Settings className="w-5 h-5 text-[#E50935]" />
          <span>Streaming Preferences</span>
        </h2>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 sm:gap-5">
          <div className="flex flex-col gap-2 p-4 rounded-2xl bg-[#141017] border border-white/10">
            <div className="text-[11px] font-bold text-[#B8B4BC] uppercase">Video Quality</div>
            <div className="text-sm font-semibold text-white">Adaptive 4K UHD &amp; HDR</div>
          </div>
          <div className="flex flex-col gap-2 p-4 rounded-2xl bg-[#141017] border border-white/10">
            <div className="text-[11px] font-bold text-[#B8B4BC] uppercase">Audio Output</div>
            <div className="text-sm font-semibold text-white">Surround &amp; Spatial Audio</div>
          </div>
        </div>
      </div>
    </div>
  );
};
