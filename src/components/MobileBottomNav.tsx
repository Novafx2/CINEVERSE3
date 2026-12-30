import React, { useState } from 'react';
import { Home, Clapperboard, Compass, Bookmark } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';

interface MobileBottomNavProps {
  currentTab: string;
  onNavigateTab: (tab: string) => void;
}

const AFTER_DARK_ARTWORK_SRC = '/assets/aistudio/c574416f-c2ad-42b9-adc8-ffdd626cea83_f932c304.png';

const MOBILE_TABS = [
  { id: 'home', href: '/', label: 'Home', icon: Home },
  { id: 'movies', href: '/movies', label: 'Movies', icon: Clapperboard },
  { id: 'after-dark', href: '/after-dark', label: 'After Dark', icon: null },
  { id: 'categories', href: '/categories', label: 'Browse', icon: Compass },
  { id: 'watchlist', href: '/watchlist', label: 'Watchlist', icon: Bookmark }
] as const;

export const MobileBottomNav: React.FC<MobileBottomNavProps> = ({
  currentTab,
  onNavigateTab
}) => {
  const { watchlist } = useAuth();
  const { theme } = useTheme();
  const isLight = theme === 'light';
  const [artworkFailed, setArtworkFailed] = useState(false);

  const handleTabClick = (
    e: React.MouseEvent<HTMLAnchorElement>,
    tabId: string
  ) => {
    if (!e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey && e.button === 0) {
      e.preventDefault();
      onNavigateTab(tabId);
    }
  };

  return (
    <nav
      aria-label="Mobile bottom navigation"
      data-testid="mobile-bottom-nav"
      className="md:hidden fixed bottom-0 inset-x-0 z-40 pointer-events-none px-2.5 sm:px-4 pb-[max(6px,env(safe-area-inset-bottom))]"
    >
      <div className="pointer-events-auto cv-ref-bottom-dock relative mx-auto w-full max-w-[500px] h-[58px] rounded-[29px] overflow-visible">
        {/* Subtle top rim highlight */}
        <div
          aria-hidden="true"
          className={`pointer-events-none absolute inset-x-10 top-0 h-px rounded-full ${
            isLight
              ? 'bg-gradient-to-r from-transparent via-white to-transparent'
              : 'bg-gradient-to-r from-transparent via-[#C4B5FD]/55 to-transparent'
          }`}
        />

        <div className="grid grid-cols-5 items-center h-full px-1 sm:px-1.5">
          {MOBILE_TABS.map((tab) => {
            const active =
              currentTab === tab.id ||
              (tab.id === 'categories' && currentTab === 'trending');

            if (tab.id === 'after-dark') {
              return (
                <a
                  key={tab.id}
                  href={tab.href}
                  data-testid="mobile-nav-after-dark"
                  aria-label="After Dark 18+"
                  aria-current={active ? 'page' : undefined}
                  onClick={(e) => handleTabClick(e, tab.id)}
                  className="relative flex flex-col items-center justify-center h-full min-h-[48px] px-0.5 select-none group cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8B5CF6] focus-visible:ring-inset rounded-[22px] active:scale-[0.96] transition-transform duration-150 motion-reduce:transition-none"
                >
                  {/* Distinctive purple-rimmed AFTER DARK capsule */}
                  <div
                    className={`relative w-full max-w-[78px] h-[40px] rounded-[20px] p-[1.5px] transition-all duration-200 motion-reduce:transition-none ${
                      active
                        ? isLight
                          ? 'bg-gradient-to-r from-[#7C3AED] via-[#C084FC] to-[#7C3AED] shadow-[0_4px_16px_-2px_rgba(124,58,237,0.65),0_0_14px_rgba(168,85,247,0.45)]'
                          : 'bg-gradient-to-r from-[#9333EA] via-[#E9D5FF] to-[#9333EA] shadow-[0_0_20px_rgba(168,85,247,0.72),0_4px_14px_-2px_rgba(0,0,0,0.85)]'
                        : isLight
                          ? 'bg-gradient-to-r from-[#6D28D9] via-[#A855F7] to-[#7C3AED] shadow-[0_4px_12px_-3px_rgba(109,40,217,0.48)] group-hover:shadow-[0_4px_16px_-2px_rgba(124,58,237,0.62)]'
                          : 'bg-gradient-to-r from-[#7C3AED] via-[#C084FC] to-[#6D28D9] shadow-[0_0_14px_-2px_rgba(139,92,246,0.52)] group-hover:shadow-[0_0_18px_rgba(168,85,247,0.68)]'
                    }`}
                  >
                    <div
                      className="relative w-full h-full rounded-[18.5px] overflow-hidden flex items-center justify-end pr-1.5 min-[380px]:pr-2"
                      style={{
                        background:
                          'radial-gradient(circle at 22% 50%, #581C87 0%, #240B42 52%, #0D051A 100%)'
                      }}
                    >
                      {!artworkFailed && (
                        <img
                          src={AFTER_DARK_ARTWORK_SRC}
                          alt=""
                          aria-hidden="true"
                          referrerPolicy="no-referrer"
                          onError={() => setArtworkFailed(true)}
                          className="absolute inset-y-0 -left-1 h-full w-auto max-w-none origin-left scale-[1.52] brightness-105 contrast-110 select-none pointer-events-none"
                        />
                      )}

                      {/* Deep-purple scrim keeping portrait visible on the left and zero ghost text behind AFTER DARK */}
                      <div
                        aria-hidden="true"
                        className="absolute inset-0 bg-[linear-gradient(90deg,rgba(26,5,46,0.08)_0%,rgba(24,5,44,0.45)_28%,rgba(16,4,32,0.94)_48%,rgba(10,2,22,0.99)_100%)]"
                      />

                      {/* Stacked AFTER DARK wordmark */}
                      <span className="relative z-10 flex flex-col items-center justify-center leading-[0.88] text-center select-none pr-0.5">
                        <span className="text-[8.5px] min-[380px]:text-[9.5px] font-black italic tracking-[0.02em] text-white drop-shadow-[0_1px_2px_rgba(0,0,0,0.9)]">
                          AFTER
                        </span>
                        <span className="text-[9px] min-[380px]:text-[10px] font-black italic tracking-[0.02em] text-[#D8B4FE] drop-shadow-[0_0_6px_rgba(192,132,252,0.75)]">
                          DARK
                        </span>
                      </span>
                    </div>

                    {/* Crisp 18+ age indicator badge */}
                    <span
                      aria-hidden="true"
                      className={`absolute -top-[5px] -right-[3px] min-[380px]:-right-[4px] z-20 min-w-[19px] h-[16px] px-1 rounded-full bg-[#DC2626] text-[8.5px] font-black leading-none tracking-tight text-white flex items-center justify-center tabular-nums shadow-[0_2px_6px_rgba(220,38,38,0.65)] ring-[1.5px] ${
                        isLight ? 'ring-[#F5F1FF]' : 'ring-[#161026]'
                      }`}
                    >
                      18+
                    </span>
                  </div>

                  {/* Active underline bar matching reference */}
                  <span
                    aria-hidden="true"
                    className={`absolute bottom-[3px] h-[2.5px] rounded-full transition-all duration-200 motion-reduce:transition-none ${
                      active
                        ? 'w-7 opacity-100 bg-gradient-to-r from-[#6D28D9] via-[#A855F7] to-[#6D28D9] shadow-[0_0_8px_rgba(168,85,247,0.85)]'
                        : 'w-5 opacity-45 bg-[#7C3AED]/70'
                    }`}
                  />
                </a>
              );
            }

            const Icon = tab.icon!;

            return (
              <a
                key={tab.id}
                href={tab.href}
                data-testid={`mobile-nav-${tab.id}`}
                aria-current={active ? 'page' : undefined}
                onClick={(e) => handleTabClick(e, tab.id)}
                className="relative flex flex-col items-center justify-center h-full min-h-[48px] px-0.5 select-none group cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8B5CF6] focus-visible:ring-inset rounded-[22px] active:scale-95 transition-transform duration-150 motion-reduce:transition-none"
              >
                <div className="relative flex items-center justify-center w-6 h-6">
                  <Icon
                    className={`w-[20px] h-[20px] transition-all duration-200 motion-reduce:transition-none ${
                      active
                        ? isLight
                          ? 'text-[#6D28D9] fill-[#7C3AED]/15 drop-shadow-[0_1px_4px_rgba(109,40,217,0.28)]'
                          : 'text-[#A78BFA] fill-[#A78BFA]/18 drop-shadow-[0_0_8px_rgba(167,139,250,0.62)]'
                        : isLight
                          ? 'text-[#272A36] group-hover:text-[#5B21B6]'
                          : 'text-[#C8C3D6] group-hover:text-white'
                    }`}
                    strokeWidth={active ? 2.25 : 1.9}
                  />

                  {tab.id === 'watchlist' && watchlist.length > 0 && (
                    <span
                      className={`absolute -top-1 -right-2 min-w-[15px] h-[15px] px-1 rounded-full bg-[#7C3AED] text-[9px] font-extrabold text-white flex items-center justify-center tabular-nums leading-none ring-[1.5px] shadow-[0_2px_6px_rgba(124,58,237,0.55)] ${
                        isLight ? 'ring-[#F5F1FF]' : 'ring-[#161026]'
                      }`}
                    >
                      {watchlist.length > 99 ? '99+' : watchlist.length}
                    </span>
                  )}
                </div>

                <span
                  className={`text-[10px] min-[360px]:text-[10.5px] min-[400px]:text-[11px] leading-none tracking-[-0.01em] mt-1 whitespace-nowrap transition-colors duration-200 motion-reduce:transition-none ${
                    active
                      ? isLight
                        ? 'font-bold text-[#5B21B6]'
                        : 'font-bold text-white'
                      : isLight
                        ? 'font-semibold text-[#272A36] group-hover:text-[#5B21B6]'
                        : 'font-medium text-[#C8C3D6] group-hover:text-white'
                  }`}
                >
                  {tab.label}
                </span>

                {/* Active purple underline indicator */}
                <span
                  aria-hidden="true"
                  className={`absolute bottom-[3px] h-[2.5px] rounded-full transition-all duration-200 motion-reduce:transition-none ${
                    active
                      ? isLight
                        ? 'w-5 opacity-100 bg-gradient-to-r from-[#6D28D9] via-[#7C3AED] to-[#9333EA] shadow-[0_1px_6px_rgba(124,58,237,0.5)]'
                        : 'w-5 opacity-100 bg-gradient-to-r from-[#7C3AED] via-[#A855F7] to-[#7C3AED] shadow-[0_0_8px_rgba(168,85,247,0.85)]'
                      : 'w-0 opacity-0'
                  }`}
                />
              </a>
            );
          })}
        </div>
      </div>
    </nav>
  );
};
