import {
  doc,
  onSnapshot,
  serverTimestamp,
  setDoc,
  Timestamp
} from 'firebase/firestore';
import { db } from '../lib/firebase';
import { handleFirestoreError, OperationType } from './watchProgressService';

export interface AnnouncementBarSettings {
  announcementEnabled: boolean;
  announcementText: string;
  announcementUrl: string;
  announcementButtonText: string;
}

export interface AdsterraSettings {
  adsterraEnabled: boolean;
  adsterraMobileEnabled: boolean;
  adsterraDesktopEnabled: boolean;
  adsterraNativeEnabled: boolean;
  adsterraBanner320x50: boolean;
  adsterraNativeBanner: boolean;
  adsterraBanner300x250: boolean;
  adsterraBanner468x60: boolean;
  adsterraBanner160x600: boolean;
  adsterraBanner728x90: boolean;
}

export const DEFAULT_ADSTERRA_SETTINGS: AdsterraSettings = {
  adsterraEnabled: true,
  adsterraMobileEnabled: true,
  adsterraDesktopEnabled: true,
  adsterraNativeEnabled: true,
  adsterraBanner320x50: true,
  adsterraNativeBanner: true,
  adsterraBanner300x250: true,
  adsterraBanner468x60: true,
  adsterraBanner160x600: true,
  adsterraBanner728x90: true
};

export interface AppSettings extends AnnouncementBarSettings, AdsterraSettings {
  id: 'global';
  downloadAppUrl: string;
  platformName: string;
  hlsEndpoint: string;
  monetagInPagePushEnabled: boolean;
  updatedAtMs: number;
}

export const ANNOUNCEMENT_LIMITS = {
  textMaxLength: 280,
  urlMaxLength: 1000,
  buttonTextMaxLength: 40,
  defaultButtonText: 'Explore Now',
  defaultText: 'Welcome to CINEVERSE — Discover free HD movies, TV series, and new releases daily! 🎬'
} as const;

export const DEFAULT_APP_SETTINGS: AppSettings = {
  id: 'global',
  downloadAppUrl: '',
  platformName: 'CINEVERSE',
  hlsEndpoint: 'https://stream.cineverse.app/hls',
  announcementEnabled: true,
  announcementText: ANNOUNCEMENT_LIMITS.defaultText,
  announcementUrl: '',
  announcementButtonText: ANNOUNCEMENT_LIMITS.defaultButtonText,
  monetagInPagePushEnabled: false,
  ...DEFAULT_ADSTERRA_SETTINGS,
  updatedAtMs: 0
};

function toMillis(val: unknown): number {
  if (!val) return 0;
  if (val instanceof Timestamp) return val.toMillis();
  if (typeof (val as { toMillis?: () => number }).toMillis === 'function') {
    return (val as { toMillis: () => number }).toMillis();
  }
  if (typeof val === 'number' && Number.isFinite(val)) return val;
  if (typeof val === 'string') {
    const parsed = Date.parse(val);
    return Number.isNaN(parsed) ? 0 : parsed;
  }
  return 0;
}

export function isValidHttpUrl(url: string): boolean {
  const trimmed = url.trim();
  if (!trimmed) return true;
  if (trimmed.length > 1000) return false;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function isValidAnnouncementUrl(url: string): boolean {
  const trimmed = url.trim();
  if (!trimmed) return true;
  if (trimmed.length > ANNOUNCEMENT_LIMITS.urlMaxLength) return false;
  if (trimmed === '/') return true;
  if (trimmed.startsWith('/') && !trimmed.startsWith('//')) {
    return !/\s/.test(trimmed);
  }
  return isValidHttpUrl(trimmed);
}

/** Strips raw http(s)/www URLs from announcement message copy so destination links are never shown in text. */
export function sanitizeAnnouncementDisplayText(raw: string): string {
  const cleaned = (raw || '')
    .replace(/https?:\/\/\S+/gi, '')
    .replace(/\bwww\.\S+/gi, '')
    .replace(/\s{2,}/g, ' ')
    .trim();
  return cleaned;
}

export function containsRawUrl(raw: string): boolean {
  return /https?:\/\/\S+|\bwww\.\S+/i.test(raw || '');
}

export function normalizeAppDownloadUrl(raw: string): string {
  const trimmed = (raw || '').trim().slice(0, 1000);
  if (!trimmed) return '';
  if (!isValidHttpUrl(trimmed)) return '';
  return trimmed;
}

function normalizeAppSettings(data: Record<string, unknown> | undefined): AppSettings {
  if (!data) return { ...DEFAULT_APP_SETTINGS };
  const rawUrl = typeof data.downloadAppUrl === 'string' ? data.downloadAppUrl.trim() : '';
  const rawAnnouncementUrl = typeof data.announcementUrl === 'string' ? data.announcementUrl.trim() : '';
  const rawAnnouncementText =
    typeof data.announcementText === 'string'
      ? data.announcementText.trim().slice(0, ANNOUNCEMENT_LIMITS.textMaxLength)
      : DEFAULT_APP_SETTINGS.announcementText;
  const rawButtonText =
    typeof data.announcementButtonText === 'string' && data.announcementButtonText.trim()
      ? data.announcementButtonText.trim().slice(0, ANNOUNCEMENT_LIMITS.buttonTextMaxLength)
      : ANNOUNCEMENT_LIMITS.defaultButtonText;

  return {
    id: 'global',
    downloadAppUrl: isValidHttpUrl(rawUrl) ? rawUrl : '',
    platformName:
      typeof data.platformName === 'string' && data.platformName.trim()
        ? data.platformName.trim().slice(0, 120)
        : DEFAULT_APP_SETTINGS.platformName,
    hlsEndpoint:
      typeof data.hlsEndpoint === 'string' && data.hlsEndpoint.trim()
        ? data.hlsEndpoint.trim().slice(0, 500)
        : DEFAULT_APP_SETTINGS.hlsEndpoint,
    announcementEnabled:
      typeof data.announcementEnabled === 'boolean'
        ? data.announcementEnabled
        : DEFAULT_APP_SETTINGS.announcementEnabled,
    announcementText: rawAnnouncementText,
    announcementUrl: isValidAnnouncementUrl(rawAnnouncementUrl) ? rawAnnouncementUrl : '',
    announcementButtonText: rawButtonText,
    monetagInPagePushEnabled: data.monetagInPagePushEnabled === true,
    adsterraEnabled:
      typeof data.adsterraEnabled === 'boolean'
        ? data.adsterraEnabled
        : DEFAULT_ADSTERRA_SETTINGS.adsterraEnabled,
    adsterraMobileEnabled:
      typeof data.adsterraMobileEnabled === 'boolean'
        ? data.adsterraMobileEnabled
        : DEFAULT_ADSTERRA_SETTINGS.adsterraMobileEnabled,
    adsterraDesktopEnabled:
      typeof data.adsterraDesktopEnabled === 'boolean'
        ? data.adsterraDesktopEnabled
        : DEFAULT_ADSTERRA_SETTINGS.adsterraDesktopEnabled,
    adsterraNativeEnabled:
      typeof data.adsterraNativeEnabled === 'boolean'
        ? data.adsterraNativeEnabled
        : DEFAULT_ADSTERRA_SETTINGS.adsterraNativeEnabled,
    adsterraBanner320x50:
      typeof data.adsterraBanner320x50 === 'boolean'
        ? data.adsterraBanner320x50
        : DEFAULT_ADSTERRA_SETTINGS.adsterraBanner320x50,
    adsterraNativeBanner:
      typeof data.adsterraNativeBanner === 'boolean'
        ? data.adsterraNativeBanner
        : DEFAULT_ADSTERRA_SETTINGS.adsterraNativeBanner,
    adsterraBanner300x250:
      typeof data.adsterraBanner300x250 === 'boolean'
        ? data.adsterraBanner300x250
        : DEFAULT_ADSTERRA_SETTINGS.adsterraBanner300x250,
    adsterraBanner468x60:
      typeof data.adsterraBanner468x60 === 'boolean'
        ? data.adsterraBanner468x60
        : DEFAULT_ADSTERRA_SETTINGS.adsterraBanner468x60,
    adsterraBanner160x600:
      typeof data.adsterraBanner160x600 === 'boolean'
        ? data.adsterraBanner160x600
        : DEFAULT_ADSTERRA_SETTINGS.adsterraBanner160x600,
    adsterraBanner728x90:
      typeof data.adsterraBanner728x90 === 'boolean'
        ? data.adsterraBanner728x90
        : DEFAULT_ADSTERRA_SETTINGS.adsterraBanner728x90,
    updatedAtMs: toMillis(data.updatedAt)
  };
}

let latestCachedSettings: AppSettings = { ...DEFAULT_APP_SETTINGS };

function createSharedSnapshot<T>(
  subscribeUnderlying: (emit: (val: T) => void) => () => void
): (onData: (val: T) => void) => () => void {
  const listeners = new Set<(val: T) => void>();
  let unsub: (() => void) | null = null;
  let hasLatest = false;
  let latestValue: T | undefined;

  return (onData: (val: T) => void) => {
    listeners.add(onData);
    if (hasLatest) {
      onData(latestValue as T);
    }
    if (!unsub) {
      unsub = subscribeUnderlying((val) => {
        hasLatest = true;
        latestValue = val;
        listeners.forEach((cb) => cb(val));
      });
    }
    return () => {
      listeners.delete(onData);
      if (listeners.size === 0 && unsub) {
        unsub();
        unsub = null;
        hasLatest = false;
        latestValue = undefined;
      }
    };
  };
}

const subscribeAppSettingsShared = createSharedSnapshot<AppSettings>((emit) => {
  const ref = doc(db, 'appSettings', 'global');
  return onSnapshot(
    ref,
    (snap) => {
      if (snap.exists()) {
        const normalized = normalizeAppSettings(snap.data() as Record<string, unknown>);
        latestCachedSettings = normalized;
        emit(normalized);
      } else {
        const fallback = { ...DEFAULT_APP_SETTINGS };
        latestCachedSettings = fallback;
        emit(fallback);
      }
    },
    (err) => {
      console.warn('App settings listener note:', err?.message || err);
      const fallback = { ...DEFAULT_APP_SETTINGS };
      latestCachedSettings = fallback;
      emit(fallback);
    }
  );
});

export function subscribeAppSettings(
  onData: (settings: AppSettings) => void
): () => void {
  return subscribeAppSettingsShared(onData);
}

export async function saveAppSettings(input: {
  downloadAppUrl: string;
  platformName?: string;
  hlsEndpoint?: string;
  announcementEnabled?: boolean;
  announcementText?: string;
  announcementUrl?: string;
  announcementButtonText?: string;
  monetagInPagePushEnabled?: boolean;
} & Partial<AdsterraSettings>): Promise<void> {
  const path = 'appSettings/global';
  const cleanUrl = (input.downloadAppUrl || '').trim().slice(0, 1000);
  if (cleanUrl && !isValidHttpUrl(cleanUrl)) {
    throw new Error('Download URL must start with https:// or http:// (or leave blank to unset).');
  }

  const cleanName = (input.platformName || latestCachedSettings.platformName || DEFAULT_APP_SETTINGS.platformName).trim().slice(0, 120) || 'CINEVERSE';
  const cleanHls = (input.hlsEndpoint || latestCachedSettings.hlsEndpoint || DEFAULT_APP_SETTINGS.hlsEndpoint).trim().slice(0, 500);
  if (cleanHls && !isValidHttpUrl(cleanHls)) {
    throw new Error('HLS Endpoint must start with https:// or http://.');
  }

  const nextAnnouncementEnabled =
    typeof input.announcementEnabled === 'boolean'
      ? input.announcementEnabled
      : latestCachedSettings.announcementEnabled;
  const nextAnnouncementText =
    typeof input.announcementText === 'string'
      ? input.announcementText.trim().slice(0, ANNOUNCEMENT_LIMITS.textMaxLength)
      : latestCachedSettings.announcementText;
  const nextAnnouncementUrl =
    typeof input.announcementUrl === 'string'
      ? input.announcementUrl.trim().slice(0, ANNOUNCEMENT_LIMITS.urlMaxLength)
      : latestCachedSettings.announcementUrl;
  if (nextAnnouncementUrl && !isValidAnnouncementUrl(nextAnnouncementUrl)) {
    throw new Error('Destination URL must start with https://, http://, or / (or leave blank).');
  }
  const nextAnnouncementButtonText =
    typeof input.announcementButtonText === 'string'
      ? input.announcementButtonText.trim().slice(0, ANNOUNCEMENT_LIMITS.buttonTextMaxLength) || ANNOUNCEMENT_LIMITS.defaultButtonText
      : latestCachedSettings.announcementButtonText || ANNOUNCEMENT_LIMITS.defaultButtonText;

  const nextMonetagInPagePushEnabled =
    typeof input.monetagInPagePushEnabled === 'boolean'
      ? input.monetagInPagePushEnabled
      : latestCachedSettings.monetagInPagePushEnabled === true;

  const resolveAdsterraBool = (key: keyof AdsterraSettings): boolean =>
    typeof input[key] === 'boolean'
      ? (input[key] as boolean)
      : latestCachedSettings[key] === true;

  const payload = {
    id: 'global',
    downloadAppUrl: cleanUrl,
    platformName: cleanName,
    hlsEndpoint: cleanHls,
    announcementEnabled: nextAnnouncementEnabled,
    announcementText: nextAnnouncementText,
    announcementUrl: nextAnnouncementUrl,
    announcementButtonText: nextAnnouncementButtonText,
    monetagInPagePushEnabled: nextMonetagInPagePushEnabled,
    adsterraEnabled: resolveAdsterraBool('adsterraEnabled'),
    adsterraMobileEnabled: resolveAdsterraBool('adsterraMobileEnabled'),
    adsterraDesktopEnabled: resolveAdsterraBool('adsterraDesktopEnabled'),
    adsterraNativeEnabled: resolveAdsterraBool('adsterraNativeEnabled'),
    adsterraBanner320x50: resolveAdsterraBool('adsterraBanner320x50'),
    adsterraNativeBanner: resolveAdsterraBool('adsterraNativeBanner'),
    adsterraBanner300x250: resolveAdsterraBool('adsterraBanner300x250'),
    adsterraBanner468x60: resolveAdsterraBool('adsterraBanner468x60'),
    adsterraBanner160x600: resolveAdsterraBool('adsterraBanner160x600'),
    adsterraBanner728x90: resolveAdsterraBool('adsterraBanner728x90'),
    updatedAt: serverTimestamp()
  };

  try {
    await setDoc(doc(db, 'appSettings', 'global'), payload);
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
    throw err;
  }
}

export async function saveAnnouncementSettings(input: AnnouncementBarSettings): Promise<void> {
  await saveAppSettings({
    downloadAppUrl: latestCachedSettings.downloadAppUrl,
    platformName: latestCachedSettings.platformName,
    hlsEndpoint: latestCachedSettings.hlsEndpoint,
    announcementEnabled: input.announcementEnabled,
    announcementText: input.announcementText,
    announcementUrl: input.announcementUrl,
    announcementButtonText: input.announcementButtonText
  });
}

export async function saveMonetagSettings(enabled: boolean): Promise<void> {
  await saveAppSettings({
    downloadAppUrl: latestCachedSettings.downloadAppUrl,
    platformName: latestCachedSettings.platformName,
    hlsEndpoint: latestCachedSettings.hlsEndpoint,
    announcementEnabled: latestCachedSettings.announcementEnabled,
    announcementText: latestCachedSettings.announcementText,
    announcementUrl: latestCachedSettings.announcementUrl,
    announcementButtonText: latestCachedSettings.announcementButtonText,
    monetagInPagePushEnabled: Boolean(enabled)
  });
}

export async function saveAdsterraSettings(input: AdsterraSettings): Promise<void> {
  await saveAppSettings({
    downloadAppUrl: latestCachedSettings.downloadAppUrl,
    platformName: latestCachedSettings.platformName,
    hlsEndpoint: latestCachedSettings.hlsEndpoint,
    announcementEnabled: latestCachedSettings.announcementEnabled,
    announcementText: latestCachedSettings.announcementText,
    announcementUrl: latestCachedSettings.announcementUrl,
    announcementButtonText: latestCachedSettings.announcementButtonText,
    monetagInPagePushEnabled: latestCachedSettings.monetagInPagePushEnabled === true,
    adsterraEnabled: Boolean(input.adsterraEnabled),
    adsterraMobileEnabled: Boolean(input.adsterraMobileEnabled),
    adsterraDesktopEnabled: Boolean(input.adsterraDesktopEnabled),
    adsterraNativeEnabled: Boolean(input.adsterraNativeEnabled),
    adsterraBanner320x50: Boolean(input.adsterraBanner320x50),
    adsterraNativeBanner: Boolean(input.adsterraNativeBanner),
    adsterraBanner300x250: Boolean(input.adsterraBanner300x250),
    adsterraBanner468x60: Boolean(input.adsterraBanner468x60),
    adsterraBanner160x600: Boolean(input.adsterraBanner160x600),
    adsterraBanner728x90: Boolean(input.adsterraBanner728x90)
  });
}

