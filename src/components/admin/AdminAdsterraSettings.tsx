import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  Check,
  LayoutGrid,
  Monitor,
  Save,
  ShieldCheck,
  Smartphone,
  Sparkles
} from 'lucide-react';
import {
  ADSTERRA_UNIT_LIST,
  type AdsterraUnitDefinition
} from '../../config/adsterraUnits';
import {
  type AdsterraSettings,
  DEFAULT_ADSTERRA_SETTINGS,
  saveAdsterraSettings,
  subscribeAppSettings
} from '../../services/appSettingsService';
import { MONETAG_IN_PAGE_PUSH_ZONE } from '../MonetagInPagePush';

interface AdminAdsterraSettingsProps {
  onSavedToast?: (msg: string) => void;
}

interface ToggleSwitchProps {
  checked: boolean;
  onChange: (next: boolean) => void;
  label: string;
  disabled?: boolean;
  testId?: string;
}

const ToggleSwitch: React.FC<ToggleSwitchProps> = ({
  checked,
  onChange,
  label,
  disabled = false,
  testId
}) => (
  <button
    type="button"
    role="switch"
    aria-checked={checked}
    aria-label={label}
    data-testid={testId}
    disabled={disabled}
    onClick={() => onChange(!checked)}
    className={`relative w-12 h-6 rounded-full transition-colors shrink-0 cursor-pointer disabled:opacity-50 ${
      checked
        ? 'bg-emerald-500 shadow-[0_0_12px_rgba(16,185,129,0.4)]'
        : 'bg-white/15 border border-white/15'
    }`}
  >
    <span
      className={`absolute top-0.5 w-5 h-5 rounded-full bg-white shadow transition-all ${
        checked ? 'left-[26px]' : 'left-0.5'
      }`}
    />
  </button>
);

export const AdminAdsterraSettings: React.FC<AdminAdsterraSettingsProps> = ({
  onSavedToast
}) => {
  const [draft, setDraft] = useState<AdsterraSettings>(DEFAULT_ADSTERRA_SETTINGS);
  const [persisted, setPersisted] = useState<AdsterraSettings>(DEFAULT_ADSTERRA_SETTINGS);
  const [monetagEnabled, setMonetagEnabled] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);

  useEffect(() => {
    const unsubscribe = subscribeAppSettings((settings) => {
      const next: AdsterraSettings = {
        adsterraEnabled: settings.adsterraEnabled === true,
        adsterraMobileEnabled: settings.adsterraMobileEnabled === true,
        adsterraDesktopEnabled: settings.adsterraDesktopEnabled === true,
        adsterraNativeEnabled: settings.adsterraNativeEnabled === true,
        adsterraBanner320x50: settings.adsterraBanner320x50 === true,
        adsterraNativeBanner: settings.adsterraNativeBanner === true,
        adsterraBanner300x250: settings.adsterraBanner300x250 === true,
        adsterraBanner468x60: settings.adsterraBanner468x60 === true,
        adsterraBanner160x600: settings.adsterraBanner160x600 === true,
        adsterraBanner728x90: settings.adsterraBanner728x90 === true
      };
      setPersisted(next);
      setDraft(next);
      setMonetagEnabled(settings.monetagInPagePushEnabled === true);
    });
    return unsubscribe;
  }, []);

  const hasUnsavedChanges = (Object.keys(draft) as Array<keyof AdsterraSettings>).some(
    (key) => draft[key] !== persisted[key]
  );

  const activeUnitCount = ADSTERRA_UNIT_LIST.filter(
    (unit) =>
      draft.adsterraEnabled &&
      draft[unit.categorySettingKey] &&
      draft[unit.settingKey]
  ).length;

  const updateField = (key: keyof AdsterraSettings, value: boolean) => {
    setError(null);
    setSavedNotice(null);
    setDraft((prev) => ({ ...prev, [key]: value }));
  };

  const handleSave = async () => {
    setError(null);
    setSavedNotice(null);
    setIsSaving(true);
    try {
      await saveAdsterraSettings(draft);
      const msg = draft.adsterraEnabled
        ? `Adsterra settings saved (${activeUnitCount} of ${ADSTERRA_UNIT_LIST.length} unit${activeUnitCount === 1 ? '' : 's'} active).`
        : 'Adsterra settings saved (Master switch OFF — no Adsterra ads loading).';
      setSavedNotice(msg);
      if (onSavedToast) onSavedToast(msg);
      setTimeout(() => setSavedNotice(null), 4000);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to save Adsterra settings.'
      );
    } finally {
      setIsSaving(false);
    }
  };

  const renderUnitStatusBadge = (unit: AdsterraUnitDefinition) => {
    const unitOn = draft[unit.settingKey];
    const categoryOn = draft[unit.categorySettingKey];
    const masterOn = draft.adsterraEnabled;

    if (masterOn && categoryOn && unitOn) {
      return (
        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 whitespace-nowrap">
          Active on Save
        </span>
      );
    }
    if (unitOn && (!masterOn || !categoryOn)) {
      return (
        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-500/15 text-amber-400 border border-amber-500/30 whitespace-nowrap">
          Paused ({!masterOn ? 'Master OFF' : 'Category OFF'})
        </span>
      );
    }
    return (
      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-white/5 cv-admin-text-muted border border-white/10 whitespace-nowrap">
        Off
      </span>
    );
  };

  return (
    <div className="flex flex-col gap-6">
      {/* Header & Save Bar */}
      <div className="p-6 rounded-3xl cv-admin-card border border-[#8B5CF6]/25 flex flex-col gap-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-white/10">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-2xl bg-gradient-to-tr from-[#7C3AED] to-[#9333EA] flex items-center justify-center text-white shadow-lg shadow-[#8B5CF6]/30 shrink-0">
              <LayoutGrid className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h3 className="text-lg font-extrabold cv-admin-text-main font-space-grotesk tracking-tight">
                Advertisement Management — Adsterra
              </h3>
              <p className="text-xs cv-admin-text-muted">
                All six Adsterra units are hardcoded safely and default to OFF until you enable and save them.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleSave}
            disabled={isSaving}
            data-testid="save-adsterra-settings-btn"
            className="px-5 py-2.5 rounded-xl cv-admin-btn-primary text-xs font-bold flex items-center justify-center gap-2 shrink-0 cursor-pointer disabled:opacity-60"
          >
            <Save className="w-4 h-4" />
            <span>{isSaving ? 'Saving...' : 'Save Adsterra Settings'}</span>
          </button>
        </div>

        {/* Policy / AdSense Warning Notice */}
        <div className="p-4 rounded-2xl bg-amber-500/10 border border-amber-500/30 flex items-start gap-3">
          <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
          <div className="text-[11px] leading-relaxed cv-admin-text-muted">
            <span className="font-bold text-amber-400">Safe rollout notice:</span>{' '}
            All Adsterra placements remain disabled by default. Because Google AdSense site review is sensitive to overlapping third-party ads, keep Adsterra OFF until you decide to activate selected units. Video player screens (<code className="font-mono">/watch/*</code>, <code className="font-mono">/after-dark/watch/*</code>) and Admin CMS routes are always excluded automatically.
          </div>
        </div>

        {/* Master Toggle */}
        <div className="p-4 rounded-2xl cv-admin-surface border border-white/10 flex items-center justify-between gap-4">
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-sm font-bold cv-admin-text-main">
                Master Adsterra Switch
              </span>
              <span
                className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                  draft.adsterraEnabled
                    ? 'bg-emerald-500/20 text-emerald-400 border-emerald-500/30'
                    : 'bg-white/5 cv-admin-text-muted border-white/10'
                }`}
              >
                {draft.adsterraEnabled ? `ON · ${activeUnitCount} active` : 'OFF (Default)'}
              </span>
              {hasUnsavedChanges && (
                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-indigo-500/20 text-indigo-300 border border-indigo-500/30">
                  Unsaved Changes
                </span>
              )}
            </div>
            <p className="text-[11px] cv-admin-text-muted mt-1">
              Instantly disables or allows all configured Adsterra banners sitewide without deleting individual unit preferences.
            </p>
          </div>
          <ToggleSwitch
            checked={draft.adsterraEnabled}
            onChange={(next) => updateField('adsterraEnabled', next)}
            label="Toggle Master Adsterra Ads"
            testId="toggle-adsterra-master"
          />
        </div>

        {/* Category Toggles */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="p-4 rounded-2xl cv-admin-surface border border-white/10 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-8 h-8 rounded-xl bg-sky-500/15 border border-sky-500/25 flex items-center justify-center text-sky-400 shrink-0">
                <Smartphone className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <div className="text-xs font-bold cv-admin-text-main truncate">
                  Mobile Banner
                </div>
                <div className="text-[10px] cv-admin-text-muted">
                  320×50 mobile slot
                </div>
              </div>
            </div>
            <ToggleSwitch
              checked={draft.adsterraMobileEnabled}
              onChange={(next) => updateField('adsterraMobileEnabled', next)}
              label="Toggle Mobile Banner Category"
              testId="toggle-adsterra-mobile"
            />
          </div>

          <div className="p-4 rounded-2xl cv-admin-surface border border-white/10 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-8 h-8 rounded-xl bg-violet-500/15 border border-violet-500/25 flex items-center justify-center text-violet-400 shrink-0">
                <Monitor className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <div className="text-xs font-bold cv-admin-text-main truncate">
                  Display Banners
                </div>
                <div className="text-[10px] cv-admin-text-muted">
                  300×250 (all screens), 468×60, 160×600, 728×90
                </div>
              </div>
            </div>
            <ToggleSwitch
              checked={draft.adsterraDesktopEnabled}
              onChange={(next) => updateField('adsterraDesktopEnabled', next)}
              label="Toggle Display Banner Category"
              testId="toggle-adsterra-desktop"
            />
          </div>

          <div className="p-4 rounded-2xl cv-admin-surface border border-white/10 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-8 h-8 rounded-xl bg-emerald-500/15 border border-emerald-500/25 flex items-center justify-center text-emerald-400 shrink-0">
                <Sparkles className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <div className="text-xs font-bold cv-admin-text-main truncate">
                  Native Banner
                </div>
                <div className="text-[10px] cv-admin-text-muted">
                  Responsive homepage native unit
                </div>
              </div>
            </div>
            <ToggleSwitch
              checked={draft.adsterraNativeEnabled}
              onChange={(next) => updateField('adsterraNativeEnabled', next)}
              label="Toggle Native Banner Category"
              testId="toggle-adsterra-native"
            />
          </div>
        </div>

        {/* Status Feedback */}
        {error && (
          <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-400 text-xs font-semibold flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}
        {savedNotice && (
          <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 text-xs font-semibold flex items-center gap-2">
            <Check className="w-4 h-4 shrink-0" />
            <span>{savedNotice}</span>
          </div>
        )}
      </div>

      {/* Individual Unit Controls */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {ADSTERRA_UNIT_LIST.map((unit) => (
          <div
            key={unit.id}
            className="p-5 rounded-3xl cv-admin-card border border-white/10 flex flex-col gap-3 justify-between"
          >
            <div className="flex items-start justify-between gap-4">
              <div className="min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <h4 className="text-sm font-bold cv-admin-text-main">
                    {unit.name}
                  </h4>
                  {renderUnitStatusBadge(unit)}
                </div>
                <div className="mt-1.5 flex items-center gap-2 flex-wrap text-[11px] cv-admin-text-muted">
                  <span className="px-2 py-0.5 rounded-md bg-white/5 border border-white/10 font-mono text-[10px]">
                    {unit.dimensionsLabel}
                  </span>
                  <span className="px-2 py-0.5 rounded-md bg-indigo-500/10 text-indigo-300 border border-indigo-500/20 font-semibold text-[10px]">
                    Placement: {unit.placementLabel}
                  </span>
                </div>
              </div>

              <ToggleSwitch
                checked={draft[unit.settingKey]}
                onChange={(next) => updateField(unit.settingKey, next)}
                label={`Toggle ${unit.name}`}
                testId={`toggle-adsterra-${unit.id}`}
              />
            </div>

            <p className="text-[11px] cv-admin-text-muted leading-relaxed">
              {unit.visibilityNote}
            </p>

            <div className="pt-2.5 border-t border-white/10 flex flex-col gap-1 text-[10px] font-mono cv-admin-text-muted">
              <div className="truncate">
                <span className="opacity-65">Key: </span>
                <span>{unit.key}</span>
              </div>
              <div className="truncate">
                <span className="opacity-65">Route: </span>
                <span>{unit.previewRoute}</span>
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* Existing Ad Integrations Status (Read-Only Reference) */}
      <div className="p-5 rounded-3xl cv-admin-card border border-white/10 flex flex-col gap-3">
        <div className="flex items-center gap-2 text-xs font-bold cv-admin-text-main">
          <ShieldCheck className="w-4 h-4 text-emerald-400" />
          <span>Existing Ad &amp; Verification Integrations (Preserved Untouched)</span>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-[11px] cv-admin-text-muted">
          <div className="p-3 rounded-xl cv-admin-surface border border-white/10">
            <div className="font-bold cv-admin-text-main">Google AdSense</div>
            <div className="mt-0.5">Verification script preserved in <code className="font-mono">index.html</code>.</div>
          </div>
          <div className="p-3 rounded-xl cv-admin-surface border border-white/10">
            <div className="font-bold cv-admin-text-main">Monetag Verification</div>
            <div className="mt-0.5">Meta tag preserved in <code className="font-mono">index.html</code>.</div>
          </div>
          <div className="p-3 rounded-xl cv-admin-surface border border-white/10">
            <div className="font-bold cv-admin-text-main">Monetag In-Page Push</div>
            <div className="mt-0.5">
              Zone {MONETAG_IN_PAGE_PUSH_ZONE} · Managed in <span className="font-semibold">Website &amp; Status</span> ({monetagEnabled ? 'Enabled' : 'Disabled'}).
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
