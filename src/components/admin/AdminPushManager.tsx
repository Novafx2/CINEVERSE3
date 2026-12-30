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
  ShieldCheck,
  Radio,
  Newspaper,
  Megaphone
} from 'lucide-react';
import { collection, getDocs, limit, orderBy, query } from 'firebase/firestore';
import { auth, db } from '../../lib/firebase';
import { MovieItem } from '../../types/movie';
import {
  buildManualNotificationTemplate,
  buildMovieOrSeriesNotification,
  PushContentType,
  resolveTopicForContentType
} from '../../utils/notificationContent';
import {
  getAutoNotifyOnPublishSetting,
  sendAdminPushBroadcast,
  setAutoNotifyOnPublishSetting
} from '../../services/pushNotificationService';

interface AdminPushManagerProps {
  movies: MovieItem[];
  focusSection?: 'devices' | 'vapid' | 'auto-notify' | 'compose';
}

interface NotificationLogRow {
  id: string;
  title: string;
  message: string;
  contentType: PushContentType;
  movieId?: string;
  url?: string;
  posterUrl?: string;
  sentCount: number;
  failedCount: number;
  status: string;
  createdAt: string;
}

const CONTENT_TYPE_OPTIONS: readonly {
  id: PushContentType;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  { id: 'movie', label: 'Movie', icon: Film },
  { id: 'tv', label: 'TV Series', icon: Tv },
  { id: 'episode', label: 'Episode', icon: Layers },
  { id: 'tv_channel', label: 'TV Channel', icon: Radio },
  { id: 'news', label: 'Ent. News', icon: Newspaper },
  { id: 'announcement', label: 'Announcement', icon: Megaphone }
] as const;

export const AdminPushManager: React.FC<AdminPushManagerProps> = ({ movies, focusSection }) => {
  const [contentType, setContentType] = useState<PushContentType>('movie');
  const [selectedMovieId, setSelectedMovieId] = useState<string>('');
  const [title, setTitle] = useState<string>('🔥 💥 🎬 New Movie Streaming on Cinverse Movies!');
  const [message, setMessage] = useState<string>(
    'Stream the latest blockbuster premiere now on Cinverse Movies.'
  );
  const [targetUrl, setTargetUrl] = useState<string>('/movies');
  const [posterUrl, setPosterUrl] = useState<string>('');

  const [autoNotifyOnPublish, setAutoNotifyOnPublish] = useState<boolean>(true);
  const [isUpdatingAutoToggle, setIsUpdatingAutoToggle] = useState<boolean>(false);

  const [subscriberCount, setSubscriberCount] = useState<number>(0);
  const [webPushCount, setWebPushCount] = useState<number>(0);
  const [browserBreakdown, setBrowserBreakdown] = useState<Record<string, number>>({});
  const [vapidConfigured, setVapidConfigured] = useState<boolean>(true);
  const [vapidPersistedInEnv, setVapidPersistedInEnv] = useState<boolean>(false);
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
    if (contentType === 'tv' || contentType === 'episode') {
      return published.filter((m) => m.type === 'tv');
    }
    return [];
  }, [movies, contentType]);

  const loadDashboardState = async () => {
    setIsLoadingMeta(true);
    try {
      const idToken = auth.currentUser ? await auth.currentUser.getIdToken().catch(() => '') : '';

      const [autoSetting, configResp, statsResp, subsSnap, logsSnap] = await Promise.all([
        getAutoNotifyOnPublishSetting(),
        fetch('/api/notifications/config').then((r) => (r.ok ? r.json() : null)).catch(() => null),
        idToken
          ? fetch('/api/notifications/stats', {
              headers: { Authorization: `Bearer ${idToken}` }
            })
              .then((r) => (r.ok ? r.json() : null))
              .catch(() => null)
          : Promise.resolve(null),
        getDocs(collection(db, 'pushSubscriptions')).catch(() => null),
        getDocs(query(collection(db, 'notificationLogs'), orderBy('createdAt', 'desc'), limit(15))).catch(() => null)
      ]);

      setAutoNotifyOnPublish(autoSetting);
      setVapidConfigured(Boolean(configResp?.hasVapidKey));
      setVapidPersistedInEnv(Boolean(configResp?.vapidPersistedInEnv));

      const memStats = statsResp?.memoryStats;
      const mergedBrowsers: Record<string, number> = {
        ...(memStats?.browsers || {})
      };

      let fsEnabledCount = 0;
      let fsWebPushCount = 0;

      if (subsSnap) {
        const docs = subsSnap.docs.map((d) => d.data() as Record<string, unknown>);
        const enabledSubs = docs.filter((d) => d.enabled === true);
        fsEnabledCount = enabledSubs.length;
        fsWebPushCount = enabledSubs.filter(
          (d) =>
            (typeof d.pushEndpoint === 'string' && d.pushEndpoint.startsWith('http')) ||
            (typeof d.token === 'string' && d.token.trim().length > 20)
        ).length;

        enabledSubs.forEach((d) => {
          const b =
            typeof d.browser === 'string' && d.browser.trim()
              ? d.browser.trim()
              : typeof d.platform === 'string' && d.platform.trim()
                ? d.platform.trim()
                : '';
          if (b && !mergedBrowsers[b]) {
            mergedBrowsers[b] = 1;
          }
        });
      }

      setSubscriberCount(Math.max(fsEnabledCount, Number(memStats?.activeCount || 0)));
      setWebPushCount(Math.max(fsWebPushCount, Number(memStats?.webPushCount || 0)));
      setBrowserBreakdown(mergedBrowsers);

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

  useEffect(() => {
    if (!focusSection) return;
    const id = `push-section-${focusSection}`;
    document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }, [focusSection]);

  const handleSelectContentType = (nextType: PushContentType) => {
    setContentType(nextType);
    setSelectedMovieId('');
    const template = buildManualNotificationTemplate(nextType);
    setTitle(template.title);
    setMessage(template.message);
    setTargetUrl(template.url);
    if (nextType === 'tv_channel' || nextType === 'news' || nextType === 'announcement') {
      setPosterUrl('');
    }
  };

  const handleSelectCatalogItem = (movieId: string) => {
    setSelectedMovieId(movieId);
    const match = movies.find((m) => m.id === movieId);
    if (!match) return;

    const smartType: 'movie' | 'tv' | 'episode' =
      contentType === 'episode'
        ? 'episode'
        : contentType === 'tv' || match.type === 'tv'
          ? 'tv'
          : 'movie';
    const generated = buildMovieOrSeriesNotification(match, smartType);

    setTitle(generated.title);
    setMessage(generated.message);
    setTargetUrl(generated.url);
    setPosterUrl(generated.posterUrl || '');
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
          ? 'Automatic Web Push alerts enabled when publishing movies, series, TV channels, or news.'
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
      const selectedMovie = selectedMovieId ? movies.find((m) => m.id === selectedMovieId) : undefined;
      const isWebSeries =
        selectedMovie?.contentFormat === 'web_series' ||
        (selectedMovie?.genres || []).some((g) => g.toLowerCase().includes('web series'));

      const result = await sendAdminPushBroadcast({
        title: isTest ? `[TEST] ${cleanTitle}` : cleanTitle,
        message: cleanMessage,
        contentType,
        topic: resolveTopicForContentType(contentType, isWebSeries),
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

  const browserSummaryText = useMemo(() => {
    const entries = Object.entries(browserBreakdown);
    if (entries.length === 0) return 'Waiting for visitors to enable alerts';
    return entries.map(([name, count]) => `${name}: ${count}`).join(' • ');
  }, [browserBreakdown]);

  return (
    <div className="flex flex-col gap-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-white/10">
        <div className="flex items-center gap-3">
          <div className="cv-admin-keep-white w-11 h-11 rounded-2xl bg-gradient-to-tr from-[#6366F1] to-[#8B5CF6] flex items-center justify-center shadow-lg shadow-[#6366F1]/30 shrink-0">
            <Bell className="w-5 h-5 text-white" />
          </div>
          <div>
            <h1 className="text-xl sm:text-2xl font-extrabold cv-admin-text-main tracking-tight font-space-grotesk">
              Push Notification Manager
            </h1>
            <p className="text-xs cv-admin-text-muted">
              Send real OS &amp; browser Web Push notifications to Chrome, Edge, Firefox, Safari, and Android devices — no visitor login required.
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => void loadDashboardState()}
          disabled={isLoadingMeta}
          className="self-start sm:self-auto px-4 py-2.5 rounded-xl cv-admin-btn-secondary text-xs font-semibold flex items-center gap-2 transition-colors cursor-pointer"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${isLoadingMeta ? 'animate-spin' : ''}`} />
          <span>Refresh Stats</span>
        </button>
      </div>

      {/* Status & Stats Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div
          id="push-section-devices"
          className={`p-4 rounded-2xl cv-admin-card flex items-center gap-3.5 transition-all ${
            focusSection === 'devices' ? 'ring-2 ring-[#8B5CF6]' : ''
          }`}
        >
          <div className="w-10 h-10 rounded-xl bg-[#3B82F6]/15 border border-[#3B82F6]/30 flex items-center justify-center text-[#60A5FA] shrink-0">
            <Users className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <div className="text-[11px] cv-admin-text-muted uppercase tracking-wider font-semibold">
              Subscribed Devices
            </div>
            <div className="text-xl font-extrabold cv-admin-text-main tabular-nums">
              {subscriberCount}{' '}
              <span className="text-xs font-normal cv-admin-text-muted">
                ({webPushCount} Web Push active)
              </span>
            </div>
            <div className="text-[10px] cv-admin-text-muted truncate mt-0.5">{browserSummaryText}</div>
          </div>
        </div>

        <div
          id="push-section-vapid"
          className={`p-4 rounded-2xl cv-admin-card flex items-center gap-3.5 transition-all ${
            focusSection === 'vapid' ? 'ring-2 ring-[#8B5CF6]' : ''
          }`}
        >
          <div
            className={`w-10 h-10 rounded-xl flex items-center justify-center border shrink-0 ${
              vapidPersistedInEnv
                ? 'bg-emerald-500/15 border-emerald-500/30 text-emerald-500'
                : vapidConfigured
                  ? 'bg-sky-500/15 border-sky-500/30 text-sky-500'
                  : 'bg-amber-500/15 border-amber-500/30 text-amber-500'
            }`}
          >
            <ShieldCheck className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <div className="text-[11px] cv-admin-text-muted uppercase tracking-wider font-semibold">
              Web Push VAPID Engine
            </div>
            <div className="text-xs font-bold cv-admin-text-main truncate mt-0.5">
              {vapidPersistedInEnv
                ? 'Persistent Env Keys Active'
                : vapidConfigured
                  ? 'Active (Session Runtime Keys)'
                  : 'Initializing VAPID Keys'}
            </div>
            <div className="text-[10px] cv-admin-text-muted truncate mt-0.5">
              Standard W3C Web Push (Zero paid fees)
            </div>
          </div>
        </div>

        <div
          id="push-section-auto-notify"
          className={`p-4 rounded-2xl cv-admin-card flex items-center justify-between gap-3 transition-all ${
            focusSection === 'auto-notify' ? 'ring-2 ring-[#8B5CF6]' : ''
          }`}
        >
          <div>
            <div className="text-[11px] cv-admin-text-muted uppercase tracking-wider font-semibold">
              Auto-Notify on Publish
            </div>
            <div className="text-xs cv-admin-text-main font-semibold mt-0.5">
              {autoNotifyOnPublish ? 'Enabled for new releases' : 'Manual send only'}
            </div>
            <div className="text-[10px] cv-admin-text-muted mt-0.5">
              Auto-matches genre &amp; category emojis
            </div>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={autoNotifyOnPublish}
            disabled={isUpdatingAutoToggle}
            onClick={() => void handleToggleAutoNotify()}
            className={`w-12 h-6 rounded-full p-0.5 transition-colors flex items-center shrink-0 cursor-pointer ${
              autoNotifyOnPublish ? 'bg-[#8B5CF6] justify-end' : 'bg-slate-500/30 justify-start'
            }`}
          >
            <span className="w-5 h-5 rounded-full bg-white shadow" />
          </button>
        </div>
      </div>

      {!vapidPersistedInEnv && (
        <div className="p-4 rounded-2xl bg-[#3B82F6]/10 border border-[#3B82F6]/30 text-xs cv-admin-text-main flex items-start gap-3">
          <AlertCircle className="w-4 h-4 text-[#60A5FA] shrink-0 mt-0.5" />
          <div className="leading-relaxed">
            <strong>Persistent VAPID Keys Tip:</strong> Real W3C Web Push delivery is active right now using in-memory session VAPID keys. Before restarting or publishing permanently, add persistent{' '}
            <code className="px-1.5 py-0.5 rounded bg-indigo-500/15 text-[#8B5CF6] font-mono">VAPID_PUBLIC_KEY</code>{' '}
            and{' '}
            <code className="px-1.5 py-0.5 rounded bg-indigo-500/15 text-[#8B5CF6] font-mono">VAPID_PRIVATE_KEY</code>{' '}
            (generated once with <code className="px-1.5 py-0.5 rounded bg-indigo-500/15 text-[#8B5CF6] font-mono">npx web-push generate-vapid-keys</code>) into Environment Secrets so existing subscriber keys remain valid across server restarts.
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
      <div id="push-section-compose" className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div
          className={`lg:col-span-7 p-5 sm:p-6 rounded-2xl cv-admin-card flex flex-col gap-4 ${
            focusSection === 'compose' ? 'ring-2 ring-[#8B5CF6]' : ''
          }`}
        >
          <h2 className="text-sm font-bold cv-admin-text-main uppercase tracking-wider font-space-grotesk flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-[#8B5CF6]" />
            <span>Compose OS Push Notification</span>
          </h2>

          {/* Content Type */}
          <div className="flex flex-col gap-2">
            <label className="text-xs font-semibold cv-admin-text-muted">Content Category</label>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {CONTENT_TYPE_OPTIONS.map((opt) => {
                const Icon = opt.icon;
                const active = contentType === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => handleSelectContentType(opt.id)}
                    className={`py-2.5 px-3 rounded-xl text-xs font-bold flex items-center justify-center gap-2 border transition-all cursor-pointer ${
                      active
                        ? 'cv-admin-btn-primary border-transparent'
                        : 'cv-admin-btn-secondary'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5 shrink-0" />
                    <span>{opt.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Catalog Selector */}
          {(contentType === 'movie' || contentType === 'tv' || contentType === 'episode') && (
            <div className="flex flex-col gap-2">
              <label htmlFor="push-catalog-select" className="text-xs font-semibold cv-admin-text-muted">
                Auto-Generate Genre Emoji &amp; Copy from Catalog (Optional)
              </label>
              <select
                id="push-catalog-select"
                value={selectedMovieId}
                onChange={(e) => handleSelectCatalogItem(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl cv-admin-input text-xs"
              >
                <option value="">
                  -- Choose a {contentType === 'movie' ? 'Movie' : 'Series'} to generate matched emojis --
                </option>
                {catalogChoices.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.title} {item.releaseYear ? `(${item.releaseYear})` : ''}{' '}
                    {(item.genres || []).length > 0 ? `• ${item.genres.slice(0, 2).join(', ')}` : ''}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className="flex flex-col gap-2">
            <label htmlFor="push-title-input" className="text-xs font-semibold cv-admin-text-muted">
              Notification Title
            </label>
            <input
              id="push-title-input"
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              maxLength={140}
              placeholder="e.g., 🔥 💥 🎬 Mad Max: Fury Road (2015)"
              className="w-full px-3.5 py-2.5 rounded-xl cv-admin-input text-xs"
            />
          </div>

          <div className="flex flex-col gap-2">
            <label htmlFor="push-message-input" className="text-xs font-semibold cv-admin-text-muted">
              Notification Message
            </label>
            <textarea
              id="push-message-input"
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              rows={3}
              maxLength={320}
              placeholder="High-octane action premiere. Watch now on Cinverse Movies!"
              className="w-full px-3.5 py-2.5 rounded-xl cv-admin-input text-xs resize-none"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="flex flex-col gap-2">
              <label htmlFor="push-url-input" className="text-xs font-semibold cv-admin-text-muted">
                Target Route URL
              </label>
              <input
                id="push-url-input"
                type="text"
                value={targetUrl}
                onChange={(e) => setTargetUrl(e.target.value)}
                placeholder="/movie/oppenheimer"
                className="w-full px-3.5 py-2.5 rounded-xl cv-admin-input text-xs"
              />
            </div>

            <div className="flex flex-col gap-2">
              <label htmlFor="push-poster-input" className="text-xs font-semibold cv-admin-text-muted">
                Poster / Banner Image URL (HTTPS)
              </label>
              <input
                id="push-poster-input"
                type="text"
                value={posterUrl}
                onChange={(e) => setPosterUrl(e.target.value)}
                placeholder="https://..."
                className="w-full px-3.5 py-2.5 rounded-xl cv-admin-input text-xs"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3 pt-2">
            <button
              type="button"
              disabled={isSending || isSendingTest}
              onClick={() => void handleDispatch(false)}
              className="px-5 py-2.5 rounded-xl cv-admin-btn-primary text-xs font-bold flex items-center gap-2 disabled:opacity-60 cursor-pointer"
            >
              <Send className="w-3.5 h-3.5" />
              <span>{isSending ? 'Sending...' : 'Send Notification'}</span>
            </button>

            <button
              type="button"
              disabled={isSending || isSendingTest}
              onClick={() => void handleDispatch(true)}
              className="px-4 py-2.5 rounded-xl cv-admin-btn-secondary text-xs font-semibold flex items-center gap-2 transition-colors disabled:opacity-60 cursor-pointer"
            >
              <Bell className="w-3.5 h-3.5 text-[#60A5FA]" />
              <span>{isSendingTest ? 'Testing...' : 'Send Test Notification'}</span>
            </button>
          </div>
        </div>

        {/* Live OS Notification Preview */}
        <div className="lg:col-span-5 p-5 sm:p-6 rounded-2xl cv-admin-card flex flex-col gap-4">
          <h2 className="text-sm font-bold cv-admin-text-main uppercase tracking-wider font-space-grotesk">
            OS &amp; Device Notification Preview
          </h2>

          <div className="cv-admin-keep-white p-4 rounded-2xl bg-[#0A0B14] border border-[#8B5CF6]/45 shadow-[0_16px_40px_-10px_rgba(0,0,0,0.6)] flex flex-col gap-3">
            <div className="flex items-start gap-3">
              <img
                src="/icon-192.png"
                alt="Cinverse Movies icon"
                className="w-9 h-9 rounded-lg object-cover border border-white/15 shrink-0"
              />

              <div className="flex-1 min-w-0">
                <div className="flex items-center justify-between gap-2 text-[10px] text-white/55">
                  <span className="font-bold text-[#A78BFA] uppercase tracking-wider">
                    Cinverse Movies
                  </span>
                  <span>now</span>
                </div>
                <div className="text-xs font-bold text-white mt-0.5 line-clamp-2">
                  {title || 'Notification Title'}
                </div>
                <div className="text-[11px] text-slate-300 mt-1 line-clamp-2 leading-relaxed">
                  {message || 'Your message preview appears here.'}
                </div>
              </div>
            </div>

            {posterUrl && (
              <div className="rounded-xl overflow-hidden border border-white/10 bg-black/40 max-h-40">
                <img
                  src={posterUrl}
                  alt="Notification banner preview"
                  className="w-full h-36 object-cover"
                  referrerPolicy="no-referrer"
                />
              </div>
            )}

            <div className="flex items-center justify-between pt-1 border-t border-white/10 text-[10px] text-[#93C5FD] font-mono">
              <span className="inline-flex items-center gap-1 truncate">
                <ExternalLink className="w-3 h-3 shrink-0" />
                <span className="truncate">{targetUrl || '/'}</span>
              </span>
              <span className="text-white/70 font-sans font-semibold">Watch / Open</span>
            </div>
          </div>

          <div className="p-3.5 rounded-xl cv-admin-surface border text-[11px] cv-admin-text-muted leading-relaxed space-y-1.5">
            <div className="font-bold cv-admin-text-main">Cross-Browser Support Notes:</div>
            <p>
              • <strong className="cv-admin-text-main">Android Chrome / Edge &amp; Windows / macOS:</strong> Full OS notifications including large poster image and Watch button.
            </p>
            <p>
              • <strong className="cv-admin-text-main">Firefox &amp; Safari 16+ (macOS):</strong> Native OS title, body, icon, and deep-link click navigation.
            </p>
            <p>
              • <strong className="cv-admin-text-main">iPhone / iPad iOS 16.4+:</strong> Visitors must tap <em>Share → Add to Home Screen</em> first to receive Apple Web Push notifications.
            </p>
          </div>
        </div>
      </div>

      {/* Broadcast History */}
      <div className="p-5 sm:p-6 rounded-2xl cv-admin-card flex flex-col gap-4">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-bold cv-admin-text-main uppercase tracking-wider font-space-grotesk flex items-center gap-2">
            <Clock className="w-4 h-4 text-[#60A5FA]" />
            <span>Recent Notification Logs</span>
          </h2>
          <span className="text-[11px] cv-admin-text-muted">{logs.length} recent dispatches</span>
        </div>

        {logs.length === 0 ? (
          <div className="p-6 rounded-xl cv-admin-surface border text-center text-xs cv-admin-text-muted">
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
                    <div className="w-9 h-12 rounded-md cv-admin-surface border flex items-center justify-center shrink-0">
                      <Bell className="w-4 h-4 text-[#8B5CF6]" />
                    </div>
                  )}
                  <div className="min-w-0">
                    <div className="text-xs font-bold cv-admin-text-main truncate">{row.title}</div>
                    <div className="text-[11px] cv-admin-text-muted truncate">{row.message}</div>
                    <div className="text-[10px] cv-admin-text-muted mt-0.5 font-mono">
                      {row.url || '/'} • {new Date(row.createdAt).toLocaleString()}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0 text-[11px]">
                  <span
                    className={`px-2.5 py-1 rounded-full font-bold uppercase text-[10px] border ${
                      row.status === 'delivered'
                        ? 'bg-emerald-500/15 border-emerald-500/35 text-emerald-500'
                        : row.status === 'local_only'
                          ? 'bg-amber-500/15 border-amber-500/35 text-amber-500'
                          : 'bg-[#3B82F6]/15 border-[#3B82F6]/35 text-[#60A5FA]'
                    }`}
                  >
                    {row.status}
                  </span>
                  <span className="cv-admin-text-muted font-mono">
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
