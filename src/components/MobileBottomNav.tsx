import React from 'react';
import { Home, Film, Tv, LayoutGrid, Bookmark } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

interface MobileBottomNavProps {
  currentTab: string;
  onNavigateTab: (tab: string) => void;
}

const MOBILE_TABS = [
  { id: 'home', href: '/', label: 'Home', icon: Home },
  { id: 'movies', href: '/movies', label: 'Movies', icon: Film },
  { id: 'tv', href: '/tv-series', label: 'TV Series', icon: Tv },
  { id: 'categories', href: '/categories', label: 'Browse', icon: LayoutGrid },
  { id: 'watchlist', href: '/watchlist', label: 'Watchlist', icon: Bookmark }
] as const;

export const MobileBottomNav: React.FC<MobileBottomNavProps> = ({
  currentTab,
  onNavigateTab
}) => {
  const { watchlist } = useAuth();

  return (
    <nav
      aria-label="Mobile bottom navigation"
      className="lg:hidden fixed bottom-0 inset-x-0 z-40 bg-[#060711]/92 backdrop-blur-2xl backdrop-saturate-150 border-t border-[#8B5CF6]/35 shadow-[0_-10px_34px_rgba(0,0,0,0.92),0_-2px_20px_rgba(59,130,246,0.16)] pb-[env(safe-area-inset-bottom)]"
    >
      {/* Subtle top neon reflection matching CINEVERSE Liquid Glass theme */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-6 top-0 h-px bg-gradient-to-r from-[#E50935]/50 via-[#3B82F6]/60 to-[#8B5CF6]/50"
      />

      <div className="grid grid-cols-5 items-center h-[60px] px-1 max-w-xl mx-auto">
        {MOBILE_TABS.map((tab) => {
          const Icon = tab.icon;
          const active =
            currentTab === tab.id ||
            (tab.id === 'tv' && currentTab === 'web-series');

          return (
            <a
              key={tab.id}
              href={tab.href}
              aria-current={active ? 'page' : undefined}
              onClick={(e) => {
                if (!e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey && e.button === 0) {
                  e.preventDefault();
                  onNavigateTab(tab.id);
                }
              }}
              className={`relative flex flex-col items-center justify-center gap-0.5 min-h-[48px] px-1 rounded-xl transition-all duration-200 active:scale-95 ${
                active ? 'text-white' : 'text-white/60 hover:text-white/90'
              }`}
            >
              {/* Active top glowing indicator bar */}
              {active && (
                <span
                  aria-hidden="true"
                  className="absolute top-0.5 w-6 h-[3px] rounded-full bg-gradient-to-r from-[#E50935] via-[#F04478] to-[#8B5CF6] shadow-[0_0_10px_rgba(229,9,53,0.9)]"
                />
              )}

              <span
                className={`relative flex items-center justify-center w-9 h-7 rounded-full transition-all ${
                  active
                    ? 'bg-gradient-to-r from-[#E50935]/28 to-[#8B5CF6]/24 border border-[#E50935]/45 shadow-[0_0_14px_rgba(229,9,53,0.35)]'
                    : ''
                }`}
              >
                <Icon
                  className={`w-[18px] h-[18px] transition-colors ${
                    active ? 'text-[#E50935]' : 'text-current'
                  }`}
                />
                {tab.id === 'watchlist' && watchlist.length > 0 && (
                  <span className="absolute -top-1 -right-1.5 min-w-[15px] h-[15px] px-1 rounded-full bg-[#E50935] text-[9px] font-extrabold text-white flex items-center justify-center tabular-nums border border-[#060711]">
                    {watchlist.length > 99 ? '99+' : watchlist.length}
                  </span>
                )}
              </span>

              <span
                className={`text-[10.5px] leading-none tracking-tight whitespace-nowrap ${
                  active ? 'font-bold text-white' : 'font-medium text-white/65'
                }`}
              >
                {tab.label}
              </span>
            </a>
          );
        })}
      </div>
    </nav>
  );
};
