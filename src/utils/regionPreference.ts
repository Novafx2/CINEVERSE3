import { useEffect, useState } from 'react';

export interface RegionOption {
  code: string;
  label: string;
  note: string;
}

export const SUPPORTED_VIEWING_REGIONS: readonly RegionOption[] = [
  { code: 'GLOBAL', label: 'Worldwide (Global)', note: 'Full catalog accessible worldwide' },
  { code: 'PK', label: 'Pakistan', note: 'Pakistan viewing preference' },
  { code: 'IN', label: 'India', note: 'India viewing preference' },
  { code: 'AE', label: 'United Arab Emirates', note: 'UAE viewing preference' },
  { code: 'SA', label: 'Saudi Arabia', note: 'Saudi Arabia viewing preference' },
  { code: 'GB', label: 'United Kingdom', note: 'United Kingdom viewing preference' },
  { code: 'NP', label: 'Nepal', note: 'Nepal viewing preference' },
  { code: 'BD', label: 'Bangladesh', note: 'Bangladesh viewing preference' }
] as const;

const REGION_STORAGE_KEY = 'cineverse_region_preference';
const REGION_EVENT = 'cineverse-region-changed';

export function getSavedRegionCode(): string {
  if (typeof window === 'undefined') return 'GLOBAL';
  try {
    const saved = localStorage.getItem(REGION_STORAGE_KEY);
    if (saved && SUPPORTED_VIEWING_REGIONS.some(r => r.code === saved)) {
      return saved;
    }
  } catch {
    // Ignore storage access errors
  }
  return 'GLOBAL';
}

export function setSavedRegionCode(code: string): void {
  if (typeof window === 'undefined') return;
  const valid = SUPPORTED_VIEWING_REGIONS.some(r => r.code === code) ? code : 'GLOBAL';
  try {
    localStorage.setItem(REGION_STORAGE_KEY, valid);
    window.dispatchEvent(new CustomEvent(REGION_EVENT, { detail: valid }));
  } catch {
    // Ignore storage access errors
  }
}

export function useRegionPreference() {
  const [regionCode, setRegionCodeState] = useState<string>(() => getSavedRegionCode());

  useEffect(() => {
    const onRegionChange = (event: Event) => {
      const custom = event as CustomEvent<string>;
      if (custom.detail) {
        setRegionCodeState(custom.detail);
      } else {
        setRegionCodeState(getSavedRegionCode());
      }
    };
    window.addEventListener(REGION_EVENT, onRegionChange);
    return () => window.removeEventListener(REGION_EVENT, onRegionChange);
  }, []);

  const currentRegion =
    SUPPORTED_VIEWING_REGIONS.find(r => r.code === regionCode) || SUPPORTED_VIEWING_REGIONS[0];

  const updateRegion = (nextCode: string) => {
    setSavedRegionCode(nextCode);
    setRegionCodeState(nextCode);
  };

  return {
    regionCode,
    currentRegion,
    regions: SUPPORTED_VIEWING_REGIONS,
    updateRegion
  };
}
