import React, { useEffect } from 'react';
import {
  Bookmark,
  Crown,
  LogIn,
  LogOut,
  Settings,
  ShieldCheck,
  UserCheck,
  X
} from 'lucide-react';
import { useTheme } from '../context/ThemeContext';
import { CineverseMemberCard, MemberCardUser } from './CineverseMemberCard';

interface MemberCardModalProps {
  isOpen: boolean;
  onClose: () => void;
  user: MemberCardUser | null;
  isAdmin: boolean;
  isBasicMember?: boolean;
  watchlistCount: number;
  onOpenProfile: () => void;
  onOpenWatchlist: () => void;
  onOpenMembership?: () => void;
  onOpenAdmin: () => void;
  onSignIn: () => void;
  onSignOut: () => void;
}

/**
 * Member Profile / Membership Details modal opened when clicking the CINEVERSE Member Card.
 * Displays strictly genuine available account details and reuses existing app navigation/auth actions.
 */
export const MemberCardModal: React.FC<MemberCardModalProps> = ({
  isOpen,
  onClose,
  user,
  isAdmin,
  isBasicMember = false,
  watchlistCount,
  onOpenProfile,
  onOpenWatchlist,
  onOpenMembership,
  onOpenAdmin,
  onSignIn,
  onSignOut
}) => {
  const { theme } = useTheme();
  const isLight = theme === 'light';

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label="CINEVERSE Member Details"
      data-testid="cineverse-member-modal"
    >
      {/* Backdrop */}
      <div
        onClick={onClose}
        className={`absolute inset-0 backdrop-blur-md transition-opacity ${
          isLight ? 'bg-slate-900/40' : 'bg-black/72'
        }`}
      />

      {/* Dialog Surface */}
      <div
        className={`relative z-10 w-full max-w-md rounded-3xl border p-5 sm:p-6 shadow-2xl flex flex-col gap-5 max-h-[90vh] overflow-y-auto ${
          isLight
            ? 'bg-gradient-to-b from-white via-[#FAF7FF] to-[#F3EEFE] border-[#8B5CF6]/25 text-[#14121F] shadow-violet-950/20'
            : 'bg-gradient-to-b from-[#130F21] via-[#0E0B18] to-[#090711] border-[#8B5CF6]/35 text-white shadow-black/80'
        }`}
      >
        {/* Top bar */}
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <h2
              className={`text-base sm:text-lg font-extrabold tracking-tight ${
                isLight ? 'text-[#14121F]' : 'text-white'
              }`}
            >
              Member Details
            </h2>
            <p
              className={`text-xs ${
                isLight ? 'text-slate-500' : 'text-[#A6A1B5]'
              }`}
            >
              Your CINEVERSE account identity
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close member details"
            className={`w-9 h-9 rounded-full flex items-center justify-center border transition-colors cursor-pointer shrink-0 ${
              isLight
                ? 'bg-white hover:bg-violet-50 border-[#8B5CF6]/20 text-slate-600 hover:text-slate-900'
                : 'bg-[#1A1528] hover:bg-[#251E38] border-white/10 text-white/75 hover:text-white'
            }`}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Showcase Card */}
        <CineverseMemberCard
          user={user}
          isAdmin={isAdmin}
          isBasicMember={isBasicMember}
          variant="modal"
        />

        {/* Genuine Account Information Only */}
        {user ? (
          <div className="grid grid-cols-2 gap-3">
            <div
              className={`rounded-2xl border p-3.5 flex flex-col gap-1 ${
                isLight
                  ? 'bg-white border-[#8B5CF6]/18'
                  : 'bg-[#151123] border-white/10'
              }`}
            >
              <span
                className={`text-[10px] font-bold uppercase tracking-wider ${
                  isLight ? 'text-slate-500' : 'text-[#9B96AC]'
                }`}
              >
                Account Role
              </span>
              <span
                className={`text-sm font-bold flex items-center gap-1.5 ${
                  isLight ? 'text-[#14121F]' : 'text-white'
                }`}
              >
                {isAdmin ? (
                  <ShieldCheck className="w-4 h-4 text-amber-500 shrink-0" />
                ) : (
                  <UserCheck className="w-4 h-4 text-[#8B5CF6] shrink-0" />
                )}
                <span className="truncate">{isAdmin ? 'Admin' : 'Member'}</span>
              </span>
            </div>

            <div
              className={`rounded-2xl border p-3.5 flex flex-col gap-1 ${
                isLight
                  ? 'bg-white border-[#8B5CF6]/18'
                  : 'bg-[#151123] border-white/10'
              }`}
            >
              <span
                className={`text-[10px] font-bold uppercase tracking-wider ${
                  isLight ? 'text-slate-500' : 'text-[#9B96AC]'
                }`}
              >
                Saved Watchlist
              </span>
              <span
                className={`text-sm font-bold flex items-center gap-1.5 tabular-nums ${
                  isLight ? 'text-[#14121F]' : 'text-white'
                }`}
              >
                <Bookmark className="w-4 h-4 text-[#8B5CF6] shrink-0" />
                <span>{watchlistCount} {watchlistCount === 1 ? 'Title' : 'Titles'}</span>
              </span>
            </div>
          </div>
        ) : null}

        {/* Actions */}
        <div className="flex flex-col gap-2.5">
          {user ? (
            <>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenProfile();
                }}
                className="w-full min-h-[44px] px-4 py-2.5 rounded-xl bg-gradient-to-r from-[#6D28D9] via-[#7C3AED] to-[#9333EA] text-white text-xs sm:text-sm font-bold shadow-[0_8px_20px_-6px_rgba(124,58,237,0.55)] hover:brightness-110 active:scale-[0.99] transition-all flex items-center justify-center gap-2 cursor-pointer"
              >
                <Settings className="w-4 h-4" />
                <span>Open Profile &amp; Settings</span>
              </button>

              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenWatchlist();
                  }}
                  className={`min-h-[42px] px-3 py-2 rounded-xl border text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                    isLight
                      ? 'bg-white hover:bg-violet-50 border-[#8B5CF6]/25 text-[#14121F]'
                      : 'bg-[#171226] hover:bg-[#211A36] border-white/12 text-white'
                  }`}
                >
                  <Bookmark className="w-3.5 h-3.5 text-[#8B5CF6]" />
                  <span>Watchlist</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onSignOut();
                  }}
                  className={`min-h-[42px] px-3 py-2 rounded-xl border text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                    isLight
                      ? 'bg-white hover:bg-violet-50 border-[#8B5CF6]/25 text-[#6D28D9]'
                      : 'bg-[#171226] hover:bg-[#211A36] border-[#8B5CF6]/30 text-[#C4B5FD]'
                  }`}
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>Sign Out</span>
                </button>
              </div>

              {onOpenMembership && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenMembership();
                  }}
                  className={`w-full min-h-[42px] px-4 py-2 rounded-xl border text-xs font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer ${
                    isLight
                      ? 'bg-[#F5F2FF] hover:bg-[#EDE9FE] border-[#7C3AED]/25 text-[#5B21B6]'
                      : 'bg-[#171226] hover:bg-[#211A36] border-[#8B5CF6]/35 text-[#C4B5FD]'
                  }`}
                >
                  <Crown className="w-4 h-4" />
                  <span>CINEVERSE PREMIUM ACCESS</span>
                </button>
              )}

              {isAdmin && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenAdmin();
                  }}
                  className={`w-full min-h-[42px] px-4 py-2 rounded-xl border text-xs font-bold flex items-center justify-center gap-2 transition-colors cursor-pointer ${
                    isLight
                      ? 'bg-amber-50 hover:bg-amber-100 border-amber-300 text-amber-900'
                      : 'bg-[#1B1624] hover:bg-[#251E32] border-amber-400/35 text-amber-300'
                  }`}
                >
                  <ShieldCheck className="w-4 h-4 text-[#8B5CF6]" />
                  <span>Open Admin Panel</span>
                </button>
              )}
            </>
          ) : (
            <>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onSignIn();
                }}
                className="w-full min-h-[44px] px-4 py-2.5 rounded-xl bg-gradient-to-r from-[#6D28D9] via-[#7C3AED] to-[#9333EA] text-white text-xs sm:text-sm font-bold shadow-[0_8px_20px_-6px_rgba(124,58,237,0.55)] hover:brightness-110 active:scale-[0.99] transition-all flex items-center justify-center gap-2 cursor-pointer"
              >
                <LogIn className="w-4 h-4" />
                <span>Sign In to CINEVERSE</span>
              </button>

              {onOpenMembership && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenMembership();
                  }}
                  className={`w-full min-h-[42px] px-4 py-2 rounded-xl border text-xs font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer ${
                    isLight
                      ? 'bg-white hover:bg-[#F5F2FF] border-[#7C3AED]/25 text-[#5B21B6]'
                      : 'bg-[#171226] hover:bg-[#211A36] border-[#8B5CF6]/35 text-[#C4B5FD]'
                  }`}
                >
                  <Crown className="w-4 h-4" />
                  <span>CINEVERSE PREMIUM ACCESS</span>
                </button>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
};
