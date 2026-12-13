import {
  collection,
  deleteDoc,
  doc,
  limit,
  onSnapshot,
  query,
  setDoc
} from 'firebase/firestore';
import { auth, db } from '../lib/firebase';
import {
  CLOUDINARY_ASSET_FOLDER,
  CLOUDINARY_CLOUD_NAME,
  CLOUDINARY_UPLOAD_PRESET
} from '../services/cloudinaryConfig';

export type WebFontFormat = 'woff2' | 'woff' | 'ttf';

export interface BuiltInHeroFont {
  id: string;
  label: string;
  description: string;
  fontFamily: string;
  fontWeight: number;
  letterSpacing?: string;
}

export interface HeroCustomFont {
  id: string;
  name: string;
  familyName: string;
  format: WebFontFormat;
  fontUrl: string;
  createdAt: string;
  updatedAt: string;
}

export const BUILT_IN_HERO_FONTS: readonly BuiltInHeroFont[] = [
  {
    id: 'default',
    label: 'Default (Theme Automatic)',
    description: 'Adapts typography automatically to movie genre',
    fontFamily: '',
    fontWeight: 800
  },
  {
    id: 'bebas_neue',
    label: 'Bebas Neue',
    description: 'Tall blockbuster cinema condensed',
    fontFamily: "'Bebas Neue', sans-serif",
    fontWeight: 400,
    letterSpacing: '0.04em'
  },
  {
    id: 'cinzel',
    label: 'Cinzel',
    description: 'Epic fantasy & dramatic serif',
    fontFamily: "'Cinzel', serif",
    fontWeight: 800,
    letterSpacing: '0.045em'
  },
  {
    id: 'oswald',
    label: 'Oswald',
    description: 'Bold high-stakes action sans',
    fontFamily: "'Oswald', sans-serif",
    fontWeight: 700,
    letterSpacing: '0.025em'
  },
  {
    id: 'orbitron',
    label: 'Orbitron',
    description: 'Futuristic sci-fi geometric display',
    fontFamily: "'Orbitron', sans-serif",
    fontWeight: 800,
    letterSpacing: '0.055em'
  },
  {
    id: 'playfair_display',
    label: 'Playfair Display',
    description: 'Classic prestige & romance editorial serif',
    fontFamily: "'Playfair Display', Georgia, serif",
    fontWeight: 800,
    letterSpacing: '0.01em'
  },
  {
    id: 'anton',
    label: 'Anton',
    description: 'Ultra-bold theatrical poster display',
    fontFamily: "'Anton', Impact, sans-serif",
    fontWeight: 400,
    letterSpacing: '0.02em'
  },
  {
    id: 'syne',
    label: 'Syne',
    description: 'Sharp modern thriller & mystery display',
    fontFamily: "'Syne', sans-serif",
    fontWeight: 800,
    letterSpacing: '0.02em'
  },
  {
    id: 'cormorant_garamond',
    label: 'Cormorant Garamond',
    description: 'Refined literary & festival cinema serif',
    fontFamily: "'Cormorant Garamond', Georgia, serif",
    fontWeight: 700,
    letterSpacing: '0.015em'
  },
  {
    id: 'montserrat',
    label: 'Montserrat',
    description: 'Clean wide modern streaming display',
    fontFamily: "'Montserrat', sans-serif",
    fontWeight: 800,
    letterSpacing: '-0.01em'
  },
  {
    id: 'plus_jakarta_sans',
    label: 'Plus Jakarta Sans',
    description: 'Crisp contemporary sans-serif',
    fontFamily: "'Plus Jakarta Sans', sans-serif",
    fontWeight: 800,
    letterSpacing: '-0.015em'
  }
] as const;

const ALLOWED_FONT_EXTENSIONS: readonly string[] = ['.woff2', '.woff', '.ttf'];
const MAX_FONT_UPLOAD_BYTES = 2 * 1024 * 1024; // 2 MB
const MAX_FIRESTORE_INLINE_FONT_BYTES = 650 * 1024; // 650 KB safely fits inside 1 MiB Firestore document
const HERO_FONTS_COLLECTION = 'featuredContent';
const FONT_DOC_PREFIX = 'font_';

const loadedFontCache = new Set<string>();

export function detectWebFontFormat(fileName: string): WebFontFormat | null {
  const lower = (fileName || '').trim().toLowerCase();
  if (lower.endsWith('.woff2')) return 'woff2';
  if (lower.endsWith('.woff')) return 'woff';
  if (lower.endsWith('.ttf')) return 'ttf';
  return null;
}

export function validateFontFile(file: File): { valid: boolean; format?: WebFontFormat; error?: string } {
  const format = detectWebFontFormat(file.name);
  if (!format) {
    return {
      valid: false,
      error: `Unsupported font format. Please upload ${ALLOWED_FONT_EXTENSIONS.join(', ').toUpperCase()} files.`
    };
  }
  if (file.size === 0) {
    return { valid: false, error: 'Selected font file is empty.' };
  }
  if (file.size > MAX_FONT_UPLOAD_BYTES) {
    return {
      valid: false,
      error: `Font file is too large (${(file.size / (1024 * 1024)).toFixed(2)} MB). Maximum supported size is 2 MB.`
    };
  }
  return { valid: true, format };
}

function getCssFormatDescriptor(format: WebFontFormat): string {
  if (format === 'ttf') return 'truetype';
  return format;
}

/**
 * Registers a custom uploaded font ONLY under its unique isolated CSS familyName
 * so it never leaks or overrides fonts elsewhere on the website.
 */
export async function ensureCustomFontLoaded(
  familyName?: string,
  fontUrl?: string,
  format: WebFontFormat = 'woff2'
): Promise<void> {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;
  const cleanFamily = (familyName || '').trim().replace(/['"]/g, '');
  const cleanUrl = (fontUrl || '').trim();
  if (!cleanFamily || !cleanUrl) return;

  const cacheKey = `${cleanFamily}::${cleanUrl.slice(0, 80)}`;
  if (loadedFontCache.has(cacheKey)) return;
  loadedFontCache.add(cacheKey);

  const safeCssUrl = cleanUrl.replace(/"/g, '\\"');
  const cssDescriptor = getCssFormatDescriptor(format);

  // Inject isolated @font-face style tag if not already present
  const existingStyle = document.querySelector(`style[data-hero-font="${cleanFamily}"]`);
  if (!existingStyle) {
    const styleEl = document.createElement('style');
    styleEl.setAttribute('data-hero-font', cleanFamily);
    styleEl.textContent = `@font-face {\n  font-family: '${cleanFamily}';\n  src: url("${safeCssUrl}") format('${cssDescriptor}');\n  font-weight: 100 900;\n  font-style: normal;\n  font-display: swap;\n}`;
    document.head.appendChild(styleEl);
  }

  // Also register via FontFace API for immediate paint readiness
  if (typeof FontFace !== 'undefined' && document.fonts) {
    try {
      const face = new FontFace(cleanFamily, `url("${safeCssUrl}") format('${cssDescriptor}')`, {
        display: 'swap'
      });
      const loaded = await face.load();
      document.fonts.add(loaded);
    } catch {
      // Fallback to @font-face style element above
    }
  }
}

export function resolveBannerTypography(options: {
  fontId?: string;
  fontFamily?: string;
  customFontUrl?: string;
  customFontFormat?: WebFontFormat;
  customFonts?: HeroCustomFont[];
  themeFontFamily: string;
  themeLetterSpacing: string;
}): {
  fontFamily: string;
  fontWeight: number;
  letterSpacing: string;
  matchedCustomFont?: HeroCustomFont;
} {
  const {
    fontId,
    fontFamily,
    customFontUrl,
    customFontFormat,
    customFonts = [],
    themeFontFamily,
    themeLetterSpacing
  } = options;

  if (!fontId || fontId === 'default') {
    return {
      fontFamily: themeFontFamily,
      fontWeight: 800,
      letterSpacing: themeLetterSpacing
    };
  }

  const builtIn = BUILT_IN_HERO_FONTS.find((f) => f.id === fontId);
  if (builtIn && builtIn.fontFamily) {
    return {
      fontFamily: builtIn.fontFamily,
      fontWeight: builtIn.fontWeight,
      letterSpacing: builtIn.letterSpacing || '0.01em'
    };
  }

  const uploaded = customFonts.find((cf) => cf.id === fontId);
  if (uploaded) {
    return {
      fontFamily: `'${uploaded.familyName}', sans-serif`,
      fontWeight: 700,
      letterSpacing: '0.01em',
      matchedCustomFont: uploaded
    };
  }

  if (fontFamily && fontFamily.trim()) {
    const cleanFamily = fontFamily.replace(/['"]/g, '').split(',')[0]?.trim();
    return {
      fontFamily,
      fontWeight: 700,
      letterSpacing: '0.01em',
      matchedCustomFont:
        customFontUrl && cleanFamily
          ? {
              id: fontId,
              name: cleanFamily,
              familyName: cleanFamily,
              format: customFontFormat || 'woff2',
              fontUrl: customFontUrl,
              createdAt: '',
              updatedAt: ''
            }
          : undefined
    };
  }

  return {
    fontFamily: themeFontFamily,
    fontWeight: 800,
    letterSpacing: themeLetterSpacing
  };
}

function fileToDataUrl(file: File, format: WebFontFormat): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result !== 'string') {
        reject(new Error('Failed to read font file.'));
        return;
      }
      const mime =
        format === 'woff2'
          ? 'font/woff2'
          : format === 'woff'
            ? 'font/woff'
            : 'font/ttf';
      const commaIdx = reader.result.indexOf(',');
      const base64Part = commaIdx >= 0 ? reader.result.slice(commaIdx + 1) : '';
      resolve(`data:${mime};base64,${base64Part}`);
    };
    reader.onerror = () => reject(new Error('Failed to read selected font file.'));
    reader.readAsDataURL(file);
  });
}

async function tryUploadFontToCloudinaryRaw(file: File): Promise<string | null> {
  try {
    const formData = new FormData();
    formData.append('file', file);
    formData.append('upload_preset', CLOUDINARY_UPLOAD_PRESET);
    formData.append('folder', `${CLOUDINARY_ASSET_FOLDER}/fonts`);

    const rawUploadUrl = `https://api.cloudinary.com/v1_1/${CLOUDINARY_CLOUD_NAME}/raw/upload`;
    const resp = await fetch(rawUploadUrl, {
      method: 'POST',
      body: formData
    });
    if (!resp.ok) return null;
    const data = await resp.json().catch(() => null);
    if (data && typeof data.secure_url === 'string' && data.secure_url.startsWith('https://')) {
      return data.secure_url;
    }
    return null;
  } catch {
    return null;
  }
}

export async function uploadAndSaveCustomFont(file: File, customName: string): Promise<HeroCustomFont> {
  const cleanName = customName.trim();
  if (!cleanName) {
    throw new Error('Please enter a Custom Font Name before uploading.');
  }

  const validation = validateFontFile(file);
  if (!validation.valid || !validation.format) {
    throw new Error(validation.error || 'Invalid font file.');
  }

  if (!auth.currentUser) {
    throw new Error('Administrator sign-in is required to upload custom fonts.');
  }

  const format = validation.format;
  const id = `${FONT_DOC_PREFIX}${Date.now()}`;
  const familyName = `CineverseBannerFont_${id}`;

  // Attempt existing Cloudinary storage first; fall back to compact Firestore data URI if preset restricts raw binary formats
  let fontUrl = await tryUploadFontToCloudinaryRaw(file);
  if (!fontUrl) {
    if (file.size > MAX_FIRESTORE_INLINE_FONT_BYTES) {
      throw new Error(
        `Font file (${(file.size / 1024).toFixed(0)} KB) exceeds the 650 KB fallback storage limit when Cloudinary raw upload is restricted. Please upload a compressed .woff2 file under 650 KB.`
      );
    }
    fontUrl = await fileToDataUrl(file, format);
  }

  const now = new Date().toISOString();
  const record: HeroCustomFont = {
    id,
    name: cleanName,
    familyName,
    format,
    fontUrl,
    createdAt: now,
    updatedAt: now
  };

  await setDoc(doc(db, HERO_FONTS_COLLECTION, id), {
    ...record,
    recordKind: 'custom_font'
  });

  await ensureCustomFontLoaded(familyName, fontUrl, format);
  return record;
}

export async function removeCustomFont(fontId: string): Promise<void> {
  if (!fontId) return;
  await deleteDoc(doc(db, HERO_FONTS_COLLECTION, fontId));
}

export function subscribeCustomFonts(
  onData: (fonts: HeroCustomFont[]) => void,
  onError?: (err: Error) => void
): () => void {
  const q = query(collection(db, HERO_FONTS_COLLECTION), limit(50));

  return onSnapshot(
    q,
    (snapshot) => {
      const fonts: HeroCustomFont[] = [];
      snapshot.forEach((docSnap) => {
        const data = docSnap.data() as Record<string, unknown>;
        const isFontDoc =
          data.recordKind === 'custom_font' || docSnap.id.startsWith(FONT_DOC_PREFIX);
        if (!isFontDoc) return;

        const name = typeof data.name === 'string' ? data.name.trim() : '';
        const familyName = typeof data.familyName === 'string' ? data.familyName.trim() : '';
        const fontUrl = typeof data.fontUrl === 'string' ? data.fontUrl.trim() : '';
        const format: WebFontFormat =
          data.format === 'woff' || data.format === 'ttf' ? data.format : 'woff2';

        if (!name || !familyName || !fontUrl) return;

        fonts.push({
          id: docSnap.id,
          name,
          familyName,
          format,
          fontUrl,
          createdAt: typeof data.createdAt === 'string' ? data.createdAt : '',
          updatedAt: typeof data.updatedAt === 'string' ? data.updatedAt : ''
        });
      });

      fonts.sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
      onData(fonts);
    },
    (error) => {
      onError?.(error instanceof Error ? error : new Error(String(error)));
    }
  );
}
