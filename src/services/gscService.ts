import { FirebaseApp, getApps, initializeApp } from 'firebase/app';
import {
  Auth,
  GoogleAuthProvider,
  browserPopupRedirectResolver,
  getAdditionalUserInfo,
  getAuth,
  inMemoryPersistence,
  initializeAuth,
  setPersistence,
  signInWithPopup,
  signOut
} from 'firebase/auth';
import firebaseConfig from '@/firebase-applet-config.json';
import { auth } from '../lib/firebase';
import { logAdminActivity } from './aiAssistantClient';

const GSC_SECONDARY_APP_NAME = 'cineverse-gsc-oauth';
const GSC_WEBMASTERS_SCOPE = 'https://www.googleapis.com/auth/webmasters';
export const DEFAULT_GSC_ACCOUNT_EMAIL = 'businesshub2007youth@gmail.com';

export const GSC_OAUTH_DIAGNOSTICS = {
  projectId: firebaseConfig.projectId,
  projectNumber: firebaseConfig.messagingSenderId,
  oAuthClientId: (firebaseConfig as { oAuthClientId?: string }).oAuthClientId || '',
  firebaseHandlerUri: `https://${firebaseConfig.authDomain}/__/auth/handler`,
  authDomain: firebaseConfig.authDomain,
  scope: GSC_WEBMASTERS_SCOPE,
  recommendedGscEmail: DEFAULT_GSC_ACCOUNT_EMAIL,
  productionOrigin: 'https://cinversemovies.netlify.app',
  gcpConsentAudienceUrl: `https://console.cloud.google.com/auth/audience?project=${firebaseConfig.projectId}`,
  gcpCredentialsUrl: `https://console.cloud.google.com/apis/credentials?project=${firebaseConfig.projectId}`,
  gcpSearchConsoleApiUrl: `https://console.cloud.google.com/apis/library/searchconsole.googleapis.com?project=${firebaseConfig.projectId}`,
  firebaseAuthProvidersUrl: `https://console.firebase.google.com/project/${firebaseConfig.projectId}/authentication/providers`,
  firebaseAuthDomainsUrl: `https://console.firebase.google.com/project/${firebaseConfig.projectId}/authentication/settings`
} as const;

export type GscErrorCategory =
  | 'unverified_testing'
  | 'unauthorized_domain'
  | 'api_disabled'
  | 'insufficient_scope'
  | 'popup_blocked'
  | 'popup_closed'
  | 'generic';

export class GscConnectionError extends Error {
  category: GscErrorCategory;
  code?: string;

  constructor(message: string, category: GscErrorCategory = 'generic', code?: string) {
    super(message);
    this.name = 'GscConnectionError';
    this.category = category;
    this.code = code;
  }
}

export interface GscSiteEntry {
  siteUrl: string;
  permissionLevel: string;
}

export interface GscSitemapInfo {
  path: string;
  lastSubmitted?: string;
  lastDownloaded?: string;
  isPending?: boolean;
  warnings?: string;
  errors?: string;
  contents?: Array<{ type?: string; submitted?: string; indexed?: string }>;
}

export interface GscUrlInspectionResult {
  inspectionUrl: string;
  verdict: 'PASS' | 'PARTIAL' | 'FAIL' | 'NEUTRAL' | 'VERDICT_UNSPECIFIED';
  coverageState: string;
  indexingState: string;
  robotsTxtState: string;
  pageFetchState: string;
  googleCanonical?: string;
  userCanonical?: string;
  lastCrawlTime?: string;
  crawledAs?: string;
  inspectionResultLink?: string;
  error?: string;
}

export interface AutoIndexingTriggerResult {
  ok: boolean;
  sitemapUrlCount?: number;
  gscSitemapSubmitted: boolean;
  summary: string;
}

// Strict in-memory session state (never stored in localStorage/sessionStorage)
let gscAuthInstance: Auth | null = null;
let gscAccessToken: string | null = null;
let gscTokenExpiresAt = 0;
let gscAccountEmail: string | null = null;
let gscCachedSites: GscSiteEntry[] = [];
let gscSelectedSiteUrl = '';

function getIsolatedGscApp(): FirebaseApp {
  const existing = getApps().find((a) => a.name === GSC_SECONDARY_APP_NAME);
  return existing || initializeApp(firebaseConfig, GSC_SECONDARY_APP_NAME);
}

async function getIsolatedGscAuth(): Promise<Auth> {
  if (gscAuthInstance) {
    return gscAuthInstance;
  }
  const app = getIsolatedGscApp();
  try {
    gscAuthInstance = initializeAuth(app, {
      persistence: inMemoryPersistence,
      popupRedirectResolver: browserPopupRedirectResolver
    });
  } catch {
    gscAuthInstance = getAuth(app);
    await setPersistence(gscAuthInstance, inMemoryPersistence).catch(() => {});
  }
  return gscAuthInstance;
}

export function clearGscAccessToken(): void {
  gscAccessToken = null;
  gscTokenExpiresAt = 0;
  gscAccountEmail = null;
  gscCachedSites = [];
  gscSelectedSiteUrl = '';
}

export async function disconnectGoogleSearchConsole(): Promise<void> {
  clearGscAccessToken();
  if (gscAuthInstance) {
    await signOut(gscAuthInstance).catch(() => {});
  }
}

export function hasActiveGscToken(): boolean {
  return Boolean(gscAccessToken && Date.now() < gscTokenExpiresAt);
}

export function getConnectedGscEmail(): string | null {
  return hasActiveGscToken() ? gscAccountEmail : null;
}

export function getCachedGscSites(): GscSiteEntry[] {
  return hasActiveGscToken() ? gscCachedSites : [];
}

export function setCachedGscSites(sites: GscSiteEntry[]): void {
  gscCachedSites = sites;
}

export function getSelectedGscSiteUrl(): string {
  return hasActiveGscToken() ? gscSelectedSiteUrl : '';
}

export function setSelectedGscSiteUrl(siteUrl: string): void {
  gscSelectedSiteUrl = siteUrl;
}

function classifyFirebaseOAuthError(err: any): GscConnectionError {
  if (err instanceof GscConnectionError) return err;

  const code = typeof err?.code === 'string' ? err.code : '';
  const rawMessage = typeof err?.message === 'string' ? err.message : String(err || '');
  const lower = `${code} ${rawMessage}`.toLowerCase();

  if (code === 'auth/unauthorized-domain' || lower.includes('unauthorized-domain')) {
    const host = typeof window !== 'undefined' ? window.location.hostname : 'this domain';
    return new GscConnectionError(
      `Current domain "${host}" is not listed under Firebase Authentication → Settings → Authorized domains for project ${GSC_OAUTH_DIAGNOSTICS.projectId}.`,
      'unauthorized_domain',
      code
    );
  }

  if (code === 'auth/popup-blocked') {
    return new GscConnectionError(
      'Google OAuth popup was blocked by your browser. Allow popups for this site and try again.',
      'popup_blocked',
      code
    );
  }

  if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
    return new GscConnectionError(
      'Google OAuth sign-in popup was closed before finishing. If Google displayed "Error 403: access_denied", add businesshub2007youth@gmail.com to Test Users on the Google Cloud OAuth Consent Screen.',
      'unverified_testing',
      code
    );
  }

  if (
    lower.includes('access_denied') ||
    lower.includes('verification') ||
    lower.includes('app_not_verified') ||
    lower.includes('testing') ||
    lower.includes('403')
  ) {
    return new GscConnectionError(
      `Google OAuth blocked access (403 access_denied): ${GSC_OAUTH_DIAGNOSTICS.authDomain} is in Testing / unverified mode. Add ${DEFAULT_GSC_ACCOUNT_EMAIL} under Google Auth Platform → Audience → Test users in project ${GSC_OAUTH_DIAGNOSTICS.projectId}.`,
      'unverified_testing',
      code
    );
  }

  return new GscConnectionError(
    rawMessage || 'Failed to connect to Google Search Console.',
    'generic',
    code
  );
}

/**
 * Authenticates via an isolated secondary Firebase Auth instance (`inMemoryPersistence`)
 * so connecting Search Console (e.g. businesshub2007youth@gmail.com) never overwrites
 * the signed-in CINEVERSE Admin Panel session (novafx22007@gmail.com).
 */
export async function connectGoogleSearchConsole(
  loginHintEmail: string = DEFAULT_GSC_ACCOUNT_EMAIL
): Promise<{ accessToken: string; email: string | null }> {
  const gscAuth = await getIsolatedGscAuth();

  const provider = new GoogleAuthProvider();
  provider.addScope(GSC_WEBMASTERS_SCOPE);
  const cleanHint = loginHintEmail.trim();
  provider.setCustomParameters({
    prompt: 'consent select_account',
    include_granted_scopes: 'true',
    ...(cleanHint ? { login_hint: cleanHint } : {})
  });

  try {
    const result = await signInWithPopup(gscAuth, provider, browserPopupRedirectResolver);
    const credential = GoogleAuthProvider.credentialFromResult(result);
    const accessToken = credential?.accessToken;

    if (!accessToken) {
      throw new GscConnectionError(
        'Google OAuth completed without granting a Search Console access token. Check the Search Console permission checkbox on the consent screen and try again.',
        'insufficient_scope'
      );
    }

    const additional = getAdditionalUserInfo(result);
    const profileEmail =
      additional?.profile && typeof (additional.profile as { email?: unknown }).email === 'string'
        ? (additional.profile as { email: string }).email
        : null;
    const email = result.user?.email || profileEmail || (cleanHint || null);

    gscAccessToken = accessToken;
    gscTokenExpiresAt = Date.now() + 50 * 60 * 1000;
    gscAccountEmail = email;

    return { accessToken, email };
  } catch (err: any) {
    throw classifyFirebaseOAuthError(err);
  }
}

async function gscFetchJson<T>(url: string, init?: RequestInit): Promise<T> {
  if (!hasActiveGscToken() || !gscAccessToken) {
    throw new GscConnectionError('Google Search Console is not connected in this session.');
  }

  const resp = await fetch(url, {
    ...init,
    headers: {
      Authorization: `Bearer ${gscAccessToken}`,
      'Content-Type': 'application/json',
      ...(init?.headers || {})
    }
  });

  if (resp.status === 401) {
    clearGscAccessToken();
    throw new GscConnectionError(
      'Google Search Console OAuth token expired. Please reconnect Search Console.'
    );
  }

  if (resp.status === 204) {
    return {} as T;
  }

  const text = await resp.text().catch(() => '');
  let parsed: any = null;
  if (text) {
    try {
      parsed = JSON.parse(text);
    } catch {
      parsed = null;
    }
  }

  if (!resp.ok) {
    const apiMsg = parsed?.error?.message || `Google Search Console API returned HTTP ${resp.status}`;
    const lowerMsg = String(apiMsg).toLowerCase();

    if (
      resp.status === 403 &&
      (lowerMsg.includes('has not been used in project') ||
        lowerMsg.includes('is disabled') ||
        lowerMsg.includes('searchconsole.googleapis.com') ||
        lowerMsg.includes('webmasters.googleapis.com'))
    ) {
      throw new GscConnectionError(
        `Google Search Console API is not enabled on GCP project ${GSC_OAUTH_DIAGNOSTICS.projectId}. Enable searchconsole.googleapis.com in Google Cloud Console.`,
        'api_disabled'
      );
    }

    if (resp.status === 403 && lowerMsg.includes('insufficient')) {
      throw new GscConnectionError(
        'Missing Google Search Console OAuth scope (https://www.googleapis.com/auth/webmasters). Reconnect and check the permission box.',
        'insufficient_scope'
      );
    }

    throw new GscConnectionError(apiMsg);
  }

  return (parsed || {}) as T;
}

export async function listGscSites(): Promise<GscSiteEntry[]> {
  const data = await gscFetchJson<{ siteEntry?: GscSiteEntry[] }>(
    'https://www.googleapis.com/webmasters/v3/sites'
  );
  const sites = Array.isArray(data.siteEntry) ? data.siteEntry : [];
  gscCachedSites = sites;
  return sites;
}

export async function getGscSitemaps(siteUrl: string): Promise<GscSitemapInfo[]> {
  const encodedSite = encodeURIComponent(siteUrl);
  const data = await gscFetchJson<{ sitemap?: GscSitemapInfo[] }>(
    `https://www.googleapis.com/webmasters/v3/sites/${encodedSite}/sitemaps`
  );
  return Array.isArray(data.sitemap) ? data.sitemap : [];
}

export async function submitSitemapToGsc(siteUrl: string, feedpath: string): Promise<void> {
  const encodedSite = encodeURIComponent(siteUrl);
  const encodedFeed = encodeURIComponent(feedpath);
  await gscFetchJson(
    `https://www.googleapis.com/webmasters/v3/sites/${encodedSite}/sitemaps/${encodedFeed}`,
    { method: 'PUT' }
  );
}

export async function inspectUrlWithGsc(
  inspectionUrl: string,
  siteUrl: string
): Promise<GscUrlInspectionResult> {
  try {
    const data = await gscFetchJson<{
      inspectionResult?: {
        inspectionResultLink?: string;
        indexStatusResult?: {
          verdict?: GscUrlInspectionResult['verdict'];
          coverageState?: string;
          indexingState?: string;
          robotsTxtState?: string;
          pageFetchState?: string;
          googleCanonical?: string;
          userCanonical?: string;
          lastCrawlTime?: string;
          crawledAs?: string;
        };
      };
    }>('https://searchconsole.googleapis.com/v1/urlInspection/index:inspect', {
      method: 'POST',
      body: JSON.stringify({
        inspectionUrl,
        siteUrl,
        languageCode: 'en-US'
      })
    });

    const idx = data.inspectionResult?.indexStatusResult;
    return {
      inspectionUrl,
      verdict: idx?.verdict || 'VERDICT_UNSPECIFIED',
      coverageState: idx?.coverageState || 'Unknown coverage state',
      indexingState: idx?.indexingState || 'INDEXING_STATE_UNSPECIFIED',
      robotsTxtState: idx?.robotsTxtState || 'ROBOTS_TXT_STATE_UNSPECIFIED',
      pageFetchState: idx?.pageFetchState || 'PAGE_FETCH_STATE_UNSPECIFIED',
      googleCanonical: idx?.googleCanonical,
      userCanonical: idx?.userCanonical,
      lastCrawlTime: idx?.lastCrawlTime,
      crawledAs: idx?.crawledAs,
      inspectionResultLink: data.inspectionResult?.inspectionResultLink
    };
  } catch (err: any) {
    return {
      inspectionUrl,
      verdict: 'VERDICT_UNSPECIFIED',
      coverageState: 'Inspection Error',
      indexingState: 'ERROR',
      robotsTxtState: 'UNKNOWN',
      pageFetchState: 'UNKNOWN',
      error: err?.message || 'Inspection failed'
    };
  }
}

export async function fetchLiveSitemapUrls(origin?: string): Promise<string[]> {
  const base = origin ? origin.replace(/\/+$/, '') : '';
  const resp = await fetch(`${base}/sitemap.xml`, { cache: 'no-store' });
  if (!resp.ok) {
    throw new Error(`Unable to fetch /sitemap.xml (HTTP ${resp.status})`);
  }
  const xml = await resp.text();
  const locs: string[] = [];
  const regex = /<loc>([^<]+)<\/loc>/gi;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(xml)) !== null) {
    const loc = match[1].trim();
    if (loc) locs.push(loc);
  }
  return Array.from(new Set(locs));
}

export function resolveSitePropertyForOrigin(sites: GscSiteEntry[], origin: string): string {
  const cleanOrigin = origin.replace(/\/+$/, '');
  const hostname = cleanOrigin.replace(/^https?:\/\//i, '').split('/')[0];

  const exactUrlMatch = sites.find((s) => s.siteUrl.replace(/\/+$/, '') === cleanOrigin);
  if (exactUrlMatch) return exactUrlMatch.siteUrl;

  const domainProp = sites.find((s) => s.siteUrl === `sc-domain:${hostname}`);
  if (domainProp) return domainProp.siteUrl;

  const partialMatch = sites.find((s) => s.siteUrl.includes(hostname));
  if (partialMatch) return partialMatch.siteUrl;

  return sites[0]?.siteUrl || '';
}

/**
 * Permanent automatic indexing pipeline invoked whenever Admin saves, imports, publishes,
 * or deletes catalog content:
 * 1. Invalidates server sitemap & SSR cache via POST /api/seo/content-updated
 * 2. If Search Console OAuth is connected in memory, resubmits sitemap.xml automatically
 * 3. Logs activity to Firestore adminActivity
 */
export async function triggerPermanentAutoIndexing(options: {
  action: 'publish' | 'update' | 'delete';
  title?: string;
  targetId?: string;
  canonicalPath?: string;
  preferredSiteUrl?: string;
}): Promise<AutoIndexingTriggerResult> {
  const currentUser = auth.currentUser;
  let sitemapUrlCount: number | undefined;
  let gscSitemapSubmitted = false;

  if (currentUser) {
    try {
      const idToken = await currentUser.getIdToken();
      const resp = await fetch('/api/seo/content-updated', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${idToken}`
        },
        body: JSON.stringify({
          action: options.action,
          targetId: options.targetId,
          canonicalPath: options.canonicalPath
        })
      });
      if (resp.ok) {
        const data = await resp.json().catch(() => null);
        if (typeof data?.sitemapUrlCount === 'number') {
          sitemapUrlCount = data.sitemapUrlCount;
        }
      }
    } catch {
      // Static Netlify host or transient network error is non-fatal; Netlify live sitemap reads Firestore directly
    }
  }

  const origin =
    typeof window !== 'undefined' && window.location?.origin
      ? window.location.origin
      : GSC_OAUTH_DIAGNOSTICS.productionOrigin;
  const liveSitemapUrl = `${origin.replace(/\/+$/, '')}/sitemap.xml`;

  if (hasActiveGscToken()) {
    try {
      let siteUrl = options.preferredSiteUrl || gscSelectedSiteUrl || '';
      if (!siteUrl) {
        const sites = await listGscSites();
        siteUrl = resolveSitePropertyForOrigin(sites, origin);
      }
      if (siteUrl) {
        const targetOrigin = siteUrl.startsWith('http')
          ? siteUrl.replace(/\/+$/, '')
          : origin.replace(/\/+$/, '');
        await submitSitemapToGsc(siteUrl, `${targetOrigin}/sitemap.xml`);
        gscSitemapSubmitted = true;
      }
    } catch {
      gscSitemapSubmitted = false;
    }
  }

  const verb =
    options.action === 'delete'
      ? 'Removed'
      : options.action === 'publish'
        ? 'Published'
        : 'Updated';

  const summary = `${verb} ${options.title ? `"${options.title}"` : options.targetId || 'catalog item'}${
    options.canonicalPath ? ` (${options.canonicalPath})` : ''
  } · Sitemap refreshed${gscSitemapSubmitted ? ' & submitted to Google Search Console' : ''}${
    !gscSitemapSubmitted && liveSitemapUrl ? '' : ''
  }`;

  void logAdminActivity({
    action: `auto_index_${options.action}`,
    category: 'seo',
    targetId: options.targetId,
    summary
  });

  return {
    ok: true,
    sitemapUrlCount,
    gscSitemapSubmitted,
    summary
  };
}
