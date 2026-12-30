import React, { useEffect } from 'react';
import {
  Check,
  Crown,
  Download,
  Film,
  Lock,
  ShieldAlert,
  Sparkles,
  X
} from 'lucide-react';
import type { ContentAccessTier } from '../types/membership';
import type { MovieItem } from '../types/movie';
import { useTheme } from '../context/ThemeContext';
import { getOptimizedImageUrl } from '../utils/seoImage';

export interface ContentUpgradeModalProps {
  open: boolean;
  onClose: () => void;
  onViewPlans: () => void;
  movie: Pick<MovieItem, 'id' | 'title' | 'type' | 'posterUrl' | 'backdropUrl' | 'releaseYear'> | null;
  action: 'watch' | 'download' | 'quality' | 'episode';
  requiredTier: ContentAccessTier;
  currentTier: 'free' | 'standard' | 'premium';
  qualityLabel?: string;
  episodeLabel?: string;
  message?: string;
  requiresMegaUnlock?: boolean;
}

const STANDARD_HIGHLIGHTS = [
  'Watch selected Standard & Free movies & series',
  '360p – 480p smooth playback quality',
  'Download movies & episodes where enabled'
];

const PREMIUM_HIGHLIGHTS = [
  'Unlimited access to Premium & Standard catalog',
  'HD, Full HD & 4K (720p+) quality where available',
  'Movie, series & episode downloads unlocked',
  'Ad-free streaming & eligible Mega Unlock packs'
];

export const ContentUpgradeModal: React.FC<ContentUpgradeModalProps> = ({
  open,
  onClose,
  onViewPlans,
  movie,
  action,
  requiredTier,
  currentTier,
  qualityLabel,
  episodeLabel,
  message,
  requiresMegaUnlock = false
}) => {
  const { theme } = useTheme();
  const isLight = theme === 'light';

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const isAdminOnly = requiredTier === 'admin_only';
  const isStandardReq = requiredTier === 'standard';
  const artwork = movie ? getOptimizedImageUrl(movie.backdropUrl || movie.posterUrl || '', 640) : '';

  const currentTierLabel =
    currentTier === 'premium'
      ? 'CINEVERSE UNIVERSAL PREMIUM'
      : currentTier === 'standard'
        ? 'STANDARD PLAN (Gold)'
        : 'FREE BROWSING';

  const requiredBadgeLabel = isAdminOnly
    ? 'ADMIN RESTRICTED'
    : requiresMegaUnlock && requiredTier === 'premium'
      ? 'UNIVERSAL PREMIUM / MEGA UNLOCK'
      : isStandardReq
        ? 'STANDARD PLAN · PKR 350'
        : 'UNIVERSAL PREMIUM · PKR 600';

  const headline = isAdminOnly
    ? 'Administrator Restricted Content'
    : action === 'download'
      ? isStandardReq
        ? 'Paid Plan Required to Download'
        : 'Universal Premium Required to Download'
      : action === 'quality'
        ? `${qualityLabel || 'HD'} Quality Locked`
        : action === 'episode'
          ? isStandardReq
            ? 'Standard Plan Required for Episode'
            : 'Universal Premium Required for Episode'
          : isStandardReq
            ? 'Unlock with Standard Plan'
            : 'Unlock with CINEVERSE Universal Premium';

  const defaultMessage = isAdminOnly
    ? 'This title is restricted to authorized administrators unless granted individually.'
    : action === 'download'
      ? currentTier === 'free'
        ? 'ALL movie, series and episode downloads require a paid eligible membership plan.'
        : 'Downloading this title requires CINEVERSE UNIVERSAL PREMIUM.'
      : action === 'quality'
        ? `${qualityLabel || 'Higher'} quality requires CINEVERSE UNIVERSAL PREMIUM. ${
            currentTier === 'standard'
              ? 'Your Standard Plan includes 360p – 480p.'
              : 'Upgrade to watch in higher resolution.'
          }`
        : isStandardReq
          ? `Watch "${movie?.title || 'this title'}" with Standard Plan (PKR 350 / 30 Days) or CINEVERSE UNIVERSAL PREMIUM (PKR 600 / 30 Days).`
          : `"${movie?.title || 'This title'}"${episodeLabel ? ` (${episodeLabel})` : ''} requires CINEVERSE UNIVERSAL PREMIUM (PKR 600 / 30 Days).`;

  const highlights = isStandardReq ? STANDARD_HIGHLIGHTS : PREMIUM_HIGHLIGHTS;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="content-upgrade-modal-title"
      data-testid="content-upgrade-modal"
      onClick={onClose}
      className="fixed inset-0 z-[95] bg-black/80 backdrop-blur-md flex items-center justify-center p-4 overflow-y-auto animate-in fade-in duration-150"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className={`relative w-full max-w-md rounded-3xl border overflow-hidden shadow-2xl my-auto ${
          isLight
            ? 'bg-white border-slate-200 text-slate-900'
            : isAdminOnly
              ? 'bg-[#120D16] border-rose-500/40 text-white'
              : isStandardReq
                ? 'bg-[#14100A] border-amber-400/50 text-white shadow-[0_24px_64px_-16px_rgba(245,158,11,0.35)]'
                : 'bg-[#100B1C] border-[#8B5CF6]/55 text-white shadow-[0_24px_64px_-16px_rgba(124,58,237,0.45)]'
        }`}
      >
        {/* Top Artwork Header */}
        <div className="relative h-36 w-full overflow-hidden bg-[#09090D]">
          {artwork ? (
            <img
              src={artwork}
              alt={movie?.title || 'CINEVERSE'}
              className="w-full h-full object-cover opacity-50"
              referrerPolicy="no-referrer"
            />
          ) : (
            <div className="w-full h-full flex items-center justify-center bg-gradient-to-br from-[#7C3AED]/25 to-[#09090D]">
              <Film className="w-10 h-10 text-[#A78BFA]/50" />
            </div>
          )}
          <div
            className={`absolute inset-0 bg-gradient-to-t ${
              isLight
                ? 'from-white via-white/70 to-black/30'
                : isStandardReq
                  ? 'from-[#14100A] via-[#14100A]/70 to-transparent'
                  : isAdminOnly
                    ? 'from-[#120D16] via-[#120D16]/70 to-transparent'
                    : 'from-[#100B1C] via-[#100B1C]/70 to-transparent'
            }`}
          />

          <button
            type="button"
            onClick={onClose}
            aria-label="Close upgrade modal"
            className="absolute top-3 right-3 w-9 h-9 rounded-full bg-black/65 hover:bg-black/85 text-white flex items-center justify-center border border-white/15 cursor-pointer transition-colors"
          >
            <X className="w-4 h-4" />
          </button>

          <div className="absolute bottom-3 left-5 right-5 flex items-center justify-between gap-2">
            <span
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-extrabold uppercase tracking-wider border ${
                isAdminOnly
                  ? 'bg-rose-500/20 border-rose-400/50 text-rose-200'
                  : isStandardReq
                    ? 'bg-gradient-to-r from-[#D97706] to-[#F59E0B] border-amber-300/60 text-white shadow-md'
                    : 'bg-gradient-to-r from-[#6D28D9] to-[#9333EA] border-[#C4B5FD]/50 text-white shadow-md'
              }`}
            >
              {isAdminOnly ? (
                <ShieldAlert className="w-3 h-3" />
              ) : action === 'download' ? (
                <Download className="w-3 h-3" />
              ) : (
                <Crown className="w-3 h-3" />
              )}
              <span>{requiredBadgeLabel}</span>
            </span>
          </div>
        </div>

        {/* Body */}
        <div className="p-5 sm:p-6 pt-3 flex flex-col gap-4">
          <div className="flex flex-col gap-1.5">
            {movie?.title && (
              <div className={`text-xs font-bold truncate ${isLight ? 'text-slate-500' : 'text-[#A78BFA]'}`}>
                {movie.title}
                {episodeLabel ? ` · ${episodeLabel}` : ''}
                {qualityLabel ? ` · ${qualityLabel}` : ''}
              </div>
            )}
            <h2 id="content-upgrade-modal-title" className="text-xl font-extrabold tracking-tight leading-snug">
              {headline}
            </h2>
            <p className={`text-xs sm:text-sm leading-relaxed ${isLight ? 'text-slate-600' : 'text-slate-300'}`}>
              {message || defaultMessage}
            </p>
          </div>

          <div
            className={`px-3.5 py-2.5 rounded-xl border text-xs flex items-center justify-between gap-2 ${
              isLight
                ? 'bg-slate-50 border-slate-200 text-slate-700'
                : 'bg-white/[0.04] border-white/10 text-slate-300'
            }`}
          >
            <span>Your Current Tier</span>
            <span className={`font-extrabold ${isLight ? 'text-slate-900' : 'text-white'}`}>
              {currentTierLabel}
            </span>
          </div>

          {!isAdminOnly && (
            <ul className="flex flex-col gap-2">
              {highlights.map((item) => (
                <li
                  key={item}
                  className={`flex items-start gap-2.5 text-xs sm:text-[13px] font-medium ${
                    isLight ? 'text-slate-700' : 'text-slate-200'
                  }`}
                >
                  <Check
                    className={`w-4 h-4 shrink-0 mt-0.5 ${
                      isStandardReq ? 'text-amber-400' : 'text-[#A855F7]'
                    }`}
                  />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          )}

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 pt-1">
            {!isAdminOnly && (
              <button
                type="button"
                data-testid="content-upgrade-view-plans-btn"
                onClick={onViewPlans}
                className={`flex-1 min-h-[44px] px-5 py-2.5 rounded-xl text-white text-xs sm:text-sm font-extrabold inline-flex items-center justify-center gap-2 cursor-pointer transition-all hover:brightness-110 active:scale-[0.99] ${
                  isStandardReq
                    ? 'bg-gradient-to-r from-[#D97706] via-[#F59E0B] to-[#B45309] shadow-[0_8px_22px_-6px_rgba(245,158,11,0.55)]'
                    : 'bg-gradient-to-r from-[#6D28D9] via-[#7C3AED] to-[#9333EA] shadow-[0_8px_22px_-6px_rgba(124,58,237,0.65)]'
                }`}
              >
                {requiresMegaUnlock ? <Sparkles className="w-4 h-4" /> : <Lock className="w-4 h-4" />}
                <span>View Membership Plans</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className={`min-h-[44px] px-4 py-2.5 rounded-xl border text-xs sm:text-sm font-semibold cursor-pointer transition-colors ${
                isAdminOnly ? 'w-full' : ''
              } ${
                isLight
                  ? 'bg-white hover:bg-slate-50 border-slate-200 text-slate-700'
                  : 'bg-white/5 hover:bg-white/10 border-white/15 text-slate-200'
              }`}
            >
              {isAdminOnly ? 'Close' : 'Maybe Later'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
