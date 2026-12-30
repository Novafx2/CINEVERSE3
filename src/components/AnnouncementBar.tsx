import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronRight, Flame, Megaphone, X } from 'lucide-react';
import { useTheme } from '../context/ThemeContext';
import {
  ANNOUNCEMENT_LIMITS,
  AnnouncementBarSettings,
  DEFAULT_APP_SETTINGS,
  isValidAnnouncementUrl,
  sanitizeAnnouncementDisplayText,
  subscribeAppSettings
} from '../services/appSettingsService';

const DISMISS_STORAGE_KEY = 'cineverse_announcement_dismissed_sig_v1';

function buildAnnouncementSignature(s: AnnouncementBarSettings): string {
  return [
    s.announcementEnabled ? '1' : '0',
    s.announcementText.trim(),
    s.announcementUrl.trim(),
    s.announcementButtonText.trim()
  ].join('|');
}

function readDismissedSignature(): string {
  if (typeof window === 'undefined') return '';
  try {
    return window.sessionStorage.getItem(DISMISS_STORAGE_KEY) || '';
  } catch {
    return '';
  }
}

function writeDismissedSignature(sig: string): void {
  if (typeof window === 'undefined') return;
  try {
    window.sessionStorage.setItem(DISMISS_STORAGE_KEY, sig);
  } catch {
    // Ignore storage quota or private browsing errors
  }
}

export interface AnnouncementBarProps {
  onNavigatePath?: (path: string) => void;
  /** Optional settings override used by Admin CMS Live Preview. */
  previewSettings?: AnnouncementBarSettings;
  /** Optional theme override used by Admin CMS Live Preview. */
  forceTheme?: 'dark' | 'light';
  /** Compact rounded layout for narrow containers such as mobile drawers. */
  compact?: boolean;
  /** Disables navigation/dismiss persistence when rendered inside Admin CMS Live Preview. */
  isPreview?: boolean;
}

const FilmstripDecoration: React.FC<{ isLight: boolean; side: 'left' | 'right' }> = ({
  isLight,
  side
}) => (
  <svg
    aria-hidden="true"
    viewBox="0 0 180 64"
    preserveAspectRatio="xMidYMid slice"
    className={`cv-announce-filmstrip pointer-events-none select-none absolute top-0 bottom-0 h-full w-20 sm:w-36 md:w-44 lg:w-48 ${
      side === 'left' ? 'left-0' : 'right-0 scale-x-[-1]'
    } ${isLight ? 'opacity-[0.10] sm:opacity-[0.16]' : 'opacity-[0.14] sm:opacity-[0.22]'}`}
  >
    <g transform="rotate(-14 90 32)" fill="none" stroke={isLight ? '#7C3AED' : '#A855F7'} strokeWidth="1.5">
      <rect x="-10" y="10" width="200" height="44" rx="4" fill={isLight ? '#7C3AED' : '#8B5CF6'} fillOpacity="0.14" />
      <rect x="8" y="20" width="38" height="24" rx="2" fill={isLight ? '#7C3AED' : '#A855F7'} fillOpacity="0.2" />
      <rect x="54" y="20" width="38" height="24" rx="2" fill={isLight ? '#7C3AED' : '#A855F7'} fillOpacity="0.2" />
      <rect x="100" y="20" width="38" height="24" rx="2" fill={isLight ? '#7C3AED' : '#A855F7'} fillOpacity="0.2" />
      <rect x="146" y="20" width="38" height="24" rx="2" fill={isLight ? '#7C3AED' : '#A855F7'} fillOpacity="0.2" />
      {[0, 14, 28, 42, 56, 70, 84, 98, 112, 126, 140, 154, 168].map((x) => (
        <React.Fragment key={x}>
          <rect x={x} y="13" width="6" height="4" rx="1" fill={isLight ? '#7C3AED' : '#C4B5FD'} fillOpacity="0.55" stroke="none" />
          <rect x={x} y="47" width="6" height="4" rx="1" fill={isLight ? '#7C3AED' : '#C4B5FD'} fillOpacity="0.55" stroke="none" />
        </React.Fragment>
      ))}
    </g>
  </svg>
);

export const AnnouncementBar: React.FC<AnnouncementBarProps> = ({
  onNavigatePath,
  previewSettings,
  forceTheme,
  compact = false,
  isPreview = false
}) => {
  const { theme } = useTheme();
  const effectiveTheme = forceTheme || theme;
  const isLight = effectiveTheme === 'light';

  const [liveSettings, setLiveSettings] = useState<AnnouncementBarSettings>({
    announcementEnabled: DEFAULT_APP_SETTINGS.announcementEnabled,
    announcementText: DEFAULT_APP_SETTINGS.announcementText,
    announcementUrl: DEFAULT_APP_SETTINGS.announcementUrl,
    announcementButtonText: DEFAULT_APP_SETTINGS.announcementButtonText
  });
  const [dismissedSig, setDismissedSig] = useState<string>(() => readDismissedSignature());
  const [isExiting, setIsExiting] = useState(false);
  const exitTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (exitTimerRef.current !== null) {
        window.clearTimeout(exitTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (previewSettings) return undefined;
    const unsubscribe = subscribeAppSettings((settings) => {
      setLiveSettings({
        announcementEnabled: settings.announcementEnabled,
        announcementText: settings.announcementText,
        announcementUrl: settings.announcementUrl,
        announcementButtonText: settings.announcementButtonText
      });
    });
    return unsubscribe;
  }, [previewSettings]);

  // Keep multiple AnnouncementBar instances (top bar + mobile drawer) synchronized when dismissed
  useEffect(() => {
    if (isPreview) return undefined;
    const handleSync = (e: Event) => {
      const detail = (e as CustomEvent<string>).detail;
      if (typeof detail === 'string') setDismissedSig(detail);
    };
    window.addEventListener('cineverse_announcement_dismissed', handleSync);
    return () => window.removeEventListener('cineverse_announcement_dismissed', handleSync);
  }, [isPreview]);

  const active = previewSettings || liveSettings;
  const signature = useMemo(() => buildAnnouncementSignature(active), [active]);

  const displayText = useMemo(
    () => sanitizeAnnouncementDisplayText(active.announcementText),
    [active.announcementText]
  );

  const rawDestination = (active.announcementUrl || '').trim();
  const hasDestinationUrl = Boolean(rawDestination) && isValidAnnouncementUrl(rawDestination);

  const buttonLabel =
    (active.announcementButtonText || '').trim().slice(0, ANNOUNCEMENT_LIMITS.buttonTextMaxLength) ||
    ANNOUNCEMENT_LIMITS.defaultButtonText;

  if (!isPreview) {
    if (!active.announcementEnabled) return null;
    if (!displayText && !hasDestinationUrl) return null;
    if (dismissedSig === signature) return null;
  }

  const handleClose = () => {
    if (isPreview || isExiting) return;
    const commitDismiss = () => {
      writeDismissedSignature(signature);
      setDismissedSig(signature);
      setIsExiting(false);
      window.dispatchEvent(new CustomEvent('cineverse_announcement_dismissed', { detail: signature }));
    };
    const isMobileViewport =
      !compact &&
      typeof window !== 'undefined' &&
      window.matchMedia('(max-width: 599px)').matches &&
      !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (isMobileViewport) {
      setIsExiting(true);
      exitTimerRef.current = window.setTimeout(() => {
        exitTimerRef.current = null;
        commitDismiss();
      }, 240);
      return;
    }
    commitDismiss();
  };

  const handleExploreClick = () => {
    if (isPreview || !hasDestinationUrl) return;
    if (rawDestination.startsWith('/') && !rawDestination.startsWith('//')) {
      if (onNavigatePath) {
        onNavigatePath(rawDestination);
      } else {
        window.location.assign(rawDestination);
      }
      return;
    }
    // Navigate directly without exposing raw URLs inside the bar markup or using window.open
    const link = document.createElement('a');
    link.href = rawDestination;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    document.body.appendChild(link);
    link.click();
    link.remove();
  };

  const showDimmedPreview = isPreview && !active.announcementEnabled;

  const announcementBarNode = (
    <div
      data-testid={isPreview ? 'announcement-bar-preview' : 'announcement-bar'}
      role="region"
      aria-label="Site announcement"
      className={`relative w-full max-w-full overflow-hidden backdrop-blur-2xl transition-all duration-300 ${
        compact
          ? 'rounded-2xl border'
          : `cv-announce-card border-b ${isLight ? 'cv-announce-light' : 'cv-announce-dark'} ${
              isPreview ? '' : 'cv-announce-enter'
            }`
      } ${
        isLight
          ? 'bg-gradient-to-r from-[#e9e1ff]/95 via-[#f6f3ff]/95 to-[#e6ddff]/95 border-[#8B5CF6]/30 shadow-[0_6px_24px_-12px_rgba(109,40,217,0.24)]'
          : 'bg-gradient-to-r from-[#17082e]/95 via-[#0e071d]/95 to-[#1b0936]/95 border-[#8B5CF6]/45 shadow-[0_6px_28px_-10px_rgba(124,58,237,0.52)]'
      } ${showDimmedPreview ? 'opacity-45 grayscale-[30%]' : ''}`}
    >
      {/* Subtle Ambient Purple Glow & Filmstrip Pattern */}
      <div
        aria-hidden="true"
        className={`pointer-events-none absolute inset-0 ${
          isLight
            ? 'bg-[radial-gradient(ellipse_55%_120%_at_50%_50%,rgba(139,92,246,0.12),transparent_70%)]'
            : 'bg-[radial-gradient(ellipse_55%_120%_at_50%_50%,rgba(139,92,246,0.26),transparent_70%)]'
        }`}
      />
      <div
        aria-hidden="true"
        className={`pointer-events-none absolute inset-x-8 top-0 h-px bg-gradient-to-r from-transparent to-transparent ${
          isLight ? 'via-white/90' : 'via-[#C4B5FD]/55'
        }`}
      />
      {!compact && (
        <>
          <FilmstripDecoration isLight={isLight} side="left" />
          <FilmstripDecoration isLight={isLight} side="right" />
        </>
      )}

      <div
        className={`relative z-10 flex items-center justify-center lg:justify-between ${
          compact
            ? 'pl-3 pr-10 py-2 gap-1.5 flex-col text-center'
            : 'cv-announce-inner w-full max-w-[1440px] 2xl:max-w-[1600px] mx-auto px-11 sm:px-14 lg:px-6 xl:px-10 py-2 sm:py-2.5 gap-2 sm:gap-3'
        }`}
      >
        {/* Mobile-only notification icon tile (hidden on 600px+ tablet & desktop) */}
        {!compact && (
          <span aria-hidden="true" className="cv-announce-icon-tile min-[600px]:hidden">
            <Megaphone className="w-[17px] h-[17px]" />
          </span>
        )}

        {/* Main Centered Content Cluster */}
        <div
          className={`flex-1 min-w-0 w-full flex items-center justify-center ${
            compact
              ? 'flex-col gap-1.5 text-center'
              : 'cv-announce-content flex-col sm:flex-row sm:flex-wrap lg:flex-nowrap gap-y-1.5 gap-x-2.5 md:gap-x-3'
          }`}
        >
          {/* Left Icon + Badge */}
          <div className={`${compact ? '' : 'cv-announce-badge-row '}inline-flex items-center justify-center gap-1.5 sm:gap-2 shrink-0`}>
            <span
              aria-hidden="true"
              className={`${compact ? '' : 'cv-announce-inline-icon '}inline-flex items-center justify-center shrink-0 ${
                isLight ? 'text-[#7C3AED]' : 'text-[#C084FC] drop-shadow-[0_0_8px_rgba(168,85,247,0.75)]'
              }`}
            >
              <Megaphone className={compact ? 'w-3.5 h-3.5' : 'w-3.5 h-3.5 sm:w-4 sm:h-4 lg:w-[18px] lg:h-[18px]'} />
            </span>

            <span
              className={`${compact ? '' : 'cv-announce-badge '}inline-flex items-center gap-1 rounded-full bg-gradient-to-r from-[#7C3AED] to-[#9333EA] text-white font-extrabold uppercase tracking-[0.06em] shadow-[0_2px_12px_rgba(124,58,237,0.45)] shrink-0 whitespace-nowrap ${
                compact
                  ? 'px-2 py-0.5 text-[9.5px]'
                  : 'px-2 sm:px-2.5 py-0.5 text-[9.5px] sm:text-[10.5px] lg:text-[11px]'
              }`}
            >
              <Flame className="w-2.5 h-2.5 sm:w-3 sm:h-3 text-amber-300 fill-amber-300 shrink-0" />
              <span>Big Update</span>
            </span>
          </div>

          {/* Vertical Divider (tablet 768px+ & desktop) */}
          {!compact && (
            <span
              aria-hidden="true"
              className={`hidden md:inline-block w-px h-4 shrink-0 ${
                isLight ? 'bg-[#7C3AED]/30' : 'bg-white/25'
              }`}
            />
          )}

          {/* Announcement Message (Never shows raw URLs) */}
          {displayText && (
            <p
              data-testid="announcement-bar-text"
              className={`min-w-0 max-w-full font-semibold tracking-[0.01em] [overflow-wrap:anywhere] ${
                compact
                  ? 'text-[11.5px] leading-snug text-center line-clamp-2'
                  : 'cv-announce-text w-full sm:w-auto text-[11.5px] sm:text-[12.5px] md:text-[13px] lg:text-[13px] xl:text-[13.5px] leading-[1.35] sm:leading-snug text-center lg:text-left line-clamp-2 lg:line-clamp-1'
              } ${isLight ? 'text-[#1b1433]' : 'text-white/95'}`}
            >
              {displayText}
            </p>
          )}

          {/* CTA Button — strictly hidden when no destination URL is configured */}
          {hasDestinationUrl && (
            <button
              type="button"
              data-testid="announcement-bar-cta"
              onClick={handleExploreClick}
              className={`inline-flex items-center justify-center gap-1 rounded-full bg-gradient-to-r from-[#7C3AED] via-[#8B5CF6] to-[#6366F1] text-white font-bold tracking-[0.01em] border border-white/20 shadow-[0_0_20px_-4px_rgba(139,92,246,0.8)] hover:brightness-110 hover:scale-[1.02] active:scale-[0.98] transition-all cursor-pointer shrink-0 whitespace-nowrap ${
                compact
                  ? 'px-3 py-1 text-[11px]'
                  : 'cv-announce-cta px-3 sm:px-3.5 lg:px-4 py-1 sm:py-1 lg:py-1.5 text-[11px] sm:text-[11.5px] lg:text-[12px]'
              }`}
            >
              <span>{buttonLabel}</span>
              <ChevronRight className="w-3.5 h-3.5 shrink-0" />
            </button>
          )}
        </div>

        {/* Dismiss Button — pinned in reserved right gutter on mobile/tablet so it never overlaps text or shifts centering */}
        <button
          type="button"
          data-testid="announcement-bar-close"
          onClick={handleClose}
          aria-label="Close announcement"
          className={`inline-flex items-center justify-center rounded-full shrink-0 transition-colors cursor-pointer touch-manipulation ${
            compact
              ? 'absolute right-2 top-2 w-7 h-7'
              : 'cv-announce-close absolute right-1.5 sm:right-3 top-1/2 -translate-y-1/2 lg:static lg:translate-y-0 w-8 h-8 lg:w-7 lg:h-7'
          } ${
            isLight
              ? 'text-[#312457]/75 hover:text-[#1b1433] hover:bg-[#7C3AED]/10 active:bg-[#7C3AED]/15'
              : 'text-white/75 hover:text-white hover:bg-white/10 active:bg-white/15'
          }`}
        >
          <X className="w-4 h-4" />
        </button>
      </div>
    </div>
  );

  if (compact) {
    return announcementBarNode;
  }

  return (
    <div className={`cv-announce-safe-shell${isExiting ? ' cv-announce-exiting' : ''}`}>
      {announcementBarNode}
    </div>
  );
};
