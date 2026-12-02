import React, { useEffect } from 'react';
import { X } from 'lucide-react';

export const WELCOME_NOTICE_STORAGE_KEY = 'cineverse_welcome_notice_dismissed_v1';

export function hasDismissedWelcomeNotice(): boolean {
  try {
    return window.localStorage.getItem(WELCOME_NOTICE_STORAGE_KEY) === 'true';
  } catch {
    return false;
  }
}

export function markWelcomeNoticeDismissed(): void {
  try {
    window.localStorage.setItem(WELCOME_NOTICE_STORAGE_KEY, 'true');
  } catch {
    // Ignore storage access errors in restricted browsing modes
  }
}

interface WelcomeNoticeModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const WelcomeNoticeModal: React.FC<WelcomeNoticeModalProps> = ({ isOpen, onClose }) => {
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="cineverse-welcome-heading"
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-black/75 backdrop-blur-md animate-in fade-in duration-300"
    >
      {/* Ambient cinematic purple glow */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden flex items-center justify-center">
        <div className="w-[28rem] h-[28rem] rounded-full bg-purple-600/20 blur-[110px]" />
      </div>

      <div
        onClick={(e) => e.stopPropagation()}
        className="relative w-full max-w-2xl max-h-[90vh] flex flex-col rounded-3xl bg-[#0c0c18]/90 backdrop-blur-2xl border border-purple-400/25 shadow-[0_25px_80px_-15px_rgba(147,51,234,0.45)] overflow-hidden animate-in fade-in zoom-in-95 duration-300"
      >
        {/* Top soft gradient highlight */}
        <div className="h-1.5 w-full bg-gradient-to-r from-purple-500 via-fuchsia-500 to-blue-500 shrink-0" />

        {/* Close (X) icon button */}
        <button
          type="button"
          onClick={onClose}
          aria-label="Close welcome notice"
          className="absolute top-4 right-4 z-10 p-2 rounded-full bg-white/10 hover:bg-white/20 text-slate-300 hover:text-white transition-colors"
        >
          <X className="w-4 h-4" />
        </button>

        {/* Scrollable Content */}
        <div className="overflow-y-auto px-5 py-6 sm:px-8 sm:py-7 flex flex-col gap-5 text-slate-200">
          {/* Cute Movie-Themed Illustration + Heading */}
          <div className="flex flex-col items-center text-center gap-3 pt-1">
            <div className="relative flex items-center justify-center w-24 h-24 rounded-3xl bg-gradient-to-br from-purple-600/25 via-fuchsia-600/15 to-blue-600/25 border border-purple-400/25 shadow-inner">
              {/* Cute Popcorn & Clapperboard Illustration */}
              <svg
                viewBox="0 0 96 96"
                fill="none"
                xmlns="http://www.w3.org/2000/svg"
                className="w-20 h-20"
                aria-hidden="true"
              >
                {/* Sparkle stars */}
                <path d="M18 22L20 17L22 22L27 24L22 26L20 31L18 26L13 24L18 22Z" fill="#FDE047" />
                <path d="M76 18L77.5 14.5L79 18L82.5 19.5L79 21L77.5 24.5L76 21L72.5 19.5L76 18Z" fill="#F472B6" />
                <circle cx="80" cy="40" r="2.5" fill="#C084FC" />

                {/* Cute Popcorn Puffs */}
                <circle cx="38" cy="34" r="8" fill="#FEF3C7" />
                <circle cx="48" cy="29" r="9.5" fill="#FFFBEB" />
                <circle cx="58" cy="34" r="8" fill="#FDE68A" />
                <circle cx="43" cy="38" r="7" fill="#FEF9C3" />
                <circle cx="53" cy="38" r="7.5" fill="#FEF3C7" />

                {/* Popcorn Striped Cup */}
                <path d="M31 41H65L60 76C59.6 78.8 57.2 81 54.4 81H41.6C38.8 81 36.4 78.8 36 76L31 41Z" fill="url(#cupGrad)" />
                <path d="M39 41L41.5 81H46L44.5 41H39Z" fill="#FFFFFF" fillOpacity="0.88" />
                <path d="M51.5 41L50 81H54.5L57 41H51.5Z" fill="#FFFFFF" fillOpacity="0.88" />

                {/* Cute Happy Face on Cup */}
                <circle cx="43.5" cy="57" r="2" fill="#1E1B4B" />
                <circle cx="52.5" cy="57" r="2" fill="#1E1B4B" />
                <path d="M44.5 61.5C46.2 63.8 49.8 63.8 51.5 61.5" stroke="#1E1B4B" strokeWidth="2.2" strokeLinecap="round" />
                <circle cx="40.5" cy="59.5" r="2" fill="#FDA4AF" fillOpacity="0.8" />
                <circle cx="55.5" cy="59.5" r="2" fill="#FDA4AF" fillOpacity="0.8" />

                {/* Miniature Clapperboard tucked on side */}
                <g transform="translate(55, 52) rotate(10)">
                  <rect x="0" y="6" width="24" height="17" rx="3" fill="#1E1B4B" stroke="#A855F7" strokeWidth="1.5" />
                  <rect x="0" y="2" width="24" height="5.5" rx="1.5" fill="#7C3AED" />
                  <path d="M4 2L7 7.5M11 2L14 7.5M18 2L21 7.5" stroke="#F8FAFC" strokeWidth="1.8" strokeLinecap="round" />
                  <path d="M10 11.5L16 14.8L10 18V11.5Z" fill="#FDE047" />
                </g>

                <defs>
                  <linearGradient id="cupGrad" x1="31" y1="41" x2="65" y2="81" gradientUnits="userSpaceOnUse">
                    <stop stopColor="#9333EA" />
                    <stop offset="1" stopColor="#EC4899" />
                  </linearGradient>
                </defs>
              </svg>
            </div>

            <h2
              id="cineverse-welcome-heading"
              className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight"
            >
              🎬 Welcome to CINEVERSE! ❤️
            </h2>
          </div>

          {/* Warm Message */}
          <div className="flex flex-col gap-3.5 text-sm leading-relaxed text-slate-200">
            <p className="font-semibold text-base text-white">Hey Movie Lovers! ❤️</p>

            <p>
              Welcome to CINEVERSE! We&apos;re happy to have you here.
            </p>

            <p className="text-slate-300">
              Our team wants to let you know a few things before you start watching movies.
            </p>

            {/* Free Movie Access Box */}
            <div className="p-4 rounded-2xl bg-white/5 border border-white/10 flex flex-col gap-1.5">
              <p className="font-bold text-white">🍿 Free Movie Access</p>
              <p className="text-slate-300 text-xs sm:text-sm leading-relaxed">
                You can explore and watch the movies available on our website for free. We don&apos;t charge you any subscription fee for accessing CINEVERSE.
              </p>
            </div>

            {/* TeraBox Notice Box */}
            <div className="p-4 rounded-2xl bg-purple-500/10 border border-purple-400/25 flex flex-col gap-2.5">
              <p className="font-bold text-white">🌐 A Small TeraBox Notice</p>
              <p className="text-slate-200 text-xs sm:text-sm leading-relaxed">
                Our movie links use TeraBox. Sometimes TeraBox may behave differently depending on your browser, device or link.
              </p>
              <div className="text-xs sm:text-sm text-slate-200">
                <p className="font-medium text-purple-200 mb-1.5">You might occasionally experience:</p>
                <ul className="list-disc pl-5 space-y-1 text-slate-300">
                  <li>A browser or app selection prompt.</li>
                  <li>A request to sign in to your TeraBox account.</li>
                  <li>An access permission or loading issue.</li>
                  <li>A temporary error while opening a movie.</li>
                </ul>
              </div>
              <p className="text-xs sm:text-sm text-amber-200/95 bg-amber-500/10 border border-amber-400/20 rounded-xl px-3.5 py-2.5 leading-relaxed">
                If TeraBox asks you to sign in, you can use your own TeraBox account on the official TeraBox website or app. Never share your password or OTP with anyone.
              </p>
            </div>

            {/* Team Note */}
            <div className="p-4 rounded-2xl bg-white/5 border border-white/10 flex flex-col gap-1.5">
              <p className="font-bold text-purple-200">💜 A Message From Our Team:</p>
              <p className="text-slate-300 text-xs sm:text-sm leading-relaxed">
                Please don&apos;t worry if something doesn&apos;t work immediately. These issues may be related to TeraBox and are not necessarily problems with CINEVERSE.
              </p>
              <p className="text-slate-200 text-xs sm:text-sm pt-1">
                Thank you for being part of our movie-loving community!
              </p>
              <p className="text-xs sm:text-sm font-semibold text-white pt-1">
                With Love,<br />
                Team CINEVERSE ❤️
              </p>
            </div>
          </div>

          {/* Action Buttons */}
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-end gap-3 pt-2 border-t border-white/10">
            <button
              type="button"
              onClick={onClose}
              className="order-2 sm:order-1 px-5 py-3 rounded-2xl bg-white/10 hover:bg-white/15 text-slate-200 hover:text-white font-bold text-xs sm:text-sm tracking-wide transition-all whitespace-nowrap"
            >
              ✕ CLOSE
            </button>

            <button
              type="button"
              onClick={onClose}
              className="order-1 sm:order-2 px-7 py-3 rounded-2xl bg-gradient-to-r from-purple-600 via-fuchsia-600 to-blue-600 hover:from-purple-500 hover:via-fuchsia-500 hover:to-blue-500 text-white font-extrabold text-xs sm:text-sm tracking-wide shadow-lg shadow-purple-600/35 transition-all hover:scale-[1.02] whitespace-nowrap"
            >
              🎬 LET&apos;S EXPLORE
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
