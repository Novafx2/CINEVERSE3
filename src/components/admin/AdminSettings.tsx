import React, { useState } from 'react';
import {
  Settings,
  Shield,
  Check,
  Globe,
  Bell,
  ExternalLink,
  Server,
  KeyRound,
  Smartphone,
  Sparkles,
  Send,
  ArrowRight,
  Download,
  AlertCircle,
  Megaphone,
  LayoutGrid
} from 'lucide-react';
import firebaseConfig from '@/firebase-applet-config.json';
import { useAuth } from '../../context/AuthContext';
import { MovieItem } from '../../types/movie';
import { AdminPushManager } from './AdminPushManager';
import { AdminAnnouncementSettings } from './AdminAnnouncementSettings';
import { AdminAdsterraSettings } from './AdminAdsterraSettings';
import {
  DEFAULT_APP_SETTINGS,
  isValidHttpUrl,
  saveAppSettings,
  saveMonetagSettings,
  subscribeAppSettings
} from '../../services/appSettingsService';
import {
  MONETAG_IN_PAGE_PUSH_SRC,
  MONETAG_IN_PAGE_PUSH_ZONE
} from '../MonetagInPagePush';

type SettingsTabKey =
  | 'general'
  | 'announcement'
  | 'ads'
  | 'notifications'
  | 'devices'
  | 'vapid'
  | 'auto-notify'
  | 'compose';

interface AdminSettingsProps {
  movies?: MovieItem[];
  initialSubTab?: 'general' | 'notifications' | 'announcement' | 'ads';
}

export const AdminSettings: React.FC<AdminSettingsProps> = ({
  movies = [],
  initialSubTab = 'general'
}) => {
  const { user } = useAuth();
  const [subTab, setSubTab] = useState<SettingsTabKey>(initialSubTab);

  React.useEffect(() => {
    if (initialSubTab) {
      setSubTab(initialSubTab);
    }
  }, [initialSubTab]);

  const [platformName, setPlatformName] = useState(DEFAULT_APP_SETTINGS.platformName);
  const [supportEmail, setSupportEmail] = useState('novafx22007@gmail.com');
  const [hlsEndpoint, setHlsEndpoint] = useState(DEFAULT_APP_SETTINGS.hlsEndpoint);
  const [downloadAppUrl, setDownloadAppUrl] = useState('');
  const [monetagEnabled, setMonetagEnabled] = useState(false);
  const [isSavingMonetag, setIsSavingMonetag] = useState(false);
  const [monetagError, setMonetagError] = useState<string | null>(null);
  const [isSavingSettings, setIsSavingSettings] = useState(false);
  const [settingsError, setSettingsError] = useState<string | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  React.useEffect(() => {
    const unsubscribe = subscribeAppSettings((settings) => {
      setPlatformName(settings.platformName);
      setHlsEndpoint(settings.hlsEndpoint);
      setDownloadAppUrl(settings.downloadAppUrl);
      setMonetagEnabled(settings.monetagInPagePushEnabled === true);
    });
    return unsubscribe;
  }, []);

  const handleToggleMonetag = async () => {
    setMonetagError(null);
    const nextValue = !monetagEnabled;
    setIsSavingMonetag(true);
    try {
      await saveMonetagSettings(nextValue);
      setMonetagEnabled(nextValue);
      setToastMessage(
        nextValue
          ? 'Monetag In-Page Push enabled (Zone 12605665).'
          : 'Monetag In-Page Push disabled.'
      );
      setTimeout(() => setToastMessage(null), 3500);
    } catch (err) {
      setMonetagError(
        err instanceof Error ? err.message : 'Unable to update Monetag ad setting.'
      );
    } finally {
      setIsSavingMonetag(false);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSettingsError(null);

    const trimmedDownload = downloadAppUrl.trim();
    if (trimmedDownload && !isValidHttpUrl(trimmedDownload)) {
      setSettingsError('Download URL must begin with https:// or http:// (or leave blank).');
      return;
    }

    setIsSavingSettings(true);
    try {
      await saveAppSettings({
        downloadAppUrl: trimmedDownload,
        platformName,
        hlsEndpoint
      });
      setToastMessage('Website settings and Download CINEVERSE URL saved to Firestore.');
      setTimeout(() => setToastMessage(null), 3500);
    } catch (err) {
      setSettingsError(err instanceof Error ? err.message : 'Unable to save website settings.');
    } finally {
      setIsSavingSettings(false);
    }
  };

  const tabs: ReadonlyArray<{
    id: SettingsTabKey;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
  }> = [
    { id: 'general', label: 'Website & Status', icon: Globe },
    { id: 'announcement', label: 'Announcement Bar', icon: Megaphone },
    { id: 'ads', label: 'Advertisement Management', icon: LayoutGrid },
    { id: 'notifications', label: 'Push Notifications', icon: Bell },
    { id: 'devices', label: 'Subscribed Devices', icon: Smartphone },
    { id: 'vapid', label: 'VAPID Config', icon: KeyRound },
    { id: 'auto-notify', label: 'Auto-Notify', icon: Sparkles },
    { id: 'compose', label: 'Compose Notification', icon: Send }
  ];

  const isPushView = subTab !== 'general' && subTab !== 'announcement' && subTab !== 'ads';

  return (
    <div className="flex flex-col gap-6">
      {toastMessage && (
        <div className="cv-admin-keep-white fixed top-20 right-6 z-50 p-4 rounded-2xl bg-emerald-600 text-white font-bold text-xs shadow-2xl flex items-center gap-2 animate-in fade-in duration-200">
          <Check className="w-4 h-4" />
          <span>{toastMessage}</span>
        </div>
      )}

      {/* Header & Unified Panel 6 Tab Bar */}
      <div className="flex flex-col gap-4">
        <div>
          <h2 className="text-2xl font-extrabold cv-admin-text-main tracking-tight flex items-center gap-2.5 font-space-grotesk">
            <div className="w-9 h-9 rounded-xl bg-indigo-500/20 border border-indigo-500/30 flex items-center justify-center text-[#8B5CF6]">
              <Settings className="w-5 h-5" />
            </div>
            <span>Settings &amp; System Status</span>
          </h2>
          <p className="text-xs cv-admin-text-muted mt-1 font-inter">
            Website branding, Firebase infrastructure status, and Web Push notification controls.
          </p>
        </div>

        <div className="flex items-center gap-2 overflow-x-auto pb-1 scrollbar-none">
          {tabs.map((tab) => {
            const Icon = tab.icon;
            const active = subTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setSubTab(tab.id)}
                className={`px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-2 whitespace-nowrap transition-all shrink-0 cursor-pointer ${
                  active ? 'cv-admin-btn-primary' : 'cv-admin-btn-secondary'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {subTab === 'announcement' ? (
        <AdminAnnouncementSettings
          onSavedToast={(msg) => {
            setToastMessage(msg);
            setTimeout(() => setToastMessage(null), 3500);
          }}
        />
      ) : subTab === 'ads' ? (
        <AdminAdsterraSettings
          onSavedToast={(msg) => {
            setToastMessage(msg);
            setTimeout(() => setToastMessage(null), 4000);
          }}
        />
      ) : isPushView ? (
        <AdminPushManager
          movies={movies}
          focusSection={
            subTab === 'devices'
              ? 'devices'
              : subTab === 'vapid'
                ? 'vapid'
                : subTab === 'auto-notify'
                  ? 'auto-notify'
                  : subTab === 'compose'
                    ? 'compose'
                    : undefined
          }
        />
      ) : (
        <div className="flex flex-col gap-6">
          {/* Top Feature Status Cards (Panel 6) */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Website Status Card */}
            <div className="p-6 rounded-3xl cv-admin-card flex items-center justify-between gap-4">
              <div className="flex flex-col gap-3">
                <div className="flex items-center gap-2.5">
                  <div className="w-10 h-10 rounded-2xl bg-emerald-500/20 border border-emerald-500/30 flex items-center justify-center text-emerald-500">
                    <Server className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="text-base font-bold cv-admin-text-main font-space-grotesk">
                      Website Status
                    </h3>
                    <div className="text-xs font-bold text-emerald-500 flex items-center gap-1.5">
                      <span>Online · Firestore &amp; Hosting Active</span>
                    </div>
                  </div>
                </div>

                {/* Emerald Sparkline */}
                <div className="w-48 h-10">
                  <svg viewBox="0 0 200 40" className="w-full h-full overflow-visible" preserveAspectRatio="none">
                    <defs>
                      <linearGradient id="settingsOnlineSpark" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="#10B981" stopOpacity="0.35" />
                        <stop offset="100%" stopColor="#10B981" stopOpacity="0" />
                      </linearGradient>
                    </defs>
                    <path d="M0,30 Q35,28 65,18 T130,22 T200,8 L200,40 L0,40 Z" fill="url(#settingsOnlineSpark)" />
                    <path d="M0,30 Q35,28 65,18 T130,22 T200,8" fill="none" stroke="#10B981" strokeWidth="2.5" strokeLinecap="round" />
                  </svg>
                </div>
              </div>

              <button
                type="button"
                onClick={() => document.getElementById('system-status-security')?.scrollIntoView({ behavior: 'smooth' })}
                className="px-4 py-2.5 rounded-xl cv-admin-btn-secondary text-xs font-semibold flex items-center gap-1.5 cursor-pointer shrink-0"
              >
                <span>View Details</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>

            {/* Push Notification Manager Card */}
            <div className="p-6 rounded-3xl cv-admin-card flex items-center justify-between gap-4">
              <div className="flex items-center gap-4">
                <div className="cv-admin-keep-white w-14 h-14 rounded-2xl bg-gradient-to-tr from-[#6366F1] to-[#8B5CF6] flex items-center justify-center text-white shadow-lg shadow-[#8B5CF6]/35 shrink-0">
                  <Bell className="w-7 h-7" />
                </div>
                <div>
                  <h3 className="text-base font-bold cv-admin-text-main font-space-grotesk">
                    Push Notification Manager
                  </h3>
                  <p className="text-xs cv-admin-text-muted mt-1">
                    Broadcast live alerts, inspect VAPID keys, and track subscribed devices.
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setSubTab('notifications')}
                className="px-5 py-2.5 rounded-xl cv-admin-btn-primary text-xs font-bold flex items-center gap-1.5 cursor-pointer shrink-0"
              >
                <span>Manage</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {/* Announcement Bar Shortcut Card */}
          <div className="p-5 sm:p-6 rounded-3xl cv-admin-card border border-[#8B5CF6]/25 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-center gap-4">
              <div className="cv-admin-keep-white w-12 h-12 rounded-2xl bg-gradient-to-tr from-[#7C3AED] to-[#9333EA] flex items-center justify-center text-white shadow-lg shadow-[#8B5CF6]/35 shrink-0">
                <Megaphone className="w-6 h-6" />
              </div>
              <div>
                <h3 className="text-base font-bold cv-admin-text-main font-space-grotesk">
                  Announcement Bar Settings
                </h3>
                <p className="text-xs cv-admin-text-muted mt-0.5">
                  Configure the top announcement message, hidden destination URL, Explore Now CTA button, and live dark/light preview.
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setSubTab('announcement')}
              className="px-5 py-2.5 rounded-xl cv-admin-btn-primary text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer shrink-0"
            >
              <span>Configure Bar</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Monetag In-Page Push Advertising Control Card */}
          <div className="p-5 sm:p-6 rounded-3xl cv-admin-card border border-[#8B5CF6]/20 flex flex-col gap-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-start gap-4 min-w-0">
                <div className="w-12 h-12 rounded-2xl bg-[#8B5CF6]/15 border border-[#8B5CF6]/30 flex items-center justify-center text-[#A78BFA] shrink-0">
                  <Sparkles className="w-6 h-6" />
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <h3 className="text-base font-bold cv-admin-text-main font-space-grotesk">
                      Monetag In-Page Push Ads
                    </h3>
                    <span
                      className={`text-[10px] font-bold px-2.5 py-0.5 rounded-full uppercase tracking-wide ${
                        monetagEnabled
                          ? 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/30'
                          : 'bg-slate-500/15 text-slate-400 border border-slate-500/30'
                      }`}
                    >
                      {monetagEnabled ? 'Enabled' : 'Disabled'}
                    </span>
                  </div>
                  <p className="text-xs cv-admin-text-muted mt-1 leading-relaxed">
                    Loads the fixed Monetag In-Page Push script once on browsing pages. Automatically skipped on Watch pages and Admin CMS to keep video playback and controls clear.
                  </p>
                  <div className="flex flex-wrap gap-3 mt-2 text-[11px] font-mono cv-admin-text-muted">
                    <span>Zone: <span className="cv-admin-text-main font-semibold">{MONETAG_IN_PAGE_PUSH_ZONE}</span></span>
                    <span className="break-all">Source: <span className="cv-admin-text-main">{MONETAG_IN_PAGE_PUSH_SRC}</span></span>
                  </div>
                </div>
              </div>

              <button
                type="button"
                role="switch"
                aria-checked={monetagEnabled}
                aria-label="Toggle Monetag In-Page Push ads"
                disabled={isSavingMonetag}
                onClick={handleToggleMonetag}
                className={`relative inline-flex h-8 w-14 shrink-0 items-center rounded-full border transition-colors cursor-pointer disabled:opacity-50 ${
                  monetagEnabled
                    ? 'bg-[#7C3AED] border-[#A78BFA]/60'
                    : 'bg-slate-700/60 border-white/15'
                }`}
              >
                <span
                  className={`inline-block h-6 w-6 transform rounded-full bg-white shadow transition-transform ${
                    monetagEnabled ? 'translate-x-7' : 'translate-x-1'
                  }`}
                />
              </button>
            </div>

            {monetagError && (
              <div className="p-3 rounded-xl bg-red-500/15 border border-red-500/35 text-red-300 text-xs flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{monetagError}</span>
              </div>
            )}
            <p className="text-[11px] cv-admin-text-muted">
              Note: Custom or arbitrary scripts cannot be entered here. Changes apply to new page loads; turning it off prevents the Monetag tag from loading on future visits.
            </p>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* General Platform Settings Form */}
            <form onSubmit={handleSave} className="p-6 rounded-3xl cv-admin-card flex flex-col gap-5">
              <h3 className="text-base font-bold cv-admin-text-main font-space-grotesk flex items-center gap-2">
                <Globe className="w-5 h-5 text-[#8B5CF6]" />
                <span>Website Settings</span>
              </h3>

              <div className="flex flex-col gap-1.5">
                <label className="text-xs font-bold cv-admin-text-muted uppercase">Platform Title</label>
                <input
                  type="text"
                  value={platformName}
                  onChange={(e) => setPlatformName(e.target.value)}
                  className="cv-admin-input rounded-xl px-4 py-2.5 text-xs"
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <label className="text-xs font-bold cv-admin-text-muted uppercase">Support Contact Email</label>
                <input
                  type="email"
                  value={supportEmail}
                  onChange={(e) => setSupportEmail(e.target.value)}
                  className="cv-admin-input rounded-xl px-4 py-2.5 text-xs"
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <label className="text-xs font-bold cv-admin-text-muted uppercase flex items-center justify-between gap-2">
                  <span className="flex items-center gap-1.5">
                    <Download className="w-3.5 h-3.5 text-[#8B5CF6]" />
                    <span>Download CINEVERSE App / Install URL</span>
                  </span>
                  <span
                    className={`text-[10px] font-semibold px-2 py-0.5 rounded-full normal-case ${
                      downloadAppUrl.trim()
                        ? 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/30'
                        : 'bg-white/5 text-slate-400 border border-white/10'
                    }`}
                  >
                    {downloadAppUrl.trim() ? 'Live URL Set' : 'Not Set (PWA Fallback)'}
                  </span>
                </label>
                <input
                  type="url"
                  value={downloadAppUrl}
                  onChange={(e) => setDownloadAppUrl(e.target.value)}
                  placeholder="https://example.com/cineverse-app.apk"
                  className="cv-admin-input rounded-xl px-4 py-2.5 font-mono text-[11px]"
                />
                <p className="text-[11px] cv-admin-text-muted leading-snug">
                  Controls where the public sidebar, header, and drawer &quot;Download CINEVERSE&quot; button directs users. Leave blank to use the built-in browser PWA install prompt.
                </p>
              </div>

              <div className="flex flex-col gap-1.5">
                <label className="text-xs font-bold cv-admin-text-muted uppercase">HLS Streaming Cluster Endpoint</label>
                <input
                  type="url"
                  value={hlsEndpoint}
                  onChange={(e) => setHlsEndpoint(e.target.value)}
                  className="cv-admin-input rounded-xl px-4 py-2.5 font-mono text-[11px]"
                />
              </div>

              {settingsError && (
                <div className="p-3 rounded-xl bg-red-500/15 border border-red-500/35 text-red-300 text-xs flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{settingsError}</span>
                </div>
              )}

              <button
                type="submit"
                disabled={isSavingSettings}
                className="self-end px-6 py-2.5 rounded-xl cv-admin-btn-primary font-bold text-xs cursor-pointer disabled:opacity-60"
              >
                {isSavingSettings ? 'Saving to Firestore...' : 'Save Changes'}
              </button>
            </form>

            {/* Firebase & System Status */}
            <div id="system-status-security" className="p-6 rounded-3xl cv-admin-card flex flex-col gap-5">
              <h3 className="text-base font-bold cv-admin-text-main font-space-grotesk flex items-center gap-2">
                <Shield className="w-5 h-5 text-emerald-500" />
                <span>System Status &amp; Security</span>
              </h3>

              <div className="flex flex-col gap-3 text-xs">
                <div className="p-3.5 rounded-2xl cv-admin-surface border flex flex-col gap-1">
                  <span className="cv-admin-text-muted font-medium">Firebase Project ID</span>
                  <span className="cv-admin-text-main font-mono font-bold text-sm">{firebaseConfig.projectId}</span>
                </div>

                <div className="p-3.5 rounded-2xl cv-admin-surface border flex flex-col gap-1">
                  <span className="cv-admin-text-muted font-medium">Firebase Auth Domain &amp; Website URL</span>
                  <span className="cv-admin-text-main font-mono text-xs break-all">{firebaseConfig.authDomain}</span>
                  <span className="text-[#8B5CF6] font-mono text-[11px]">https://cinversemovies.netlify.app</span>
                </div>

                <div className="p-3.5 rounded-2xl cv-admin-surface border flex flex-col gap-1">
                  <span className="cv-admin-text-muted font-medium">Google OAuth Web Client ID</span>
                  <span className="cv-admin-text-main font-mono text-[11px] break-all">
                    {(firebaseConfig as { oAuthClientId?: string }).oAuthClientId || 'Configured in Firebase Console'}
                  </span>
                </div>

                <div className="p-3.5 rounded-2xl cv-admin-surface border flex flex-col gap-1">
                  <span className="cv-admin-text-muted font-medium">Firestore Database ID</span>
                  <span className="text-[#8B5CF6] font-mono text-xs">
                    {(firebaseConfig as { firestoreDatabaseId?: string }).firestoreDatabaseId ||
                      'ai-studio-cineverse-3f134967-5e9f-46c9-a48b-ceeffbb9e0be'}
                  </span>
                </div>

                <div className="p-3.5 rounded-2xl cv-admin-surface border flex flex-col gap-1">
                  <span className="cv-admin-text-muted font-medium">Signed-In Administrator</span>
                  <span className="text-emerald-500 font-mono text-xs">
                    {user?.email || 'novafx22007@gmail.com'} (Role: {user?.role || 'admin'})
                  </span>
                </div>

                <div className="p-3.5 rounded-2xl cv-admin-surface border flex flex-col gap-2">
                  <span className="cv-admin-text-muted font-medium">Security Rules &amp; Consent Screen Controls</span>
                  <span className="text-emerald-500 font-mono text-xs flex items-center gap-1.5">
                    <Check className="w-4 h-4" />
                    <span>Firestore RBAC Deployed · Cloudinary Active</span>
                  </span>
                  <div className="flex flex-wrap gap-2 pt-1">
                    <a
                      href={`https://console.cloud.google.com/auth/branding?project=${firebaseConfig.projectId}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg cv-admin-btn-secondary text-[11px] font-semibold"
                    >
                      <span>Google Auth Branding</span>
                      <ExternalLink className="w-3 h-3" />
                    </a>
                    <a
                      href={`https://console.firebase.google.com/project/${firebaseConfig.projectId}/authentication/settings`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg cv-admin-btn-secondary text-[11px] font-semibold"
                    >
                      <span>Firebase Authorized Domains</span>
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
