import React, { useEffect, useState } from 'react';
import { subscribeAppSettings } from '../services/appSettingsService';

export const MONETAG_IN_PAGE_PUSH_ZONE = '12605665';
export const MONETAG_IN_PAGE_PUSH_SRC = 'https://nap5k.com/tag.min.js';
const MONETAG_SCRIPT_MARKER = 'data-cineverse-monetag-ipp';

let hasInjectedMonetagScript = false;

function isMonetagScriptPresent(): boolean {
  if (typeof document === 'undefined') return false;
  return Boolean(
    document.querySelector(
      `script[${MONETAG_SCRIPT_MARKER}="${MONETAG_IN_PAGE_PUSH_ZONE}"], script[data-zone="${MONETAG_IN_PAGE_PUSH_ZONE}"], script[src="${MONETAG_IN_PAGE_PUSH_SRC}"]`
    )
  );
}

function injectMonetagInPagePushOnce(): void {
  if (typeof document === 'undefined') return;
  if (hasInjectedMonetagScript || isMonetagScriptPresent()) {
    hasInjectedMonetagScript = true;
    return;
  }

  const target = [document.documentElement, document.body].filter(Boolean).pop();
  if (!target) return;

  const script = document.createElement('script');
  script.async = true;
  script.dataset.zone = MONETAG_IN_PAGE_PUSH_ZONE;
  script.setAttribute(MONETAG_SCRIPT_MARKER, MONETAG_IN_PAGE_PUSH_ZONE);
  script.src = MONETAG_IN_PAGE_PUSH_SRC;

  hasInjectedMonetagScript = true;
  target.appendChild(script);
}

interface MonetagInPagePushProps {
  /** True on video playback pages and Admin CMS so ads never interfere with controls or management. */
  isBlockedRoute: boolean;
}

/**
 * Headless singleton loader for the approved Monetag In-Page Push zone (12605665).
 * - Disabled by default until explicitly enabled in Admin CMS (`appSettings/global.monetagInPagePushEnabled`).
 * - Hardcoded allowlisted script URL and zone ID (never executes arbitrary user-entered scripts).
 * - Injects the external tag strictly once across re-renders and SPA route changes.
 */
export const MonetagInPagePush: React.FC<MonetagInPagePushProps> = ({ isBlockedRoute }) => {
  const [enabled, setEnabled] = useState(false);

  useEffect(() => {
    return subscribeAppSettings((settings) => {
      setEnabled(settings.monetagInPagePushEnabled === true);
    });
  }, []);

  useEffect(() => {
    if (!enabled || isBlockedRoute) return;
    injectMonetagInPagePushOnce();
  }, [enabled, isBlockedRoute]);

  return null;
};
