import {
  collection,
  doc,
  getDoc,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where
} from 'firebase/firestore';
import { db } from '../lib/firebase';
import type {
  MembershipCurrency,
  ManualPaymentMethod,
  PaymentMethodKind,
  PaymentRequestRecord,
  PaymentScreenshotRecord,
  PaymentSettings,
  SubmitPaymentRequestInput,
  UserNotificationRecord
} from '../types/membership';
import {
  DEFAULT_PAYMENT_SETTINGS,
  normalizePaymentMethodId,
  normalizePaymentSettings,
  sanitizeHttpsImageUrl
} from '../utils/membershipPermissions';

const ALLOWED_SCREENSHOT_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const MAX_RAW_SCREENSHOT_BYTES = 5 * 1024 * 1024;
const TARGET_MAX_DATA_URL_BYTES = 285_000;

function timestampToIso(val: unknown): string | null {
  if (!val) return null;
  if (typeof val === 'string') return val;
  if (typeof val === 'object' && 'toDate' in (val as Record<string, unknown>)) {
    try {
      return ((val as { toDate: () => Date }).toDate()).toISOString();
    } catch {
      return null;
    }
  }
  return null;
}

function parsePaymentRequestDoc(id: string, data: Record<string, unknown>): PaymentRequestRecord {
  const method: ManualPaymentMethod =
    normalizePaymentMethodId(data.paymentMethod) || 'jazzcash';
  const status =
    data.status === 'approved' || data.status === 'rejected'
      ? data.status
      : 'pending_verification';
  const kind: PaymentMethodKind | undefined =
    data.paymentMethodKind === 'link' ||
    data.paymentMethodKind === 'qr' ||
    data.paymentMethodKind === 'other'
      ? data.paymentMethodKind
      : undefined;

  return {
    id,
    userId: typeof data.userId === 'string' ? data.userId : '',
    userEmail: typeof data.userEmail === 'string' ? data.userEmail : '',
    profileName: typeof data.profileName === 'string' ? data.profileName : '',
    planId: typeof data.planId === 'string' && data.planId.trim() ? data.planId.trim() : 'premium_monthly',
    planName: typeof data.planName === 'string' ? data.planName : 'CINEVERSE PREMIUM Monthly',
    amount: typeof data.amount === 'number' && Number.isFinite(data.amount) ? data.amount : 0,
    currency: (typeof data.currency === 'string' ? data.currency : 'PKR') as MembershipCurrency,
    durationDays: typeof data.durationDays === 'number' ? data.durationDays : 30,
    paymentMethod: method,
    paymentMethodLabel:
      typeof data.paymentMethodLabel === 'string' ? data.paymentMethodLabel : undefined,
    paymentMethodKind: kind,
    senderAccountNumber: typeof data.senderAccountNumber === 'string' ? data.senderAccountNumber : '',
    senderAccountName: typeof data.senderAccountName === 'string' ? data.senderAccountName : '',
    transactionRef: typeof data.transactionRef === 'string' ? data.transactionRef : '',
    transactionRefKey: typeof data.transactionRefKey === 'string' ? data.transactionRefKey : '',
    paymentDate: typeof data.paymentDate === 'string' ? data.paymentDate : '',
    hasScreenshot: data.hasScreenshot === true,
    status,
    accessGranted: data.accessGranted === true,
    accessGrantedAt: typeof data.accessGrantedAt === 'string' ? data.accessGrantedAt : null,
    accessGrantedByUid: typeof data.accessGrantedByUid === 'string' ? data.accessGrantedByUid : null,
    rejectionReason: typeof data.rejectionReason === 'string' ? data.rejectionReason : null,
    reviewedByUid: typeof data.reviewedByUid === 'string' ? data.reviewedByUid : null,
    reviewedByEmail: typeof data.reviewedByEmail === 'string' ? data.reviewedByEmail : null,
    reviewedAt: typeof data.reviewedAt === 'string' ? data.reviewedAt : null,
    submittedAt: typeof data.submittedAt === 'string' ? data.submittedAt : '',
    createdAt: timestampToIso(data.createdAt),
    updatedAt: timestampToIso(data.updatedAt)
  };
}

/** Real-time listener for public dynamic payment methods & QR/Link/Other settings. */
export function subscribePaymentSettings(
  onUpdate: (settings: PaymentSettings) => void
): () => void {
  const ref = doc(db, 'paymentSettings', 'global');
  return onSnapshot(
    ref,
    (snap) => {
      if (!snap.exists()) {
        onUpdate(DEFAULT_PAYMENT_SETTINGS);
        return;
      }
      onUpdate(normalizePaymentSettings(snap.data()));
    },
    () => {
      onUpdate(DEFAULT_PAYMENT_SETTINGS);
    }
  );
}

/** Admin-only save for dynamic payment methods + backward-compatible JazzCash / Easypaisa fields. */
export async function savePaymentSettings(next: PaymentSettings): Promise<PaymentSettings> {
  const normalized = normalizePaymentSettings(next);
  const ref = doc(db, 'paymentSettings', 'global');
  await setDoc(ref, {
    id: 'global',
    jazzcashEnabled: normalized.jazzcashEnabled,
    jazzcashRecipientName: normalized.jazzcashRecipientName,
    jazzcashAccountNumber: normalized.jazzcashAccountNumber,
    jazzcashQrUrl: sanitizeHttpsImageUrl(normalized.jazzcashQrUrl),
    jazzcashInstructions: normalized.jazzcashInstructions,
    easypaisaEnabled: normalized.easypaisaEnabled,
    easypaisaRecipientName: normalized.easypaisaRecipientName,
    easypaisaAccountNumber: normalized.easypaisaAccountNumber,
    easypaisaQrUrl: sanitizeHttpsImageUrl(normalized.easypaisaQrUrl),
    easypaisaInstructions: normalized.easypaisaInstructions,
    methods: normalized.methods.map((m) => ({
      id: m.id,
      name: m.name,
      kind: m.kind,
      ...(m.otherTypeLabel ? { otherTypeLabel: m.otherTypeLabel } : {}),
      logoUrl: m.logoUrl,
      ...(m.externalUrl ? { externalUrl: m.externalUrl } : {}),
      ...(m.qrUrl ? { qrUrl: m.qrUrl } : {}),
      ...(m.recipientName ? { recipientName: m.recipientName } : {}),
      ...(m.accountNumber ? { accountNumber: m.accountNumber } : {}),
      ...(m.accountDetails ? { accountDetails: m.accountDetails } : {}),
      ...(m.referenceLabel ? { referenceLabel: m.referenceLabel } : {}),
      instructions: m.instructions,
      ...(m.currency ? { currency: m.currency } : {}),
      enabled: m.enabled,
      order: m.order
    })),
    updatedAt: serverTimestamp()
  });
  return normalized;
}

/** Real-time listener for the signed-in user's own payment requests only. */
export function subscribeUserPaymentRequests(
  userId: string,
  onUpdate: (rows: PaymentRequestRecord[]) => void,
  onError?: (err: Error) => void
): () => void {
  const q = query(collection(db, 'paymentRequests'), where('userId', '==', userId), limit(50));
  return onSnapshot(
    q,
    (snap) => {
      const rows = snap.docs
        .map((d) => parsePaymentRequestDoc(d.id, d.data() as Record<string, unknown>))
        .sort((a, b) => (b.submittedAt || '').localeCompare(a.submittedAt || ''));
      onUpdate(rows);
    },
    (err) => {
      onError?.(err);
    }
  );
}

/** Real-time Admin listener for all incoming manual payment requests (automatic arrival). */
export function subscribeAllPaymentRequestsAdmin(
  onUpdate: (rows: PaymentRequestRecord[]) => void,
  onError?: (err: Error) => void
): () => void {
  const q = query(
    collection(db, 'paymentRequests'),
    orderBy('submittedAt', 'desc'),
    limit(150)
  );
  return onSnapshot(
    q,
    (snap) => {
      const rows = snap.docs.map((d) =>
        parsePaymentRequestDoc(d.id, d.data() as Record<string, unknown>)
      );
      onUpdate(rows);
    },
    (err) => {
      onError?.(err);
    }
  );
}

/** Real-time listener for user payment & Premium activation notifications. */
export function subscribeUserNotifications(
  userId: string,
  onUpdate: (items: UserNotificationRecord[]) => void,
  onError?: (err: Error) => void
): () => void {
  const q = query(collection(db, 'userNotifications'), where('userId', '==', userId), limit(40));
  return onSnapshot(
    q,
    (snap) => {
      const rows: UserNotificationRecord[] = snap.docs
        .map((d) => {
          const data = d.data() as Record<string, unknown>;
          return {
            id: d.id,
            userId: typeof data.userId === 'string' ? data.userId : userId,
            type:
              data.type === 'payment_approved' ||
              data.type === 'payment_rejected' ||
              data.type === 'premium_activated' ||
              data.type === 'premium_extended' ||
              data.type === 'access_revoked' ||
              data.type === 'premium_revoked' ||
              data.type === 'movie_available'
                ? data.type
                : 'system',
            title: typeof data.title === 'string' ? data.title : 'Account Update',
            message: typeof data.message === 'string' ? data.message : '',
            relatedRequestId:
              typeof data.relatedRequestId === 'string' ? data.relatedRequestId : null,
            movieId: typeof data.movieId === 'string' ? data.movieId : null,
            movieTitle: typeof data.movieTitle === 'string' ? data.movieTitle : null,
            moviePoster: typeof data.moviePoster === 'string' ? data.moviePoster : null,
            actionUrl: typeof data.actionUrl === 'string' ? data.actionUrl : null,
            releaseEventId:
              typeof data.releaseEventId === 'string' ? data.releaseEventId : null,
            read: data.read === true,
            readAt: typeof data.readAt === 'string' ? data.readAt : null,
            createdAt:
              timestampToIso(data.createdAt) ||
              (typeof data.createdAt === 'string' ? data.createdAt : new Date().toISOString())
          } satisfies UserNotificationRecord;
        })
        .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
      onUpdate(rows);
    },
    (err) => {
      onError?.(err);
    }
  );
}

export async function markUserNotificationRead(notificationId: string): Promise<void> {
  if (!notificationId) return;
  try {
    await updateDoc(doc(db, 'userNotifications', notificationId), {
      read: true,
      readAt: new Date().toISOString(),
      updatedAt: serverTimestamp()
    });
  } catch {
    // Non-fatal
  }
}

/** Lazy-fetch private payment screenshot (owner or admin only per Firestore rules). */
export async function fetchPaymentScreenshot(
  requestId: string
): Promise<PaymentScreenshotRecord | null> {
  const snap = await getDoc(doc(db, 'paymentScreenshots', requestId));
  if (!snap.exists()) return null;
  const data = snap.data() as Record<string, unknown>;
  if (typeof data.dataUrl !== 'string' || !data.dataUrl.startsWith('data:image/')) return null;
  const mime =
    data.mimeType === 'image/png' || data.mimeType === 'image/webp' ? data.mimeType : 'image/jpeg';
  return {
    requestId: typeof data.requestId === 'string' ? data.requestId : requestId,
    userId: typeof data.userId === 'string' ? data.userId : '',
    dataUrl: data.dataUrl,
    mimeType: mime,
    byteSize: typeof data.byteSize === 'number' ? data.byteSize : 0
  };
}

export async function compressPaymentScreenshot(
  file: File
): Promise<{ ok: true; dataUrl: string; approxBytes: number } | { ok: false; error: string }> {
  const mime = (file.type || '').toLowerCase();
  if (!ALLOWED_SCREENSHOT_TYPES.includes(mime)) {
    return { ok: false, error: 'Please select a JPG, PNG, or WebP screenshot image.' };
  }
  if (file.size === 0) {
    return { ok: false, error: 'Selected image file is empty.' };
  }
  if (file.size > MAX_RAW_SCREENSHOT_BYTES) {
    return { ok: false, error: 'Screenshot file must be smaller than 5 MB.' };
  }

  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Unable to read image file.'));
      el.src = objectUrl;
    });

    const attempts: ReadonlyArray<{ maxDim: number; quality: number }> = [
      { maxDim: 1200, quality: 0.78 },
      { maxDim: 1000, quality: 0.68 },
      { maxDim: 840, quality: 0.56 },
      { maxDim: 700, quality: 0.45 }
    ];

    for (const attempt of attempts) {
      const scale = Math.min(1, attempt.maxDim / Math.max(img.width, img.height, 1));
      const width = Math.max(1, Math.round(img.width * scale));
      const height = Math.max(1, Math.round(img.height * scale));
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (!ctx) return { ok: false, error: 'Browser canvas is unavailable for image processing.' };

      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, width, height);
      ctx.drawImage(img, 0, 0, width, height);

      const dataUrl = canvas.toDataURL('image/jpeg', attempt.quality);
      const base64Len = dataUrl.split(',')[1]?.length || 0;
      const approxBytes = Math.floor((base64Len * 3) / 4);
      if (approxBytes > 0 && approxBytes <= TARGET_MAX_DATA_URL_BYTES) {
        return { ok: true, dataUrl, approxBytes };
      }
    }

    return {
      ok: false,
      error: 'Screenshot could not be compressed small enough. Please crop it or upload a simpler image.'
    };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Unable to process screenshot image.'
    };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export async function submitManualPaymentRequest(
  payload: SubmitPaymentRequestInput,
  idToken: string
): Promise<
  | { ok: true; requestId: string; amount: number; currency: MembershipCurrency; submittedAt: string }
  | { ok: false; message: string; status?: number }
> {
  try {
    const resp = await fetch('/api/payments/submit', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${idToken}`
      },
      body: JSON.stringify(payload)
    });
    const json = (await resp.json().catch(() => ({}))) as Record<string, unknown>;
    if (!resp.ok) {
      return {
        ok: false,
        status: resp.status,
        message:
          typeof json.message === 'string' && json.message
            ? json.message
            : 'Unable to submit payment request. Please verify your details and retry.'
      };
    }
    return {
      ok: true,
      requestId: typeof json.requestId === 'string' ? json.requestId : '',
      amount: typeof json.amount === 'number' ? json.amount : 0,
      currency: (typeof json.currency === 'string' ? json.currency : 'PKR') as MembershipCurrency,
      submittedAt: typeof json.submittedAt === 'string' ? json.submittedAt : new Date().toISOString()
    };
  } catch {
    return {
      ok: false,
      message: 'Network error while submitting payment request. Please try again.'
    };
  }
}

export async function reviewPaymentRequestViaServer(
  requestId: string,
  decision: 'approve' | 'reject',
  idToken: string,
  rejectionReason?: string
): Promise<
  | { ok: true; status: 'approved' | 'rejected'; membershipExpiresAt?: string }
  | { ok: false; message: string }
> {
  try {
    const resp = await fetch('/api/payments/admin/review', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${idToken}`
      },
      body: JSON.stringify({
        requestId,
        decision,
        ...(decision === 'reject' ? { rejectionReason: rejectionReason || '' } : {})
      })
    });
    const json = (await resp.json().catch(() => ({}))) as Record<string, unknown>;
    if (!resp.ok) {
      return {
        ok: false,
        message:
          typeof json.message === 'string' && json.message
            ? json.message
            : 'Unable to finalize payment verification.'
      };
    }
    return {
      ok: true,
      status: json.status === 'approved' ? 'approved' : 'rejected',
      membershipExpiresAt:
        typeof json.membershipExpiresAt === 'string' ? json.membershipExpiresAt : undefined
    };
  } catch {
    return {
      ok: false,
      message: 'Network error while communicating with the verification server.'
    };
  }
}
