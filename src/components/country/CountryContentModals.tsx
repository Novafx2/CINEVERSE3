import React, { useEffect, useState } from 'react';
import {
  X, AlertTriangle, Trash2, CheckCircle2, Play, Plus, RefreshCw,
  ExternalLink, Globe, Rss, Youtube, Sparkles, Hash, ArrowUpRight,
  TrendingUp, TrendingDown, Minus
} from 'lucide-react';
import { CountryContentItem, CountryFeedSource, CountryTopicItem, CountryCategory } from '../../types/countryContent';
import { CountryDefinition } from '../../types/country';
import { CountryFlag } from '../CountryFlag';
import { ImageUploadField, ImageUploadState } from '../admin/ImageUploadField';

// ==========================================
// 1. ADD / EDIT CONTENT MODAL
// ==========================================
interface AddEditItemModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSave: (item: CountryContentItem) => Promise<void>;
  country: CountryDefinition;
  initialItem?: CountryContentItem | null;
}

export const AddEditItemModal: React.FC<AddEditItemModalProps> = ({
  isOpen,
  onClose,
  onSave,
  country,
  initialItem
}) => {
  const isEdit = Boolean(initialItem);
  const [category, setCategory] = useState<CountryCategory>(initialItem?.category || 'drama');
  const [title, setTitle] = useState(initialItem?.title || '');
  const [originalTitle, setOriginalTitle] = useState(initialItem?.originalTitle || '');
  const [description, setDescription] = useState(initialItem?.description || '');
  const [thumbnailUrl, setThumbnailUrl] = useState(initialItem?.thumbnailUrl || '');
  const [thumbnailPublicId, setThumbnailPublicId] = useState<string | undefined>(
    initialItem?.thumbnailPublicId
  );
  const [imageUploadState, setImageUploadState] = useState<ImageUploadState>({
    uploading: false,
    error: null
  });
  const [streamUrl, setStreamUrl] = useState(initialItem?.streamUrl || '');
  const [sourceUrl, setSourceUrl] = useState(initialItem?.sourceUrl || '');
  const [sourceName, setSourceName] = useState(initialItem?.sourceName || '');
  const [rating, setRating] = useState<string>(initialItem?.rating ? String(initialItem.rating) : '8.8');
  const [episodeNumber, setEpisodeNumber] = useState<string>(initialItem?.episodeNumber ? String(initialItem.episodeNumber) : '1');
  const [seasonNumber, setSeasonNumber] = useState<string>(initialItem?.seasonNumber ? String(initialItem.seasonNumber) : '1');
  const [seriesTitle, setSeriesTitle] = useState(initialItem?.seriesTitle || '');
  const [duration, setDuration] = useState(initialItem?.duration || '45m');
  const [tagsInput, setTagsInput] = useState(initialItem?.tags ? initialItem.tags.join(', ') : 'Drama, Popular');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setCategory(initialItem?.category || 'drama');
    setTitle(initialItem?.title || '');
    setOriginalTitle(initialItem?.originalTitle || '');
    setDescription(initialItem?.description || '');
    setThumbnailUrl(initialItem?.thumbnailUrl || '');
    setThumbnailPublicId(initialItem?.thumbnailPublicId);
    setImageUploadState({ uploading: false, error: null });
    setStreamUrl(initialItem?.streamUrl || '');
    setSourceUrl(initialItem?.sourceUrl || '');
    setSourceName(initialItem?.sourceName || '');
    setRating(initialItem?.rating ? String(initialItem.rating) : '8.8');
    setEpisodeNumber(initialItem?.episodeNumber ? String(initialItem.episodeNumber) : '1');
    setSeasonNumber(initialItem?.seasonNumber ? String(initialItem.seasonNumber) : '1');
    setSeriesTitle(initialItem?.seriesTitle || '');
    setDuration(initialItem?.duration || '45m');
    setTagsInput(initialItem?.tags ? initialItem.tags.join(', ') : 'Drama, Popular');
    setError(null);
  }, [isOpen, initialItem]);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (imageUploadState.uploading) {
      setError('Please wait for the poster upload to finish before saving.');
      return;
    }
    if (imageUploadState.error) {
      setError('Poster upload failed. Click Retry, Keep Previous Image, or Remove before saving.');
      return;
    }
    if (!title.trim()) {
      setError('Title is required.');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const now = new Date().toISOString();
      const tags = tagsInput
        .split(',')
        .map((t) => t.trim())
        .filter(Boolean);

      const resolvedThumbnailUrl =
        thumbnailUrl.trim() ||
        'https://images.unsplash.com/photo-1518709268805-4e9042af9f23?auto=format&fit=crop&w=800&q=80';

      const item: CountryContentItem = {
        id: initialItem?.id || `${country.code.toLowerCase()}-${category}-${Date.now()}`,
        countryCode: country.code.toUpperCase(),
        category,
        title: title.trim(),
        originalTitle: originalTitle.trim() || undefined,
        description: description.trim() || `Featured entertainment content from ${country.name}.`,
        thumbnailUrl: resolvedThumbnailUrl,
        thumbnailPublicId: thumbnailPublicId || '',
        streamUrl: streamUrl.trim() || undefined,
        sourceUrl: sourceUrl.trim() || undefined,
        sourceName: sourceName.trim() || `${country.name} Entertainment`,
        status: initialItem?.status || 'published',
        rating: rating ? parseFloat(rating) : undefined,
        episodeNumber: episodeNumber ? parseInt(episodeNumber, 10) : undefined,
        seasonNumber: seasonNumber ? parseInt(seasonNumber, 10) : undefined,
        seriesTitle: seriesTitle.trim() || undefined,
        duration: duration.trim() || undefined,
        tags: tags.length > 0 ? tags : undefined,
        publishedAt: initialItem?.publishedAt || now,
        createdAt: initialItem?.createdAt || now,
        updatedAt: now
      };

      await onSave(item);
      onClose();
    } catch (err: any) {
      setError(err?.message || 'Failed to save content item.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-black/80 backdrop-blur-md animate-fadeIn">
      <div
        className="relative w-full max-w-2xl max-h-[92vh] bg-[#141017] border border-white/10 rounded-3xl shadow-2xl flex flex-col overflow-hidden text-white"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="p-5 border-b border-white/10 flex items-center justify-between bg-[#191420]">
          <div className="flex items-center gap-3">
            <CountryFlag code={country.code} name={country.name} className="w-8 h-5 rounded-[3px] shadow ring-1 ring-white/20" />
            <div>
              <h2 className="text-base sm:text-lg font-bold text-white flex items-center gap-2">
                {isEdit ? 'Edit Country Content' : 'Add Content to ' + country.name}
              </h2>
              <p className="text-xs text-[#B8B4BC]">
                Tagged strictly to {country.name} ({country.code}) • Isolated from other country feeds
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="w-8 h-8 rounded-full bg-white/5 hover:bg-white/10 flex items-center justify-center text-[#B8B4BC] hover:text-white"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-5 space-y-4">
          {error && (
            <div className="p-3 rounded-xl bg-red-600/15 border border-red-500/30 text-red-300 text-xs">
              {error}
            </div>
          )}

          {/* Category Picker */}
          <div>
            <label className="block text-xs font-semibold text-white/80 mb-1.5">Content Category</label>
            <div className="grid grid-cols-3 sm:grid-cols-5 gap-2">
              {(
                [
                  { id: 'drama', label: 'Drama' },
                  { id: 'news', label: 'News' },
                  { id: 'live_news', label: 'Live Update' },
                  { id: 'playlist', label: 'Playlist' },
                  { id: 'episode', label: 'Episode' }
                ] as const
              ).map((cat) => (
                <button
                  type="button"
                  key={cat.id}
                  onClick={() => setCategory(cat.id)}
                  className={`py-2 px-2.5 rounded-xl text-xs font-semibold text-center transition-colors ${
                    category === cat.id
                      ? 'bg-[#E50935] text-white shadow'
                      : 'bg-white/5 text-[#B8B4BC] hover:text-white hover:bg-white/10'
                  }`}
                >
                  {cat.label}
                </button>
              ))}
            </div>
          </div>

          {/* Title & Native Title */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-white/80 mb-1">
                Title <span className="text-[#E50935]">*</span>
              </label>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Kabhi Main Kabhi Tum"
                className="w-full px-3.5 py-2.5 bg-black/40 border border-white/10 rounded-xl text-xs text-white placeholder-white/40 focus:outline-none focus:border-[#E50935]"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-white/80 mb-1">
                Original / Native Script Title
              </label>
              <input
                type="text"
                value={originalTitle}
                onChange={(e) => setOriginalTitle(e.target.value)}
                placeholder={`e.g. in ${country.primaryLanguage}`}
                className="w-full px-3.5 py-2.5 bg-black/40 border border-white/10 rounded-xl text-xs text-white placeholder-white/40 focus:outline-none focus:border-[#E50935]"
              />
            </div>
          </div>

          {/* Description */}
          <div>
            <label className="block text-xs font-semibold text-white/80 mb-1">Synopsis / Content Description</label>
            <textarea
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Provide a detailed, engaging description..."
              className="w-full px-3.5 py-2.5 bg-black/40 border border-white/10 rounded-xl text-xs text-white placeholder-white/40 focus:outline-none focus:border-[#E50935]"
            />
          </div>

          {/* Cloudinary Poster / Thumbnail Upload */}
          <ImageUploadField
            label="Poster / Thumbnail Image (Cloudinary)"
            folder="posters"
            contentId={initialItem?.id || `${country.code.toLowerCase()}-${category}`}
            value={thumbnailUrl}
            publicId={thumbnailPublicId}
            onChange={(url) => setThumbnailUrl(url)}
            onPublicIdChange={(pubId) => setThumbnailPublicId(pubId)}
            onUploadStateChange={setImageUploadState}
            aspect={category === 'drama' ? 'poster' : 'backdrop'}
          />

          {/* Stream / Playback Link & Source URL */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-white/80 mb-1">
                Stream / Play URL (YouTube, HLS, or Video Link)
              </label>
              <input
                type="text"
                value={streamUrl}
                onChange={(e) => setStreamUrl(e.target.value)}
                placeholder="https://youtube.com/watch?v=... or https://...m3u8"
                className="w-full px-3.5 py-2.5 bg-black/40 border border-white/10 rounded-xl text-xs text-white placeholder-white/40 focus:outline-none focus:border-[#E50935]"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-white/80 mb-1">
                Source Provider / Network Name
              </label>
              <input
                type="text"
                value={sourceName}
                onChange={(e) => setSourceName(e.target.value)}
                placeholder="e.g. ARY Digital, Dawn Images, tvN"
                className="w-full px-3.5 py-2.5 bg-black/40 border border-white/10 rounded-xl text-xs text-white placeholder-white/40 focus:outline-none focus:border-[#E50935]"
              />
            </div>
          </div>

          {/* Episode Specific Fields (if episode or drama) */}
          {(category === 'episode' || category === 'drama') && (
            <div className="grid grid-cols-3 gap-3 p-3 bg-black/30 rounded-2xl border border-white/5">
              <div>
                <label className="block text-[11px] font-semibold text-white/70 mb-1">Rating</label>
                <input
                  type="number"
                  step="0.1"
                  min="1"
                  max="10"
                  value={rating}
                  onChange={(e) => setRating(e.target.value)}
                  className="w-full px-3 py-1.5 bg-black/50 border border-white/10 rounded-lg text-xs text-white"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-white/70 mb-1">Episode #</label>
                <input
                  type="number"
                  value={episodeNumber}
                  onChange={(e) => setEpisodeNumber(e.target.value)}
                  className="w-full px-3 py-1.5 bg-black/50 border border-white/10 rounded-lg text-xs text-white"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-white/70 mb-1">Duration</label>
                <input
                  type="text"
                  value={duration}
                  onChange={(e) => setDuration(e.target.value)}
                  placeholder="e.g. 48m"
                  className="w-full px-3 py-1.5 bg-black/50 border border-white/10 rounded-lg text-xs text-white"
                />
              </div>
            </div>
          )}

          {/* Tags */}
          <div>
            <label className="block text-xs font-semibold text-white/80 mb-1">Tags (comma-separated)</label>
            <input
              type="text"
              value={tagsInput}
              onChange={(e) => setTagsInput(e.target.value)}
              placeholder="Romance, Blockbuster, Superhit"
              className="w-full px-3.5 py-2.5 bg-black/40 border border-white/10 rounded-xl text-xs text-white placeholder-white/40 focus:outline-none focus:border-[#E50935]"
            />
          </div>

          {/* Footer buttons */}
          <div className="pt-3 border-t border-white/10 flex items-center justify-end gap-3">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl bg-white/5 hover:bg-white/10 text-xs font-semibold text-[#B8B4BC] hover:text-white transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving || imageUploadState.uploading}
              className="px-5 py-2 rounded-xl cine-btn-primary text-white text-xs font-bold transition-all disabled:opacity-50"
            >
              {imageUploadState.uploading
                ? 'Waiting for Upload...'
                : saving
                  ? 'Saving Record...'
                  : isEdit
                    ? 'Save Changes'
                    : 'Publish to ' + country.name}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

// ==========================================
// 2. DELETE CONFIRMATION DIALOG
// ==========================================
interface DeleteConfirmModalProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirm: () => Promise<void>;
  item: CountryContentItem | null;
  countryName: string;
}

export const DeleteConfirmModal: React.FC<DeleteConfirmModalProps> = ({
  isOpen,
  onClose,
  onConfirm,
  item,
  countryName
}) => {
  const [deleting, setDeleting] = useState(false);

  if (!isOpen || !item) return null;

  const handleDelete = async () => {
    setDeleting(true);
    try {
      await onConfirm();
      onClose();
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-md animate-fadeIn">
      <div
        className="w-full max-w-md bg-[#141017] border border-red-500/30 rounded-3xl p-6 shadow-2xl flex flex-col gap-4 text-white"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="w-12 h-12 rounded-2xl bg-red-600/15 text-red-500 flex items-center justify-center shrink-0">
          <Trash2 className="w-6 h-6" />
        </div>

        <div>
          <h3 className="text-lg font-bold text-white">Delete Content Record?</h3>
          <p className="text-xs text-[#B8B4BC] mt-1 leading-relaxed">
            You are about to delete this item from the <strong>{countryName}</strong> entertainment catalogue.
          </p>
        </div>

        {/* Selected Movie Preview Card */}
        <div className="flex items-center gap-3 p-3 bg-black/50 border border-white/10 rounded-2xl">
          <img
            src={item.thumbnailUrl}
            alt={item.title}
            className="w-14 h-20 object-cover rounded-xl shrink-0 border border-white/10"
          />
          <div className="min-w-0">
            <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-[#E50935]/20 text-[#E50935] uppercase">
              {item.category.replace('_', ' ')}
            </span>
            <h4 className="text-sm font-bold text-white truncate mt-1">{item.title}</h4>
            {item.originalTitle && <p className="text-xs text-[#B8B4BC] truncate">{item.originalTitle}</p>}
            <p className="text-[11px] text-white/50 mt-1">Country: {item.countryCode}</p>
          </div>
        </div>

        <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/20 text-[11px] text-amber-200/90 flex items-start gap-2">
          <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
          <span>
            This action deletes <strong>ONLY</strong> this specific record from Firestore. All other records, watch links, and media files remain strictly protected.
          </span>
        </div>

        <div className="flex items-center justify-end gap-3 pt-2">
          <button
            onClick={onClose}
            className="px-4 py-2.5 rounded-xl bg-white/5 hover:bg-white/10 text-xs font-semibold text-[#B8B4BC] hover:text-white transition-colors"
          >
            Cancel
          </button>
          <button
            onClick={handleDelete}
            disabled={deleting}
            className="px-5 py-2.5 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-bold transition-colors disabled:opacity-50"
          >
            {deleting ? 'Deleting...' : 'Confirm Delete'}
          </button>
        </div>
      </div>
    </div>
  );
};

// ==========================================
// 3. MANAGE SOURCES & RSS FEEDS MODAL
// ==========================================
interface ManageSourcesModalProps {
  isOpen: boolean;
  onClose: () => void;
  country: CountryDefinition;
  sources: CountryFeedSource[];
  onSaveSource: (source: CountryFeedSource) => Promise<void>;
  onDeleteSource: (id: string) => Promise<void>;
  onTriggerSync: () => Promise<void>;
}

export const ManageSourcesModal: React.FC<ManageSourcesModalProps> = ({
  isOpen,
  onClose,
  country,
  sources,
  onSaveSource,
  onDeleteSource,
  onTriggerSync
}) => {
  const [isAdding, setIsAdding] = useState(false);
  const [name, setName] = useState('');
  const [type, setType] = useState<'rss' | 'youtube_playlist' | 'api'>('rss');
  const [feedUrl, setFeedUrl] = useState('');
  const [autoApprove, setAutoApprove] = useState(false);
  const [refreshInterval, setRefreshInterval] = useState('60');
  const [syncing, setSyncing] = useState(false);
  const [syncMessage, setSyncMessage] = useState<string | null>(null);

  if (!isOpen) return null;

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !feedUrl.trim()) return;

    const source: CountryFeedSource = {
      id: `${country.code.toLowerCase()}-feed-${Date.now()}`,
      countryCode: country.code.toUpperCase(),
      name: name.trim(),
      type,
      feedUrl: feedUrl.trim(),
      category: 'news',
      enabled: true,
      autoApprove,
      refreshIntervalMinutes: parseInt(refreshInterval, 10) || 60,
      createdAt: new Date().toISOString()
    };

    await onSaveSource(source);
    setName('');
    setFeedUrl('');
    setIsAdding(false);
  };

  const handleSyncNow = async () => {
    setSyncing(true);
    setSyncMessage(null);
    try {
      await onTriggerSync();
      setSyncMessage('Source synchronization completed successfully.');
    } finally {
      setSyncing(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-black/85 backdrop-blur-md animate-fadeIn">
      <div
        className="relative w-full max-w-2xl max-h-[90vh] bg-[#141017] border border-white/10 rounded-3xl shadow-2xl flex flex-col overflow-hidden text-white"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="p-5 border-b border-white/10 flex items-center justify-between bg-[#191420]">
          <div className="flex items-center gap-3">
            <Rss className="w-5 h-5 text-[#E50935]" />
            <div>
              <h2 className="text-base sm:text-lg font-bold text-white">
                Manage RSS Feeds &amp; APIs — {country.name}
              </h2>
              <p className="text-xs text-[#B8B4BC]">
                Configure automatic ingestion for {country.name} entertainment news and video playlists
              </p>
            </div>
          </div>
          <button onClick={onClose} className="w-8 h-8 rounded-full bg-white/5 hover:bg-white/10 flex items-center justify-center">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {syncMessage && (
            <div className="p-3 rounded-xl bg-emerald-600/15 border border-emerald-500/30 text-emerald-300 text-xs flex items-center justify-between">
              <span>{syncMessage}</span>
              <button onClick={() => setSyncMessage(null)}>✕</button>
            </div>
          )}

          {/* Quick Sync Toolbar */}
          <div className="flex items-center justify-between p-3.5 bg-black/40 border border-white/10 rounded-2xl">
            <div>
              <span className="text-xs font-bold text-white block">Automated Sync Engine</span>
              <span className="text-[11px] text-[#B8B4BC]">
                {sources.filter((s) => s.enabled).length} active sources configured
              </span>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleSyncNow}
                disabled={syncing}
                className="px-3.5 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold flex items-center gap-1.5 transition-colors disabled:opacity-50"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${syncing ? 'animate-spin' : ''}`} />
                <span>{syncing ? 'Syncing...' : 'Sync Now'}</span>
              </button>
              <button
                type="button"
                onClick={() => setIsAdding(!isAdding)}
                className="px-3.5 py-1.5 rounded-xl cine-btn-primary text-white text-xs font-bold flex items-center gap-1.5"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add Source</span>
              </button>
            </div>
          </div>

          {/* Add New Source Form */}
          {isAdding && (
            <form onSubmit={handleAdd} className="p-4 bg-black/60 border border-white/15 rounded-2xl space-y-3">
              <h4 className="text-xs font-bold text-white flex items-center gap-2">
                <span>➕</span>
                <span>Configure New Ingestion Source</span>
              </h4>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold text-white/70 mb-1">Source Name</label>
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="e.g. Dawn Images Entertainment Feed"
                    className="w-full px-3 py-1.5 bg-black/50 border border-white/10 rounded-lg text-xs text-white"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-white/70 mb-1">Feed Type</label>
                  <select
                    value={type}
                    onChange={(e) => setType(e.target.value as any)}
                    className="w-full px-3 py-1.5 bg-black/50 border border-white/10 rounded-lg text-xs text-white"
                  >
                    <option value="rss">RSS / Atom News Feed</option>
                    <option value="youtube_playlist">YouTube Channel / Playlist</option>
                    <option value="api">Open Entertainment JSON API</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-white/70 mb-1">Feed / Endpoint URL</label>
                <input
                  type="url"
                  required
                  value={feedUrl}
                  onChange={(e) => setFeedUrl(e.target.value)}
                  placeholder="https://images.dawn.com/feed or https://..."
                  className="w-full px-3 py-1.5 bg-black/50 border border-white/10 rounded-lg text-xs text-white"
                />
              </div>

              <div className="flex items-center justify-between pt-1">
                <label className="flex items-center gap-2 text-xs text-white/80 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={autoApprove}
                    onChange={(e) => setAutoApprove(e.target.checked)}
                    className="rounded bg-black/50 border-white/20 text-[#E50935] focus:ring-0"
                  />
                  <span>Auto-approve items (publish directly to {country.name})</span>
                </label>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setIsAdding(false)}
                    className="px-3 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 text-xs text-[#B8B4BC]"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="px-4 py-1.5 rounded-lg cine-btn-primary text-white text-xs font-bold"
                  >
                    Save Source
                  </button>
                </div>
              </div>
            </form>
          )}

          {/* Configured Sources List */}
          <div className="space-y-2">
            {sources.map((s) => (
              <div
                key={s.id}
                className="p-3.5 rounded-xl bg-black/40 border border-white/5 hover:border-white/15 flex items-center justify-between gap-3 transition-colors"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span className="w-8 h-8 rounded-lg bg-white/5 flex items-center justify-center shrink-0">
                    {s.type === 'youtube_playlist' ? (
                      <Youtube className="w-4 h-4 text-red-500" />
                    ) : (
                      <Rss className="w-4 h-4 text-orange-400" />
                    )}
                  </span>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-bold text-white truncate">{s.name}</span>
                      <span className="text-[10px] px-1.5 py-0.2 rounded bg-white/10 text-white/70 uppercase">
                        {s.type}
                      </span>
                      {s.autoApprove && (
                        <span className="text-[10px] px-1.5 py-0.2 rounded bg-emerald-600/20 text-emerald-400">
                          Auto-Publish
                        </span>
                      )}
                    </div>
                    <span className="text-[11px] text-[#B8B4BC] truncate block">{s.feedUrl}</span>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    onClick={() => onSaveSource({ ...s, enabled: !s.enabled })}
                    className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition-colors ${
                      s.enabled ? 'bg-emerald-600/20 text-emerald-400' : 'bg-white/5 text-white/40'
                    }`}
                  >
                    {s.enabled ? 'Enabled' : 'Disabled'}
                  </button>
                  <button
                    onClick={() => onDeleteSource(s.id)}
                    className="p-1.5 rounded-lg text-white/40 hover:text-red-400 hover:bg-white/5 transition-colors"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}

            {sources.length === 0 && (
              <div className="py-8 text-center text-[#B8B4BC] text-xs">
                No external RSS or YouTube feeds configured for {country.name} yet. Click "Add Source" above.
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

// ==========================================
// 4. MANAGE TRENDING TOPICS MODAL
// ==========================================
interface ManageTopicsModalProps {
  isOpen: boolean;
  onClose: () => void;
  country: CountryDefinition;
  topics: CountryTopicItem[];
  onSaveTopic: (topic: CountryTopicItem) => Promise<void>;
  onDeleteTopic: (id: string) => Promise<void>;
}

export const ManageTopicsModal: React.FC<ManageTopicsModalProps> = ({
  isOpen,
  onClose,
  country,
  topics,
  onSaveTopic,
  onDeleteTopic
}) => {
  const [topicName, setTopicName] = useState('');
  const [volume, setVolume] = useState('');
  const [category, setCategory] = useState('TV Dramas');
  const [trendDirection, setTrendDirection] = useState<'up' | 'stable' | 'down'>('up');

  if (!isOpen) return null;

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!topicName.trim()) return;

    const formatted = topicName.trim().startsWith('#') ? topicName.trim() : `#${topicName.trim()}`;
    const newTopic: CountryTopicItem = {
      id: `${country.code.toLowerCase()}-topic-${Date.now()}`,
      countryCode: country.code.toUpperCase(),
      topic: formatted,
      volume: volume.trim() || '120K posts',
      category: category.trim() || 'Entertainment',
      trendDirection,
      updatedAt: new Date().toISOString()
    };

    await onSaveTopic(newTopic);
    setTopicName('');
    setVolume('');
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-black/85 backdrop-blur-md animate-fadeIn">
      <div
        className="relative w-full max-w-lg max-h-[90vh] bg-[#141017] border border-white/10 rounded-3xl shadow-2xl flex flex-col overflow-hidden text-white"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="p-5 border-b border-white/10 flex items-center justify-between bg-[#191420]">
          <div className="flex items-center gap-3">
            <Hash className="w-5 h-5 text-[#E50935]" />
            <div>
              <h2 className="text-base font-bold text-white">Trending Topics — {country.name}</h2>
              <p className="text-xs text-[#B8B4BC]">Live hashtag rankings displayed on {country.name} dashboard</p>
            </div>
          </div>
          <button onClick={onClose} className="w-8 h-8 rounded-full bg-white/5 hover:bg-white/10 flex items-center justify-center">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {/* Add form */}
          <form onSubmit={handleAdd} className="p-3.5 bg-black/40 border border-white/10 rounded-2xl space-y-3">
            <div className="grid grid-cols-2 gap-2">
              <input
                type="text"
                required
                value={topicName}
                onChange={(e) => setTopicName(e.target.value)}
                placeholder="#KabhiMainKabhiTum"
                className="px-3 py-1.5 bg-black/50 border border-white/10 rounded-lg text-xs text-white placeholder-white/40"
              />
              <input
                type="text"
                value={volume}
                onChange={(e) => setVolume(e.target.value)}
                placeholder="Volume: 350K posts"
                className="px-3 py-1.5 bg-black/50 border border-white/10 rounded-lg text-xs text-white placeholder-white/40"
              />
            </div>
            <div className="flex items-center justify-between">
              <select
                value={trendDirection}
                onChange={(e) => setTrendDirection(e.target.value as any)}
                className="px-2.5 py-1.5 bg-black/50 border border-white/10 rounded-lg text-xs text-white"
              >
                <option value="up">Trending Up (▲)</option>
                <option value="stable">Stable (—)</option>
                <option value="down">Trending Down (▼)</option>
              </select>
              <button type="submit" className="px-4 py-1.5 rounded-lg cine-btn-primary text-white text-xs font-bold">
                Add Topic
              </button>
            </div>
          </form>

          {/* Topics list */}
          <div className="space-y-2">
            {topics.map((t) => (
              <div
                key={t.id}
                className="p-3 rounded-xl bg-black/40 border border-white/5 flex items-center justify-between"
              >
                <div className="flex items-center gap-2.5">
                  <span className="text-xs font-bold text-white">{t.topic}</span>
                  <span className="text-[10px] text-white/50">{t.volume}</span>
                  <span className="text-[10px] px-1.5 py-0.2 rounded bg-white/10 text-white/60">
                    {t.category}
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  {t.trendDirection === 'up' && <TrendingUp className="w-3.5 h-3.5 text-emerald-400" />}
                  {t.trendDirection === 'stable' && <Minus className="w-3.5 h-3.5 text-neutral-400" />}
                  {t.trendDirection === 'down' && <TrendingDown className="w-3.5 h-3.5 text-red-400" />}
                  <button
                    onClick={() => onDeleteTopic(t.id)}
                    className="p-1 rounded text-white/40 hover:text-red-400"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};

// ==========================================
// 5. EMBEDDED VIDEO / PLAYLIST PLAYER MODAL
// ==========================================
interface VideoPlayerModalProps {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  url?: string;
  countryName: string;
}

export const PlayCountryVideoModal: React.FC<VideoPlayerModalProps> = ({
  isOpen,
  onClose,
  title,
  url,
  countryName
}) => {
  if (!isOpen) return null;

  // Resolve embeddable YouTube URL if applicable
  const getEmbedUrl = (raw?: string) => {
    if (!raw) return 'https://www.youtube.com/embed/dQw4w9WgXcQ?autoplay=1';
    if (raw.includes('youtube.com/watch?v=')) {
      const vid = raw.split('watch?v=')[1]?.split('&')[0];
      return `https://www.youtube.com/embed/${vid}?autoplay=1`;
    }
    if (raw.includes('youtu.be/')) {
      const vid = raw.split('youtu.be/')[1]?.split('?')[0];
      return `https://www.youtube.com/embed/${vid}?autoplay=1`;
    }
    if (raw.includes('youtube.com/playlist?list=')) {
      const listId = raw.split('list=')[1]?.split('&')[0];
      return `https://www.youtube.com/embed/videoseries?list=${listId}&autoplay=1`;
    }
    return raw;
  };

  const embedUrl = getEmbedUrl(url);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-black/90 backdrop-blur-md animate-fadeIn">
      <div
        className="relative w-full max-w-4xl bg-[#141017] border border-white/15 rounded-3xl shadow-2xl flex flex-col overflow-hidden text-white"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="p-4 border-b border-white/10 flex items-center justify-between bg-[#191420]">
          <div className="min-w-0 pr-4">
            <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-[#E50935]/20 text-[#E50935] uppercase">
              {countryName} Entertainment Player
            </span>
            <h3 className="text-sm sm:text-base font-bold text-white truncate mt-0.5">{title}</h3>
          </div>
          <button onClick={onClose} className="w-8 h-8 rounded-full bg-white/5 hover:bg-white/10 flex items-center justify-center text-white">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="relative aspect-video w-full bg-black">
          <iframe
            src={embedUrl}
            title={title}
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
            allowFullScreen
            className="w-full h-full border-0"
          />
        </div>
      </div>
    </div>
  );
};
