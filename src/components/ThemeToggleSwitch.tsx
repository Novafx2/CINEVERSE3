import React from 'react';
import { Moon, Sun } from 'lucide-react';
import { useTheme } from '../context/ThemeContext';

interface ThemeToggleSwitchProps {
  className?: string;
  compactOnMobile?: boolean;
}

/**
 * Theme toggle control harmonized with the CINEVERSE purple/lavender palette.
 * Renders a compact 36px circular button on narrow mobile screens (when compactOnMobile is true)
 * and a smooth pill switch on larger viewports.
 */
export const ThemeToggleSwitch: React.FC<ThemeToggleSwitchProps> = ({
  className = '',
  compactOnMobile = false
}) => {
  const { theme, toggleTheme, setTheme } = useTheme();
  const isLight = theme === 'light';

  const sizeClass = compactOnMobile
    ? 'hidden sm:inline-flex w-[76px] h-[36px] md:w-[82px] md:h-[38px]'
    : 'inline-flex w-[78px] h-[38px] sm:w-[84px] sm:h-[40px]';
  const knobSizeClass = compactOnMobile
    ? 'w-[28px] h-[28px] md:w-[30px] md:h-[30px]'
    : 'w-[30px] h-[30px] sm:w-[32px] sm:h-[32px]';
  const knobTranslateClass = compactOnMobile
    ? isLight
      ? 'translate-x-[40px] md:translate-x-[44px]'
      : 'translate-x-0'
    : isLight
      ? 'translate-x-[40px] sm:translate-x-[44px]'
      : 'translate-x-0';

  return (
    <>
      {compactOnMobile && (
        <button
          type="button"
          onClick={toggleTheme}
          aria-label={isLight ? 'Switch to Dark Mode' : 'Switch to Light Mode'}
          data-testid="navbar-mobile-theme-toggle"
          className={`sm:hidden w-9 h-9 rounded-full flex items-center justify-center shrink-0 border transition-all duration-200 cursor-pointer active:scale-[0.94] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#8B5CF6] ${
            isLight
              ? 'bg-white text-amber-500 border-[#8B5CF6]/25 hover:bg-violet-50 shadow-[0_2px_10px_-4px_rgba(124,58,237,0.22)]'
              : 'bg-[#14111F] text-[#C4B5FD] border-[#8B5CF6]/35 hover:bg-[#1D182C] shadow-[0_2px_12px_-4px_rgba(124,58,237,0.35)]'
          } ${className}`}
        >
          {isLight ? (
            <Sun className="w-[17px] h-[17px] text-amber-500" strokeWidth={2.2} fill="currentColor" />
          ) : (
            <Moon className="w-[16px] h-[16px] text-[#C4B5FD]" strokeWidth={2.2} fill="currentColor" />
          )}
        </button>
      )}

      <div
        role="switch"
        aria-checked={isLight}
        aria-label={isLight ? 'Switch to Dark Mode' : 'Switch to Light Mode'}
        tabIndex={0}
        data-testid="navbar-ios-theme-toggle"
        onClick={toggleTheme}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            toggleTheme();
          }
        }}
        className={`group relative items-center ${sizeClass} rounded-full p-[3px] shrink-0 cursor-pointer select-none transition-all duration-300 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#8B5CF6] active:scale-[0.98] border ${
          isLight
            ? 'bg-[#F5F2FF] border-[#8B5CF6]/35 shadow-[0_2px_10px_-4px_rgba(124,58,237,0.25),inset_0_1px_3px_rgba(124,58,237,0.08)]'
            : 'bg-[#120F1D] border-[#8B5CF6]/45 shadow-[0_2px_12px_-4px_rgba(124,58,237,0.4),inset_0_2px_6px_rgba(0,0,0,0.65)]'
        } ${compactOnMobile ? '' : className}`}
      >
        {/* Background glass reflection overlay */}
        <div
          aria-hidden="true"
          className={`pointer-events-none absolute inset-0 rounded-full transition-opacity duration-300 ${
            isLight
              ? 'bg-gradient-to-b from-white/80 via-transparent to-black/[0.03]'
              : 'bg-gradient-to-b from-white/[0.08] via-transparent to-black/40'
          }`}
        />

        {/* Track Icons: Moon (left) & Sun (right) */}
        <div
          aria-hidden="true"
          className="relative z-0 w-full flex items-center justify-between px-2 pointer-events-none"
        >
          <div
            className="flex items-center gap-0.5 pointer-events-auto cursor-pointer"
            onClick={(e) => {
              e.stopPropagation();
              setTheme('dark');
            }}
            title="Switch to Dark Mode"
          >
            <Moon
              className={`w-3.5 h-3.5 transition-all duration-300 ${
                !isLight
                  ? 'text-[#C4B5FD]'
                  : 'text-slate-400 hover:text-slate-600'
              }`}
              strokeWidth={2.3}
              fill={!isLight ? 'currentColor' : 'none'}
            />
          </div>

          <div
            className="flex items-center pointer-events-auto cursor-pointer"
            onClick={(e) => {
              e.stopPropagation();
              setTheme('light');
            }}
            title="Switch to Light Mode"
          >
            <Sun
              className={`w-3.5 h-3.5 transition-all duration-300 ${
                isLight
                  ? 'text-amber-500'
                  : 'text-amber-200/45 hover:text-amber-200/80'
              }`}
              strokeWidth={2.3}
              fill={isLight ? 'currentColor' : 'none'}
            />
          </div>
        </div>

        {/* Smooth Animated Sliding Circular Knob */}
        <div
          aria-hidden="true"
          className={`absolute top-1/2 -translate-y-1/2 z-10 ${knobSizeClass} rounded-full bg-gradient-to-b from-white via-[#F8FAFC] to-[#E2E8F0] flex items-center justify-center shadow-[0_2px_8px_rgba(0,0,0,0.32),inset_0_1px_2px_rgba(255,255,255,0.95)] transition-transform duration-300 ease-[cubic-bezier(0.34,1.56,0.64,1)] ${knobTranslateClass}`}
        >
          {isLight ? (
            <Sun className="w-3.5 h-3.5 text-amber-500" strokeWidth={2.5} fill="currentColor" />
          ) : (
            <Moon className="w-3.5 h-3.5 text-[#5B21B6]" strokeWidth={2.5} fill="currentColor" />
          )}
        </div>
      </div>
    </>
  );
};
