import { useEffect, useState } from 'react';
import { getAllCountries, getCountryByCode, WORLDWIDE_COUNTRIES } from '../data/worldwideCountries';
import { CountryDefinition } from '../types/country';

const COUNTRY_STORAGE_KEY = 'cineverse_selected_country';
const COUNTRY_EVENT = 'cineverse-country-changed';

/**
 * Detect approximate visitor country from browser time zone and language
 * without sending network calls or tracking personal information.
 */
export function detectApproximateCountryCode(): string {
  if (typeof window === 'undefined') return 'GLOBAL';

  try {
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || '';
    const tzLower = tz.toLowerCase();

    // Time zone mappings to our 20+ supported countries
    if (tzLower.includes('karachi')) return 'PK';
    if (tzLower.includes('kolkata') || tzLower.includes('calcutta') || tzLower.includes('mumbai')) return 'IN';
    if (tzLower.includes('paris')) return 'FR';
    if (tzLower.includes('seoul')) return 'KR';
    if (tzLower.includes('tokyo')) return 'JP';
    if (tzLower.includes('new_york') || tzLower.includes('los_angeles') || tzLower.includes('chicago') || tzLower.includes('denver')) return 'US';
    if (tzLower.includes('london')) return 'GB';
    if (tzLower.includes('istanbul')) return 'TR';
    if (tzLower.includes('madrid')) return 'ES';
    if (tzLower.includes('berlin')) return 'DE';
    if (tzLower.includes('rome')) return 'IT';
    if (tzLower.includes('shanghai') || tzLower.includes('beijing') || tzLower.includes('hong_kong')) return 'CN';
    if (tzLower.includes('sao_paulo') || tzLower.includes('rio')) return 'BR';
    if (tzLower.includes('mexico')) return 'MX';
    if (tzLower.includes('toronto') || tzLower.includes('vancouver') || tzLower.includes('montreal')) return 'CA';
    if (tzLower.includes('sydney') || tzLower.includes('melbourne') || tzLower.includes('brisbane')) return 'AU';
    if (tzLower.includes('cairo')) return 'EG';
    if (tzLower.includes('lagos')) return 'NG';
    if (tzLower.includes('bangkok')) return 'TH';
    if (tzLower.includes('jakarta')) return 'ID';

    // Fallback: check navigator.languages (e.g. "fr-FR", "ko-KR", "ja-JP", "ur-PK")
    const languages = navigator.languages || [navigator.language || ''];
    for (const lang of languages) {
      const parts = lang.split('-');
      if (parts.length > 1) {
        const countryCandidate = parts[1].toUpperCase();
        if (WORLDWIDE_COUNTRIES.some((c) => c.code === countryCandidate)) {
          return countryCandidate;
        }
      }
    }
  } catch {
    // Graceful fallback on unsupported environments
  }

  return 'GLOBAL';
}

export function getSavedCountryCode(): string {
  if (typeof window === 'undefined') return 'GLOBAL';
  try {
    const saved = localStorage.getItem(COUNTRY_STORAGE_KEY);
    if (saved) {
      if (saved === 'GLOBAL') return 'GLOBAL';
      if (WORLDWIDE_COUNTRIES.some((c) => c.code === saved)) return saved;
    }
    // If first visit, run approximate detection
    const detected = detectApproximateCountryCode();
    return detected;
  } catch {
    return 'GLOBAL';
  }
}

export function setSavedCountryCode(code: string): void {
  if (typeof window === 'undefined') return;
  const upper = code.toUpperCase().trim();
  const valid = upper === 'GLOBAL' || WORLDWIDE_COUNTRIES.some((c) => c.code === upper) ? upper : 'GLOBAL';
  try {
    localStorage.setItem(COUNTRY_STORAGE_KEY, valid);
    window.dispatchEvent(new CustomEvent(COUNTRY_EVENT, { detail: valid }));
  } catch {
    // Ignore storage write issues
  }
}

export function useCountryPreference() {
  const [countryCode, setCountryCodeState] = useState<string>(() => getSavedCountryCode());

  useEffect(() => {
    const onCountryChange = (event: Event) => {
      const custom = event as CustomEvent<string>;
      if (custom.detail) {
        setCountryCodeState(custom.detail);
      } else {
        setCountryCodeState(getSavedCountryCode());
      }
    };
    window.addEventListener(COUNTRY_EVENT, onCountryChange);
    return () => window.removeEventListener(COUNTRY_EVENT, onCountryChange);
  }, []);

  const selectedCountry = countryCode === 'GLOBAL' ? null : getCountryByCode(countryCode) || null;

  const updateCountry = (nextCode: string) => {
    setSavedCountryCode(nextCode);
    setCountryCodeState(nextCode);
  };

  return {
    countryCode,
    selectedCountry,
    allCountries: getAllCountries(),
    updateCountry,
  };
}
