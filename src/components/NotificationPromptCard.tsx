import React, { useEffect, useState } from 'react';
import { Bell, X, Sparkles, ArrowRight, Film, CheckCircle2, AlertCircle } from 'lucide-react';
import {
  enablePushNotifications,
  getBrowserNotificationPermission,
  hasDismissedPushPrompt,
  markPushPromptDismissed,
  NOTIFICATION_EVENTS,
  NotificationItem,
  PushSubscriptionState
} from '../services/pushNotificationService';

interface NotificationPromptCardProps {
  isBlockedByOverlay?: boolean;
  onSubscribed?: (state: PushSubscriptionState) => void;
}

export const NotificationPromptCard: React.FC<NotificationPromptCardProps> = ({
  isBlockedByOverlay = false,
  onSubscribed
}) => {
  const [visible, setVisible] = useState(false);
  const [isEnabling, setIsEnabling] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'info'; text: string } | null>(null);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    if (isBlockedByOverlay) return;
    if (hasDismissedPushPrompt()) return;
    const perm = getBrowserNotificationPermission();
    if (perm !== 'default') return;

    const timer = window.setTimeout(() => {
      setVisible(true);
    }, 3200);

    return () => window.clearTimeout(timer);
  }, [isBlockedByOverlay]);

  useEffect(() => {
    const onStateChanged = (e: Event) => {
      const detail = (e as CustomEvent<PushSubscriptionState>).detail;
      if (detail?.subscribed || detail?.permission === 'denied') {
        setVisible(false);
      }
    };
    window.addEventListener(NOTIFICATION_EVENTS.STATE_CHANGED, onStateChanged);
    return () => window.removeEventListener(NOTIFICATION_EVENTS.STATE_CHANGED, onStateChanged);
  }, []);

  if (!visible && !feedback) return null;

  const handleEnable = async () => {
    setIsEnabling(true);
    try {
      const result = await enablePushNotifications();
      onSubscribed?.(result);
      if (result.subscribed) {
        setFeedback({
          type: 'success',
          text: result.statusMessage || 'Release alerts enabled!'
        });
        setVisible(false);
        setTimeout(() => setFeedback(null), 4500);
      } else {
        setFeedback({
          type: 'info',
          text:
            result.statusMessage ||
            'Browser notifications remain disabled. You can change this anytime in your browser settings.'
        });
        setVisible(false);
        setTimeout(() => setFeedback(null), 5000);
      }
    } finally {
      setIsEnabling(false);
    }
  };

  const handleDismiss = () => {
    markPushPromptDismissed();
    setVisible(false);
  };

  return (
    <>
      {visible && (
        <aside
          aria-label="Release notifications invitation"
          className="fixed bottom-[136px] right-3 sm:right-6 lg:bottom-24 lg:right-6 z-40 w-[calc(100vw-1.5rem)] max-w-sm rounded-2xl p-4 bg-[#0B0C18]/92 backdrop-blur-2xl border border-[#8B5CF6]/45 shadow-[0_20px_50px_-10px_rgba(0,0,0,0.95),0_0_28px_-8px_rgba(229,9,53,0.4)] text-white animate-in fade-in slide-in-from-bottom-4 duration-300"
        >
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-[#E50935] to-[#7C3AED] flex items-center justify-center shrink-0 shadow-[0_4px_16px_rgba(229,9,53,0.5)]">
              <Bell className="w-5 h-5 text-white" />
            </div>

            <div className="flex-1 min-w-0">
              <div className="flex items-start justify-between gap-2">
                <h3 className="text-sm font-bold text-white leading-snug">
                  Never Miss a New Release!
                </h3>
                <button
                  type="button"
                  onClick={handleDismiss}
                  aria-label="Dismiss notification prompt"
                  className="p-1 rounded-lg text-white/60 hover:text-white hover:bg-white/10 transition-colors shrink-0"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <p className="text-xs text-[#B8B4BC] mt-1 leading-relaxed">
                Get notified when new movies, TV Series and Web Series arrive on CINEVERSE.
              </p>

              <div className="flex items-center gap-2 mt-3.5">
                <button
                  type="button"
                  onClick={handleEnable}
                  disabled={isEnabling}
                  className="px-3.5 py-2 rounded-full bg-gradient-to-r from-[#E50935] to-[#C8102E] hover:brightness-110 text-white text-xs font-bold flex items-center gap-1.5 shadow-[0_6px_18px_-4px_rgba(229,9,53,0.6)] transition-all disabled:opacity-60"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>{isEnabling ? 'Enabling...' : 'Enable Notifications'}</span>
                </button>
                <button
                  type="button"
                  onClick={handleDismiss}
                  className="px-3 py-2 rounded-full bg-white/[0.06] hover:bg-white/[0.12] border border-white/15 text-xs font-semibold text-white/85 transition-colors"
                >
                  Not Now
                </button>
              </div>
            </div>
          </div>
        </aside>
      )}

      {feedback && (
        <div
          role="status"
          className={`fixed bottom-[136px] right-3 sm:right-6 lg:bottom-24 lg:right-6 z-40 max-w-sm rounded-2xl p-3.5 backdrop-blur-2xl border shadow-2xl text-xs flex items-center gap-2.5 ${
            feedback.type === 'success'
              ? 'bg-[#0B1612]/95 border-emerald-500/45 text-emerald-200'
              : 'bg-[#12101C]/95 border-[#3B82F6]/45 text-white/90'
          }`}
        >
          {feedback.type === 'success' ? (
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          ) : (
            <AlertCircle className="w-4 h-4 text-[#3B82F6] shrink-0" />
          )}
          <span className="flex-1 leading-relaxed">{feedback.text}</span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="p-1 rounded hover:bg-white/10"
            aria-label="Close feedback"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}
    </>
  );
};

interface LiveNotificationToastProps {
  onNavigateUrl: (url: string) => void;
}

export const LiveNotificationToast: React.FC<LiveNotificationToastProps> = ({ onNavigateUrl }) => {
  const [activeToast, setActiveToast] = useState<NotificationItem | null>(null);

  useEffect(() => {
    const onToast = (e: Event) => {
      const detail = (e as CustomEvent<NotificationItem>).detail;
      if (!detail) return;
      setActiveToast(detail);
    };
    window.addEventListener(NOTIFICATION_EVENTS.TOAST_RECEIVED, onToast);
    return () => window.removeEventListener(NOTIFICATION_EVENTS.TOAST_RECEIVED, onToast);
  }, []);

  useEffect(() => {
    if (!activeToast) return;
    const timer = window.setTimeout(() => setActiveToast(null), 7000);
    return () => window.clearTimeout(timer);
  }, [activeToast]);

  if (!activeToast) return null;

  return (
    <div
      role="alert"
      className="fixed top-20 right-4 z-50 w-[calc(100vw-2rem)] max-w-sm rounded-2xl p-3.5 bg-[#0A0B16]/95 backdrop-blur-2xl border border-[#E50935]/55 shadow-[0_20px_50px_-10px_rgba(0,0,0,0.95),0_0_24px_-6px_rgba(139,92,246,0.45)] text-white flex items-start gap-3 animate-in fade-in slide-in-from-top-3 duration-200"
    >
      {activeToast.posterUrl ? (
        <img
          src={activeToast.posterUrl}
          alt={activeToast.title}
          className="w-11 h-16 rounded-lg object-cover shrink-0 border border-white/15"
          referrerPolicy="no-referrer"
        />
      ) : (
        <div className="w-11 h-16 rounded-lg bg-[#1A1022] border border-white/15 flex items-center justify-center shrink-0">
          <Film className="w-5 h-5 text-[#E50935]" />
        </div>
      )}

      <div className="flex-1 min-w-0">
        <div className="flex items-start justify-between gap-2">
          <h4 className="text-xs font-bold text-white leading-snug line-clamp-1">
            {activeToast.title}
          </h4>
          <button
            type="button"
            onClick={() => setActiveToast(null)}
            aria-label="Close notification"
            className="p-0.5 rounded text-white/60 hover:text-white"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
        <p className="text-[11px] text-[#B8B4BC] mt-1 line-clamp-2 leading-relaxed">
          {activeToast.message}
        </p>
        <button
          type="button"
          onClick={() => {
            const url = activeToast.url || '/';
            setActiveToast(null);
            onNavigateUrl(url);
          }}
          className="mt-2 inline-flex items-center gap-1 text-[11px] font-bold text-[#F04478] hover:text-white transition-colors"
        >
          <span>Watch Now</span>
          <ArrowRight className="w-3 h-3" />
        </button>
      </div>
    </div>
  );
};
