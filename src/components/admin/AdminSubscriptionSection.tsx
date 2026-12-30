import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  CreditCard,
  Crown,
  Download,
  Edit3,
  ExternalLink,
  Eye,
  Gift,
  Image as ImageIcon,
  Link2,
  Loader2,
  Plus,
  QrCode,
  RefreshCw,
  Search,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Trash2,
  Upload,
  UserCheck,
  Wallet,
  X,
  XCircle
} from 'lucide-react';
import { auth } from '../../lib/firebase';
import {
  AdminUserLookupResultItem,
  giveFullAccessViaServer,
  listMembershipsForAdmin,
  lookupUsersForGiveAccessViaServer,
  saveSubscriptionPlans,
  subscribeMembershipConfig,
  subscribeSubscriptionPlans,
  updateMemberStatusViaServer
} from '../../services/membershipService';
import {
  compressPaymentScreenshot,
  fetchPaymentScreenshot,
  reviewPaymentRequestViaServer,
  savePaymentSettings,
  subscribeAllPaymentRequestsAdmin,
  subscribePaymentSettings
} from '../../services/paymentService';
import { uploadImageToCloudinary } from '../../services/storageService';
import type {
  MembershipConfig,
  MembershipEntitlement,
  PaymentMethodConfig,
  PaymentMethodKind,
  PaymentRequestRecord,
  PaymentScreenshotRecord,
  PaymentSettings,
  SubscriptionPlan
} from '../../types/membership';
import {
  DEFAULT_BASIC_PLAN_BENEFITS,
  DEFAULT_MEMBERSHIP_CONFIG,
  DEFAULT_PAYMENT_SETTINGS,
  DEFAULT_PREMIUM_DURATION_DAYS,
  DEFAULT_PREMIUM_PLAN_NAME,
  DEFAULT_PREMIUM_PRICE_PKR,
  buildDefaultSubscriptionPlans,
  formatMembershipDate,
  formatPlanPrice,
  normalizePaymentSettings,
  sanitizeHttpsExternalUrl,
  sanitizeHttpsImageUrl
} from '../../utils/membershipPermissions';

type SubscriptionSubTab = 'methods' | 'plan' | 'requests' | 'give-access';
type RequestFilter = 'pending_verification' | 'approved' | 'rejected' | 'all';

interface MethodDraftState {
  id: string;
  isNew: boolean;
  name: string;
  kind: PaymentMethodKind;
  otherTypeLabel: string;
  recipientName: string;
  accountNumber: string;
  accountDetails: string;
  externalUrl: string;
  referenceLabel: string;
  instructions: string;
  currency: string;
  logoUrl: string;
  qrUrl: string;
  enabled: boolean;
}

function createEmptyMethodDraft(): MethodDraftState {
  return {
    id: `method_${Date.now().toString(36)}`,
    isNew: true,
    name: '',
    kind: 'qr',
    otherTypeLabel: '',
    recipientName: '',
    accountNumber: '',
    accountDetails: '',
    externalUrl: '',
    referenceLabel: '',
    instructions:
      'Send the exact plan amount, then upload a clear payment screenshot and submit your transaction reference below.',
    currency: 'PKR',
    logoUrl: '',
    qrUrl: '',
    enabled: true
  };
}

function draftFromMethod(method: PaymentMethodConfig): MethodDraftState {
  return {
    id: method.id,
    isNew: false,
    name: method.name,
    kind: method.kind,
    otherTypeLabel: method.otherTypeLabel || '',
    recipientName: method.recipientName || '',
    accountNumber: method.accountNumber || '',
    accountDetails: method.accountDetails || '',
    externalUrl: method.externalUrl || '',
    referenceLabel: method.referenceLabel || '',
    instructions: method.instructions || '',
    currency: method.currency || 'PKR',
    logoUrl: method.logoUrl || '',
    qrUrl: method.qrUrl || '',
    enabled: method.enabled
  };
}

function mergeMethodsIntoPaymentSettings(
  current: PaymentSettings,
  methods: PaymentMethodConfig[]
): PaymentSettings {
  const ordered = methods.map((m, idx) => ({ ...m, order: idx }));
  const jc = ordered.find((m) => m.id === 'jazzcash');
  const ep = ordered.find((m) => m.id === 'easypaisa');

  return normalizePaymentSettings({
    ...current,
    ...(jc
      ? {
          jazzcashEnabled: jc.enabled,
          jazzcashRecipientName: jc.recipientName || '',
          jazzcashAccountNumber: jc.accountNumber || '',
          jazzcashQrUrl: jc.qrUrl || '',
          jazzcashInstructions: jc.instructions || current.jazzcashInstructions
        }
      : { jazzcashEnabled: false }),
    ...(ep
      ? {
          easypaisaEnabled: ep.enabled,
          easypaisaRecipientName: ep.recipientName || '',
          easypaisaAccountNumber: ep.accountNumber || '',
          easypaisaQrUrl: ep.qrUrl || '',
          easypaisaInstructions: ep.instructions || current.easypaisaInstructions
        }
      : { easypaisaEnabled: false }),
    methods: ordered
  });
}

async function uploadAdminImageWithFallback(
  file: File,
  onProgress?: (pct: number) => void
): Promise<{ ok: true; url: string; via: 'cloudinary' | 'inline' } | { ok: false; error: string }> {
  try {
    const secureUrl = await uploadImageToCloudinary(file, 'posters', undefined, onProgress);
    const clean = sanitizeHttpsImageUrl(secureUrl);
    if (clean) {
      return { ok: true, url: clean, via: 'cloudinary' };
    }
  } catch {
    // Fall back to compressed data URL below so admins are never blocked if Cloudinary preset isn't configured
  }

  const compressed = await compressPaymentScreenshot(file);
  if (!compressed.ok) {
    return { ok: false, error: compressed.error };
  }
  const cleanDataUrl = sanitizeHttpsImageUrl(compressed.dataUrl);
  if (!cleanDataUrl) {
    return {
      ok: false,
      error: 'Processed image exceeded size limit. Please select a smaller PNG/JPG image.'
    };
  }
  return { ok: true, url: cleanDataUrl, via: 'inline' };
}

export const AdminSubscriptionSection: React.FC = () => {
  const [subTab, setSubTab] = useState<SubscriptionSubTab>('methods');

  const [paymentSettings, setPaymentSettings] = useState<PaymentSettings>(DEFAULT_PAYMENT_SETTINGS);
  const [membershipConfig, setMembershipConfig] = useState<MembershipConfig>(
    DEFAULT_MEMBERSHIP_CONFIG
  );
  const [plans, setPlans] = useState<SubscriptionPlan[]>(() =>
    buildDefaultSubscriptionPlans(DEFAULT_MEMBERSHIP_CONFIG)
  );
  const [paymentRequests, setPaymentRequests] = useState<PaymentRequestRecord[]>([]);
  const [entitlements, setEntitlements] = useState<MembershipEntitlement[]>([]);
  const [loadingMembers, setLoadingMembers] = useState(false);

  const [notice, setNotice] = useState<{
    type: 'success' | 'error' | 'info';
    text: string;
    actionEmail?: string;
  } | null>(null);

  // Payment Methods state
  const [editingMethod, setEditingMethod] = useState<MethodDraftState | null>(null);
  const [savingMethods, setSavingMethods] = useState(false);
  const [uploadingLogo, setUploadingLogo] = useState(false);
  const [uploadingQr, setUploadingQr] = useState(false);
  const [previewMethodId, setPreviewMethodId] = useState<string>('jazzcash');
  const [pendingDeleteMethodId, setPendingDeleteMethodId] = useState<string | null>(null);

  // Single Plan Management state
  const [editingPlan, setEditingPlan] = useState(false);
  const [planNameDraft, setPlanNameDraft] = useState(DEFAULT_PREMIUM_PLAN_NAME);
  const [planPriceDraft, setPlanPriceDraft] = useState(String(DEFAULT_PREMIUM_PRICE_PKR));
  const [planDurationDraft, setPlanDurationDraft] = useState(String(DEFAULT_PREMIUM_DURATION_DAYS));
  const [planBenefitsText, setPlanBenefitsText] = useState(DEFAULT_BASIC_PLAN_BENEFITS.join('\n'));
  const [savingPlan, setSavingPlan] = useState(false);

  // Payment Requests state
  const [requestFilter, setRequestFilter] = useState<RequestFilter>('pending_verification');
  const [requestSearch, setRequestSearch] = useState('');
  const [selectedRequest, setSelectedRequest] = useState<PaymentRequestRecord | null>(null);
  const [receiptCache, setReceiptCache] = useState<Record<string, PaymentScreenshotRecord | null>>(
    {}
  );
  const [loadingReceiptId, setLoadingReceiptId] = useState<string | null>(null);
  const [rejectingRequestId, setRejectingRequestId] = useState<string | null>(null);
  const [rejectionReason, setRejectionReason] = useState('');
  const [reviewingRequestId, setReviewingRequestId] = useState<string | null>(null);

  // Give Access state
  const [userSearchQuery, setUserSearchQuery] = useState('');
  const [searchingUsers, setSearchingUsers] = useState(false);
  const [lookupResults, setLookupResults] = useState<AdminUserLookupResultItem[]>([]);
  const [lookupExecuted, setLookupExecuted] = useState(false);
  const [grantingUserId, setGrantingUserId] = useState<string | null>(null);
  const [activationSuccess, setActivationSuccess] = useState<{
    userName: string;
    planName: string;
    startedAt: string;
    expiresAt: string;
    entitlements: string[];
  } | null>(null);
  const [memberActionId, setMemberActionId] = useState<string | null>(null);
  const [revokeTargetUid, setRevokeTargetUid] = useState<string | null>(null);
  const [revokeReason, setRevokeReason] = useState('');
  const [userProfileCache, setUserProfileCache] = useState<
    Record<string, { name: string; email: string; photoURL?: string }>
  >({});

  // Subscriptions to Firestore
  useEffect(() => {
    const unsubPay = subscribePaymentSettings((settings) => {
      setPaymentSettings(settings);
      if (settings.methods.length > 0) {
        setPreviewMethodId((prev) =>
          settings.methods.some((m) => m.id === prev) ? prev : settings.methods[0].id
        );
      }
    });
    const unsubCfg = subscribeMembershipConfig((cfg) => {
      setMembershipConfig(cfg);
    });
    const unsubReqs = subscribeAllPaymentRequestsAdmin((rows) => {
      setPaymentRequests(rows);
    });
    return () => {
      unsubPay();
      unsubCfg();
      unsubReqs();
    };
  }, []);

  useEffect(() => {
    const unsubPlans = subscribeSubscriptionPlans(membershipConfig, (nextPlans) => {
      const single = nextPlans.filter((p) => p.id === 'premium_monthly');
      setPlans(single.length > 0 ? single : buildDefaultSubscriptionPlans(membershipConfig));
    });
    return unsubPlans;
  }, [membershipConfig]);

  const primaryPlan = useMemo<SubscriptionPlan>(() => {
    return (
      plans.find((p) => p.id === 'premium_monthly') ||
      plans[0] ||
      buildDefaultSubscriptionPlans(membershipConfig)[0]
    );
  }, [plans, membershipConfig]);

  const loadEntitlements = useCallback(async () => {
    setLoadingMembers(true);
    try {
      const rows = await listMembershipsForAdmin();
      setEntitlements(rows);
    } catch {
      // Non-fatal
    } finally {
      setLoadingMembers(false);
    }
  }, []);

  const runUserLookup = useCallback(async (queryText: string) => {
    const fbUser = auth.currentUser;
    if (!fbUser) return;
    setSearchingUsers(true);
    try {
      const token = await fbUser.getIdToken();
      const res = await lookupUsersForGiveAccessViaServer(queryText, token);
      if (res.ok) {
        setLookupResults(res.users);
        setLookupExecuted(true);
        setUserProfileCache((prev) => {
          const next = { ...prev };
          for (const u of res.users) {
            next[u.uid] = {
              name: u.profileName || next[u.uid]?.name || 'CINEVERSE User',
              email: u.email || next[u.uid]?.email || '',
              photoURL: u.photoURL || next[u.uid]?.photoURL
            };
          }
          return next;
        });
      } else {
        setNotice({ type: 'error', text: res.message });
      }
    } finally {
      setSearchingUsers(false);
    }
  }, []);

  useEffect(() => {
    void loadEntitlements();
    void runUserLookup('');
  }, [loadEntitlements, runUserLookup]);

  const loadReceipt = useCallback(
    async (requestId: string) => {
      if (receiptCache[requestId] !== undefined) return;
      setLoadingReceiptId(requestId);
      try {
        const rec = await fetchPaymentScreenshot(requestId);
        setReceiptCache((prev) => ({ ...prev, [requestId]: rec }));
      } catch {
        setReceiptCache((prev) => ({ ...prev, [requestId]: null }));
      } finally {
        setLoadingReceiptId(null);
      }
    },
    [receiptCache]
  );

  // Derived metrics
  const activeMethodsCount = useMemo(
    () => paymentSettings.methods.filter((m) => m.enabled).length,
    [paymentSettings.methods]
  );
  const pendingCount = useMemo(
    () => paymentRequests.filter((r) => r.status === 'pending_verification').length,
    [paymentRequests]
  );
  const approvedAwaitingAccessList = useMemo(
    () =>
      paymentRequests.filter((r) => r.status === 'approved' && r.accessGranted !== true),
    [paymentRequests]
  );
  const activePremiumUsersList = useMemo(() => {
    const now = Date.now();
    return entitlements.filter((e) => {
      const isPrem = e.tier === 'premium' || e.tier === 'basic';
      const activeStat = e.status === 'active' || e.status === 'cancelled';
      const notExpired = !e.expiresAt || Date.parse(e.expiresAt) > now;
      return isPrem && activeStat && notExpired;
    });
  }, [entitlements]);

  const managedUsersList = useMemo(() => {
    return [...entitlements]
      .filter((e) => e.tier === 'premium' || e.tier === 'basic' || e.status === 'revoked' || e.status === 'expired')
      .sort((a, b) => {
        const order = (st: string) => (st === 'active' ? 0 : st === 'expired' ? 1 : 2);
        return order(a.status) - order(b.status);
      });
  }, [entitlements]);

  // Payment Methods Handlers
  const handleUploadMethodAsset = async (
    file: File,
    target: 'logo' | 'qr'
  ) => {
    if (!editingMethod) return;
    if (target === 'logo') setUploadingLogo(true);
    else setUploadingQr(true);
    try {
      const res = await uploadAdminImageWithFallback(file);
      if (!res.ok) {
        setNotice({ type: 'error', text: res.error });
        return;
      }
      setEditingMethod((prev) =>
        prev
          ? {
              ...prev,
              ...(target === 'logo' ? { logoUrl: res.url } : { qrUrl: res.url })
            }
          : null
      );
      setNotice({
        type: 'success',
        text:
          res.via === 'cloudinary'
            ? `${target === 'logo' ? 'Logo' : 'QR Code'} uploaded to Cloudinary.`
            : `${target === 'logo' ? 'Logo' : 'QR Code'} prepared and attached.`
      });
    } finally {
      if (target === 'logo') setUploadingLogo(false);
      else setUploadingQr(false);
    }
  };

  const handleSaveMethodDraft = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingMethod) return;
    const cleanName = editingMethod.name.trim();
    if (!cleanName) {
      setNotice({ type: 'error', text: 'Please enter a payment method name.' });
      return;
    }

    if (editingMethod.kind === 'link') {
      const cleanLink = sanitizeHttpsExternalUrl(editingMethod.externalUrl);
      if (!cleanLink) {
        setNotice({
          type: 'error',
          text: 'Payment Link methods require a valid HTTPS URL (starting with https://).'
        });
        return;
      }
    }

    setSavingMethods(true);
    try {
      const slugBase = cleanName
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '_')
        .replace(/^_+|_+$/g, '')
        .slice(0, 28);
      const nextId = editingMethod.isNew
        ? slugBase && !paymentSettings.methods.some((m) => m.id === slugBase)
          ? slugBase
          : `${slugBase || 'method'}_${Date.now().toString(36)}`
        : editingMethod.id;

      const nextMethod: PaymentMethodConfig = {
        id: nextId,
        name: cleanName.slice(0, 48),
        kind: editingMethod.kind,
        ...(editingMethod.kind === 'other' && editingMethod.otherTypeLabel.trim()
          ? { otherTypeLabel: editingMethod.otherTypeLabel.trim().slice(0, 40) }
          : {}),
        logoUrl: sanitizeHttpsImageUrl(editingMethod.logoUrl),
        ...(editingMethod.externalUrl.trim()
          ? { externalUrl: sanitizeHttpsExternalUrl(editingMethod.externalUrl) }
          : {}),
        ...(editingMethod.qrUrl.trim()
          ? { qrUrl: sanitizeHttpsImageUrl(editingMethod.qrUrl) }
          : {}),
        recipientName: editingMethod.recipientName.trim().slice(0, 80),
        accountNumber: editingMethod.accountNumber.trim().slice(0, 80),
        accountDetails: editingMethod.accountDetails.trim().slice(0, 160),
        referenceLabel: editingMethod.referenceLabel.trim().slice(0, 80),
        instructions: editingMethod.instructions.trim().slice(0, 400),
        currency: editingMethod.currency.trim().toUpperCase().slice(0, 6) || 'PKR',
        enabled: editingMethod.enabled,
        order: paymentSettings.methods.length
      };

      const existingIdx = paymentSettings.methods.findIndex((m) => m.id === nextId);
      const nextList =
        existingIdx >= 0
          ? paymentSettings.methods.map((m, idx) =>
              idx === existingIdx ? { ...nextMethod, order: idx } : m
            )
          : [...paymentSettings.methods, nextMethod];

      const merged = mergeMethodsIntoPaymentSettings(paymentSettings, nextList);
      const saved = await savePaymentSettings(merged);
      setPaymentSettings(saved);
      setPreviewMethodId(nextId);
      setEditingMethod(null);
      setNotice({
        type: 'success',
        text: `Payment method "${nextMethod.name}" saved and synced to the public Payment Form.`
      });
    } catch (err) {
      setNotice({
        type: 'error',
        text: err instanceof Error ? err.message : 'Unable to save payment method.'
      });
    } finally {
      setSavingMethods(false);
    }
  };

  const handleToggleMethodActive = async (methodId: string) => {
    setSavingMethods(true);
    try {
      const nextList = paymentSettings.methods.map((m) =>
        m.id === methodId ? { ...m, enabled: !m.enabled } : m
      );
      const merged = mergeMethodsIntoPaymentSettings(paymentSettings, nextList);
      const saved = await savePaymentSettings(merged);
      setPaymentSettings(saved);
      const updated = saved.methods.find((m) => m.id === methodId);
      setNotice({
        type: 'success',
        text: `${updated?.name || 'Payment method'} is now ${
          updated?.enabled ? 'Active' : 'Inactive'
        }.`
      });
    } catch (err) {
      setNotice({
        type: 'error',
        text: err instanceof Error ? err.message : 'Unable to update payment method status.'
      });
    } finally {
      setSavingMethods(false);
    }
  };

  const handleConfirmDeleteMethod = async (methodId: string) => {
    setSavingMethods(true);
    try {
      const nextList = paymentSettings.methods.filter((m) => m.id !== methodId);
      const merged = mergeMethodsIntoPaymentSettings(paymentSettings, nextList);
      const saved = await savePaymentSettings(merged);
      setPaymentSettings(saved);
      setPendingDeleteMethodId(null);
      if (editingMethod?.id === methodId) setEditingMethod(null);
      setNotice({ type: 'success', text: 'Payment method deleted.' });
    } catch (err) {
      setNotice({
        type: 'error',
        text: err instanceof Error ? err.message : 'Unable to delete payment method.'
      });
    } finally {
      setSavingMethods(false);
    }
  };

  // Plan Management Handlers
  const openEditPlanForm = () => {
    setPlanNameDraft(primaryPlan.name || DEFAULT_PREMIUM_PLAN_NAME);
    setPlanPriceDraft(String(primaryPlan.price ?? DEFAULT_PREMIUM_PRICE_PKR));
    setPlanDurationDraft(String(primaryPlan.durationDays || DEFAULT_PREMIUM_DURATION_DAYS));
    setPlanBenefitsText((primaryPlan.benefits || DEFAULT_BASIC_PLAN_BENEFITS).join('\n'));
    setEditingPlan(true);
  };

  const handleSaveSinglePlan = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsedPrice = Number.parseFloat(planPriceDraft);
    const parsedDays = Number.parseInt(planDurationDraft, 10);
    if (!planNameDraft.trim()) {
      setNotice({ type: 'error', text: 'Plan name is required.' });
      return;
    }
    if (!Number.isFinite(parsedPrice) || parsedPrice <= 0) {
      setNotice({ type: 'error', text: 'Enter a valid plan price greater than 0.' });
      return;
    }
    if (!Number.isFinite(parsedDays) || parsedDays < 1 || parsedDays > 366) {
      setNotice({ type: 'error', text: 'Validity days must be between 1 and 366.' });
      return;
    }

    const benefits = planBenefitsText
      .split('\n')
      .map((b) => b.trim())
      .filter(Boolean)
      .slice(0, 8);

    setSavingPlan(true);
    try {
      const updatedPlan: SubscriptionPlan = {
        ...primaryPlan,
        id: 'premium_monthly',
        slug: 'cineverse-premium-access',
        name: planNameDraft.trim(),
        price: parsedPrice,
        currency: 'PKR',
        durationDays: parsedDays,
        downloadAllowed: true,
        tierLevel: 'premium',
        benefits: benefits.length > 0 ? benefits : [...DEFAULT_BASIC_PLAN_BENEFITS]
      };
      const saved = await saveSubscriptionPlans([updatedPlan], membershipConfig);
      setPlans(saved);
      setEditingPlan(false);
      setNotice({
        type: 'success',
        text: `${updatedPlan.name} (${formatPlanPrice(updatedPlan.price, updatedPlan.currency, updatedPlan.availability)} / ${updatedPlan.durationDays} Days) saved.`
      });
    } catch (err) {
      setNotice({
        type: 'error',
        text: err instanceof Error ? err.message : 'Unable to save plan settings.'
      });
    } finally {
      setSavingPlan(false);
    }
  };

  const handleTogglePlanActive = async () => {
    setSavingPlan(true);
    try {
      const nextEnabled = !(primaryPlan.enabled && primaryPlan.availability !== 'paused');
      const updatedPlan: SubscriptionPlan = {
        ...primaryPlan,
        id: 'premium_monthly',
        enabled: nextEnabled,
        availability: nextEnabled ? 'available' : 'paused'
      };
      const saved = await saveSubscriptionPlans([updatedPlan], membershipConfig);
      setPlans(saved);
      setNotice({
        type: 'success',
        text: `${updatedPlan.name} is now ${nextEnabled ? 'Active' : 'Paused'}.`
      });
    } catch (err) {
      setNotice({
        type: 'error',
        text: err instanceof Error ? err.message : 'Unable to toggle plan status.'
      });
    } finally {
      setSavingPlan(false);
    }
  };

  // Payment Requests Review Handlers (Approve MUST NOT auto-grant Premium!)
  const filteredRequests = useMemo(() => {
    const q = requestSearch.trim().toLowerCase();
    return paymentRequests.filter((r) => {
      if (requestFilter !== 'all' && r.status !== requestFilter) return false;
      if (!q) return true;
      return (
        r.profileName.toLowerCase().includes(q) ||
        r.userEmail.toLowerCase().includes(q) ||
        r.transactionRef.toLowerCase().includes(q) ||
        r.senderAccountName.toLowerCase().includes(q) ||
        (r.paymentMethodLabel || r.paymentMethod).toLowerCase().includes(q)
      );
    });
  }, [paymentRequests, requestFilter, requestSearch]);

  const handleApproveRequest = async (reqItem: PaymentRequestRecord) => {
    const fbUser = auth.currentUser;
    if (!fbUser) return;
    setReviewingRequestId(reqItem.id);
    try {
      const token = await fbUser.getIdToken();
      const res = await reviewPaymentRequestViaServer(reqItem.id, 'approve', token);
      if (!res.ok) {
        setNotice({ type: 'error', text: res.message });
        return;
      }
      setNotice({
        type: 'success',
        text: `Payment approved for ${reqItem.profileName || reqItem.userEmail}! Open the Give Access tab to activate their Premium access.`,
        actionEmail: reqItem.userEmail || reqItem.profileName
      });
      setSelectedRequest((prev) =>
        prev?.id === reqItem.id ? { ...prev, status: 'approved', accessGranted: false } : prev
      );
    } finally {
      setReviewingRequestId(null);
    }
  };

  const handleRejectRequest = async (reqItem: PaymentRequestRecord) => {
    const cleanReason = rejectionReason.trim();
    if (cleanReason.length < 4) {
      setNotice({
        type: 'error',
        text: 'Please provide a brief rejection reason (at least 4 characters).'
      });
      return;
    }
    const fbUser = auth.currentUser;
    if (!fbUser) return;
    setReviewingRequestId(reqItem.id);
    try {
      const token = await fbUser.getIdToken();
      const res = await reviewPaymentRequestViaServer(reqItem.id, 'reject', token, cleanReason);
      if (!res.ok) {
        setNotice({ type: 'error', text: res.message });
        return;
      }
      setRejectingRequestId(null);
      setRejectionReason('');
      setSelectedRequest((prev) =>
        prev?.id === reqItem.id
          ? { ...prev, status: 'rejected', rejectionReason: cleanReason }
          : prev
      );
      setNotice({
        type: 'info',
        text: `Payment request rejected and notification sent to ${reqItem.userEmail}.`
      });
    } finally {
      setReviewingRequestId(null);
    }
  };

  // Give Access & Revoke/Extend Handlers
  const handleGiveFullAccess = async (targetUserId: string, paymentRequestId: string, displayLabel: string) => {
    if (grantingUserId) return;
    const fbUser = auth.currentUser;
    if (!fbUser) {
      setNotice({ type: 'error', text: 'Admin session expired. Please sign in again.' });
      return;
    }
    setActivationSuccess(null);
    setGrantingUserId(targetUserId);
    try {
      const token = await fbUser.getIdToken();
      const res = await giveFullAccessViaServer(targetUserId, paymentRequestId, token);
      if (!res.ok) {
        setNotice({ type: 'error', text: res.message });
        return;
      }
      const grantedList =
        res.grantedEntitlements && res.grantedEntitlements.length > 0
          ? res.grantedEntitlements
          : ['Movie & Series Downloads', 'AFTER DARK 18+ Section'];
      setActivationSuccess({
        userName: displayLabel,
        planName: res.planName,
        startedAt: res.startedAt,
        expiresAt: res.expiresAt,
        entitlements: grantedList
      });
      setSelectedRequest((prev) =>
        prev?.id === paymentRequestId ? { ...prev, accessGranted: true } : prev
      );
      setNotice({
        type: 'success',
        text: `Premium Access Activated Successfully! ${displayLabel} — ${res.planName} active until ${formatMembershipDate(res.expiresAt)}.`
      });
      await Promise.all([runUserLookup(userSearchQuery), loadEntitlements()]);
    } finally {
      setGrantingUserId(null);
    }
  };

  const handleMemberExtend = async (targetUid: string) => {
    const fbUser = auth.currentUser;
    if (!fbUser) return;
    setMemberActionId(targetUid);
    try {
      const token = await fbUser.getIdToken();
      const res = await updateMemberStatusViaServer(targetUid, 'extend', token, {
        durationDays: primaryPlan.durationDays || 30,
        reason: 'Extended by administrator (+30 days)'
      });
      if (!res.ok) {
        setNotice({ type: 'error', text: res.message });
        return;
      }
      setNotice({
        type: 'success',
        text: `Extended Premium validity by ${primaryPlan.durationDays || 30} days.`
      });
      await Promise.all([loadEntitlements(), runUserLookup(userSearchQuery)]);
    } finally {
      setMemberActionId(null);
    }
  };

  const handleMemberRevoke = async (targetUid: string) => {
    const fbUser = auth.currentUser;
    if (!fbUser) return;
    setMemberActionId(targetUid);
    try {
      const token = await fbUser.getIdToken();
      const res = await updateMemberStatusViaServer(targetUid, 'revoke', token, {
        reason: revokeReason.trim() || 'Premium access revoked by administrator.'
      });
      if (!res.ok) {
        setNotice({ type: 'error', text: res.message });
        return;
      }
      setRevokeTargetUid(null);
      setRevokeReason('');
      setNotice({
        type: 'info',
        text: 'Premium Downloads and After Dark 18+ access immediately revoked for user.'
      });
      await Promise.all([loadEntitlements(), runUserLookup(userSearchQuery)]);
    } finally {
      setMemberActionId(null);
    }
  };

  const jumpToGiveAccessWithSearch = (queryValue: string) => {
    setSubTab('give-access');
    setUserSearchQuery(queryValue);
    void runUserLookup(queryValue);
  };

  const previewMethod = useMemo(() => {
    return (
      paymentSettings.methods.find((m) => m.id === previewMethodId) ||
      paymentSettings.methods[0] ||
      null
    );
  }, [paymentSettings.methods, previewMethodId]);

  const resolveDisplayIdentity = (uid: string) => {
    const cached = userProfileCache[uid];
    if (cached) return cached;
    const reqMatch = paymentRequests.find((r) => r.userId === uid);
    if (reqMatch) {
      return { name: reqMatch.profileName || 'CINEVERSE User', email: reqMatch.userEmail };
    }
    return { name: 'CINEVERSE User', email: uid };
  };

  return (
    <div className="flex flex-col gap-6" data-testid="admin-subscription-section">
      {/* Section Header */}
      <div className="relative overflow-hidden p-5 sm:p-6 rounded-3xl border border-[#8B5CF6]/35 bg-gradient-to-br from-[#1A1032]/90 via-[#110C22]/95 to-[#0B0816] text-white shadow-xl">
        <div className="absolute -right-12 -top-12 w-56 h-56 rounded-full bg-[#8B5CF6]/20 blur-3xl pointer-events-none" />
        <div className="relative flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex items-start gap-3.5">
            <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-[#7C3AED] to-[#A855F7] flex items-center justify-center shadow-lg shadow-[#7C3AED]/35 shrink-0">
              <Crown className="w-6 h-6 text-amber-300" />
            </div>
            <div>
              <h1 className="text-xl sm:text-2xl font-black tracking-tight font-space-grotesk text-white">
                Subscription Section
              </h1>
              <p className="text-xs sm:text-sm text-[#C4BED2] mt-0.5">
                Manage payment methods, CINEVERSE PREMIUM ACCESS plan, payment requests, and manual Give Access control.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setSubTab('methods');
                setEditingMethod(createEmptyMethodDraft());
              }}
              className="cv-admin-keep-white min-h-[40px] px-4 py-2 rounded-xl bg-gradient-to-r from-[#7C3AED] to-[#9333EA] text-white text-xs font-bold flex items-center gap-1.5 shadow-lg shadow-[#7C3AED]/30 hover:brightness-110 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Add Method</span>
            </button>
          </div>
        </div>

        {/* 4 Summary KPI Tiles */}
        <div className="relative grid grid-cols-2 lg:grid-cols-4 gap-3 mt-5">
          <button
            type="button"
            onClick={() => setSubTab('methods')}
            className="p-3.5 rounded-2xl bg-white/[0.04] hover:bg-white/[0.07] border border-white/10 text-left transition-colors cursor-pointer"
          >
            <div className="flex items-center justify-between text-[11px] text-[#C4BED2] font-semibold">
              <span>Payment Methods</span>
              <CreditCard className="w-4 h-4 text-[#A78BFA]" />
            </div>
            <div className="text-2xl font-black text-white mt-1 tabular-nums">{activeMethodsCount}</div>
            <div className="text-[11px] text-emerald-400 font-semibold">Active on checkout</div>
          </button>

          <button
            type="button"
            onClick={() => setSubTab('plan')}
            className="p-3.5 rounded-2xl bg-white/[0.04] hover:bg-white/[0.07] border border-white/10 text-left transition-colors cursor-pointer"
          >
            <div className="flex items-center justify-between text-[11px] text-[#C4BED2] font-semibold">
              <span>Active Plan</span>
              <Crown className="w-4 h-4 text-amber-400" />
            </div>
            <div className="text-2xl font-black text-amber-400 mt-1 tabular-nums">
              {formatPlanPrice(primaryPlan.price, primaryPlan.currency, primaryPlan.availability)}
            </div>
            <div className="text-[11px] text-[#C4BED2] font-semibold truncate">
              {primaryPlan.durationDays} Days · Single Plan
            </div>
          </button>

          <button
            type="button"
            onClick={() => setSubTab('requests')}
            className="p-3.5 rounded-2xl bg-white/[0.04] hover:bg-white/[0.07] border border-white/10 text-left transition-colors cursor-pointer"
          >
            <div className="flex items-center justify-between text-[11px] text-[#C4BED2] font-semibold">
              <span>Pending Requests</span>
              <Clock className="w-4 h-4 text-amber-300" />
            </div>
            <div className="text-2xl font-black text-white mt-1 tabular-nums">{pendingCount}</div>
            <div className="text-[11px] text-amber-300 font-semibold">Awaiting receipt review</div>
          </button>

          <button
            type="button"
            onClick={() => setSubTab('give-access')}
            className="p-3.5 rounded-2xl bg-white/[0.04] hover:bg-white/[0.07] border border-white/10 text-left transition-colors cursor-pointer"
          >
            <div className="flex items-center justify-between text-[11px] text-[#C4BED2] font-semibold">
              <span>Active Premium Users</span>
              <UserCheck className="w-4 h-4 text-emerald-400" />
            </div>
            <div className="text-2xl font-black text-white mt-1 tabular-nums">
              {activePremiumUsersList.length}
            </div>
            <div className="text-[11px] text-sky-300 font-semibold">
              {approvedAwaitingAccessList.length} approved waiting grant
            </div>
          </button>
        </div>
      </div>

      {/* Exact 4 Sub-Tabs Bar */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1 scrollbar-none">
        <button
          type="button"
          onClick={() => setSubTab('methods')}
          className={`px-4 py-2.5 rounded-xl text-xs font-bold flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer transition-all ${
            subTab === 'methods' ? 'cv-admin-btn-primary' : 'cv-admin-btn-secondary'
          }`}
        >
          <Wallet className="w-4 h-4" />
          <span>Payment Methods</span>
        </button>

        <button
          type="button"
          onClick={() => setSubTab('plan')}
          className={`px-4 py-2.5 rounded-xl text-xs font-bold flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer transition-all ${
            subTab === 'plan' ? 'cv-admin-btn-primary' : 'cv-admin-btn-secondary'
          }`}
        >
          <Crown className="w-4 h-4" />
          <span>Plan Management</span>
        </button>

        <button
          type="button"
          onClick={() => setSubTab('requests')}
          className={`px-4 py-2.5 rounded-xl text-xs font-bold flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer transition-all ${
            subTab === 'requests' ? 'cv-admin-btn-primary' : 'cv-admin-btn-secondary'
          }`}
        >
          <CreditCard className="w-4 h-4" />
          <span>Payment Requests</span>
          {pendingCount > 0 && (
            <span className="px-2 py-0.5 rounded-full bg-amber-500 text-slate-950 text-[10px] font-black tabular-nums">
              {pendingCount}
            </span>
          )}
        </button>

        <button
          type="button"
          onClick={() => setSubTab('give-access')}
          className={`px-4 py-2.5 rounded-xl text-xs font-bold flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer transition-all ${
            subTab === 'give-access' ? 'cv-admin-btn-primary' : 'cv-admin-btn-secondary'
          }`}
        >
          <Gift className="w-4 h-4" />
          <span>Give Access</span>
          {approvedAwaitingAccessList.length > 0 && (
            <span className="px-2 py-0.5 rounded-full bg-emerald-400 text-slate-950 text-[10px] font-black tabular-nums">
              {approvedAwaitingAccessList.length}
            </span>
          )}
        </button>
      </div>

      {/* Feedback Banner */}
      {notice && (
        <div
          className={`p-3.5 rounded-2xl border text-xs flex flex-wrap items-center justify-between gap-3 ${
            notice.type === 'success'
              ? 'bg-emerald-500/15 border-emerald-500/35 text-emerald-400'
              : notice.type === 'error'
                ? 'bg-rose-500/15 border-rose-500/35 text-rose-400'
                : 'bg-sky-500/15 border-sky-500/35 text-sky-300'
          }`}
        >
          <div className="flex items-center gap-2 min-w-0 flex-1">
            {notice.type === 'error' ? (
              <ShieldAlert className="w-4 h-4 shrink-0" />
            ) : (
              <CheckCircle2 className="w-4 h-4 shrink-0" />
            )}
            <span>{notice.text}</span>
          </div>
          <div className="flex items-center gap-2">
            {notice.actionEmail && (
              <button
                type="button"
                onClick={() => {
                  jumpToGiveAccessWithSearch(notice.actionEmail || '');
                  setNotice(null);
                }}
                className="px-3 py-1.5 rounded-lg bg-emerald-500 text-slate-950 font-extrabold text-[11px] hover:brightness-110 cursor-pointer"
              >
                Go to Give Access →
              </button>
            )}
            <button
              type="button"
              onClick={() => setNotice(null)}
              className="p-1 rounded-lg hover:bg-white/10 cursor-pointer"
              aria-label="Dismiss message"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* TAB 1: PAYMENT METHODS */}
      {subTab === 'methods' && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
          {/* Left: Methods List & Add/Edit Form */}
          <div className="xl:col-span-8 flex flex-col gap-5">
            <div className="p-5 sm:p-6 rounded-3xl cv-admin-card flex flex-col gap-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-lg font-extrabold cv-admin-text-main font-space-grotesk">
                    Configured Payment Methods
                  </h2>
                  <p className="text-xs cv-admin-text-muted mt-0.5">
                    Add, edit, toggle, or upload Logos &amp; QR codes. Active methods immediately appear on the public Payment Form.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setEditingMethod(createEmptyMethodDraft())}
                  className="px-4 py-2 rounded-xl cv-admin-btn-primary text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  <span>Add Payment Method</span>
                </button>
              </div>

              {paymentSettings.methods.length === 0 ? (
                <div className="p-8 rounded-2xl cv-admin-surface border text-center text-xs cv-admin-text-muted">
                  No payment methods configured yet. Click &quot;Add Payment Method&quot; to add JazzCash, Easypaisa, Bank Transfer, or a custom payment option.
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {paymentSettings.methods.map((method) => (
                    <div
                      key={method.id}
                      onClick={() => setPreviewMethodId(method.id)}
                      className={`p-4 rounded-2xl cv-admin-surface border transition-all cursor-pointer flex flex-col gap-3 ${
                        previewMethodId === method.id
                          ? 'border-[#8B5CF6] ring-1 ring-[#8B5CF6]/40'
                          : 'hover:border-[#8B5CF6]/45'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex items-center gap-3 min-w-0">
                          {method.logoUrl ? (
                            <img
                              src={method.logoUrl}
                              alt={method.name}
                              className="w-10 h-10 rounded-xl object-contain bg-white p-1 border border-white/15 shrink-0"
                            />
                          ) : (
                            <div className="w-10 h-10 rounded-xl bg-[#8B5CF6]/20 border border-[#8B5CF6]/35 flex items-center justify-center text-[#A78BFA] shrink-0">
                              <Wallet className="w-5 h-5" />
                            </div>
                          )}
                          <div className="min-w-0">
                            <div className="text-sm font-bold cv-admin-text-main truncate">
                              {method.name}
                            </div>
                            <div className="text-[11px] cv-admin-text-muted uppercase tracking-wider font-semibold">
                              {method.kind === 'qr'
                                ? 'QR Code / Wallet'
                                : method.kind === 'link'
                                  ? 'Payment Link'
                                  : method.otherTypeLabel || 'Bank / Other'}
                            </div>
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            void handleToggleMethodActive(method.id);
                          }}
                          disabled={savingMethods}
                          className={`px-2.5 py-1 rounded-full text-[11px] font-bold border transition-colors cursor-pointer shrink-0 ${
                            method.enabled
                              ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-400'
                              : 'bg-slate-500/15 border-slate-500/35 text-slate-400'
                          }`}
                        >
                          {method.enabled ? 'Active' : 'Inactive'}
                        </button>
                      </div>

                      <div className="text-xs cv-admin-text-muted flex flex-col gap-1 bg-black/15 rounded-xl p-2.5 border border-white/5">
                        {method.recipientName && (
                          <div className="truncate">
                            <span className="opacity-70">Holder:</span>{' '}
                            <span className="cv-admin-text-main font-semibold">
                              {method.recipientName}
                            </span>
                          </div>
                        )}
                        {method.accountNumber && (
                          <div className="truncate font-mono">
                            <span className="opacity-70 font-sans">Number:</span>{' '}
                            <span className="cv-admin-text-main font-semibold">
                              {method.accountNumber}
                            </span>
                          </div>
                        )}
                        {method.accountDetails && (
                          <div className="truncate text-[11px]">{method.accountDetails}</div>
                        )}
                        {method.externalUrl && (
                          <div className="truncate text-[11px] text-[#A78BFA]">
                            Link: {method.externalUrl}
                          </div>
                        )}
                        {!method.recipientName && !method.accountNumber && !method.externalUrl && (
                          <div className="text-[11px] text-amber-400">
                            Account number / QR / link not configured yet. Click Edit.
                          </div>
                        )}
                      </div>

                      <div className="flex items-center justify-between gap-2 pt-1">
                        <div className="flex items-center gap-1.5 text-[11px] cv-admin-text-muted">
                          {method.qrUrl ? (
                            <span className="inline-flex items-center gap-1 text-emerald-400 font-semibold">
                              <QrCode className="w-3.5 h-3.5" />
                              QR attached
                            </span>
                          ) : (
                            <span>No QR attached</span>
                          )}
                        </div>

                        <div className="flex items-center gap-2" onClick={(e) => e.stopPropagation()}>
                          <button
                            type="button"
                            onClick={() => setEditingMethod(draftFromMethod(method))}
                            className="px-2.5 py-1.5 rounded-lg cv-admin-btn-secondary text-[11px] font-semibold flex items-center gap-1 cursor-pointer"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                            <span>Edit</span>
                          </button>

                          {pendingDeleteMethodId === method.id ? (
                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => void handleConfirmDeleteMethod(method.id)}
                                disabled={savingMethods}
                                className="px-2 py-1 rounded-lg bg-rose-600 text-white text-[10px] font-bold cursor-pointer"
                              >
                                Confirm
                              </button>
                              <button
                                type="button"
                                onClick={() => setPendingDeleteMethodId(null)}
                                className="px-2 py-1 rounded-lg cv-admin-btn-secondary text-[10px] font-semibold cursor-pointer"
                              >
                                Cancel
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setPendingDeleteMethodId(method.id)}
                              className="p-1.5 rounded-lg bg-rose-500/15 border border-rose-500/30 text-rose-400 hover:bg-rose-500/25 cursor-pointer"
                              aria-label={`Delete ${method.name}`}
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Method Add / Edit Form */}
            {editingMethod && (
              <form
                onSubmit={handleSaveMethodDraft}
                className="p-5 sm:p-6 rounded-3xl cv-admin-card border border-[#8B5CF6]/45 flex flex-col gap-4"
              >
                <div className="flex items-center justify-between gap-2 pb-3 border-b border-white/10">
                  <h3 className="text-base font-extrabold cv-admin-text-main font-space-grotesk">
                    {editingMethod.isNew ? 'Add New Payment Method' : `Edit ${editingMethod.name}`}
                  </h3>
                  <button
                    type="button"
                    onClick={() => setEditingMethod(null)}
                    className="p-1.5 rounded-xl cv-admin-btn-secondary cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div>
                    <label className="text-[11px] font-bold uppercase tracking-wider cv-admin-text-muted block mb-1">
                      Method Name *
                    </label>
                    <input
                      type="text"
                      required
                      value={editingMethod.name}
                      onChange={(e) =>
                        setEditingMethod((p) => (p ? { ...p, name: e.target.value } : null))
                      }
                      placeholder="e.g. JazzCash, Easypaisa, Bank Transfer"
                      className="w-full cv-admin-input rounded-xl px-3.5 py-2.5 text-xs"
                    />
                  </div>

                  <div>
                    <label className="text-[11px] font-bold uppercase tracking-wider cv-admin-text-muted block mb-1">
                      Method Type
                    </label>
                    <select
                      value={editingMethod.kind}
                      onChange={(e) =>
                        setEditingMethod((p) =>
                          p ? { ...p, kind: e.target.value as PaymentMethodKind } : null
                        )
                      }
                      className="w-full cv-admin-input rounded-xl px-3.5 py-2.5 text-xs"
                    >
                      <option value="qr">QR Code / Mobile Wallet</option>
                      <option value="link">Payment Link (External URL)</option>
                      <option value="other">Other (Bank / IBAN / Custom)</option>
                    </select>
                  </div>

                  {editingMethod.kind === 'other' && (
                    <div className="sm:col-span-2">
                      <label className="text-[11px] font-bold uppercase tracking-wider cv-admin-text-muted block mb-1">
                        Custom Type Label
                      </label>
                      <input
                        type="text"
                        value={editingMethod.otherTypeLabel}
                        onChange={(e) =>
                          setEditingMethod((p) =>
                            p ? { ...p, otherTypeLabel: e.target.value } : null
                          )
                        }
                        placeholder="e.g. Bank Transfer / IBAN"
                        className="w-full cv-admin-input rounded-xl px-3.5 py-2.5 text-xs"
                      />
                    </div>
                  )}

                  <div>
                    <label className="text-[11px] font-bold uppercase tracking-wider cv-admin-text-muted block mb-1">
                      Account Holder / Recipient Name
                    </label>
                    <input
                      type="text"
                      value={editingMethod.recipientName}
                      onChange={(e) =>
                        setEditingMethod((p) =>
                          p ? { ...p, recipientName: e.target.value } : null
                        )
                      }
                      placeholder="Recipient / Account Holder Name"
                      className="w-full cv-admin-input rounded-xl px-3.5 py-2.5 text-xs"
                    />
                  </div>

                  <div>
                    <label className="text-[11px] font-bold uppercase tracking-wider cv-admin-text-muted block mb-1">
                      Account / Wallet Number
                    </label>
                    <input
                      type="text"
                      value={editingMethod.accountNumber}
                      onChange={(e) =>
                        setEditingMethod((p) =>
                          p ? { ...p, accountNumber: e.target.value } : null
                        )
                      }
                      placeholder="Account / Wallet Number"
                      className="w-full cv-admin-input rounded-xl px-3.5 py-2.5 text-xs font-mono"
                    />
                  </div>

                  <div className="sm:col-span-2">
                    <label className="text-[11px] font-bold uppercase tracking-wider cv-admin-text-muted block mb-1">
                      Bank / IBAN / Additional Details
                    </label>
                    <input
                      type="text"
                      value={editingMethod.accountDetails}
                      onChange={(e) =>
                        setEditingMethod((p) =>
                          p ? { ...p, accountDetails: e.target.value } : null
                        )
                      }
                      placeholder="Optional IBAN, bank branch, or wallet details"
                      className="w-full cv-admin-input rounded-xl px-3.5 py-2.5 text-xs"
                    />
                  </div>

                  {editingMethod.kind === 'link' && (
                    <div className="sm:col-span-2">
                      <label className="text-[11px] font-bold uppercase tracking-wider cv-admin-text-muted block mb-1">
                        Payment Link URL (HTTPS) *
                      </label>
                      <input
                        type="url"
                        required
                        value={editingMethod.externalUrl}
                        onChange={(e) =>
                          setEditingMethod((p) =>
                            p ? { ...p, externalUrl: e.target.value } : null
                          )
                        }
                        placeholder="https://..."
                        className="w-full cv-admin-input rounded-xl px-3.5 py-2.5 text-xs"
                      />
                    </div>
                  )}

                  {/* Logo Image Upload + URL */}
                  <div>
                    <label className="text-[11px] font-bold uppercase tracking-wider cv-admin-text-muted block mb-1">
                      Method Logo Image
                    </label>
                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        value={editingMethod.logoUrl}
                        onChange={(e) =>
                          setEditingMethod((p) => (p ? { ...p, logoUrl: e.target.value } : null))
                        }
                        placeholder="HTTPS image URL or upload"
                        className="flex-1 min-w-0 cv-admin-input rounded-xl px-3 py-2 text-xs"
                      />
                      <label className="px-3 py-2 rounded-xl cv-admin-btn-secondary text-[11px] font-bold flex items-center gap-1 cursor-pointer shrink-0">
                        {uploadingLogo ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Upload className="w-3.5 h-3.5" />
                        )}
                        <span>Upload</span>
                        <input
                          type="file"
                          accept="image/png,image/jpeg,image/webp"
                          className="hidden"
                          onChange={(e) => {
                            const f = e.target.files?.[0];
                            if (f) void handleUploadMethodAsset(f, 'logo');
                          }}
                        />
                      </label>
                    </div>
                  </div>

                  {/* QR Code Upload + URL */}
                  <div>
                    <label className="text-[11px] font-bold uppercase tracking-wider cv-admin-text-muted block mb-1">
                      QR Code Image
                    </label>
                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        value={editingMethod.qrUrl}
                        onChange={(e) =>
                          setEditingMethod((p) => (p ? { ...p, qrUrl: e.target.value } : null))
                        }
                        placeholder="HTTPS QR URL or upload"
                        className="flex-1 min-w-0 cv-admin-input rounded-xl px-3 py-2 text-xs"
                      />
                      <label className="px-3 py-2 rounded-xl cv-admin-btn-secondary text-[11px] font-bold flex items-center gap-1 cursor-pointer shrink-0">
                        {uploadingQr ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <QrCode className="w-3.5 h-3.5" />
                        )}
                        <span>Upload QR</span>
                        <input
                          type="file"
                          accept="image/png,image/jpeg,image/webp"
                          className="hidden"
                          onChange={(e) => {
                            const f = e.target.files?.[0];
                            if (f) void handleUploadMethodAsset(f, 'qr');
                          }}
                        />
                      </label>
                    </div>
                  </div>

                  <div className="sm:col-span-2">
                    <label className="text-[11px] font-bold uppercase tracking-wider cv-admin-text-muted block mb-1">
                      Instructions Shown to User
                    </label>
                    <textarea
                      rows={3}
                      value={editingMethod.instructions}
                      onChange={(e) =>
                        setEditingMethod((p) =>
                          p ? { ...p, instructions: e.target.value } : null
                        )
                      }
                      className="w-full cv-admin-input rounded-xl px-3.5 py-2.5 text-xs"
                    />
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                  <label className="inline-flex items-center gap-2 text-xs font-semibold cv-admin-text-main cursor-pointer">
                    <input
                      type="checkbox"
                      checked={editingMethod.enabled}
                      onChange={(e) =>
                        setEditingMethod((p) => (p ? { ...p, enabled: e.target.checked } : null))
                      }
                      className="w-4 h-4 accent-[#7C3AED]"
                    />
                    <span>Enabled (Visible in Public Checkout)</span>
                  </label>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setEditingMethod(null)}
                      className="px-4 py-2 rounded-xl cv-admin-btn-secondary text-xs font-semibold cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={savingMethods}
                      className="px-5 py-2 rounded-xl cv-admin-btn-primary text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                    >
                      {savingMethods && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                      <span>Save Payment Method</span>
                    </button>
                  </div>
                </div>
              </form>
            )}
          </div>

          {/* Right: Live User Checkout Preview Card */}
          <div className="xl:col-span-4">
            <div className="p-5 rounded-3xl border border-[#8B5CF6]/35 bg-gradient-to-b from-[#171128] via-[#110C1F] to-[#0A0712] text-white flex flex-col gap-4 sticky top-6">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <span className="text-[10px] font-bold uppercase tracking-widest text-[#A78BFA]">
                    Live User Preview
                  </span>
                  <h3 className="text-sm font-extrabold text-white">Public Checkout Card</h3>
                </div>
                <Eye className="w-4 h-4 text-[#A78BFA]" />
              </div>

              {previewMethod ? (
                <div className="rounded-2xl border border-[#8B5CF6]/30 bg-[#1B1330]/80 p-4 flex flex-col gap-3">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5">
                      {previewMethod.logoUrl ? (
                        <img
                          src={previewMethod.logoUrl}
                          alt={previewMethod.name}
                          className="w-9 h-9 rounded-lg object-contain bg-white p-1"
                        />
                      ) : (
                        <div className="w-9 h-9 rounded-lg bg-[#7C3AED]/30 flex items-center justify-center">
                          <Wallet className="w-4 h-4 text-[#C4B5FD]" />
                        </div>
                      )}
                      <div>
                        <div className="text-sm font-extrabold text-white">{previewMethod.name}</div>
                        <div className="text-[11px] text-[#C4BED2]">
                          Pay {formatPlanPrice(primaryPlan.price, primaryPlan.currency, primaryPlan.availability)}
                        </div>
                      </div>
                    </div>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                        previewMethod.enabled
                          ? 'bg-emerald-500/20 text-emerald-300'
                          : 'bg-slate-500/20 text-slate-300'
                      }`}
                    >
                      {previewMethod.enabled ? 'Visible' : 'Hidden'}
                    </span>
                  </div>

                  {previewMethod.qrUrl && (
                    <div className="rounded-xl bg-white p-3 flex flex-col items-center gap-1.5">
                      <img
                        src={previewMethod.qrUrl}
                        alt={`${previewMethod.name} QR`}
                        className="w-36 h-36 object-contain"
                      />
                      <span className="text-[10px] font-bold text-slate-700 uppercase tracking-wider">
                        Scan &amp; Pay · {previewMethod.name}
                      </span>
                    </div>
                  )}

                  {(previewMethod.recipientName || previewMethod.accountNumber || previewMethod.accountDetails) && (
                    <div className="rounded-xl bg-black/30 border border-white/10 p-3 text-xs flex flex-col gap-1">
                      {previewMethod.recipientName && (
                        <div>
                          <span className="text-white/60">Account Name:</span>{' '}
                          <span className="font-bold text-white">{previewMethod.recipientName}</span>
                        </div>
                      )}
                      {previewMethod.accountNumber && (
                        <div className="font-mono">
                          <span className="text-white/60 font-sans">Account Number:</span>{' '}
                          <span className="font-bold text-amber-300">{previewMethod.accountNumber}</span>
                        </div>
                      )}
                      {previewMethod.accountDetails && (
                        <div className="text-[11px] text-[#C4BED2]">
                          {previewMethod.accountDetails}
                        </div>
                      )}
                    </div>
                  )}

                  {previewMethod.externalUrl && (
                    <a
                      href={previewMethod.externalUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="w-full py-2.5 rounded-xl bg-gradient-to-r from-[#7C3AED] to-[#9333EA] text-white text-xs font-bold flex items-center justify-center gap-1.5"
                    >
                      <Link2 className="w-3.5 h-3.5" />
                      <span>Open Payment Link</span>
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  )}

                  <p className="text-[11px] text-[#C4BED2] leading-relaxed">
                    {previewMethod.instructions}
                  </p>
                </div>
              ) : null}
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: PLAN MANAGEMENT (SINGLE PLAN ONLY) */}
      {subTab === 'plan' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-7">
            <div className="relative overflow-hidden rounded-3xl border border-[#8B5CF6]/45 bg-gradient-to-br from-[#1B1035] via-[#130C24] to-[#0B0714] p-6 sm:p-8 text-white shadow-2xl">
              <div className="absolute -right-10 -top-10 w-44 h-44 rounded-full bg-amber-400/10 blur-3xl pointer-events-none" />

              <div className="flex flex-wrap items-start justify-between gap-4">
                <div className="flex items-center gap-3.5">
                  <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-amber-400/20 to-[#7C3AED]/30 border border-amber-400/40 flex items-center justify-center">
                    <Crown className="w-6 h-6 text-amber-400" />
                  </div>
                  <div>
                    <span className="text-[10px] font-extrabold uppercase tracking-widest text-[#C4B5FD]">
                      Single Paid Membership Plan
                    </span>
                    <h2 className="text-xl font-black text-white font-space-grotesk">
                      {primaryPlan.name}
                    </h2>
                  </div>
                </div>

                <span
                  className={`px-3 py-1 rounded-full text-xs font-extrabold border ${
                    primaryPlan.enabled && primaryPlan.availability !== 'paused'
                      ? 'bg-emerald-500/20 border-emerald-400/40 text-emerald-300'
                      : 'bg-amber-500/20 border-amber-400/40 text-amber-300'
                  }`}
                >
                  {primaryPlan.enabled && primaryPlan.availability !== 'paused'
                    ? 'Active'
                    : 'Paused'}
                </span>
              </div>

              <div className="mt-6 flex items-baseline gap-2">
                <span className="text-4xl font-black text-amber-400 tabular-nums">
                  {formatPlanPrice(
                    primaryPlan.price,
                    primaryPlan.currency,
                    primaryPlan.availability
                  )}
                </span>
                <span className="text-sm font-semibold text-[#C4BED2]">
                  / {primaryPlan.durationDays} Days
                </span>
              </div>

              <div className="mt-5 grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="rounded-2xl border border-white/10 bg-white/[0.04] p-3.5 flex items-center gap-2.5">
                  <Download className="w-4 h-4 text-emerald-400 shrink-0" />
                  <span className="text-xs font-bold text-white">
                    Movie &amp; Series Download Access
                  </span>
                </div>
                <div className="rounded-2xl border border-white/10 bg-white/[0.04] p-3.5 flex items-center gap-2.5">
                  <ShieldAlert className="w-4 h-4 text-rose-400 shrink-0" />
                  <span className="text-xs font-bold text-white">
                    AFTER DARK 18+ Section Access
                  </span>
                </div>
              </div>

              <ul className="mt-5 flex flex-col gap-2">
                {(primaryPlan.benefits || DEFAULT_BASIC_PLAN_BENEFITS).map((benefit, idx) => (
                  <li key={idx} className="flex items-center gap-2.5 text-xs text-[#E5E0F2]">
                    <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                    <span>{benefit}</span>
                  </li>
                ))}
              </ul>

              <div className="mt-6 pt-5 border-t border-white/10 flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={openEditPlanForm}
                  className="cv-admin-keep-white px-5 py-2.5 rounded-xl bg-gradient-to-r from-[#7C3AED] to-[#9333EA] text-white text-xs font-bold flex items-center gap-2 cursor-pointer"
                >
                  <Edit3 className="w-4 h-4" />
                  <span>Edit Plan</span>
                </button>
                <button
                  type="button"
                  disabled={savingPlan}
                  onClick={() => void handleTogglePlanActive()}
                  className={`px-5 py-2.5 rounded-xl border text-xs font-bold cursor-pointer disabled:opacity-60 ${
                    primaryPlan.enabled && primaryPlan.availability !== 'paused'
                      ? 'bg-rose-500/15 border-rose-500/40 text-rose-300 hover:bg-rose-500/25'
                      : 'bg-emerald-500/20 border-emerald-400/40 text-emerald-300 hover:bg-emerald-500/30'
                  }`}
                >
                  {primaryPlan.enabled && primaryPlan.availability !== 'paused'
                    ? 'Deactivate Plan'
                    : 'Activate Plan'}
                </button>
              </div>
            </div>
          </div>

          <div className="lg:col-span-5">
            {editingPlan ? (
              <form
                onSubmit={handleSaveSinglePlan}
                className="p-5 sm:p-6 rounded-3xl cv-admin-card border border-[#8B5CF6]/45 flex flex-col gap-4"
              >
                <div className="flex items-center justify-between">
                  <h3 className="text-base font-extrabold cv-admin-text-main font-space-grotesk">
                    Edit Plan Configuration
                  </h3>
                  <button
                    type="button"
                    onClick={() => setEditingPlan(false)}
                    className="p-1.5 rounded-xl cv-admin-btn-secondary cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <div>
                  <label className="text-[11px] font-bold uppercase tracking-wider cv-admin-text-muted block mb-1">
                    Plan Name
                  </label>
                  <input
                    type="text"
                    required
                    value={planNameDraft}
                    onChange={(e) => setPlanNameDraft(e.target.value)}
                    className="w-full cv-admin-input rounded-xl px-3.5 py-2.5 text-xs"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="text-[11px] font-bold uppercase tracking-wider cv-admin-text-muted block mb-1">
                      Price (PKR)
                    </label>
                    <input
                      type="number"
                      min="1"
                      max="99999"
                      required
                      value={planPriceDraft}
                      onChange={(e) => setPlanPriceDraft(e.target.value)}
                      className="w-full cv-admin-input rounded-xl px-3.5 py-2.5 text-xs"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] font-bold uppercase tracking-wider cv-admin-text-muted block mb-1">
                      Validity (Days)
                    </label>
                    <input
                      type="number"
                      min="1"
                      max="366"
                      required
                      value={planDurationDraft}
                      onChange={(e) => setPlanDurationDraft(e.target.value)}
                      className="w-full cv-admin-input rounded-xl px-3.5 py-2.5 text-xs"
                    />
                  </div>
                </div>

                <div>
                  <label className="text-[11px] font-bold uppercase tracking-wider cv-admin-text-muted block mb-1">
                    Benefits (One per line)
                  </label>
                  <textarea
                    rows={4}
                    value={planBenefitsText}
                    onChange={(e) => setPlanBenefitsText(e.target.value)}
                    className="w-full cv-admin-input rounded-xl px-3.5 py-2.5 text-xs"
                  />
                </div>

                <div className="flex items-center justify-end gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => setEditingPlan(false)}
                    className="px-4 py-2 rounded-xl cv-admin-btn-secondary text-xs font-semibold cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={savingPlan}
                    className="px-5 py-2 rounded-xl cv-admin-btn-primary text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                  >
                    {savingPlan && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                    <span>Save Plan</span>
                  </button>
                </div>
              </form>
            ) : (
              <div className="p-5 sm:p-6 rounded-3xl cv-admin-card flex flex-col gap-3">
                <div className="flex items-center gap-2 text-xs font-bold text-[#A855F7] uppercase tracking-wider">
                  <Sparkles className="w-4 h-4" />
                  <span>Plan Policy</span>
                </div>
                <h3 className="text-base font-extrabold cv-admin-text-main">
                  One Unified Premium Plan
                </h3>
                <p className="text-xs cv-admin-text-muted leading-relaxed">
                  CINEVERSE maintains exactly one paid plan unlocking both{' '}
                  <strong className="cv-admin-text-main">Movie &amp; Series Downloads</strong> and{' '}
                  <strong className="cv-admin-text-main">AFTER DARK 18+</strong> together. Regular streaming across Movies, TV Series, and Web Series stays completely free.
                </p>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 3: PAYMENT REQUESTS */}
      {subTab === 'requests' && (
        <div className="p-5 sm:p-6 rounded-3xl cv-admin-card flex flex-col gap-5">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="flex flex-wrap items-center gap-2">
              {(
                [
                  { id: 'pending_verification', label: 'Pending' },
                  { id: 'approved', label: 'Approved' },
                  { id: 'rejected', label: 'Rejected' },
                  { id: 'all', label: 'All' }
                ] as const
              ).map((tab) => {
                const count =
                  tab.id === 'all'
                    ? paymentRequests.length
                    : paymentRequests.filter((r) => r.status === tab.id).length;
                const active = requestFilter === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setRequestFilter(tab.id)}
                    className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-all ${
                      active ? 'cv-admin-btn-primary' : 'cv-admin-btn-secondary'
                    }`}
                  >
                    <span>{tab.label}</span>
                    <span className="px-1.5 py-0.5 rounded-full bg-black/25 text-[10px] tabular-nums">
                      {count}
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="relative w-full md:w-72">
              <Search className="w-4 h-4 cv-admin-text-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={requestSearch}
                onChange={(e) => setRequestSearch(e.target.value)}
                placeholder="Search name, Gmail, TX ref..."
                className="w-full cv-admin-input rounded-xl pl-9 pr-3 py-2 text-xs"
              />
            </div>
          </div>

          {filteredRequests.length === 0 ? (
            <div className="p-8 rounded-2xl cv-admin-surface border text-center text-xs cv-admin-text-muted">
              No payment requests match the current filter.
            </div>
          ) : (
            <div className="flex flex-col gap-3">
              {filteredRequests.map((req) => {
                const isPending = req.status === 'pending_verification';
                const isApproved = req.status === 'approved';
                const isRejected = req.status === 'rejected';
                const busy = reviewingRequestId === req.id;

                return (
                  <div
                    key={req.id}
                    className="p-4 rounded-2xl cv-admin-surface border flex flex-col lg:flex-row lg:items-center justify-between gap-4"
                  >
                    <div className="flex flex-col gap-1.5 min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-extrabold cv-admin-text-main truncate">
                          {req.profileName || 'CINEVERSE Member'}
                        </span>
                        <span className="text-xs cv-admin-text-muted truncate font-mono">
                          {req.userEmail}
                        </span>
                        {isPending && (
                          <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-amber-500/20 text-amber-300 border border-amber-500/35">
                            Pending Verification
                          </span>
                        )}
                        {isApproved && !req.accessGranted && (
                          <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-sky-500/20 text-sky-300 border border-sky-500/35">
                            Approved · Awaiting Give Access
                          </span>
                        )}
                        {isApproved && req.accessGranted && (
                          <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/20 text-emerald-300 border border-emerald-500/35">
                            Approved · Access Granted
                          </span>
                        )}
                        {isRejected && (
                          <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-rose-500/20 text-rose-300 border border-rose-500/35">
                            Rejected
                          </span>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs cv-admin-text-muted">
                        <span>
                          Method:{' '}
                          <strong className="cv-admin-text-main">
                            {req.paymentMethodLabel || req.paymentMethod}
                          </strong>
                        </span>
                        <span>
                          Amount:{' '}
                          <strong className="text-amber-400">
                            {formatPlanPrice(req.amount, req.currency, 'available')}
                          </strong>
                        </span>
                        <span>
                          Sender: <strong className="cv-admin-text-main">{req.senderAccountName}</strong>{' '}
                          ({req.senderAccountNumber})
                        </span>
                        <span className="font-mono">
                          TX: <strong className="cv-admin-text-main">{req.transactionRef}</strong>
                        </span>
                        <span>Date: {req.paymentDate || formatMembershipDate(req.submittedAt)}</span>
                      </div>

                      {isRejected && req.rejectionReason && (
                        <div className="text-[11px] text-rose-400">
                          Reason: {req.rejectionReason}
                        </div>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedRequest(req);
                          void loadReceipt(req.id);
                        }}
                        className="px-3 py-2 rounded-xl cv-admin-btn-secondary text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                      >
                        <ImageIcon className="w-3.5 h-3.5 text-[#A855F7]" />
                        <span>View Receipt</span>
                      </button>

                      {isPending && (
                        <>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => void handleApproveRequest(req)}
                            className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                          >
                            {busy ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            ) : (
                              <CheckCircle2 className="w-3.5 h-3.5" />
                            )}
                            <span>Approve</span>
                          </button>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => {
                              setRejectingRequestId(
                                rejectingRequestId === req.id ? null : req.id
                              );
                              setRejectionReason('');
                            }}
                            className="px-3.5 py-2 rounded-xl bg-rose-600/20 hover:bg-rose-600/35 border border-rose-500/40 text-rose-300 text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                          >
                            <XCircle className="w-3.5 h-3.5" />
                            <span>Reject</span>
                          </button>
                        </>
                      )}

                      {isApproved && !req.accessGranted && (
                        <button
                          type="button"
                          onClick={() => jumpToGiveAccessWithSearch(req.userEmail || req.profileName)}
                          className="px-3.5 py-2 rounded-xl cv-admin-btn-primary text-xs font-bold cursor-pointer"
                        >
                          Open Give Access →
                        </button>
                      )}
                    </div>

                    {rejectingRequestId === req.id && (
                      <div className="w-full pt-3 mt-2 border-t border-white/10 flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                        <input
                          type="text"
                          value={rejectionReason}
                          onChange={(e) => setRejectionReason(e.target.value)}
                          placeholder="Enter clear rejection reason for the user (min 4 chars)..."
                          className="flex-1 cv-admin-input rounded-xl px-3.5 py-2 text-xs"
                        />
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void handleRejectRequest(req)}
                          className="px-4 py-2 rounded-xl bg-rose-600 text-white text-xs font-bold cursor-pointer disabled:opacity-60"
                        >
                          Confirm Reject
                        </button>
                        <button
                          type="button"
                          onClick={() => setRejectingRequestId(null)}
                          className="px-3 py-2 rounded-xl cv-admin-btn-secondary text-xs font-semibold cursor-pointer"
                        >
                          Cancel
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB 4: GIVE ACCESS */}
      {subTab === 'give-access' && (
        <div className="flex flex-col gap-6">
          {/* Search & Grant Card */}
          <div className="p-5 sm:p-6 rounded-3xl cv-admin-card flex flex-col gap-5">
            <div>
              <h2 className="text-lg font-extrabold cv-admin-text-main font-space-grotesk">
                Give Access — Manual Premium Activation
              </h2>
              <p className="text-xs cv-admin-text-muted mt-1">
                Approving a payment marks the receipt verified. Search the user below and click{' '}
                <strong className="cv-admin-text-main">GIVE FULL ACCESS</strong> to activate their 30-day Downloads + AFTER DARK 18+ entitlement.
              </p>
            </div>

            {activationSuccess && (
              <div
                data-testid="activation-success-card"
                className="p-4 rounded-2xl bg-emerald-500/15 border border-emerald-400/45 flex flex-col gap-3"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-2 text-sm font-extrabold text-emerald-300">
                    <CheckCircle2 className="w-5 h-5 shrink-0" />
                    <span>Premium Access Activated Successfully!</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setActivationSuccess(null)}
                    aria-label="Dismiss activation summary"
                    className="text-emerald-200/80 hover:text-white cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
                  <div>
                    <div className="text-emerald-200/70">User</div>
                    <div className="font-bold text-white mt-0.5 truncate">{activationSuccess.userName}</div>
                  </div>
                  <div>
                    <div className="text-emerald-200/70">Activated Plan</div>
                    <div className="font-bold text-white mt-0.5 truncate">{activationSuccess.planName}</div>
                  </div>
                  <div>
                    <div className="text-emerald-200/70">Activation Date</div>
                    <div className="font-bold text-white mt-0.5">
                      {formatMembershipDate(activationSuccess.startedAt)}
                    </div>
                  </div>
                  <div>
                    <div className="text-emerald-200/70">Expiry Date</div>
                    <div className="font-bold text-emerald-300 mt-0.5">
                      {formatMembershipDate(activationSuccess.expiresAt)}
                    </div>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2 pt-1 text-[11px]">
                  <span className="text-emerald-200/80 font-semibold">Granted Entitlements:</span>
                  {activationSuccess.entitlements.map((ent) => (
                    <span
                      key={ent}
                      className="px-2.5 py-0.5 rounded-full bg-emerald-500/20 border border-emerald-400/35 text-emerald-200 font-bold"
                    >
                      {ent}
                    </span>
                  ))}
                </div>
              </div>
            )}

            {approvedAwaitingAccessList.length > 0 && (
              <div className="p-3.5 rounded-2xl bg-emerald-500/10 border border-emerald-500/30 flex flex-col gap-2">
                <div className="text-xs font-bold text-emerald-400">
                  Approved Payments Ready for Give Access ({approvedAwaitingAccessList.length})
                </div>
                <div className="flex flex-wrap gap-2">
                  {approvedAwaitingAccessList.map((r) => (
                    <button
                      key={r.id}
                      type="button"
                      onClick={() => {
                        setUserSearchQuery(r.userEmail || r.profileName);
                        void runUserLookup(r.userEmail || r.profileName);
                      }}
                      className="px-3 py-1.5 rounded-xl bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-400/40 text-xs font-bold text-emerald-200 cursor-pointer"
                    >
                      {r.profileName || r.userEmail} ({r.userEmail})
                    </button>
                  ))}
                </div>
              </div>
            )}

            <form
              onSubmit={(e) => {
                e.preventDefault();
                void runUserLookup(userSearchQuery);
              }}
              className="flex flex-col sm:flex-row gap-2.5"
            >
              <div className="relative flex-1">
                <Search className="w-4 h-4 cv-admin-text-muted absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={userSearchQuery}
                  onChange={(e) => setUserSearchQuery(e.target.value)}
                  placeholder="Search user by profile name or Gmail..."
                  className="w-full cv-admin-input rounded-xl pl-10 pr-4 py-2.5 text-xs"
                />
              </div>
              <button
                type="submit"
                disabled={searchingUsers}
                className="px-5 py-2.5 rounded-xl cv-admin-btn-primary text-xs font-bold flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
              >
                {searchingUsers ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Search className="w-4 h-4" />
                )}
                <span>Search User</span>
              </button>
            </form>

            {/* Matched Users */}
            {lookupExecuted && lookupResults.length === 0 ? (
              <div className="p-6 rounded-2xl cv-admin-surface border text-center text-xs cv-admin-text-muted">
                No matching user accounts found for &quot;{userSearchQuery}&quot;.
              </div>
            ) : (
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                {lookupResults.map((u) => {
                  const hasApprovedPendingGrant = Boolean(
                    u.approvedUngrantedRequest && u.approvedUngrantedRequest.status === 'approved'
                  );
                  const isActivePrem =
                    u.membership.isUniversalPremium &&
                    u.membership.hasDownloadAccess &&
                    !u.membership.isExpired;
                  const latestReq = u.approvedUngrantedRequest || u.latestPaymentRequest;
                  const receipt = latestReq ? receiptCache[latestReq.id] : undefined;

                  return (
                    <div
                      key={u.uid}
                      className="p-4 sm:p-5 rounded-2xl cv-admin-surface border flex flex-col gap-3.5"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex items-center gap-3 min-w-0">
                          {u.photoURL ? (
                            <img
                              src={u.photoURL}
                              alt={u.profileName}
                              className="w-11 h-11 rounded-full object-cover border border-[#8B5CF6]/40 shrink-0"
                              referrerPolicy="no-referrer"
                            />
                          ) : (
                            <div className="w-11 h-11 rounded-full bg-[#7C3AED]/25 border border-[#8B5CF6]/40 flex items-center justify-center text-sm font-black text-white shrink-0">
                              {(u.profileName || u.email || 'U').charAt(0).toUpperCase()}
                            </div>
                          )}
                          <div className="min-w-0">
                            <div className="text-sm font-extrabold cv-admin-text-main truncate">
                              {u.profileName || 'CINEVERSE User'}
                            </div>
                            <div className="text-xs cv-admin-text-muted truncate font-mono">
                              {u.email}
                            </div>
                          </div>
                        </div>

                        <span
                          className={`px-2.5 py-1 rounded-full text-[10px] font-extrabold shrink-0 ${
                            isActivePrem
                              ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/35'
                              : u.membership.status === 'revoked'
                                ? 'bg-rose-500/20 text-rose-300 border border-rose-500/35'
                                : u.membership.isExpired
                                  ? 'bg-amber-500/20 text-amber-300 border border-amber-500/35'
                                  : 'bg-slate-500/20 text-slate-300 border border-white/10'
                          }`}
                        >
                          {isActivePrem
                            ? 'PREMIUM ACTIVE'
                            : u.membership.status === 'revoked'
                              ? 'REVOKED'
                              : u.membership.isExpired
                                ? 'EXPIRED'
                                : 'FREE'}
                        </span>
                      </div>

                      {u.membership.expiresAt && (
                        <div className="text-xs cv-admin-text-muted">
                          Expiry Date:{' '}
                          <span className="cv-admin-text-main font-semibold">
                            {formatMembershipDate(u.membership.expiresAt)}
                          </span>
                        </div>
                      )}

                      {latestReq ? (
                        <div className="p-3 rounded-xl bg-black/20 border border-white/10 text-xs flex flex-col gap-2">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-bold cv-admin-text-main">
                              Payment Request ({latestReq.paymentMethodLabel || latestReq.paymentMethod})
                            </span>
                            <span
                              className={`text-[10px] font-bold uppercase ${
                                latestReq.status === 'approved'
                                  ? 'text-emerald-400'
                                  : latestReq.status === 'rejected'
                                    ? 'text-rose-400'
                                    : 'text-amber-300'
                              }`}
                            >
                              {latestReq.status === 'pending_verification'
                                ? 'Pending Approval'
                                : latestReq.accessGranted
                                  ? 'Granted'
                                  : latestReq.status}
                            </span>
                          </div>
                          <div className="cv-admin-text-muted text-[11px]">
                            TX: <span className="font-mono cv-admin-text-main">{latestReq.transactionRef}</span> ·{' '}
                            {formatPlanPrice(latestReq.amount, latestReq.currency, 'available')}
                          </div>

                          {latestReq.hasScreenshot && (
                            <div>
                              {receipt === undefined ? (
                                <button
                                  type="button"
                                  onClick={() => void loadReceipt(latestReq.id)}
                                  className="text-[11px] font-bold text-[#A78BFA] hover:underline flex items-center gap-1 cursor-pointer"
                                >
                                  <ImageIcon className="w-3.5 h-3.5" />
                                  <span>
                                    {loadingReceiptId === latestReq.id
                                      ? 'Loading receipt...'
                                      : 'Load Payment Receipt'}
                                  </span>
                                </button>
                              ) : receipt ? (
                                <img
                                  src={receipt.dataUrl}
                                  alt="Payment receipt"
                                  className="w-full max-h-44 object-contain rounded-lg border border-white/15 bg-black/40"
                                />
                              ) : (
                                <span className="text-[11px] cv-admin-text-muted">
                                  Receipt unavailable.
                                </span>
                              )}
                            </div>
                          )}
                        </div>
                      ) : (
                        <div className="text-xs cv-admin-text-muted">
                          No payment request submitted by this user yet.
                        </div>
                      )}

                      <button
                        type="button"
                        disabled={!hasApprovedPendingGrant || grantingUserId === u.uid}
                        onClick={() => {
                          if (!u.approvedUngrantedRequest) return;
                          void handleGiveFullAccess(
                            u.uid,
                            u.approvedUngrantedRequest.id,
                            u.profileName || u.email
                          );
                        }}
                        className={`cv-admin-keep-white w-full min-h-[42px] px-4 py-2 rounded-xl text-xs font-extrabold flex items-center justify-center gap-2 transition-all ${
                          hasApprovedPendingGrant
                            ? 'bg-gradient-to-r from-emerald-600 to-emerald-500 text-white shadow-lg shadow-emerald-600/25 hover:brightness-110 cursor-pointer'
                            : 'bg-white/5 border border-white/10 text-white/40 cursor-not-allowed'
                        }`}
                      >
                        {grantingUserId === u.uid ? (
                          <Loader2 className="w-4 h-4 animate-spin" />
                        ) : (
                          <ShieldCheck className="w-4 h-4" />
                        )}
                        <span>
                          {hasApprovedPendingGrant
                            ? 'GIVE FULL ACCESS (Downloads + After Dark 18+)'
                            : isActivePrem
                              ? 'Premium Access Already Active'
                              : 'Requires Approved Payment Request'}
                        </span>
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Managed & Active Premium Users Table */}
          <div className="p-5 sm:p-6 rounded-3xl cv-admin-card flex flex-col gap-4">
            <div className="flex items-center justify-between gap-3">
              <div>
                <h3 className="text-base font-extrabold cv-admin-text-main font-space-grotesk">
                  Premium &amp; Managed Members
                </h3>
                <p className="text-xs cv-admin-text-muted">
                  Extend 30-day Premium validity or immediately revoke access.
                </p>
              </div>
              <button
                type="button"
                onClick={() => void loadEntitlements()}
                disabled={loadingMembers}
                className="px-3 py-1.5 rounded-xl cv-admin-btn-secondary text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${loadingMembers ? 'animate-spin' : ''}`} />
                <span>Refresh</span>
              </button>
            </div>

            {managedUsersList.length === 0 ? (
              <div className="p-6 rounded-2xl cv-admin-surface border text-center text-xs cv-admin-text-muted">
                No Premium member records found yet.
              </div>
            ) : (
              <div className="flex flex-col gap-2.5">
                {managedUsersList.map((member) => {
                  const idInfo = resolveDisplayIdentity(member.userId);
                  const busy = memberActionId === member.userId;
                  return (
                    <div
                      key={member.userId}
                      className="p-3.5 rounded-2xl cv-admin-surface border flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-xs font-extrabold cv-admin-text-main">
                            {idInfo.name}
                          </span>
                          <span className="text-[11px] cv-admin-text-muted font-mono truncate">
                            {idInfo.email}
                          </span>
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                              member.status === 'active'
                                ? 'bg-emerald-500/20 text-emerald-400'
                                : member.status === 'revoked'
                                  ? 'bg-rose-500/20 text-rose-400'
                                  : 'bg-amber-500/20 text-amber-300'
                            }`}
                          >
                            {member.status}
                          </span>
                        </div>
                        <div className="text-[11px] cv-admin-text-muted mt-1">
                          Expires: {formatMembershipDate(member.expiresAt)} · {member.renewalInfo || member.planName}
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void handleMemberExtend(member.userId)}
                          className="px-3 py-1.5 rounded-xl cv-admin-btn-primary text-[11px] font-bold cursor-pointer disabled:opacity-60"
                        >
                          Extend Access (+30d)
                        </button>
                        {member.status !== 'revoked' && (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => {
                              setRevokeTargetUid(
                                revokeTargetUid === member.userId ? null : member.userId
                              );
                              setRevokeReason('');
                            }}
                            className="px-3 py-1.5 rounded-xl bg-rose-500/15 border border-rose-500/35 text-rose-300 text-[11px] font-bold hover:bg-rose-500/25 cursor-pointer disabled:opacity-60"
                          >
                            Revoke Access
                          </button>
                        )}
                      </div>

                      {revokeTargetUid === member.userId && (
                        <div className="w-full pt-2.5 border-t border-white/10 flex flex-col sm:flex-row gap-2">
                          <input
                            type="text"
                            value={revokeReason}
                            onChange={(e) => setRevokeReason(e.target.value)}
                            placeholder="Optional revoke reason shown in user notification..."
                            className="flex-1 cv-admin-input rounded-xl px-3 py-2 text-xs"
                          />
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => void handleMemberRevoke(member.userId)}
                            className="px-4 py-2 rounded-xl bg-rose-600 text-white text-xs font-bold cursor-pointer"
                          >
                            Confirm Revoke
                          </button>
                          <button
                            type="button"
                            onClick={() => setRevokeTargetUid(null)}
                            className="px-3 py-2 rounded-xl cv-admin-btn-secondary text-xs font-semibold cursor-pointer"
                          >
                            Cancel
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Payment Receipt & Details Modal */}
      {selectedRequest && (
        <div
          className="fixed inset-0 z-[90] flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
        >
          <div className="relative w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-3xl border border-[#8B5CF6]/40 bg-[#120D20] text-white p-5 sm:p-6 shadow-2xl flex flex-col gap-4">
            <div className="flex items-center justify-between gap-3 pb-3 border-b border-white/10">
              <div>
                <h3 className="text-lg font-extrabold">Payment Request Details</h3>
                <p className="text-xs text-[#C4BED2]">
                  {selectedRequest.profileName} · {selectedRequest.userEmail}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedRequest(null)}
                className="w-9 h-9 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center cursor-pointer"
                aria-label="Close receipt preview"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs bg-white/[0.04] rounded-2xl p-4 border border-white/10">
              <div>
                <span className="text-white/60 block">Payment Method</span>
                <strong className="text-white">
                  {selectedRequest.paymentMethodLabel || selectedRequest.paymentMethod}
                </strong>
              </div>
              <div>
                <span className="text-white/60 block">Amount</span>
                <strong className="text-amber-400">
                  {formatPlanPrice(selectedRequest.amount, selectedRequest.currency, 'available')}
                </strong>
              </div>
              <div>
                <span className="text-white/60 block">Sender Account Holder</span>
                <strong className="text-white">{selectedRequest.senderAccountName}</strong>
              </div>
              <div>
                <span className="text-white/60 block">Sender Account Number</span>
                <strong className="font-mono text-white">{selectedRequest.senderAccountNumber}</strong>
              </div>
              <div>
                <span className="text-white/60 block">Transaction ID / Reference</span>
                <strong className="font-mono text-white">{selectedRequest.transactionRef}</strong>
              </div>
              <div>
                <span className="text-white/60 block">Payment Date</span>
                <strong className="text-white">{selectedRequest.paymentDate}</strong>
              </div>
            </div>

            <div className="rounded-2xl border border-white/10 bg-black/40 p-3 flex flex-col items-center justify-center min-h-[200px]">
              {loadingReceiptId === selectedRequest.id ? (
                <div className="flex items-center gap-2 text-xs text-[#C4BED2]">
                  <Loader2 className="w-4 h-4 animate-spin text-[#A855F7]" />
                  <span>Loading uploaded screenshot...</span>
                </div>
              ) : receiptCache[selectedRequest.id] ? (
                <img
                  src={receiptCache[selectedRequest.id]!.dataUrl}
                  alt="Uploaded payment screenshot"
                  className="max-h-[420px] w-auto object-contain rounded-xl"
                />
              ) : (
                <span className="text-xs text-[#C4BED2]">
                  No screenshot image attached for this request.
                </span>
              )}
            </div>

            {selectedRequest.status === 'pending_verification' && (
              <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-white/10">
                <button
                  type="button"
                  disabled={reviewingRequestId === selectedRequest.id}
                  onClick={() => void handleApproveRequest(selectedRequest)}
                  className="px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  <span>Approve Payment</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setRejectingRequestId(selectedRequest.id);
                    setSelectedRequest(null);
                  }}
                  className="px-4 py-2.5 rounded-xl bg-rose-600/20 border border-rose-500/40 text-rose-300 text-xs font-bold cursor-pointer"
                >
                  Reject Payment
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
