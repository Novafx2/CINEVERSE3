export interface CookiePreferences {
  status: 'unset' | 'accepted' | 'rejected' | 'custom';
  essential: true;
  viewingPreferences: boolean;
  notificationPreferences: boolean;
  updatedAt: string;
}

const COOKIE_PREFS_KEY = 'cineverse_cookie_consent_v1';
const COOKIE_EVENT = 'cineverse:cookie-consent-changed';
const COOKIE_MODAL_EVENT = 'cineverse:open-cookie-preferences';

const DEFAULT_COOKIE_PREFS: CookiePreferences = {
  status: 'unset',
  essential: true,
  viewingPreferences: true,
  notificationPreferences: true,
  updatedAt: ''
};

export function getCookiePreferences(): CookiePreferences {
  if (typeof window === 'undefined') return DEFAULT_COOKIE_PREFS;
  try {
    const raw = window.localStorage.getItem(COOKIE_PREFS_KEY);
    if (!raw) return DEFAULT_COOKIE_PREFS;
    const parsed = JSON.parse(raw) as Partial<CookiePreferences>;
    return {
      status:
        parsed.status === 'accepted' || parsed.status === 'rejected' || parsed.status === 'custom'
          ? parsed.status
          : 'unset',
      essential: true,
      viewingPreferences: Boolean(parsed.viewingPreferences),
      notificationPreferences: Boolean(parsed.notificationPreferences),
      updatedAt: typeof parsed.updatedAt === 'string' ? parsed.updatedAt : ''
    };
  } catch {
    return DEFAULT_COOKIE_PREFS;
  }
}

export function saveCookiePreferences(
  prefs: Omit<CookiePreferences, 'essential' | 'updatedAt'>
): CookiePreferences {
  const next: CookiePreferences = {
    status: prefs.status,
    essential: true,
    viewingPreferences: prefs.viewingPreferences,
    notificationPreferences: prefs.notificationPreferences,
    updatedAt: new Date().toISOString()
  };

  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(COOKIE_PREFS_KEY, JSON.stringify(next));
      window.dispatchEvent(new CustomEvent(COOKIE_EVENT, { detail: next }));
    } catch {
      // Ignore storage quota errors
    }
  }

  return next;
}

export function acceptAllCookies(): CookiePreferences {
  return saveCookiePreferences({
    status: 'accepted',
    viewingPreferences: true,
    notificationPreferences: true
  });
}

export function rejectOptionalCookies(): CookiePreferences {
  return saveCookiePreferences({
    status: 'rejected',
    viewingPreferences: false,
    notificationPreferences: false
  });
}

export function openCookiePreferencesModal(): void {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(COOKIE_MODAL_EVENT));
  }
}

export function onCookieConsentChange(
  callback: (prefs: CookiePreferences) => void
): () => void {
  if (typeof window === 'undefined') return () => {};
  const handler = (e: Event) => {
    const custom = e as CustomEvent<CookiePreferences>;
    callback(custom.detail || getCookiePreferences());
  };
  window.addEventListener(COOKIE_EVENT, handler);
  return () => window.removeEventListener(COOKIE_EVENT, handler);
}

export function onOpenCookiePreferencesModal(callback: () => void): () => void {
  if (typeof window === 'undefined') return () => {};
  window.addEventListener(COOKIE_MODAL_EVENT, callback);
  return () => window.removeEventListener(COOKIE_MODAL_EVENT, callback);
}
