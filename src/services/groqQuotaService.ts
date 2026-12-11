/**
 * GROQ V.5 ENGINE — Quota, Token, and Rate Limit Tracker with Asia/Karachi Timezone Conversion.
 * Zero hardcoded fake counters: returns null / 'N/A' when live Groq headers are unavailable.
 */

export interface GroqQuotaMetrics {
  hasLiveHeaders: boolean;
  source: 'groq-headers' | 'session-only' | 'unavailable';
  requestsUsed: number | null;
  requestsRemaining: number | null;
  requestLimit: number | null;
  tokensUsed: number | null;
  tokensRemaining: number | null;
  tokenLimit: number | null;
  rpmUsed: number | null;
  rpmLimit: number | null;
  tpmUsed: number | null;
  tpmLimit: number | null;
  appSessionRequests: number;
  appSessionTokens: number;
  lastRequestTokens: number | null;
  resetRequestsRaw: string | null;
  resetTokensRaw: string | null;
  pakistanResetTimeStr: string;
  pakistanCurrentTimeStr: string;
  countdownSeconds: number | null;
  isRateLimited: boolean;
  limitType: 'none' | 'rate_limit' | 'spending_limit' | 'auth_error';
  retryAfterSeconds: number | null;
  lastUpdatedAt: string | null;
}

export function formatPakistanTime(date: Date): string {
  return (
    date.toLocaleTimeString('en-US', {
      timeZone: 'Asia/Karachi',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: true
    }) + ' PKT'
  );
}

/**
 * Parses Groq reset durations such as "2m59.56s", "12.4s", "1h5m10s", or "450ms".
 */
export function parseGroqDurationToSeconds(raw?: string | null): number | null {
  if (!raw || typeof raw !== 'string') return null;
  const cleaned = raw.trim();
  if (!cleaned) return null;

  // Numeric seconds fallback (e.g. Retry-After: "45")
  if (/^\d+(\.\d+)?$/.test(cleaned)) {
    return Math.ceil(parseFloat(cleaned));
  }

  let totalSeconds = 0;
  let matched = false;
  const regex = /(\d+(?:\.\d+)?)(ms|h|m|s)/gi;
  let m: RegExpExecArray | null;
  while ((m = regex.exec(cleaned)) !== null) {
    matched = true;
    const val = parseFloat(m[1]);
    const unit = m[2].toLowerCase();
    if (unit === 'h') totalSeconds += val * 3600;
    else if (unit === 'm') totalSeconds += val * 60;
    else if (unit === 's') totalSeconds += val;
    else if (unit === 'ms') totalSeconds += val / 1000;
  }

  return matched ? Math.max(1, Math.ceil(totalSeconds)) : null;
}

function parseOptionalInt(val: string | null | undefined): number | null {
  if (val === null || val === undefined || val === '') return null;
  const n = parseInt(String(val), 10);
  return Number.isFinite(n) ? n : null;
}

export interface HeaderReader {
  get(name: string): string | null | undefined;
}

export function buildQuotaMetricsFromResponse(params: {
  headers?: HeaderReader;
  usageTokens?: number | null;
  appSessionRequests: number;
  appSessionTokens: number;
  isRateLimited?: boolean;
  limitType?: GroqQuotaMetrics['limitType'];
  retryAfterHeader?: string | null;
  previous?: GroqQuotaMetrics | null;
}): GroqQuotaMetrics {
  const {
    headers,
    usageTokens = null,
    appSessionRequests,
    appSessionTokens,
    isRateLimited = false,
    limitType = 'none',
    retryAfterHeader = null,
    previous = null
  } = params;

  const limReq = parseOptionalInt(headers?.get('x-ratelimit-limit-requests')) ?? previous?.requestLimit ?? null;
  const remReq = parseOptionalInt(headers?.get('x-ratelimit-remaining-requests')) ?? previous?.requestsRemaining ?? null;
  const limTok = parseOptionalInt(headers?.get('x-ratelimit-limit-tokens')) ?? previous?.tokenLimit ?? null;
  const remTok = parseOptionalInt(headers?.get('x-ratelimit-remaining-tokens')) ?? previous?.tokensRemaining ?? null;
  const resetReqRaw = headers?.get('x-ratelimit-reset-requests') || previous?.resetRequestsRaw || null;
  const resetTokRaw = headers?.get('x-ratelimit-reset-tokens') || previous?.resetTokensRaw || null;
  const retryAfterRaw = headers?.get('retry-after') || retryAfterHeader || null;

  const hasLiveHeaders = Boolean(
    headers?.get('x-ratelimit-limit-requests') ||
      headers?.get('x-ratelimit-remaining-requests') ||
      headers?.get('x-ratelimit-limit-tokens') ||
      headers?.get('x-ratelimit-remaining-tokens') ||
      previous?.hasLiveHeaders
  );

  const requestsUsed =
    limReq !== null && remReq !== null ? Math.max(0, limReq - remReq) : null;
  const tokensUsed =
    limTok !== null && remTok !== null ? Math.max(0, limTok - remTok) : null;

  const resetSeconds =
    parseGroqDurationToSeconds(retryAfterRaw) ??
    parseGroqDurationToSeconds(resetReqRaw) ??
    parseGroqDurationToSeconds(resetTokRaw);

  const now = new Date();
  const pakistanCurrentTimeStr = formatPakistanTime(now);
  const pakistanResetTimeStr =
    resetSeconds !== null
      ? formatPakistanTime(new Date(now.getTime() + resetSeconds * 1000))
      : 'N/A';

  return {
    hasLiveHeaders,
    source: hasLiveHeaders
      ? 'groq-headers'
      : appSessionRequests > 0
        ? 'session-only'
        : 'unavailable',
    requestsUsed,
    requestsRemaining: remReq,
    requestLimit: limReq,
    tokensUsed,
    tokensRemaining: remTok,
    tokenLimit: limTok,
    rpmUsed: null,
    rpmLimit: limReq,
    tpmUsed: null,
    tpmLimit: limTok,
    appSessionRequests,
    appSessionTokens,
    lastRequestTokens: usageTokens,
    resetRequestsRaw: resetReqRaw,
    resetTokensRaw: resetTokRaw,
    pakistanResetTimeStr,
    pakistanCurrentTimeStr,
    countdownSeconds: resetSeconds,
    isRateLimited,
    limitType,
    retryAfterSeconds: isRateLimited ? resetSeconds : null,
    lastUpdatedAt: new Date().toISOString()
  };
}

export function getInitialEmptyQuotaMetrics(): GroqQuotaMetrics {
  return {
    hasLiveHeaders: false,
    source: 'unavailable',
    requestsUsed: null,
    requestsRemaining: null,
    requestLimit: null,
    tokensUsed: null,
    tokensRemaining: null,
    tokenLimit: null,
    rpmUsed: null,
    rpmLimit: null,
    tpmUsed: null,
    tpmLimit: null,
    appSessionRequests: 0,
    appSessionTokens: 0,
    lastRequestTokens: null,
    resetRequestsRaw: null,
    resetTokensRaw: null,
    pakistanResetTimeStr: 'N/A',
    pakistanCurrentTimeStr: formatPakistanTime(new Date()),
    countdownSeconds: null,
    isRateLimited: false,
    limitType: 'none',
    retryAfterSeconds: null,
    lastUpdatedAt: null
  };
}

/**
 * Backward-compatible alias returning zero fake values when backend quota is unavailable.
 */
export function getFallbackQuotaMetrics(): GroqQuotaMetrics {
  return getInitialEmptyQuotaMetrics();
}
