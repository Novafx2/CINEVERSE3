import React, { useState, useRef, useEffect } from 'react';
import {
  UploadCloud,
  Image as ImageIcon,
  RefreshCw,
  Trash2,
  AlertCircle,
  Check,
  RotateCcw,
  X,
  ShieldAlert
} from 'lucide-react';
import {
  uploadImageToCloudinaryWithMetadata,
  validateImageFile,
  isCloudinaryUrl
} from '../../services/storageService';
import { useAuth } from '../../context/AuthContext';

export interface ImageUploadState {
  uploading: boolean;
  error: string | null;
}

interface ImageUploadFieldProps {
  label: string;
  folder: 'posters' | 'backdrops' | 'hero_banners';
  contentId: string;
  value: string;
  publicId?: string;
  onChange: (url: string) => void;
  onPublicIdChange?: (publicId: string | undefined) => void;
  aspect?: 'poster' | 'backdrop' | 'banner';
  onUploadStateChange?: (state: ImageUploadState) => void;
}

export const ImageUploadField: React.FC<ImageUploadFieldProps> = ({
  label,
  folder,
  contentId,
  value,
  publicId,
  onChange,
  onPublicIdChange,
  aspect = 'poster',
  onUploadStateChange
}) => {
  const { isAdmin } = useAuth();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const inFlightRef = useRef(false);
  const abortControllerRef = useRef<AbortController | null>(null);
  const localPreviewRef = useRef<string | null>(null);

  const [isDragging, setIsDragging] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState<number>(0);
  const [error, setError] = useState<string | null>(null);
  const [pendingFile, setPendingFile] = useState<File | null>(null);
  const [localPreviewUrl, setLocalPreviewUrl] = useState<string | null>(null);
  const [justUploaded, setJustUploaded] = useState(false);
  const [confirmingRemove, setConfirmingRemove] = useState(false);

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
    setConfirmingRemove(false);
  }, [value, contentId]);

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

  if (!isAdmin) {
    return (
      <div className="p-3.5 rounded-2xl cv-admin-surface border border-red-500/30 text-xs text-red-400 flex items-center gap-2">
        <ShieldAlert className="w-4 h-4 shrink-0" />
        <span>Administrator sign-in is required to upload or modify poster images.</span>
      </div>
    );
  }

  const startUpload = async (file: File) => {
    if (inFlightRef.current) {
      return;
    }

    setError(null);
    setJustUploaded(false);
    setConfirmingRemove(false);

    const check = validateImageFile(file);
    if (!check.valid) {
      setError(check.error || 'Unsupported image file.');
      return;
    }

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
      const uploaded = await uploadImageToCloudinaryWithMetadata(
        file,
        folder,
        contentId || `item_${Date.now()}`,
        (pct) => setProgress(pct),
        { signal: controller.signal }
      );

      onChange(uploaded.secureUrl);
      onPublicIdChange?.(uploaded.publicId || undefined);
      setPendingFile(null);
      revokeLocalPreview();
      setError(null);
      setJustUploaded(true);
    } catch (err: any) {
      setError(err?.message || 'Cloudinary upload failed. Your previous image has been preserved.');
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

  const handleConfirmRemove = () => {
    if (inFlightRef.current) return;
    setPendingFile(null);
    setJustUploaded(false);
    setConfirmingRemove(false);
    revokeLocalPreview();
    onChange('');
    onPublicIdChange?.(undefined);
    setError(null);
  };

  const handleRevertFailedUpload = () => {
    if (inFlightRef.current) return;
    setPendingFile(null);
    revokeLocalPreview();
    setError(null);
  };

  const displayPreviewUrl = localPreviewUrl || value;

  const previewClass =
    aspect === 'poster'
      ? 'w-24 h-36 rounded-xl'
      : aspect === 'banner'
        ? 'w-full sm:w-60 aspect-[3/1] rounded-xl'
        : 'w-full sm:w-44 h-28 sm:h-24 rounded-xl';

  return (
    <div className="flex flex-col gap-2.5 p-3.5 sm:p-4 rounded-2xl cv-admin-surface border border-white/10 font-inter">
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <span className="text-xs font-bold font-space-grotesk cv-admin-text-main uppercase tracking-wider flex items-center gap-1.5">
          <ImageIcon className="w-3.5 h-3.5 text-[#8B5CF6]" />
          <span>{label}</span>
        </span>
        {value && !error && (isCloudinaryUrl(value) || justUploaded) && (
          <span className="text-[10px] text-emerald-400 font-mono flex items-center gap-1">
            <Check className="w-3 h-3" />
            <span>{justUploaded ? 'Uploaded to Cloudinary' : 'Hosted on Cloudinary'}</span>
          </span>
        )}
      </div>

      {/* Drag & Drop + Preview Container */}
      <div
        onDragOver={(e) => {
          e.preventDefault();
          if (!uploading) setIsDragging(true);
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={handleDrop}
        className={`relative rounded-xl border-2 border-dashed p-3.5 transition-colors flex flex-col sm:flex-row items-center gap-4 ${
          isDragging && !uploading
            ? 'border-[#8B5CF6] bg-[#6366F1]/10'
            : 'border-white/15 cv-admin-card hover:border-[#8B5CF6]/60'
        }`}
      >
        {displayPreviewUrl ? (
          <div className={`${previewClass} overflow-hidden bg-black border border-white/15 shrink-0 relative`}>
            <img
              src={displayPreviewUrl}
              alt={label}
              className="w-full h-full object-cover"
              referrerPolicy="no-referrer"
            />
            {localPreviewUrl && !uploading && error && (
              <span className="absolute bottom-1 inset-x-1 px-1.5 py-0.5 rounded bg-amber-600/90 text-[9px] font-bold text-white cv-admin-keep-white text-center">
                Not Saved
              </span>
            )}
          </div>
        ) : (
          <div
            onClick={() => !uploading && fileInputRef.current?.click()}
            className={`${previewClass} cv-admin-surface border border-white/10 flex flex-col items-center justify-center cv-admin-text-muted shrink-0 cursor-pointer hover:border-[#8B5CF6]/50 transition-colors`}
          >
            <UploadCloud className="w-6 h-6 mb-1 text-[#8B5CF6]" />
            <span className="text-[10px] font-medium">No Image</span>
          </div>
        )}

        <div className="flex-1 flex flex-col gap-2.5 text-center sm:text-left min-w-0 w-full">
          <div className="text-[11px] cv-admin-text-muted leading-relaxed">
            Drag &amp; drop an image here or choose from your device / gallery. Supported: <strong className="cv-admin-text-main">JPG, JPEG, PNG, WEBP</strong> (max 5 MB).
          </div>

          {uploading ? (
            <div className="flex flex-col gap-2">
              <div className="flex items-center justify-between text-[11px] font-mono cv-admin-text-main">
                <span>Uploading directly to Cloudinary...</span>
                <span className="tabular-nums text-[#8B5CF6] font-bold">{progress}%</span>
              </div>
              <div className="w-full h-2 rounded-full bg-white/10 overflow-hidden">
                <div
                  className="h-full bg-gradient-to-r from-[#6366F1] to-[#8B5CF6] transition-all duration-200"
                  style={{ width: `${progress}%` }}
                />
              </div>
              <div className="flex justify-center sm:justify-start">
                <button
                  type="button"
                  onClick={handleCancelUpload}
                  className="px-3 py-1.5 rounded-lg cv-admin-btn-danger text-[11px] font-semibold flex items-center gap-1"
                >
                  <X className="w-3.5 h-3.5" />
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
                  className="px-3.5 py-2 rounded-xl cv-admin-btn-warning text-xs font-bold flex items-center gap-1.5"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Retry Upload</span>
                </button>
              )}

              {error && value && (
                <button
                  type="button"
                  onClick={handleRevertFailedUpload}
                  className="px-3.5 py-2 rounded-xl cv-admin-btn-success text-xs font-semibold flex items-center gap-1.5"
                >
                  <Check className="w-3.5 h-3.5" />
                  <span>Keep Previous Image</span>
                </button>
              )}

              <button
                type="button"
                disabled={uploading}
                onClick={() => fileInputRef.current?.click()}
                className="px-4 py-2 rounded-xl cv-admin-btn-primary text-white text-xs font-bold flex items-center gap-1.5 disabled:opacity-50"
              >
                {displayPreviewUrl ? (
                  <>
                    <RefreshCw className="w-3.5 h-3.5" />
                    <span>Replace Image</span>
                  </>
                ) : (
                  <>
                    <UploadCloud className="w-3.5 h-3.5" />
                    <span>Choose Image</span>
                  </>
                )}
              </button>

              {displayPreviewUrl && !confirmingRemove && (
                <button
                  type="button"
                  onClick={() => setConfirmingRemove(true)}
                  className="px-3 py-2 rounded-xl cv-admin-btn-danger text-xs font-semibold flex items-center gap-1.5"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Remove Image</span>
                </button>
              )}

              {displayPreviewUrl && confirmingRemove && (
                <div className="flex items-center gap-1.5 p-1 rounded-xl bg-red-500/10 border border-red-500/35">
                  <button
                    type="button"
                    onClick={handleConfirmRemove}
                    className="px-3 py-1 rounded-lg bg-red-600 hover:bg-red-500 text-white cv-admin-keep-white text-[11px] font-bold transition-colors"
                  >
                    Confirm Remove
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmingRemove(false)}
                    className="px-2.5 py-1 rounded-lg cv-admin-btn-secondary text-[11px] font-semibold"
                  >
                    Keep
                  </button>
                </div>
              )}
            </div>
          )}

          {publicId && !error && (
            <div className="text-[10px] cv-admin-text-muted opacity-80 font-mono truncate">
              Cloudinary ID: {publicId}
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

      {justUploaded && !error && (
        <div className="p-2.5 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 text-xs flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Check className="w-4 h-4 shrink-0" />
            <span>Image uploaded to Cloudinary and ready to save.</span>
          </div>
          <button
            type="button"
            onClick={() => setJustUploaded(false)}
            className="p-0.5 rounded hover:bg-white/10"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {error && (
        <div className="p-2.5 rounded-xl bg-red-500/10 border border-red-500/30 text-red-400 text-xs flex items-start justify-between gap-2">
          <div className="flex items-start gap-2">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            {pendingFile && !uploading && (
              <button
                type="button"
                onClick={handleRetry}
                className="px-2.5 py-1 rounded-lg bg-red-500/20 hover:bg-red-500/30 text-red-300 text-[11px] font-bold shrink-0"
              >
                Retry
              </button>
            )}
            {!uploading && (
              <button
                type="button"
                onClick={handleRevertFailedUpload}
                title={value ? 'Keep previous working image' : 'Dismiss error'}
                className="p-0.5 rounded hover:bg-white/10 text-red-400 shrink-0"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
