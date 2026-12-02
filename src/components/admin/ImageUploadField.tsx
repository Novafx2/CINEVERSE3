import React, { useState, useRef, useEffect } from 'react';
import {
  UploadCloud, Image as ImageIcon, RefreshCw, Trash2,
  Link2, AlertCircle, Check, RotateCcw, X
} from 'lucide-react';
import {
  uploadImageToCloudinary,
  validateImageFile,
  isCloudinaryUrl
} from '../../services/storageService';

export interface ImageUploadState {
  uploading: boolean;
  error: string | null;
}

interface ImageUploadFieldProps {
  label: string;
  folder: 'posters' | 'backdrops';
  contentId: string;
  value: string;
  onChange: (url: string) => void;
  aspect?: 'poster' | 'backdrop';
  onUploadStateChange?: (state: ImageUploadState) => void;
}

export const ImageUploadField: React.FC<ImageUploadFieldProps> = ({
  label,
  folder,
  contentId,
  value,
  onChange,
  aspect = 'poster',
  onUploadStateChange
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const inFlightRef = useRef(false);
  const abortControllerRef = useRef<AbortController | null>(null);
  const localPreviewRef = useRef<string | null>(null);

  const [isDragging, setIsDragging] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState<number>(0);
  const [error, setError] = useState<string | null>(null);
  const [showUrlInput, setShowUrlInput] = useState(false);
  const [pendingFile, setPendingFile] = useState<File | null>(null);
  const [localPreviewUrl, setLocalPreviewUrl] = useState<string | null>(null);
  const [justUploaded, setJustUploaded] = useState(false);

  const revokeLocalPreview = () => {
    if (localPreviewRef.current) {
      URL.revokeObjectURL(localPreviewRef.current);
      localPreviewRef.current = null;
    }
    setLocalPreviewUrl(null);
  };

  useEffect(() => {
    onUploadStateChange?.({ uploading, error });
  }, [uploading, error, onUploadStateChange]);

  useEffect(() => {
    return () => {
      abortControllerRef.current?.abort();
      if (localPreviewRef.current) {
        URL.revokeObjectURL(localPreviewRef.current);
        localPreviewRef.current = null;
      }
      onUploadStateChange?.({ uploading: false, error: null });
    };
  }, []);

  const startUpload = async (file: File) => {
    if (inFlightRef.current) {
      return;
    }

    setError(null);
    setJustUploaded(false);
    const check = validateImageFile(file);
    if (!check.valid) {
      setError(check.error || 'Invalid image file.');
      return;
    }

    // Keep selected file + local preview available in case upload fails and needs retry
    revokeLocalPreview();
    const previewObjUrl = URL.createObjectURL(file);
    localPreviewRef.current = previewObjUrl;
    setLocalPreviewUrl(previewObjUrl);
    setPendingFile(file);

    inFlightRef.current = true;
    setUploading(true);
    setProgress(0);

    const controller = new AbortController();
    abortControllerRef.current = controller;

    try {
      const secureUrl = await uploadImageToCloudinary(
        file,
        folder,
        contentId || `item_${Date.now()}`,
        (pct) => setProgress(pct),
        { signal: controller.signal }
      );

      onChange(secureUrl);
      setPendingFile(null);
      revokeLocalPreview();
      setError(null);
      setJustUploaded(true);
    } catch (err: any) {
      setError(err?.message || 'Upload failed.');
    } finally {
      inFlightRef.current = false;
      abortControllerRef.current = null;
      setUploading(false);
      setProgress(0);
    }
  };

  const handleRetry = () => {
    if (pendingFile && !inFlightRef.current) {
      void startUpload(pendingFile);
    }
  };

  const handleCancelUpload = () => {
    abortControllerRef.current?.abort();
  };

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (file && !inFlightRef.current) {
      void startUpload(file);
    }
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
    if (inFlightRef.current) return;
    const file = e.dataTransfer.files?.[0];
    if (file) {
      void startUpload(file);
    }
  };

  const handleRemove = () => {
    if (inFlightRef.current) return;
    // Clear poster reference locally/in Firestore without attempting authenticated Cloudinary delete from browser
    setPendingFile(null);
    setJustUploaded(false);
    revokeLocalPreview();
    onChange('');
    setError(null);
  };

  const handleRevertFailedUpload = () => {
    if (inFlightRef.current) return;
    // Discard only the failed pending upload so any existing working poster URL remains intact
    setPendingFile(null);
    revokeLocalPreview();
    setError(null);
  };

  const displayPreviewUrl = localPreviewUrl || value;

  const previewClass = aspect === 'poster'
    ? 'w-24 h-36 rounded-xl'
    : 'w-44 h-24 rounded-xl';

  return (
    <div className="flex flex-col gap-2 p-3.5 rounded-2xl bg-[#12121c] border border-white/10">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-bold text-slate-300 uppercase tracking-wider flex items-center gap-1.5">
          <ImageIcon className="w-3.5 h-3.5 text-purple-400" />
          <span>{label}</span>
        </span>
        <button
          type="button"
          disabled={uploading}
          onClick={() => setShowUrlInput(!showUrlInput)}
          className="text-[10px] text-slate-400 hover:text-purple-300 flex items-center gap-1 font-mono disabled:opacity-50"
        >
          <Link2 className="w-3 h-3" />
          <span>{showUrlInput ? 'Hide URL' : 'Paste URL (Optional)'}</span>
        </button>
      </div>

      {/* Drag & Drop / Preview Area */}
      <div
        onDragOver={(e) => {
          e.preventDefault();
          if (!uploading) setIsDragging(true);
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={handleDrop}
        className={`relative rounded-xl border-2 border-dashed p-3 transition-colors flex flex-col sm:flex-row items-center gap-4 ${
          isDragging && !uploading
            ? 'border-purple-500 bg-purple-600/10'
            : 'border-white/10 bg-[#09090e]/60 hover:border-purple-500/40'
        }`}
      >
        {displayPreviewUrl ? (
          <div className={`${previewClass} overflow-hidden bg-slate-900 border border-white/10 shrink-0 relative`}>
            <img
              src={displayPreviewUrl}
              alt={label}
              className="w-full h-full object-cover"
              referrerPolicy="no-referrer"
            />
            {localPreviewUrl && !uploading && error && (
              <span className="absolute bottom-1 inset-x-1 px-1.5 py-0.5 rounded bg-amber-600/90 text-[9px] font-bold text-white text-center">
                Not Uploaded
              </span>
            )}
          </div>
        ) : (
          <div className={`${previewClass} bg-white/5 border border-white/10 flex flex-col items-center justify-center text-slate-500 shrink-0`}>
            <UploadCloud className="w-6 h-6 mb-1 text-purple-400/70" />
            <span className="text-[10px] font-mono">No Image</span>
          </div>
        )}

        <div className="flex-1 flex flex-col gap-2 text-center sm:text-left min-w-0">
          <div className="text-[11px] text-slate-300 font-medium">
            Drag & drop or choose a JPG, JPEG, PNG, or WebP file (max 5 MB)
          </div>

          {uploading ? (
            <div className="flex flex-col gap-2">
              <div className="flex items-center justify-between text-[10px] font-mono text-purple-300">
                <span>Uploading to Cloudinary...</span>
                <span className="tabular-nums">{progress}%</span>
              </div>
              <div className="w-full h-1.5 rounded-full bg-white/10 overflow-hidden">
                <div
                  className="h-full bg-gradient-to-r from-purple-500 to-blue-500 transition-all duration-200"
                  style={{ width: `${progress}%` }}
                />
              </div>
              <div className="flex justify-center sm:justify-start">
                <button
                  type="button"
                  onClick={handleCancelUpload}
                  className="px-2.5 py-1 rounded-lg bg-white/5 hover:bg-red-600/20 text-slate-300 hover:text-red-300 text-[10px] font-semibold flex items-center gap-1 transition-colors"
                >
                  <X className="w-3 h-3" />
                  <span>Cancel Upload</span>
                </button>
              </div>
            </div>
          ) : (
            <div className="flex items-center justify-center sm:justify-start gap-2 flex-wrap">
              {pendingFile && error && (
                <button
                  type="button"
                  onClick={handleRetry}
                  className="px-3 py-1.5 rounded-lg bg-amber-600/25 hover:bg-amber-600/35 text-amber-200 border border-amber-500/40 text-[11px] font-bold flex items-center gap-1.5 transition-colors"
                >
                  <RotateCcw className="w-3 h-3" />
                  <span>Retry Upload</span>
                </button>
              )}

              {error && value && (
                <button
                  type="button"
                  onClick={handleRevertFailedUpload}
                  className="px-3 py-1.5 rounded-lg bg-emerald-600/20 hover:bg-emerald-600/30 text-emerald-200 border border-emerald-500/35 text-[11px] font-semibold flex items-center gap-1.5 transition-colors"
                >
                  <Check className="w-3 h-3" />
                  <span>Keep Previous Image</span>
                </button>
              )}

              <button
                type="button"
                disabled={uploading}
                onClick={() => fileInputRef.current?.click()}
                className="px-3 py-1.5 rounded-lg bg-purple-600/20 hover:bg-purple-600/30 text-purple-300 border border-purple-500/30 text-[11px] font-semibold flex items-center gap-1.5 transition-colors disabled:opacity-50"
              >
                {displayPreviewUrl ? <RefreshCw className="w-3 h-3" /> : <UploadCloud className="w-3 h-3" />}
                <span>{displayPreviewUrl ? 'Replace Image' : 'Upload Image'}</span>
              </button>

              {displayPreviewUrl && (
                <button
                  type="button"
                  onClick={handleRemove}
                  className="px-2.5 py-1.5 rounded-lg bg-white/5 hover:bg-red-600/20 text-slate-300 hover:text-red-400 text-[11px] font-semibold flex items-center gap-1 transition-colors"
                >
                  <Trash2 className="w-3 h-3" />
                  <span>Remove</span>
                </button>
              )}

              {value && !error && (isCloudinaryUrl(value) || justUploaded) && (
                <span className="text-[10px] text-emerald-400 font-mono flex items-center gap-1">
                  <Check className="w-3 h-3" />
                  <span>{justUploaded ? 'Uploaded to Cloudinary' : 'Hosted on Cloudinary'}</span>
                </span>
              )}
            </div>
          )}

          <input
            ref={fileInputRef}
            type="file"
            disabled={uploading}
            accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
            onChange={handleInputChange}
            className="hidden"
          />
        </div>
      </div>

      {error && (
        <div className="p-2.5 rounded-xl bg-red-600/15 border border-red-500/30 text-red-300 text-[11px] flex items-start justify-between gap-2">
          <div className="flex items-start gap-2">
            <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            {pendingFile && !uploading && (
              <button
                type="button"
                onClick={handleRetry}
                className="px-2 py-0.5 rounded bg-red-500/25 hover:bg-red-500/40 text-white text-[10px] font-bold shrink-0"
              >
                Retry
              </button>
            )}
            {!uploading && (
              <button
                type="button"
                onClick={handleRevertFailedUpload}
                title={value ? 'Keep previous working image' : 'Dismiss error'}
                className="p-0.5 rounded hover:bg-white/10 text-red-200 hover:text-white shrink-0"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>
      )}

      {showUrlInput && (
        <input
          type="url"
          value={value || ''}
          onChange={(e) => {
            setError(null);
            setJustUploaded(false);
            setPendingFile(null);
            revokeLocalPreview();
            onChange(e.target.value);
          }}
          placeholder="https://res.cloudinary.com/..."
          className="bg-[#09090e] border border-white/10 rounded-xl px-3 py-2 text-xs text-white font-mono text-[11px] focus:outline-none focus:border-purple-500"
        />
      )}
    </div>
  );
};
