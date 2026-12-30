import React, { useState, useRef, useEffect } from 'react';
import {
  Image, UploadCloud, Check, Copy, FileText,
  AlertCircle, HardDrive, RotateCcw, X, Plus, ChevronDown, Film, Layers
} from 'lucide-react';
import { uploadImageToCloudinary, validateImageFile } from '../../services/storageService';

export const AdminMedia: React.FC = () => {
  const inFlightRef = useRef(false);
  const abortControllerRef = useRef<AbortController | null>(null);

  const [selectedFileType, setSelectedFileType] = useState<'all' | 'poster' | 'backdrop' | 'subtitles'>('all');
  const [uploadTargetFolder, setUploadTargetFolder] = useState<'posters' | 'backdrops'>('posters');
  const [uploadProgress, setUploadProgress] = useState<number | null>(null);
  const [copiedUrl, setCopiedUrl] = useState<string | null>(null);
  const [validationError, setValidationError] = useState<string | null>(null);
  const [lastFailedFile, setLastFailedFile] = useState<File | null>(null);
  const [uploadedAssets, setUploadedAssets] = useState<Array<{
    id: string;
    title: string;
    type: 'poster' | 'backdrop' | 'subtitles';
    url: string;
    size: string;
    format: string;
  }>>([]);

  useEffect(() => {
    return () => {
      abortControllerRef.current?.abort();
    };
  }, []);

  const defaultMediaLibrary = [
    {
      id: 'm1',
      title: 'Neon Cyberpunk Hero Banner',
      type: 'backdrop' as const,
      url: '/src/assets/images/cineverse_hero_banner_1796158796455.jpg',
      size: '1.2 MB',
      format: 'JPG (16:9 4K)'
    },
    {
      id: 'm2',
      title: 'Silicon Shadows Vertical Poster',
      type: 'poster' as const,
      url: '/src/assets/images/poster_cyber_thriller_1796158794894.jpg',
      size: '850 KB',
      format: 'JPG (3:4 Poster)'
    },
    {
      id: 'm3',
      title: 'The Shattered Blade Poster',
      type: 'poster' as const,
      url: '/src/assets/images/poster_dark_fantasy_1796158795172.jpg',
      size: '920 KB',
      format: 'JPG (3:4 Poster)'
    },
    {
      id: 'm4',
      title: 'Stellaris Cosmos Exploration Poster',
      type: 'poster' as const,
      url: '/src/assets/images/poster_sci_fi_cosmos_1796158796104.jpg',
      size: '890 KB',
      format: 'JPG (3:4 Poster)'
    },
    {
      id: 'm5',
      title: 'Night Blaze Street Action Poster',
      type: 'poster' as const,
      url: '/src/assets/images/poster_action_car_chase_1796158795253.jpg',
      size: '960 KB',
      format: 'JPG (3:4 Poster)'
    },
    {
      id: 'm6',
      title: 'English CC Subtitles',
      type: 'subtitles' as const,
      url: '/subtitles/en.vtt',
      size: '45 KB',
      format: 'WebVTT (.vtt)'
    }
  ];

  const mediaLibrary = [...uploadedAssets, ...defaultMediaLibrary];

  const handleCopy = (url: string) => {
    navigator.clipboard.writeText(url);
    setCopiedUrl(url);
    setTimeout(() => setCopiedUrl(null), 2500);
  };

  const runUpload = async (file: File) => {
    if (inFlightRef.current) return;
    setValidationError(null);

    const check = validateImageFile(file);
    if (!check.valid) {
      setValidationError(check.error || 'Unsupported file.');
      return;
    }

    setLastFailedFile(file);
    inFlightRef.current = true;
    setUploadProgress(0);
    const controller = new AbortController();
    abortControllerRef.current = controller;

    try {
      const secureUrl = await uploadImageToCloudinary(
        file,
        uploadTargetFolder,
        'library',
        (pct) => setUploadProgress(pct),
        { signal: controller.signal }
      );
      setLastFailedFile(null);
      setUploadedAssets(prev => [
        {
          id: `up_${Date.now()}`,
          title: file.name,
          type: uploadTargetFolder === 'posters' ? 'poster' : 'backdrop',
          url: secureUrl,
          size: `${(file.size / (1024 * 1024)).toFixed(2)} MB`,
          format: `${uploadTargetFolder === 'posters' ? 'Poster' : 'Backdrop'} · Cloudinary`
        },
        ...prev
      ]);
    } catch (err: any) {
      setValidationError(err?.message || 'Failed to upload image to Cloudinary.');
    } finally {
      inFlightRef.current = false;
      abortControllerRef.current = null;
      setUploadProgress(null);
    }
  };

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (file && !inFlightRef.current) {
      void runUpload(file);
    }
  };

  const posterCount = mediaLibrary.filter(m => m.type === 'poster').length;
  const backdropCount = mediaLibrary.filter(m => m.type === 'backdrop').length;
  const subtitleCount = mediaLibrary.filter(m => m.type === 'subtitles').length;
  const filtered = mediaLibrary.filter(m => selectedFileType === 'all' || m.type === selectedFileType);

  const handleCancelUpload = () => {
    abortControllerRef.current?.abort();
    inFlightRef.current = false;
    setUploadProgress(null);
    setValidationError('Upload cancelled.');
  };

  return (
    <div className="flex flex-col gap-6">
      {/* Header (Matching Panel 4) */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-extrabold cv-admin-text-main tracking-tight flex items-center gap-2.5 font-space-grotesk">
            <div className="w-9 h-9 rounded-xl bg-purple-500/20 border border-purple-500/30 flex items-center justify-center text-[#A855F7]">
              <HardDrive className="w-5 h-5" />
            </div>
            <span>Media Library</span>
          </h2>
          <p className="text-xs cv-admin-text-muted mt-1 font-inter">
            Manage your posters, backdrops, subtitles, and Cloudinary media assets.
          </p>
        </div>

        <label className="px-5 py-2.5 rounded-full cv-admin-btn-primary font-bold text-xs flex items-center gap-2 self-start sm:self-auto cursor-pointer">
          <Plus className="w-4 h-4" />
          <span>Upload Media</span>
          <input
            type="file"
            onChange={handleFileSelect}
            className="hidden"
            accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
          />
        </label>
      </div>

      {/* 3-Column Top Panels (Panel 4) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Card 1: Drag & Drop Zone (5 cols) */}
        <label
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault();
            const file = e.dataTransfer.files?.[0];
            if (file) void runUpload(file);
          }}
          className="lg:col-span-5 p-6 rounded-3xl cv-admin-card border-2 border-dashed border-[#8B5CF6]/35 hover:border-[#8B5CF6]/70 transition-colors flex flex-col items-center justify-center text-center gap-3 cursor-pointer group"
        >
          <div className="w-14 h-14 rounded-full bg-[#8B5CF6]/15 border border-[#8B5CF6]/30 text-[#A855F7] flex items-center justify-center group-hover:scale-105 transition-transform shadow-lg shadow-[#8B5CF6]/20">
            <UploadCloud className="w-7 h-7" />
          </div>
          <div>
            <div className="text-xs font-bold cv-admin-text-main font-space-grotesk">
              Drag &amp; drop your files here
            </div>
            <div className="text-[11px] text-[#8B5CF6] font-semibold">
              or click to browse
            </div>
          </div>
          <div className="text-[10px] cv-admin-text-muted">
            Supports: JPG, PNG, WebP (Max 5MB)
          </div>
          <input
            type="file"
            onChange={handleFileSelect}
            className="hidden"
            accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
          />
        </label>

        {/* Card 2: Asset Category & Quick Preview (4 cols) */}
        <div className="lg:col-span-4 p-5 rounded-3xl cv-admin-card flex flex-col justify-between gap-4">
          <div className="flex flex-col gap-2">
            <label className="text-xs font-bold cv-admin-text-muted">Asset Category</label>
            <select
              value={uploadTargetFolder}
              onChange={(e) => setUploadTargetFolder(e.target.value as 'posters' | 'backdrops')}
              className="w-full cv-admin-input rounded-xl px-3 py-2 text-xs cursor-pointer"
            >
              <option value="posters">Posters</option>
              <option value="backdrops">Backdrops</option>
            </select>
          </div>

          <label className="w-full py-2.5 rounded-xl cv-admin-btn-primary font-bold text-xs flex items-center justify-center cursor-pointer">
            <span>Browse Computer</span>
            <input
              type="file"
              onChange={handleFileSelect}
              className="hidden"
              accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
            />
          </label>

          <div className="flex flex-col gap-2 pt-2 border-t border-white/10">
            <span className="text-[11px] font-bold cv-admin-text-muted">
              Verified Platform Media Assets
            </span>
            <div className="grid grid-cols-4 gap-2">
              {defaultMediaLibrary.slice(0, 4).map((item) => (
                <div
                  key={item.id}
                  className="aspect-[2/3] rounded-lg overflow-hidden cv-admin-surface border border-white/10"
                >
                  <img
                    src={item.url}
                    alt={item.title}
                    className="w-full h-full object-cover"
                    referrerPolicy="no-referrer"
                  />
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Card 3: Quick Filters (3 cols) */}
        <div className="lg:col-span-3 p-5 rounded-3xl cv-admin-card flex flex-col gap-3">
          <div className="text-xs font-bold cv-admin-text-main font-space-grotesk">
            Quick Filters
          </div>

          <div className="flex flex-col gap-2">
            {[
              { id: 'all', label: 'All Assets', count: mediaLibrary.length },
              { id: 'poster', label: 'Posters', count: posterCount },
              { id: 'backdrop', label: 'Backdrops', count: backdropCount },
              { id: 'subtitles', label: 'Subtitles', count: subtitleCount }
            ].map((f) => {
              const active = selectedFileType === f.id;
              return (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setSelectedFileType(f.id as any)}
                  className={`w-full px-3.5 py-2.5 rounded-xl text-xs font-semibold flex items-center justify-between transition-colors cursor-pointer ${
                    active
                      ? 'cv-admin-btn-primary'
                      : 'cv-admin-btn-secondary'
                  }`}
                >
                  <span>{f.label}</span>
                  <span className="text-[11px] opacity-80 font-mono tabular-nums">({f.count})</span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {validationError && (
        <div className="p-3.5 rounded-2xl bg-red-500/15 border border-red-500/30 text-red-400 text-xs flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{validationError}</span>
          </div>
          {lastFailedFile && (
            <button
              type="button"
              onClick={() => void runUpload(lastFailedFile)}
              className="px-3 py-1.5 rounded-lg bg-red-500/20 hover:bg-red-500/30 text-red-200 font-semibold flex items-center gap-1.5 shrink-0 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Retry Upload</span>
            </button>
          )}
        </div>
      )}

      {uploadProgress !== null && (
        <div className="p-4 rounded-2xl cv-admin-card flex flex-col gap-2">
          <div className="flex items-center justify-between text-xs cv-admin-text-muted font-mono">
            <span>Uploading to Cloudinary...</span>
            <div className="flex items-center gap-3">
              <span className="tabular-nums font-bold">{uploadProgress}%</span>
              <button
                type="button"
                onClick={handleCancelUpload}
                className="px-2 py-0.5 rounded-lg cv-admin-btn-danger text-[11px] font-sans font-semibold flex items-center gap-1 cursor-pointer"
              >
                <X className="w-3 h-3" />
                <span>Cancel</span>
              </button>
            </div>
          </div>
          <div className="w-full h-2 rounded-full bg-slate-500/20 overflow-hidden">
            <div
              className="h-full bg-gradient-to-r from-[#6366F1] to-[#8B5CF6] transition-all duration-300"
              style={{ width: `${uploadProgress}%` }}
            />
          </div>
        </div>
      )}

      {/* Library Assets Grid Header */}
      <div className="flex items-center justify-between">
        <h3 className="text-base font-bold cv-admin-text-main font-space-grotesk flex items-center gap-2">
          <Image className="w-5 h-5 text-[#A855F7]" />
          <span>Media Assets ({filtered.length})</span>
        </h3>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
        {filtered.map(item => (
          <div key={item.id} className="p-4 rounded-2xl cv-admin-card flex flex-col gap-3 group hover:border-[#8B5CF6]/45 transition-all">
            {item.type === 'subtitles' ? (
              <div className="aspect-video w-full rounded-xl cv-admin-surface border border-white/10 flex flex-col items-center justify-center gap-2 cv-admin-text-muted">
                <FileText className="w-10 h-10 text-[#8B5CF6]" />
                <span className="text-xs font-mono">{item.format}</span>
              </div>
            ) : (
              <div className="aspect-video w-full rounded-xl overflow-hidden bg-slate-900 relative">
                <img
                  src={item.url}
                  alt={item.title}
                  className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                  referrerPolicy="no-referrer"
                />
                <span className="cv-admin-keep-white absolute top-2 right-2 px-2 py-0.5 rounded bg-black/75 backdrop-blur-md text-[10px] font-mono text-white">
                  {item.format}
                </span>
              </div>
            )}

            <div className="flex flex-col gap-1">
              <div className="flex items-center justify-between gap-2">
                <h4 className="text-xs font-bold cv-admin-text-main truncate">{item.title}</h4>
                <span className="text-[10px] cv-admin-text-muted font-mono shrink-0">{item.size}</span>
              </div>
              <div className="flex items-center justify-between gap-2 pt-1">
                <span className="text-[10px] cv-admin-text-muted truncate max-w-[180px] font-mono">
                  {item.url}
                </span>
                <button
                  type="button"
                  onClick={() => handleCopy(item.url)}
                  className="px-2.5 py-1 rounded-lg cv-admin-btn-secondary hover:border-[#8B5CF6]/50 text-[11px] font-semibold flex items-center gap-1 transition-colors cursor-pointer shrink-0"
                >
                  {copiedUrl === item.url ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copiedUrl === item.url ? 'Copied' : 'Copy URL'}</span>
                </button>
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};
