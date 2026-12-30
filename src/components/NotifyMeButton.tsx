import React, { useEffect, useRef, useState } from 'react';
import { Check, ChevronRight, X } from 'lucide-react';
import { MovieItem } from '../types/movie';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import {
  requestBrowserNotificationPermissionSafely,
  subscribeToMovieAvailability,
  subscribeUserMovieNotificationIds,
  unsubscribeFromMovieAvailability
} from '../services/movieAvailabilityService';

/**
 * Module-level singleton Firestore listener so dozens of cards share a single
 * `movieNotificationSubscriptions` query per signed-in user.
 */
let activeUid: string | null = null;
let activeUnsub: (() => void) | null = null;
let currentSubscribedIds = new Set<string>();
const listeners = new Set<(ids: Set<string>) => void>();

function ensureSubscriptionFeed(uid: string | null) {
  if (activeUid === uid) return;
  if (activeUnsub) {
    activeUnsub();
    activeUnsub = null;
  }
  activeUid = uid;
  currentSubscribedIds = new Set<string>();
  listeners.forEach((fn) => fn(currentSubscribedIds));

  if (!uid) return;
  activeUnsub = subscribeUserMovieNotificationIds(
    uid,
    (nextIds) => {
      currentSubscribedIds = nextIds;
      listeners.forEach((fn) => fn(currentSubscribedIds));
    },
    () => {
      // Errors are logged inside movieAvailabilityService
    }
  );
}

function useSubscribedMovieIds(uid: string | null): Set<string> {
  const [ids, setIds] = useState<Set<string>>(() =>
    activeUid === uid ? currentSubscribedIds : new Set<string>()
  );

  useEffect(() => {
    ensureSubscriptionFeed(uid);
    setIds(activeUid === uid ? currentSubscribedIds : new Set<string>());
    const handler = (next: Set<string>) => setIds(new Set(next));
    listeners.add(handler);
    return () => {
      listeners.delete(handler);
    };
  }, [uid]);

  return ids;
}

/** Formats Firestore errors into clear, honest, user-friendly messages without hiding failures. */
function formatNotifyError(err: unknown): string {
  const code =
    typeof err === 'object' && err !== null && 'code' in err
      ? String((err as { code?: unknown }).code || '')
      : '';
  const message = err instanceof Error ? err.message : String(err || '');
  if (code === 'permission-denied' || /permission[-_ ]denied|insufficient permissions/i.test(message)) {
    return 'Permission denied while saving your alert. Please sign out, sign back in, and try again.';
  }
  if (code === 'unavailable' || /offline|network|failed to fetch/i.test(message)) {
    return 'Network error. Check your connection and try again.';
  }
  if (code === 'unauthenticated' || /unauthenticated/i.test(message)) {
    return 'Please sign in to enable movie release notifications.';
  }
  return 'Could not save notification alert right now. Please try again.';
}

/**
 * Custom bell icon with animated notification sound waves and rays (zero orange —
 * pure CINEVERSE silver-white & glowing purple palette matching Dark and Light modes).
 */
const AnimatedBellIcon: React.FC<{
  ringing: boolean;
  isLight: boolean;
  compact: boolean;
}> = ({ ringing, isLight, compact }) => {
  const waveColor = isLight ? '#7C3AED' : '#C084FC';
  const bellFill = isLight ? '#6D28D9' : '#FFFFFF';
  const bellHighlight = isLight ? '#A78BFA' : '#E9D5FF';
  const clapperColor = isLight ? '#4C1D95' : '#C4B5FD';

  return (
    <svg
      viewBox="0 0 44 36"
      aria-hidden="true"
      className={`shrink-0 ${compact ? 'w-6 h-5' : 'w-8 h-7 sm:w-9 sm:h-8'}`}
    >
      {/* Left notification sound wave arcs */}
      <g className={ringing ? 'cv-notify-wave-burst' : 'cv-notify-wave'}>
        <path
          d="M10.5 11.5C8.2 14.2 8.2 21.2 10.5 24"
          fill="none"
          stroke={waveColor}
          strokeWidth="2.1"
          strokeLinecap="round"
        />
        <path
          d="M6.2 8.2C2.8 12.6 2.8 22.8 6.2 27.2"
          fill="none"
          stroke={waveColor}
          strokeWidth="1.9"
          strokeLinecap="round"
          opacity="0.72"
        />
      </g>

      {/* Right notification sound wave arcs */}
      <g className={ringing ? 'cv-notify-wave-burst' : 'cv-notify-wave-delay'}>
        <path
          d="M33.5 11.5C35.8 14.2 35.8 21.2 33.5 24"
          fill="none"
          stroke={waveColor}
          strokeWidth="2.1"
          strokeLinecap="round"
        />
        <path
          d="M37.8 8.2C41.2 12.6 41.2 22.8 37.8 27.2"
          fill="none"
          stroke={waveColor}
          strokeWidth="1.9"
          strokeLinecap="round"
          opacity="0.72"
        />
      </g>

      {/* Top subtle purple glow sparks */}
      <g className={ringing ? 'cv-notify-wave-burst' : 'cv-notify-wave-delay'}>
        <line x1="15" y1="5.5" x2="12.5" y2="2.5" stroke={waveColor} strokeWidth="2" strokeLinecap="round" />
        <line x1="29" y1="5.5" x2="31.5" y2="2.5" stroke={waveColor} strokeWidth="2" strokeLinecap="round" />
      </g>

      {/* Main Bell Body (swinging around top anchor) */}
      <g className={`cv-notify-bell-svg ${ringing ? 'cv-notify-bell-ringing' : ''}`}>
        <circle cx="22" cy="6.6" r="2.1" fill={bellHighlight} />
        <path
          d="M22 8.2C17.4 8.2 14.1 11.7 14.1 16.4V20.5L12 24.4C11.6 25.1 12.1 26 12.9 26H31.1C31.9 26 32.4 25.1 32 24.4L29.9 20.5V16.4C29.9 11.7 26.6 8.2 22 8.2Z"
          fill={bellFill}
        />
        <path
          d="M17.2 15.8C17.4 13.1 19 11 21.4 10.4"
          fill="none"
          stroke={bellHighlight}
          strokeWidth="1.8"
          strokeLinecap="round"
          opacity="0.9"
        />
        <circle cx="22" cy="27.8" r="2.8" fill={clapperColor} />
      </g>
    </svg>
  );
};

/** 8-dot circular loading spinner matching the reference Loading state. */
const PurpleDotSpinner: React.FC<{ isLight: boolean; compact: boolean }> = ({
  isLight,
  compact
}) => {
  const dots = [0, 45, 90, 135, 180, 225, 270, 315];
  const color = isLight ? '#7C3AED' : '#C4B5FD';
  return (
    <svg
      viewBox="0 0 28 28"
      aria-hidden="true"
      className={`cv-notify-dot-spinner shrink-0 ${compact ? 'w-5 h-5' : 'w-6 h-6'}`}
    >
      {dots.map((angle, idx) => (
        <circle
          key={angle}
          cx="14"
          cy="4.2"
          r="2.1"
          fill={color}
          opacity={0.22 + (idx / (dots.length - 1)) * 0.78}
          transform={`rotate(${angle} 14 14)`}
        />
      ))}
    </svg>
  );
};

export interface NotifyMeButtonProps {
  movie: MovieItem;
  size?: 'compact' | 'default' | 'hero';
  fullWidth?: boolean;
  showConfirmation?: boolean;
  className?: string;
}

type VisualState = 'default' | 'loading' | 'success' | 'subscribed';

/**
 * Reference-inspired Notify Me When Available pill button with CINEVERSE purple neon
 * glassmorphism, animated bell & waves, Dark/Light mode support, and honest Firebase
 * subscription state handling (Default, Loading, Success, Already Subscribed, Error).
 */
export const NotifyMeButton: React.FC<NotifyMeButtonProps> = ({
  movie,
  size = 'default',
  fullWidth = false,
  showConfirmation = true,
  className = ''
}) => {
  const { user, firebaseUser, openAuthModal } = useAuth();
  const { theme } = useTheme();
  const isLight = theme === 'light';
  const currentUid = firebaseUser?.uid ?? null;
  const subscribedIds = useSubscribedMovieIds(currentUid);
  const isSubscribed = Boolean(firebaseUser && subscribedIds.has(movie.id));

  const [busy, setBusy] = useState(false);
  const [justSubscribed, setJustSubscribed] = useState(false);
  const [isRinging, setIsRinging] = useState(false);
  const [errorText, setErrorText] = useState<string | null>(null);
  const [showToastBanner, setShowToastBanner] = useState(false);

  const ringTimerRef = useRef<number | null>(null);
  const successTimerRef = useRef<number | null>(null);

  useEffect(() => {
    setErrorText(null);
    setJustSubscribed(false);
    setShowToastBanner(false);
  }, [movie.id, currentUid]);

  useEffect(() => {
    return () => {
      if (ringTimerRef.current !== null) window.clearTimeout(ringTimerRef.current);
      if (successTimerRef.current !== null) window.clearTimeout(successTimerRef.current);
    };
  }, []);

  const triggerBellRing = () => {
    setIsRinging(false);
    window.requestAnimationFrame(() => {
      setIsRinging(true);
      if (ringTimerRef.current !== null) window.clearTimeout(ringTimerRef.current);
      ringTimerRef.current = window.setTimeout(() => setIsRinging(false), 720);
    });
  };

  const handleToggle = async (e: React.MouseEvent<HTMLButtonElement>) => {
    e.preventDefault();
    e.stopPropagation();
    if (busy) return;

    triggerBellRing();

    if (!user || !firebaseUser) {
      openAuthModal();
      return;
    }

    setBusy(true);
    setErrorText(null);

    try {
      if (isSubscribed) {
        await unsubscribeFromMovieAvailability(movie.id, firebaseUser.uid);
        setJustSubscribed(false);
        setShowToastBanner(false);
      } else {
        const res = await subscribeToMovieAvailability(movie, firebaseUser);
        // Only display Success state AFTER Firebase confirms the write (or duplicate check).
        if (res.alreadySubscribed) {
          setJustSubscribed(false);
          setShowToastBanner(true);
        } else {
          setJustSubscribed(true);
          setShowToastBanner(true);
          if (successTimerRef.current !== null) window.clearTimeout(successTimerRef.current);
          successTimerRef.current = window.setTimeout(() => {
            setJustSubscribed(false);
          }, 4200);
          void requestBrowserNotificationPermissionSafely();
        }
      }
    } catch (err) {
      setJustSubscribed(false);
      setShowToastBanner(false);
      setErrorText(formatNotifyError(err));
    } finally {
      setBusy(false);
    }
  };

  const visualState: VisualState = busy
    ? 'loading'
    : justSubscribed
      ? 'success'
      : isSubscribed
        ? 'subscribed'
        : 'default';

  const isCompact = size === 'compact';

  const sizeClass = isCompact
    ? 'min-h-[42px] px-2.5 py-1.5 gap-2'
    : size === 'hero'
      ? 'min-h-[48px] px-4 sm:px-5 py-2 gap-3'
      : 'min-h-[52px] px-4 sm:px-6 py-2.5 gap-3 sm:gap-3.5';

  const containerThemeClass = (() => {
    if (visualState === 'success') {
      return isLight
        ? 'bg-gradient-to-r from-[#ECFDF5] via-[#F5F3FF] to-[#EDE9FE] border-emerald-500/75 text-[#14532D] shadow-[0_8px_24px_-8px_rgba(16,185,129,0.35),0_0_20px_-8px_rgba(139,92,246,0.35)]'
        : 'bg-[linear-gradient(100deg,rgba(16,185,129,0.18)_0%,rgba(26,12,50,0.94)_45%,rgba(46,16,101,0.92)_100%)] border-[#22C55E]/75 text-white shadow-[0_0_24px_-6px_rgba(34,197,94,0.5),0_0_26px_-8px_rgba(168,85,247,0.55),inset_0_1px_0_rgba(255,255,255,0.22)]';
    }
    if (visualState === 'subscribed') {
      return isLight
        ? 'bg-gradient-to-r from-[#F5F3FF] via-[#EDE9FE] to-[#F3E8FF] border-[#7C3AED]/65 text-[#2E1065] shadow-[0_8px_22px_-8px_rgba(124,58,237,0.32)]'
        : 'bg-[linear-gradient(100deg,rgba(32,14,64,0.92)_0%,rgba(22,11,44,0.95)_55%,rgba(44,18,86,0.92)_100%)] border-[#A855F7]/75 text-white shadow-[0_0_22px_-6px_rgba(168,85,247,0.55),inset_0_1px_0_rgba(255,255,255,0.22)]';
    }
    if (visualState === 'loading') {
      return isLight
        ? 'bg-gradient-to-r from-[#FFFFFF] via-[#F5F3FF] to-[#EDE9FE] border-[#7C3AED]/50 text-[#3B0764] shadow-[0_8px_20px_-8px_rgba(124,58,237,0.28)]'
        : 'bg-[linear-gradient(100deg,rgba(22,11,44,0.92)_0%,rgba(16,9,32,0.95)_100%)] border-[#8B5CF6]/65 text-[#E9D5FF] shadow-[0_0_20px_-6px_rgba(139,92,246,0.45),inset_0_1px_0_rgba(255,255,255,0.18)]';
    }
    // default
    return isLight
      ? 'bg-gradient-to-r from-[#FFFFFF] via-[#F5F0FF] to-[#EDE5FF] hover:from-[#FAF7FF] hover:to-[#E4D7FF] border-[#7C3AED]/65 hover:border-[#6D28D9] text-[#2E1065] shadow-[0_10px_26px_-10px_rgba(124,58,237,0.4),inset_0_1px_0_rgba(255,255,255,0.95)]'
      : 'bg-[linear-gradient(100deg,rgba(38,16,78,0.92)_0%,rgba(20,10,42,0.95)_52%,rgba(49,17,96,0.92)_100%)] hover:bg-[linear-gradient(100deg,rgba(56,22,112,0.95)_0%,rgba(28,13,58,0.96)_52%,rgba(70,24,132,0.95)_100%)] border-[#A855F7]/80 hover:border-[#C084FC] text-white shadow-[0_0_26px_-5px_rgba(168,85,247,0.68),0_0_40px_-12px_rgba(124,58,237,0.5),inset_0_1px_0_rgba(255,255,255,0.28)]';
  })();

  const dividerClass = isLight ? 'bg-[#7C3AED]/25' : 'bg-[#C4B5FD]/30';

  const renderLeftIcon = () => {
    if (visualState === 'loading') {
      return <PurpleDotSpinner isLight={isLight} compact={isCompact} />;
    }
    if (visualState === 'success') {
      return (
        <span
          className={`inline-flex items-center justify-center rounded-full bg-[#22C55E] text-white shrink-0 shadow-[0_0_16px_rgba(34,197,94,0.75)] ${
            isCompact ? 'w-6 h-6' : 'w-7 h-7 sm:w-8 sm:h-8'
          }`}
        >
          <Check className={`${isCompact ? 'w-3.5 h-3.5' : 'w-4 h-4 sm:w-4.5 sm:h-4.5'} stroke-[3]`} />
        </span>
      );
    }
    if (visualState === 'subscribed') {
      return (
        <span
          className={`inline-flex items-center justify-center rounded-full bg-[#9333EA] text-white shrink-0 shadow-[0_0_14px_rgba(168,85,247,0.7)] ${
            isCompact ? 'w-6 h-6' : 'w-7 h-7 sm:w-8 sm:h-8'
          }`}
        >
          <Check className={`${isCompact ? 'w-3.5 h-3.5' : 'w-4 h-4'} stroke-[3]`} />
        </span>
      );
    }
    return <AnimatedBellIcon ringing={isRinging} isLight={isLight} compact={isCompact} />;
  };

  const renderLabel = () => {
    if (visualState === 'loading') {
      return (
        <span className={`${isCompact ? 'text-[11px]' : 'text-xs sm:text-sm'} font-bold tracking-wide`}>
          Please Wait...
        </span>
      );
    }
    if (visualState === 'success') {
      return (
        <span
          className={`${
            isCompact ? 'text-[10px] leading-[1.15]' : 'text-xs sm:text-sm leading-tight'
          } font-bold tracking-wide text-left`}
        >
          You&apos;re on the notification list!
        </span>
      );
    }
    if (visualState === 'subscribed') {
      return (
        <span
          className={`${
            isCompact ? 'text-[10.5px] leading-tight' : 'text-xs sm:text-sm'
          } font-bold tracking-wide text-left`}
        >
          Notifications Enabled
        </span>
      );
    }
    return isCompact ? (
      <span className="text-[10px] font-extrabold uppercase tracking-[0.04em] leading-[1.15] text-left">
        NOTIFY ME
        <br />
        WHEN AVAILABLE
      </span>
    ) : (
      <span className="text-xs sm:text-[13.5px] font-extrabold uppercase tracking-[0.06em] whitespace-nowrap">
        NOTIFY ME WHEN AVAILABLE
      </span>
    );
  };

  return (
    <div className={`${fullWidth ? 'w-full' : 'inline-flex flex-col'} gap-2`}>
      <button
        type="button"
        disabled={busy}
        onClick={(e) => void handleToggle(e)}
        aria-pressed={isSubscribed}
        aria-busy={busy}
        aria-label={
          isSubscribed
            ? `Notifications enabled for ${movie.title}. Click to disable.`
            : `Notify me when ${movie.title} is available`
        }
        data-testid={`notify-me-btn-${movie.id}`}
        data-notify-state={visualState}
        className={`cv-notify-btn relative overflow-hidden rounded-full border backdrop-blur-xl inline-flex items-center justify-between transition-all duration-200 active:scale-[0.98] cursor-pointer disabled:cursor-wait ${
          fullWidth ? 'w-full' : ''
        } ${sizeClass} ${containerThemeClass} ${className}`}
      >
        {/* Subtle bottom neon shimmer line */}
        {!isLight && (
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-4 bottom-0 h-[1.5px] rounded-full opacity-90"
            style={{
              background:
                visualState === 'success'
                  ? 'linear-gradient(90deg, transparent, #22C55E 35%, #A855F7 75%, transparent)'
                  : 'linear-gradient(90deg, transparent, #C084FC 50%, transparent)'
            }}
          />
        )}

        <div className="flex items-center gap-2 sm:gap-3 min-w-0 flex-1">
          {renderLeftIcon()}
          <span aria-hidden="true" className={`w-px shrink-0 ${isCompact ? 'h-5' : 'h-6'} ${dividerClass}`} />
          <div className="min-w-0 flex-1 flex items-center">{renderLabel()}</div>
        </div>

        {visualState === 'default' && (
          <ChevronRight
            className={`shrink-0 transition-transform duration-200 group-hover:translate-x-0.5 ${
              isCompact ? 'w-3.5 h-3.5' : 'w-4 h-4 sm:w-5 sm:h-5'
            } ${isLight ? 'text-[#6D28D9]' : 'text-white'}`}
          />
        )}
      </button>

      {/* Reference-style confirmation banner */}
      {showConfirmation && showToastBanner && !errorText && (visualState === 'success' || visualState === 'subscribed') && (
        <div
          role="status"
          data-testid={`notify-me-feedback-${movie.id}`}
          className={`rounded-2xl border px-3 py-2.5 backdrop-blur-xl flex items-center gap-2.5 transition-all max-w-md ${
            isLight
              ? 'bg-white/95 border-[#7C3AED]/45 text-[#1E1B4B] shadow-[0_12px_28px_-12px_rgba(124,58,237,0.3)]'
              : 'bg-[linear-gradient(100deg,rgba(24,11,48,0.96)_0%,rgba(13,8,26,0.98)_100%)] border-[#A855F7]/65 text-white shadow-[0_0_24px_-8px_rgba(168,85,247,0.55)]'
          }`}
        >
          <span className="inline-flex items-center justify-center rounded-full bg-[#22C55E] text-white w-7 h-7 shrink-0 shadow-[0_0_14px_rgba(34,197,94,0.7)]">
            <Check className="w-4 h-4 stroke-[3]" />
          </span>
          <span aria-hidden="true" className={`w-px h-7 shrink-0 ${dividerClass}`} />
          <div className="min-w-0 flex-1 text-left">
            <div className={`${isCompact ? 'text-[11px]' : 'text-xs sm:text-[13px]'} font-bold leading-snug`}>
              You&apos;re on the notification list!
            </div>
            <div
              className={`${isCompact ? 'text-[10px]' : 'text-[11px] sm:text-xs'} leading-snug ${
                isLight ? 'text-slate-600' : 'text-[#CBD5E1]'
              }`}
            >
              We&apos;ll notify you when{' '}
              <span className={isLight ? 'font-bold text-[#7C3AED]' : 'font-bold text-[#C084FC]'}>
                {movie.title}
              </span>{' '}
              is available on CINEVERSE.
            </div>
          </div>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setShowToastBanner(false);
            }}
            aria-label="Dismiss confirmation"
            className={`p-1 rounded-full shrink-0 transition-colors cursor-pointer ${
              isLight ? 'hover:bg-violet-100 text-slate-500' : 'hover:bg-white/10 text-white/75'
            }`}
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Honest error message when Firebase write/read fails */}
      {errorText && (
        <div
          role="alert"
          data-testid={`notify-me-error-${movie.id}`}
          className={`rounded-2xl border px-3 py-2 text-[11px] sm:text-xs leading-snug flex items-start justify-between gap-2 max-w-md ${
            isLight
              ? 'bg-rose-50 border-rose-300 text-rose-800'
              : 'bg-rose-950/80 border-rose-400/50 text-rose-100 backdrop-blur-md'
          }`}
        >
          <span>{errorText}</span>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setErrorText(null);
            }}
            aria-label="Dismiss error"
            className="p-0.5 rounded-full hover:bg-rose-500/20 shrink-0 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}
    </div>
  );
};
