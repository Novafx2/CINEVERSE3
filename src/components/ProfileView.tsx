import React, { useEffect, useState } from 'react';
import {
  Bookmark,
  CheckCircle2,
  Crown,
  Download,
  LogOut,
  Settings,
  Bell,
  BellOff,
  Cookie,
  ShieldAlert,
  ShieldCheck,
  Tv
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useMembership } from '../context/MembershipContext';
import { useTheme } from '../context/ThemeContext';
import { formatMembershipDate } from '../utils/membershipPermissions';
import {
  enablePushNotifications,
  getPushSubscriptionState,
  NotificationCategory,
  PushSubscriptionState,
  unsubscribeFromNotifications,
  updateNotificationTopics
} from '../services/pushNotificationService';
import {
  DEFAULT_NOTIFICATION_TOPICS,
  NOTIFICATION_TOPIC_LABELS
} from '../utils/notificationContent';
import { openCookiePreferencesModal } from '../services/cookieConsentService';
import { CinverseLogo } from './CinverseLogo';

interface ProfileViewProps {
  onOpenMembership?: () => void;
}

export const ProfileView: React.FC<ProfileViewProps> = ({ onOpenMembership }) => {
  const { user, isAdmin, signOut, watchlist, openAuthModal } = useAuth();
  const {
    membership,
    isUniversalPremium,
    isExpired,
    paymentRequests,
    openPremiumModal
  } = useMembership();
  const { theme } = useTheme();
  const isLight = theme === 'light';
  const [pushState, setPushState] = useState<PushSubscriptionState | null>(null);
  const [pushBusy, setPushBusy] = useState(false);

  const hasActivePremium =
    isAdmin || (isUniversalPremium && membership.hasDownloadAccess && membership.hasAfterDarkAccess);
  const isRevoked = membership.status === 'revoked';
  const latestPending = paymentRequests.find((r) => r.status === 'pending_verification');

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
    const current = pushState?.topics || [...DEFAULT_NOTIFICATION_TOPICS];
    const next = current.includes(cat) ? current.filter(c => c !== cat) : [...current, cat];
    if (next.length === 0) return;
    setPushState(await updateNotificationTopics(next));
  };

  if (!user) {
    return (
      <div className="max-w-[1440px] 2xl:max-w-[1600px] mx-auto px-4 sm:px-6 md:px-12 py-20 sm:py-24 flex flex-col items-center justify-center text-center gap-6">
        <CinverseLogo
          variant="auto"
          alt="CINEVERSE"
          className="h-11 sm:h-12 w-auto"
        />
        <h1 className="cine-section-heading text-3xl sm:text-5xl text-white">CINEVERSE MOVIES Profile</h1>
        <p className="text-[#B8B4BC] max-w-md text-sm">
          Sign in to CINEVERSE MOVIES to access your profile, watchlist sync, and CINEVERSE PREMIUM ACCESS status.
        </p>
        <button
          type="button"
          onClick={openAuthModal}
          className="cine-btn-primary px-8 py-3.5 rounded-xl text-white font-bold uppercase tracking-wider text-xs sm:text-sm min-h-[46px] hover:scale-105"
        >
          Sign In to CINEVERSE MOVIES
        </button>
      </div>
    );
  }

  const statusHeading = isAdmin
    ? 'Admin Full Access'
    : hasActivePremium
      ? 'PREMIUM ACTIVE'
      : isRevoked
        ? 'REVOKED'
        : isExpired
          ? 'EXPIRED'
          : latestPending
            ? 'PENDING VERIFICATION'
            : 'FREE';

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 md:px-12 py-8 sm:py-12 pb-28 md:pb-14 flex flex-col gap-7 sm:gap-8">
      <div className="cine-card-glass relative p-6 sm:p-8 rounded-3xl shadow-2xl flex flex-col sm:flex-row items-center gap-6">
        {user.avatar ? (
          <img
            src={user.avatar}
            alt={user.name}
            className="w-24 h-24 rounded-2xl object-cover border-2 border-[#7C3AED] shadow-xl"
            referrerPolicy="no-referrer"
          />
        ) : (
          <div className="w-24 h-24 rounded-2xl bg-[#141017] border-2 border-[#7C3AED] shadow-xl flex items-center justify-center text-2xl font-bold text-white">
            {user.name?.[0] || 'U'}
          </div>
        )}

        <div className="flex flex-col items-center sm:items-start gap-2 flex-1 text-center sm:text-left min-w-0">
          <div
            className={`flex items-center justify-center sm:justify-start gap-2 flex-wrap text-xs font-bold uppercase tracking-widest ${
              hasActivePremium
                ? 'text-amber-400'
                : isRevoked || isExpired
                  ? 'text-rose-400'
                  : 'text-emerald-500 dark:text-emerald-400'
            }`}
          >
            {hasActivePremium ? <Crown className="w-3.5 h-3.5" /> : <ShieldCheck className="w-3.5 h-3.5" />}
            <span>
              {hasActivePremium
                ? 'CINEVERSE PREMIUM ACCESS'
                : 'Free Streaming Account'}
            </span>
          </div>
          <h1 className="cine-section-heading text-3xl sm:text-4xl text-white">{user.name}</h1>
          <p className="text-xs text-[#B8B4BC] font-mono truncate max-w-full">{user.email}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {!hasActivePremium && (
            <button
              type="button"
              onClick={() => openPremiumModal({ reason: 'general' })}
              className="px-5 py-3 rounded-xl bg-gradient-to-r from-[#7C3AED] to-[#A855F7] text-white font-bold text-xs shadow-lg hover:brightness-110 transition-all flex items-center gap-2 min-h-[44px] cursor-pointer"
            >
              <Crown className="w-4 h-4 text-amber-300" />
              <span>Upgrade to Premium</span>
            </button>
          )}
          {onOpenMembership && (
            <button
              type="button"
              onClick={onOpenMembership}
              className="px-4 py-3 rounded-xl bg-white/5 hover:bg-white/10 text-white font-semibold text-xs border border-white/15 transition-colors min-h-[44px] cursor-pointer"
            >
              Subscription &amp; History
            </button>
          )}
          <button
            type="button"
            onClick={signOut}
            className="px-5 py-3 rounded-xl bg-[#7C3AED]/15 hover:bg-[#7C3AED]/30 text-white font-semibold text-xs border border-[#7C3AED]/35 transition-colors flex items-center gap-2 min-h-[44px] cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
            <span>Sign Out</span>
          </button>
        </div>
      </div>

      <section
        data-testid="profile-access-details"
        className={`p-5 sm:p-6 rounded-3xl border flex items-start sm:items-center gap-3.5 ${
          hasActivePremium
            ? isLight
              ? 'bg-violet-50 border-violet-300 text-violet-950'
              : 'bg-[#7C3AED]/15 border-[#8B5CF6]/40 text-violet-100'
            : isLight
              ? 'bg-emerald-50 border-emerald-200 text-emerald-950'
              : 'bg-emerald-500/10 border-emerald-500/30 text-emerald-100'
        }`}
      >
        {hasActivePremium ? (
          <Crown className="w-5 h-5 text-amber-400 shrink-0 mt-0.5 sm:mt-0" />
        ) : (
          <CheckCircle2 className="w-5 h-5 text-emerald-500 shrink-0 mt-0.5 sm:mt-0" />
        )}
        <p className="text-xs sm:text-sm leading-relaxed">
          {hasActivePremium
            ? `Your CINEVERSE PREMIUM ACCESS pass is active${
                membership.expiresAt ? ` until ${formatMembershipDate(membership.expiresAt)}` : ''
              }. Movie & Series Downloads and AFTER DARK 18+ Section access are unlocked.`
            : isRevoked
              ? 'Your Premium access was revoked by an administrator. Regular streaming stays 100% free; renew anytime to restore Downloads and After Dark 18+.'
              : isExpired
                ? 'Your CINEVERSE PREMIUM ACCESS pass has expired. Regular streaming stays 100% free; renew to restore Downloads and After Dark 18+.'
                : 'All regular movies, TV series, and web series are freely streamable on CINEVERSE. Upgrade to CINEVERSE PREMIUM ACCESS (PKR 1,500 / 30 Days) to unlock Downloads and After Dark 18+.'}
        </p>
      </section>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-5">
        <div className="cine-card-glass p-5 rounded-2xl flex flex-col gap-2">
          <div className="text-[11px] font-bold text-[#B8B4BC] uppercase tracking-wider">Saved Watchlist</div>
          <div className="cine-section-heading text-2xl text-white flex items-center gap-3">
            <Bookmark className="w-5 h-5 text-[#7C3AED] shrink-0" />
            <span className="tabular-nums">{watchlist.length}</span>
          </div>
        </div>

        <div className="cine-card-glass p-5 rounded-2xl flex flex-col gap-2">
          <div className="text-[11px] font-bold text-[#B8B4BC] uppercase tracking-wider">Streaming Access</div>
          <div className="cine-section-heading text-xl text-white flex items-center gap-2.5">
            <Tv className="w-5 h-5 text-[#8B5CF6] shrink-0" />
            <span>Free Catalog</span>
          </div>
        </div>

        <div className="cine-card-glass p-5 rounded-2xl flex flex-col gap-2">
          <div className="text-[11px] font-bold text-[#B8B4BC] uppercase tracking-wider">Downloads &amp; 18+</div>
          <div className="cine-section-heading text-xl text-white flex items-center gap-2.5">
            {hasActivePremium ? (
              <Download className="w-5 h-5 text-emerald-400 shrink-0" />
            ) : (
              <ShieldAlert className="w-5 h-5 text-amber-400 shrink-0" />
            )}
            <span>{hasActivePremium ? 'Unlocked' : 'Premium Only'}</span>
          </div>
        </div>

        <div className="cine-card-glass p-5 rounded-2xl flex flex-col gap-2">
          <div className="text-[11px] font-bold text-[#B8B4BC] uppercase tracking-wider">Premium Status</div>
          <div className="cine-section-heading text-xl text-white flex items-center gap-2.5">
            <Crown className={`w-5 h-5 shrink-0 ${hasActivePremium ? 'text-amber-400' : 'text-[#8B5CF6]'}`} />
            <span>{statusHeading}</span>
          </div>
          {hasActivePremium && membership.expiresAt && !isAdmin && (
            <div className="text-[11px] text-[#B8B4BC]">
              Expires: {formatMembershipDate(membership.expiresAt)}
            </div>
          )}
        </div>
      </div>

      {/* Push Notifications & Cookie Controls */}
      <div className="cine-card-glass p-6 sm:p-8 rounded-3xl flex flex-col gap-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            {pushState?.subscribed ? (
              <Bell className="w-5 h-5 text-emerald-400" />
            ) : (
              <BellOff className="w-5 h-5 text-[#7C3AED]" />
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
            className={`px-5 py-2.5 rounded-full text-xs font-bold transition-all shrink-0 cursor-pointer ${
              pushState?.subscribed
                ? 'bg-white/10 hover:bg-red-500/20 border border-white/20 text-white'
                : 'cine-btn-primary text-white'
            }`}
          >
            {pushBusy ? 'Updating...' : pushState?.subscribed ? 'Unsubscribe' : 'Enable Notifications'}
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {NOTIFICATION_TOPIC_LABELS.map(cat => {
            const active = (pushState?.topics || DEFAULT_NOTIFICATION_TOPICS).includes(cat.id);
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => handleToggleCategory(cat.id)}
                className={`px-3 py-1.5 rounded-full text-xs font-semibold border transition-colors cursor-pointer ${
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
            className="px-4 py-2 rounded-full bg-white/5 hover:bg-white/10 border border-white/15 text-xs font-semibold text-white cursor-pointer"
          >
            Manage Cookie Preferences
          </button>
        </div>
      </div>

      <div className="cine-card-glass p-6 sm:p-8 rounded-3xl flex flex-col gap-6">
        <h2 className="cine-section-heading text-2xl text-white flex items-center gap-3">
          <Settings className="w-5 h-5 text-[#7C3AED]" />
          <span>Streaming Preferences</span>
        </h2>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 sm:gap-5">
          <div className="flex flex-col gap-2 p-4 rounded-2xl bg-[#141017] border border-white/10">
            <div className="text-[11px] font-bold text-[#B8B4BC] uppercase">Video Quality</div>
            <div className="text-sm font-semibold text-white">Adaptive — All Available Qualities Unlocked</div>
          </div>
          <div className="flex flex-col gap-2 p-4 rounded-2xl bg-[#141017] border border-white/10">
            <div className="text-[11px] font-bold text-[#B8B4BC] uppercase">Access Model</div>
            <div className="text-sm font-semibold text-white">Free Public Access (Ad-Supported)</div>
          </div>
        </div>
      </div>
    </div>
  );
};
