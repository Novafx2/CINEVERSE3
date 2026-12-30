import React, { useEffect } from 'react';
import { ArrowLeft, ArrowRight, X } from 'lucide-react';
import { useTheme } from '../../context/ThemeContext';
import { CinverseLogo } from '../CinverseLogo';

interface AfterDarkAgeGateProps {
  onVerified: () => void;
  onExit: () => void;
}

export const AFTER_DARK_VERIFIED_KEY = 'cineverse_after_dark_verified_v1';

export function isAfterDarkVerified(): boolean {
  try {
    return localStorage.getItem(AFTER_DARK_VERIFIED_KEY) === 'true';
  } catch {
    return false;
  }
}

export function setAfterDarkVerified(): void {
  try {
    localStorage.setItem(AFTER_DARK_VERIFIED_KEY, 'true');
  } catch {
    // Ignore
  }
}

export const AfterDarkAgeGate: React.FC<AfterDarkAgeGateProps> = ({ onVerified, onExit }) => {
  const { theme } = useTheme();
  const isLight = theme === 'light';

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onExit();
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [onExit]);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="after-dark-age-title"
      data-testid="after-dark-age-gate"
      className="fixed inset-0 z-[75] flex items-center justify-center p-4 sm:p-6 overflow-y-auto select-none cv-popup-backdrop-enter"
    >
      {/* Backdrop */}
      <div
        onClick={onExit}
        className={`fixed inset-0 backdrop-blur-xl transition-colors ${
          isLight ? 'bg-slate-950/45' : 'bg-black/82'
        }`}
      />

      {/* Modal Container */}
      <div
        className={`relative z-10 w-full max-w-[660px] my-auto rounded-[28px] border p-6 sm:p-8 overflow-hidden cv-popup-card-enter ${
          isLight
            ? 'bg-gradient-to-br from-white via-[#FAF7FF] to-[#F3ECFF] border-[#8B5CF6]/35 text-[#120E1E] shadow-[0_28px_80px_-16px_rgba(109,40,217,0.28)]'
            : 'bg-gradient-to-br from-[#121118]/98 via-[#0C0B12]/98 to-[#07060B]/98 border-[#8B5CF6]/35 text-white shadow-[0_28px_90px_-16px_rgba(0,0,0,0.95),inset_0_1px_0_rgba(255,255,255,0.12)]'
        }`}
      >
        {/* Subtle Ambient Glow */}
        <div
          aria-hidden="true"
          className={`pointer-events-none absolute -bottom-20 -left-16 w-72 h-72 rounded-full blur-3xl ${
            isLight ? 'bg-[#A855F7]/15' : 'bg-[#7C3AED]/25'
          }`}
        />
        <div
          aria-hidden="true"
          className={`pointer-events-none absolute -top-24 -right-12 w-64 h-64 rounded-full blur-3xl ${
            isLight ? 'bg-rose-500/10' : 'bg-rose-600/15'
          }`}
        />

        {/* Top Bar: CINEVERSE Brand + Close */}
        <div className="relative z-10 flex items-center justify-between gap-3 mb-5 sm:mb-6">
          <CinverseLogo variant="auto" className="h-6 sm:h-7 w-auto" />
          <button
            type="button"
            onClick={onExit}
            aria-label="Go Back"
            className={`w-9 h-9 rounded-full border flex items-center justify-center transition-colors cursor-pointer shrink-0 ${
              isLight
                ? 'bg-white hover:bg-violet-50 border-slate-200 text-slate-700'
                : 'bg-white/5 hover:bg-white/15 border-white/15 text-white/80 hover:text-white'
            }`}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Two-Column Content */}
        <div className="relative z-10 grid grid-cols-1 sm:grid-cols-12 gap-6 sm:gap-7 items-center">
          {/* Left Prominent Red 18+ Warning Illustration */}
          <div className="sm:col-span-5 flex items-center justify-center py-1">
            <div className="relative w-40 h-40 sm:w-44 sm:h-44 flex items-center justify-center">
              <div
                aria-hidden="true"
                className={`absolute inset-2 rounded-full blur-2xl ${
                  isLight ? 'bg-rose-500/15' : 'bg-rose-500/25'
                }`}
              />
              <svg
                viewBox="0 0 180 180"
                className="relative w-full h-full drop-shadow-[0_14px_26px_rgba(220,38,38,0.28)]"
                aria-hidden="true"
              >
                <defs>
                  <linearGradient id="cv18Ring" x1="0" y1="0" x2="1" y2="1">
                    <stop offset="0%" stopColor="#EF4444" />
                    <stop offset="100%" stopColor="#DC2626" />
                  </linearGradient>
                  <linearGradient id="cvWarnTri" x1="0" y1="0" x2="1" y2="1">
                    <stop offset="0%" stopColor="#F87171" />
                    <stop offset="100%" stopColor="#DC2626" />
                  </linearGradient>
                </defs>

                {/* Main 18+ Circle */}
                <circle
                  cx="78"
                  cy="80"
                  r="58"
                  fill={isLight ? '#FFFFFF' : '#140E18'}
                  stroke="url(#cv18Ring)"
                  strokeWidth="8"
                />
                <text
                  x="78"
                  y="93"
                  textAnchor="middle"
                  fontSize="40"
                  fontWeight="900"
                  fontFamily="system-ui, -apple-system, sans-serif"
                  fill={isLight ? '#181424' : '#FFFFFF'}
                  letterSpacing="-1"
                >
                  18+
                </text>

                {/* Overlapping Red Exclamation Warning Triangle */}
                <g transform="translate(88, 86)">
                  <path
                    d="M42 6 L78 70 Q81 76 74 76 L10 76 Q3 76 6 70 Z"
                    fill={isLight ? '#FFFFFF' : '#18131D'}
                    stroke="url(#cvWarnTri)"
                    strokeWidth="7"
                    strokeLinejoin="round"
                  />
                  <rect
                    x="39"
                    y="27"
                    width="6"
                    height="24"
                    rx="3"
                    fill="#DC2626"
                  />
                  <circle cx="42" cy="61" r="4" fill="#DC2626" />
                </g>
              </svg>
            </div>
          </div>

          {/* Right Message & Actions */}
          <div className="sm:col-span-7 flex flex-col text-center sm:text-left gap-3.5">
            <h2
              id="after-dark-age-title"
              className={`text-2xl sm:text-3xl font-black tracking-tight text-balance ${
                isLight ? 'text-[#120E1E]' : 'text-white'
              }`}
            >
              <span className="text-red-500">18+</span> Content
            </h2>

            <p
              className={`text-sm sm:text-base font-semibold leading-relaxed ${
                isLight ? 'text-slate-700' : 'text-[#E2DFF0]'
              }`}
            >
              This content is restricted to adults only (18+).
            </p>

            <p
              className={`text-xs sm:text-sm leading-relaxed ${
                isLight ? 'text-slate-500' : 'text-[#A6A0B8]'
              }`}
            >
              You must be 18 or older to access this content.
            </p>

            <div className="flex flex-col-reverse sm:flex-row items-stretch sm:items-center gap-3 pt-2">
              <button
                type="button"
                data-testid="after-dark-go-back-btn"
                onClick={onExit}
                className={`min-h-[46px] px-5 py-2.5 rounded-xl border text-xs sm:text-sm font-bold flex items-center justify-center gap-2 transition-all cursor-pointer whitespace-nowrap ${
                  isLight
                    ? 'bg-white hover:bg-violet-50 border-violet-300 text-[#4C1D95]'
                    : 'bg-white/5 hover:bg-white/10 border-white/15 text-white/85 hover:text-white'
                }`}
              >
                <ArrowLeft className="w-4 h-4 shrink-0" />
                <span>Go Back</span>
              </button>

              <button
                type="button"
                data-testid="after-dark-confirm-18-btn"
                onClick={() => {
                  setAfterDarkVerified();
                  onVerified();
                }}
                className="cv-keep-white min-h-[46px] flex-1 px-6 py-2.5 rounded-xl bg-gradient-to-r from-[#6D28D9] via-[#7C3AED] to-[#9333EA] text-white text-xs sm:text-sm font-extrabold flex items-center justify-center gap-2 shadow-[0_10px_26px_-8px_rgba(124,58,237,0.65)] hover:brightness-110 active:scale-[0.99] transition-all cursor-pointer whitespace-nowrap"
              >
                <span>Yes, I am 18+</span>
                <ArrowRight className="w-4 h-4 shrink-0" />
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
