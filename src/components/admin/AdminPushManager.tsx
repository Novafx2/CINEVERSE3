import React, { useEffect, useMemo, useState } from 'react';
import {
  Bell,
  Send,
  Sparkles,
  Users,
  CheckCircle2,
  AlertCircle,
  Tv,
  Film,
  Layers,
  Clock,
  RefreshCw,
  ExternalLink,
  ShieldCheck
} from 'lucide-react';
import { collection, getDocs, limit, orderBy, query } from 'firebase/firestore';
import { db } from '../../lib/firebase';
import { MovieItem } from '../../types/movie';
import { getMovieCanonicalPath } from '../../data/seoKeywords';
import {
  getAutoNotifyOnPublishSetting,
  sendAdminPushBroadcast,
  setAutoNotifyOnPublishSetting
} from '../../services/pushNotificationService';

interface AdminPushManagerProps {
  movies: MovieItem[];
}

interface NotificationLogRow {
  id: string;
  title: string;
  message: string;
  contentType: 'movie' | 'tv' | 'episode';
  movieId?: string;
  url?: string;
  posterUrl?: string;
  sentCount: number;
  failedCount: number;
  status: string;
  createdAt: string;
}

export const AdminPushManager: React.FC<AdminPushManagerProps> = ({ movies }) => {
  const [contentType, setContentType] = useState<'movie' | 'tv' | 'episode'>('movie');
  const [selectedMovieId, setSelectedMovieId] = useState<string>('');
  const [title, setTitle] = useState<string>('🎬 New Movie Added on CINEVERSE!');
  const [message, setMessage] = useState<string>('Stream the latest blockbuster arrival now on CINEVERSE.');
  const [targetUrl, setTargetUrl] = useState<string>('/');
  const [posterUrl, setPosterUrl] = useState<string>('');

  const [autoNotifyOnPublish, setAutoNotifyOnPublish] = useState<boolean>(true);
  const [isUpdatingAutoToggle, setIsUpdatingAutoToggle] = useState<boolean>(false);

  const [subscriberCount, setSubscriberCount] = useState<number>(0);
  const [fcmTokenCount, setFcmTokenCount] = useState<number>(0);
  const [vapidConfigured, setVapidConfigured] = useState<boolean>(false);
  const [logs, setLogs] = useState<NotificationLogRow[]>([]);
  const [isLoadingMeta, setIsLoadingMeta] = useState<boolean>(true);

  const [isSending, setIsSending] = useState<boolean>(false);
  const [isSendingTest, setIsSendingTest] = useState<boolean>(false);
  const [feedback, setFeedback] = useState<{
    type: 'success' | 'warning' | 'error';
    text: string;
    detail?: string;
  } | null>(null);

  const catalogChoices = useMemo(() => {
    const published = movies.filter((m) => m.status !== 'draft');
    if (contentType === 'movie') {
      return published.filter((m) => m.type === 'movie');
    }
    return published.filter((m) => m.type === 'tv');
  }, [movies, contentType]);

  const loadDashboardState = async () => {
    setIsLoadingMeta(true);
    try {
      const [autoSetting, configResp, subsSnap, logsSnap] = await Promise.all([
        getAutoNotifyOnPublishSetting(),
        fetch('/api/notifications/config').then((r) => (r.ok ? r.json() : null)).catch(() => null),
        getDocs(collection(db, 'pushSubscriptions')).catch(() => null),
        getDocs(query(collection(db, 'notificationLogs'), orderBy('createdAt', 'desc'), limit(15))).catch(() => null)
      ]);

      setAutoNotifyOnPublish(autoSetting);
      setVapidConfigured(Boolean(configResp?.hasVapidKey));

      if (subsSnap) {
        const docs = subsSnap.docs.map((d) => d.data() as Record<string, unknown>);
        const enabledSubs = docs.filter((d) => d.enabled === true);
        const tokenSubs = enabledSubs.filter(
          (d) => typeof d.token === 'string' && d.token.trim().length > 20
        );
        setSubscriberCount(enabledSubs.length);
        setFcmTokenCount(tokenSubs.length);
      }

      if (logsSnap) {
        const rows = logsSnap.docs.map((d) => d.data() as NotificationLogRow);
        setLogs(rows);
      }
    } finally {
      setIsLoadingMeta(false);
    }
  };

  useEffect(() => {
    void loadDashboardState();
  }, []);

  const handleSelectCatalogItem = (movieId: string) => {
    setSelectedMovieId(movieId);
    const match = movies.find((m) => m.id === movieId);
    if (!match) return;

    const yearTag = match.releaseYear ? ` (${match.releaseYear})` : '';
    const canonical = getMovieCanonicalPath(match);

    if (contentType === 'episode') {
      setTitle(`📺 New Episode Added: ${match.title}`);
      setMessage(`Watch the latest episode of ${match.title}${yearTag} now on CINEVERSE!`);
    } else if (contentType === 'tv' || match.type === 'tv') {
      setTitle(`📺 New TV Series Added: ${match.title}`);
      setMessage(`Stream ${match.title}${yearTag} now on CINEVERSE!`);
    } else {
      setTitle(`🎬 New Movie Added: ${match.title}`);
      setMessage(`Watch ${match.title}${yearTag} now on CINEVERSE!`);
    }

    setTargetUrl(canonical);
    setPosterUrl(match.posterUrl || match.backdropUrl || '');
  };

  const handleToggleAutoNotify = async () => {
    const next = !autoNotifyOnPublish;
    setIsUpdatingAutoToggle(true);
    setAutoNotifyOnPublish(next);
    try {
      await setAutoNotifyOnPublishSetting(next);
      setFeedback({
        type: 'success',
        text: next
          ? 'Automatic release alerts enabled when publishing new titles.'
          : 'Automatic release alerts paused. You can still send manual notifications anytime.'
      });
    } catch (err: any) {
      setAutoNotifyOnPublish(!next);
      setFeedback({
        type: 'error',
        text: err?.message || 'Unable to update notification automation setting.'
      });
    } finally {
      setIsUpdatingAutoToggle(false);
    }
  };

  const handleDispatch = async (isTest: boolean) => {
    const cleanTitle = title.trim();
    const cleanMessage = message.trim();
    const cleanUrl = targetUrl.trim().startsWith('/') ? targetUrl.trim() : '/';

    if (!cleanTitle || !cleanMessage) {
      setFeedback({
        type: 'error',
        text: 'Please provide both a notification title and message.'
      });
      return;
    }

    if (isTest) {
      setIsSendingTest(true);
    } else {
      setIsSending(true);
    }
    setFeedback(null);

    try {
      const result = await sendAdminPushBroadcast({
        title: isTest ? `[TEST] ${cleanTitle}` : cleanTitle,
        message: cleanMessage,
        contentType,
        movieId: selectedMovieId || undefined,
        url: cleanUrl,
        posterUrl: posterUrl.trim() || undefined,
        isTest
      });

      if (result.ok) {
        setFeedback({
          type: result.warning ? 'warning' : 'success',
          text: result.statusMessage,
          detail: result.warning
        });
      } else {
        setFeedback({
          type: 'error',
          text: result.statusMessage,
          detail: result.warning
        });
      }

      await loadDashboardState();
    } finally {
      setIsSending(false);
      setIsSendingTest(false);
    }
  };

  return (
    <div className="flex flex-col gap-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-white/10">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-2xl bg-gradient-to-tr from-[#E50935] via-[#8B5CF6] to-[#3B82F6] flex items-center justify-center shadow-lg shadow-[#E50935]/30">
            <Bell className="w-5 h-5 text-white" />
          </div>
          <div>
            <h1 className="text-xl sm:text-2xl font-extrabold text-white tracking-tight">
              Push Notification Manager
            </h1>
            <p className="text-xs text-[#B8B4BC]">
              Dispatch Web Push alerts via Firebase Cloud Messaging when movies, TV series, or episodes release.
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => void loadDashboardState()}
          disabled={isLoadingMeta}
          className="self-start sm:self-auto px-4 py-2.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-semibold text-white flex items-center gap-2 transition-colors"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${isLoadingMeta ? 'animate-spin' : ''}`} />
          <span>Refresh Stats</span>
        </button>
      </div>

      {/* Status & Stats Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="p-4 rounded-2xl bg-[#141017] border border-white/10 flex items-center gap-3.5">
          <div className="w-10 h-10 rounded-xl bg-[#3B82F6]/15 border border-[#3B82F6]/30 flex items-center justify-center text-[#60A5FA]">
            <Users className="w-5 h-5" />
          </div>
          <div>
            <div className="text-[11px] text-[#B8B4BC] uppercase tracking-wider font-semibold">
              Active Subscribers
            </div>
            <div className="text-xl font-extrabold text-white">
              {subscriberCount}{' '}
              <span className="text-xs font-normal text-[#B8B4BC]">
                ({fcmTokenCount} FCM tokens)
              </span>
            </div>
          </div>
        </div>

        <div className="p-4 rounded-2xl bg-[#141017] border border-white/10 flex items-center gap-3.5">
          <div
            className={`w-10 h-10 rounded-xl flex items-center justify-center border ${
              vapidConfigured
                ? 'bg-emerald-500/15 border-emerald-500/30 text-emerald-400'
                : 'bg-amber-500/15 border-amber-500/30 text-amber-400'
            }`}
          >
            <ShieldCheck className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <div className="text-[11px] text-[#B8B4BC] uppercase tracking-wider font-semibold">
              Web Push VAPID Key
            </div>
            <div className="text-xs font-bold text-white truncate mt-0.5">
              {vapidConfigured ? 'Configured for Remote FCM' : 'Set VITE_FIREBASE_VAPID_KEY'}
            </div>
          </div>
        </div>

        <div className="p-4 rounded-2xl bg-[#141017] border border-white/10 flex items-center justify-between gap-3">
          <div>
            <div className="text-[11px] text-[#B8B4BC] uppercase tracking-wider font-semibold">
              Auto-Notify on Publish
            </div>
            <div className="text-xs text-white/90 font-semibold mt-0.5">
              {autoNotifyOnPublish ? 'Enabled for new releases' : 'Manual send only'}
            </div>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={autoNotifyOnPublish}
            disabled={isUpdatingAutoToggle}
            onClick={() => void handleToggleAutoNotify()}
            className={`w-12 h-6 rounded-full p-0.5 transition-colors flex items-center shrink-0 ${
              autoNotifyOnPublish ? 'bg-[#E50935] justify-end' : 'bg-white/15 justify-start'
            }`}
          >
            <span className="w-5 h-5 rounded-full bg-white shadow" />
          </button>
        </div>
      </div>

      {!vapidConfigured && (
        <div className="p-4 rounded-2xl bg-[#3B82F6]/10 border border-[#3B82F6]/30 text-xs text-blue-100 flex items-start gap-3">
          <AlertCircle className="w-4 h-4 text-[#60A5FA] shrink-0 mt-0.5" />
          <div className="leading-relaxed">
            <strong>FCM Setup Note:</strong> In-app alerts and browser notification previews work immediately once a visitor grants permission. To deliver remote background Web Push messages when the site is closed, add your Firebase Cloud Messaging Web Push certificate key as{' '}
            <code className="px-1.5 py-0.5 rounded bg-black/40 text-blue-200">VITE_FIREBASE_VAPID_KEY</code>{' '}
            in environment variables.
          </div>
        </div>
      )}

      {feedback && (
        <div
          className={`p-4 rounded-2xl border text-xs flex items-start gap-3 ${
            feedback.type === 'success'
              ? 'bg-emerald-500/15 border-emerald-500/35 text-emerald-200'
              : feedback.type === 'warning'
                ? 'bg-amber-500/15 border-amber-500/35 text-amber-100'
                : 'bg-red-500/15 border-red-500/35 text-red-200'
          }`}
        >
          {feedback.type === 'success' ? (
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
          ) : (
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          )}
          <div className="flex flex-col gap-1">
            <span className="font-bold">{feedback.text}</span>
            {feedback.detail && <span className="opacity-85">{feedback.detail}</span>}
          </div>
        </div>
      )}

      {/* Composer + Live Preview */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 p-5 sm:p-6 rounded-2xl bg-[#141017] border border-white/10 flex flex-col gap-4">
          <h2 className="text-sm font-bold text-white uppercase tracking-wider flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-[#E50935]" />
            <span>Compose Release Notification</span>
          </h2>

          {/* Content Type */}
          <div className="flex flex-col gap-2">
            <label className="text-xs font-semibold text-[#B8B4BC]">Content Type</label>
            <div className="grid grid-cols-3 gap-2">
              {[
                { id: 'movie', label: 'Movie', icon: Film },
                { id: 'tv', label: 'TV Series', icon: Tv },
                { id: 'episode', label: 'Episode', icon: Layers }
              ].map((opt) => {
                const Icon = opt.icon;
                const active = contentType === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => {
                      setContentType(opt.id as 'movie' | 'tv' | 'episode');
                      setSelectedMovieId('');
                    }}
                    className={`py-2.5 px-3 rounded-xl text-xs font-bold flex items-center justify-center gap-2 border transition-all ${
                      active
                        ? 'bg-[#E50935] border-[#E50935] text-white shadow-md shadow-[#E50935]/30'
                        : 'bg-white/5 border-white/10 text-[#B8B4BC] hover:text-white'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    <span>{opt.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Catalog Selector */}
          <div className="flex flex-col gap-2">
            <label htmlFor="push-catalog-select" className="text-xs font-semibold text-[#B8B4BC]">
              Quick-Fill from Published Catalog (Optional)
            </label>
            <select
              id="push-catalog-select"
              value={selectedMovieId}
              onChange={(e) => handleSelectCatalogItem(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#09090D] border border-white/15 text-xs text-white focus:outline-none focus:border-[#E50935]"
            >
              <option value="">-- Choose a {contentType === 'movie' ? 'Movie' : 'Series'} to auto-fill --</option>
              {catalogChoices.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.title} {item.releaseYear ? `(${item.releaseYear})` : ''}
                </option>
              ))}
            </select>
          </div>

          <div className="flex flex-col gap-2">
            <label htmlFor="push-title-input" className="text-xs font-semibold text-[#B8B4BC]">
              Notification Title
            </label>
            <input
              id="push-title-input"
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              maxLength={140}
              placeholder="e.g., 🎬 New Movie Added: Oppenheimer"
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#09090D] border border-white/15 text-xs text-white focus:outline-none focus:border-[#E50935]"
            />
          </div>

          <div className="flex flex-col gap-2">
            <label htmlFor="push-message-input" className="text-xs font-semibold text-[#B8B4BC]">
              Notification Message
            </label>
            <textarea
              id="push-message-input"
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              rows={3}
              maxLength={320}
              placeholder="Watch Oppenheimer (2023) now on CINEVERSE!"
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#09090D] border border-white/15 text-xs text-white focus:outline-none focus:border-[#E50935] resize-none"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="flex flex-col gap-2">
              <label htmlFor="push-url-input" className="text-xs font-semibold text-[#B8B4BC]">
                Target Route URL
              </label>
              <input
                id="push-url-input"
                type="text"
                value={targetUrl}
                onChange={(e) => setTargetUrl(e.target.value)}
                placeholder="/movie/oppenheimer"
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#09090D] border border-white/15 text-xs text-white focus:outline-none focus:border-[#E50935]"
              />
            </div>

            <div className="flex flex-col gap-2">
              <label htmlFor="push-poster-input" className="text-xs font-semibold text-[#B8B4BC]">
                Poster Image URL (Optional)
              </label>
              <input
                id="push-poster-input"
                type="text"
                value={posterUrl}
                onChange={(e) => setPosterUrl(e.target.value)}
                placeholder="https://..."
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#09090D] border border-white/15 text-xs text-white focus:outline-none focus:border-[#E50935]"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3 pt-2">
            <button
              type="button"
              disabled={isSending || isSendingTest}
              onClick={() => void handleDispatch(false)}
              className="px-5 py-2.5 rounded-xl cine-btn-primary text-white text-xs font-bold flex items-center gap-2 shadow-lg shadow-[#E50935]/30 disabled:opacity-60"
            >
              <Send className="w-3.5 h-3.5" />
              <span>{isSending ? 'Sending...' : 'Send Notification'}</span>
            </button>

            <button
              type="button"
              disabled={isSending || isSendingTest}
              onClick={() => void handleDispatch(true)}
              className="px-4 py-2.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/15 text-xs font-semibold text-white flex items-center gap-2 transition-colors disabled:opacity-60"
            >
              <Bell className="w-3.5 h-3.5 text-[#60A5FA]" />
              <span>{isSendingTest ? 'Testing...' : 'Send Test Notification'}</span>
            </button>
          </div>
        </div>

        {/* Live Preview */}
        <div className="lg:col-span-5 p-5 sm:p-6 rounded-2xl bg-[#141017] border border-white/10 flex flex-col gap-4">
          <h2 className="text-sm font-bold text-white uppercase tracking-wider">
            Live Notification Preview
          </h2>

          <div className="p-4 rounded-2xl bg-[#0A0B14] border border-[#8B5CF6]/45 shadow-[0_16px_40px_-10px_rgba(0,0,0,0.9),0_0_24px_-8px_rgba(229,9,53,0.4)] flex items-start gap-3">
            {posterUrl ? (
              <img
                src={posterUrl}
                alt="Notification poster preview"
                className="w-12 h-16 rounded-lg object-cover border border-white/15 shrink-0"
                referrerPolicy="no-referrer"
              />
            ) : (
              <div className="w-12 h-16 rounded-lg bg-gradient-to-br from-[#E50935] to-[#7C3AED] flex items-center justify-center shrink-0">
                <Bell className="w-5 h-5 text-white" />
              </div>
            )}

            <div className="flex-1 min-w-0">
              <div className="flex items-center justify-between gap-2 text-[10px] text-white/55">
                <span className="font-bold text-[#F04478] uppercase tracking-wider">CINEVERSE</span>
                <span>Just now</span>
              </div>
              <div className="text-xs font-bold text-white mt-0.5 line-clamp-2">
                {title || 'Notification Title'}
              </div>
              <div className="text-[11px] text-[#B8B4BC] mt-1 line-clamp-2 leading-relaxed">
                {message || 'Your message preview appears here.'}
              </div>
              <div className="mt-2 inline-flex items-center gap-1 text-[10px] text-[#93C5FD] font-mono">
                <ExternalLink className="w-3 h-3" />
                <span className="truncate">{targetUrl || '/'}</span>
              </div>
            </div>
          </div>

          <p className="text-[11px] text-[#B8B4BC] leading-relaxed">
            Clicking this notification automatically focuses or opens CINEVERSE and routes the visitor directly to{' '}
            <span className="text-white font-mono">{targetUrl || '/'}</span>.
          </p>
        </div>
      </div>

      {/* Broadcast History */}
      <div className="p-5 sm:p-6 rounded-2xl bg-[#141017] border border-white/10 flex flex-col gap-4">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-bold text-white uppercase tracking-wider flex items-center gap-2">
            <Clock className="w-4 h-4 text-[#60A5FA]" />
            <span>Recent Notification Logs</span>
          </h2>
          <span className="text-[11px] text-[#B8B4BC]">{logs.length} recent dispatches</span>
        </div>

        {logs.length === 0 ? (
          <div className="p-6 rounded-xl bg-white/[0.02] border border-white/5 text-center text-xs text-[#B8B4BC]">
            No push notifications have been dispatched yet.
          </div>
        ) : (
          <div className="flex flex-col divide-y divide-white/10">
            {logs.map((row) => (
              <div key={row.id} className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div className="flex items-center gap-3 min-w-0">
                  {row.posterUrl ? (
                    <img
                      src={row.posterUrl}
                      alt={row.title}
                      className="w-9 h-12 rounded-md object-cover border border-white/10 shrink-0"
                      referrerPolicy="no-referrer"
                    />
                  ) : (
                    <div className="w-9 h-12 rounded-md bg-white/5 border border-white/10 flex items-center justify-center shrink-0">
                      <Bell className="w-4 h-4 text-[#E50935]" />
                    </div>
                  )}
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-white truncate">{row.title}</div>
                    <div className="text-[11px] text-[#B8B4BC] truncate">{row.message}</div>
                    <div className="text-[10px] text-white/45 mt-0.5 font-mono">
                      {row.url || '/'} • {new Date(row.createdAt).toLocaleString()}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0 text-[11px]">
                  <span
                    className={`px-2.5 py-1 rounded-full font-bold uppercase text-[10px] border ${
                      row.status === 'delivered'
                        ? 'bg-emerald-500/15 border-emerald-500/35 text-emerald-300'
                        : row.status === 'local_only'
                          ? 'bg-amber-500/15 border-amber-500/35 text-amber-200'
                          : 'bg-[#3B82F6]/15 border-[#3B82F6]/35 text-[#93C5FD]'
                    }`}
                  >
                    {row.status}
                  </span>
                  <span className="text-[#B8B4BC] font-mono">
                    {row.sentCount} sent{row.failedCount > 0 ? ` / ${row.failedCount} failed` : ''}
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
