import React, { useState } from 'react';
import { ChevronRight, Crown, ShieldCheck, Sparkles, User as UserIcon } from 'lucide-react';
import { useTheme } from '../context/ThemeContext';
import { CinverseLogo } from './CinverseLogo';

export interface MemberCardUser {
  id: string;
  name: string;
  email: string;
  avatar: string;
  role?: 'admin' | 'editor' | 'member';
}

interface CineverseMemberCardProps {
  user: MemberCardUser | null;
  isAdmin?: boolean;
  isBasicMember?: boolean;
  variant: 'header' | 'sidebar' | 'modal';
  onClick?: () => void;
  className?: string;
}

function getInitials(name?: string, email?: string): string {
  const source = (name || '').trim();
  if (source) {
    const parts = source.split(/\s+/).filter(Boolean);
    if (parts.length >= 2) {
      return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
    }
    return source.slice(0, 2).toUpperCase();
  }
  if (email) {
    return email.slice(0, 1).toUpperCase();
  }
  return 'C';
}

/**
 * Theme-adaptive CINEVERSE Member Card.
 * - `header`: wide sleek horizontal pass integrated between Search Bar and After Dark 18+.
 * - `sidebar`: compact membership panel placed naturally inside the mobile slide-in drawer.
 * - `modal`: showcase membership pass inside the Member Profile / Details dialog.
 *
 * Displays genuine authenticated user details only (no fabricated IDs, tiers, or stats).
 */
export const CineverseMemberCard: React.FC<CineverseMemberCardProps> = ({
  user,
  isAdmin = false,
  isBasicMember = false,
  variant,
  onClick,
  className = ''
}) => {
  const { theme } = useTheme();
  const isLight = theme === 'light';
  const [avatarFailed, setAvatarFailed] = useState(false);

  const hasValidAvatar = Boolean(user?.avatar && !avatarFailed);
  const displayName = user ? user.name || 'CINEVERSE Member' : 'Guest Member';
  const statusLabel = user
    ? isAdmin
      ? 'Admin'
      : isBasicMember
        ? 'PREMIUM'
        : 'Free'
    : 'Sign In';
  const initials = user ? getInitials(user.name, user.email) : '';

  const surfaceClass = isLight
    ? 'bg-gradient-to-r from-white/95 via-[#F7F3FF]/95 to-[#EBE2FF]/92 border-[#8B5CF6]/30 hover:border-[#7C3AED]/60 text-[#14121F] shadow-[0_6px_20px_-8px_rgba(109,40,217,0.22),inset_0_1px_0_rgba(255,255,255,0.9)]'
    : 'bg-gradient-to-r from-[#1A132C]/92 via-[#140F22]/94 to-[#23153C]/90 border-[#8B5CF6]/40 hover:border-[#A78BFA]/75 text-white shadow-[0_6px_22px_-6px_rgba(124,58,237,0.42),inset_0_1px_0_rgba(255,255,255,0.08)]';

  const statusPillClass = user
    ? isAdmin
      ? isLight
        ? 'bg-amber-100/90 text-amber-800 border-amber-300/80'
        : 'bg-amber-400/15 text-amber-300 border-amber-400/35'
      : isBasicMember
        ? 'bg-gradient-to-r from-[#6D28D9] to-[#7C3AED] text-white border-[#A78BFA]/45 shadow-sm'
        : isLight
          ? 'bg-[#EDE9FE] text-[#6D28D9] border-[#7C3AED]/25'
          : 'bg-[#7C3AED]/25 text-[#DDD6FE] border-[#A78BFA]/35'
    : isLight
      ? 'bg-[#7C3AED] text-white border-[#7C3AED]'
      : 'bg-[#7C3AED]/90 text-white border-[#A78BFA]/40';

  const avatarEl = (sizeClass: string, textClass: string) =>
    hasValidAvatar && user ? (
      <img
        src={user.avatar}
        alt={displayName}
        referrerPolicy="no-referrer"
        onError={() => setAvatarFailed(true)}
        className={`${sizeClass} rounded-full object-cover shrink-0 ring-2 ${
          isLight ? 'ring-[#7C3AED]/45' : 'ring-[#A78BFA]/55'
        }`}
      />
    ) : (
      <div
        aria-hidden="true"
        className={`${sizeClass} rounded-full shrink-0 flex items-center justify-center font-black ${textClass} text-white bg-gradient-to-br from-[#6D28D9] via-[#7C3AED] to-[#9333EA] ring-2 ${
          isLight ? 'ring-[#7C3AED]/25' : 'ring-white/20'
        }`}
      >
        {user ? initials : <UserIcon className="w-[46%] h-[46%]" strokeWidth={2.4} />}
      </div>
    );

  // Subtle cinema decorative backdrop shared by all variants
  const cinemaBackdrop = (
    <>
      <span
        aria-hidden="true"
        className={`pointer-events-none absolute -right-5 -top-8 w-24 h-24 rounded-full blur-2xl ${
          isLight ? 'bg-[#8B5CF6]/18' : 'bg-[#7C3AED]/30'
        }`}
      />
      <span
        aria-hidden="true"
        className={`pointer-events-none absolute inset-y-0 left-0 w-[3px] ${
          isLight
            ? 'bg-gradient-to-b from-[#7C3AED] via-[#A78BFA] to-[#6D28D9]'
            : 'bg-gradient-to-b from-[#A78BFA] via-[#7C3AED] to-[#6D28D9]'
        }`}
      />
      <span
        aria-hidden="true"
        className={`pointer-events-none absolute inset-x-0 top-0 h-px ${
          isLight
            ? 'bg-gradient-to-r from-white/80 via-[#C4B5FD]/50 to-transparent'
            : 'bg-gradient-to-r from-[#C4B5FD]/35 via-white/10 to-transparent'
        }`}
      />
    </>
  );

  if (variant === 'header') {
    return (
      <button
        type="button"
        onClick={onClick}
        data-testid="cineverse-member-card-header"
        aria-label={
          user
            ? `Open CINEVERSE Member Profile for ${displayName}`
            : 'Open CINEVERSE Member Card and Sign In'
        }
        className={`group relative overflow-hidden rounded-2xl border h-[44px] px-3 xl:px-3.5 items-center justify-between gap-2.5 xl:gap-3 backdrop-blur-xl transition-all duration-200 cursor-pointer select-none focus:outline-none focus-visible:ring-2 focus-visible:ring-[#8B5CF6] active:scale-[0.99] ${surfaceClass} ${className}`}
      >
        {cinemaBackdrop}

        {/* Left: Avatar + Member Identity */}
        <div className="relative z-10 flex items-center gap-2.5 min-w-0 flex-1">
          {avatarEl('w-7 h-7 xl:w-[30px] xl:h-[30px]', 'text-[11px]')}

          <div className="flex flex-col items-start min-w-0 leading-tight text-left">
            <span
              className={`inline-flex items-center gap-1 text-[9px] xl:text-[9.5px] font-extrabold uppercase tracking-[0.05em] xl:tracking-[0.09em] 2xl:tracking-[0.13em] whitespace-nowrap max-w-full ${
                isLight ? 'text-[#6D28D9]' : 'text-[#C4B5FD]'
              }`}
            >
              <CinverseLogo variant="emblem" className="w-3 h-3 shrink-0" />
              <span className="xl:hidden">MEMBER</span>
              <span className="hidden xl:inline">CINEVERSE MEMBER</span>
            </span>
            <div className="flex items-center gap-1.5 min-w-0 max-w-full">
              <span
                className={`text-[12px] xl:text-[12.5px] font-bold truncate ${
                  isLight ? 'text-[#14121F]' : 'text-white'
                }`}
              >
                {displayName}
              </span>
              {user?.email && (
                <span
                  className={`hidden 2xl:inline text-[11px] truncate max-w-[140px] ${
                    isLight ? 'text-slate-500' : 'text-white/50'
                  }`}
                >
                  · {user.email}
                </span>
              )}
            </div>
          </div>
        </div>

        {/* Right: Ticket Perforation Divider + Status + Chevron */}
        <div className="relative z-10 flex items-center gap-2 shrink-0">
          <span
            aria-hidden="true"
            className={`hidden xl:block w-px h-6 border-l border-dashed ${
              isLight ? 'border-[#8B5CF6]/35' : 'border-[#A78BFA]/30'
            }`}
          />
          <span
            className={`hidden xl:inline-flex items-center gap-1 px-2 py-0.5 rounded-full border text-[10px] font-bold tracking-wide whitespace-nowrap ${statusPillClass}`}
          >
            {user && isAdmin ? (
              <ShieldCheck className="w-2.5 h-2.5 shrink-0" />
            ) : user && isBasicMember ? (
              <Crown className="w-2.5 h-2.5 shrink-0" />
            ) : (
              <Sparkles className="w-2.5 h-2.5 shrink-0" />
            )}
            <span>{statusLabel}</span>
          </span>
          <ChevronRight
            className={`w-3.5 h-3.5 transition-transform duration-200 group-hover:translate-x-0.5 ${
              isLight ? 'text-[#6D28D9]' : 'text-[#C4B5FD]'
            }`}
          />
        </div>
      </button>
    );
  }

  if (variant === 'sidebar') {
    return (
      <button
        type="button"
        onClick={onClick}
        data-testid="cineverse-member-card-sidebar"
        aria-label={
          user
            ? `Open CINEVERSE Member Profile for ${displayName}`
            : 'Open CINEVERSE Member Card and Sign In'
        }
        className={`group relative w-full overflow-hidden rounded-2xl border p-3 flex flex-col gap-2.5 text-left backdrop-blur-xl transition-all duration-200 cursor-pointer select-none focus:outline-none focus-visible:ring-2 focus-visible:ring-[#8B5CF6] active:scale-[0.985] ${surfaceClass} ${className}`}
      >
        {cinemaBackdrop}

        {/* Top Micro Row: Branding + Status */}
        <div className="relative z-10 flex items-center justify-between gap-2 w-full">
          <span
            className={`inline-flex items-center gap-1.5 text-[9.5px] font-extrabold uppercase tracking-[0.14em] ${
              isLight ? 'text-[#6D28D9]' : 'text-[#C4B5FD]'
            }`}
          >
            <CinverseLogo variant="emblem" className="w-3.5 h-3.5 shrink-0" />
            <span>CINEVERSE MEMBER</span>
          </span>
          <span
            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full border text-[9.5px] font-bold tracking-wide shrink-0 ${statusPillClass}`}
          >
            {user && isAdmin ? (
              <ShieldCheck className="w-2.5 h-2.5 shrink-0" />
            ) : user && isBasicMember ? (
              <Crown className="w-2.5 h-2.5 shrink-0" />
            ) : (
              <Sparkles className="w-2.5 h-2.5 shrink-0" />
            )}
            <span>{statusLabel}</span>
          </span>
        </div>

        {/* Bottom Identity Row */}
        <div className="relative z-10 flex items-center justify-between gap-2.5 w-full min-w-0">
          <div className="flex items-center gap-2.5 min-w-0 flex-1">
            {avatarEl('w-9 h-9', 'text-xs')}
            <div className="min-w-0 flex-1">
              <div
                className={`text-[13px] font-bold truncate leading-tight ${
                  isLight ? 'text-[#14121F]' : 'text-white'
                }`}
              >
                {displayName}
              </div>
              <div
                className={`text-[11px] truncate mt-0.5 ${
                  isLight ? 'text-slate-500' : 'text-[#B5B0C4]'
                }`}
              >
                {user ? user.email || 'Active Member' : 'Tap to sign in & sync'}
              </div>
            </div>
          </div>

          <ChevronRight
            className={`w-4 h-4 shrink-0 transition-transform duration-200 group-hover:translate-x-0.5 ${
              isLight ? 'text-[#6D28D9]' : 'text-[#C4B5FD]'
            }`}
          />
        </div>
      </button>
    );
  }

  // Modal showcase card variant
  return (
    <div
      data-testid="cineverse-member-card-showcase"
      className={`relative w-full overflow-hidden rounded-2xl border p-5 sm:p-6 flex flex-col justify-between gap-5 backdrop-blur-xl ${surfaceClass} ${className}`}
    >
      {cinemaBackdrop}
      <span
        aria-hidden="true"
        className={`pointer-events-none absolute -left-10 -bottom-12 w-36 h-36 rounded-full blur-3xl ${
          isLight ? 'bg-[#C4B5FD]/35' : 'bg-[#6D28D9]/35'
        }`}
      />

      {/* Top row: Brand & Status */}
      <div className="relative z-10 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2 min-w-0">
          <CinverseLogo variant="emblem" className="w-6 h-6 shrink-0" />
          <div className="min-w-0 leading-tight">
            <div
              className={`text-[11px] font-black uppercase tracking-[0.16em] ${
                isLight ? 'text-[#6D28D9]' : 'text-[#C4B5FD]'
              }`}
            >
              CINEVERSE MEMBER
            </div>
            <div
              className={`text-[10px] font-medium ${
                isLight ? 'text-slate-500' : 'text-white/55'
              }`}
            >
              Member Identity Card
            </div>
          </div>
        </div>

        <span
          className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full border text-[11px] font-bold shrink-0 ${statusPillClass}`}
        >
          {user && isAdmin ? (
            <ShieldCheck className="w-3 h-3 shrink-0" />
          ) : user && isBasicMember ? (
            <Crown className="w-3 h-3 shrink-0" />
          ) : (
            <Sparkles className="w-3 h-3 shrink-0" />
          )}
          <span>
            {user
              ? isAdmin
                ? 'Administrator'
                : isBasicMember
                  ? 'CINEVERSE PREMIUM'
                  : 'Free Member'
              : 'Guest'}
          </span>
        </span>
      </div>

      {/* Perforated cinema hairline */}
      <div
        aria-hidden="true"
        className={`relative z-10 w-full border-t border-dashed ${
          isLight ? 'border-[#8B5CF6]/25' : 'border-[#A78BFA]/25'
        }`}
      />

      {/* Identity */}
      <div className="relative z-10 flex items-center gap-3.5 min-w-0">
        {avatarEl('w-12 h-12 sm:w-14 sm:h-14', 'text-base sm:text-lg')}
        <div className="min-w-0 flex-1">
          <div
            className={`text-lg sm:text-xl font-extrabold tracking-tight truncate ${
              isLight ? 'text-[#14121F]' : 'text-white'
            }`}
          >
            {displayName}
          </div>
          {user?.email ? (
            <div
              className={`text-xs font-mono truncate mt-0.5 ${
                isLight ? 'text-slate-600' : 'text-[#C4BFE0]'
              }`}
            >
              {user.email}
            </div>
          ) : (
            <div
              className={`text-xs mt-0.5 ${
                isLight ? 'text-slate-600' : 'text-[#B5B0C4]'
              }`}
            >
              Sign in to link your CINEVERSE profile and watchlist.
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
