import React, { useEffect, useState } from 'react';
import { Cookie, ShieldCheck, SlidersHorizontal, X } from 'lucide-react';
import {
  acceptAllCookies,
  CookiePreferences,
  getCookiePreferences,
  onOpenCookiePreferencesModal,
  rejectOptionalCookies,
  saveCookiePreferences
} from '../services/cookieConsentService';

interface CookieConsentBannerProps {
  onOpenPrivacyPolicy?: () => void;
}

export const CookieConsentBanner: React.FC<CookieConsentBannerProps> = ({
  onOpenPrivacyPolicy
}) => {
  const [prefs, setPrefs] = useState<CookiePreferences>(() => getCookiePreferences());
  const [manageOpen, setManageOpen] = useState(false);
  const [viewingPrefs, setViewingPrefs] = useState(prefs.viewingPreferences);
  const [notifPrefs, setNotifPrefs] = useState(prefs.notificationPreferences);

  useEffect(() => {
    return onOpenCookiePreferencesModal(() => {
      const latest = getCookiePreferences();
      setPrefs(latest);
      setViewingPrefs(latest.viewingPreferences);
      setNotifPrefs(latest.notificationPreferences);
      setManageOpen(true);
    });
  }, []);

  const showBanner = prefs.status === 'unset' && !manageOpen;

  const handleAcceptAll = () => {
    setPrefs(acceptAllCookies());
    setManageOpen(false);
  };

  const handleRejectOptional = () => {
    setPrefs(rejectOptionalCookies());
    setManageOpen(false);
  };

  const handleSaveCustom = () => {
    const saved = saveCookiePreferences({
      status: 'custom',
      viewingPreferences: viewingPrefs,
      notificationPreferences: notifPrefs
    });
    setPrefs(saved);
    setManageOpen(false);
  };

  return (
    <>
      {showBanner && (
        <section
          aria-label="Cookie and Privacy Preferences"
          className="fixed bottom-[74px] left-3 right-3 sm:right-auto lg:bottom-4 lg:left-4 z-30 sm:w-[calc(100vw-2rem)] max-w-md rounded-2xl p-4 bg-[#0B0C18]/92 backdrop-blur-2xl border border-[#3B82F6]/35 shadow-[0_18px_46px_-10px_rgba(0,0,0,0.94)] text-white"
        >
          <div className="flex items-start gap-3">
            <div className="w-9 h-9 rounded-xl bg-[#3B82F6]/15 border border-[#3B82F6]/40 flex items-center justify-center shrink-0">
              <Cookie className="w-4 h-4 text-[#60A5FA]" />
            </div>

            <div className="flex-1 min-w-0">
              <h3 className="text-xs sm:text-sm font-bold text-white">
                Cookie &amp; Privacy Preferences
              </h3>
              <p className="text-[11px] sm:text-xs text-[#B8B4BC] mt-1 leading-relaxed">
                CINEVERSE uses essential storage for sign-in sessions and optional local preferences for your region and viewing experience. Browser push notifications are controlled separately.{' '}
                {onOpenPrivacyPolicy && (
                  <button
                    type="button"
                    onClick={onOpenPrivacyPolicy}
                    className="text-[#F04478] hover:underline font-semibold"
                  >
                    Privacy Policy
                  </button>
                )}
              </p>

              <div className="flex flex-wrap items-center gap-2 mt-3">
                <button
                  type="button"
                  onClick={handleAcceptAll}
                  className="px-3.5 py-1.5 rounded-full bg-[#E50935] hover:bg-[#C8102E] text-white text-xs font-bold transition-colors"
                >
                  Accept All
                </button>
                <button
                  type="button"
                  onClick={handleRejectOptional}
                  className="px-3 py-1.5 rounded-full bg-white/[0.06] hover:bg-white/[0.12] border border-white/15 text-xs font-semibold text-white/90 transition-colors"
                >
                  Reject Optional Cookies
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setViewingPrefs(prefs.viewingPreferences);
                    setNotifPrefs(prefs.notificationPreferences);
                    setManageOpen(true);
                  }}
                  className="px-3 py-1.5 rounded-full bg-white/[0.04] hover:bg-white/[0.1] border border-[#3B82F6]/35 text-xs font-semibold text-[#93C5FD] flex items-center gap-1 transition-colors"
                >
                  <SlidersHorizontal className="w-3 h-3" />
                  <span>Manage Preferences</span>
                </button>
              </div>
            </div>
          </div>
        </section>
      )}

      {manageOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Manage Cookie and Privacy Preferences"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md"
        >
          <div className="w-full max-w-md rounded-2xl bg-[#0B0C16] border border-[#3B82F6]/40 shadow-2xl p-5 text-white flex flex-col gap-4">
            <div className="flex items-center justify-between border-b border-white/10 pb-3">
              <div className="flex items-center gap-2.5">
                <ShieldCheck className="w-5 h-5 text-[#3B82F6]" />
                <h2 className="text-base font-bold">Manage Cookie Preferences</h2>
              </div>
              <button
                type="button"
                onClick={() => setManageOpen(false)}
                aria-label="Close cookie preferences"
                className="p-1.5 rounded-lg text-white/60 hover:text-white hover:bg-white/10"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex flex-col gap-3 text-xs">
              <div className="p-3 rounded-xl bg-white/[0.04] border border-white/10 flex items-center justify-between gap-3">
                <div>
                  <div className="font-bold text-white">Essential Storage</div>
                  <div className="text-[#B8B4BC] mt-0.5">
                    Required for Firebase authentication and security preferences.
                  </div>
                </div>
                <span className="px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-300 font-bold text-[10px] shrink-0">
                  Always Active
                </span>
              </div>

              <label className="p-3 rounded-xl bg-white/[0.04] border border-white/10 flex items-center justify-between gap-3 cursor-pointer">
                <div>
                  <div className="font-bold text-white">Viewing &amp; Country Preferences</div>
                  <div className="text-[#B8B4BC] mt-0.5">
                    Remembers your selected country cinema bar, theme, and region.
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={viewingPrefs}
                  onChange={(e) => setViewingPrefs(e.target.checked)}
                  className="w-4 h-4 accent-[#E50935]"
                />
              </label>

              <label className="p-3 rounded-xl bg-white/[0.04] border border-white/10 flex items-center justify-between gap-3 cursor-pointer">
                <div>
                  <div className="font-bold text-white">Notification Preference Memory</div>
                  <div className="text-[#B8B4BC] mt-0.5">
                    Remembers your notification banner dismissal and category choices (separate from browser permission).
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={notifPrefs}
                  onChange={(e) => setNotifPrefs(e.target.checked)}
                  className="w-4 h-4 accent-[#E50935]"
                />
              </label>
            </div>

            <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-white/10">
              <button
                type="button"
                onClick={handleRejectOptional}
                className="px-3.5 py-2 rounded-full bg-white/[0.06] hover:bg-white/[0.12] border border-white/15 text-xs font-semibold"
              >
                Reject Optional Cookies
              </button>
              <button
                type="button"
                onClick={handleSaveCustom}
                className="px-4 py-2 rounded-full bg-[#E50935] hover:bg-[#C8102E] text-white text-xs font-bold"
              >
                Save Preferences
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
