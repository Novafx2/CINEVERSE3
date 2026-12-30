import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Calendar,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  CreditCard,
  Crown,
  Download,
  ExternalLink,
  Gem,
  ImagePlus,
  Loader2,
  Lock,
  LogIn,
  QrCode,
  ShieldAlert,
  ShieldCheck,
  ShoppingCart,
  Trash2,
  Upload,
  X
} from 'lucide-react';
import { CinverseLogo } from './CinverseLogo';
import { auth } from '../lib/firebase';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { useMembership, type PremiumModalReason } from '../context/MembershipContext';
import type {
  ManualPaymentMethod,
  MembershipConfig,
  MembershipCurrency,
  PaymentMethodConfig,
  PaymentSettings,
  SubscriptionPlan
} from '../types/membership';
import {
  DEFAULT_PREMIUM_PLAN_NAME,
  buildDefaultSubscriptionPlans,
  formatPlanPrice
} from '../utils/membershipPermissions';
import {
  compressPaymentScreenshot,
  submitManualPaymentRequest
} from '../services/paymentService';

interface PremiumPaymentModalProps {
  open: boolean;
  onClose: () => void;
  membershipConfig: MembershipConfig;
  paymentSettings: PaymentSettings;
  selectedPlan?: SubscriptionPlan | null;
  initialMethod?: ManualPaymentMethod;
  reason?: PremiumModalReason;
  startAtForm?: boolean;
  onOpenSubscription?: () => void;
  onSubmitted?: (requestId: string) => void;
}

function getTodayDateString(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export const PremiumPaymentModal: React.FC<PremiumPaymentModalProps> = ({
  open,
  onClose,
  membershipConfig,
  paymentSettings,
  selectedPlan,
  initialMethod,
  reason = 'general',
  startAtForm = false,
  onOpenSubscription,
  onSubmitted
}) => {
  const { theme } = useTheme();
  const isLight = theme === 'light';
  const { user, openAuthModal } = useAuth();
  const { plans, activePlans, membership } = useMembership();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const targetPlan = useMemo<SubscriptionPlan>(() => {
    if (selectedPlan) return selectedPlan;
    if (activePlans.length > 0) return activePlans[0];
    if (plans.length > 0) return plans[0];
    return buildDefaultSubscriptionPlans(membershipConfig)[0];
  }, [selectedPlan, activePlans, plans, membershipConfig]);

  const enabledMethods = useMemo<PaymentMethodConfig[]>(() => {
    return (paymentSettings.methods || [])
      .filter((m) => m.enabled)
      .sort((a, b) => a.order - b.order);
  }, [paymentSettings.methods]);

  const [stage, setStage] = useState<'offer' | 'payment'>('offer');
  const [waitingSignInToContinue, setWaitingSignInToContinue] = useState(false);

  const [selectedMethodId, setSelectedMethodId] = useState<ManualPaymentMethod>('jazzcash');
  const [senderAccountNumber, setSenderAccountNumber] = useState('');
  const [senderAccountName, setSenderAccountName] = useState('');
  const [transactionRef, setTransactionRef] = useState('');
  const [paymentDate, setPaymentDate] = useState(getTodayDateString());
  const [screenshotDataUrl, setScreenshotDataUrl] = useState<string | null>(null);
  const [screenshotName, setScreenshotName] = useState<string | null>(null);
  const [compressing, setCompressing] = useState(false);
  const [dragOver, setDragOver] = useState(false);

  const [copiedField, setCopiedField] = useState<'number' | 'amount' | 'details' | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [submittedInfo, setSubmittedInfo] = useState<{
    requestId: string;
    amount: number;
    currency: MembershipCurrency;
    methodLabel: string;
    planName: string;
    transactionRef: string;
  } | null>(null);

  useEffect(() => {
    if (!open) return;
    setErrorMsg(null);
    setSubmittedInfo(null);
    setWaitingSignInToContinue(false);
    setPaymentDate(getTodayDateString());
    setStage(startAtForm && user ? 'payment' : 'offer');

    if (initialMethod && enabledMethods.some((m) => m.id === initialMethod)) {
      setSelectedMethodId(initialMethod);
    } else if (enabledMethods.length > 0 && !enabledMethods.some((m) => m.id === selectedMethodId)) {
      setSelectedMethodId(enabledMethods[0].id);
    }
  }, [open, startAtForm, initialMethod]); // eslint-disable-line react-hooks/exhaustive-deps

  // Auto-advance from Offer to Payment Form right after signing in via Purchase Now
  useEffect(() => {
    if (open && waitingSignInToContinue && user) {
      setWaitingSignInToContinue(false);
      setStage('payment');
    }
  }, [open, waitingSignInToContinue, user]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const isPlanPricedAndOpen =
    targetPlan.enabled &&
    !targetPlan.archived &&
    targetPlan.availability === 'available' &&
    targetPlan.price !== null &&
    targetPlan.price > 0;

  const displayAmount = isPlanPricedAndOpen
    ? formatPlanPrice(targetPlan.price, targetPlan.currency, 'available')
    : formatPlanPrice(targetPlan.price ?? 1500, targetPlan.currency || 'PKR', 'available');

  const durationDays = targetPlan.durationDays || 30;
  const planTitle = targetPlan.name || DEFAULT_PREMIUM_PLAN_NAME;

  const activeMethod: PaymentMethodConfig | null =
    enabledMethods.find((m) => m.id === selectedMethodId) || enabledMethods[0] || null;

  const reasonBannerText = (() => {
    if (membership.status === 'revoked') {
      return 'Your previous Premium access was revoked by an administrator. Submit a verified payment below to renew.';
    }
    if (membership.isExpired) {
      return 'Your CINEVERSE PREMIUM ACCESS pass has expired. Renew below to restore Downloads & After Dark 18+.';
    }
    if (reason === 'download') {
      return 'Movie & Series Downloads require an active CINEVERSE PREMIUM ACCESS pass.';
    }
    if (reason === 'after_dark') {
      return 'The AFTER DARK 18+ Section requires an active CINEVERSE PREMIUM ACCESS pass.';
    }
    return null;
  })();

  const handleCopy = async (value: string, field: 'number' | 'amount' | 'details') => {
    if (!value) return;
    try {
      await navigator.clipboard.writeText(value);
      setCopiedField(field);
      setTimeout(() => setCopiedField(null), 2000);
    } catch {
      // Ignore clipboard failure
    }
  };

  const processScreenshotFile = async (file: File) => {
    setErrorMsg(null);
    setCompressing(true);
    try {
      const result = await compressPaymentScreenshot(file);
      if (!result.ok) {
        setErrorMsg(result.error);
        return;
      }
      setScreenshotDataUrl(result.dataUrl);
      setScreenshotName(file.name);
    } finally {
      setCompressing(false);
    }
  };

  const handleScreenshotChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    await processScreenshotFile(file);
  };

  const handlePurchaseNow = () => {
    setErrorMsg(null);
    if (!isPlanPricedAndOpen) return;
    if (!user) {
      setWaitingSignInToContinue(true);
      openAuthModal();
      return;
    }
    setStage('payment');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setErrorMsg(null);

    if (!user || !auth.currentUser) {
      setErrorMsg('Please sign in to submit your payment request.');
      return;
    }
    if (!isPlanPricedAndOpen) {
      setErrorMsg('This plan is currently paused by the administrator.');
      return;
    }
    if (!activeMethod) {
      setErrorMsg('No active payment method is currently configured by the administrator.');
      return;
    }

    const boundName = (user.name || user.email?.split('@')[0] || 'CINEVERSE User').trim();
    const boundEmail = (user.email || '').trim();
    const senderNameClean = senderAccountName.trim();
    const senderNumClean = senderAccountNumber.trim();
    const txClean = transactionRef.trim();

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(boundEmail)) {
      setErrorMsg('A verified Gmail address is required on your CINEVERSE account.');
      return;
    }
    if (senderNameClean.length < 2) {
      setErrorMsg('Please enter the Sender Account Holder Name.');
      return;
    }
    if (senderNumClean.length < 2) {
      setErrorMsg('Please enter the Sender Account Number or handle.');
      return;
    }
    if (txClean.replace(/[^a-zA-Z0-9]/g, '').length < 4) {
      setErrorMsg('Please enter a valid Transaction ID / Reference Number (at least 4 characters).');
      return;
    }
    if (!paymentDate) {
      setErrorMsg('Please select the payment date.');
      return;
    }
    if (!screenshotDataUrl) {
      setErrorMsg('Payment screenshot / receipt is required. Please upload your proof of payment.');
      return;
    }

    setSubmitting(true);
    try {
      const requestPayload = {
        planId: targetPlan.id,
        userEmail: boundEmail,
        profileName: boundName,
        paymentMethod: activeMethod.id,
        senderAccountNumber: senderNumClean,
        senderAccountName: senderNameClean,
        transactionRef: txClean,
        paymentDate,
        screenshotDataUrl
      };
      let idToken = await auth.currentUser.getIdToken();
      let res = await submitManualPaymentRequest(requestPayload, idToken);

      if (!res.ok && res.status === 401 && auth.currentUser) {
        idToken = await auth.currentUser.getIdToken(true);
        res = await submitManualPaymentRequest(requestPayload, idToken);
      }

      if (!res.ok) {
        setErrorMsg(res.message);
        return;
      }

      setSubmittedInfo({
        requestId: res.requestId,
        amount: res.amount,
        currency: res.currency,
        methodLabel: activeMethod.name,
        planName: planTitle,
        transactionRef: txClean
      });
      setSenderAccountName('');
      setSenderAccountNumber('');
      setTransactionRef('');
      setScreenshotDataUrl(null);
      setScreenshotName(null);
      onSubmitted?.(res.requestId);
    } finally {
      setSubmitting(false);
    }
  };

  const supportsNoWatermark = useMemo(
    () =>
      (targetPlan.benefits || []).some((benefit) =>
        /no\s*watermark|watermark[-\s]?free/i.test(benefit)
      ),
    [targetPlan.benefits]
  );

  const handleUpgradeNavigation = () => {
    setErrorMsg(null);
    if (onOpenSubscription) {
      onOpenSubscription();
      return;
    }
    handlePurchaseNow();
  };

  return (
    <div
      className="fixed inset-0 z-[80] flex items-center justify-center p-3 sm:p-5 overflow-y-auto cv-popup-backdrop-enter"
      role="dialog"
      aria-modal="true"
      aria-label={reason === 'download' && stage === 'offer' ? 'Download This Movie?' : 'CINEVERSE PREMIUM ACCESS'}
      data-testid="premium-payment-modal"
    >
      {/* Backdrop */}
      <div
        onClick={onClose}
        className={`fixed inset-0 backdrop-blur-xl transition-opacity ${
          isLight ? 'bg-slate-950/45' : 'bg-black/82'
        }`}
      />

      {/* Modal Container */}
      <div
        className={`relative z-10 w-full my-auto rounded-[28px] border overflow-hidden transition-all cv-popup-card-enter ${
          stage === 'offer' && !submittedInfo
            ? reason === 'download'
              ? 'max-w-[620px]'
              : 'max-w-[540px]'
            : 'max-w-[920px]'
        } ${
          isLight
            ? 'bg-gradient-to-br from-white via-[#FAF7FF] to-[#F1EAFF] border-[#8B5CF6]/35 text-[#120E1E] shadow-[0_28px_80px_-14px_rgba(109,40,217,0.3)]'
            : 'bg-gradient-to-br from-[#160E2A]/98 via-[#0F0A1D]/98 to-[#090614]/98 border-[#8B5CF6]/45 text-white shadow-[0_28px_85px_-12px_rgba(124,58,237,0.48),inset_0_1px_0_rgba(255,255,255,0.14)]'
        }`}
      >
        {/* Top Ambient Purple Glow */}
        <div
          aria-hidden="true"
          className={`pointer-events-none absolute -top-24 left-1/2 -translate-x-1/2 w-[380px] h-[200px] rounded-full blur-3xl ${
            isLight ? 'bg-[#A855F7]/18' : 'bg-[#7C3AED]/28'
          }`}
        />

        {/* Subtle Corner Film-Strip Texture */}
        <svg
          aria-hidden="true"
          viewBox="0 0 200 120"
          className={`pointer-events-none absolute -bottom-3 -right-4 w-44 h-28 rotate-[-14deg] ${
            isLight ? 'text-[#7C3AED]/[0.07]' : 'text-[#A855F7]/[0.12]'
          }`}
          fill="none"
        >
          <rect x="6" y="14" width="188" height="92" rx="6" stroke="currentColor" strokeWidth="3" />
          <line x1="6" y1="30" x2="194" y2="30" stroke="currentColor" strokeWidth="2" />
          <line x1="6" y1="90" x2="194" y2="90" stroke="currentColor" strokeWidth="2" />
          {[20, 48, 76, 104, 132, 160].map((x) => (
            <React.Fragment key={x}>
              <rect x={x} y="19" width="14" height="7" rx="1.5" fill="currentColor" />
              <rect x={x} y="94" width="14" height="7" rx="1.5" fill="currentColor" />
            </React.Fragment>
          ))}
        </svg>

        {/* Close Button */}
        <button
          type="button"
          onClick={onClose}
          aria-label="Close modal"
          className={`absolute top-4 right-4 z-20 w-9 h-9 rounded-full border flex items-center justify-center transition-colors cursor-pointer ${
            isLight
              ? 'bg-white/95 hover:bg-violet-100 border-violet-200 text-[#4C1D95]'
              : 'bg-[#1D1533]/90 hover:bg-[#2A1F4A] border-[#8B5CF6]/35 text-white/90 hover:text-white'
          }`}
        >
          <X className="w-4 h-4" />
        </button>

        {/* STAGE 3: SUBMISSION CONFIRMATION */}
        {submittedInfo ? (
          <div className="relative z-10 p-6 sm:p-10 flex flex-col items-center text-center gap-5">
            <div
              className={`w-16 h-16 rounded-2xl border flex items-center justify-center ${
                isLight
                  ? 'bg-[#7C3AED]/12 border-[#8B5CF6]/40 shadow-[0_0_28px_rgba(124,58,237,0.22)]'
                  : 'bg-[#7C3AED]/20 border-[#A855F7]/45 shadow-[0_0_32px_rgba(139,92,246,0.38)]'
              }`}
            >
              <CheckCircle2
                className={`w-9 h-9 ${isLight ? 'text-[#7C3AED]' : 'text-[#C084FC]'}`}
              />
            </div>

            <div className="flex flex-col gap-2 max-w-md">
              <h2 className="text-2xl sm:text-3xl font-black tracking-tight">
                Payment Request Submitted!
              </h2>
              <p className={`text-sm leading-relaxed ${isLight ? 'text-slate-600' : 'text-[#C8C2DA]'}`}>
                Your payment request has been submitted. Admin will verify your payment and notify you.
              </p>
            </div>

            <div
              className={`w-full max-w-md rounded-2xl border p-4 grid grid-cols-2 gap-3 text-left text-xs ${
                isLight
                  ? 'bg-white border-violet-200/80'
                  : 'bg-[#120D22]/90 border-[#8B5CF6]/25'
              }`}
            >
              <div>
                <div className={isLight ? 'text-slate-500' : 'text-[#9B94B2]'}>Plan</div>
                <div className="font-bold mt-0.5 truncate">{submittedInfo.planName}</div>
              </div>
              <div>
                <div className={isLight ? 'text-slate-500' : 'text-[#9B94B2]'}>Amount</div>
                <div
                  className={`font-bold mt-0.5 tabular-nums ${
                    isLight ? 'text-[#6D28D9]' : 'text-[#C084FC]'
                  }`}
                >
                  {formatPlanPrice(submittedInfo.amount, submittedInfo.currency, 'available')}
                </div>
              </div>
              <div>
                <div className={isLight ? 'text-slate-500' : 'text-[#9B94B2]'}>Method</div>
                <div className="font-bold mt-0.5 truncate">{submittedInfo.methodLabel}</div>
              </div>
              <div>
                <div className={isLight ? 'text-slate-500' : 'text-[#9B94B2]'}>Transaction ID</div>
                <div className="font-mono font-bold mt-0.5 truncate">{submittedInfo.transactionRef}</div>
              </div>
              <div
                className={`col-span-2 pt-2 border-t flex items-center justify-between ${
                  isLight ? 'border-slate-200' : 'border-white/10'
                }`}
              >
                <span className={isLight ? 'text-slate-500' : 'text-[#9B94B2]'}>Status</span>
                <span
                  className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full border font-bold text-[11px] ${
                    isLight
                      ? 'bg-violet-100 border-violet-300 text-[#5B21B6]'
                      : 'bg-[#7C3AED]/20 border-[#A855F7]/40 text-[#DDD6FE]'
                  }`}
                >
                  <Clock className="w-3 h-3" />
                  <span>Pending Admin Verification</span>
                </span>
              </div>
            </div>

            <button
              type="button"
              onClick={onClose}
              className="cv-keep-white w-full max-w-xs min-h-[46px] px-6 py-3 rounded-xl bg-gradient-to-r from-[#6D28D9] via-[#7C3AED] to-[#9333EA] text-white text-sm font-bold shadow-[0_12px_30px_-8px_rgba(124,58,237,0.62)] hover:brightness-110 transition-all cursor-pointer"
            >
              Done
            </button>
          </div>
        ) : stage === 'offer' && reason === 'download' ? (
          /* STAGE 1A: COMPACT DOWNLOAD UPGRADE POPUP (Original CINEVERSE Purple Branding) */
          <div
            data-testid="download-upgrade-popup"
            className="relative z-10 p-5 sm:p-7 flex flex-col gap-4"
          >
            {/* Brand Header */}
            <div className="flex items-center justify-between gap-3 pr-10">
              <CinverseLogo variant="auto" className="h-6 sm:h-7 w-auto" />
            </div>

            {/* Two-Column Download Illustration + Upgrade Info */}
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-5 sm:gap-6 items-center">
              {/* Left Premium Purple Clapper + Download Graphic + Crown Badge */}
              <div className="sm:col-span-5 flex items-center justify-center">
                <div className="relative w-36 h-36 sm:w-44 sm:h-44 flex items-center justify-center">
                  {/* Ambient Purple Glow */}
                  <div
                    aria-hidden="true"
                    className={`absolute inset-2 rounded-full blur-2xl ${
                      isLight ? 'bg-[#8B5CF6]/25' : 'bg-[#7C3AED]/40'
                    }`}
                  />

                  {/* Purple Clapperboard + Glowing Download Tray Illustration */}
                  <svg
                    viewBox="0 0 200 180"
                    className="relative w-full h-full drop-shadow-[0_16px_28px_rgba(124,58,237,0.38)]"
                    aria-hidden="true"
                  >
                    <defs>
                      <linearGradient id="cvDlRingGrad" x1="0" y1="0" x2="1" y2="1">
                        <stop offset="0%" stopColor="#C084FC" stopOpacity="0.95" />
                        <stop offset="50%" stopColor="#7C3AED" stopOpacity="0.7" />
                        <stop offset="100%" stopColor="#A855F7" stopOpacity="0.9" />
                      </linearGradient>
                      <linearGradient id="cvDlClapperGrad" x1="0" y1="0" x2="1" y2="1">
                        <stop offset="0%" stopColor={isLight ? '#7C3AED' : '#5B21B6'} />
                        <stop offset="100%" stopColor={isLight ? '#4C1D95' : '#2E1065'} />
                      </linearGradient>
                      <linearGradient id="cvDlArrowGrad" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor={isLight ? '#7C3AED' : '#F5F3FF'} />
                        <stop offset="100%" stopColor={isLight ? '#4C1D95' : '#C4B5FD'} />
                      </linearGradient>
                    </defs>

                    {/* Orbital Purple Glow Rings */}
                    <ellipse
                      cx="102"
                      cy="144"
                      rx="76"
                      ry="18"
                      fill="none"
                      stroke="url(#cvDlRingGrad)"
                      strokeWidth="3.5"
                    />
                    <ellipse
                      cx="102"
                      cy="144"
                      rx="56"
                      ry="12"
                      fill="none"
                      stroke="#A855F7"
                      strokeOpacity="0.45"
                      strokeWidth="2"
                    />

                    {/* Angled Cinema Clapperboard Behind Download Arrow */}
                    <g transform="translate(24, 34) rotate(-14)">
                      <rect
                        x="0"
                        y="18"
                        width="74"
                        height="56"
                        rx="8"
                        fill="url(#cvDlClapperGrad)"
                        stroke="#C084FC"
                        strokeOpacity="0.45"
                        strokeWidth="1.5"
                      />
                      <rect
                        x="0"
                        y="0"
                        width="74"
                        height="16"
                        rx="5"
                        fill={isLight ? '#6D28D9' : '#4C1D95'}
                        stroke="#C084FC"
                        strokeOpacity="0.5"
                        strokeWidth="1.5"
                      />
                      <path d="M12 0 L22 0 L15 16 L5 16 Z" fill="#EDE9FE" fillOpacity="0.85" />
                      <path d="M32 0 L42 0 L35 16 L25 16 Z" fill="#EDE9FE" fillOpacity="0.85" />
                      <path d="M52 0 L62 0 L55 16 L45 16 Z" fill="#EDE9FE" fillOpacity="0.85" />
                    </g>

                    {/* Glowing Download Arrow */}
                    <path
                      d="M90 42 L116 42 L116 84 L138 84 L103 120 L68 84 L90 84 Z"
                      fill="url(#cvDlArrowGrad)"
                      stroke={isLight ? '#5B21B6' : '#DDD6FE'}
                      strokeOpacity="0.6"
                      strokeWidth="1.5"
                      strokeLinejoin="round"
                    />

                    {/* Download Tray Base */}
                    <path
                      d="M58 106 L58 128 Q58 139 69 139 L137 139 Q148 139 148 128 L148 106 L134 106 L134 125 L72 125 L72 106 Z"
                      fill="url(#cvDlArrowGrad)"
                      stroke={isLight ? '#5B21B6' : '#DDD6FE'}
                      strokeOpacity="0.5"
                      strokeWidth="1.5"
                    />
                  </svg>

                  {/* Floating Purple Crown Badge */}
                  <div
                    className={`absolute top-1.5 right-1.5 w-11 h-11 rounded-full bg-gradient-to-br from-[#9333EA] to-[#6D28D9] border-2 flex items-center justify-center shadow-[0_8px_24px_rgba(124,58,237,0.62)] ${
                      isLight ? 'border-white' : 'border-[#EDE9FE]/80'
                    }`}
                  >
                    <Crown className="w-5 h-5 text-white fill-white/30" />
                  </div>
                </div>
              </div>

              {/* Right Content Column */}
              <div className="sm:col-span-7 flex flex-col text-center sm:text-left gap-3">
                <h2
                  className={`text-2xl sm:text-[27px] font-black tracking-tight leading-tight text-balance ${
                    isLight ? 'text-[#120E1E]' : 'text-white'
                  }`}
                >
                  Download{' '}
                  <span className={isLight ? 'text-[#7C3AED]' : 'text-[#A855F7]'}>
                    This Movie?
                  </span>
                </h2>

                <p className={`text-xs sm:text-[13.5px] leading-relaxed ${isLight ? 'text-slate-600' : 'text-[#D4CFE3]'}`}>
                  Upgrade to a premium plan to download this content and enjoy offline watching.
                </p>

                {(membership.status === 'revoked' || membership.isExpired) && reasonBannerText && (
                  <p
                    className={`text-[11px] font-semibold px-3 py-2 rounded-xl border ${
                      isLight
                        ? 'bg-violet-50 border-violet-200 text-[#5B21B6]'
                        : 'bg-[#7C3AED]/15 border-[#A855F7]/35 text-[#DDD6FE]'
                    }`}
                  >
                    {reasonBannerText}
                  </p>
                )}

                {/* Feature Checkmarks (Original CINEVERSE Purple in both themes) */}
                <ul className="flex flex-col gap-2 text-left py-0.5 max-w-xs mx-auto sm:mx-0">
                  <li className="flex items-center gap-2.5 text-xs sm:text-sm font-semibold">
                    <span className="w-5 h-5 rounded-full bg-gradient-to-br from-[#9333EA] to-[#6D28D9] text-white flex items-center justify-center shrink-0 shadow-[0_2px_10px_rgba(124,58,237,0.45)]">
                      <Check className="w-3 h-3 stroke-[3]" />
                    </span>
                    <span>HD Quality Downloads</span>
                  </li>

                  {supportsNoWatermark && (
                    <li className="flex items-center gap-2.5 text-xs sm:text-sm font-semibold">
                      <span className="w-5 h-5 rounded-full bg-gradient-to-br from-[#9333EA] to-[#6D28D9] text-white flex items-center justify-center shrink-0 shadow-[0_2px_10px_rgba(124,58,237,0.45)]">
                        <Check className="w-3 h-3 stroke-[3]" />
                      </span>
                      <span>No Watermark</span>
                    </li>
                  )}

                  <li className="flex items-center gap-2.5 text-xs sm:text-sm font-semibold">
                    <span className="w-5 h-5 rounded-full bg-gradient-to-br from-[#9333EA] to-[#6D28D9] text-white flex items-center justify-center shrink-0 shadow-[0_2px_10px_rgba(124,58,237,0.45)]">
                      <Check className="w-3 h-3 stroke-[3]" />
                    </span>
                    <span>Premium Access</span>
                  </li>
                </ul>
              </div>
            </div>

            {/* Compact Responsive Action Row (never clips or overflows) */}
            <div className="flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                data-testid="download-maybe-later-btn"
                onClick={onClose}
                className={`min-h-[44px] sm:min-w-[144px] px-5 py-2.5 rounded-full border text-xs sm:text-sm font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer whitespace-nowrap ${
                  isLight
                    ? 'bg-white hover:bg-violet-50 border-[#8B5CF6]/55 text-[#3B0764]'
                    : 'bg-[#120C21]/90 hover:bg-[#1E1535] border-[#8B5CF6]/45 text-white/90 hover:text-white'
                }`}
              >
                <X className="w-4 h-4 shrink-0" />
                <span>Maybe Later</span>
              </button>

              <button
                type="button"
                data-testid="download-upgrade-subscription-btn"
                onClick={handleUpgradeNavigation}
                className="cv-keep-white min-h-[44px] sm:min-w-[228px] px-6 py-2.5 rounded-full bg-gradient-to-r from-[#6D28D9] via-[#7C3AED] to-[#9333EA] text-white text-xs sm:text-sm font-extrabold flex items-center justify-center gap-2 shadow-[0_10px_28px_-6px_rgba(124,58,237,0.68)] transition-all hover:brightness-110 active:scale-[0.99] cursor-pointer whitespace-nowrap"
              >
                <Gem className="w-4 h-4 shrink-0" />
                <span>Upgrade Subscription</span>
                <ArrowRight className="w-4 h-4 shrink-0" />
              </button>
            </div>
          </div>
        ) : stage === 'offer' ? (
          /* STAGE 1B: GENERAL / AFTER DARK PREMIUM OFFER POPUP (Original CINEVERSE Purple Branding) */
          <div className="relative z-10 p-6 sm:p-9 flex flex-col items-center text-center gap-5">
            {/* Crown Badge */}
            <div className="flex flex-col items-center gap-2">
              <div
                className={`w-14 h-14 rounded-2xl border flex items-center justify-center ${
                  isLight
                    ? 'bg-gradient-to-br from-[#7C3AED]/15 via-[#8B5CF6]/20 to-[#A855F7]/25 border-[#8B5CF6]/40 shadow-[0_0_26px_rgba(124,58,237,0.22)]'
                    : 'bg-gradient-to-br from-[#7C3AED]/30 via-[#8B5CF6]/25 to-[#A855F7]/30 border-[#A855F7]/45 shadow-[0_0_32px_rgba(124,58,237,0.42)]'
                }`}
              >
                <Crown
                  className={`w-8 h-8 ${
                    isLight
                      ? 'text-[#7C3AED] fill-[#7C3AED]/20'
                      : 'text-[#C084FC] fill-[#A855F7]/25'
                  }`}
                />
              </div>
              <h2 className="text-2xl sm:text-[28px] font-black tracking-tight uppercase">
                <span className={isLight ? 'text-[#141024]' : 'text-white'}>CINEVERSE </span>
                <span
                  className={
                    isLight
                      ? 'text-[#7C3AED]'
                      : 'bg-gradient-to-r from-[#C084FC] via-[#A855F7] to-[#7C3AED] bg-clip-text text-transparent'
                  }
                >
                  PREMIUM ACCESS
                </span>
              </h2>
              <p className={`text-xs sm:text-sm max-w-md ${isLight ? 'text-slate-600' : 'text-[#C8C2DA]'}`}>
                Get full access to Movie &amp; Series Downloads and the After Dark 18+ Section.
              </p>
            </div>

            {reasonBannerText && (
              <div
                className={`w-full rounded-xl border px-3.5 py-2.5 text-xs font-medium flex items-center justify-center gap-2 ${
                  isLight
                    ? 'bg-violet-50 border-[#7C3AED]/30 text-[#5B21B6]'
                    : 'bg-[#7C3AED]/15 border-[#A855F7]/35 text-[#DDD6FE]'
                }`}
              >
                <Lock className={`w-3.5 h-3.5 shrink-0 ${isLight ? 'text-[#7C3AED]' : 'text-[#C084FC]'}`} />
                <span>{reasonBannerText}</span>
              </div>
            )}

            {/* Featured Price Box */}
            <div
              className={`w-full rounded-2xl border px-5 py-4 flex items-baseline justify-center gap-2 backdrop-blur-md ${
                isLight
                  ? 'bg-gradient-to-r from-[#F5F0FF] via-white to-[#F5F0FF] border-[#8B5CF6]/45 shadow-[0_10px_28px_-14px_rgba(124,58,237,0.3)]'
                  : 'bg-gradient-to-r from-[#1A1033]/95 via-[#221442]/95 to-[#1A1033]/95 border-[#8B5CF6]/50 shadow-[0_0_32px_-8px_rgba(124,58,237,0.45)]'
              }`}
            >
              <span
                className={`text-3xl sm:text-4xl font-black tracking-tight tabular-nums ${
                  isLight ? 'text-[#5B21B6]' : 'text-[#C084FC]'
                }`}
              >
                {displayAmount}
              </span>
              <span className={`text-sm sm:text-base font-bold ${isLight ? 'text-slate-600' : 'text-white/85'}`}>
                / {durationDays} Days
              </span>
            </div>

            {/* 3 Benefit Cards */}
            <div className="w-full grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-left">
              <div
                className={`rounded-2xl border p-3.5 flex sm:flex-col items-center sm:items-start gap-3 sm:gap-2 ${
                  isLight ? 'bg-white border-violet-200/90' : 'bg-[#140E26]/90 border-[#8B5CF6]/25'
                }`}
              >
                <div
                  className={`w-9 h-9 rounded-xl border flex items-center justify-center shrink-0 ${
                    isLight
                      ? 'bg-violet-100 border-violet-300 text-[#7C3AED]'
                      : 'bg-[#7C3AED]/20 border-[#A855F7]/35 text-[#C084FC]'
                  }`}
                >
                  <Download className="w-4 h-4" />
                </div>
                <div className="text-xs font-bold leading-snug">
                  Movie &amp; Series Download Access
                </div>
              </div>

              <div
                className={`rounded-2xl border p-3.5 flex sm:flex-col items-center sm:items-start gap-3 sm:gap-2 ${
                  isLight ? 'bg-white border-violet-200/90' : 'bg-[#140E26]/90 border-[#8B5CF6]/25'
                }`}
              >
                <div className="w-9 h-9 rounded-xl bg-rose-500/15 border border-rose-400/35 flex items-center justify-center shrink-0">
                  <span className="text-[11px] font-black text-rose-500">18+</span>
                </div>
                <div className="text-xs font-bold leading-snug">
                  After Dark 18+ Section Access
                </div>
              </div>

              <div
                className={`rounded-2xl border p-3.5 flex sm:flex-col items-center sm:items-start gap-3 sm:gap-2 ${
                  isLight ? 'bg-white border-violet-200/90' : 'bg-[#140E26]/90 border-[#8B5CF6]/25'
                }`}
              >
                <div
                  className={`w-9 h-9 rounded-xl border flex items-center justify-center shrink-0 ${
                    isLight
                      ? 'bg-violet-100 border-violet-300 text-[#7C3AED]'
                      : 'bg-[#7C3AED]/20 border-[#A855F7]/35 text-[#C084FC]'
                  }`}
                >
                  <Calendar className="w-4 h-4" />
                </div>
                <div className="text-xs font-bold leading-snug">
                  {durationDays} Days Full Validity
                </div>
              </div>
            </div>

            {/* Trust Strip */}
            <div
              className={`w-full rounded-xl border px-3.5 py-2.5 text-[11px] font-semibold flex flex-wrap items-center justify-center gap-x-3 gap-y-1 ${
                isLight
                  ? 'bg-violet-50 border-violet-200 text-[#5B21B6]'
                  : 'bg-[#7C3AED]/12 border-[#8B5CF6]/30 text-[#DDD6FE]'
              }`}
            >
              <span className="inline-flex items-center gap-1">
                <ShieldCheck className={`w-3.5 h-3.5 ${isLight ? 'text-[#7C3AED]' : 'text-[#C084FC]'}`} />
                <span>Admin-Verified Manual Payment</span>
              </span>
              <span aria-hidden="true" className="opacity-40">·</span>
              <span>Regular Streaming Stays 100% Free</span>
            </div>

            {/* Primary CTA */}
            {!isPlanPricedAndOpen ? (
              <div className="w-full py-3.5 px-4 rounded-xl bg-amber-500/15 border border-amber-400/35 text-amber-400 text-xs font-bold">
                CINEVERSE PREMIUM ACCESS is currently paused by the administrator.
              </div>
            ) : (
              <button
                type="button"
                data-testid="premium-purchase-now-btn"
                onClick={handlePurchaseNow}
                className="cv-keep-white w-full min-h-[50px] px-6 py-3.5 rounded-2xl bg-gradient-to-r from-[#6D28D9] via-[#7C3AED] to-[#A855F7] text-white font-extrabold uppercase tracking-wider text-sm shadow-[0_14px_34px_-10px_rgba(124,58,237,0.65)] hover:brightness-110 active:scale-[0.99] transition-all flex items-center justify-center gap-2.5 cursor-pointer"
              >
                {user ? (
                  <>
                    <ShoppingCart className="w-4 h-4" />
                    <span>PURCHASE NOW</span>
                    <ArrowRight className="w-4 h-4" />
                  </>
                ) : (
                  <>
                    <LogIn className="w-4 h-4" />
                    <span>SIGN IN &amp; PURCHASE NOW</span>
                  </>
                )}
              </button>
            )}

            <p className={`text-[11px] flex items-center gap-1.5 ${isLight ? 'text-slate-500' : 'text-[#9B94B2]'}`}>
              <Lock className="w-3 h-3" />
              <span>No recurring charges · Never share your MPIN, OTP, or banking password</span>
            </p>
          </div>
        ) : (
          /* STAGE 2: PAYMENT FORM */
          <div className="relative z-10 p-5 sm:p-7 flex flex-col gap-5 max-h-[90vh] overflow-y-auto">
            {/* Header Bar */}
            <div className="flex items-center justify-between gap-3 pr-10">
              <div className="flex items-center gap-3 min-w-0">
                <button
                  type="button"
                  onClick={() => {
                    setErrorMsg(null);
                    setStage('offer');
                  }}
                  className={`w-9 h-9 rounded-xl border flex items-center justify-center transition-colors cursor-pointer shrink-0 ${
                    isLight
                      ? 'bg-white hover:bg-violet-50 border-violet-200 text-slate-700'
                      : 'bg-[#1A1330] hover:bg-[#251C42] border-white/15 text-white'
                  }`}
                  aria-label="Back to Premium Offer"
                >
                  <ArrowLeft className="w-4 h-4" />
                </button>
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <Crown className="w-4 h-4 text-amber-400 shrink-0" />
                    <h2 className="text-base sm:text-xl font-black tracking-tight truncate">
                      Complete Your Payment
                    </h2>
                  </div>
                  <p className={`text-xs truncate ${isLight ? 'text-slate-500' : 'text-[#B8B0CF]'}`}>
                    {planTitle} · {displayAmount} / {durationDays} Days
                  </p>
                </div>
              </div>
            </div>

            {!user ? (
              <div
                className={`rounded-2xl border p-6 flex flex-col items-center text-center gap-4 ${
                  isLight ? 'bg-white border-violet-200' : 'bg-[#140F24] border-white/10'
                }`}
              >
                <LogIn className="w-8 h-8 text-[#A855F7]" />
                <div className="flex flex-col gap-1">
                  <h3 className="text-base font-bold">Sign In Required</h3>
                  <p className={`text-xs max-w-sm ${isLight ? 'text-slate-600' : 'text-[#B8B0CF]'}`}>
                    Sign in with Google so your CINEVERSE Profile Name and Gmail Address are verified on your payment request.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={openAuthModal}
                  className="px-6 py-2.5 rounded-xl bg-gradient-to-r from-[#7C3AED] to-[#A855F7] text-white text-xs font-bold cursor-pointer"
                >
                  Sign In with Google
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                {/* Left Column: Active Payment Methods & QR / Details */}
                <div className="lg:col-span-5 flex flex-col gap-4">
                  {/* Plan Summary Strip */}
                  <div
                    className={`rounded-2xl border p-4 flex flex-col gap-2.5 ${
                      isLight
                        ? 'bg-violet-50/70 border-violet-200'
                        : 'bg-[#140E26]/95 border-[#8B5CF6]/35'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`text-xs font-extrabold uppercase tracking-wider ${
                          isLight ? 'text-[#7C3AED]' : 'text-[#C084FC]'
                        }`}
                      >
                        {planTitle}
                      </span>
                      <span
                        className={`text-base font-black tabular-nums ${
                          isLight ? 'text-[#5B21B6]' : 'text-[#DDD6FE]'
                        }`}
                      >
                        {displayAmount}
                      </span>
                    </div>
                    <div className={`flex flex-col gap-1.5 text-xs ${isLight ? 'text-slate-700' : 'text-[#D6D0EA]'}`}>
                      <span className="flex items-center gap-2">
                        <Check className={`w-3.5 h-3.5 shrink-0 ${isLight ? 'text-[#7C3AED]' : 'text-[#A855F7]'}`} />
                        <span>Movie &amp; Series Download Access</span>
                      </span>
                      <span className="flex items-center gap-2">
                        <Check className={`w-3.5 h-3.5 shrink-0 ${isLight ? 'text-[#7C3AED]' : 'text-[#A855F7]'}`} />
                        <span>AFTER DARK 18+ Section Access</span>
                      </span>
                      <span className="flex items-center gap-2">
                        <Check className={`w-3.5 h-3.5 shrink-0 ${isLight ? 'text-[#7C3AED]' : 'text-[#A855F7]'}`} />
                        <span>{durationDays} Days Validity</span>
                      </span>
                    </div>
                  </div>

                  {/* Select Payment Method */}
                  <div className="flex flex-col gap-2">
                    <label className="text-xs font-bold uppercase tracking-wider opacity-80">
                      Select Payment Method
                    </label>
                    {enabledMethods.length === 0 ? (
                      <div className="rounded-2xl border border-amber-500/35 bg-amber-500/10 p-4 text-xs text-amber-300">
                        No payment methods are active right now. Please contact support or check back shortly.
                      </div>
                    ) : (
                      <div className="grid grid-cols-2 gap-2">
                        {enabledMethods.map((method) => {
                          const selected = activeMethod?.id === method.id;
                          return (
                            <button
                              key={method.id}
                              type="button"
                              onClick={() => setSelectedMethodId(method.id)}
                              className={`p-3 rounded-xl border flex items-center gap-2.5 text-left transition-all cursor-pointer ${
                                selected
                                  ? 'bg-[#7C3AED]/20 border-[#A855F7] shadow-[0_0_20px_-6px_rgba(168,85,247,0.6)]'
                                  : isLight
                                    ? 'bg-white border-slate-200 hover:border-[#8B5CF6]/50'
                                    : 'bg-[#140F24] border-white/10 hover:border-white/25'
                              }`}
                            >
                              {method.logoUrl ? (
                                <img
                                  src={method.logoUrl}
                                  alt={method.name}
                                  className="w-7 h-7 rounded-lg object-contain bg-white/90 p-0.5 shrink-0"
                                />
                              ) : (
                                <CreditCard className="w-5 h-5 text-[#A78BFA] shrink-0" />
                              )}
                              <span className="text-xs font-bold truncate">{method.name}</span>
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  {/* Active Method Receiving Account Card */}
                  {activeMethod && (
                    <div
                      className={`rounded-2xl border p-4 flex flex-col gap-3 ${
                        isLight
                          ? 'bg-white border-violet-200'
                          : 'bg-[#130E24]/95 border-[#8B5CF6]/35'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          {activeMethod.logoUrl ? (
                            <img
                              src={activeMethod.logoUrl}
                              alt={activeMethod.name}
                              className="w-7 h-7 rounded-lg object-contain bg-white p-0.5 shrink-0"
                            />
                          ) : (
                            <CreditCard className="w-4 h-4 text-[#A78BFA]" />
                          )}
                          <span className="text-sm font-extrabold truncate">{activeMethod.name}</span>
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            void handleCopy(String(targetPlan.price ?? 1500), 'amount')
                          }
                          className="text-[11px] font-bold text-[#A855F7] hover:underline flex items-center gap-1 cursor-pointer shrink-0"
                        >
                          {copiedField === 'amount' ? (
                            <Check className="w-3 h-3 text-[#A855F7]" />
                          ) : (
                            <Copy className="w-3 h-3" />
                          )}
                          <span>{copiedField === 'amount' ? 'Copied' : 'Copy Amount'}</span>
                        </button>
                      </div>

                      {activeMethod.recipientName && (
                        <div className="text-xs">
                          <span className={isLight ? 'text-slate-500' : 'text-[#9B94B2]'}>
                            Account Holder:{' '}
                          </span>
                          <span className="font-bold">{activeMethod.recipientName}</span>
                        </div>
                      )}

                      {activeMethod.accountNumber && (
                        <div
                          className={`rounded-xl border px-3 py-2 flex items-center justify-between gap-2 ${
                            isLight
                              ? 'bg-slate-50 border-slate-200'
                              : 'bg-[#0C0817] border-white/10'
                          }`}
                        >
                          <div className="min-w-0">
                            <div className={`text-[10px] uppercase font-bold ${isLight ? 'text-slate-500' : 'text-[#9B94B2]'}`}>
                              Account Number
                            </div>
                            <div className="text-sm font-mono font-bold truncate">
                              {activeMethod.accountNumber}
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => void handleCopy(activeMethod.accountNumber || '', 'number')}
                            className="px-2.5 py-1.5 rounded-lg bg-[#7C3AED]/20 hover:bg-[#7C3AED]/35 text-[#A78BFA] text-xs font-bold flex items-center gap-1 cursor-pointer shrink-0"
                          >
                            {copiedField === 'number' ? (
                              <Check className="w-3.5 h-3.5 text-[#A855F7]" />
                            ) : (
                              <Copy className="w-3.5 h-3.5" />
                            )}
                            <span>{copiedField === 'number' ? 'Copied' : 'Copy'}</span>
                          </button>
                        </div>
                      )}

                      {activeMethod.accountDetails && (
                        <div
                          className={`rounded-xl border px-3 py-2 text-xs whitespace-pre-line ${
                            isLight ? 'bg-slate-50 border-slate-200' : 'bg-[#0C0817] border-white/10'
                          }`}
                        >
                          {activeMethod.accountDetails}
                        </div>
                      )}

                      {activeMethod.qrUrl && (
                        <div className="flex flex-col items-center gap-1.5 pt-1">
                          <div className="p-2 rounded-xl bg-white border border-violet-200 shadow-sm">
                            <img
                              src={activeMethod.qrUrl}
                              alt={`${activeMethod.name} QR Code`}
                              className="w-36 h-36 object-contain"
                            />
                          </div>
                          <span className={`text-[11px] flex items-center gap-1 ${isLight ? 'text-slate-500' : 'text-[#B8B0CF]'}`}>
                            <QrCode className="w-3 h-3 text-[#A855F7]" />
                            <span>Scan to Pay via {activeMethod.name}</span>
                          </span>
                        </div>
                      )}

                      {activeMethod.kind === 'link' && activeMethod.externalUrl && (
                        <a
                          href={activeMethod.externalUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="w-full min-h-[40px] px-4 py-2 rounded-xl bg-[#7C3AED]/20 hover:bg-[#7C3AED]/35 border border-[#8B5CF6]/45 text-xs font-bold flex items-center justify-center gap-2 transition-colors"
                        >
                          <span>Open Payment Link</span>
                          <ExternalLink className="w-3.5 h-3.5" />
                        </a>
                      )}

                      {activeMethod.instructions && (
                        <p className={`text-[11px] leading-relaxed ${isLight ? 'text-slate-600' : 'text-[#B8B0CF]'}`}>
                          {activeMethod.instructions}
                        </p>
                      )}
                    </div>
                  )}
                </div>

                {/* Right Column: Verification Payment Form */}
                <form onSubmit={handleSubmit} className="lg:col-span-7 flex flex-col gap-3.5">
                  {/* Locked Verified Account Identity Fields */}
                  <div
                    className={`rounded-2xl border p-3.5 grid grid-cols-1 sm:grid-cols-2 gap-3 ${
                      isLight
                        ? 'bg-slate-50 border-slate-200'
                        : 'bg-[#130E24]/85 border-white/10'
                    }`}
                  >
                    <div className="flex flex-col gap-1">
                      <label className="text-[11px] font-bold flex items-center justify-between gap-1">
                        <span>CINEVERSE Profile Name</span>
                        <span className={`text-[10px] font-semibold flex items-center gap-0.5 ${isLight ? 'text-[#7C3AED]' : 'text-[#C084FC]'}`}>
                          <Lock className="w-2.5 h-2.5" />
                          Verified
                        </span>
                      </label>
                      <input
                        type="text"
                        value={user.name || user.email?.split('@')[0] || ''}
                        readOnly
                        disabled
                        aria-readonly="true"
                        data-testid="payment-readonly-profile-name"
                        className={`w-full px-3 py-2 rounded-xl border text-xs font-semibold cursor-not-allowed opacity-85 ${
                          isLight
                            ? 'bg-slate-100 border-slate-200 text-slate-700'
                            : 'bg-[#0B0814] border-white/10 text-white/80'
                        }`}
                      />
                    </div>

                    <div className="flex flex-col gap-1">
                      <label className="text-[11px] font-bold flex items-center justify-between gap-1">
                        <span>Gmail Address</span>
                        <span className={`text-[10px] font-semibold flex items-center gap-0.5 ${isLight ? 'text-[#7C3AED]' : 'text-[#C084FC]'}`}>
                          <Lock className="w-2.5 h-2.5" />
                          Verified
                        </span>
                      </label>
                      <input
                        type="email"
                        value={user.email || ''}
                        readOnly
                        disabled
                        aria-readonly="true"
                        data-testid="payment-readonly-email"
                        className={`w-full px-3 py-2 rounded-xl border text-xs font-mono cursor-not-allowed opacity-85 ${
                          isLight
                            ? 'bg-slate-100 border-slate-200 text-slate-700'
                            : 'bg-[#0B0814] border-white/10 text-white/80'
                        }`}
                      />
                    </div>
                  </div>

                  {/* Sender Details */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="flex flex-col gap-1">
                      <label htmlFor="sender-holder-name" className="text-xs font-bold">
                        Sender Account Holder Name *
                      </label>
                      <input
                        id="sender-holder-name"
                        type="text"
                        required
                        value={senderAccountName}
                        onChange={(e) => setSenderAccountName(e.target.value)}
                        placeholder="Account holder name used to send"
                        className={`w-full px-3.5 py-2.5 rounded-xl border text-xs outline-none transition-colors ${
                          isLight
                            ? 'bg-white border-slate-300 focus:border-[#7C3AED] text-slate-900'
                            : 'bg-[#0F0B1B] border-white/15 focus:border-[#A855F7] text-white'
                        }`}
                      />
                    </div>

                    <div className="flex flex-col gap-1">
                      <label htmlFor="sender-account-number" className="text-xs font-bold">
                        Sender Account Number *
                      </label>
                      <input
                        id="sender-account-number"
                        type="text"
                        required
                        value={senderAccountNumber}
                        onChange={(e) => setSenderAccountNumber(e.target.value)}
                        placeholder="Sender mobile / account number"
                        className={`w-full px-3.5 py-2.5 rounded-xl border text-xs font-mono outline-none transition-colors ${
                          isLight
                            ? 'bg-white border-slate-300 focus:border-[#7C3AED] text-slate-900'
                            : 'bg-[#0F0B1B] border-white/15 focus:border-[#A855F7] text-white'
                        }`}
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="flex flex-col gap-1">
                      <label htmlFor="payment-tx-ref" className="text-xs font-bold">
                        Transaction ID / Reference Number *
                      </label>
                      <input
                        id="payment-tx-ref"
                        type="text"
                        required
                        value={transactionRef}
                        onChange={(e) => setTransactionRef(e.target.value)}
                        placeholder="Enter TX / TID reference"
                        className={`w-full px-3.5 py-2.5 rounded-xl border text-xs font-mono outline-none transition-colors ${
                          isLight
                            ? 'bg-white border-slate-300 focus:border-[#7C3AED] text-slate-900'
                            : 'bg-[#0F0B1B] border-white/15 focus:border-[#A855F7] text-white'
                        }`}
                      />
                    </div>

                    <div className="flex flex-col gap-1">
                      <label htmlFor="payment-date-input" className="text-xs font-bold">
                        Payment Date *
                      </label>
                      <input
                        id="payment-date-input"
                        type="date"
                        required
                        max={getTodayDateString()}
                        value={paymentDate}
                        onChange={(e) => setPaymentDate(e.target.value)}
                        className={`w-full px-3.5 py-2.5 rounded-xl border text-xs outline-none transition-colors ${
                          isLight
                            ? 'bg-white border-slate-300 focus:border-[#7C3AED] text-slate-900'
                            : 'bg-[#0F0B1B] border-white/15 focus:border-[#A855F7] text-white'
                        }`}
                      />
                    </div>
                  </div>

                  {/* Mandatory Screenshot Upload */}
                  <div className="flex flex-col gap-1.5">
                    <label className="text-xs font-bold flex items-center justify-between">
                      <span>Payment Screenshot / Receipt * (Required)</span>
                      <span className={`text-[10px] font-medium ${isLight ? 'text-slate-500' : 'text-[#9B94B2]'}`}>
                        JPG, PNG, or WebP
                      </span>
                    </label>

                    <input
                      ref={fileInputRef}
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      onChange={handleScreenshotChange}
                      className="hidden"
                    />

                    {screenshotDataUrl ? (
                      <div
                        className={`rounded-2xl border p-3 flex items-center justify-between gap-3 ${
                          isLight
                            ? 'bg-violet-50 border-violet-300'
                            : 'bg-[#7C3AED]/15 border-[#A855F7]/35'
                        }`}
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <img
                            src={screenshotDataUrl}
                            alt="Uploaded payment receipt"
                            className="w-14 h-14 rounded-xl object-cover border border-white/20 shrink-0"
                          />
                          <div className="min-w-0">
                            <div
                              className={`text-xs font-bold flex items-center gap-1 ${
                                isLight ? 'text-[#6D28D9]' : 'text-[#C084FC]'
                              }`}
                            >
                              <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                              <span>Receipt Attached</span>
                            </div>
                            <div className={`text-[11px] truncate ${isLight ? 'text-slate-600' : 'text-[#C8C2DA]'}`}>
                              {screenshotName || 'payment-receipt.jpg'}
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => fileInputRef.current?.click()}
                            className="px-2.5 py-1.5 rounded-lg border border-white/15 bg-white/10 text-[11px] font-semibold hover:bg-white/20 cursor-pointer"
                          >
                            Replace
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setScreenshotDataUrl(null);
                              setScreenshotName(null);
                            }}
                            aria-label="Remove screenshot"
                            className="p-1.5 rounded-lg border border-red-400/30 bg-red-500/10 text-red-400 hover:bg-red-500/20 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div
                        role="button"
                        tabIndex={0}
                        onClick={() => fileInputRef.current?.click()}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            fileInputRef.current?.click();
                          }
                        }}
                        onDragOver={(e) => {
                          e.preventDefault();
                          setDragOver(true);
                        }}
                        onDragLeave={() => setDragOver(false)}
                        onDrop={(e) => {
                          e.preventDefault();
                          setDragOver(false);
                          const f = e.dataTransfer.files?.[0];
                          if (f) void processScreenshotFile(f);
                        }}
                        className={`rounded-2xl border-2 border-dashed p-5 flex flex-col items-center justify-center text-center gap-2 cursor-pointer transition-colors ${
                          dragOver
                            ? 'border-[#A855F7] bg-[#7C3AED]/15'
                            : isLight
                              ? 'border-violet-300 bg-violet-50/40 hover:bg-violet-50'
                              : 'border-[#8B5CF6]/40 bg-[#120D22] hover:border-[#A855F7]'
                        }`}
                      >
                        {compressing ? (
                          <>
                            <Loader2 className="w-6 h-6 text-[#A855F7] animate-spin" />
                            <span className="text-xs font-semibold">Processing receipt image…</span>
                          </>
                        ) : (
                          <>
                            <div className="w-10 h-10 rounded-xl bg-[#7C3AED]/20 border border-[#8B5CF6]/40 flex items-center justify-center">
                              <ImagePlus className="w-5 h-5 text-[#A855F7]" />
                            </div>
                            <div className="text-xs font-bold">
                              Drag &amp; drop payment screenshot here or click to upload
                            </div>
                            <div className={`text-[11px] flex items-center gap-1 ${isLight ? 'text-slate-500' : 'text-[#9B94B2]'}`}>
                              <Upload className="w-3 h-3" />
                              <span>Required for Admin verification</span>
                            </div>
                          </>
                        )}
                      </div>
                    )}
                  </div>

                  {errorMsg && (
                    <div
                      role="alert"
                      className="rounded-xl border border-red-400/40 bg-red-500/15 px-3.5 py-2.5 text-xs text-red-300 flex items-start gap-2"
                    >
                      <AlertCircle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
                      <span>{errorMsg}</span>
                    </div>
                  )}

                  <div className={`rounded-xl border px-3 py-2 text-[11px] flex items-center gap-2 ${
                    isLight
                      ? 'bg-amber-50 border-amber-200 text-amber-900'
                      : 'bg-amber-500/10 border-amber-400/25 text-amber-200'
                  }`}>
                    <ShieldAlert className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                    <span>
                      Submission sets status to Pending Review. Premium activates only after Admin verification &amp; Give Access.
                    </span>
                  </div>

                  <button
                    type="submit"
                    disabled={submitting || compressing || !activeMethod}
                    data-testid="payment-submit-btn"
                    className="cv-keep-white w-full min-h-[48px] px-6 py-3 rounded-2xl bg-gradient-to-r from-[#6D28D9] via-[#7C3AED] to-[#A855F7] text-white font-extrabold uppercase tracking-wider text-xs sm:text-sm shadow-[0_12px_30px_-8px_rgba(124,58,237,0.65)] hover:brightness-110 disabled:opacity-55 disabled:cursor-not-allowed transition-all flex items-center justify-center gap-2 cursor-pointer"
                  >
                    {submitting ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        <span>Submitting Payment Request…</span>
                      </>
                    ) : (
                      <>
                        <CheckCircle2 className="w-4 h-4" />
                        <span>I&apos;M PAID — SUBMIT PAYMENT</span>
                      </>
                    )}
                  </button>
                </form>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
