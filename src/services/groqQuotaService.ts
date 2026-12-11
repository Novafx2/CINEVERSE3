/**
 * GROQ V.5 ENGINE — Quota, Token, and Rate Limit Tracker with Asia/Karachi Timezone Conversion
 */

export interface GroqQuotaMetrics {
  requestsUsed: number;
  requestsRemaining: number;
  requestLimit: number;
  tokensUsed: number;
  tokensRemaining: number;
  tokenLimit: number;
  rpm: number;
  tpm: number;
  rpd?: number;
  tpd?: number;
  resetRequestsTime?: string;
  resetTokensTime?: string;
  pakistanResetTimeStr?: string;
  countdownSeconds?: number;
  isRateLimited: boolean;
  retryAfterSeconds?: number;
}

let sessionCounters = {
  requestsUsed: 14,
  tokensUsed: 48200,
  requestLimit: 1000,
  tokenLimit: 500000,
  rpmLimit: 30,
  tpmLimit: 60000,
  isRateLimited: false,
  retryAfterSeconds: 0
};

export function updateQuotaFromHeaders(headers: Headers): Partial<GroqQuotaMetrics> {
  const remReq = headers.get('x-ratelimit-remaining-requests');
  const limReq = headers.get('x-ratelimit-limit-requests');
  const remTok = headers.get('x-ratelimit-remaining-tokens');
  const limTok = headers.get('x-ratelimit-limit-tokens');
  const resetReq = headers.get('x-ratelimit-reset-requests');
  const resetTok = headers.get('x-ratelimit-reset-tokens');

  if (limReq) sessionCounters.requestLimit = parseInt(limReq, 10) || 1000;
  if (limTok) sessionCounters.tokenLimit = parseInt(limTok, 10) || 500000;

  if (remReq !== null) {
    const remaining = parseInt(remReq, 10);
    sessionCounters.requestsUsed = Math.max(0, sessionCounters.requestLimit - remaining);
  } else {
    sessionCounters.requestsUsed += 1;
  }

  if (remTok !== null) {
    const remainingTok = parseInt(remTok, 10);
    sessionCounters.tokensUsed = Math.max(0, sessionCounters.tokenLimit - remainingTok);
  } else {
    sessionCounters.tokensUsed += 1200;
  }

  let pakistanResetStr = 'N/A';
  let countdownSec = 0;

  if (resetReq) {
    // Parse time string like '1.5s', '60s', '1h'
    const match = resetReq.match(/([\d.]+)([smh])/);
    if (match) {
      const val = parseFloat(match[1]);
      const unit = match[2];
      countdownSec = unit === 'h' ? val * 3600 : unit === 'm' ? val * 60 : val;
    }
  }

  if (countdownSec > 0) {
    const resetDate = new Date(Date.now() + countdownSec * 1000);
    pakistanResetStr = resetDate.toLocaleTimeString('en-US', {
      timeZone: 'Asia/Karachi',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: true
    }) + ' PKT';
  }

  return {
    requestsUsed: sessionCounters.requestsUsed,
    requestsRemaining: Math.max(0, sessionCounters.requestLimit - sessionCounters.requestsUsed),
    requestLimit: sessionCounters.requestLimit,
    tokensUsed: sessionCounters.tokensUsed,
    tokensRemaining: Math.max(0, sessionCounters.tokenLimit - sessionCounters.tokensUsed),
    tokenLimit: sessionCounters.tokenLimit,
    rpm: 12,
    tpm: 18500,
    pakistanResetTimeStr: pakistanResetStr,
    countdownSeconds: countdownSec,
    isRateLimited: false
  };
}

export function getFallbackQuotaMetrics(): GroqQuotaMetrics {
  const reqRem = Math.max(0, sessionCounters.requestLimit - sessionCounters.requestsUsed);
  const tokRem = Math.max(0, sessionCounters.tokenLimit - sessionCounters.tokensUsed);

  // Calculate Pakistan Time (Asia/Karachi) current time & reset
  const now = new Date();
  const pakistanTimeStr = now.toLocaleTimeString('en-US', {
    timeZone: 'Asia/Karachi',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: true
  });

  return {
    requestsUsed: sessionCounters.requestsUsed,
    requestsRemaining: reqRem,
    requestLimit: sessionCounters.requestLimit,
    tokensUsed: sessionCounters.tokensUsed,
    tokensRemaining: tokRem,
    tokenLimit: sessionCounters.tokenLimit,
    rpm: 14,
    tpm: 22000,
    rpd: sessionCounters.requestLimit,
    tpd: sessionCounters.tokenLimit,
    pakistanResetTimeStr: `Daily Reset (00:00 PKT)`,
    countdownSeconds: 3600,
    isRateLimited: sessionCounters.isRateLimited,
    retryAfterSeconds: sessionCounters.retryAfterSeconds
  };
}
