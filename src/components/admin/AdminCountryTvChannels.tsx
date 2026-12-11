import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  Edit2,
  ExternalLink,
  Eye,
  EyeOff,
  Globe,
  Plus,
  Radio,
  RefreshCw,
  Search,
  Trash2,
  Tv,
  X
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import {
  buildSafeTvDocId,
  deleteTvChannel,
  deleteTvCountry,
  fetchTvChannels,
  fetchTvCountries,
  reorderTvChannels,
  reorderTvCountries,
  saveTvChannel,
  saveTvCountry,
  verifyTvChannelLiveStream
} from '../../services/tvChannelService';
import { logAdminActivity } from '../../services/aiAssistantClient';
import { TvChannel, TvCountry } from '../../types/tvChannel';
import { isSafeHttpUrl, slugifyCountryName } from '../../utils/tvChannelLinks';
import { CountryFlag } from '../CountryFlag';
import { TvChannelCard } from '../world/TvChannelCard';
import { ImageUploadField, ImageUploadState } from './ImageUploadField';

interface AdminCountryTvChannelsProps {
  onOpenWorldCinema?: () => void;
}

type ManagerSubTab = 'channels' | 'countries';

interface CountryFormState {
  isNew: boolean;
  id: string;
  name: string;
  slug: string;
  slugManuallyEdited: boolean;
  countryCode: string;
  subtitle: string;
  flagUrl: string;
  flagPublicId?: string;
  order: number;
  enabled: boolean;
  createdAt?: string;
}

interface ChannelFormState {
  isNew: boolean;
  id: string;
  countryId: string;
  name: string;
  category: string;
  description: string;
  logoUrl: string;
  logoPublicId?: string;
  youtubeChannelUrl: string;
  youtubeLiveUrl: string;
  liveVerified: boolean;
  liveCheckNote: string;
  lastVerifiedAt?: string;
  order: number;
  enabled: boolean;
  createdAt?: string;
}

export const AdminCountryTvChannels: React.FC<AdminCountryTvChannelsProps> = ({
  onOpenWorldCinema
}) => {
  const { firebaseUser } = useAuth();

  const [subTab, setSubTab] = useState<ManagerSubTab>('channels');
  const [countries, setCountries] = useState<TvCountry[]>([]);
  const [channels, setChannels] = useState<TvChannel[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [verifyingLive, setVerifyingLive] = useState(false);

  const [countryFilterId, setCountryFilterId] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState('');

  const [notice, setNotice] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const [countryForm, setCountryForm] = useState<CountryFormState | null>(null);
  const [channelForm, setChannelForm] = useState<ChannelFormState | null>(null);
  const [flagUploadState, setFlagUploadState] = useState<ImageUploadState>({
    uploading: false,
    error: null
  });
  const [logoUploadState, setLogoUploadState] = useState<ImageUploadState>({
    uploading: false,
    error: null
  });

  const [confirmDeleteCountry, setConfirmDeleteCountry] = useState<TvCountry | null>(null);
  const [confirmDeleteChannel, setConfirmDeleteChannel] = useState<TvChannel | null>(null);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [countryList, channelList] = await Promise.all([
        fetchTvCountries(true),
        fetchTvChannels(true)
      ]);
      setCountries(countryList);
      setChannels(channelList);
    } catch (err: any) {
      setNotice({
        type: 'error',
        text: err?.message || 'Failed to load Country TV data from Firestore.'
      });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const countriesById = useMemo(() => {
    const map: Record<string, TvCountry> = {};
    countries.forEach((c) => {
      map[c.id] = c;
    });
    return map;
  }, [countries]);

  const channelCountsByCountry = useMemo(() => {
    const map: Record<string, number> = {};
    channels.forEach((ch) => {
      map[ch.countryId] = (map[ch.countryId] || 0) + 1;
    });
    return map;
  }, [channels]);

  const stats = useMemo(() => {
    const activeCountries = countries.filter((c) => c.enabled).length;
    const verifiedLive = channels.filter((ch) => ch.enabled && ch.liveVerified).length;
    return {
      totalCountries: countries.length,
      activeCountries,
      totalChannels: channels.length,
      verifiedLive
    };
  }, [countries, channels]);

  const filteredCountries = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return countries.filter((c) => {
      if (!q) return true;
      return (
        c.name.toLowerCase().includes(q) ||
        c.slug.toLowerCase().includes(q) ||
        (c.countryCode || '').toLowerCase().includes(q) ||
        (c.subtitle || '').toLowerCase().includes(q)
      );
    });
  }, [countries, searchQuery]);

  const filteredChannels = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return channels.filter((ch) => {
      if (countryFilterId !== 'ALL' && ch.countryId !== countryFilterId) {
        return false;
      }
      if (!q) return true;
      const countryName = countriesById[ch.countryId]?.name || '';
      return (
        ch.name.toLowerCase().includes(q) ||
        ch.description.toLowerCase().includes(q) ||
        (ch.category || '').toLowerCase().includes(q) ||
        countryName.toLowerCase().includes(q)
      );
    });
  }, [channels, countryFilterId, searchQuery, countriesById]);

  const openCreateCountry = () => {
    setNotice(null);
    setCountryForm({
      isNew: true,
      id: buildSafeTvDocId(`country-${Date.now()}`, 'country'),
      name: '',
      slug: '',
      slugManuallyEdited: false,
      countryCode: '',
      subtitle: '',
      flagUrl: '',
      flagPublicId: undefined,
      order: countries.length,
      enabled: true
    });
    setSubTab('countries');
  };

  const openEditCountry = (country: TvCountry) => {
    setNotice(null);
    setCountryForm({
      isNew: false,
      id: country.id,
      name: country.name,
      slug: country.slug,
      slugManuallyEdited: true,
      countryCode: country.countryCode || '',
      subtitle: country.subtitle || '',
      flagUrl: country.flagUrl || '',
      flagPublicId: country.flagPublicId,
      order: country.order,
      enabled: country.enabled,
      createdAt: country.createdAt
    });
    setSubTab('countries');
  };

  const handleSaveCountry = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!countryForm) return;
    if (flagUploadState.uploading) {
      setNotice({ type: 'error', text: 'Wait for the flag image upload to finish before saving.' });
      return;
    }

    const cleanName = countryForm.name.trim();
    if (cleanName.length < 2) {
      setNotice({ type: 'error', text: 'Country name must be at least 2 characters.' });
      return;
    }

    const cleanSlug = slugifyCountryName(countryForm.slug || cleanName);
    if (cleanSlug.length < 2) {
      setNotice({ type: 'error', text: 'Please enter a valid URL slug (at least 2 letters).' });
      return;
    }

    const duplicateSlug = countries.find(
      (c) => c.slug.toLowerCase() === cleanSlug.toLowerCase() && c.id !== countryForm.id
    );
    if (duplicateSlug) {
      setNotice({
        type: 'error',
        text: `Another country ("${duplicateSlug.name}") already uses the slug "${cleanSlug}".`
      });
      return;
    }

    setSaving(true);
    setNotice(null);
    try {
      const targetId = countryForm.isNew
        ? buildSafeTvDocId(cleanSlug, 'country')
        : countryForm.id;

      const finalId =
        countryForm.isNew && countriesById[targetId]
          ? `${targetId.slice(0, 80)}-${Date.now().toString().slice(-4)}`
          : targetId;

      const payload: TvCountry = {
        id: finalId,
        name: cleanName,
        slug: cleanSlug,
        countryCode: countryForm.countryCode.trim().toUpperCase() || undefined,
        subtitle: countryForm.subtitle.trim() || undefined,
        flagUrl: countryForm.flagUrl.trim() || undefined,
        flagPublicId: countryForm.flagPublicId,
        order: Number.isFinite(countryForm.order) ? countryForm.order : 0,
        enabled: countryForm.enabled,
        createdAt: countryForm.createdAt || new Date().toISOString(),
        updatedAt: new Date().toISOString()
      };

      await saveTvCountry(payload, countryForm.isNew);
      await logAdminActivity({
        action: countryForm.isNew ? 'create_tv_country' : 'update_tv_country',
        category: 'content',
        targetId: payload.id,
        summary: `${countryForm.isNew ? 'Created' : 'Updated'} TV country "${payload.name}"`
      });

      setCountryForm(null);
      setNotice({
        type: 'success',
        text: `Saved country "${payload.name}" successfully.`
      });
      await loadAll();
    } catch (err: any) {
      setNotice({
        type: 'error',
        text: err?.message || 'Failed to save country.'
      });
    } finally {
      setSaving(false);
    }
  };

  const handleToggleCountryEnabled = async (country: TvCountry) => {
    setSaving(true);
    setNotice(null);
    try {
      await saveTvCountry({ ...country, enabled: !country.enabled }, false);
      setCountries((prev) =>
        prev.map((c) => (c.id === country.id ? { ...c, enabled: !country.enabled } : c))
      );
      setNotice({
        type: 'success',
        text: `"${country.name}" is now ${!country.enabled ? 'enabled' : 'disabled'}.`
      });
    } catch (err: any) {
      setNotice({ type: 'error', text: err?.message || 'Failed to update country status.' });
    } finally {
      setSaving(false);
    }
  };

  const handleMoveCountry = async (index: number, direction: -1 | 1) => {
    const targetIndex = index + direction;
    if (targetIndex < 0 || targetIndex >= countries.length) return;
    const reordered = [...countries];
    const [moved] = reordered.splice(index, 1);
    reordered.splice(targetIndex, 0, moved);

    setCountries(reordered.map((c, idx) => ({ ...c, order: idx })));
    try {
      await reorderTvCountries(reordered);
    } catch (err: any) {
      setNotice({ type: 'error', text: err?.message || 'Failed to reorder countries.' });
      await loadAll();
    }
  };

  const handleConfirmDeleteCountry = async () => {
    if (!confirmDeleteCountry) return;
    setSaving(true);
    setNotice(null);
    try {
      const target = confirmDeleteCountry;
      const { deletedChannelsCount } = await deleteTvCountry(target.id);
      await logAdminActivity({
        action: 'delete_tv_country',
        category: 'content',
        targetId: target.id,
        summary: `Deleted TV country "${target.name}" (${deletedChannelsCount} linked channels removed)`
      });
      setConfirmDeleteCountry(null);
      setNotice({
        type: 'success',
        text:
          deletedChannelsCount > 0
            ? `Deleted "${target.name}" and ${deletedChannelsCount} linked channel(s).`
            : `Deleted "${target.name}".`
      });
      await loadAll();
    } catch (err: any) {
      setNotice({ type: 'error', text: err?.message || 'Failed to delete country.' });
    } finally {
      setSaving(false);
    }
  };

  const openCreateChannel = (presetCountryId?: string) => {
    setNotice(null);
    const defaultCountryId =
      presetCountryId ||
      (countryFilterId !== 'ALL' ? countryFilterId : countries[0]?.id || '');
    const countInCountry = channels.filter((c) => c.countryId === defaultCountryId).length;
    setChannelForm({
      isNew: true,
      id: buildSafeTvDocId(`channel-${Date.now()}`, 'channel'),
      countryId: defaultCountryId,
      name: '',
      category: '',
      description: '',
      logoUrl: '',
      logoPublicId: undefined,
      youtubeChannelUrl: '',
      youtubeLiveUrl: '',
      liveVerified: false,
      liveCheckNote: '',
      lastVerifiedAt: undefined,
      order: countInCountry,
      enabled: true
    });
    setSubTab('channels');
  };

  const openEditChannel = (channel: TvChannel) => {
    setNotice(null);
    setChannelForm({
      isNew: false,
      id: channel.id,
      countryId: channel.countryId,
      name: channel.name,
      category: channel.category || '',
      description: channel.description,
      logoUrl: channel.logoUrl || '',
      logoPublicId: channel.logoPublicId,
      youtubeChannelUrl: channel.youtubeChannelUrl,
      youtubeLiveUrl: channel.youtubeLiveUrl || '',
      liveVerified: Boolean(channel.liveVerified),
      liveCheckNote: channel.liveCheckNote || '',
      lastVerifiedAt: channel.lastVerifiedAt,
      order: channel.order,
      enabled: channel.enabled,
      createdAt: channel.createdAt
    });
    setSubTab('channels');
  };

  const handleVerifyLive = async () => {
    if (!channelForm) return;
    if (!channelForm.youtubeLiveUrl.trim() && !channelForm.youtubeChannelUrl.trim()) {
      setNotice({
        type: 'error',
        text: 'Enter a YouTube Channel URL or YouTube Live URL first.'
      });
      return;
    }
    if (!firebaseUser) {
      setNotice({ type: 'error', text: 'Admin session expired. Please sign in again.' });
      return;
    }

    setVerifyingLive(true);
    setNotice(null);
    try {
      const token = await firebaseUser.getIdToken();
      const result = await verifyTvChannelLiveStream(
        {
          youtubeLiveUrl: channelForm.youtubeLiveUrl.trim(),
          youtubeChannelUrl: channelForm.youtubeChannelUrl.trim()
        },
        token
      );

      setChannelForm((prev) =>
        prev
          ? {
              ...prev,
              liveVerified: result.verifiedLive,
              liveCheckNote: result.reason,
              lastVerifiedAt: result.checkedAt
            }
          : null
      );

      setNotice({
        type: result.verifiedLive ? 'success' : 'error',
        text: result.verifiedLive
          ? `Live stream verified: ${result.reason}`
          : `Live status check: ${result.reason}`
      });
    } catch (err: any) {
      setNotice({
        type: 'error',
        text: err?.message || 'Unable to verify live stream right now.'
      });
    } finally {
      setVerifyingLive(false);
    }
  };

  const handleSaveChannel = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!channelForm) return;
    if (logoUploadState.uploading) {
      setNotice({ type: 'error', text: 'Wait for the channel logo upload to finish before saving.' });
      return;
    }

    if (!channelForm.countryId || !countriesById[channelForm.countryId]) {
      setNotice({ type: 'error', text: 'Select a valid country container first.' });
      return;
    }

    const cleanName = channelForm.name.trim();
    if (cleanName.length < 1) {
      setNotice({ type: 'error', text: 'Channel name is required.' });
      return;
    }

    const cleanChannelUrl = channelForm.youtubeChannelUrl.trim();
    if (!isSafeHttpUrl(cleanChannelUrl)) {
      setNotice({
        type: 'error',
        text: 'Please provide a valid HTTP(S) YouTube Channel URL.'
      });
      return;
    }

    const cleanLiveUrl = channelForm.youtubeLiveUrl.trim();
    if (cleanLiveUrl && !isSafeHttpUrl(cleanLiveUrl)) {
      setNotice({
        type: 'error',
        text: 'YouTube Live URL must be a valid HTTP(S) URL.'
      });
      return;
    }

    setSaving(true);
    setNotice(null);
    try {
      const finalId = channelForm.isNew
        ? buildSafeTvDocId(`${channelForm.countryId}-${cleanName}`, 'channel')
        : channelForm.id;

      const duplicate =
        channelForm.isNew && channels.some((c) => c.id === finalId)
          ? `${finalId.slice(0, 80)}-${Date.now().toString().slice(-4)}`
          : finalId;

      const payload: TvChannel = {
        id: duplicate,
        countryId: channelForm.countryId,
        name: cleanName,
        category: channelForm.category.trim() || undefined,
        description:
          channelForm.description.trim() ||
          `Official broadcast & live programming from ${countriesById[channelForm.countryId]?.name || 'International'}.`,
        logoUrl: channelForm.logoUrl.trim() || undefined,
        logoPublicId: channelForm.logoPublicId,
        youtubeChannelUrl: cleanChannelUrl,
        youtubeLiveUrl: cleanLiveUrl || undefined,
        liveVerified: Boolean(channelForm.liveVerified),
        liveCheckNote: channelForm.liveCheckNote.trim() || undefined,
        lastVerifiedAt: channelForm.lastVerifiedAt,
        order: Number.isFinite(channelForm.order) ? channelForm.order : 0,
        enabled: channelForm.enabled,
        createdAt: channelForm.createdAt || new Date().toISOString(),
        updatedAt: new Date().toISOString()
      };

      await saveTvChannel(payload, channelForm.isNew);
      await logAdminActivity({
        action: channelForm.isNew ? 'create_tv_channel' : 'update_tv_channel',
        category: 'content',
        targetId: payload.id,
        summary: `${channelForm.isNew ? 'Added' : 'Updated'} TV channel "${payload.name}" (${countriesById[payload.countryId]?.name || payload.countryId})`
      });

      setChannelForm(null);
      setNotice({
        type: 'success',
        text: `Saved TV channel "${payload.name}" successfully.`
      });
      await loadAll();
    } catch (err: any) {
      setNotice({
        type: 'error',
        text: err?.message || 'Failed to save TV channel.'
      });
    } finally {
      setSaving(false);
    }
  };

  const handleToggleChannelEnabled = async (channel: TvChannel) => {
    setSaving(true);
    setNotice(null);
    try {
      await saveTvChannel({ ...channel, enabled: !channel.enabled }, false);
      setChannels((prev) =>
        prev.map((c) => (c.id === channel.id ? { ...c, enabled: !channel.enabled } : c))
      );
      setNotice({
        type: 'success',
        text: `"${channel.name}" is now ${!channel.enabled ? 'enabled' : 'disabled'}.`
      });
    } catch (err: any) {
      setNotice({ type: 'error', text: err?.message || 'Failed to update channel status.' });
    } finally {
      setSaving(false);
    }
  };

  const handleMoveChannelWithinCountry = async (channel: TvChannel, direction: -1 | 1) => {
    const siblings = channels
      .filter((c) => c.countryId === channel.countryId)
      .sort((a, b) => a.order - b.order || a.name.localeCompare(b.name));
    const idx = siblings.findIndex((c) => c.id === channel.id);
    const targetIdx = idx + direction;
    if (idx < 0 || targetIdx < 0 || targetIdx >= siblings.length) return;

    const reordered = [...siblings];
    const [moved] = reordered.splice(idx, 1);
    reordered.splice(targetIdx, 0, moved);

    const updatedSiblings = reordered.map((c, index) => ({ ...c, order: index }));
    setChannels((prev) =>
      prev.map((item) => updatedSiblings.find((u) => u.id === item.id) || item)
    );

    try {
      await reorderTvChannels(updatedSiblings);
    } catch (err: any) {
      setNotice({ type: 'error', text: err?.message || 'Failed to reorder TV channels.' });
      await loadAll();
    }
  };

  const handleConfirmDeleteChannel = async () => {
    if (!confirmDeleteChannel) return;
    setSaving(true);
    setNotice(null);
    try {
      const target = confirmDeleteChannel;
      await deleteTvChannel(target.id);
      await logAdminActivity({
        action: 'delete_tv_channel',
        category: 'content',
        targetId: target.id,
        summary: `Deleted TV channel "${target.name}"`
      });
      setConfirmDeleteChannel(null);
      setNotice({ type: 'success', text: `Deleted TV channel "${target.name}".` });
      await loadAll();
    } catch (err: any) {
      setNotice({ type: 'error', text: err?.message || 'Failed to delete TV channel.' });
    } finally {
      setSaving(false);
    }
  };

  const previewChannelDraft: TvChannel | null = channelForm
    ? {
        id: channelForm.id,
        countryId: channelForm.countryId,
        name: channelForm.name || 'Channel Name',
        category: channelForm.category || undefined,
        description:
          channelForm.description ||
          `Official broadcast & live programming from ${countriesById[channelForm.countryId]?.name || 'Country'}.`,
        logoUrl: channelForm.logoUrl || undefined,
        youtubeChannelUrl: channelForm.youtubeChannelUrl || 'https://www.youtube.com/',
        youtubeLiveUrl: channelForm.youtubeLiveUrl || undefined,
        liveVerified: channelForm.liveVerified,
        order: channelForm.order,
        enabled: channelForm.enabled,
        createdAt: channelForm.createdAt || '',
        updatedAt: ''
      }
    : null;

  return (
    <div className="flex flex-col gap-6">
      {/* Header & Overview Stats */}
      <div className="p-5 sm:p-6 rounded-3xl bg-[#141017] border border-white/10 flex flex-col gap-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex items-start gap-3.5">
            <div className="w-11 h-11 rounded-2xl bg-sky-500/20 border border-sky-400/35 flex items-center justify-center text-sky-300 shrink-0">
              <Radio className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-xl sm:text-2xl font-extrabold text-white tracking-tight">
                Country TV Channels Manager
              </h1>
              <p className="text-xs text-[#B8B4BC] mt-1">
                Manage dynamic World Cinema countries, logos, YouTube channel links, and verified live TV streams stored in Cloud Firestore.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => void loadAll()}
              disabled={loading}
              className="min-h-[42px] px-3.5 py-2 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-semibold text-white inline-flex items-center gap-1.5 transition-colors"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span>Refresh</span>
            </button>

            {onOpenWorldCinema && (
              <button
                type="button"
                onClick={onOpenWorldCinema}
                className="min-h-[42px] px-3.5 py-2 rounded-xl bg-sky-500/20 hover:bg-sky-500/30 border border-sky-400/40 text-xs font-bold text-sky-200 inline-flex items-center gap-1.5 transition-colors"
              >
                <Globe className="w-3.5 h-3.5" />
                <span>View Public Directory</span>
                <ExternalLink className="w-3 h-3" />
              </button>
            )}
          </div>
        </div>

        {/* Summary KPI Grid */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div className="p-3.5 rounded-2xl bg-[#09090D] border border-white/10">
            <div className="text-[11px] text-[#B8B4BC] uppercase font-bold tracking-wider">
              Countries
            </div>
            <div className="text-2xl font-extrabold text-white mt-1 tabular-nums">
              {stats.totalCountries}
            </div>
          </div>
          <div className="p-3.5 rounded-2xl bg-[#09090D] border border-white/10">
            <div className="text-[11px] text-[#B8B4BC] uppercase font-bold tracking-wider">
              Active Countries
            </div>
            <div className="text-2xl font-extrabold text-sky-300 mt-1 tabular-nums">
              {stats.activeCountries}
            </div>
          </div>
          <div className="p-3.5 rounded-2xl bg-[#09090D] border border-white/10">
            <div className="text-[11px] text-[#B8B4BC] uppercase font-bold tracking-wider">
              TV Channels
            </div>
            <div className="text-2xl font-extrabold text-white mt-1 tabular-nums">
              {stats.totalChannels}
            </div>
          </div>
          <div className="p-3.5 rounded-2xl bg-[#09090D] border border-white/10">
            <div className="text-[11px] text-[#B8B4BC] uppercase font-bold tracking-wider">
              Verified Live
            </div>
            <div className="text-2xl font-extrabold text-emerald-400 mt-1 tabular-nums">
              {stats.verifiedLive}
            </div>
          </div>
        </div>
      </div>

      {/* Feedback Banner */}
      {notice && (
        <div
          className={`p-4 rounded-2xl border text-xs flex items-center justify-between gap-3 ${
            notice.type === 'success'
              ? 'bg-emerald-600/15 border-emerald-500/35 text-emerald-200'
              : 'bg-red-600/15 border-red-500/35 text-red-200'
          }`}
        >
          <div className="flex items-center gap-2">
            {notice.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-400" />
            ) : (
              <AlertCircle className="w-4 h-4 shrink-0 text-red-400" />
            )}
            <span>{notice.text}</span>
          </div>
          <button
            type="button"
            onClick={() => setNotice(null)}
            className="p-1 rounded-lg hover:bg-white/10"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Workspace Sub-Tabs & Toolbar */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="inline-flex items-center gap-1.5 p-1.5 rounded-2xl bg-[#141017] border border-white/10 self-start">
          <button
            type="button"
            onClick={() => setSubTab('channels')}
            className={`px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-2 transition-all ${
              subTab === 'channels'
                ? 'cine-btn-primary text-white shadow-md shadow-[#E50935]/20'
                : 'text-[#B8B4BC] hover:text-white hover:bg-white/5'
            }`}
          >
            <Tv className="w-3.5 h-3.5" />
            <span>TV Channels ({channels.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setSubTab('countries')}
            className={`px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-2 transition-all ${
              subTab === 'countries'
                ? 'cine-btn-primary text-white shadow-md shadow-[#E50935]/20'
                : 'text-[#B8B4BC] hover:text-white hover:bg-white/5'
            }`}
          >
            <Globe className="w-3.5 h-3.5" />
            <span>Countries ({countries.length})</span>
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {subTab === 'channels' && (
            <select
              value={countryFilterId}
              onChange={(e) => setCountryFilterId(e.target.value)}
              aria-label="Filter channels by country"
              className="min-h-[42px] px-3.5 py-2 rounded-xl bg-[#141017] border border-white/10 text-xs text-white focus:outline-none focus:border-sky-400"
            >
              <option value="ALL">All Countries ({countries.length})</option>
              {countries.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} ({channelCountsByCountry[c.id] || 0})
                </option>
              ))}
            </select>
          )}

          <div className="relative flex-1 sm:w-64">
            <Search className="w-3.5 h-3.5 text-[#B8B4BC] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={subTab === 'channels' ? 'Search channels...' : 'Search countries...'}
              className="w-full min-h-[42px] pl-9 pr-8 py-2 rounded-xl bg-[#141017] border border-white/10 text-xs text-white placeholder-[#B8B4BC]/60 focus:outline-none focus:border-sky-400"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#B8B4BC] hover:text-white"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {subTab === 'countries' ? (
            <button
              type="button"
              onClick={openCreateCountry}
              className="min-h-[42px] px-4 py-2 rounded-xl cine-btn-primary text-white text-xs font-bold inline-flex items-center gap-1.5 shrink-0"
            >
              <Plus className="w-4 h-4" />
              <span>Add Country</span>
            </button>
          ) : countries.length > 0 ? (
            <button
              type="button"
              onClick={() => openCreateChannel()}
              className="min-h-[42px] px-4 py-2 rounded-xl cine-btn-primary text-white text-xs font-bold inline-flex items-center gap-1.5 shrink-0"
            >
              <Plus className="w-4 h-4" />
              <span>Add Channel</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={openCreateCountry}
              className="min-h-[42px] px-4 py-2 rounded-xl bg-sky-500 hover:bg-sky-600 text-white text-xs font-bold inline-flex items-center gap-1.5 shrink-0"
            >
              <Plus className="w-4 h-4" />
              <span>Create First Country</span>
            </button>
          )}
        </div>
      </div>

      {/* COUNTRY EDITOR PANEL */}
      {countryForm && (
        <form
          onSubmit={handleSaveCountry}
          className="p-5 sm:p-6 rounded-3xl bg-[#141017] border border-sky-400/35 shadow-2xl flex flex-col gap-5"
        >
          <div className="flex items-center justify-between gap-3 border-b border-white/10 pb-3">
            <h2 className="text-base sm:text-lg font-extrabold text-white flex items-center gap-2">
              <Globe className="w-4 h-4 text-sky-400" />
              <span>{countryForm.isNew ? 'Add TV Country' : `Edit Country: ${countryForm.name}`}</span>
            </h2>
            <button
              type="button"
              onClick={() => setCountryForm(null)}
              className="p-1.5 rounded-lg bg-white/5 hover:bg-white/10 text-[#B8B4BC] hover:text-white"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="flex flex-col gap-1.5">
              <label className="text-xs font-bold text-white uppercase tracking-wider">
                Country Name *
              </label>
              <input
                type="text"
                required
                value={countryForm.name}
                onChange={(e) => {
                  const val = e.target.value;
                  setCountryForm((prev) =>
                    prev
                      ? {
                          ...prev,
                          name: val,
                          slug: prev.slugManuallyEdited ? prev.slug : slugifyCountryName(val)
                        }
                      : null
                  );
                }}
                placeholder="e.g. Pakistan, India, USA, South Korea"
                className="min-h-[42px] px-3.5 py-2 rounded-xl bg-[#09090D] border border-white/15 text-sm text-white focus:outline-none focus:border-sky-400"
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <label className="text-xs font-bold text-white uppercase tracking-wider">
                URL Slug *
              </label>
              <input
                type="text"
                required
                value={countryForm.slug}
                onChange={(e) =>
                  setCountryForm((prev) =>
                    prev
                      ? {
                          ...prev,
                          slug: e.target.value,
                          slugManuallyEdited: true
                        }
                      : null
                  )
                }
                placeholder="e.g. pakistan"
                className="min-h-[42px] px-3.5 py-2 rounded-xl bg-[#09090D] border border-white/15 text-sm text-white font-mono focus:outline-none focus:border-sky-400"
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <label className="text-xs font-bold text-white uppercase tracking-wider">
                ISO Country Code (Optional SVG Fallback)
              </label>
              <input
                type="text"
                maxLength={4}
                value={countryForm.countryCode}
                onChange={(e) =>
                  setCountryForm((prev) =>
                    prev ? { ...prev, countryCode: e.target.value.toUpperCase() } : null
                  )
                }
                placeholder="e.g. PK, IN, US, GB, TR, KR, JP"
                className="min-h-[42px] px-3.5 py-2 rounded-xl bg-[#09090D] border border-white/15 text-sm text-white uppercase font-mono focus:outline-none focus:border-sky-400"
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <label className="text-xs font-bold text-white uppercase tracking-wider">
                Display Subtitle (Optional)
              </label>
              <input
                type="text"
                value={countryForm.subtitle}
                onChange={(e) =>
                  setCountryForm((prev) => (prev ? { ...prev, subtitle: e.target.value } : null))
                }
                placeholder="e.g. Top Pakistani television channels"
                className="min-h-[42px] px-3.5 py-2 rounded-xl bg-[#09090D] border border-white/15 text-sm text-white focus:outline-none focus:border-sky-400"
              />
            </div>
          </div>

          <ImageUploadField
            label="Country Flag Image (Cloudinary)"
            folder="backdrops"
            contentId={countryForm.id}
            value={countryForm.flagUrl}
            publicId={countryForm.flagPublicId}
            onChange={(url) =>
              setCountryForm((prev) => (prev ? { ...prev, flagUrl: url } : null))
            }
            onPublicIdChange={(pid) =>
              setCountryForm((prev) => (prev ? { ...prev, flagPublicId: pid } : null))
            }
            aspect="backdrop"
            onUploadStateChange={setFlagUploadState}
          />

          <div className="flex flex-wrap items-center justify-between gap-4 pt-2 border-t border-white/10">
            <label className="inline-flex items-center gap-2.5 text-xs font-semibold text-white cursor-pointer">
              <input
                type="checkbox"
                checked={countryForm.enabled}
                onChange={(e) =>
                  setCountryForm((prev) => (prev ? { ...prev, enabled: e.target.checked } : null))
                }
                className="w-4 h-4 accent-sky-500 rounded"
              />
              <span>Visible to public visitors (Enabled)</span>
            </label>

            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={() => setCountryForm(null)}
                className="min-h-[42px] px-4 py-2 rounded-xl bg-white/5 hover:bg-white/10 text-xs font-semibold text-white border border-white/10"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving || flagUploadState.uploading}
                className="min-h-[42px] px-5 py-2 rounded-xl cine-btn-primary text-xs font-bold text-white disabled:opacity-50"
              >
                {saving ? 'Saving...' : countryForm.isNew ? 'Create Country' : 'Save Changes'}
              </button>
            </div>
          </div>
        </form>
      )}

      {/* CHANNEL EDITOR + LIVE LIQUID GLASS CARD PREVIEW */}
      {channelForm && (
        <form
          onSubmit={handleSaveChannel}
          className="p-5 sm:p-6 rounded-3xl bg-[#141017] border border-sky-400/35 shadow-2xl flex flex-col gap-5"
        >
          <div className="flex items-center justify-between gap-3 border-b border-white/10 pb-3">
            <h2 className="text-base sm:text-lg font-extrabold text-white flex items-center gap-2">
              <Tv className="w-4 h-4 text-sky-400" />
              <span>{channelForm.isNew ? 'Add TV Channel' : `Edit Channel: ${channelForm.name}`}</span>
            </h2>
            <button
              type="button"
              onClick={() => setChannelForm(null)}
              className="p-1.5 rounded-lg bg-white/5 hover:bg-white/10 text-[#B8B4BC] hover:text-white"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
            {/* Left Form Fields */}
            <div className="xl:col-span-8 flex flex-col gap-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="flex flex-col gap-1.5">
                  <label className="text-xs font-bold text-white uppercase tracking-wider">
                    Country Container *
                  </label>
                  <select
                    required
                    value={channelForm.countryId}
                    onChange={(e) =>
                      setChannelForm((prev) =>
                        prev ? { ...prev, countryId: e.target.value } : null
                      )
                    }
                    className="min-h-[42px] px-3.5 py-2 rounded-xl bg-[#09090D] border border-white/15 text-sm text-white focus:outline-none focus:border-sky-400"
                  >
                    <option value="">Select Country...</option>
                    {countries.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name} {!c.enabled ? '(Disabled)' : ''}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="flex flex-col gap-1.5">
                  <label className="text-xs font-bold text-white uppercase tracking-wider">
                    Channel Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={channelForm.name}
                    onChange={(e) =>
                      setChannelForm((prev) => (prev ? { ...prev, name: e.target.value } : null))
                    }
                    placeholder="e.g. ARY Digital, Geo News, BBC News"
                    className="min-h-[42px] px-3.5 py-2 rounded-xl bg-[#09090D] border border-white/15 text-sm text-white focus:outline-none focus:border-sky-400"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="flex flex-col gap-1.5">
                  <label className="text-xs font-bold text-white uppercase tracking-wider">
                    Category (Optional)
                  </label>
                  <input
                    type="text"
                    value={channelForm.category}
                    onChange={(e) =>
                      setChannelForm((prev) =>
                        prev ? { ...prev, category: e.target.value } : null
                      )
                    }
                    placeholder="e.g. Entertainment, News, Sports"
                    className="min-h-[42px] px-3.5 py-2 rounded-xl bg-[#09090D] border border-white/15 text-sm text-white focus:outline-none focus:border-sky-400"
                  />
                </div>

                <div className="flex flex-col gap-1.5">
                  <label className="text-xs font-bold text-white uppercase tracking-wider">
                    YouTube Channel URL *
                  </label>
                  <input
                    type="url"
                    required
                    value={channelForm.youtubeChannelUrl}
                    onChange={(e) =>
                      setChannelForm((prev) =>
                        prev
                          ? {
                              ...prev,
                              youtubeChannelUrl: e.target.value,
                              liveVerified: false,
                              liveCheckNote: ''
                            }
                          : null
                      )
                    }
                    placeholder="https://www.youtube.com/@ChannelHandle"
                    className="min-h-[42px] px-3.5 py-2 rounded-xl bg-[#09090D] border border-white/15 text-sm text-white focus:outline-none focus:border-sky-400"
                  />
                </div>
              </div>

              {/* Optional YouTube Live URL + Verification Action */}
              <div className="flex flex-col gap-2 p-3.5 rounded-2xl bg-[#09090D] border border-white/10">
                <div className="flex flex-col sm:flex-row sm:items-end gap-3">
                  <div className="flex-1 flex flex-col gap-1.5">
                    <label className="text-xs font-bold text-white uppercase tracking-wider">
                      YouTube Live / Direct Stream URL (Optional)
                    </label>
                    <input
                      type="url"
                      value={channelForm.youtubeLiveUrl}
                      onChange={(e) =>
                        setChannelForm((prev) =>
                          prev
                            ? {
                                ...prev,
                                youtubeLiveUrl: e.target.value,
                                liveVerified: false,
                                liveCheckNote: ''
                              }
                            : null
                        )
                      }
                      placeholder="https://www.youtube.com/watch?v=... or .m3u8 live URL"
                      className="min-h-[42px] px-3.5 py-2 rounded-xl bg-[#141017] border border-white/15 text-sm text-white focus:outline-none focus:border-sky-400"
                    />
                  </div>

                  <button
                    type="button"
                    onClick={() => void handleVerifyLive()}
                    disabled={verifyingLive}
                    className="min-h-[42px] px-4 py-2 rounded-xl bg-sky-500/20 hover:bg-sky-500/35 border border-sky-400/45 text-xs font-bold text-sky-200 inline-flex items-center justify-center gap-1.5 shrink-0 transition-colors disabled:opacity-50"
                  >
                    <Radio className={`w-3.5 h-3.5 ${verifyingLive ? 'animate-pulse' : ''}`} />
                    <span>{verifyingLive ? 'Verifying...' : 'Verify Live Stream'}</span>
                  </button>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                  <div className="flex items-center gap-2">
                    {channelForm.liveVerified ? (
                      <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-emerald-500/20 border border-emerald-400/45 text-emerald-300 font-bold">
                        <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                        <span>Live Verified</span>
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-white/5 border border-white/10 text-[#B8B4BC] font-semibold">
                        <span>Not Verified Live</span>
                      </span>
                    )}
                    {channelForm.liveCheckNote && (
                      <span className="text-[#B8B4BC]">{channelForm.liveCheckNote}</span>
                    )}
                  </div>
                  <span className="text-[10px] text-[#B8B4BC]/70">
                    The public &quot;Live&quot; badge appears only when a stream is verified active.
                  </span>
                </div>
              </div>

              <div className="flex flex-col gap-1.5">
                <label className="text-xs font-bold text-white uppercase tracking-wider">
                  Description *
                </label>
                <textarea
                  rows={2}
                  required
                  value={channelForm.description}
                  onChange={(e) =>
                    setChannelForm((prev) =>
                      prev ? { ...prev, description: e.target.value } : null
                    )
                  }
                  placeholder="Short description of the TV channel's programming..."
                  className="px-3.5 py-2.5 rounded-xl bg-[#09090D] border border-white/15 text-sm text-white focus:outline-none focus:border-sky-400 resize-y"
                />
              </div>

              <ImageUploadField
                label="Channel Logo / Poster (Cloudinary)"
                folder="posters"
                contentId={channelForm.id}
                value={channelForm.logoUrl}
                publicId={channelForm.logoPublicId}
                onChange={(url) =>
                  setChannelForm((prev) => (prev ? { ...prev, logoUrl: url } : null))
                }
                onPublicIdChange={(pid) =>
                  setChannelForm((prev) => (prev ? { ...prev, logoPublicId: pid } : null))
                }
                aspect="backdrop"
                onUploadStateChange={setLogoUploadState}
              />
            </div>

            {/* Right Live Liquid Glass Preview */}
            <div className="xl:col-span-4 flex flex-col gap-3">
              <div className="text-xs font-bold uppercase tracking-wider text-sky-300">
                Live Card Preview
              </div>
              <div className="p-4 rounded-2xl bg-[#040B1A] border border-sky-400/25">
                {previewChannelDraft && (
                  <TvChannelCard
                    channel={previewChannelDraft}
                    country={countriesById[channelForm.countryId] || null}
                    isPreview
                  />
                )}
              </div>
              <p className="text-[11px] text-[#B8B4BC] leading-relaxed">
                Preview matches the exact Liquid Glass card layout displayed to visitors on the World Cinema Country TV directory.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-4 pt-3 border-t border-white/10">
            <label className="inline-flex items-center gap-2.5 text-xs font-semibold text-white cursor-pointer">
              <input
                type="checkbox"
                checked={channelForm.enabled}
                onChange={(e) =>
                  setChannelForm((prev) =>
                    prev ? { ...prev, enabled: e.target.checked } : null
                  )
                }
                className="w-4 h-4 accent-sky-500 rounded"
              />
              <span>Visible to public visitors (Enabled)</span>
            </label>

            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={() => setChannelForm(null)}
                className="min-h-[42px] px-4 py-2 rounded-xl bg-white/5 hover:bg-white/10 text-xs font-semibold text-white border border-white/10"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving || logoUploadState.uploading}
                className="min-h-[42px] px-5 py-2 rounded-xl cine-btn-primary text-xs font-bold text-white disabled:opacity-50"
              >
                {saving ? 'Saving...' : channelForm.isNew ? 'Create Channel' : 'Save Changes'}
              </button>
            </div>
          </div>
        </form>
      )}

      {/* WORKSPACE TABLES / CARDS */}
      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {Array.from({ length: 4 }).map((_, idx) => (
            <div
              key={idx}
              className="h-28 rounded-2xl bg-[#141017] border border-white/10 animate-pulse"
            />
          ))}
        </div>
      ) : subTab === 'countries' ? (
        filteredCountries.length === 0 ? (
          <div className="p-10 rounded-3xl bg-[#141017] border border-white/10 text-center flex flex-col items-center gap-3">
            <Globe className="w-10 h-10 text-sky-400" />
            <h3 className="text-lg font-bold text-white">No Countries Configured Yet</h3>
            <p className="text-xs text-[#B8B4BC] max-w-md">
              Add your first country container (such as Pakistan, India, USA, UK, Turkey, South Korea, or Japan) so you can organize TV channels under it.
            </p>
            <button
              type="button"
              onClick={openCreateCountry}
              className="mt-1 px-5 py-2.5 rounded-xl cine-btn-primary text-white text-xs font-bold inline-flex items-center gap-1.5"
            >
              <Plus className="w-4 h-4" />
              <span>Add First Country</span>
            </button>
          </div>
        ) : (
          <div className="flex flex-col gap-3">
            {filteredCountries.map((country) => {
              const globalIdx = countries.findIndex((c) => c.id === country.id);
              const count = channelCountsByCountry[country.id] || 0;
              return (
                <div
                  key={country.id}
                  className="p-4 rounded-2xl bg-[#141017] border border-white/10 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                >
                  <div className="flex items-center gap-3.5 min-w-0">
                    {country.flagUrl ? (
                      <img
                        src={country.flagUrl}
                        alt={country.name}
                        className="w-11 h-8 rounded-lg object-cover border border-white/15 shrink-0"
                      />
                    ) : country.countryCode ? (
                      <CountryFlag
                        code={country.countryCode}
                        name={country.name}
                        className="w-11 h-8 rounded-lg overflow-hidden border border-white/15 shrink-0"
                      />
                    ) : (
                      <div className="w-11 h-8 rounded-lg bg-sky-500/15 border border-sky-400/30 flex items-center justify-center shrink-0">
                        <Globe className="w-4 h-4 text-sky-300" />
                      </div>
                    )}

                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-sm font-bold text-white truncate">
                          {country.name}
                        </span>
                        <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-white/5 border border-white/10 text-[#B8B4BC]">
                          /{country.slug}
                        </span>
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-sky-500/15 border border-sky-400/30 text-sky-300 tabular-nums">
                          {count} {count === 1 ? 'Channel' : 'Channels'}
                        </span>
                        {!country.enabled && (
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-500/20 border border-amber-400/35 text-amber-300">
                            Disabled
                          </span>
                        )}
                      </div>
                      {country.subtitle && (
                        <p className="text-xs text-[#B8B4BC] truncate mt-0.5">
                          {country.subtitle}
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 flex-wrap shrink-0">
                    <button
                      type="button"
                      onClick={() => void handleMoveCountry(globalIdx, -1)}
                      disabled={globalIdx <= 0 || Boolean(searchQuery)}
                      title="Move up"
                      className="p-2 rounded-xl bg-white/5 hover:bg-white/10 text-[#B8B4BC] hover:text-white disabled:opacity-30"
                    >
                      <ArrowUp className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleMoveCountry(globalIdx, 1)}
                      disabled={globalIdx >= countries.length - 1 || Boolean(searchQuery)}
                      title="Move down"
                      className="p-2 rounded-xl bg-white/5 hover:bg-white/10 text-[#B8B4BC] hover:text-white disabled:opacity-30"
                    >
                      <ArrowDown className="w-3.5 h-3.5" />
                    </button>

                    <button
                      type="button"
                      onClick={() => openCreateChannel(country.id)}
                      className="px-3 py-2 rounded-xl bg-sky-500/15 hover:bg-sky-500/30 border border-sky-400/35 text-sky-200 text-xs font-semibold inline-flex items-center gap-1"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Add Channel</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => void handleToggleCountryEnabled(country)}
                      title={country.enabled ? 'Disable country' : 'Enable country'}
                      className="p-2 rounded-xl bg-white/5 hover:bg-white/10 text-[#B8B4BC] hover:text-white border border-white/10"
                    >
                      {country.enabled ? (
                        <Eye className="w-3.5 h-3.5 text-emerald-400" />
                      ) : (
                        <EyeOff className="w-3.5 h-3.5 text-amber-400" />
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={() => openEditCountry(country)}
                      title="Edit country"
                      className="p-2 rounded-xl bg-white/5 hover:bg-white/10 text-[#B8B4BC] hover:text-white border border-white/10"
                    >
                      <Edit2 className="w-3.5 h-3.5" />
                    </button>

                    <button
                      type="button"
                      onClick={() => setConfirmDeleteCountry(country)}
                      title="Delete country"
                      className="p-2 rounded-xl bg-white/5 hover:bg-red-600/20 text-[#B8B4BC] hover:text-red-300 border border-white/10"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )
      ) : countries.length === 0 ? (
        <div className="p-10 rounded-3xl bg-[#141017] border border-white/10 text-center flex flex-col items-center gap-3">
          <Globe className="w-10 h-10 text-sky-400" />
          <h3 className="text-lg font-bold text-white">Create a Country Container First</h3>
          <p className="text-xs text-[#B8B4BC] max-w-md">
            Each TV channel belongs to a Country container. Add your first country to begin populating your Country TV Channels directory.
          </p>
          <button
            type="button"
            onClick={openCreateCountry}
            className="mt-1 px-5 py-2.5 rounded-xl cine-btn-primary text-white text-xs font-bold inline-flex items-center gap-1.5"
          >
            <Plus className="w-4 h-4" />
            <span>Add First Country</span>
          </button>
        </div>
      ) : filteredChannels.length === 0 ? (
        <div className="p-10 rounded-3xl bg-[#141017] border border-white/10 text-center flex flex-col items-center gap-3">
          <Tv className="w-10 h-10 text-sky-400" />
          <h3 className="text-lg font-bold text-white">No TV Channels Match Filter</h3>
          <p className="text-xs text-[#B8B4BC] max-w-md">
            {searchQuery || countryFilterId !== 'ALL'
              ? 'No channels matched your active filter or search query.'
              : 'Add official TV channels with Cloudinary logos, YouTube channel URLs, and optional live streams.'}
          </p>
          <button
            type="button"
            onClick={() => openCreateChannel()}
            className="mt-1 px-5 py-2.5 rounded-xl cine-btn-primary text-white text-xs font-bold inline-flex items-center gap-1.5"
          >
            <Plus className="w-4 h-4" />
            <span>Add TV Channel</span>
          </button>
        </div>
      ) : (
        <div className="flex flex-col gap-3">
          {filteredChannels.map((channel) => {
            const parentCountry = countriesById[channel.countryId];
            const siblings = channels
              .filter((c) => c.countryId === channel.countryId)
              .sort((a, b) => a.order - b.order || a.name.localeCompare(b.name));
            const siblingIdx = siblings.findIndex((c) => c.id === channel.id);

            return (
              <div
                key={channel.id}
                className="p-4 rounded-2xl bg-[#141017] border border-white/10 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
              >
                <div className="flex items-center gap-3.5 min-w-0">
                  <div className="w-14 h-14 rounded-xl bg-[#09090D] border border-white/15 p-1.5 flex items-center justify-center shrink-0">
                    {channel.logoUrl ? (
                      <img
                        src={channel.logoUrl}
                        alt={channel.name}
                        className="w-full h-full object-contain"
                      />
                    ) : (
                      <Tv className="w-5 h-5 text-sky-300" />
                    )}
                  </div>

                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-sm font-bold text-white truncate">
                        {channel.name}
                      </span>
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-sky-500/15 border border-sky-400/30 text-sky-300">
                        {parentCountry?.name || channel.countryId}
                      </span>
                      {channel.category && (
                        <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-white/5 border border-white/10 text-[#B8B4BC]">
                          {channel.category}
                        </span>
                      )}
                      {channel.liveVerified && (
                        <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-500/20 border border-emerald-400/45 text-emerald-300">
                          <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                          <span>Live Verified</span>
                        </span>
                      )}
                      {!channel.enabled && (
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-500/20 border border-amber-400/35 text-amber-300">
                          Disabled
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-[#B8B4BC] truncate mt-0.5">
                      {channel.description}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 flex-wrap shrink-0">
                  <button
                    type="button"
                    onClick={() => void handleMoveChannelWithinCountry(channel, -1)}
                    disabled={siblingIdx <= 0}
                    title="Move up within country"
                    className="p-2 rounded-xl bg-white/5 hover:bg-white/10 text-[#B8B4BC] hover:text-white disabled:opacity-30"
                  >
                    <ArrowUp className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleMoveChannelWithinCountry(channel, 1)}
                    disabled={siblingIdx >= siblings.length - 1}
                    title="Move down within country"
                    className="p-2 rounded-xl bg-white/5 hover:bg-white/10 text-[#B8B4BC] hover:text-white disabled:opacity-30"
                  >
                    <ArrowDown className="w-3.5 h-3.5" />
                  </button>

                  <button
                    type="button"
                    onClick={() => void handleToggleChannelEnabled(channel)}
                    title={channel.enabled ? 'Disable channel' : 'Enable channel'}
                    className="p-2 rounded-xl bg-white/5 hover:bg-white/10 text-[#B8B4BC] hover:text-white border border-white/10"
                  >
                    {channel.enabled ? (
                      <Eye className="w-3.5 h-3.5 text-emerald-400" />
                    ) : (
                      <EyeOff className="w-3.5 h-3.5 text-amber-400" />
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => openEditChannel(channel)}
                    title="Edit channel"
                    className="p-2 rounded-xl bg-white/5 hover:bg-white/10 text-[#B8B4BC] hover:text-white border border-white/10"
                  >
                    <Edit2 className="w-3.5 h-3.5" />
                  </button>

                  <button
                    type="button"
                    onClick={() => setConfirmDeleteChannel(channel)}
                    title="Delete channel"
                    className="p-2 rounded-xl bg-white/5 hover:bg-red-600/20 text-[#B8B4BC] hover:text-red-300 border border-white/10"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Delete Country Confirmation Modal */}
      {confirmDeleteCountry && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="max-w-md w-full rounded-2xl bg-[#141017] border border-red-500/35 p-6 flex flex-col gap-4 shadow-2xl">
            <h3 className="text-lg font-extrabold text-white">Delete Country?</h3>
            <p className="text-xs text-[#B8B4BC] leading-relaxed">
              Deleting <strong className="text-white">{confirmDeleteCountry.name}</strong> will permanently remove this country container
              {(channelCountsByCountry[confirmDeleteCountry.id] || 0) > 0
                ? ` and its ${channelCountsByCountry[confirmDeleteCountry.id]} linked TV channel(s).`
                : '.'}
            </p>
            <div className="flex items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setConfirmDeleteCountry(null)}
                className="min-h-[40px] px-4 py-2 rounded-xl bg-white/5 hover:bg-white/10 text-xs font-semibold text-white border border-white/10"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={() => void handleConfirmDeleteCountry()}
                className="min-h-[40px] px-4 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-xs font-bold text-white disabled:opacity-50"
              >
                {saving ? 'Deleting...' : 'Delete Country'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete Channel Confirmation Modal */}
      {confirmDeleteChannel && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="max-w-md w-full rounded-2xl bg-[#141017] border border-red-500/35 p-6 flex flex-col gap-4 shadow-2xl">
            <h3 className="text-lg font-extrabold text-white">Delete TV Channel?</h3>
            <p className="text-xs text-[#B8B4BC] leading-relaxed">
              Are you sure you want to remove <strong className="text-white">{confirmDeleteChannel.name}</strong> from the Country TV directory?
            </p>
            <div className="flex items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setConfirmDeleteChannel(null)}
                className="min-h-[40px] px-4 py-2 rounded-xl bg-white/5 hover:bg-white/10 text-xs font-semibold text-white border border-white/10"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={() => void handleConfirmDeleteChannel()}
                className="min-h-[40px] px-4 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-xs font-bold text-white disabled:opacity-50"
              >
                {saving ? 'Deleting...' : 'Delete Channel'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
