import React, { useState, useEffect } from 'react';
import { Plus, Edit3, Trash2, Search, Eye, CheckCircle, Clock, ShieldAlert, Save, X, Play, Link as LinkIcon, Image as ImageIcon } from 'lucide-react';
import { AfterDarkItem } from '../../types/afterDark';
import { getAfterDarkItems, saveAfterDarkItem, deleteAfterDarkItem, convertFileHostUrl } from '../../services/afterDarkService';
import { useTheme } from '../../context/ThemeContext';
import { ImageUploadField } from './ImageUploadField';

export const AdminAfterDark: React.FC = () => {
  const [items, setItems] = useState<AfterDarkItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'published' | 'draft'>('all');
  const [editingItem, setEditingItem] = useState<Partial<AfterDarkItem> | null>(null);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [previewItem, setPreviewItem] = useState<AfterDarkItem | null>(null);

  // FileHost input & preview state for form
  const [fileHostInput, setFileHostInput] = useState('');
  const [convertedEmbedPreview, setConvertedEmbedPreview] = useState('');

  const { theme } = useTheme();
  const isLight = theme === 'light';

  const loadData = async () => {
    setLoading(true);
    try {
      const fetchedItems = await getAfterDarkItems(true);
      setItems(fetchedItems);
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleAddNew = () => {
    const defaultUrl = 'https://filehost.net/v/sample_video_01';
    const converted = convertFileHostUrl(defaultUrl);
    setFileHostInput(defaultUrl);
    setConvertedEmbedPreview(converted.embed);

    setEditingItem({
      id: 'ad-' + Date.now(),
      title: '',
      poster: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=1000&q=80',
      thumbnailUrl: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=1200&q=80',
      originalFileHostUrl: defaultUrl,
      convertedEmbedUrl: converted.embed,
      releaseYear: new Date().getFullYear(),
      genre: ['Drama', 'Romance'],
      country: 'France',
      language: 'French',
      rating: '18+',
      duration: '110 min',
      description: '',
      featured: false,
      status: 'published',
      createdAt: new Date().toISOString()
    });
    setIsModalOpen(true);
  };

  const handleEdit = (item: AfterDarkItem) => {
    const initialUrl = item.originalFileHostUrl || item.videoUrl || 'https://filehost.net/v/sample_video_01';
    const converted = convertFileHostUrl(initialUrl);
    setFileHostInput(initialUrl);
    setConvertedEmbedPreview(item.convertedEmbedUrl || converted.embed);
    setEditingItem({ ...item });
    setIsModalOpen(true);
  };

  const handleDelete = async (id: string) => {
    if (window.confirm('Are you sure you want to delete this After Dark item?')) {
      await deleteAfterDarkItem(id);
      loadData();
    }
  };

  const handleFileHostChange = (val: string) => {
    setFileHostInput(val);
    const result = convertFileHostUrl(val);
    setConvertedEmbedPreview(result.embed);
    if (editingItem) {
      setEditingItem({
        ...editingItem,
        originalFileHostUrl: result.original,
        convertedEmbedUrl: result.embed,
        videoUrl: result.embed // backwards compatibility
      });
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingItem || !editingItem.title || !fileHostInput) {
      alert('Please fill in Movie Title and FileHost Video URL.');
      return;
    }

    const conversion = convertFileHostUrl(fileHostInput);

    const itemToSave: AfterDarkItem = {
      id: editingItem.id || 'ad-' + Date.now(),
      title: editingItem.title || '',
      poster: editingItem.poster || '',
      thumbnailUrl: editingItem.thumbnailUrl || editingItem.poster || '',
      originalFileHostUrl: conversion.original,
      convertedEmbedUrl: conversion.embed,
      releaseYear: Number(editingItem.releaseYear) || 2026,
      genre: editingItem.genre || ['Drama'],
      country: editingItem.country || 'United States',
      language: editingItem.language || 'English',
      rating: editingItem.rating || '18+',
      duration: editingItem.duration || '100 min',
      description: editingItem.description || '',
      featured: Boolean(editingItem.featured),
      status: (editingItem.status as any) || 'published',
      createdAt: editingItem.createdAt || new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      videoSourceType: 'embed',
      videoUrl: conversion.embed
    };

    await saveAfterDarkItem(itemToSave);
    setIsModalOpen(false);
    setEditingItem(null);
    loadData();
  };

  const filteredItems = items.filter((item) => {
    const matchesSearch = item.title.toLowerCase().includes(searchTerm.toLowerCase()) ||
      item.country.toLowerCase().includes(searchTerm.toLowerCase());
    const matchesStatus = statusFilter === 'all' || item.status === statusFilter;
    return matchesSearch && matchesStatus;
  });

  return (
    <div className={`p-6 sm:p-8 rounded-3xl border ${isLight ? 'bg-white border-violet-100 text-[#111216]' : 'bg-[#0E0B14] border-white/10 text-white'}`}>
      {/* Header */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 mb-6">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="px-2.5 py-0.5 rounded-full bg-[#7C3AED]/20 text-[#A78BFA] text-xs font-bold flex items-center gap-1">
              <ShieldAlert className="w-3.5 h-3.5" />
              INDEPENDENT CMS
            </span>
            <span className="text-xs text-gray-400">Separate After Dark Management System</span>
          </div>
          <h2 className="text-2xl sm:text-3xl font-black tracking-tight">CINEVERSE AFTER DARK CMS</h2>
          <p className="text-sm text-gray-400 mt-1">Manage restricted 18+ cinema catalog with FileHost video embedding and 16:9 landscape thumbnails.</p>
        </div>

        <button
          type="button"
          onClick={handleAddNew}
          className="cine-btn-primary px-5 py-2.5 rounded-2xl text-white font-extrabold text-xs sm:text-sm tracking-wide flex items-center gap-2 shadow-[0_4px_20px_rgba(124,58,237,0.5)] transition-transform hover:scale-105 cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          ADD AFTER DARK MOVIE
        </button>
      </div>

      {/* Filter / Search Bar */}
      <div className="flex flex-col md:flex-row items-stretch md:items-center justify-between gap-4 mb-6">
        <div className="relative flex-1 max-w-md">
          <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Search After Dark library..."
            className={`w-full pl-11 pr-4 py-2.5 rounded-2xl text-sm font-medium border outline-none ${
              isLight ? 'bg-gray-50 border-violet-200 text-[#111216]' : 'bg-[#151120] border-white/10 text-white'
            }`}
          />
        </div>

        <div className="flex items-center gap-2">
          {(['all', 'published', 'draft'] as const).map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setStatusFilter(st)}
              className={`px-4 py-2 rounded-xl text-xs font-bold capitalize transition-all cursor-pointer ${
                statusFilter === st
                  ? 'bg-[#7C3AED] text-white shadow-[0_0_12px_rgba(124,58,237,0.6)]'
                  : isLight
                    ? 'bg-gray-100 text-gray-600 hover:bg-gray-200'
                    : 'bg-white/5 text-gray-300 hover:bg-white/10'
              }`}
            >
              {st}
            </button>
          ))}
        </div>
      </div>

      {/* Table / List */}
      {loading ? (
        <div className="py-16 text-center text-gray-400">Loading After Dark catalogue...</div>
      ) : filteredItems.length === 0 ? (
        <div className="py-16 text-center text-gray-400">No After Dark items found. Click &quot;Add After Dark Movie&quot; to create one.</div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className={`border-b text-xs uppercase tracking-wider ${isLight ? 'border-violet-100 text-gray-500' : 'border-white/10 text-gray-400'}`}>
                <th className="py-3 px-4">Movie &amp; Thumb</th>
                <th className="py-3 px-4">Title</th>
                <th className="py-3 px-4">FileHost URL</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5 text-sm">
              {filteredItems.map((item) => (
                <tr key={item.id} className={`group transition-colors ${isLight ? 'hover:bg-violet-50/50' : 'hover:bg-white/[0.02]'}`}>
                  <td className="py-3.5 px-4 flex items-center gap-3">
                    <img
                      src={item.thumbnailUrl || item.poster}
                      alt={item.title}
                      className="w-20 h-11 object-cover rounded-xl border border-white/15 shadow"
                    />
                    <img
                      src={item.poster}
                      alt={item.title}
                      className="w-8 h-12 object-cover rounded-lg border border-white/10 shadow hidden sm:block"
                    />
                  </td>
                  <td className="py-3.5 px-4">
                    <div className="font-bold flex items-center gap-2">
                      {item.title}
                      {item.featured && (
                        <span className="px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-300 text-[10px] font-extrabold">FEATURED</span>
                      )}
                    </div>
                    <div className="text-xs text-gray-400">{item.rating} • {item.duration} • {item.releaseYear}</div>
                  </td>
                  <td className="py-3.5 px-4 text-xs font-mono text-gray-300">
                    <span className="truncate max-w-[240px] inline-block align-bottom">{item.originalFileHostUrl || item.convertedEmbedUrl}</span>
                  </td>
                  <td className="py-3.5 px-4">
                    <span className={`px-2.5 py-1 rounded-full text-xs font-bold inline-flex items-center gap-1 ${
                      item.status === 'published'
                        ? 'bg-emerald-500/20 text-emerald-300'
                        : 'bg-amber-500/20 text-amber-300'
                    }`}>
                      {item.status === 'published' ? <CheckCircle className="w-3 h-3" /> : <Clock className="w-3 h-3" />}
                      {item.status}
                    </span>
                  </td>
                  <td className="py-3.5 px-4 text-right">
                    <div className="flex items-center justify-end gap-1.5">
                      <button
                        type="button"
                        onClick={() => setPreviewItem(item)}
                        title="Preview"
                        className="p-2 rounded-xl bg-white/5 hover:bg-white/10 text-gray-300 hover:text-white transition-colors cursor-pointer"
                      >
                        <Eye className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleEdit(item)}
                        title="Edit"
                        className="p-2 rounded-xl bg-violet-500/10 hover:bg-violet-500/20 text-[#A78BFA] transition-colors cursor-pointer"
                      >
                        <Edit3 className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDelete(item.id)}
                        title="Delete"
                        className="p-2 rounded-xl bg-red-500/10 hover:bg-red-500/20 text-red-400 transition-colors cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Add / Edit Modal */}
      {isModalOpen && editingItem && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md animate-in fade-in"
        >
          <div className={`w-full max-w-2xl max-h-[92vh] flex flex-col rounded-3xl border shadow-2xl overflow-hidden ${
            isLight ? 'bg-white border-violet-200 text-[#111216]' : 'bg-[#130F1A] border-white/15 text-white'
          }`}>
            <div className="h-1.5 w-full bg-gradient-to-r from-[#5B21B6] via-[#7C3AED] to-[#A855F7]" />
            <div className="p-6 border-b border-white/10 flex items-center justify-between">
              <h3 className="text-xl font-black">
                {editingItem.id && items.some((i) => i.id === editingItem.id) ? 'Edit After Dark Movie' : 'Add New After Dark Movie'}
              </h3>
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="p-2 rounded-full bg-white/10 hover:bg-white/20 text-gray-300 transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSave} className="p-6 overflow-y-auto space-y-5 flex-1">
              {/* 1. Movie Title */}
              <div>
                <label className="block text-xs font-bold text-gray-400 uppercase tracking-wider mb-1.5">Movie Title *</label>
                <input
                  type="text"
                  required
                  value={editingItem.title || ''}
                  onChange={(e) => setEditingItem({ ...editingItem, title: e.target.value })}
                  placeholder="e.g. Midnight Desire"
                  className={`w-full px-4 py-3 rounded-xl text-sm border outline-none font-semibold ${
                    isLight ? 'bg-gray-50 border-violet-200 text-[#111216]' : 'bg-[#1A1522] border-white/10 text-white'
                  }`}
                />
              </div>

              {/* 2. Poster Upload (Portrait) */}
              <ImageUploadField
                label="Movie Poster Upload (Portrait 2:3)"
                folder="posters"
                contentId={editingItem.id || 'ad-new'}
                value={editingItem.poster || ''}
                aspect="poster"
                onChange={(url) => setEditingItem({ ...editingItem, poster: url })}
              />

              {/* 3. Landscape Thumbnail Upload (16:9) */}
              <ImageUploadField
                label="Landscape Thumbnail Upload (16:9) — Used for Cards & Previews"
                folder="backdrops"
                contentId={editingItem.id + '-thumb' || 'ad-new-thumb'}
                value={editingItem.thumbnailUrl || editingItem.poster || ''}
                aspect="backdrop"
                onChange={(url) => setEditingItem({ ...editingItem, thumbnailUrl: url })}
              />

              {/* 4. FileHost Video URL */}
              <div className="space-y-2">
                <label className="block text-xs font-bold text-gray-400 uppercase tracking-wider flex items-center gap-1.5">
                  <LinkIcon className="w-3.5 h-3.5 text-[#8B5CF6]" />
                  <span>FileHost Video URL *</span>
                </label>
                <input
                  type="text"
                  required
                  value={fileHostInput}
                  onChange={(e) => handleFileHostChange(e.target.value)}
                  placeholder="https://filehost.net/v/VIDEO_CODE"
                  className={`w-full px-4 py-3 rounded-xl text-sm border outline-none font-mono ${
                    isLight ? 'bg-gray-50 border-violet-200 text-[#111216]' : 'bg-[#1A1522] border-white/10 text-white'
                  }`}
                />
                <p className="text-[11px] text-gray-400">
                  Automatically converted embed URL: <code className="text-[#A78BFA] font-mono">{convertedEmbedPreview}</code>
                </p>

                {/* Player Preview */}
                {convertedEmbedPreview && (
                  <div className="mt-3 space-y-1.5">
                    <span className="text-[11px] font-bold text-gray-400 uppercase tracking-wider">Embed Player Preview</span>
                    <div className="w-full aspect-video rounded-2xl overflow-hidden bg-black border border-white/20 shadow-lg relative">
                      <iframe
                        src={convertedEmbedPreview}
                        title="FileHost Preview"
                        className="w-full h-full border-0"
                        allowFullScreen
                      />
                    </div>
                  </div>
                )}
              </div>

              {/* Additional Metadata */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-bold text-gray-400 mb-1">Release Year</label>
                  <input
                    type="number"
                    value={editingItem.releaseYear || 2026}
                    onChange={(e) => setEditingItem({ ...editingItem, releaseYear: Number(e.target.value) })}
                    className={`w-full px-4 py-2.5 rounded-xl text-sm border outline-none ${
                      isLight ? 'bg-gray-50 border-violet-200 text-[#111216]' : 'bg-[#1A1522] border-white/10 text-white'
                    }`}
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-gray-400 mb-1">Rating</label>
                  <input
                    type="text"
                    value={editingItem.rating || '18+'}
                    onChange={(e) => setEditingItem({ ...editingItem, rating: e.target.value })}
                    className={`w-full px-4 py-2.5 rounded-xl text-sm border outline-none ${
                      isLight ? 'bg-gray-50 border-violet-200 text-[#111216]' : 'bg-[#1A1522] border-white/10 text-white'
                    }`}
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-gray-400 mb-1">Duration</label>
                  <input
                    type="text"
                    value={editingItem.duration || '110 min'}
                    onChange={(e) => setEditingItem({ ...editingItem, duration: e.target.value })}
                    className={`w-full px-4 py-2.5 rounded-xl text-sm border outline-none ${
                      isLight ? 'bg-gray-50 border-violet-200 text-[#111216]' : 'bg-[#1A1522] border-white/10 text-white'
                    }`}
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-gray-400 mb-1">Country</label>
                  <input
                    type="text"
                    value={editingItem.country || 'France'}
                    onChange={(e) => setEditingItem({ ...editingItem, country: e.target.value })}
                    className={`w-full px-4 py-2.5 rounded-xl text-sm border outline-none ${
                      isLight ? 'bg-gray-50 border-violet-200 text-[#111216]' : 'bg-[#1A1522] border-white/10 text-white'
                    }`}
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-gray-400 mb-1">Publication Status</label>
                  <select
                    value={editingItem.status || 'published'}
                    onChange={(e) => setEditingItem({ ...editingItem, status: e.target.value as any })}
                    className={`w-full px-4 py-2.5 rounded-xl text-sm border outline-none ${
                      isLight ? 'bg-gray-50 border-violet-200 text-[#111216]' : 'bg-[#1A1522] border-white/10 text-white'
                    }`}
                  >
                    <option value="published">Published</option>
                    <option value="draft">Draft</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-gray-400 mb-1">Description</label>
                <textarea
                  rows={3}
                  value={editingItem.description || ''}
                  onChange={(e) => setEditingItem({ ...editingItem, description: e.target.value })}
                  className={`w-full px-4 py-2.5 rounded-xl text-sm border outline-none ${
                    isLight ? 'bg-gray-50 border-violet-200 text-[#111216]' : 'bg-[#1A1522] border-white/10 text-white'
                  }`}
                />
              </div>

              <div className="flex items-center gap-3 pt-2">
                <input
                  type="checkbox"
                  id="featured-toggle"
                  checked={Boolean(editingItem.featured)}
                  onChange={(e) => setEditingItem({ ...editingItem, featured: e.target.checked })}
                  className="w-4 h-4 accent-[#7C3AED]"
                />
                <label htmlFor="featured-toggle" className="text-sm font-bold cursor-pointer">
                  Featured Content (Display in After Dark Hero Showcase)
                </label>
              </div>

              <div className="flex items-center justify-end gap-3 pt-4 border-t border-white/10">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-5 py-2.5 rounded-xl bg-white/10 text-gray-300 hover:text-white font-bold text-xs cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="cine-btn-primary px-6 py-2.5 rounded-xl text-white font-extrabold text-xs shadow-lg flex items-center gap-2 cursor-pointer"
                >
                  <Save className="w-4 h-4" />
                  Save After Dark Movie
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Preview Modal */}
      {previewItem && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-md animate-in fade-in"
        >
          <div className={`w-full max-w-3xl rounded-3xl border shadow-2xl overflow-hidden ${
            isLight ? 'bg-white border-violet-200 text-[#111216]' : 'bg-[#130F1A] border-white/20 text-white'
          }`}>
            <div className="p-4 border-b border-white/10 flex items-center justify-between">
              <h3 className="font-black text-lg">Preview: {previewItem.title}</h3>
              <button
                type="button"
                onClick={() => setPreviewItem(null)}
                className="p-2 rounded-full bg-white/10 hover:bg-white/20 text-gray-300 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-6 space-y-4">
              <div className="w-full aspect-video rounded-2xl overflow-hidden bg-black border border-white/15">
                <iframe
                  src={previewItem.convertedEmbedUrl || previewItem.videoUrl}
                  title={previewItem.title}
                  className="w-full h-full border-0"
                  allowFullScreen
                />
              </div>
              <div className="flex items-center justify-between">
                <div>
                  <h4 className="font-extrabold text-xl">{previewItem.title}</h4>
                  <p className="text-xs text-gray-400 mt-1">{previewItem.description}</p>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
