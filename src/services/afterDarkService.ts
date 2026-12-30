import { collection, getDocs, doc, setDoc, deleteDoc, query, orderBy } from 'firebase/firestore';
import { auth, db } from '../lib/firebase';
import { AfterDarkItem } from '../types/afterDark';

const AFTER_DARK_COLLECTION = 'afterDarkContent';
const STORAGE_KEY_AFTER_DARK = 'cineverse_after_dark_items_v2';

export function convertFileHostUrl(input: string): { original: string; embed: string; valid: boolean } {
  const trimmed = input.trim();
  if (!trimmed) return { original: '', embed: '', valid: false };

  let code = '';
  const matchV = trimmed.match(/\/v\/([a-zA-Z0-9_\-]+)/i);
  const matchE = trimmed.match(/\/e\/([a-zA-Z0-9_\-]+)/i);
  if (matchV && matchV[1]) {
    code = matchV[1];
  } else if (matchE && matchE[1]) {
    code = matchE[1];
  } else if (/^[a-zA-Z0-9_\-]{4,}$/.test(trimmed)) {
    code = trimmed;
  }

  if (code) {
    return {
      original: `https://filehost.net/v/${code}`,
      embed: `https://filehost.net/e/${code}`,
      valid: true
    };
  }

  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      const embedUrl = trimmed.includes('/v/') ? trimmed.replace('/v/', '/e/') : trimmed;
      return {
        original: trimmed,
        embed: embedUrl,
        valid: true
      };
    }
  } catch {}

  return { original: trimmed, embed: trimmed, valid: false };
}

const DEFAULT_SEED_AFTER_DARK: AfterDarkItem[] = [
  {
    id: 'ad-1',
    title: 'Midnight Desire',
    poster: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=1000&q=80',
    thumbnailUrl: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=1200&q=80',
    originalFileHostUrl: 'https://filehost.net/v/midnight_desire_01',
    convertedEmbedUrl: 'https://filehost.net/e/midnight_desire_01',
    releaseYear: 2026,
    genre: ['Romance', 'Drama', 'Thriller'],
    country: 'France',
    language: 'French',
    rating: '18+',
    duration: '118 min',
    description: 'An atmospheric psychological thriller and romance exploring passion, ambition, and hidden secrets in the Parisian underground night scene.',
    featured: true,
    status: 'published',
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  },
  {
    id: 'ad-2',
    title: 'Neon Velvet',
    poster: 'https://images.unsplash.com/photo-1517841905240-472988babdf9?auto=format&fit=crop&w=1000&q=80',
    thumbnailUrl: 'https://images.unsplash.com/photo-1517841905240-472988babdf9?auto=format&fit=crop&w=1200&q=80',
    originalFileHostUrl: 'https://filehost.net/v/neon_velvet_02',
    convertedEmbedUrl: 'https://filehost.net/e/neon_velvet_02',
    releaseYear: 2025,
    genre: ['Mystery', 'Noir', 'Drama'],
    country: 'United States',
    language: 'English',
    rating: '18+',
    duration: '105 min',
    description: 'A neon-drenched neo-noir journey through after-hours lounges, private clubs, and clandestine encounters where nothing is as it seems.',
    featured: true,
    status: 'published',
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  },
  {
    id: 'ad-3',
    title: 'Shadows of Milan',
    poster: 'https://images.unsplash.com/photo-1524504388940-b1c1722653e1?auto=format&fit=crop&w=1000&q=80',
    thumbnailUrl: 'https://images.unsplash.com/photo-1524504388940-b1c1722653e1?auto=format&fit=crop&w=1200&q=80',
    originalFileHostUrl: 'https://filehost.net/v/shadows_milan_03',
    convertedEmbedUrl: 'https://filehost.net/e/shadows_milan_03',
    releaseYear: 2025,
    genre: ['Thriller', 'Drama'],
    country: 'Italy',
    language: 'Italian',
    rating: '18+',
    duration: '112 min',
    description: 'High fashion meets high stakes as a celebrated designer navigates a dangerous web of intrigue, temptation, and clandestine romance.',
    featured: false,
    status: 'published',
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  }
];

function getLocalAfterDark(): AfterDarkItem[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_AFTER_DARK);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) {
        return parsed.map((item: any) => ({
          ...item,
          thumbnailUrl: item.thumbnailUrl || item.poster,
          originalFileHostUrl: item.originalFileHostUrl || item.videoUrl || '',
          convertedEmbedUrl: item.convertedEmbedUrl || item.videoUrl || ''
        }));
      }
    }
  } catch (e) {
    console.warn('Local after dark read error:', e);
  }
  return DEFAULT_SEED_AFTER_DARK;
}

function setLocalAfterDark(items: AfterDarkItem[]): void {
  try {
    localStorage.setItem(STORAGE_KEY_AFTER_DARK, JSON.stringify(items));
  } catch (e) {
    console.warn('Local after dark write error:', e);
  }
}

export async function fetchAuthorizedAfterDarkCatalog(): Promise<
  | { ok: true; items: AfterDarkItem[] }
  | { ok: false; code: 'AUTH_REQUIRED' | 'PREMIUM_REQUIRED' | 'ERROR'; message: string }
> {
  const user = auth.currentUser;
  if (!user) {
    return {
      ok: false,
      code: 'AUTH_REQUIRED',
      message: 'Please sign in with CINEVERSE PREMIUM ACCESS to open After Dark 18+.'
    };
  }

  const requestCatalog = async (forceRefresh: boolean) => {
    const idToken = await user.getIdToken(forceRefresh);
    const resp = await fetch('/api/after-dark/catalog', {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${idToken}`
      },
      cache: 'no-store'
    });
    const data = (await resp.json().catch(() => ({}))) as {
      ok?: boolean;
      items?: AfterDarkItem[];
      error?: string;
      code?: string;
      message?: string;
    };
    return { resp, data };
  };

  try {
    let { resp, data } = await requestCatalog(false);
    if (resp.status === 401) {
      ({ resp, data } = await requestCatalog(true));
    }

    if (resp.status === 401) {
      return {
        ok: false,
        code: 'AUTH_REQUIRED',
        message: data.message || 'Sign in required for After Dark 18+.'
      };
    }
    if (data.error === 'PREMIUM_REQUIRED' || data.code === 'PREMIUM_REQUIRED') {
      return {
        ok: false,
        code: 'PREMIUM_REQUIRED',
        message:
          data.message ||
          'CINEVERSE PREMIUM ACCESS (PKR 1,500 / 30 Days) is required for After Dark 18+.'
      };
    }
    if (!resp.ok || data.ok !== true || !Array.isArray(data.items)) {
      // Fallback to local/seed items if server Firestore read fails or returns empty in local preview mode
      const localItems = getLocalAfterDark();
      const publishedLocal = localItems.filter((i) => i.status === 'published');
      if (publishedLocal.length > 0) {
        return { ok: true, items: publishedLocal };
      }
      return {
        ok: false,
        code: 'ERROR',
        message: data.message || 'Unable to load After Dark 18+ catalog right now.'
      };
    }
    
    // Normalize items with fallback fields
    const normalizedItems = data.items.map((item: any) => ({
      ...item,
      thumbnailUrl: item.thumbnailUrl || item.poster,
      originalFileHostUrl: item.originalFileHostUrl || item.videoUrl || '',
      convertedEmbedUrl: item.convertedEmbedUrl || item.videoUrl || ''
    }));

    return { ok: true, items: normalizedItems };
  } catch (err) {
    // Fallback to local storage in case of offline/network issues
    const localItems = getLocalAfterDark();
    const publishedLocal = localItems.filter((i) => i.status === 'published');
    if (publishedLocal.length > 0) {
      return { ok: true, items: publishedLocal };
    }
    return {
      ok: false,
      code: 'ERROR',
      message: 'Network error while verifying After Dark 18+ access.'
    };
  }
}

export async function getAfterDarkItems(includeDrafts = false): Promise<AfterDarkItem[]> {
  if (!includeDrafts) {
    const res = await fetchAuthorizedAfterDarkCatalog();
    return res.ok ? res.items : getLocalAfterDark().filter(i => i.status === 'published');
  }

  let items: AfterDarkItem[] = [];
  try {
    const colRef = collection(db, AFTER_DARK_COLLECTION);
    const q = query(colRef, orderBy('createdAt', 'desc'));
    const snap = await getDocs(q);
    if (!snap.empty) {
      snap.forEach((d) => {
        const data = d.data() as any;
        items.push({
          ...data,
          id: d.id,
          thumbnailUrl: data.thumbnailUrl || data.poster,
          originalFileHostUrl: data.originalFileHostUrl || data.videoUrl || '',
          convertedEmbedUrl: data.convertedEmbedUrl || data.videoUrl || ''
        });
      });
    }
  } catch {
    // Fallback to local
  }

  const local = getLocalAfterDark();
  if (local.length > 0) {
    const map = new Map<string, AfterDarkItem>();
    local.forEach((i) => map.set(i.id, i));
    items.forEach((i) => map.set(i.id, i));
    items = Array.from(map.values());
  }

  if (items.length === 0) {
    items = DEFAULT_SEED_AFTER_DARK;
    setLocalAfterDark(items);
  }

  items.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  return items;
}

export async function saveAfterDarkItem(item: AfterDarkItem): Promise<void> {
  const updatedItem = {
    ...item,
    thumbnailUrl: item.thumbnailUrl || item.poster,
    originalFileHostUrl: item.originalFileHostUrl || item.videoUrl || '',
    convertedEmbedUrl: item.convertedEmbedUrl || item.videoUrl || '',
    updatedAt: new Date().toISOString()
  };

  const current = getLocalAfterDark();
  const index = current.findIndex((i) => i.id === updatedItem.id);
  if (index >= 0) {
    current[index] = updatedItem;
  } else {
    current.unshift(updatedItem);
  }
  setLocalAfterDark(current);

  try {
    const docRef = doc(db, AFTER_DARK_COLLECTION, updatedItem.id);
    await setDoc(docRef, updatedItem, { merge: true });
  } catch (e) {
    console.warn('Firestore saveAfterDarkItem fallback to local:', e);
  }
}

export async function deleteAfterDarkItem(id: string): Promise<void> {
  const current = getLocalAfterDark();
  const filtered = current.filter((i) => i.id !== id);
  setLocalAfterDark(filtered);

  try {
    const docRef = doc(db, AFTER_DARK_COLLECTION, id);
    await deleteDoc(docRef);
  } catch (e) {
    console.warn('Firestore deleteAfterDarkItem fallback:', e);
  }
}
