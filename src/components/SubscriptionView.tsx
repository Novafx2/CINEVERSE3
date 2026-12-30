import React, { useMemo } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Bell,
  Calendar,
  Check,
  CheckCircle2,
  Clock,
  Crown,
  Download,
  Info,
  Lock,
  LogIn,
  Moon,
  ShieldAlert,
  ShieldCheck,
  ShoppingCart,
  Sun,
  Tv,
  XCircle
} from 'lucide-react';
import { useTheme } from '../context/ThemeContext';
import { useAuth } from '../context/AuthContext';
import { useMembership } from '../context/MembershipContext';
import {
  DEFAULT_PREMIUM_PLAN_NAME,
  formatMembershipDate,
  formatPlanPrice
} from '../utils/membershipPermissions';
import { CinverseLogo } from './CinverseLogo';

interface SubscriptionViewProps {
  onBackHome: () => void;
  onNavigatePath?: (path: string) => void;
}

/** 3D Metallic Gold Crown with center purple gem & glowing purple orbital ring (scoped to Subscription section). */
const PremiumGoldCrown: React.FC<{ isLight: boolean; idPrefix: string }> = ({
  isLight,
  idPrefix
}) => {
  const goldMain = `${idPrefix}-gold-main`;
  const goldLeft = `${idPrefix}-gold-left`;
  const goldRight = `${idPrefix}-gold-right`;
  const goldBand = `${idPrefix}-gold-band`;
  const goldInner = `${idPrefix}-gold-inner`;
  const gemGrad = `${idPrefix}-gem`;
  const ringGrad = `${idPrefix}-ring`;

  return (
    <div className="relative w-32 h-28 sm:w-36 sm:h-32 flex items-center justify-center select-none">
      <div
        aria-hidden="true"
        className={`absolute inset-x-3 bottom-2 h-8 rounded-full blur-xl ${
          isLight ? 'bg-[#A855F7]/30' : 'bg-[#9333EA]/55'
        }`}
      />
      <div
        aria-hidden="true"
        className={`absolute inset-x-6 top-4 bottom-8 rounded-full blur-2xl ${
          isLight ? 'bg-amber-400/20' : 'bg-amber-400/25'
        }`}
      />
      <svg
        viewBox="0 0 180 148"
        className={`relative w-full h-full ${
          isLight
            ? 'drop-shadow-[0_12px_20px_rgba(109,40,217,0.22)]'
            : 'drop-shadow-[0_14px_24px_rgba(124,58,237,0.45)]'
        }`}
        aria-hidden="true"
      >
        <defs>
          <linearGradient id={goldMain} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#FFF5B8" />
            <stop offset="32%" stopColor="#FBBF24" />
            <stop offset="72%" stopColor="#D97706" />
            <stop offset="100%" stopColor="#92400E" />
          </linearGradient>
          <linearGradient id={goldLeft} x1="0" y1="0" x2="1" y2="0.8">
            <stop offset="0%" stopColor="#FDE68A" />
            <stop offset="48%" stopColor="#F59E0B" />
            <stop offset="100%" stopColor="#B45309" />
          </linearGradient>
          <linearGradient id={goldRight} x1="0" y1="0" x2="1" y2="0.8">
            <stop offset="0%" stopColor="#FBBF24" />
            <stop offset="55%" stopColor="#D97706" />
            <stop offset="100%" stopColor="#78350F" />
          </linearGradient>
          <linearGradient id={goldBand} x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="#92400E" />
            <stop offset="18%" stopColor="#F59E0B" />
            <stop offset="42%" stopColor="#FEF08A" />
            <stop offset="68%" stopColor="#F59E0B" />
            <stop offset="100%" stopColor="#78350F" />
          </linearGradient>
          <linearGradient id={goldInner} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#78350F" />
            <stop offset="100%" stopColor="#451A03" />
          </linearGradient>
          <linearGradient id={gemGrad} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#E9D5FF" />
            <stop offset="42%" stopColor="#9333EA" />
            <stop offset="100%" stopColor="#4C1D95" />
          </linearGradient>
          <linearGradient id={ringGrad} x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="#7C3AED" stopOpacity="0.45" />
            <stop offset="30%" stopColor="#C084FC" stopOpacity="0.95" />
            <stop offset="50%" stopColor="#F3E8FF" stopOpacity="1" />
            <stop offset="70%" stopColor="#A855F7" stopOpacity="0.95" />
            <stop offset="100%" stopColor="#7C3AED" stopOpacity="0.45" />
          </linearGradient>
        </defs>

        {/* Glowing Purple Orbital Base Ring (behind bottom lip) */}
        <ellipse
          cx="90"
          cy="122"
          rx="66"
          ry="11"
          fill="none"
          stroke={`url(#${ringGrad})`}
          strokeWidth="4.5"
        />
        <ellipse
          cx="90"
          cy="122"
          rx="66"
          ry="11"
          fill="none"
          stroke="#C084FC"
          strokeOpacity={isLight ? '0.35' : '0.55'}
          strokeWidth="1.2"
        />

        {/* Inner Dark Crown Cavity */}
        <path
          d="M42 98 L40 60 L66 78 L90 48 L114 78 L140 60 L138 98 Z"
          fill={`url(#${goldInner})`}
        />

        {/* Back Secondary Spires */}
        <path d="M56 76 L62 42 L79 66 Z" fill="#B45309" stroke="#FDE68A" strokeOpacity="0.35" strokeWidth="1" />
        <path d="M124 76 L118 42 L101 66 Z" fill="#92400E" stroke="#FDE68A" strokeOpacity="0.28" strokeWidth="1" />
        <circle cx="62" cy="40" r="4.5" fill="#FCD34D" />
        <circle cx="118" cy="40" r="4.5" fill="#F59E0B" />

        {/* Left Main Wing */}
        <path
          d="M42 98 L28 45 L68 74 L90 28 L90 98 Z"
          fill={`url(#${goldLeft})`}
          stroke="#FEF08A"
          strokeOpacity="0.45"
          strokeWidth="1.2"
          strokeLinejoin="round"
        />
        {/* Right Main Wing */}
        <path
          d="M90 28 L112 74 L152 45 L138 98 L90 98 Z"
          fill={`url(#${goldRight})`}
          stroke="#FDE68A"
          strokeOpacity="0.3"
          strokeWidth="1.2"
          strokeLinejoin="round"
        />
        {/* Center Ridge Highlight */}
        <path
          d="M90 28 L72 74 L90 96 L108 74 Z"
          fill={`url(#${goldMain})`}
          opacity="0.92"
        />
        <line x1="90" y1="28" x2="90" y2="96" stroke="#FFFBEB" strokeOpacity="0.65" strokeWidth="1.4" />

        {/* Crown Rim Band */}
        <path
          d="M40 97 Q90 107 140 97 L137 110 Q90 120 43 110 Z"
          fill={`url(#${goldBand})`}
          stroke="#FEF08A"
          strokeOpacity="0.45"
          strokeWidth="1.2"
        />
        <path
          d="M42 103 Q90 112 138 103"
          fill="none"
          stroke="#FFFBEB"
          strokeOpacity="0.4"
          strokeWidth="1.4"
        />

        {/* Spire Tips */}
        <circle cx="27" cy="42" r="5.5" fill="#FDE68A" />
        <circle cx="25.5" cy="40.5" r="2" fill="#FFFFFF" opacity="0.85" />
        <circle cx="90" cy="24" r="6.8" fill="#FEF08A" />
        <circle cx="88" cy="22" r="2.5" fill="#FFFFFF" opacity="0.9" />
        <circle cx="153" cy="42" r="5.5" fill="#FBBF24" />
        <circle cx="151.5" cy="40.5" r="2" fill="#FEF9C3" opacity="0.8" />

        {/* Faceted Purple Diamond Gem in Gold Bezel */}
        <path
          d="M90 54 L105 73 L90 92 L75 73 Z"
          fill="#78350F"
          stroke="#FDE68A"
          strokeWidth="2.2"
          strokeLinejoin="round"
        />
        <path d="M90 58 L101.5 73 L90 88 L78.5 73 Z" fill={`url(#${gemGrad})`} />
        <path d="M90 58 L101.5 73 L90 73 Z" fill="#C084FC" opacity="0.65" />
        <path d="M90 58 L78.5 73 L90 73 Z" fill="#F3E8FF" opacity="0.6" />
        <path d="M90 73 L101.5 73 L90 88 Z" fill="#4C1D95" opacity="0.6" />
        <path d="M85 65 L89 62 L87 69 Z" fill="#FFFFFF" opacity="0.7" />
      </svg>
    </div>
  );
};

/** Supplied bold download-arrow-into-tray vector (scoped to Subscription section). */
const SuppliedDownloadIconBadge: React.FC<{ isLight: boolean }> = ({ isLight }) => (
  <span
    className={`w-11 h-11 rounded-full flex items-center justify-center shrink-0 ${
      isLight
        ? 'bg-[#E9DFFF] text-[#6D28D9] shadow-[0_4px_12px_rgba(124,58,237,0.16)]'
        : 'bg-gradient-to-b from-[#9333EA] to-[#6D28D9] text-white shadow-[0_0_16px_rgba(147,51,234,0.5)]'
    }`}
    aria-hidden="true"
  >
    <svg viewBox="0 0 28 28" className="w-6 h-6" fill="none">
      <path
        d="M14 5.5v10.5m0 0-4.2-4.2M14 16l4.2-4.2"
        stroke="currentColor"
        strokeWidth="3.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M6.5 19.5v1.6A1.9 1.9 0 0 0 8.4 23h11.2a1.9 1.9 0 0 0 1.9-1.9v-1.6"
        stroke="currentColor"
        strokeWidth="3"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  </span>
);

/** Exact red circular 18+ logo supplied in the reference image (scoped to Subscription section). */
const RedCircular18PlusLogo: React.FC<{ isLight: boolean }> = ({ isLight }) => (
  <span
    className={`w-11 h-11 rounded-full flex items-center justify-center shrink-0 ${
      isLight
        ? 'bg-[#EDE5FF]/70'
        : 'bg-white/[0.08] ring-1 ring-white/15 shadow-[0_0_14px_rgba(220,38,38,0.28)]'
    }`}
    aria-hidden="true"
  >
    <svg viewBox="0 0 44 44" className="w-9 h-9">
      <circle cx="22" cy="22" r="18.2" fill="#FFFFFF" stroke="#DC2626" strokeWidth="4.2" />
      <text
        x="22.3"
        y="27.2"
        textAnchor="middle"
        fontSize="15.2"
        fontWeight="900"
        fontFamily="system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif"
        fill="#C8102E"
        letterSpacing="-0.7"
      >
        18+
      </text>
    </svg>
  </span>
);

/** Green circular checkmark badge required for all membership benefit checkmarks. */
const GreenCheckBadge: React.FC<{ isLight: boolean; size?: 'lg' | 'sm' }> = ({
  isLight,
  size = 'lg'
}) => (
  <span
    className={`cv-keep-white rounded-full bg-gradient-to-b from-[#22C55E] to-[#15803D] text-white flex items-center justify-center shrink-0 ${
      size === 'lg' ? 'w-11 h-11' : 'w-6 h-6'
    } ${
      isLight
        ? 'shadow-[0_4px_12px_rgba(22,163,74,0.28)]'
        : 'shadow-[0_0_16px_rgba(34,197,94,0.45)]'
    }`}
    aria-hidden="true"
  >
    <Check className={size === 'lg' ? 'w-6 h-6 stroke-[3.2]' : 'w-3.5 h-3.5 stroke-[3.2]'} />
  </span>
);

/** Purple shield with crown badge matching row 4 of the reference card. */
const MemberShieldCrownBadge: React.FC<{ isLight: boolean }> = ({ isLight }) => (
  <span
    className={`w-11 h-11 rounded-full flex items-center justify-center shrink-0 ${
      isLight
        ? 'bg-[#E9DFFF] text-[#7C3AED]'
        : 'bg-[#5B21B6]/45 ring-1 ring-[#A855F7]/40 text-[#C084FC] shadow-[0_0_16px_rgba(124,58,237,0.38)]'
    }`}
    aria-hidden="true"
  >
    <svg viewBox="0 0 32 32" className="w-6.5 h-6.5" fill="none">
      <path
        d="M16 3.5L6.5 7.4v7.7c0 6.2 4 11.4 9.5 13.4 5.5-2 9.5-7.2 9.5-13.4V7.4L16 3.5Z"
        fill={isLight ? '#7C3AED' : '#9333EA'}
        stroke={isLight ? '#6D28D9' : '#D8B4FE'}
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
      <path
        d="M11.2 19.2 10.4 13l3.1 2.4L16 11.6l2.5 3.8 3.1-2.4-.8 6.2H11.2Z"
        fill="#FFFFFF"
      />
    </svg>
  </span>
);

function splitPriceParts(price: number | null, currency: string): { code: string; amount: string } {
  if (price === null || !Number.isFinite(price)) {
    return { code: '', amount: 'Coming Soon' };
  }
  const amount = Number.isInteger(price) ? String(price) : price.toFixed(2);
  return { code: currency.toUpperCase(), amount };
}

function splitPlanBrandHeading(name: string): { top: string; accent: string } {
  const cleaned = name.trim().replace(/\s+/g, ' ');
  const upper = cleaned.toUpperCase();
  if (upper === 'CINEVERSE PREMIUM ACCESS' || upper === 'CINEVERSE PREMIUM') {
    return { top: 'CINEVERSE', accent: 'PREMIUM' };
  }
  const words = cleaned.split(' ');
  if (words.length >= 2) {
    return { top: words[0].toUpperCase(), accent: words.slice(1).join(' ').toUpperCase() };
  }
  return { top: upper, accent: '' };
}

export const SubscriptionView: React.FC<SubscriptionViewProps> = ({
  onBackHome,
  onNavigatePath
}) => {
  const { theme, toggleTheme } = useTheme();
  const isLight = theme === 'light';
  const { user, isAdmin, openAuthModal } = useAuth();
  const {
    membership,
    plans,
    activePlan,
    paymentRequests,
    userNotifications,
    unreadUserNotificationsCount,
    markNotificationRead,
    isUniversalPremium,
    isExpired,
    openPremiumModal
  } = useMembership();

  const configuredPlans = useMemo(
    () => (plans.length > 0 ? plans : activePlan ? [activePlan] : []),
    [plans, activePlan]
  );

  const primaryPlan = activePlan || configuredPlans[0];
  const durationDays = primaryPlan?.durationDays || 30;
  const isRevoked = membership.status === 'revoked';
  const hasActivePremium =
    isAdmin || (isUniversalPremium && membership.hasDownloadAccess && membership.hasAfterDarkAccess);

  const pendingRequest = useMemo(
    () => paymentRequests.find((r) => r.status === 'pending_verification') || null,
    [paymentRequests]
  );

  const approvedAwaitingGrant = useMemo(
    () => paymentRequests.find((r) => r.status === 'approved' && r.accessGranted !== true) || null,
    [paymentRequests]
  );

  const accountStatusLabel = useMemo(() => {
    if (!user) return 'Guest';
    if (isAdmin) return 'Admin (Full Access)';
    if (hasActivePremium) return 'ACTIVE';
    if (isRevoked) return 'REVOKED';
    if (isExpired) return 'EXPIRED';
    if (approvedAwaitingGrant) return 'APPROVED · AWAITING ACCESS';
    if (pendingRequest) return 'PENDING REVIEW';
    return 'FREE';
  }, [user, isAdmin, hasActivePremium, isRevoked, isExpired, approvedAwaitingGrant, pendingRequest]);

  return (
    <div
      data-testid="subscription-upgrade-page"
      className={`min-h-screen pb-24 md:pb-16 transition-colors ${
        isLight ? 'bg-[#F8F5FF] text-[#141024]' : 'bg-[#07050D] text-white'
      }`}
    >
      <div className="max-w-5xl mx-auto px-4 sm:px-6 py-6 sm:py-10 flex flex-col gap-6 sm:gap-7">
        {/* Top Bar */}
        <div className="flex items-center justify-between gap-3 flex-wrap">
          <button
            type="button"
            onClick={onBackHome}
            className={`min-h-[40px] px-4 py-2 rounded-xl border text-xs font-bold flex items-center gap-2 cursor-pointer transition-colors ${
              isLight
                ? 'bg-white border-violet-200 text-[#3B0764] hover:bg-violet-50'
                : 'bg-[#140E26] border-[#8B5CF6]/30 text-white hover:bg-[#1E1535]'
            }`}
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Back to Streaming</span>
          </button>

          <div className="flex items-center gap-2">
            <span
              className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full border text-[11px] font-bold ${
                hasActivePremium
                  ? isLight
                    ? 'bg-violet-100 border-violet-300 text-[#5B21B6]'
                    : 'bg-[#7C3AED]/25 border-[#A855F7]/50 text-[#EDE9FE]'
                  : isRevoked || isExpired
                    ? 'bg-rose-500/15 border-rose-400/40 text-rose-500'
                    : approvedAwaitingGrant
                      ? isLight
                        ? 'bg-violet-100 border-violet-300 text-[#5B21B6]'
                        : 'bg-[#7C3AED]/20 border-[#A855F7]/45 text-[#DDD6FE]'
                      : pendingRequest
                        ? isLight
                          ? 'bg-violet-50 border-violet-300 text-[#6D28D9]'
                          : 'bg-amber-500/15 border-amber-400/40 text-amber-300'
                        : isLight
                          ? 'bg-violet-100 border-violet-300 text-[#5B21B6]'
                          : 'bg-[#7C3AED]/20 border-[#8B5CF6]/40 text-[#DDD6FE]'
              }`}
            >
              <Crown className={`w-3.5 h-3.5 ${isLight ? 'text-amber-500' : 'text-amber-400'}`} />
              <span>Status: {accountStatusLabel}</span>
            </span>

            <button
              type="button"
              onClick={toggleTheme}
              aria-label={isLight ? 'Switch to Dark Mode' : 'Switch to Light Mode'}
              className={`w-9 h-9 rounded-full border flex items-center justify-center cursor-pointer transition-colors ${
                isLight
                  ? 'bg-white border-violet-200 text-[#6D28D9] hover:bg-violet-50'
                  : 'bg-[#140E26] border-[#8B5CF6]/35 text-[#C084FC] hover:bg-[#1E1535]'
              }`}
            >
              {isLight ? <Moon className="w-4 h-4" /> : <Sun className="w-4 h-4" />}
            </button>
          </div>
        </div>

        {/* Centered CINEVERSE PREMIUM Subscription Section */}
        <section
          aria-label="CINEVERSE PREMIUM Subscription"
          className={`relative overflow-hidden rounded-[28px] border px-4 py-7 sm:px-8 sm:py-9 transition-colors ${
            isLight
              ? 'bg-gradient-to-b from-[#FFFFFF] via-[#F7F2FF] to-[#EFE8FF] border-[#8B5CF6]/35 shadow-[0_24px_70px_-20px_rgba(109,40,217,0.22)]'
              : 'bg-gradient-to-b from-[#160D2B] via-[#0E071D] to-[#080412] border-[#8B5CF6]/35 shadow-[0_26px_80px_-18px_rgba(124,58,237,0.38),inset_0_1px_0_rgba(255,255,255,0.08)]'
          }`}
        >
          {/* Ambient Purple Radial Glow */}
          <div
            aria-hidden="true"
            className={`pointer-events-none absolute -top-24 left-1/2 -translate-x-1/2 w-[560px] h-[260px] rounded-full blur-3xl ${
              isLight ? 'bg-[#A855F7]/20' : 'bg-[#7C3AED]/32'
            }`}
          />

          {/* Decorative Film-Strip Arcs */}
          <svg
            aria-hidden="true"
            viewBox="0 0 220 120"
            className={`pointer-events-none absolute -top-2 -left-8 w-52 h-32 rotate-[-22deg] ${
              isLight ? 'text-[#7C3AED]/[0.09]' : 'text-[#A855F7]/[0.12]'
            }`}
            fill="none"
          >
            <rect x="6" y="14" width="208" height="92" rx="6" stroke="currentColor" strokeWidth="3" />
            <line x1="6" y1="30" x2="214" y2="30" stroke="currentColor" strokeWidth="2" />
            <line x1="6" y1="90" x2="214" y2="90" stroke="currentColor" strokeWidth="2" />
            {[20, 50, 80, 110, 140, 170].map((x) => (
              <React.Fragment key={x}>
                <rect x={x} y="19" width="14" height="7" rx="1.5" fill="currentColor" />
                <rect x={x} y="94" width="14" height="7" rx="1.5" fill="currentColor" />
              </React.Fragment>
            ))}
          </svg>
          <svg
            aria-hidden="true"
            viewBox="0 0 220 120"
            className={`pointer-events-none absolute -bottom-3 -right-8 w-52 h-32 rotate-[-22deg] ${
              isLight ? 'text-[#7C3AED]/[0.09]' : 'text-[#A855F7]/[0.12]'
            }`}
            fill="none"
          >
            <rect x="6" y="14" width="208" height="92" rx="6" stroke="currentColor" strokeWidth="3" />
            <line x1="6" y1="30" x2="214" y2="30" stroke="currentColor" strokeWidth="2" />
            <line x1="6" y1="90" x2="214" y2="90" stroke="currentColor" strokeWidth="2" />
            {[20, 50, 80, 110, 140, 170].map((x) => (
              <React.Fragment key={x}>
                <rect x={x} y="19" width="14" height="7" rx="1.5" fill="currentColor" />
                <rect x={x} y="94" width="14" height="7" rx="1.5" fill="currentColor" />
              </React.Fragment>
            ))}
          </svg>

          <div className="relative z-10 flex flex-col items-center text-center gap-5 sm:gap-6">
            {/* Compact Brand & Heading */}
            <div className="flex flex-col items-center gap-2 max-w-xl">
              <CinverseLogo variant="auto" className="h-6 sm:h-7 w-auto" />
              <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-balance mt-1">
                Upgrade Your{' '}
                <span className={isLight ? 'text-[#7C3AED]' : 'text-[#A855F7]'}>
                  Subscription
                </span>
              </h1>
              <p className={`text-xs sm:text-sm ${isLight ? 'text-slate-600' : 'text-[#CEC6E2]'}`}>
                Unlock Premium Features and Enjoy the Best of CINEVERSE
              </p>
            </div>

            {/* Active Premium Notice */}
            {hasActivePremium && !isAdmin && (
              <div
                className={`w-full max-w-3xl rounded-2xl border p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-left ${
                  isLight
                    ? 'bg-violet-50 border-violet-300 text-[#4C1D95]'
                    : 'bg-[#7C3AED]/18 border-[#A855F7]/45 text-[#EDE9FE]'
                }`}
              >
                <div className="flex items-center gap-2.5 text-xs sm:text-sm font-extrabold">
                  <CheckCircle2 className={`w-5 h-5 shrink-0 ${isLight ? 'text-[#16A34A]' : 'text-[#22C55E]'}`} />
                  <span>
                    Premium Access Active
                    {membership.expiresAt
                      ? ` · Valid until ${formatMembershipDate(membership.expiresAt)}`
                      : ''}
                  </span>
                </div>
                {onNavigatePath && (
                  <button
                    type="button"
                    onClick={() => onNavigatePath('/after-dark')}
                    className={`min-h-[36px] px-4 py-1.5 rounded-xl border text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer shrink-0 ${
                      isLight
                        ? 'bg-white border-violet-300 text-[#5B21B6] hover:bg-violet-100'
                        : 'bg-[#0F0A1D]/70 border-[#A855F7]/40 text-[#EDE9FE] hover:bg-[#1E1535]'
                    }`}
                  >
                    <ShieldAlert className="w-3.5 h-3.5 text-rose-500" />
                    <span>Open AFTER DARK 18+</span>
                  </button>
                )}
              </div>
            )}

            {/* Required Purple Payment Verified / Awaiting Give Access Notice */}
            {approvedAwaitingGrant && !hasActivePremium && (
              <div
                data-testid="awaiting-give-access-notice"
                className={`w-full max-w-3xl rounded-2xl border px-4 py-3.5 text-left flex items-start gap-3 ${
                  isLight
                    ? 'bg-[#F3ECFF] border-[#8B5CF6]/45 text-[#4C1D95]'
                    : 'bg-[#2A1854]/65 border-[#A855F7]/45 text-[#EDE9FE]'
                }`}
              >
                <Info
                  className={`w-5 h-5 shrink-0 mt-0.5 ${
                    isLight ? 'text-[#7C3AED]' : 'text-[#C084FC]'
                  }`}
                />
                <span className="text-xs sm:text-[13px] font-semibold leading-relaxed">
                  Payment verified and approved. Waiting for Administrator to complete Give Access activation.
                </span>
              </div>
            )}

            {/* Horizontal Desktop / Stacked Mobile CINEVERSE PREMIUM Membership Card */}
            <div className="w-full flex flex-col gap-5">
              {configuredPlans.map((plan) => {
                const planTitle = plan.name || DEFAULT_PREMIUM_PLAN_NAME;
                const brandHeading = splitPlanBrandHeading(planTitle);
                const planDays = plan.durationDays || durationDays || 30;
                const priceParts = splitPriceParts(plan.price ?? 1500, plan.currency ?? 'PKR');
                const planOpen =
                  Boolean(plan.enabled) &&
                  !plan.archived &&
                  plan.availability === 'available' &&
                  (plan.price ?? 0) > 0;

                const configuredBenefits =
                  plan.benefits && plan.benefits.length > 0 ? plan.benefits : [];

                const extraCustomBenefits = configuredBenefits.filter((item) => {
                  const lower = item.toLowerCase();
                  return !(
                    lower.includes('download') ||
                    lower.includes('18+') ||
                    lower.includes('after dark') ||
                    lower.includes('day') ||
                    lower.includes('validity') ||
                    lower.includes('badge')
                  );
                });

                return (
                  <div key={plan.id} className="flex flex-col items-center gap-3.5">
                    <div
                      data-testid="subscription-plan-card"
                      className={`relative w-full overflow-hidden rounded-[26px] border-[1.5px] transition-all ${
                        isLight
                          ? 'bg-gradient-to-br from-[#FFFFFF] via-[#F9F6FF] to-[#EFE8FF] border-[#9333EA]/55 shadow-[0_18px_46px_-18px_rgba(109,40,217,0.28),inset_0_1px_0_rgba(255,255,255,0.95)]'
                          : 'bg-gradient-to-br from-[#170A32] via-[#0B0419] to-[#1D0C3D] border-[#A855F7]/70 shadow-[0_0_32px_-6px_rgba(147,51,234,0.58),0_22px_48px_-18px_rgba(0,0,0,0.75),inset_0_1px_0_rgba(216,180,254,0.35)]'
                      }`}
                    >
                      {/* Inner Ambient Glow Spots */}
                      <div
                        aria-hidden="true"
                        className={`pointer-events-none absolute -left-16 top-1/2 -translate-y-1/2 w-64 h-64 rounded-full blur-3xl ${
                          isLight ? 'bg-[#A855F7]/14' : 'bg-[#7C3AED]/30'
                        }`}
                      />
                      <div
                        aria-hidden="true"
                        className={`pointer-events-none absolute -right-12 -bottom-16 w-60 h-60 rounded-full blur-3xl ${
                          isLight ? 'bg-[#8B5CF6]/16' : 'bg-[#9333EA]/26'
                        }`}
                      />

                      <div className="relative z-10 grid grid-cols-1 lg:grid-cols-12 items-center px-5 py-7 sm:px-8 sm:py-8 gap-6 lg:gap-0">
                        {/* LEFT COLUMN: 3D Gold Crown + Brand Title + Tagline */}
                        <div className="lg:col-span-4 flex flex-col items-center text-center lg:pr-7">
                          <PremiumGoldCrown isLight={isLight} idPrefix={`cv-card-${plan.id}`} />

                          <div className="mt-1 flex flex-col items-center leading-[0.95]">
                            <span
                              className={`text-2xl sm:text-[26px] font-black tracking-tight uppercase ${
                                isLight ? 'text-[#141024]' : 'text-white'
                              }`}
                            >
                              {brandHeading.top}
                            </span>
                            {brandHeading.accent && (
                              <span
                                className={`text-2xl sm:text-[26px] font-black tracking-tight uppercase bg-clip-text text-transparent ${
                                  isLight
                                    ? 'bg-gradient-to-r from-[#6D28D9] to-[#9333EA]'
                                    : 'bg-gradient-to-r from-[#E9D5FF] via-[#C084FC] to-[#9333EA]'
                                }`}
                              >
                                {brandHeading.accent}
                              </span>
                            )}
                          </div>

                          <div className="mt-3 flex items-center justify-center gap-2.5 w-full max-w-[260px]">
                            <span
                              aria-hidden="true"
                              className={`h-px flex-1 ${
                                isLight ? 'bg-[#9333EA]/45' : 'bg-[#A855F7]/55'
                              }`}
                            />
                            <p
                              className={`text-[11px] font-semibold leading-snug text-center shrink ${
                                isLight ? 'text-slate-700' : 'text-[#EDE9FE]/90'
                              }`}
                            >
                              Unlock an enhanced CINEVERSE streaming experience
                            </p>
                            <span
                              aria-hidden="true"
                              className={`h-px flex-1 ${
                                isLight ? 'bg-[#9333EA]/45' : 'bg-[#A855F7]/55'
                              }`}
                            />
                          </div>
                        </div>

                        {/* CENTER COLUMN: PKR 1500 Typography + / 30 Days + Purchase Now Button */}
                        <div
                          className={`lg:col-span-4 flex flex-col items-center justify-center gap-4 py-6 lg:py-3 lg:px-6 border-y lg:border-y-0 lg:border-x ${
                            isLight ? 'border-[#9333EA]/30' : 'border-[#A855F7]/30'
                          }`}
                        >
                          {/* Prominent PKR 1500 Lockup */}
                          <div className="flex items-baseline justify-center gap-2.5 flex-wrap">
                            {priceParts.code && (
                              <span
                                className={`text-3xl sm:text-4xl font-black tracking-tight uppercase ${
                                  isLight ? 'text-[#141024]' : 'text-white'
                                }`}
                              >
                                {priceParts.code}
                              </span>
                            )}
                            <span
                              className={`text-5xl sm:text-6xl font-black leading-none tracking-[-0.03em] tabular-nums bg-clip-text text-transparent ${
                                isLight
                                  ? 'bg-gradient-to-b from-[#7C3AED] to-[#4C1D95]'
                                  : 'bg-gradient-to-b from-[#F3E8FF] via-[#C084FC] to-[#9333EA]'
                              }`}
                            >
                              {priceParts.amount}
                            </span>
                          </div>

                          {/* Duration Pill */}
                          <div
                            className={`inline-flex items-center gap-2.5 px-5 py-2 rounded-full border ${
                              isLight
                                ? 'bg-[#EFE7FF]/90 border-[#9333EA]/25 text-[#141024]'
                                : 'bg-[#1A0D36]/80 border-[#A855F7]/40 text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]'
                            }`}
                          >
                            <Calendar
                              className={`w-4 h-4 shrink-0 ${
                                isLight ? 'text-[#6D28D9]' : 'text-[#C084FC]'
                              }`}
                            />
                            <span className="text-sm sm:text-base font-extrabold tracking-tight tabular-nums">
                              / {planDays} Days
                            </span>
                          </div>

                          {/* Purchase Now Primary Purple CTA */}
                          <div className="w-full max-w-[290px] pt-1">
                            {!user ? (
                              <button
                                type="button"
                                onClick={openAuthModal}
                                className="cv-keep-white w-full min-h-[50px] px-5 py-3 rounded-full bg-gradient-to-b from-[#9333EA] via-[#7C3AED] to-[#5B21B6] text-white text-xs sm:text-sm font-extrabold uppercase tracking-wider shadow-[0_10px_28px_-4px_rgba(124,58,237,0.7),inset_0_1px_0_rgba(255,255,255,0.35)] hover:brightness-110 active:scale-[0.99] transition-all flex items-center justify-center gap-2 whitespace-nowrap cursor-pointer"
                              >
                                <LogIn className="w-4 h-4 shrink-0" />
                                <span>Sign In to Purchase</span>
                                <ArrowRight className="w-4 h-4 shrink-0" />
                              </button>
                            ) : !planOpen ? (
                              <div className="w-full rounded-full border border-amber-400/40 bg-amber-500/10 px-5 py-3 text-xs text-amber-500 font-semibold text-center">
                                Currently paused by administrator.
                              </div>
                            ) : (
                              <button
                                type="button"
                                data-testid="subscription-purchase-btn"
                                onClick={() =>
                                  openPremiumModal({ reason: 'general', startAtForm: true, plan })
                                }
                                className="cv-keep-white w-full min-h-[50px] px-5 py-3 rounded-full bg-gradient-to-b from-[#9333EA] via-[#7C3AED] to-[#5B21B6] text-white text-xs sm:text-sm font-extrabold uppercase tracking-wider shadow-[0_10px_28px_-4px_rgba(124,58,237,0.7),inset_0_1px_0_rgba(255,255,255,0.35)] hover:brightness-110 active:scale-[0.99] transition-all flex items-center justify-center gap-2 whitespace-nowrap cursor-pointer"
                              >
                                <ShoppingCart className="w-4 h-4 shrink-0" />
                                <span>{hasActivePremium ? 'Extend / Renew Pass' : 'PURCHASE NOW'}</span>
                                <ArrowRight className="w-4 h-4 shrink-0" />
                              </button>
                            )}
                          </div>
                        </div>

                        {/* RIGHT COLUMN: 4 Core Benefits with Exact Icons + Green Checkmarks */}
                        <ul className="lg:col-span-4 flex flex-col gap-4 lg:pl-7 text-left">
                          {/* Row 1: Download Content (Supplied Download Arrow Vector) */}
                          <li className="flex items-center gap-3.5">
                            <SuppliedDownloadIconBadge isLight={isLight} />
                            <div className="min-w-0 flex flex-col">
                              <span
                                className={`text-sm font-extrabold leading-snug ${
                                  isLight ? 'text-[#141024]' : 'text-white'
                                }`}
                              >
                                Download Content
                              </span>
                              <span
                                className={`text-xs font-medium ${
                                  isLight ? 'text-slate-600' : 'text-[#C8C2DA]'
                                }`}
                              >
                                Watch Offline Anytime
                              </span>
                            </div>
                          </li>

                          {/* Row 2: Access 18+ Content (Exact Red Circular 18+ Logo) */}
                          <li className="flex items-center gap-3.5">
                            <RedCircular18PlusLogo isLight={isLight} />
                            <div className="min-w-0 flex flex-col">
                              <span
                                className={`text-sm font-extrabold leading-snug ${
                                  isLight ? 'text-[#141024]' : 'text-white'
                                }`}
                              >
                                Access 18+ Content
                              </span>
                              <span
                                className={`text-xs font-medium ${
                                  isLight ? 'text-slate-600' : 'text-[#C8C2DA]'
                                }`}
                              >
                                Exclusive Content
                              </span>
                            </div>
                          </li>

                          {/* Row 3: 30 Days Access (GREEN Circular Checkmark) */}
                          <li className="flex items-center gap-3.5">
                            <GreenCheckBadge isLight={isLight} />
                            <div className="min-w-0 flex flex-col">
                              <span
                                className={`text-sm font-extrabold leading-snug tabular-nums ${
                                  isLight ? 'text-[#141024]' : 'text-white'
                                }`}
                              >
                                {planDays} Days Access
                              </span>
                              <span
                                className={`text-xs font-medium ${
                                  isLight ? 'text-slate-600' : 'text-[#C8C2DA]'
                                }`}
                              >
                                Premium Membership
                              </span>
                            </div>
                          </li>

                          {/* Row 4: Exclusive CINEVERSE PREMIUM Member Badge */}
                          <li className="flex items-center gap-3.5">
                            <MemberShieldCrownBadge isLight={isLight} />
                            <div className="min-w-0 flex flex-col">
                              <span
                                className={`text-sm font-extrabold leading-snug ${
                                  isLight ? 'text-[#141024]' : 'text-white'
                                }`}
                              >
                                Exclusive CINEVERSE PREMIUM Member Badge
                              </span>
                            </div>
                          </li>

                          {/* Extra Admin-configured custom benefits (always GREEN checkmarks) */}
                          {extraCustomBenefits.map((benefit, idx) => (
                            <li key={`${plan.id}-extra-benefit-${idx}`} className="flex items-center gap-3">
                              <GreenCheckBadge isLight={isLight} size="sm" />
                              <span
                                className={`text-xs font-bold leading-snug ${
                                  isLight ? 'text-slate-800' : 'text-[#EDE9FE]'
                                }`}
                              >
                                {benefit}
                              </span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    </div>

                    {/* Subtle Manual Verification Indicator */}
                    <div
                      className={`inline-flex items-center gap-1.5 text-xs font-bold ${
                        isLight ? 'text-[#4C1D95]' : 'text-[#DDD6FE]'
                      }`}
                    >
                      <ShieldCheck
                        className={`w-4 h-4 shrink-0 ${
                          isLight ? 'text-[#7C3AED]' : 'text-[#A855F7]'
                        }`}
                      />
                      <span>Manual Verification</span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* Free Streaming Guarantee + Account Summary */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div
            className={`rounded-2xl border p-5 flex flex-col gap-2 ${
              isLight ? 'bg-white border-violet-200/80' : 'bg-[#120D22] border-[#8B5CF6]/20'
            }`}
          >
            <div
              className={`flex items-center gap-2 text-xs font-bold ${
                isLight ? 'text-[#7C3AED]' : 'text-[#C084FC]'
              }`}
            >
              <Tv className="w-4 h-4" />
              <span>Regular Streaming</span>
            </div>
            <div className="text-lg font-black">100% Free Forever</div>
            <p className={`text-xs ${isLight ? 'text-slate-600' : 'text-[#B4ABCE]'}`}>
              Movies, TV Series &amp; Web Series remain completely open for every visitor.
            </p>
          </div>

          <div
            className={`rounded-2xl border p-5 flex flex-col gap-2 ${
              isLight ? 'bg-white border-violet-200/80' : 'bg-[#120D22] border-[#8B5CF6]/20'
            }`}
          >
            <div
              className={`flex items-center gap-2 text-xs font-bold ${
                isLight ? 'text-[#7C3AED]' : 'text-[#C084FC]'
              }`}
            >
              <Download className="w-4 h-4" />
              <span>Download Access</span>
            </div>
            <div className="text-lg font-black">
              {hasActivePremium ? 'Unlocked' : 'Locked (Premium)'}
            </div>
            <p className={`text-xs ${isLight ? 'text-slate-600' : 'text-[#B4ABCE]'}`}>
              {hasActivePremium
                ? 'Authorized to download supported Movies & Series episodes.'
                : 'Upgrade to CINEVERSE PREMIUM ACCESS to unlock downloads.'}
            </p>
          </div>

          <div
            className={`rounded-2xl border p-5 flex flex-col gap-2 ${
              isLight ? 'bg-white border-violet-200/80' : 'bg-[#120D22] border-[#8B5CF6]/20'
            }`}
          >
            <div className="flex items-center gap-2 text-xs font-bold text-rose-500">
              <ShieldCheck className="w-4 h-4" />
              <span>AFTER DARK 18+</span>
            </div>
            <div className="text-lg font-black">
              {hasActivePremium ? 'Unlocked (18+)' : 'Locked (Premium)'}
            </div>
            <p className={`text-xs ${isLight ? 'text-slate-600' : 'text-[#B4ABCE]'}`}>
              {membership.expiresAt && hasActivePremium
                ? `Active through ${formatMembershipDate(membership.expiresAt)}`
                : 'Requires active Premium pass plus 18+ age confirmation.'}
            </p>
          </div>
        </div>

        {/* Notifications + Payment Request History */}
        {user && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Account Notifications */}
            <section
              className={`rounded-3xl border p-5 sm:p-6 flex flex-col gap-4 ${
                isLight ? 'bg-white border-violet-200/80' : 'bg-[#120D22] border-[#8B5CF6]/20'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-base font-extrabold flex items-center gap-2">
                  <Bell className={`w-4 h-4 ${isLight ? 'text-[#7C3AED]' : 'text-[#C084FC]'}`} />
                  <span>Account Notifications</span>
                </h2>
                {unreadUserNotificationsCount > 0 && (
                  <span className="px-2 py-0.5 rounded-full bg-[#7C3AED] text-white text-[10px] font-bold tabular-nums">
                    {unreadUserNotificationsCount} Unread
                  </span>
                )}
              </div>

              {userNotifications.length === 0 ? (
                <p className={`text-xs py-6 text-center ${isLight ? 'text-slate-500' : 'text-[#9B94B2]'}`}>
                  No account updates yet. Notifications appear here when your payment is reviewed or Premium access is activated.
                </p>
              ) : (
                <div className="flex flex-col gap-2.5 max-h-80 overflow-y-auto">
                  {userNotifications.map((notif) => (
                    <div
                      key={notif.id}
                      onClick={() => {
                        if (!notif.read) void markNotificationRead(notif.id);
                        if (notif.type === 'movie_available' && notif.actionUrl && typeof window !== 'undefined') {
                          window.location.assign(notif.actionUrl);
                        }
                      }}
                      className={`rounded-2xl border p-3.5 flex items-start justify-between gap-3 transition-colors cursor-pointer ${
                        !notif.read
                          ? isLight
                            ? 'bg-violet-50 border-[#7C3AED]/40'
                            : 'bg-[#7C3AED]/15 border-[#A855F7]/40'
                          : isLight
                            ? 'bg-slate-50 border-slate-200'
                            : 'bg-[#0C0818] border-white/10'
                      }`}
                    >
                      {notif.type === 'movie_available' && notif.moviePoster && (
                        <img
                          src={notif.moviePoster}
                          alt={notif.movieTitle || notif.title}
                          className="w-10 h-14 rounded-lg object-cover border border-white/15 shrink-0"
                          referrerPolicy="no-referrer"
                        />
                      )}
                      <div className="min-w-0 flex-1 flex flex-col gap-1">
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-bold truncate">{notif.title}</span>
                          {!notif.read && (
                            <span
                              className={`w-2 h-2 rounded-full shrink-0 ${
                                isLight ? 'bg-[#7C3AED]' : 'bg-[#A855F7]'
                              }`}
                            />
                          )}
                        </div>
                        <p className={`text-xs leading-relaxed ${isLight ? 'text-slate-600' : 'text-[#C8C2DA]'}`}>
                          {notif.message}
                        </p>
                        <div className="flex items-center gap-3 flex-wrap">
                          <span className={`text-[10px] ${isLight ? 'text-slate-400' : 'text-[#8C84A6]'}`}>
                            {formatMembershipDate(notif.createdAt)}
                          </span>
                          {notif.type === 'movie_available' && notif.actionUrl && (
                            <span className={`text-[11px] font-bold ${isLight ? 'text-[#7C3AED]' : 'text-[#C084FC]'}`}>
                              Watch Now →
                            </span>
                          )}
                        </div>
                      </div>
                      {!notif.read && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            void markNotificationRead(notif.id);
                          }}
                          className={`text-[11px] font-bold hover:underline shrink-0 cursor-pointer ${
                            isLight ? 'text-[#7C3AED]' : 'text-[#C084FC]'
                          }`}
                        >
                          Mark read
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </section>

            {/* Payment Request History */}
            <section
              className={`rounded-3xl border p-5 sm:p-6 flex flex-col gap-4 ${
                isLight ? 'bg-white border-violet-200/80' : 'bg-[#120D22] border-[#8B5CF6]/20'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-base font-extrabold flex items-center gap-2">
                  <Lock className={`w-4 h-4 ${isLight ? 'text-[#7C3AED]' : 'text-[#C084FC]'}`} />
                  <span>Payment Request History</span>
                </h2>
                <span className={`text-xs font-mono tabular-nums ${isLight ? 'text-slate-500' : 'text-[#9B94B2]'}`}>
                  {paymentRequests.length} total
                </span>
              </div>

              {paymentRequests.length === 0 ? (
                <p className={`text-xs py-6 text-center ${isLight ? 'text-slate-500' : 'text-[#9B94B2]'}`}>
                  You have not submitted any manual payment requests yet.
                </p>
              ) : (
                <div className="flex flex-col gap-2.5 max-h-80 overflow-y-auto">
                  {paymentRequests.map((req) => {
                    const statusBadge =
                      req.status === 'rejected' ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-rose-500/15 border border-rose-400/35 text-rose-400 text-[10px] font-bold">
                          <XCircle className="w-3 h-3" />
                          <span>Rejected</span>
                        </span>
                      ) : req.status === 'approved' && req.accessGranted ? (
                        <span
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full border text-[10px] font-bold ${
                            isLight
                              ? 'bg-violet-100 border-violet-300 text-[#5B21B6]'
                              : 'bg-[#7C3AED]/20 border-[#A855F7]/45 text-[#DDD6FE]'
                          }`}
                        >
                          <Check className="w-3 h-3" />
                          <span>Approved · Access Granted</span>
                        </span>
                      ) : req.status === 'approved' ? (
                        <span
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full border text-[10px] font-bold ${
                            isLight
                              ? 'bg-violet-50 border-violet-300 text-[#6D28D9]'
                              : 'bg-[#7C3AED]/15 border-[#A855F7]/35 text-[#C084FC]'
                          }`}
                        >
                          <Clock className="w-3 h-3" />
                          <span>Approved · Awaiting Give Access</span>
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-500/15 border border-amber-400/35 text-amber-400 text-[10px] font-bold">
                          <Clock className="w-3 h-3" />
                          <span>Pending Verification</span>
                        </span>
                      );

                    return (
                      <div
                        key={req.id}
                        className={`rounded-2xl border p-3.5 flex flex-col gap-1.5 ${
                          isLight ? 'bg-slate-50 border-slate-200' : 'bg-[#0C0818] border-white/10'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2 flex-wrap">
                          <span className="text-xs font-bold">
                            {req.paymentMethodLabel || req.paymentMethod} ·{' '}
                            <span className={`tabular-nums ${isLight ? 'text-[#6D28D9]' : 'text-[#C084FC]'}`}>
                              {formatPlanPrice(req.amount, req.currency, 'available')}
                            </span>
                          </span>
                          {statusBadge}
                        </div>
                        <div className={`text-[11px] flex items-center justify-between gap-2 flex-wrap ${isLight ? 'text-slate-600' : 'text-[#9B94B2]'}`}>
                          <span className="font-mono">TX: {req.transactionRef}</span>
                          <span>{formatMembershipDate(req.submittedAt || req.paymentDate)}</span>
                        </div>
                        {req.status === 'rejected' && req.rejectionReason && (
                          <div className="mt-1 px-2.5 py-1.5 rounded-lg bg-rose-500/10 border border-rose-400/25 text-[11px] text-rose-400">
                            Reason: {req.rejectionReason}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          </div>
        )}
      </div>
    </div>
  );
};
