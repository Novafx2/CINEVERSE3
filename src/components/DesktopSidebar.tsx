import React from 'react';
import {
  ChevronsLeft,
  ChevronsRight,
  ChevronRight,
  Download,
  Monitor,
  Moon,
  ShieldCheck,
  Sun
} from 'lucide-react';
import { ThemePreference, useTheme } from '../context/ThemeContext';
import { CinverseLogo } from './CinverseLogo';
import { PRIMARY_NAV_ITEMS, SECONDARY_NAV_ITEMS, NavEntry } from './navigationConfig';
import { AdsterraSlot } from './ads/AdsterraSlot';

interface DesktopSidebarProps {
  collapsed: boolean;
  onToggleCollapse: () => void;
  currentTab: string;
  watchlistCount: number;
  isAdmin: boolean;
  onNavigateEntry: (entry: NavEntry) => void;
  onOpenAdmin: () => void;
  downloadUrl: string;
  onFallbackDownloadClick: () => void;
  downloadHint?: string | null;
}

export const DesktopSidebar: React.FC<DesktopSidebarProps> = ({
  collapsed,
  onToggleCollapse,
  currentTab,
  watchlistCount,
  isAdmin,
  onNavigateEntry,
  onOpenAdmin,
  downloadUrl,
  onFallbackDownloadClick,
  downloadHint
}) => {
  const { theme, themePreference, setThemePreference, toggleTheme } = useTheme();
  const isLight = theme === 'light';

  const handleEntryClick = (e: React.MouseEvent<HTMLAnchorElement>, entry: NavEntry) => {
    if (!e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey && e.button === 0) {
      e.preventDefault();
      onNavigateEntry(entry);
    }
  };

  const renderNavLink = (entry: NavEntry) => {
    const Icon = entry.icon;
    const isActive =
      currentTab === entry.id ||
      (entry.id === 'categories' && currentTab === 'trending');

    return (
      <a
        key={entry.id}
        href={entry.href}
        title={collapsed ? entry.label : undefined}
        aria-label={entry.label}
        aria-current={isActive ? 'page' : undefined}
        onClick={(e) => handleEntryClick(e, entry)}
        className={`group relative flex items-center transition-all duration-200 select-none ${
          collapsed
            ? 'justify-center w-11 h-11 mx-auto rounded-xl px-0'
            : 'justify-between px-3.5 py-2.5 rounded-xl'
        } ${
          isActive
            ? 'bg-gradient-to-r from-[#7C3AED] via-[#8B5CF6] to-[#6366F1]/90 text-white font-bold shadow-[0_6px_18px_-5px_rgba(124,58,237,0.6)]'
            : isLight
              ? 'text-[#1F2430] hover:bg-[#8B5CF6]/10 hover:text-[#6D28D9] font-semibold'
              : 'text-[#D4D0E2] hover:bg-white/[0.06] hover:text-white font-medium'
        }`}
      >
        <span className={`flex items-center min-w-0 ${collapsed ? 'justify-center' : 'gap-3'}`}>
          <Icon
            className={`w-[18px] h-[18px] shrink-0 transition-transform duration-200 group-hover:scale-105 ${
              isActive
                ? 'text-white'
                : isLight
                  ? 'text-[#4B5563] group-hover:text-[#7C3AED]'
                  : 'text-[#A7A1B8] group-hover:text-white'
            }`}
          />
          {!collapsed && (
            <span className="text-[13px] tracking-[-0.01em] truncate">{entry.label}</span>
          )}
        </span>

        {entry.id === 'watchlist' && watchlistCount > 0 && (
          collapsed ? (
            <span
              className={`absolute -top-0.5 -right-0.5 min-w-[16px] h-[16px] px-1 rounded-full text-[9px] font-extrabold flex items-center justify-center tabular-nums ${
                isActive
                  ? 'bg-white text-[#6D28D9]'
                  : 'bg-[#7C3AED] text-white'
              }`}
            >
              {watchlistCount > 99 ? '99+' : watchlistCount}
            </span>
          ) : (
            <span
              className={`text-[10px] font-mono px-1.5 py-0.5 rounded-full tabular-nums leading-none shrink-0 ${
                isActive
                  ? 'bg-white/20 text-white'
                  : isLight
                    ? 'bg-[#8B5CF6]/12 text-[#6D28D9]'
                    : 'bg-white/10 text-white/90'
              }`}
            >
              {watchlistCount}
            </span>
          )
        )}
      </a>
    );
  };

  return (
    <aside
      aria-label="Global sidebar navigation"
      data-testid="desktop-sidebar"
      data-collapsed={collapsed ? 'true' : 'false'}
      className={`cv-sidebar-surface fixed inset-y-0 left-0 z-40 hidden md:flex flex-col border-r transition-[width] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
        collapsed ? 'w-[76px]' : 'w-[244px]'
      } ${
        isLight
          ? 'bg-gradient-to-b from-white/95 via-[#FAF7FF]/95 to-[#F3ECFF]/95 border-[#8B5CF6]/20 shadow-[6px_0_28px_-10px_rgba(124,58,237,0.14)] text-[#111216]'
          : 'bg-gradient-to-b from-[#0E0B18]/96 via-[#0A0812]/96 to-[#07060B]/98 border-[#8B5CF6]/25 shadow-[6px_0_32px_-12px_rgba(139,92,246,0.22)] text-white'
      } backdrop-blur-xl`}
    >
      {/* Top Brand Header + Collapse/Expand Toggle */}
      <div
        className={`shrink-0 border-b transition-all duration-300 ${
          isLight ? 'border-[#8B5CF6]/15' : 'border-white/[0.08]'
        } ${
          collapsed
            ? 'px-2 py-3.5 flex flex-col items-center gap-2.5'
            : 'px-4 py-3.5 flex items-center justify-between gap-2'
        }`}
      >
        <a
          href="/"
          aria-label="CINEVERSE Home"
          onClick={(e) => {
            if (!e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey && e.button === 0) {
              e.preventDefault();
              onNavigateEntry(PRIMARY_NAV_ITEMS[0]);
            }
          }}
          className="flex items-center min-w-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#8B5CF6] rounded-lg"
        >
          {collapsed ? (
            <CinverseLogo
              variant="emblem"
              alt="CINEVERSE"
              className="w-9 h-9 drop-shadow-[0_4px_12px_rgba(139,92,246,0.35)]"
            />
          ) : (
            <CinverseLogo
              variant="auto"
              alt="CINEVERSE"
              className="h-8 w-auto max-w-[152px]"
            />
          )}
        </a>

        <button
          type="button"
          onClick={onToggleCollapse}
          data-testid="sidebar-collapse-toggle"
          aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          aria-expanded={!collapsed}
          title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          className="w-8 h-8 rounded-full bg-gradient-to-br from-[#8B5CF6] to-[#6D28D9] text-white flex items-center justify-center shadow-[0_4px_14px_rgba(124,58,237,0.45)] hover:brightness-110 active:scale-95 transition-all shrink-0 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#8B5CF6]"
        >
          {collapsed ? (
            <ChevronsRight className="w-4 h-4" />
          ) : (
            <ChevronsLeft className="w-4 h-4" />
          )}
        </button>
      </div>

      {/* Scrollable Navigation Links */}
      <nav
        aria-label="Sidebar primary navigation"
        className="flex-1 overflow-y-auto overflow-x-hidden px-3 py-3 flex flex-col gap-1 scrollbar-none"
      >
        <div className="flex flex-col gap-1">
          {PRIMARY_NAV_ITEMS.map(renderNavLink)}
        </div>

        <div
          aria-hidden="true"
          className={`my-2.5 h-px shrink-0 ${
            isLight ? 'bg-[#8B5CF6]/15' : 'bg-white/[0.08]'
          }`}
        />

        <div className="flex flex-col gap-1">
          {SECONDARY_NAV_ITEMS.map(renderNavLink)}
        </div>

        {/* Adsterra: 160x600 Desktop Sidebar Skyscraper (expanded desktop rail only, default OFF) */}
        {!collapsed && (
          <AdsterraSlot
            unitId="banner_160x600"
            visibilityClassName="hidden lg:flex"
            isBlockedRoute={
              currentTab === 'watch' ||
              currentTab === 'after-dark-watch' ||
              currentTab === 'admin'
            }
            className={`mt-4 pt-3 border-t ${
              isLight ? 'border-[#8B5CF6]/15' : 'border-white/[0.08]'
            }`}
          />
        )}
      </nav>

      {/* Bottom Sticky Actions: Download CINEVERSE, Admin Panel, Theme Switcher */}
      <div
        className={`shrink-0 px-3 pt-2.5 pb-3.5 border-t flex flex-col gap-2 ${
          isLight ? 'border-[#8B5CF6]/15' : 'border-white/[0.08]'
        }`}
      >
        {/* Inline notice if no external URL & no PWA native install */}
        {downloadHint && !collapsed && (
          <p
            className={`text-[11px] leading-snug px-2.5 py-2 rounded-xl border ${
              isLight
                ? 'bg-violet-50 border-violet-200 text-violet-900'
                : 'bg-[#8B5CF6]/15 border-[#8B5CF6]/35 text-violet-100'
            }`}
          >
            {downloadHint}
          </p>
        )}

        {/* Download CINEVERSE CTA */}
        {downloadUrl ? (
          <a
            href={downloadUrl}
            target="_blank"
            rel="noopener noreferrer"
            data-testid="sidebar-download-cineverse-btn"
            title="Download CINEVERSE App"
            aria-label="Download CINEVERSE"
            className={`group flex items-center justify-center rounded-xl bg-gradient-to-r from-[#6D28D9] via-[#7C3AED] to-[#9333EA] text-white font-bold shadow-[0_8px_22px_-6px_rgba(124,58,237,0.65)] hover:brightness-110 active:scale-[0.98] transition-all cursor-pointer ${
              collapsed ? 'w-11 h-11 mx-auto px-0' : 'w-full px-3 py-2.5 justify-between gap-2'
            }`}
          >
            {collapsed ? (
              <CinverseLogo variant="emblem" className="w-6 h-6" />
            ) : (
              <>
                <span className="flex items-center gap-2.5 min-w-0">
                  <span className="w-7 h-7 rounded-lg bg-white/15 border border-white/20 flex items-center justify-center shrink-0">
                    <CinverseLogo variant="emblem" className="w-4 h-4" />
                  </span>
                  <span className="flex flex-col text-left leading-tight min-w-0">
                    <span className="text-[10px] font-semibold text-white/85 uppercase tracking-wider">
                      Download
                    </span>
                    <span className="text-[12px] font-extrabold tracking-tight truncate">
                      CINEVERSE
                    </span>
                  </span>
                </span>
                <Download className="w-4 h-4 text-white/90 group-hover:translate-y-0.5 transition-transform shrink-0" />
              </>
            )}
          </a>
        ) : (
          <button
            type="button"
            onClick={onFallbackDownloadClick}
            data-testid="sidebar-download-cineverse-btn"
            title="Install or Download CINEVERSE"
            aria-label="Download CINEVERSE"
            className={`group flex items-center justify-center rounded-xl bg-gradient-to-r from-[#6D28D9] via-[#7C3AED] to-[#9333EA] text-white font-bold shadow-[0_8px_22px_-6px_rgba(124,58,237,0.65)] hover:brightness-110 active:scale-[0.98] transition-all cursor-pointer ${
              collapsed ? 'w-11 h-11 mx-auto px-0' : 'w-full px-3 py-2.5 justify-between gap-2'
            }`}
          >
            {collapsed ? (
              <CinverseLogo variant="emblem" className="w-6 h-6" />
            ) : (
              <>
                <span className="flex items-center gap-2.5 min-w-0">
                  <span className="w-7 h-7 rounded-lg bg-white/15 border border-white/20 flex items-center justify-center shrink-0">
                    <CinverseLogo variant="emblem" className="w-4 h-4" />
                  </span>
                  <span className="flex flex-col text-left leading-tight min-w-0">
                    <span className="text-[10px] font-semibold text-white/85 uppercase tracking-wider">
                      Download
                    </span>
                    <span className="text-[12px] font-extrabold tracking-tight truncate">
                      CINEVERSE
                    </span>
                  </span>
                </span>
                <Download className="w-4 h-4 text-white/90 group-hover:translate-y-0.5 transition-transform shrink-0" />
              </>
            )}
          </button>
        )}

        {/* Admin Panel Quick Entry (Admin Only) */}
        {isAdmin && (
          <button
            type="button"
            onClick={onOpenAdmin}
            title={collapsed ? 'Admin Panel' : undefined}
            aria-label="Admin Panel"
            className={`flex items-center rounded-xl border text-xs font-bold transition-all cursor-pointer ${
              collapsed
                ? 'w-11 h-11 mx-auto justify-center px-0'
                : 'w-full justify-between px-3 py-2'
            } ${
              isLight
                ? 'bg-white hover:bg-[#FAF7FF] border-[#8B5CF6]/25 text-[#1F2430] hover:text-[#6D28D9]'
                : 'bg-[#14111F] hover:bg-[#1C172B] border-[#8B5CF6]/30 text-white/90 hover:text-white'
            }`}
          >
            <span className="flex items-center gap-2.5 min-w-0">
              <ShieldCheck className="w-4 h-4 text-[#8B5CF6] shrink-0" />
              {!collapsed && <span className="truncate">Admin Panel</span>}
            </span>
            {!collapsed && <ChevronRight className="w-3.5 h-3.5 opacity-60 shrink-0" />}
          </button>
        )}

        {/* 3-State Theme Switcher (Dark / Auto / Light) */}
        {collapsed ? (
          <button
            type="button"
            onClick={toggleTheme}
            title={`Theme: ${themePreference.toUpperCase()} (click to switch)`}
            aria-label="Switch color theme"
            className={`w-11 h-11 mx-auto rounded-xl border flex items-center justify-center transition-colors cursor-pointer ${
              isLight
                ? 'bg-white border-[#8B5CF6]/20 text-[#6D28D9] hover:bg-[#F5F0FF]'
                : 'bg-[#14111F] border-[#8B5CF6]/25 text-violet-300 hover:bg-[#1C172B]'
            }`}
          >
            {themePreference === 'auto' ? (
              <Monitor className="w-4 h-4" />
            ) : isLight ? (
              <Sun className="w-4 h-4 text-amber-500" />
            ) : (
              <Moon className="w-4 h-4 text-[#A78BFA]" />
            )}
          </button>
        ) : (
          <div
            role="group"
            aria-label="Color theme mode"
            className={`grid grid-cols-3 gap-1 p-1 rounded-xl border ${
              isLight
                ? 'bg-[#F1ECFE] border-[#8B5CF6]/20'
                : 'bg-[#14111F] border-[#8B5CF6]/25'
            }`}
          >
            {(['light', 'auto', 'dark'] as ThemePreference[]).map((opt) => {
              const selected = themePreference === opt;
              return (
                <button
                  key={opt}
                  type="button"
                  onClick={() => setThemePreference(opt)}
                  className={`py-1.5 rounded-lg text-[11px] font-bold capitalize flex items-center justify-center gap-1 transition-all cursor-pointer ${
                    selected
                      ? 'bg-gradient-to-r from-[#7C3AED] to-[#8B5CF6] text-white shadow-sm'
                      : isLight
                        ? 'text-slate-600 hover:text-slate-900'
                        : 'text-white/65 hover:text-white'
                  }`}
                >
                  {opt === 'light' && <Sun className="w-3 h-3" />}
                  {opt === 'auto' && <Monitor className="w-3 h-3" />}
                  {opt === 'dark' && <Moon className="w-3 h-3" />}
                  <span>{opt}</span>
                </button>
              );
            })}
          </div>
        )}
      </div>
    </aside>
  );
};
