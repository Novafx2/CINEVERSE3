import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  Check,
  Eye,
  EyeOff,
  FileText,
  Home,
  Film,
  Link2,
  Megaphone,
  Moon,
  MousePointerClick,
  Save,
  Search,
  Sun
} from 'lucide-react';
import {
  ANNOUNCEMENT_LIMITS,
  containsRawUrl,
  DEFAULT_APP_SETTINGS,
  isValidAnnouncementUrl,
  saveAnnouncementSettings,
  subscribeAppSettings
} from '../../services/appSettingsService';
import { AnnouncementBar } from '../AnnouncementBar';
import { CinverseLogo } from '../CinverseLogo';
import { useTheme } from '../../context/ThemeContext';

interface AdminAnnouncementSettingsProps {
  onSavedToast?: (msg: string) => void;
}

export const AdminAnnouncementSettings: React.FC<AdminAnnouncementSettingsProps> = ({
  onSavedToast
}) => {
  const { theme } = useTheme();
  const [enabled, setEnabled] = useState<boolean>(DEFAULT_APP_SETTINGS.announcementEnabled);
  const [text, setText] = useState<string>(DEFAULT_APP_SETTINGS.announcementText);
  const [destinationUrl, setDestinationUrl] = useState<string>(DEFAULT_APP_SETTINGS.announcementUrl);
  const [buttonText, setButtonText] = useState<string>(DEFAULT_APP_SETTINGS.announcementButtonText);
  const [previewTheme, setPreviewTheme] = useState<'dark' | 'light'>(theme === 'light' ? 'light' : 'dark');
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);

  useEffect(() => {
    const unsubscribe = subscribeAppSettings((settings) => {
      setEnabled(settings.announcementEnabled);
      setText(settings.announcementText);
      setDestinationUrl(settings.announcementUrl);
      setButtonText(settings.announcementButtonText || ANNOUNCEMENT_LIMITS.defaultButtonText);
    });
    return unsubscribe;
  }, []);

  const messageHasRawUrl = containsRawUrl(text);
  const trimmedUrl = destinationUrl.trim();
  const urlIsValid = isValidAnnouncementUrl(trimmedUrl);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSavedNotice(null);

    if (trimmedUrl && !urlIsValid) {
      setError('Destination URL must start with https://, http://, or / (or leave blank to hide the button).');
      return;
    }

    setIsSaving(true);
    try {
      await saveAnnouncementSettings({
        announcementEnabled: enabled,
        announcementText: text.trim().slice(0, ANNOUNCEMENT_LIMITS.textMaxLength),
        announcementUrl: trimmedUrl.slice(0, ANNOUNCEMENT_LIMITS.urlMaxLength),
        announcementButtonText:
          buttonText.trim().slice(0, ANNOUNCEMENT_LIMITS.buttonTextMaxLength) ||
          ANNOUNCEMENT_LIMITS.defaultButtonText
      });
      const msg = 'Announcement Bar settings saved and published.';
      setSavedNotice(msg);
      if (onSavedToast) onSavedToast(msg);
      setTimeout(() => setSavedNotice(null), 3500);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save Announcement Bar settings.');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
      {/* Left: Settings Form */}
      <form
        onSubmit={handleSave}
        className="xl:col-span-6 p-6 rounded-3xl cv-admin-card border border-[#8B5CF6]/25 flex flex-col gap-5"
      >
        <div className="flex items-center gap-3 pb-3 border-b border-white/10">
          <div className="w-9 h-9 rounded-xl bg-gradient-to-tr from-[#7C3AED] to-[#9333EA] flex items-center justify-center text-white shadow-lg shadow-[#8B5CF6]/30 shrink-0">
            <Megaphone className="w-4 h-4" />
          </div>
          <div>
            <h3 className="text-base font-bold cv-admin-text-main font-space-grotesk">
              Announcement Bar Settings
            </h3>
            <p className="text-[11px] cv-admin-text-muted">
              Control the sitewide announcement message and hidden destination link.
            </p>
          </div>
        </div>

        {/* 1. Enable / Disable Toggle */}
        <div className="p-4 rounded-2xl cv-admin-surface border border-white/10 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-[#8B5CF6]/15 border border-[#8B5CF6]/30 flex items-center justify-center text-[#A78BFA] shrink-0">
              <Megaphone className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <div className="text-xs font-bold cv-admin-text-main">Enable Announcement Bar</div>
              <div className="text-[11px] cv-admin-text-muted">
                Show or hide the announcement bar on the public website
              </div>
            </div>
          </div>

          <button
            type="button"
            role="switch"
            aria-checked={enabled}
            aria-label="Enable Announcement Bar"
            onClick={() => setEnabled((prev) => !prev)}
            className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full transition-colors cursor-pointer ${
              enabled
                ? 'bg-gradient-to-r from-[#7C3AED] to-[#9333EA] shadow-[0_0_16px_-3px_rgba(139,92,246,0.75)]'
                : 'bg-slate-600/60'
            }`}
          >
            <span
              className={`inline-block h-5 w-5 transform rounded-full bg-white shadow-md transition-transform ${
                enabled ? 'translate-x-6' : 'translate-x-1'
              }`}
            />
          </button>
        </div>

        {/* 2. Announcement Text */}
        <div className="flex flex-col gap-1.5">
          <label className="text-xs font-bold cv-admin-text-main flex items-center justify-between gap-2">
            <span className="flex items-center gap-2">
              <FileText className="w-3.5 h-3.5 text-[#8B5CF6]" />
              <span>Announcement Text</span>
            </span>
            <span className="text-[10px] font-mono cv-admin-text-muted">
              {text.length}/{ANNOUNCEMENT_LIMITS.textMaxLength}
            </span>
          </label>
          <input
            type="text"
            value={text}
            maxLength={ANNOUNCEMENT_LIMITS.textMaxLength}
            onChange={(e) => setText(e.target.value)}
            placeholder="Join Our Community for Exclusive Updates & Free Movie Suggestions! 🎬"
            className="cv-admin-input rounded-xl px-4 py-2.5 text-xs"
          />
          {messageHasRawUrl && (
            <p className="text-[11px] text-amber-400 flex items-center gap-1.5 mt-0.5">
              <AlertCircle className="w-3.5 h-3.5 shrink-0" />
              <span>Raw URLs are automatically stripped from public message text. Paste links into Destination URL below.</span>
            </p>
          )}
        </div>

        {/* 3. Destination URL (Hidden from public display) */}
        <div className="flex flex-col gap-1.5">
          <label className="text-xs font-bold cv-admin-text-main flex items-center justify-between gap-2">
            <span className="flex items-center gap-2">
              <Link2 className="w-3.5 h-3.5 text-[#8B5CF6]" />
              <span>Destination URL</span>
            </span>
            <span className="inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded-full bg-[#8B5CF6]/15 text-[#A78BFA] border border-[#8B5CF6]/30">
              <EyeOff className="w-3 h-3" />
              <span>Hidden from public bar</span>
            </span>
          </label>
          <input
            type="text"
            value={destinationUrl}
            maxLength={ANNOUNCEMENT_LIMITS.urlMaxLength}
            onChange={(e) => setDestinationUrl(e.target.value)}
            placeholder="https://example.com or /movies"
            className="cv-admin-input rounded-xl px-4 py-2.5 font-mono text-[11px]"
          />
          <p className="text-[11px] cv-admin-text-muted leading-snug">
            Never displayed publicly. Clicking the button navigates visitors directly here. Leave blank to hide the button.
          </p>
        </div>

        {/* 4. Button Text */}
        <div className="flex flex-col gap-1.5">
          <label className="text-xs font-bold cv-admin-text-main flex items-center justify-between gap-2">
            <span className="flex items-center gap-2">
              <MousePointerClick className="w-3.5 h-3.5 text-[#8B5CF6]" />
              <span>Button Text</span>
            </span>
            <span className="text-[10px] font-mono cv-admin-text-muted">
              {buttonText.length}/{ANNOUNCEMENT_LIMITS.buttonTextMaxLength}
            </span>
          </label>
          <input
            type="text"
            value={buttonText}
            maxLength={ANNOUNCEMENT_LIMITS.buttonTextMaxLength}
            onChange={(e) => setButtonText(e.target.value)}
            placeholder={ANNOUNCEMENT_LIMITS.defaultButtonText}
            className="cv-admin-input rounded-xl px-4 py-2.5 text-xs"
          />
        </div>

        {error && (
          <div className="p-3 rounded-xl bg-red-500/15 border border-red-500/35 text-red-300 text-xs flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {savedNotice && (
          <div className="p-3 rounded-xl bg-emerald-500/15 border border-emerald-500/35 text-emerald-400 text-xs flex items-center gap-2">
            <Check className="w-4 h-4 shrink-0" />
            <span>{savedNotice}</span>
          </div>
        )}

        {/* 5. Save Changes */}
        <div className="flex items-center justify-end pt-1">
          <button
            type="submit"
            disabled={isSaving}
            className="inline-flex items-center gap-2 px-6 py-2.5 rounded-xl cv-admin-btn-primary font-bold text-xs shadow-lg shadow-[#8B5CF6]/30 cursor-pointer disabled:opacity-60"
          >
            <Save className="w-3.5 h-3.5" />
            <span>{isSaving ? 'Saving...' : 'Save Changes'}</span>
          </button>
        </div>
      </form>

      {/* Right: Live Preview */}
      <div className="xl:col-span-6 p-6 rounded-3xl cv-admin-card border border-[#8B5CF6]/25 flex flex-col gap-4">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Eye className="w-4 h-4 text-[#A78BFA]" />
            <h3 className="text-base font-bold cv-admin-text-main font-space-grotesk">
              Live Preview
            </h3>
          </div>

          <div className="inline-flex items-center p-1 rounded-xl cv-admin-surface border border-white/10 gap-1">
            <button
              type="button"
              onClick={() => setPreviewTheme('dark')}
              className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-lg text-[11px] font-bold transition-all cursor-pointer ${
                previewTheme === 'dark'
                  ? 'bg-gradient-to-r from-[#7C3AED] to-[#9333EA] text-white shadow'
                  : 'cv-admin-text-muted hover:text-[#A78BFA]'
              }`}
            >
              <Moon className="w-3 h-3" />
              <span>Dark</span>
            </button>
            <button
              type="button"
              onClick={() => setPreviewTheme('light')}
              className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-lg text-[11px] font-bold transition-all cursor-pointer ${
                previewTheme === 'light'
                  ? 'bg-gradient-to-r from-[#7C3AED] to-[#9333EA] text-white shadow'
                  : 'cv-admin-text-muted hover:text-[#A78BFA]'
              }`}
            >
              <Sun className="w-3 h-3" />
              <span>Light</span>
            </button>
          </div>
        </div>

        {/* Preview Stage mimicking Website Top Header */}
        <div
          className={`rounded-2xl overflow-hidden border transition-colors ${
            previewTheme === 'light'
              ? 'bg-[#f8f6ff] border-[#8B5CF6]/30 shadow-inner'
              : 'bg-[#090612] border-[#8B5CF6]/35 shadow-[0_12px_36px_-18px_rgba(124,58,237,0.65)]'
          }`}
        >
          <AnnouncementBar
            isPreview
            forceTheme={previewTheme}
            previewSettings={{
              announcementEnabled: enabled,
              announcementText: text,
              announcementUrl: destinationUrl,
              announcementButtonText: buttonText
            }}
          />

          {/* Mini Header Preview Strip */}
          <div
            className={`px-4 py-4 flex items-center justify-between gap-3 border-t ${
              previewTheme === 'light'
                ? 'bg-white/90 border-[#8B5CF6]/15 text-[#1b1433]'
                : 'bg-[#0d0818]/90 border-white/10 text-white'
            }`}
          >
            <CinverseLogo
              variant={previewTheme === 'light' ? 'light' : 'dark'}
              alt="CINEVERSE"
              className="h-6 sm:h-7 w-auto"
            />
            <div className="hidden sm:flex items-center gap-2">
              <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-gradient-to-r from-[#7C3AED] to-[#6D28D9] text-white text-[11px] font-bold shadow">
                <Home className="w-3 h-3" />
                <span>Home</span>
              </span>
              <span
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[11px] font-semibold ${
                  previewTheme === 'light' ? 'text-[#2e244d]' : 'text-white/80'
                }`}
              >
                <Film className="w-3 h-3" />
                <span>Movies</span>
              </span>
            </div>
            <div
              className={`w-8 h-8 rounded-full flex items-center justify-center border ${
                previewTheme === 'light'
                  ? 'bg-[#f1ecff] border-[#8B5CF6]/25 text-[#5b21b6]'
                  : 'bg-white/5 border-white/15 text-white/80'
              }`}
            >
              <Search className="w-3.5 h-3.5" />
            </div>
          </div>
        </div>

        {/* Status Summary Chips */}
        <div className="flex flex-wrap items-center gap-2 pt-1 text-[11px]">
          <span
            className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full font-semibold border ${
              enabled
                ? 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30'
                : 'bg-slate-500/15 text-slate-400 border-slate-500/30'
            }`}
          >
            <Check className="w-3 h-3" />
            <span>{enabled ? 'Bar Enabled' : 'Bar Hidden'}</span>
          </span>

          <span
            className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full font-semibold border ${
              trimmedUrl && urlIsValid
                ? 'bg-[#8B5CF6]/15 text-[#A78BFA] border-[#8B5CF6]/30'
                : 'bg-slate-500/15 text-slate-400 border-slate-500/30'
            }`}
          >
            <MousePointerClick className="w-3 h-3" />
            <span>
              {trimmedUrl && urlIsValid
                ? `Button Visible (“${buttonText.trim() || ANNOUNCEMENT_LIMITS.defaultButtonText}”)`
                : 'Button Hidden (No URL)'}
            </span>
          </span>

          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full font-semibold border bg-[#8B5CF6]/10 text-[#C4B5FD] border-[#8B5CF6]/25">
            <EyeOff className="w-3 h-3" />
            <span>Destination URL Hidden</span>
          </span>
        </div>
      </div>
    </div>
  );
};
