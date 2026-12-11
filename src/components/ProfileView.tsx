import React, { useEffect, useState } from 'react';
import { User, Bookmark, Settings, LogOut, Crown, CheckCircle2, Bell, BellOff, Cookie } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import {
  enablePushNotifications,
  getPushSubscriptionState,
  NotificationCategory,
  PushSubscriptionState,
  unsubscribeFromNotifications,
  updateNotificationTopics
} from '../services/pushNotificationService';
import { openCookiePreferencesModal } from '../services/cookieConsentService';

export const ProfileView: React.FC = () => {
  const { user, signOut, watchlist, openAuthModal } = useAuth();
  const [pushState, setPushState] = useState<PushSubscriptionState | null>(null);
  const [pushBusy, setPushBusy] = useState(false);

  useEffect(() => {
    void getPushSubscriptionState().then(setPushState);
  }, []);

  const handleTogglePush = async () => {
    setPushBusy(true);
    try {
      if (pushState?.subscribed) {
        setPushState(await unsubscribeFromNotifications());
      } else {
        setPushState(await enablePushNotifications(pushState?.topics));
      }
    } finally {
      setPushBusy(false);
    }
  };

  const handleToggleCategory = async (cat: NotificationCategory) => {
    const current = pushState?.topics || ['movies', 'tv', 'web-series', 'episodes'];
    const next = current.includes(cat) ? current.filter(c => c !== cat) : [...current, cat];
    if (next.length === 0) return;
    setPushState(await updateNotificationTopics(next));
  };

  if (!user) {
    return (
      <div className="max-w-[1440px] 2xl:max-w-[1600px] mx-auto px-4 sm:px-6 md:px-12 py-20 sm:py-24 flex flex-col items-center justify-center text-center gap-6">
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
    <div className="max-w-5xl mx-auto px-4 sm:px-6 md:px-12 py-8 sm:py-12 flex flex-col gap-7 sm:gap-8">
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

      {/* Push Notifications & Cookie Controls */}
      <div className="cine-card-glass p-6 sm:p-8 rounded-3xl flex flex-col gap-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            {pushState?.subscribed ? (
              <Bell className="w-5 h-5 text-emerald-400" />
            ) : (
              <BellOff className="w-5 h-5 text-[#E50935]" />
            )}
            <div>
              <h2 className="cine-section-heading text-2xl text-white">Push Notification Preferences</h2>
              <p className="text-xs text-[#B8B4BC]">
                {pushState?.subscribed
                  ? 'Subscribed to new CINEVERSE movie, TV series, and episode release alerts.'
                  : 'Currently unsubscribed. Enable alerts to be notified when new releases arrive.'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleTogglePush}
            disabled={pushBusy}
            className={`px-5 py-2.5 rounded-full text-xs font-bold transition-all shrink-0 ${
              pushState?.subscribed
                ? 'bg-white/10 hover:bg-red-500/20 border border-white/20 text-white'
                : 'cine-btn-primary text-white'
            }`}
          >
            {pushBusy ? 'Updating...' : pushState?.subscribed ? 'Unsubscribe' : 'Enable Notifications'}
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {(
            [
              { id: 'movies', label: 'New Movies' },
              { id: 'tv', label: 'TV Series' },
              { id: 'web-series', label: 'Web Series' },
              { id: 'episodes', label: 'New Episodes' }
            ] as const
          ).map(cat => {
            const active = (pushState?.topics || ['movies', 'tv', 'web-series', 'episodes']).includes(cat.id);
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => handleToggleCategory(cat.id)}
                className={`px-3 py-1.5 rounded-full text-xs font-semibold border transition-colors ${
                  active
                    ? 'bg-[#3B82F6]/20 border-[#3B82F6]/60 text-white'
                    : 'bg-white/5 border-white/10 text-[#B8B4BC]'
                }`}
              >
                {cat.label}
              </button>
            );
          })}
        </div>

        <div className="pt-3 border-t border-white/10 flex items-center justify-between gap-4 flex-wrap">
          <div className="flex items-center gap-2 text-xs text-[#B8B4BC]">
            <Cookie className="w-4 h-4 text-[#60A5FA]" />
            <span>Cookie &amp; Privacy Preferences are managed independently from push permissions.</span>
          </div>
          <button
            type="button"
            onClick={openCookiePreferencesModal}
            className="px-4 py-2 rounded-full bg-white/5 hover:bg-white/10 border border-white/15 text-xs font-semibold text-white"
          >
            Manage Cookie Preferences
          </button>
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

