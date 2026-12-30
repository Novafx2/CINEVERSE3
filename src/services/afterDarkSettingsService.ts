import { doc, getDoc, setDoc } from 'firebase/firestore';
import { db } from '../lib/firebase';

export interface AfterDarkHeaderSettings {
  enabled: boolean;
  imageUrl: string;
  destinationUrl: string;
  buttonSize: 'compact' | 'normal';
  hoverEffect: boolean;
  updatedAt: string;
}

const SETTINGS_DOC_ID = 'headerButtonConfig';
const SETTINGS_COLLECTION = 'afterDarkSettings';
const STORAGE_KEY = 'cineverse_after_dark_header_settings_v1';

const DEFAULT_SETTINGS: AfterDarkHeaderSettings = {
  enabled: true,
  imageUrl: '/assets/aistudio/c574416f-c2ad-42b9-adc8-ffdd626cea83_f932c304.png',
  destinationUrl: '/after-dark',
  buttonSize: 'normal',
  hoverEffect: true,
  updatedAt: new Date().toISOString()
};

export function getLocalAfterDarkSettings(): AfterDarkHeaderSettings {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      return { ...DEFAULT_SETTINGS, ...JSON.parse(raw) };
    }
  } catch (e) {
    console.warn('Local after dark settings read error:', e);
  }
  return DEFAULT_SETTINGS;
}

export function setLocalAfterDarkSettings(settings: AfterDarkHeaderSettings): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
    // Dispatch custom event for real-time reactivity in navbar
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('cineverse_after_dark_settings_updated', { detail: settings }));
    }
  } catch (e) {
    console.warn('Local after dark settings write error:', e);
  }
}

export async function getAfterDarkHeaderSettings(): Promise<AfterDarkHeaderSettings> {
  // Try Firestore first
  try {
    const ref = doc(db, SETTINGS_COLLECTION, SETTINGS_DOC_ID);
    const snap = await getDoc(ref);
    if (snap.exists()) {
      const data = snap.data() as AfterDarkHeaderSettings;
      const merged = { ...DEFAULT_SETTINGS, ...data };
      setLocalAfterDarkSettings(merged);
      return merged;
    }
  } catch (e) {
    // Fallback
  }
  return getLocalAfterDarkSettings();
}

export async function saveAfterDarkHeaderSettings(settings: AfterDarkHeaderSettings): Promise<void> {
  const updated: AfterDarkHeaderSettings = {
    ...settings,
    updatedAt: new Date().toISOString()
  };

  setLocalAfterDarkSettings(updated);

  try {
    const ref = doc(db, SETTINGS_COLLECTION, SETTINGS_DOC_ID);
    await setDoc(ref, updated, { merge: true });
  } catch (e) {
    console.warn('Firestore saveAfterDarkHeaderSettings fallback:', e);
  }
}
