import React from 'react';
import {
  User as UserIcon,
  Bookmark,
  Clock,
  Globe,
  Sun,
  Moon,
  Monitor,
  ShieldCheck,
  LogOut,
  ChevronRight,
  ChevronDown,
  Crown,
  LogIn
} from 'lucide-react';
import { CountryFlag } from './CountryFlag';
import { useTheme, ThemePreference } from '../context/ThemeContext';
import { useMembership } from '../context/MembershipContext';

interface ProfileDropdownMenuProps {
  user: any;
  watchlist: string[];
  isLight: boolean;
  isAdmin: boolean;
  selectedCountry: { code: string; name: string } | null;
  setCurrentTab: (tab: string) => void;
  setProfileDropdownOpen: (open: boolean) => void;
  setCountryModalOpen: (open: boolean) => void;
  toggleTheme: () => void;
  signOut: () => void;
  openAuthModal: () => void;
}

/**
 * Redesigned CINEVERSE Profile / Account Menu matching the exact visual reference
 * with Dark Mode (charcoal glass, purple/electric blue glows) and Light Mode
 * (white glass, soft blue gradients), gold Admin CMS, red Sign Out, and dynamic user info.
 */
export const ProfileDropdownMenu: React.FC<ProfileDropdownMenuProps> = ({
  user,
  watchlist,
  isLight,
  isAdmin,
  selectedCountry,
  setCurrentTab,
  setProfileDropdownOpen,
  setCountryModalOpen,
  toggleTheme,
  signOut,
  openAuthModal
}) => {
  const { themePreference, setThemePreference } = useTheme();
  const { isUniversalPremium, membership } = useMembership();
  const isPremiumActive =
    isAdmin || (isUniversalPremium && membership.hasDownloadAccess && membership.hasAfterDarkAccess);
  const displayName = user?.name || user?.displayName || user?.email?.split('@')[0] || 'Cineverse Member';
  const displayEmail = user?.email || 'member@cineverse.com';
  const avatarInitial = (displayName?.[0] || displayEmail?.[0] || 'C').toUpperCase();

  return (
    <div
      data-testid="profile-dropdown-menu"
      className={`absolute right-0 mt-3 w-80 sm:w-88 rounded-2xl p-3.5 shadow-2xl flex flex-col gap-2 z-50 backdrop-blur-xl transition-all duration-300 animate-in fade-in slide-in-from-top-2 ${
        isLight
          ? 'bg-gradient-to-br from-white via-[#F4F7FF] to-[#EBF1FF] border border-blue-300/80 shadow-[0_24px_60px_rgba(37,99,235,0.22),0_0_25px_rgba(59,130,246,0.18)] text-slate-900'
          : 'bg-[#0B0C12]/95 border border-[#8B5CF6]/50 shadow-[0_24px_60px_rgba(0,0,0,0.85),0_0_30px_rgba(139,92,246,0.3)] text-white'
      }`}
    >
      {/* Dynamic Profile Header Card (No "Global" or generic heading) */}
      {user ? (
        <div
          className={`relative rounded-2xl p-3.5 flex items-center justify-between gap-3 overflow-hidden ${
            isLight
              ? 'bg-gradient-to-r from-white via-[#F5F8FF] to-[#EAF2FF] border border-blue-200/90 shadow-[0_4px_16px_rgba(37,99,235,0.08)]'
              : 'bg-[#141520] border border-[#8B5CF6]/60 shadow-[inset_0_1px_3px_rgba(255,255,255,0.15),0_0_15px_rgba(139,92,246,0.2)]'
          }`}
        >
          {/* Ambient background glow */}
          <div
            className={`absolute -right-10 -top-10 w-32 h-32 rounded-full blur-2xl pointer-events-none ${
              isLight ? 'bg-blue-400/15' : 'bg-[#8B5CF6]/25'
            }`}
            aria-hidden="true"
          />

          <div className="flex items-center gap-3 min-w-0 relative z-10">
            {/* Avatar */}
            <div className="relative shrink-0">
              {user.photoURL ? (
                <img
                  src={user.photoURL}
                  alt={`${displayName} profile avatar`}
                  width={44}
                  height={44}
                  className={`w-11 h-11 rounded-full object-cover ring-2 ${
                    isLight
                      ? 'ring-blue-500 shadow-md'
                      : 'ring-[#8B5CF6]/80 shadow-[0_0_10px_rgba(139,92,246,0.35)]'
                  }`}
                  referrerPolicy="no-referrer"
                />
              ) : (
                <div
                  className={`w-11 h-11 rounded-full flex items-center justify-center text-base font-black text-white ring-2 ${
                    isLight
                      ? 'bg-gradient-to-br from-blue-600 to-indigo-600 ring-blue-500 shadow-md'
                      : 'bg-gradient-to-br from-[#8B5CF6] to-[#6366F1] ring-[#8B5CF6]/80 shadow-[0_0_10px_rgba(139,92,246,0.35)]'
                  }`}
                >
                  {avatarInitial}
                </div>
              )}
            </div>

            {/* Name + Verified Badge + Email */}
            <div className="flex flex-col min-w-0">
              <div className="flex items-center gap-1.5 min-w-0 flex-wrap">
                <span className="text-sm font-extrabold truncate tracking-tight">
                  {displayName}
                </span>
                <span
                  className="inline-flex items-center justify-center w-3.5 h-3.5 rounded-full bg-blue-500 text-white shrink-0 shadow-sm"
                  title="Verified Account"
                >
                  <svg className="w-2.5 h-2.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={3.5}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                  </svg>
                </span>
              </div>
              <span className={`text-[11px] truncate font-medium ${isLight ? 'text-slate-500' : 'text-[#B8B4BC]'}`}>
                {displayEmail}
              </span>
            </div>
          </div>

          <ChevronDown className={`w-4 h-4 shrink-0 opacity-70 relative z-10 ${isLight ? 'text-slate-600' : 'text-slate-300'}`} />
        </div>
      ) : (
        <div
          className={`rounded-2xl p-3.5 flex items-center justify-between gap-3 ${
            isLight ? 'bg-white border border-slate-200' : 'bg-[#141520] border border-white/10'
          }`}
        >
          <div className="flex flex-col gap-0.5">
            <span className="text-xs font-bold">Guest Account</span>
            <span className={`text-[11px] ${isLight ? 'text-slate-500' : 'text-[#B8B4BC]'}`}>
              Sign in to unlock full sync & features
            </span>
          </div>
          <button
            type="button"
            onClick={() => { openAuthModal(); setProfileDropdownOpen(false); }}
            className="cine-btn-primary px-3 py-1.5 rounded-xl text-xs font-bold text-white flex items-center gap-1.5 shrink-0"
          >
            <LogIn className="w-3.5 h-3.5" />
            <span>Sign In</span>
          </button>
        </div>
      )}

      {/* Menu List */}
      <div className="flex flex-col gap-1.5 pt-1">
        {/* 1. My Profile */}
        <button
          type="button"
          onClick={() => { setCurrentTab('profile'); setProfileDropdownOpen(false); }}
          className={`flex items-center justify-between px-3.5 py-3 rounded-xl text-xs font-semibold transition-all group min-h-[46px] ${
            isLight
              ? 'bg-white hover:bg-[#EFF6FF] border border-blue-100/80 hover:border-blue-300 text-slate-800 shadow-[0_2px_5px_rgba(0,0,0,0.02)]'
              : 'bg-[#141520]/75 hover:bg-[#1D1F30] border border-white/[0.08] hover:border-[#8B5CF6]/50 text-slate-200'
          }`}
        >
          <span className="flex items-center gap-3">
            <UserIcon className={`w-4 h-4 transition-colors ${isLight ? 'text-blue-600 group-hover:text-blue-700' : 'text-[#A78BFA] group-hover:text-white'}`} />
            <span>My Profile</span>
          </span>
          <ChevronRight className={`w-4 h-4 opacity-50 group-hover:opacity-100 transition-all group-hover:translate-x-0.5 ${isLight ? 'text-slate-500' : 'text-slate-400'}`} />
        </button>

        {/* 1b. Premium Access */}
        <button
          type="button"
          onClick={() => { setCurrentTab('subscription'); setProfileDropdownOpen(false); }}
          className={`flex items-center justify-between px-3.5 py-3 rounded-xl text-xs font-bold transition-all group min-h-[46px] ${
            isLight
              ? 'bg-violet-50 hover:bg-violet-100 border border-violet-200 text-[#5B21B6]'
              : 'bg-[#7C3AED]/15 hover:bg-[#7C3AED]/25 border border-[#8B5CF6]/40 text-white'
          }`}
        >
          <span className="flex items-center gap-3">
            <Crown className="w-4 h-4 text-amber-400" />
            <span>CINEVERSE PREMIUM ACCESS</span>
          </span>
          <span className="text-[10px] font-extrabold uppercase px-2 py-0.5 rounded-full bg-amber-400/15 text-amber-400 border border-amber-400/35">
            {isPremiumActive ? 'ACTIVE' : 'PKR 1,500'}
          </span>
        </button>

        {/* 2. My Watchlist */}
        <button
          type="button"
          onClick={() => { setCurrentTab('watchlist'); setProfileDropdownOpen(false); }}
          className={`flex items-center justify-between px-3.5 py-3 rounded-xl text-xs font-semibold transition-all group min-h-[46px] ${
            isLight
              ? 'bg-white hover:bg-[#EFF6FF] border border-blue-100/80 hover:border-blue-300 text-slate-800 shadow-[0_2px_5px_rgba(0,0,0,0.02)]'
              : 'bg-[#141520]/75 hover:bg-[#1D1F30] border border-white/[0.08] hover:border-[#8B5CF6]/50 text-slate-200'
          }`}
        >
          <span className="flex items-center gap-3">
            <Bookmark className={`w-4 h-4 transition-colors ${isLight ? 'text-blue-600 group-hover:text-blue-700' : 'text-[#A78BFA] group-hover:text-white'}`} />
            <span>My Watchlist ({watchlist.length})</span>
          </span>
          <ChevronRight className={`w-4 h-4 opacity-50 group-hover:opacity-100 transition-all group-hover:translate-x-0.5 ${isLight ? 'text-slate-500' : 'text-slate-400'}`} />
        </button>

        {/* 3. Continue Watching */}
        <button
          type="button"
          onClick={() => { setCurrentTab('home'); setProfileDropdownOpen(false); }}
          className={`flex items-center justify-between px-3.5 py-3 rounded-xl text-xs font-semibold transition-all group min-h-[46px] ${
            isLight
              ? 'bg-white hover:bg-[#EFF6FF] border border-blue-100/80 hover:border-blue-300 text-slate-800 shadow-[0_2px_5px_rgba(0,0,0,0.02)]'
              : 'bg-[#141520]/75 hover:bg-[#1D1F30] border border-white/[0.08] hover:border-[#8B5CF6]/50 text-slate-200'
          }`}
        >
          <span className="flex items-center gap-3">
            <Clock className={`w-4 h-4 transition-colors ${isLight ? 'text-blue-600 group-hover:text-blue-700' : 'text-[#A78BFA] group-hover:text-white'}`} />
            <span>Continue Watching</span>
          </span>
          <ChevronRight className={`w-4 h-4 opacity-50 group-hover:opacity-100 transition-all group-hover:translate-x-0.5 ${isLight ? 'text-slate-500' : 'text-slate-400'}`} />
        </button>

        {/* 4. Region / Country */}
        <button
          type="button"
          onClick={() => { setCountryModalOpen(true); setProfileDropdownOpen(false); }}
          className={`flex items-center justify-between px-3.5 py-3 rounded-xl text-xs font-semibold transition-all group min-h-[46px] ${
            isLight
              ? 'bg-white hover:bg-[#EFF6FF] border border-blue-100/80 hover:border-blue-300 text-slate-800 shadow-[0_2px_5px_rgba(0,0,0,0.02)]'
              : 'bg-[#141520]/75 hover:bg-[#1D1F30] border border-white/[0.08] hover:border-[#8B5CF6]/50 text-slate-200'
          }`}
        >
          <span className="flex items-center gap-3">
            <Globe className={`w-4 h-4 transition-colors ${isLight ? 'text-blue-600 group-hover:text-blue-700' : 'text-[#A78BFA] group-hover:text-white'}`} />
            <span>Region / Country</span>
          </span>
          <span className="text-[11px] font-bold flex items-center gap-1.5">
            {selectedCountry ? (
              <>
                <CountryFlag code={selectedCountry.code} name={selectedCountry.name} className="w-4 h-3 rounded-[2px] overflow-hidden shadow-sm" />
                <span className={isLight ? 'text-slate-700' : 'text-slate-200'}>{selectedCountry.code}</span>
              </>
            ) : (
              <span>Global</span>
            )}
            <ChevronRight className={`w-3.5 h-3.5 opacity-50 ${isLight ? 'text-slate-500' : 'text-slate-400'}`} />
          </span>
        </button>

        {/* 6. Appearance (Dark / Auto / Light) */}
        <div
          className={`flex items-center justify-between px-3.5 py-2.5 rounded-xl text-xs font-semibold transition-all min-h-[46px] ${
            isLight
              ? 'bg-white border border-blue-100/80 text-slate-800 shadow-[0_2px_5px_rgba(0,0,0,0.02)]'
              : 'bg-[#141520]/75 border border-white/[0.08] text-slate-200'
          }`}
        >
          <span className="flex items-center gap-3">
            {themePreference === 'auto' ? (
              <Monitor className={`w-4 h-4 ${isLight ? 'text-blue-600' : 'text-[#A78BFA]'}`} />
            ) : isLight ? (
              <Sun className="w-4 h-4 text-blue-600" />
            ) : (
              <Moon className="w-4 h-4 text-[#A78BFA]" />
            )}
            <span>Theme</span>
          </span>
          <div className={`inline-flex items-center rounded-lg p-0.5 border ${isLight ? 'bg-slate-100 border-slate-200' : 'bg-[#0C0E18] border-white/10'}`}>
            {(['dark', 'auto', 'light'] as ThemePreference[]).map((opt) => {
              const selected = themePreference === opt;
              return (
                <button
                  key={opt}
                  type="button"
                  onClick={() => setThemePreference(opt)}
                  className={`px-2 py-1 rounded-md text-[10px] font-bold capitalize transition-colors cursor-pointer ${
                    selected
                      ? 'bg-[#8B5CF6] text-white shadow-sm'
                      : isLight
                        ? 'text-slate-600 hover:text-slate-900'
                        : 'text-slate-300 hover:text-white'
                  }`}
                >
                  {opt}
                </button>
              );
            })}
          </div>
        </div>

        {/* 7. Admin CMS Dashboard (Gold Premium Styling in both themes) */}
        {isAdmin && (
          <button
            type="button"
            onClick={() => { setCurrentTab('admin'); setProfileDropdownOpen(false); }}
            className={`flex items-center justify-between px-3.5 py-3 rounded-xl text-xs font-bold transition-all group min-h-[46px] ${
              isLight
                ? 'bg-gradient-to-r from-amber-100 via-amber-50 to-yellow-100 hover:from-amber-200 hover:to-yellow-200 border border-amber-400/70 text-amber-900 shadow-[0_0_15px_rgba(245,158,11,0.25)]'
                : 'bg-gradient-to-r from-amber-500/20 via-amber-600/15 to-yellow-500/20 hover:from-amber-500/30 hover:to-yellow-500/30 border border-amber-400/60 text-amber-300 shadow-[0_0_15px_rgba(245,158,11,0.3)]'
            }`}
          >
            <span className="flex items-center gap-3">
              <ShieldCheck className="w-4 h-4 text-amber-500 group-hover:scale-110 transition-transform" />
              <span>Admin CMS Dashboard</span>
            </span>
            <ChevronRight className="w-4 h-4 text-amber-400 group-hover:translate-x-0.5 transition-transform" />
          </button>
        )}

        {/* 8. Sign Out (Red Styling in both themes) */}
        {user && (
          <button
            type="button"
            onClick={() => { signOut(); setProfileDropdownOpen(false); }}
            className={`flex items-center justify-between px-3.5 py-3 rounded-xl text-xs font-semibold transition-all group min-h-[46px] ${
              isLight
                ? 'bg-red-500/10 hover:bg-red-500/20 border border-red-300/80 text-red-600 hover:text-red-700 shadow-[0_0_10px_rgba(239,68,68,0.15)]'
                : 'bg-red-500/15 hover:bg-red-500/25 border border-red-500/40 text-red-400 hover:text-red-300 shadow-[0_0_12px_rgba(239,68,68,0.25)]'
            }`}
          >
            <span className="flex items-center gap-3">
              <LogOut className="w-4 h-4 text-red-500 group-hover:-translate-x-0.5 transition-transform" />
              <span>Sign Out</span>
            </span>
            <ChevronRight className="w-4 h-4 text-red-400 opacity-70 group-hover:opacity-100 transition-opacity" />
          </button>
        )}
      </div>
    </div>
  );
};
