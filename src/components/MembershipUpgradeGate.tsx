import React from 'react';
import { ArrowLeft, Check, Crown, Lock, Sparkles } from 'lucide-react';
import { useTheme } from '../context/ThemeContext';

interface MembershipUpgradeGateProps {
  title: string;
  description?: string;
  isExpired?: boolean;
  requiredPlanNames?: string[];
  variant?: 'section' | 'card';
  onSubscribe: () => void;
  onBack?: () => void;
  backLabel?: string;
}

const BASIC_UPGRADE_BENEFITS: ReadonlyArray<string> = [
  'Access to all Premium-exclusive website sections',
  'Extended personal watchlist limit',
  'Exclusive CINEVERSE PREMIUM member badge',
  'Early access to selected new website features'
];

export const MembershipUpgradeGate: React.FC<MembershipUpgradeGateProps> = ({
  title,
  description,
  isExpired = false,
  requiredPlanNames,
  variant = 'section',
  onSubscribe,
  onBack,
  backLabel = 'Back to Browsing'
}) => {
  const { theme } = useTheme();
  const isLight = theme === 'light';
  const planTags = (requiredPlanNames || []).filter(Boolean);

  if (variant === 'card') {
    return (
      <div
        data-testid="membership-upgrade-gate-card"
        className={`rounded-2xl border p-5 flex flex-col gap-4 backdrop-blur-xl ${
          isLight
            ? 'bg-gradient-to-br from-white via-[#FAF7FF] to-[#F3EEFE] border-[#7C3AED]/30 text-[#12101D] shadow-[0_12px_32px_-16px_rgba(124,58,237,0.22)]'
            : 'bg-gradient-to-br from-[#171128]/95 via-[#110D1E]/95 to-[#0C0915]/95 border-[#8B5CF6]/40 text-white shadow-[0_14px_38px_-16px_rgba(124,58,237,0.3)]'
        }`}
      >
        <div className="flex items-start gap-3">
          <div
            className={`w-10 h-10 rounded-xl border flex items-center justify-center shrink-0 ${
              isLight
                ? 'bg-[#EDE9FE] border-[#7C3AED]/25 text-[#6D28D9]'
                : 'bg-[#7C3AED]/20 border-[#A78BFA]/35 text-[#C4B5FD]'
            }`}
          >
            <Lock className="w-4 h-4" />
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2 flex-wrap">
              <h3 className="text-sm sm:text-base font-extrabold tracking-tight">{title}</h3>
              <span
                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                  isLight
                    ? 'bg-[#7C3AED]/10 border-[#7C3AED]/25 text-[#6D28D9]'
                    : 'bg-[#7C3AED]/25 border-[#A78BFA]/35 text-[#DDD6FE]'
                }`}
              >
                <Crown className="w-2.5 h-2.5" />
                <span>{planTags.length === 1 ? planTags[0] : 'PREMIUM'}</span>
              </span>
            </div>
            <p className={`text-xs sm:text-sm mt-1 leading-relaxed ${isLight ? 'text-slate-600' : 'text-[#B8B4BC]'}`}>
              {description ||
                (isExpired
                  ? 'Your CINEVERSE PREMIUM membership has expired. Renew to unlock this feature again.'
                  : 'This feature requires an active CINEVERSE Premium membership.')}
            </p>
            {planTags.length > 1 && (
              <div className="flex flex-wrap gap-1.5 mt-2">
                {planTags.map((planName) => (
                  <span
                    key={planName}
                    className={`px-2 py-0.5 rounded-md text-[10px] font-bold border ${
                      isLight
                        ? 'bg-[#F3EEFE] border-[#7C3AED]/25 text-[#5B21B6]'
                        : 'bg-[#7C3AED]/15 border-[#8B5CF6]/35 text-[#DDD6FE]'
                    }`}
                  >
                    {planName}
                  </span>
                ))}
              </div>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={onSubscribe}
            className="min-h-[40px] px-4 py-2 rounded-xl bg-gradient-to-r from-[#6D28D9] via-[#7C3AED] to-[#9333EA] hover:brightness-110 text-white text-xs font-bold shadow-[0_8px_20px_-8px_rgba(124,58,237,0.65)] transition-all cursor-pointer inline-flex items-center gap-1.5"
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>Subscribe Now</span>
          </button>
          {onBack && (
            <button
              type="button"
              onClick={onBack}
              className={`min-h-[40px] px-4 py-2 rounded-xl border text-xs font-semibold transition-colors cursor-pointer inline-flex items-center gap-1.5 ${
                isLight
                  ? 'bg-white hover:bg-[#F5F2FF] border-slate-200 text-slate-700'
                  : 'bg-[#181326] hover:bg-[#231B36] border-white/12 text-[#E4E0EE]'
              }`}
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>{backLabel}</span>
            </button>
          )}
        </div>
      </div>
    );
  }

  return (
    <div
      data-testid="membership-upgrade-gate"
      className="max-w-2xl mx-auto px-4 sm:px-6 py-10 sm:py-16 w-full"
    >
      <div
        className={`relative overflow-hidden rounded-3xl border p-6 sm:p-10 flex flex-col items-center text-center gap-6 backdrop-blur-xl ${
          isLight
            ? 'bg-gradient-to-b from-white via-[#FAF7FF] to-[#F3EEFE] border-[#7C3AED]/30 text-[#12101D] shadow-[0_24px_60px_-24px_rgba(124,58,237,0.28)]'
            : 'bg-gradient-to-b from-[#171128]/95 via-[#110D1E]/95 to-[#0B0814]/95 border-[#8B5CF6]/45 text-white shadow-[0_26px_70px_-22px_rgba(124,58,237,0.38)]'
        }`}
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-24 -right-24 w-64 h-64 rounded-full blur-3xl opacity-30"
          style={{
            background: isLight
              ? 'radial-gradient(circle, rgba(124,58,237,0.35), transparent 70%)'
              : 'radial-gradient(circle, rgba(139,92,246,0.55), transparent 70%)'
          }}
        />

        <div
          className={`relative z-10 w-16 h-16 rounded-2xl border flex items-center justify-center ${
            isLight
              ? 'bg-[#EDE9FE] border-[#7C3AED]/30 text-[#6D28D9] shadow-sm'
              : 'bg-[#7C3AED]/20 border-[#A78BFA]/40 text-[#C4B5FD] shadow-[0_10px_28px_-8px_rgba(139,92,246,0.65)]'
          }`}
        >
          <Lock className="w-7 h-7" />
        </div>

        <div className="relative z-10 flex flex-col gap-2 max-w-lg">
          <div className="inline-flex items-center justify-center gap-1.5 mx-auto px-3 py-1 rounded-full border text-[11px] font-bold tracking-wide bg-gradient-to-r from-[#6D28D9]/15 to-[#9333EA]/15 border-[#7C3AED]/35 text-[#6D28D9] dark:text-[#DDD6FE]">
            <Crown className="w-3.5 h-3.5" />
            <span>{isExpired ? 'Membership Expired' : 'CINEVERSE PREMIUM Exclusive'}</span>
          </div>

          <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-balance">
            {title}
          </h2>

          <p className={`text-sm sm:text-base leading-relaxed ${isLight ? 'text-slate-600' : 'text-[#C4BFD0]'}`}>
            {description ||
              (isExpired
                ? 'Your previous CINEVERSE PREMIUM membership has expired. Renew your plan to regain access to this exclusive section. All of your saved watchlist data remains safe.'
                : 'This section is reserved for CINEVERSE PREMIUM members. Upgrade to unlock exclusive sections, extended watchlist capacity, and early access features.')}
          </p>

          {planTags.length > 0 && (
            <div className="flex flex-wrap items-center justify-center gap-1.5 pt-1">
              <span className={`text-[11px] font-semibold ${isLight ? 'text-slate-500' : 'text-[#9B96AC]'}`}>
                Eligible Plans:
              </span>
              {planTags.map((planName) => (
                <span
                  key={planName}
                  className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${
                    isLight
                      ? 'bg-[#F3EEFE] border-[#7C3AED]/25 text-[#5B21B6]'
                      : 'bg-[#7C3AED]/20 border-[#8B5CF6]/40 text-[#DDD6FE]'
                  }`}
                >
                  {planName}
                </span>
              ))}
            </div>
          )}
        </div>

        <ul className="relative z-10 w-full max-w-md flex flex-col gap-2.5 text-left pt-1">
          {BASIC_UPGRADE_BENEFITS.map((benefit) => (
            <li
              key={benefit}
              className={`flex items-center gap-3 text-sm rounded-xl px-3.5 py-2.5 border ${
                isLight
                  ? 'bg-white/80 border-[#7C3AED]/15 text-slate-800'
                  : 'bg-white/[0.04] border-white/10 text-white/95'
              }`}
            >
              <Check className={`w-4 h-4 shrink-0 ${isLight ? 'text-[#7C3AED]' : 'text-[#A78BFA]'}`} />
              <span>{benefit}</span>
            </li>
          ))}
        </ul>

        <div className="relative z-10 flex flex-col sm:flex-row items-stretch sm:items-center gap-3 w-full max-w-md pt-1">
          <button
            type="button"
            data-testid="upgrade-gate-subscribe-btn"
            onClick={onSubscribe}
            className="flex-1 min-h-[46px] px-5 py-3 rounded-xl bg-gradient-to-r from-[#6D28D9] via-[#7C3AED] to-[#9333EA] hover:brightness-110 active:scale-[0.99] text-white text-sm font-bold shadow-[0_10px_24px_-8px_rgba(124,58,237,0.65)] transition-all cursor-pointer"
          >
            Subscribe Now
          </button>

          {onBack && (
            <button
              type="button"
              data-testid="upgrade-gate-back-btn"
              onClick={onBack}
              className={`flex-1 min-h-[46px] px-5 py-3 rounded-xl border text-sm font-semibold transition-colors cursor-pointer inline-flex items-center justify-center gap-2 ${
                isLight
                  ? 'bg-white hover:bg-[#F5F2FF] border-slate-200 text-[#12101D]'
                  : 'bg-[#181326] hover:bg-[#231B36] border-white/12 text-white'
              }`}
            >
              <ArrowLeft className="w-4 h-4" />
              <span>{backLabel}</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
