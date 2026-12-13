import { doc, getDoc } from 'firebase/firestore';
import { auth, db } from '../lib/firebase';
import {
  CLOUDINARY_CLOUD_NAME,
  CLOUDINARY_UPLOAD_PRESET,
  CLOUDINARY_ASSET_FOLDER,
  CLOUDINARY_UPLOAD_URL
} from './cloudinaryConfig';

export {
  CLOUDINARY_CLOUD_NAME,
  CLOUDINARY_UPLOAD_PRESET,
  CLOUDINARY_ASSET_FOLDER,
  CLOUDINARY_UPLOAD_URL
};

export type MediaFolder = 'posters' | 'backdrops' | 'hero_banners' | 'subtitles';

const ALLOWED_IMAGE_MIME_TYPES = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp'];
const ALLOWED_IMAGE_EXTENSIONS = ['.jpg', '.jpeg', '.png', '.webp'];
const MAX_IMAGE_SIZE_BYTES = 5 * 1024 * 1024; // 5 MB

const ALLOWED_SUBTITLE_EXTENSIONS = ['.vtt', '.srt'];
const MAX_SUBTITLE_SIZE_BYTES = 2 * 1024 * 1024; // 2 MB

const UPLOAD_TIMEOUT_MS = 30000;
const PRIMARY_ADMIN_EMAIL = 'novafx22007@gmail.com';

export interface UploadValidationResult {
  valid: boolean;
  error?: string;
}

export interface UploadMediaOptions {
  signal?: AbortSignal;
}

export interface CloudinaryUploadMetadata {
  secureUrl: string;
  publicId: string;
  width?: number;
  height?: number;
}

export function validateImageFile(file: File): UploadValidationResult {
  const lowerName = (file.name || '').toLowerCase();
  const hasValidExt = ALLOWED_IMAGE_EXTENSIONS.some(ext => lowerName.endsWith(ext));
  const hasValidMime = ALLOWED_IMAGE_MIME_TYPES.includes((file.type || '').toLowerCase());

  if (!hasValidExt && !hasValidMime) {
    return {
      valid: false,
      error: 'Unsupported image format. Please upload a JPG, JPEG, PNG, or WebP file.'
    };
  }

  if (file.size > MAX_IMAGE_SIZE_BYTES) {
    return {
      valid: false,
      error: `Image file is too large (${(file.size / (1024 * 1024)).toFixed(1)} MB). Maximum allowed size is 5 MB.`
    };
  }

  if (file.size === 0) {
    return {
      valid: false,
      error: 'Selected image file is empty.'
    };
  }

  return { valid: true };
}

export function validateSubtitleFile(file: File): UploadValidationResult {
  const lowerName = (file.name || '').toLowerCase();
  const hasValidExt = ALLOWED_SUBTITLE_EXTENSIONS.some(ext => lowerName.endsWith(ext));

  if (!hasValidExt) {
    return {
      valid: false,
      error: 'Unsupported subtitle format. Please upload an .srt or .vtt file.'
    };
  }

  if (file.size > MAX_SUBTITLE_SIZE_BYTES) {
    return {
      valid: false,
      error: 'Subtitle file exceeds the 2 MB limit.'
    };
  }

  return { valid: true };
}

export function isCloudinaryUrl(url: string | undefined): boolean {
  if (!url) return false;
  try {
    const parsed = new URL(url);
    return parsed.hostname.endsWith('cloudinary.com');
  } catch {
    return false;
  }
}

export function formatCloudinaryError(rawMessage?: string, status?: number): string {
  const msg = (rawMessage || '').trim();
  const lower = msg.toLowerCase();

  if (lower.includes('upload preset not found')) {
    return `Cloudinary upload preset "${CLOUDINARY_UPLOAD_PRESET}" was not found on cloud "${CLOUDINARY_CLOUD_NAME}". Ensure an Unsigned upload preset named "${CLOUDINARY_UPLOAD_PRESET}" with folder "${CLOUDINARY_ASSET_FOLDER}" is created in Cloudinary Settings -> Upload, then click Retry Upload.`;
  }
  if (lower.includes('whitelisted for unsigned uploads')) {
    return `Cloudinary upload preset "${CLOUDINARY_UPLOAD_PRESET}" is set to Signed. Change its Signing Mode to "Unsigned" in Cloudinary Settings -> Upload, then click Retry Upload.`;
  }
  if (lower.includes('file size too large')) {
    return 'Image exceeds the 5 MB upload limit.';
  }
  if (lower.includes('invalid image file') || lower.includes('unsupported')) {
    return 'Unsupported or corrupted image file. Please select a valid JPG, JPEG, PNG, or WebP image.';
  }
  if (msg) {
    return status ? `Cloudinary upload failed (${status}): ${msg}` : msg;
  }
  return status
    ? `Cloudinary upload failed with HTTP ${status}. Please check your preset and try again.`
    : 'Failed to upload image to Cloudinary.';
}

async function verifyAdminUploadPermission(): Promise<void> {
  const currentUser = auth.currentUser;
  if (!currentUser) {
    throw new Error('Administrator sign-in is required to upload poster images.');
  }

  const email = (currentUser.email || '').toLowerCase();
  const isOwnerAdmin = email === PRIMARY_ADMIN_EMAIL && currentUser.emailVerified;
  if (isOwnerAdmin) {
    return;
  }

  const tokenResult = await currentUser.getIdTokenResult();
  if (tokenResult.claims?.admin === true) {
    return;
  }

  try {
    const adminSnap = await getDoc(doc(db, 'admins', currentUser.uid));
    if (adminSnap.exists()) {
      return;
    }
  } catch {
    // Fall through to permission error
  }

  throw new Error('Only authorized administrators can upload poster images.');
}

/**
 * Uploads an image directly to Cloudinary using the unsigned preset CINEVERSE_POSTERS22s
 * with real XHR progress tracking, timeout handling, and clean cancellation.
 * Returns Cloudinary's HTTPS `secure_url` and `public_id` metadata.
 */
export async function uploadImageToCloudinaryWithMetadata(
  file: File,
  _folder: 'posters' | 'backdrops' | 'hero_banners' = 'posters',
  _contentId?: string,
  onProgress?: (percent: number) => void,
  options?: UploadMediaOptions
): Promise<CloudinaryUploadMetadata> {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    throw new Error('You appear to be offline. Reconnect to the internet and try again.');
  }

  if (options?.signal?.aborted) {
    throw new Error('Upload was canceled.');
  }

  const validation = validateImageFile(file);
  if (!validation.valid) {
    throw new Error(validation.error);
  }

  await verifyAdminUploadPermission();

  const formData = new FormData();
  formData.append('file', file);
  formData.append('upload_preset', CLOUDINARY_UPLOAD_PRESET);
  formData.append('folder', CLOUDINARY_ASSET_FOLDER);

  return new Promise<CloudinaryUploadMetadata>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    let settled = false;

    const cleanup = () => {
      if (options?.signal) {
        options.signal.removeEventListener('abort', handleAbort);
      }
    };

    const fail = (err: Error) => {
      if (settled) return;
      settled = true;
      cleanup();
      reject(err);
    };

    const succeed = (meta: CloudinaryUploadMetadata) => {
      if (settled) return;
      settled = true;
      cleanup();
      resolve(meta);
    };

    const handleAbort = () => {
      if (settled) return;
      try {
        xhr.abort();
      } catch {
        // Ignore abort errors
      }
      fail(new Error('Upload was canceled.'));
    };

    if (options?.signal) {
      options.signal.addEventListener('abort', handleAbort, { once: true });
    }

    xhr.open('POST', CLOUDINARY_UPLOAD_URL, true);
    xhr.timeout = UPLOAD_TIMEOUT_MS;

    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable && event.total > 0 && onProgress) {
        const pct = Math.min(99, Math.round((event.loaded / event.total) * 100));
        onProgress(pct);
      }
    };

    xhr.onload = () => {
      let parsed: any = null;
      try {
        parsed = JSON.parse(xhr.responseText || '{}');
      } catch {
        parsed = null;
      }

      if (xhr.status >= 200 && xhr.status < 300 && parsed?.secure_url) {
        onProgress?.(100);
        succeed({
          secureUrl: String(parsed.secure_url),
          publicId: typeof parsed.public_id === 'string' ? parsed.public_id : '',
          width: typeof parsed.width === 'number' ? parsed.width : undefined,
          height: typeof parsed.height === 'number' ? parsed.height : undefined
        });
        return;
      }

      const rawErr = parsed?.error?.message || xhr.statusText;
      fail(new Error(formatCloudinaryError(rawErr, xhr.status)));
    };

    xhr.onerror = () => {
      fail(
        new Error(
          'Network error while uploading to Cloudinary. Check your internet connection and try again.'
        )
      );
    };

    xhr.ontimeout = () => {
      fail(
        new Error(
          `Upload timed out after ${UPLOAD_TIMEOUT_MS / 1000}s while connecting to Cloudinary. Click Retry Upload to try again.`
        )
      );
    };

    xhr.onabort = () => {
      fail(new Error('Upload was canceled.'));
    };

    xhr.send(formData);
  });
}

/**
 * Uploads an image directly to Cloudinary using the unsigned preset CINEVERSE_POSTERS22s
 * and returns Cloudinary's HTTPS `secure_url`.
 */
export async function uploadImageToCloudinary(
  file: File,
  folder: 'posters' | 'backdrops' | 'hero_banners' = 'posters',
  contentId?: string,
  onProgress?: (percent: number) => void,
  options?: UploadMediaOptions
): Promise<string> {
  const result = await uploadImageToCloudinaryWithMetadata(
    file,
    folder,
    contentId,
    onProgress,
    options
  );
  return result.secureUrl;
}

/**
 * Reads an uploaded .srt or .vtt subtitle file as UTF-8 text (after validation)
 * so it can be stored cleanly in streaming configuration without CORS issues.
 */
export async function readSubtitleFileText(file: File): Promise<{
  format: 'srt' | 'vtt';
  content: string;
}> {
  const validation = validateSubtitleFile(file);
  if (!validation.valid) {
    throw new Error(validation.error);
  }

  const content = await file.text();
  const format: 'srt' | 'vtt' = file.name.toLowerCase().endsWith('.srt') ? 'srt' : 'vtt';
  return { format, content };
}
