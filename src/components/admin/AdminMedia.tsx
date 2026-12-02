import React, { useState, useRef, useEffect } from 'react';
import {
  Image, UploadCloud, Check, Copy, FileText,
  AlertCircle, HardDrive, RotateCcw, X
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

  const filtered = mediaLibrary.filter(m => selectedFileType === 'all' || m.type === selectedFileType);

  return (
    <div className="flex flex-col gap-8">
      {/* Header */}
      <div>
        <h2 className="text-2xl font-extrabold text-white tracking-tight flex items-center gap-2">
          <HardDrive className="w-6 h-6 text-purple-400" />
          <span>Media & Asset Management</span>
        </h2>
        <p className="text-xs text-slate-400">
          Upload posters and backdrops directly to Cloudinary and copy verified HTTPS URLs
        </p>
      </div>

      {/* Upload Zone Card */}
      <div className="p-8 rounded-3xl bg-[#12121c] border-2 border-dashed border-white/10 hover:border-purple-500/50 transition-colors flex flex-col items-center justify-center text-center gap-4">
        <div className="w-16 h-16 rounded-2xl bg-purple-600/20 text-purple-400 flex items-center justify-center shadow-xl">
          <UploadCloud className="w-8 h-8" />
        </div>

        <div>
          <h3 className="text-base font-bold text-white">Upload Poster or Backdrop to Cloudinary</h3>
          <p className="text-xs text-slate-400 mt-1 max-w-md">
            Supports JPG, JPEG, PNG, and WebP up to 5 MB. Subtitle files (.srt/.vtt) can be uploaded inside Streaming Config.
          </p>
        </div>

        <div className="flex items-center gap-2 text-xs">
          <span className="text-slate-400">Asset Category:</span>
          <button
            type="button"
            disabled={uploadProgress !== null}
            onClick={() => setUploadTargetFolder('posters')}
            className={`px-3 py-1 rounded-lg font-semibold disabled:opacity-50 ${uploadTargetFolder === 'posters' ? 'bg-purple-600 text-white' : 'bg-white/5 text-slate-400'}`}
          >
            Posters
          </button>
          <button
            type="button"
            disabled={uploadProgress !== null}
            onClick={() => setUploadTargetFolder('backdrops')}
            className={`px-3 py-1 rounded-lg font-semibold disabled:opacity-50 ${uploadTargetFolder === 'backdrops' ? 'bg-blue-600 text-white' : 'bg-white/5 text-slate-400'}`}
          >
            Backdrops
          </button>
        </div>

        {validationError && (
          <div className="p-3 rounded-xl bg-red-500/20 border border-red-500/30 text-red-300 text-xs flex items-center gap-2 max-w-lg text-left">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{validationError}</span>
          </div>
        )}

        {uploadProgress !== null ? (
          <div className="w-full max-w-xs flex flex-col gap-2 items-center">
            <div className="w-full flex justify-between text-xs text-slate-400 font-mono">
              <span>Uploading to Cloudinary...</span>
              <span className="tabular-nums">{uploadProgress}%</span>
            </div>
            <div className="w-full h-2 rounded-full bg-white/10 overflow-hidden">
              <div className="h-full bg-gradient-to-r from-purple-500 to-blue-500 transition-all duration-300" style={{ width: `${uploadProgress}%` }} />
            </div>
            <button
              type="button"
              onClick={() => abortControllerRef.current?.abort()}
              className="px-3 py-1 rounded-lg bg-white/5 hover:bg-red-600/20 text-slate-300 hover:text-red-300 text-[11px] font-semibold flex items-center gap-1"
            >
              <X className="w-3.5 h-3.5" />
              <span>Cancel Upload</span>
            </button>
          </div>
        ) : (
          <div className="flex items-center gap-3 flex-wrap justify-center">
            {lastFailedFile && validationError && (
              <button
                type="button"
                onClick={() => void runUpload(lastFailedFile)}
                className="px-5 py-2.5 rounded-xl bg-amber-600/25 hover:bg-amber-600/35 text-amber-200 border border-amber-500/40 font-bold text-xs flex items-center gap-1.5"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Retry Upload</span>
              </button>
            )}
            <label className="px-6 py-2.5 rounded-xl bg-gradient-to-r from-purple-600 to-blue-600 hover:from-purple-500 hover:to-blue-500 text-white font-bold text-xs cursor-pointer shadow-lg shadow-purple-600/30 transition-transform hover:scale-105">
              <span>Browse Computer</span>
              <input type="file" onChange={handleFileSelect} className="hidden" accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp" />
            </label>
          </div>
        )}
      </div>

      {/* Library Filter & Grid */}
      <div className="flex flex-col gap-4">
        <div className="flex items-center justify-between">
          <h3 className="text-lg font-bold text-white flex items-center gap-2">
            <Image className="w-5 h-5 text-purple-400" />
            <span>Verified Platform Media Assets</span>
          </h3>

          <div className="flex items-center gap-1.5">
            {(['all', 'poster', 'backdrop', 'subtitles'] as const).map(tab => (
              <button
                key={tab}
                onClick={() => setSelectedFileType(tab)}
                className={`px-3 py-1.5 rounded-xl text-xs font-semibold capitalize transition-colors ${selectedFileType === tab ? 'bg-purple-600 text-white' : 'bg-white/5 text-slate-400 hover:bg-white/10'}`}
              >
                {tab}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {filtered.map(item => (
            <div key={item.id} className="p-4 rounded-2xl bg-[#12121c] border border-white/10 flex flex-col gap-3 group">
              {item.type === 'subtitles' ? (
                <div className="aspect-video w-full rounded-xl bg-white/5 flex flex-col items-center justify-center gap-2 text-slate-400">
                  <FileText className="w-10 h-10 text-purple-400" />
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
                  <span className="absolute top-2 right-2 px-2 py-0.5 rounded bg-black/70 backdrop-blur-md text-[10px] font-mono text-white">
                    {item.format}
                  </span>
                </div>
              )}

              <div className="flex flex-col gap-1">
                <div className="flex items-center justify-between">
                  <h4 className="text-xs font-bold text-white truncate">{item.title}</h4>
                  <span className="text-[10px] text-slate-500 font-mono">{item.size}</span>
                </div>
                <div className="flex items-center justify-between pt-1">
                  <span className="text-[10px] text-slate-400 truncate max-w-[180px] font-mono">
                    {item.url}
                  </span>
                  <button
                    onClick={() => handleCopy(item.url)}
                    className="px-2.5 py-1 rounded-lg bg-white/5 hover:bg-purple-600 text-slate-300 hover:text-white text-[11px] font-semibold flex items-center gap-1 transition-colors"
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
    </div>
  );
};
