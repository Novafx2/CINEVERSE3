import crypto from 'crypto';
import type {
  ManualPaymentMethod,
  MembershipCurrency,
  PaymentMethodConfig,
  PaymentSettings,
  SubmitPaymentRequestInput,
  SubscriptionPlan
} from '../types/membership';
import {
  DEFAULT_PAYMENT_SETTINGS,
  DEFAULT_PREMIUM_PLAN_NAME,
  VALID_CURRENCIES,
  normalizePaymentMethodId,
  normalizePaymentSettings,
  normalizePlanId,
  normalizeTransactionRefKey
} from '../utils/membershipPermissions';
import {
  fetchMembershipConfigFromFirestore,
  fetchSubscriptionPlansFromFirestore,
  type FirebaseConfigSubset
} from './serverMembershipService';

const DEFAULT_DB_ID = 'ai-studio-cineverse-3f134967-5e9f-46c9-a48b-ceeffbb9e0be';
const VALID_PAYMENT_REQ_ID_RE = /^pr_[a-zA-Z0-9_-]{6,70}$/;
const VALID_METHOD_ID_RE = /^[a-z0-9_-]{2,40}$/;
const VALID_EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const VALID_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const FORBIDDEN_FIELD_KEY_RE =
  /(^|[^a-z])(otp|mpin|m_pin|pin|password|passcode|pwd|cvv|cvc|card_?number|card_?no|pan)([^a-z]|$)/i;

export const MAX_SCREENSHOT_BYTES = 320_000;
export const MAX_SCREENSHOT_DATA_URL_LEN = 450_000;

function parseFirestoreValue(value: Record<string, unknown> | undefined): unknown {
  if (!value) return undefined;
  if ('booleanValue' in value) return value.booleanValue;
  if ('stringValue' in value) return value.stringValue;
  if ('integerValue' in value) return Number(value.integerValue);
  if ('doubleValue' in value) return Number(value.doubleValue);
  if ('timestampValue' in value) return value.timestampValue;
  if ('nullValue' in value) return null;
  if ('mapValue' in value) {
    const mapObj = value.mapValue as { fields?: Record<string, Record<string, unknown>> } | undefined;
    const out: Record<string, unknown> = {};
    if (mapObj?.fields) {
      for (const [k, v] of Object.entries(mapObj.fields)) {
        out[k] = parseFirestoreValue(v);
      }
    }
    return out;
  }
  if ('arrayValue' in value) {
    const arrObj = value.arrayValue as { values?: Record<string, unknown>[] } | undefined;
    return Array.isArray(arrObj?.values) ? arrObj.values.map((v) => parseFirestoreValue(v)) : [];
  }
  return undefined;
}

function parseFirestoreDoc(docJson: unknown): Record<string, unknown> | null {
  if (!docJson || typeof docJson !== 'object') return null;
  const fields = (docJson as { fields?: Record<string, Record<string, unknown>> }).fields;
  if (!fields || typeof fields !== 'object') return null;
  const out: Record<string, unknown> = {};
  for (const [key, val] of Object.entries(fields)) {
    out[key] = parseFirestoreValue(val);
  }
  return out;
}

export function hasForbiddenSensitiveField(payload: unknown): string | null {
  if (!payload || typeof payload !== 'object') return null;
  if (Array.isArray(payload)) {
    for (const item of payload) {
      const hit = hasForbiddenSensitiveField(item);
      if (hit) return hit;
    }
    return null;
  }
  for (const [key, value] of Object.entries(payload as Record<string, unknown>)) {
    if (FORBIDDEN_FIELD_KEY_RE.test(key)) {
      return key;
    }
    if (value && typeof value === 'object') {
      const nested = hasForbiddenSensitiveField(value);
      if (nested) return nested;
    }
  }
  return null;
}

export type ScreenshotValidationResult =
  | {
      ok: true;
      dataUrl: string;
      mimeType: 'image/jpeg' | 'image/png' | 'image/webp';
      byteSize: number;
    }
  | {
      ok: false;
      error: string;
      message: string;
    };

export function validatePaymentScreenshotDataUrl(raw: string): ScreenshotValidationResult {
  const trimmed = (raw || '').trim();
  if (!trimmed || trimmed.length > MAX_SCREENSHOT_DATA_URL_LEN) {
    return {
      ok: false,
      error: 'SCREENSHOT_TOO_LARGE',
      message: 'Payment screenshot is too large. Please upload a smaller JPG, PNG, or WebP image.'
    };
  }

  const match = trimmed.match(/^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/);
  if (!match) {
    return {
      ok: false,
      error: 'INVALID_SCREENSHOT_FORMAT',
      message: 'Payment screenshot must be a valid JPG, PNG, or WebP image.'
    };
  }

  const mimeType = match[1] as 'image/jpeg' | 'image/png' | 'image/webp';
  const base64Body = match[2];

  let decoded: Buffer;
  try {
    decoded = Buffer.from(base64Body, 'base64');
  } catch {
    return {
      ok: false,
      error: 'INVALID_SCREENSHOT_DATA',
      message: 'Unable to read payment screenshot data.'
    };
  }

  if (decoded.length < 16 || decoded.length > MAX_SCREENSHOT_BYTES) {
    return {
      ok: false,
      error: 'SCREENSHOT_SIZE_OUT_OF_RANGE',
      message: 'Compressed payment screenshot must be under 300 KB.'
    };
  }

  const isJpeg = decoded[0] === 0xff && decoded[1] === 0xd8 && decoded[2] === 0xff;
  const isPng =
    decoded[0] === 0x89 &&
    decoded[1] === 0x50 &&
    decoded[2] === 0x4e &&
    decoded[3] === 0x47 &&
    decoded[4] === 0x0d &&
    decoded[5] === 0x0a &&
    decoded[6] === 0x1a &&
    decoded[7] === 0x0a;
  const isWebp =
    decoded.subarray(0, 4).toString('ascii') === 'RIFF' &&
    decoded.subarray(8, 12).toString('ascii') === 'WEBP';

  if (
    (mimeType === 'image/jpeg' && !isJpeg) ||
    (mimeType === 'image/png' && !isPng) ||
    (mimeType === 'image/webp' && !isWebp)
  ) {
    return {
      ok: false,
      error: 'SCREENSHOT_MAGIC_MISMATCH',
      message: 'Uploaded file does not match its declared image format.'
    };
  }

  return {
    ok: true,
    dataUrl: `data:${mimeType};base64,${base64Body}`,
    mimeType,
    byteSize: decoded.length
  };
}

export async function fetchPaymentSettingsFromFirestore(
  fbConfig: FirebaseConfigSubset
): Promise<PaymentSettings> {
  if (!fbConfig.projectId) return DEFAULT_PAYMENT_SETTINGS;
  const dbId = fbConfig.firestoreDatabaseId || DEFAULT_DB_ID;
  const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
    fbConfig.projectId
  )}/databases/${encodeURIComponent(dbId)}/documents/paymentSettings/global`;

  try {
    const resp = await fetch(url, { signal: AbortSignal.timeout(6000) });
    if (!resp.ok) return DEFAULT_PAYMENT_SETTINGS;
    const json = await resp.json();
    const parsed = parseFirestoreDoc(json);
    if (!parsed) return DEFAULT_PAYMENT_SETTINGS;
    return normalizePaymentSettings(parsed);
  } catch {
    return DEFAULT_PAYMENT_SETTINGS;
  }
}

export async function submitManualPaymentRequestOnServer(params: {
  rawBody: Record<string, unknown>;
  user: { uid: string; email: string; token: string };
  fbConfig: FirebaseConfigSubset;
}): Promise<
  | {
      ok: true;
      requestId: string;
      status: 'pending_verification';
      amount: number;
      currency: MembershipCurrency;
      durationDays: number;
      planId: string;
      planName: string;
      paymentMethod: ManualPaymentMethod;
      transactionRef: string;
      submittedAt: string;
    }
  | { ok: false; status: number; error: string; message: string }
> {
  const { rawBody, user, fbConfig } = params;

  const forbiddenKey = hasForbiddenSensitiveField(rawBody);
  if (forbiddenKey) {
    return {
      ok: false,
      status: 400,
      error: 'FORBIDDEN_SENSITIVE_FIELD',
      message: 'Do not submit OTP, PIN, MPIN, password, or card details.'
    };
  }

  if (!fbConfig.projectId) {
    return {
      ok: false,
      status: 503,
      error: 'CONFIG_UNAVAILABLE',
      message: 'Payment submission service is not configured.'
    };
  }

  const dbId = fbConfig.firestoreDatabaseId || DEFAULT_DB_ID;
  const baseDocPath = `projects/${fbConfig.projectId}/databases/${dbId}/documents`;

  // Resolve authoritative CINEVERSE Profile Name & Email from Firestore user profile / verified token
  let authoritativeProfileEmail = (user.email || '').trim().slice(0, 180);
  let authoritativeProfileName = '';
  try {
    const userDocResp = await fetch(
      `https://firestore.googleapis.com/v1/${baseDocPath}/users/${encodeURIComponent(user.uid)}`,
      {
        headers: { Authorization: `Bearer ${user.token}` },
        signal: AbortSignal.timeout(5000)
      }
    );
    if (userDocResp.ok) {
      const userDocParsed = parseFirestoreDoc(await userDocResp.json());
      if (userDocParsed) {
        if (!authoritativeProfileEmail && typeof userDocParsed.email === 'string') {
          authoritativeProfileEmail = userDocParsed.email.trim().slice(0, 180);
        }
        const docName =
          typeof userDocParsed.name === 'string' && userDocParsed.name.trim()
            ? userDocParsed.name.trim()
            : typeof userDocParsed.displayName === 'string' && userDocParsed.displayName.trim()
              ? userDocParsed.displayName.trim()
              : '';
        if (docName) {
          authoritativeProfileName = docName.replace(/\s+/g, ' ').slice(0, 120);
        }
      }
    }
  } catch {
    // Fallback to verified token & sanitized profile fallback below
  }

  const input = rawBody as Partial<SubmitPaymentRequestInput>;
  const requestedPlanId = normalizePlanId(input.planId) || 'premium_monthly';
  const fallbackClientEmail = (typeof input.userEmail === 'string' ? input.userEmail : '')
    .trim()
    .slice(0, 180);
  const userEmail = (authoritativeProfileEmail || fallbackClientEmail).trim().slice(0, 180);
  const fallbackClientName = (typeof input.profileName === 'string' ? input.profileName : '')
    .trim()
    .replace(/\s+/g, ' ')
    .slice(0, 120);
  const profileName =
    authoritativeProfileName ||
    fallbackClientName ||
    (userEmail ? userEmail.split('@')[0] : 'CINEVERSE Member');
  const paymentMethod = normalizePaymentMethodId(input.paymentMethod);
  const senderAccountNumber = (
    typeof input.senderAccountNumber === 'string' ? input.senderAccountNumber : ''
  )
    .trim()
    .replace(/\s+/g, ' ')
    .slice(0, 60);
  const senderAccountName = (
    typeof input.senderAccountName === 'string' ? input.senderAccountName : ''
  )
    .trim()
    .replace(/\s+/g, ' ')
    .slice(0, 120);
  const transactionRef = (typeof input.transactionRef === 'string' ? input.transactionRef : '')
    .trim()
    .replace(/\s+/g, ' ')
    .slice(0, 80);
  const transactionRefKey = normalizeTransactionRefKey(transactionRef);
  const paymentDate = (typeof input.paymentDate === 'string' ? input.paymentDate : '').trim();

  if (!VALID_EMAIL_RE.test(userEmail)) {
    return {
      ok: false,
      status: 400,
      error: 'INVALID_EMAIL',
      message: 'Your CINEVERSE account must have a valid email address.'
    };
  }
  if (profileName.length < 1) {
    return {
      ok: false,
      status: 400,
      error: 'INVALID_PROFILE_NAME',
      message: 'CINEVERSE profile name is required.'
    };
  }
  if (!paymentMethod || !VALID_METHOD_ID_RE.test(paymentMethod)) {
    return {
      ok: false,
      status: 400,
      error: 'INVALID_PAYMENT_METHOD',
      message: 'Select a valid enabled payment method.'
    };
  }
  if (senderAccountNumber.length < 2) {
    return {
      ok: false,
      status: 400,
      error: 'INVALID_SENDER_ACCOUNT',
      message: 'Enter a valid sender account number or payer email/handle.'
    };
  }
  if (senderAccountName.length < 2) {
    return {
      ok: false,
      status: 400,
      error: 'INVALID_SENDER_NAME',
      message: 'Enter the sender account holder name.'
    };
  }
  if (transactionRef.length < 4 || transactionRefKey.length < 4 || transactionRefKey.length > 80) {
    return {
      ok: false,
      status: 400,
      error: 'INVALID_TRANSACTION_REF',
      message: 'Enter a valid transaction ID / reference number (at least 4 letters or digits).'
    };
  }
  if (!VALID_DATE_RE.test(paymentDate) || Number.isNaN(Date.parse(`${paymentDate}T00:00:00Z`))) {
    return {
      ok: false,
      status: 400,
      error: 'INVALID_PAYMENT_DATE',
      message: 'Select a valid payment date.'
    };
  }

  if (typeof input.screenshotDataUrl !== 'string' || input.screenshotDataUrl.trim().length === 0) {
    return {
      ok: false,
      status: 400,
      error: 'SCREENSHOT_REQUIRED',
      message: 'Please upload your payment screenshot / receipt image.'
    };
  }

  const check = validatePaymentScreenshotDataUrl(input.screenshotDataUrl);
  if (!check.ok) {
    return {
      ok: false,
      status: 400,
      error: check.error,
      message: check.message
    };
  }
  const validatedScreenshot: Extract<ScreenshotValidationResult, { ok: true }> = check;

  // Authoritative plan pricing & payment-method availability fetched strictly server-side
  const [membershipConfig, paymentSettings] = await Promise.all([
    fetchMembershipConfigFromFirestore(fbConfig),
    fetchPaymentSettingsFromFirestore(fbConfig)
  ]);
  const plans = await fetchSubscriptionPlansFromFirestore(fbConfig, membershipConfig);

  const selectedPlan: SubscriptionPlan | undefined =
    plans.find((p) => p.id === requestedPlanId && !p.archived) ||
    (requestedPlanId === 'premium_monthly'
      ? {
          id: 'premium_monthly',
          slug: 'premium-monthly',
          name: membershipConfig.premiumPlanName || DEFAULT_PREMIUM_PLAN_NAME,
          price: membershipConfig.basicPlanPrice,
          currency: membershipConfig.basicPlanCurrency,
          durationDays: membershipConfig.basicPlanDurationDays,
          availability: membershipConfig.basicPlanAvailability,
          enabled: membershipConfig.basicPlanEnabled,
          order: 0,
          benefits: membershipConfig.basicPlanBenefits,
          watchlistLimit: membershipConfig.basicWatchlistLimit,
          includesBadge: true,
          includesMegaUnlock: false
        }
      : undefined);

  if (!selectedPlan || !selectedPlan.enabled || selectedPlan.availability !== 'available') {
    return {
      ok: false,
      status: 400,
      error: 'PLAN_UNAVAILABLE',
      message: 'Selected subscription plan is currently unavailable.'
    };
  }

  const authoritativePrice = selectedPlan.price;
  if (authoritativePrice === null || !Number.isFinite(authoritativePrice) || authoritativePrice <= 0) {
    return {
      ok: false,
      status: 400,
      error: 'PLAN_PRICE_NOT_CONFIGURED',
      message: 'Pricing for the selected plan has not been configured by the administrator yet.'
    };
  }

  const matchedMethod: PaymentMethodConfig | undefined = paymentSettings.methods.find(
    (m) => m.id === paymentMethod
  );
  if (!matchedMethod || !matchedMethod.enabled) {
    return {
      ok: false,
      status: 400,
      error: 'PAYMENT_METHOD_DISABLED',
      message: `${matchedMethod?.name || paymentMethod} is currently disabled or unavailable.`
    };
  }

  const authoritativeCurrency: MembershipCurrency = VALID_CURRENCIES.includes(selectedPlan.currency)
    ? selectedPlan.currency
    : 'PKR';
  const authoritativeDuration = Math.max(1, Math.min(366, Math.round(selectedPlan.durationDays || 30)));

  const lockKey = `${paymentMethod}_${transactionRefKey}`;
  if (lockKey.length < 6 || lockKey.length > 100) {
    return {
      ok: false,
      status: 400,
      error: 'INVALID_TRANSACTION_REF',
      message: 'Transaction ID format is invalid.'
    };
  }

  try {
    const existingLockResp = await fetch(
      `https://firestore.googleapis.com/v1/${baseDocPath}/usedTransactionRefs/${encodeURIComponent(lockKey)}`,
      {
        headers: { Authorization: `Bearer ${user.token}` },
        signal: AbortSignal.timeout(5000)
      }
    );
    if (existingLockResp.ok) {
      return {
        ok: false,
        status: 409,
        error: 'DUPLICATE_TRANSACTION_REF',
        message: 'This transaction ID has already been submitted and cannot be reused.'
      };
    }
    if (!existingLockResp.ok && existingLockResp.status !== 404) {
      const lockErrText = await existingLockResp.text().catch(() => '');
      console.error('[payments/submit] usedTransactionRefs pre-check failed:', {
        status: existingLockResp.status,
        lockKey,
        body: lockErrText.slice(0, 400)
      });
    }
  } catch (lockErr) {
    console.warn('[payments/submit] usedTransactionRefs pre-check error:', lockErr);
    // Proceed cleanly to atomic commit below (enforces exists: false)
  }

  const requestId = `pr_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`;
  const submittedAt = new Date().toISOString();

  const requestFields: Record<string, unknown> = {
    id: { stringValue: requestId },
    userId: { stringValue: user.uid },
    userEmail: { stringValue: userEmail },
    profileName: { stringValue: profileName },
    planId: { stringValue: selectedPlan.id },
    planName: { stringValue: selectedPlan.name.slice(0, 80) },
    amount:
      Number.isInteger(authoritativePrice)
        ? { integerValue: String(authoritativePrice) }
        : { doubleValue: authoritativePrice },
    currency: { stringValue: authoritativeCurrency },
    durationDays: { integerValue: String(authoritativeDuration) },
    paymentMethod: { stringValue: paymentMethod },
    paymentMethodLabel: { stringValue: matchedMethod.name.slice(0, 80) },
    paymentMethodKind: { stringValue: matchedMethod.kind },
    senderAccountNumber: { stringValue: senderAccountNumber },
    senderAccountName: { stringValue: senderAccountName },
    transactionRef: { stringValue: transactionRef },
    transactionRefKey: { stringValue: transactionRefKey },
    paymentDate: { stringValue: paymentDate },
    hasScreenshot: { booleanValue: true },
    status: { stringValue: 'pending_verification' },
    accessGranted: { booleanValue: false },
    accessGrantedAt: { nullValue: null },
    accessGrantedByUid: { nullValue: null },
    rejectionReason: { nullValue: null },
    reviewedByUid: { nullValue: null },
    reviewedByEmail: { nullValue: null },
    reviewedAt: { nullValue: null },
    submittedAt: { stringValue: submittedAt }
  };

  const writes: Array<Record<string, unknown>> = [
    {
      update: {
        name: `${baseDocPath}/usedTransactionRefs/${lockKey}`,
        fields: {
          refKey: { stringValue: lockKey },
          paymentMethod: { stringValue: paymentMethod },
          requestId: { stringValue: requestId },
          state: { stringValue: 'pending' },
          createdAt: { stringValue: submittedAt }
        }
      },
      currentDocument: { exists: false }
    },
    {
      update: {
        name: `${baseDocPath}/paymentRequests/${requestId}`,
        fields: requestFields
      },
      currentDocument: { exists: false },
      updateTransforms: [
        { fieldPath: 'createdAt', setToServerValue: 'REQUEST_TIME' },
        { fieldPath: 'updatedAt', setToServerValue: 'REQUEST_TIME' }
      ]
    }
  ];

  if (validatedScreenshot) {
    writes.push({
      update: {
        name: `${baseDocPath}/paymentScreenshots/${requestId}`,
        fields: {
          requestId: { stringValue: requestId },
          userId: { stringValue: user.uid },
          dataUrl: { stringValue: validatedScreenshot.dataUrl },
          mimeType: { stringValue: validatedScreenshot.mimeType },
          byteSize: { integerValue: String(validatedScreenshot.byteSize) }
        }
      },
      currentDocument: { exists: false },
      updateTransforms: [{ fieldPath: 'createdAt', setToServerValue: 'REQUEST_TIME' }]
    });
  }

  try {
    const commitResp = await fetch(`https://firestore.googleapis.com/v1/${baseDocPath}:commit`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${user.token}`
      },
      body: JSON.stringify({ writes }),
      signal: AbortSignal.timeout(10000)
    });

    if (!commitResp.ok) {
      const errText = await commitResp.text().catch(() => '');
      console.error('[payments/submit] Firestore commit failed:', {
        status: commitResp.status,
        requestId,
        lockKey,
        paymentMethod,
        planId: selectedPlan.id,
        userId: user.uid,
        screenshotBytes: validatedScreenshot.byteSize,
        body: errText.slice(0, 800)
      });

      const isDuplicateTx =
        commitResp.status === 409 ||
        errText.includes('ALREADY_EXISTS') ||
        (errText.includes('FAILED_PRECONDITION') && /already exists|document.*exist|precondition/i.test(errText));

      if (isDuplicateTx) {
        return {
          ok: false,
          status: 409,
          error: 'DUPLICATE_TRANSACTION_REF',
          message: 'This transaction ID has already been submitted and cannot be reused.'
        };
      }
      if (commitResp.status === 403 || errText.includes('PERMISSION_DENIED')) {
        return {
          ok: false,
          status: 403,
          error: 'PERMISSION_DENIED',
          message: 'Payment submission was blocked by database security rules. Please try again in a moment or contact support.'
        };
      }
      if (commitResp.status === 400 || errText.includes('INVALID_ARGUMENT')) {
        return {
          ok: false,
          status: 400,
          error: 'VALIDATION_FAILED',
          message: 'Payment request details could not be validated. Please check all fields and receipt image.'
        };
      }
      return {
        ok: false,
        status: 502,
        error: 'COMMIT_FAILED',
        message: 'Unable to submit payment request right now. Please try again.'
      };
    }

    return {
      ok: true,
      requestId,
      status: 'pending_verification',
      amount: authoritativePrice,
      currency: authoritativeCurrency,
      durationDays: authoritativeDuration,
      planId: selectedPlan.id,
      planName: selectedPlan.name,
      paymentMethod,
      transactionRef,
      submittedAt
    };
  } catch (commitErr) {
    console.error('[payments/submit] Firestore commit network error:', commitErr);
    return {
      ok: false,
      status: 502,
      error: 'NETWORK_ERROR',
      message: 'Network error while submitting your payment request. Please retry.'
    };
  }
}

export async function reviewPaymentRequestOnServer(params: {
  requestId: string;
  decision: string;
  rejectionReason?: string;
  admin: { uid: string; email: string; token: string };
  fbConfig: FirebaseConfigSubset;
}): Promise<
  | {
      ok: true;
      requestId: string;
      status: 'approved' | 'rejected';
      reviewedAt: string;
      membershipExpiresAt?: string;
    }
  | { ok: false; status: number; error: string; message: string }
> {
  const { requestId, decision, admin, fbConfig } = params;

  if (!VALID_PAYMENT_REQ_ID_RE.test(requestId)) {
    return {
      ok: false,
      status: 400,
      error: 'INVALID_REQUEST_ID',
      message: 'Invalid payment request identifier.'
    };
  }

  if (decision !== 'approve' && decision !== 'reject') {
    return {
      ok: false,
      status: 400,
      error: 'INVALID_DECISION',
      message: 'Decision must be either "approve" or "reject".'
    };
  }

  const cleanReason = (params.rejectionReason || '').trim().replace(/\s+/g, ' ').slice(0, 400);
  if (decision === 'reject' && cleanReason.length < 3) {
    return {
      ok: false,
      status: 400,
      error: 'REJECTION_REASON_REQUIRED',
      message: 'Please provide a clear rejection reason (at least 3 characters).'
    };
  }

  if (!fbConfig.projectId) {
    return {
      ok: false,
      status: 503,
      error: 'CONFIG_UNAVAILABLE',
      message: 'Firestore configuration is unavailable.'
    };
  }

  const dbId = fbConfig.firestoreDatabaseId || DEFAULT_DB_ID;
  const baseDocPath = `projects/${fbConfig.projectId}/databases/${dbId}/documents`;

  let reqData: Record<string, unknown> | null = null;
  try {
    const resp = await fetch(
      `https://firestore.googleapis.com/v1/${baseDocPath}/paymentRequests/${encodeURIComponent(requestId)}`,
      {
        headers: { Authorization: `Bearer ${admin.token}` },
        signal: AbortSignal.timeout(6000)
      }
    );
    if (resp.status === 404) {
      return {
        ok: false,
        status: 404,
        error: 'REQUEST_NOT_FOUND',
        message: 'Payment request was not found.'
      };
    }
    if (!resp.ok) {
      return {
        ok: false,
        status: resp.status === 403 ? 403 : 502,
        error: 'READ_FAILED',
        message: 'Unable to load payment request for review.'
      };
    }
    reqData = parseFirestoreDoc(await resp.json());
  } catch {
    return {
      ok: false,
      status: 502,
      error: 'NETWORK_ERROR',
      message: 'Network error while reading payment request.'
    };
  }

  if (!reqData) {
    return {
      ok: false,
      status: 404,
      error: 'REQUEST_NOT_FOUND',
      message: 'Payment request data is missing.'
    };
  }

  if (reqData.status !== 'pending_verification') {
    return {
      ok: false,
      status: 409,
      error: 'ALREADY_REVIEWED',
      message: `This payment request has already been ${String(reqData.status || 'reviewed')}.`
    };
  }

  const targetUserId = typeof reqData.userId === 'string' ? reqData.userId : '';
  const paymentMethod = normalizePaymentMethodId(reqData.paymentMethod);
  const paymentMethodLabel =
    typeof reqData.paymentMethodLabel === 'string' && reqData.paymentMethodLabel.trim()
      ? reqData.paymentMethodLabel.trim()
      : paymentMethod === 'jazzcash'
        ? 'JazzCash'
        : paymentMethod === 'easypaisa'
          ? 'Easypaisa'
          : paymentMethod;
  const txRefKey = typeof reqData.transactionRefKey === 'string' ? reqData.transactionRefKey : '';
  const txRefRaw = typeof reqData.transactionRef === 'string' ? reqData.transactionRef : txRefKey;
  const durationDays =
    typeof reqData.durationDays === 'number' && Number.isFinite(reqData.durationDays)
      ? Math.max(1, Math.min(366, Math.round(reqData.durationDays)))
      : 30;
  const reqAmount = typeof reqData.amount === 'number' ? reqData.amount : 0;
  const reqCurrency = typeof reqData.currency === 'string' ? reqData.currency : 'PKR';
  const planId =
    typeof reqData.planId === 'string' && reqData.planId.trim()
      ? normalizePlanId(reqData.planId)
      : 'premium_monthly';
  const planName =
    typeof reqData.planName === 'string' && reqData.planName.trim()
      ? reqData.planName.trim().slice(0, 80)
      : DEFAULT_PREMIUM_PLAN_NAME;

  if (!targetUserId || !paymentMethod || !VALID_METHOD_ID_RE.test(paymentMethod) || !txRefKey) {
    return {
      ok: false,
      status: 400,
      error: 'CORRUPT_REQUEST',
      message: 'Payment request is missing required verification fields.'
    };
  }

  const lockKey = `${paymentMethod}_${txRefKey}`;

  try {
    const lockResp = await fetch(
      `https://firestore.googleapis.com/v1/${baseDocPath}/usedTransactionRefs/${encodeURIComponent(lockKey)}`,
      {
        headers: { Authorization: `Bearer ${admin.token}` },
        signal: AbortSignal.timeout(6000)
      }
    );
    if (lockResp.ok) {
      const lockDoc = parseFirestoreDoc(await lockResp.json());
      if (lockDoc?.state === 'approved') {
        return {
          ok: false,
          status: 409,
          error: 'TRANSACTION_ALREADY_APPROVED',
          message: 'This transaction reference has already been approved.'
        };
      }
    }
  } catch {
    // Firestore rule also prevents overwriting an approved lock.
  }

  const nowMs = Date.now();
  const reviewedAt = new Date(nowMs).toISOString();
  const nextStatus: 'approved' | 'rejected' = decision === 'approve' ? 'approved' : 'rejected';
  const activityId = `act_${nowMs}_${crypto.randomBytes(3).toString('hex')}`;
  const notifId = `notif_${nowMs}_${crypto.randomBytes(4).toString('hex')}`;

  // STRICT SEPARATION: Approving a payment ONLY marks the request 'approved'.
  // Premium access is granted ONLY via the separate Admin "Give Access" step.
  const writes: Array<Record<string, unknown>> = [
    {
      update: {
        name: `${baseDocPath}/paymentRequests/${requestId}`,
        fields: {
          status: { stringValue: nextStatus },
          rejectionReason: decision === 'reject' ? { stringValue: cleanReason } : { nullValue: null },
          reviewedByUid: { stringValue: admin.uid },
          reviewedByEmail: { stringValue: admin.email.slice(0, 180) },
          reviewedAt: { stringValue: reviewedAt }
        }
      },
      updateMask: {
        fieldPaths: [
          'status',
          'rejectionReason',
          'reviewedByUid',
          'reviewedByEmail',
          'reviewedAt'
        ]
      },
      updateTransforms: [{ fieldPath: 'updatedAt', setToServerValue: 'REQUEST_TIME' }]
    },
    {
      update: {
        name: `${baseDocPath}/usedTransactionRefs/${lockKey}`,
        fields: {
          state: { stringValue: nextStatus }
        }
      },
      updateMask: {
        fieldPaths: ['state']
      }
    },
    {
      update: {
        name: `${baseDocPath}/userNotifications/${notifId}`,
        fields: {
          id: { stringValue: notifId },
          userId: { stringValue: targetUserId },
          type: { stringValue: decision === 'approve' ? 'payment_approved' : 'payment_rejected' },
          title: {
            stringValue:
              decision === 'approve' ? 'Payment Verified & Approved' : 'Payment Request Rejected'
          },
          message: {
            stringValue: (decision === 'approve'
              ? `Your ${paymentMethodLabel} payment (${reqCurrency} ${reqAmount}, Ref: ${txRefRaw}) is approved. Admin will activate your CINEVERSE PREMIUM ACCESS shortly.`
              : `Your ${paymentMethodLabel} payment request (Ref: ${txRefRaw}) was rejected: ${cleanReason}`
            ).slice(0, 500)
          },
          relatedRequestId: { stringValue: requestId },
          read: { booleanValue: false },
          readAt: { nullValue: null },
          createdAt: { stringValue: reviewedAt }
        }
      },
      currentDocument: { exists: false },
      updateTransforms: [{ fieldPath: 'updatedAt', setToServerValue: 'REQUEST_TIME' }]
    }
  ];

  const summary =
    decision === 'approve'
      ? `Approved manual ${paymentMethodLabel} payment for ${planName} (${reqCurrency} ${reqAmount}, ref ${txRefRaw}) for ${targetUserId.slice(0, 18)} (awaiting Give Access step)`
      : `Rejected manual ${paymentMethodLabel} payment (ref ${txRefRaw}) for ${targetUserId.slice(0, 18)} — ${cleanReason}`;

  writes.push({
    update: {
      name: `${baseDocPath}/adminActivity/${activityId}`,
      fields: {
        id: { stringValue: activityId },
        action: {
          stringValue:
            decision === 'approve' ? 'membership_payment_approved' : 'membership_payment_rejected'
        },
        category: { stringValue: 'membership' },
        summary: { stringValue: summary.slice(0, 300) },
        targetId: { stringValue: requestId },
        actorUid: { stringValue: admin.uid },
        actorEmail: { stringValue: admin.email.slice(0, 200) },
        createdAt: { stringValue: reviewedAt }
      }
    }
  });

  try {
    const commitResp = await fetch(`https://firestore.googleapis.com/v1/${baseDocPath}:commit`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${admin.token}`
      },
      body: JSON.stringify({ writes }),
      signal: AbortSignal.timeout(10000)
    });

    if (!commitResp.ok) {
      return {
        ok: false,
        status: commitResp.status === 403 ? 403 : 409,
        error: 'REVIEW_COMMIT_FAILED',
        message:
          commitResp.status === 403
            ? 'Insufficient administrator permissions to review this request.'
            : 'Unable to complete review — this request or transaction ID may already be finalized.'
      };
    }

    return {
      ok: true,
      requestId,
      status: nextStatus,
      reviewedAt
    };
  } catch {
    return {
      ok: false,
      status: 502,
      error: 'NETWORK_ERROR',
      message: 'Network error while finalizing payment review.'
    };
  }
}
