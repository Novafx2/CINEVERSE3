import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  query,
  setDoc,
  where,
  writeBatch
} from 'firebase/firestore';
import { auth, db } from '../lib/firebase';
import { LiveVerificationResult, TvChannel, TvCountry } from '../types/tvChannel';
import { slugifyCountryName } from '../utils/tvChannelLinks';

const COUNTRIES_COLLECTION = 'tvCountries';
const CHANNELS_COLLECTION = 'tvChannels';

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write'
}

interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId: string | undefined;
    email: string | null | undefined;
    emailVerified: boolean | undefined;
    isAnonymous: boolean | undefined;
  };
}

function handleFirestoreError(error: unknown, operationType: OperationType, path: string | null): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    operationType,
    path,
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous
    }
  };
  console.error('Firestore Error:', JSON.stringify(errInfo));
  throw new Error(error instanceof Error ? error.message : 'Firestore operation failed');
}

function stripUndefined<T extends Record<string, any>>(obj: T): T {
  return Object.fromEntries(
    Object.entries(obj).filter(([, value]) => value !== undefined)
  ) as T;
}

export function buildSafeTvDocId(base: string, fallbackPrefix: string): string {
  const slug = slugifyCountryName(base).replace(/[^a-zA-Z0-9_-]/g, '-');
  if (slug.length >= 2) return slug.slice(0, 100);
  return `${fallbackPrefix}-${Date.now()}`;
}

export async function fetchTvCountries(includeDisabled = false): Promise<TvCountry[]> {
  try {
    const colRef = collection(db, COUNTRIES_COLLECTION);
    const q = includeDisabled ? colRef : query(colRef, where('enabled', '==', true));
    const snap = await getDocs(q);
    const list: TvCountry[] = [];
    snap.forEach((docSnap) => {
      const data = docSnap.data() as TvCountry;
      list.push({
        ...data,
        id: docSnap.id,
        order: typeof data.order === 'number' ? data.order : 0,
        enabled: Boolean(data.enabled)
      });
    });
    list.sort((a, b) => a.order - b.order || a.name.localeCompare(b.name));
    return list;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, COUNTRIES_COLLECTION);
  }
}

export async function fetchTvChannels(
  includeDisabled = false,
  countryId?: string
): Promise<TvChannel[]> {
  try {
    const colRef = collection(db, CHANNELS_COLLECTION);
    let q;
    if (includeDisabled) {
      q = countryId ? query(colRef, where('countryId', '==', countryId)) : colRef;
    } else {
      q = query(colRef, where('enabled', '==', true));
    }

    const snap = await getDocs(q);
    const list: TvChannel[] = [];
    snap.forEach((docSnap) => {
      const data = docSnap.data() as TvChannel;
      if (!includeDisabled && countryId && data.countryId !== countryId) {
        return;
      }
      list.push({
        ...data,
        id: docSnap.id,
        liveVerified: Boolean(data.liveVerified),
        order: typeof data.order === 'number' ? data.order : 0,
        enabled: Boolean(data.enabled)
      });
    });
    list.sort((a, b) => a.order - b.order || a.name.localeCompare(b.name));
    return list;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, CHANNELS_COLLECTION);
  }
}

export async function saveTvCountry(country: TvCountry, isNew = false): Promise<void> {
  const docId = country.id.trim();
  const path = `${COUNTRIES_COLLECTION}/${docId}`;
  try {
    const now = new Date().toISOString();
    const payload = stripUndefined({
      id: docId,
      name: country.name.trim(),
      slug: (country.slug || slugifyCountryName(country.name)).trim(),
      countryCode: country.countryCode?.trim().toUpperCase() || undefined,
      subtitle: country.subtitle?.trim() || undefined,
      flagUrl: country.flagUrl?.trim() || undefined,
      flagPublicId: country.flagPublicId?.trim() || undefined,
      order: Number.isFinite(country.order) ? country.order : 0,
      enabled: Boolean(country.enabled),
      createdAt: country.createdAt || now,
      updatedAt: now
    });
    await setDoc(doc(db, COUNTRIES_COLLECTION, docId), payload);
  } catch (error) {
    handleFirestoreError(error, isNew ? OperationType.CREATE : OperationType.UPDATE, path);
  }
}

export async function deleteTvCountry(countryId: string): Promise<{ deletedChannelsCount: number }> {
  const path = `${COUNTRIES_COLLECTION}/${countryId}`;
  try {
    const channelsSnap = await getDocs(
      query(collection(db, CHANNELS_COLLECTION), where('countryId', '==', countryId))
    );
    const batch = writeBatch(db);
    let deletedChannelsCount = 0;
    channelsSnap.forEach((channelDoc) => {
      batch.delete(channelDoc.ref);
      deletedChannelsCount++;
    });
    batch.delete(doc(db, COUNTRIES_COLLECTION, countryId));
    await batch.commit();
    return { deletedChannelsCount };
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function reorderTvCountries(orderedCountries: TvCountry[]): Promise<void> {
  try {
    const batch = writeBatch(db);
    const now = new Date().toISOString();
    orderedCountries.forEach((c, index) => {
      batch.update(doc(db, COUNTRIES_COLLECTION, c.id), {
        order: index,
        updatedAt: now
      });
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, COUNTRIES_COLLECTION);
  }
}

export async function saveTvChannel(channel: TvChannel, isNew = false): Promise<void> {
  const docId = channel.id.trim();
  const path = `${CHANNELS_COLLECTION}/${docId}`;
  try {
    const now = new Date().toISOString();
    const payload = stripUndefined({
      id: docId,
      countryId: channel.countryId.trim(),
      name: channel.name.trim(),
      description: channel.description.trim(),
      category: channel.category?.trim() || undefined,
      logoUrl: channel.logoUrl?.trim() || undefined,
      logoPublicId: channel.logoPublicId?.trim() || undefined,
      youtubeChannelUrl: channel.youtubeChannelUrl.trim(),
      youtubeLiveUrl: channel.youtubeLiveUrl?.trim() || undefined,
      liveVerified: Boolean(channel.liveVerified),
      liveCheckNote: channel.liveCheckNote?.trim() || undefined,
      lastVerifiedAt: channel.lastVerifiedAt || undefined,
      order: Number.isFinite(channel.order) ? channel.order : 0,
      enabled: Boolean(channel.enabled),
      createdAt: channel.createdAt || now,
      updatedAt: now
    });
    await setDoc(doc(db, CHANNELS_COLLECTION, docId), payload);
  } catch (error) {
    handleFirestoreError(error, isNew ? OperationType.CREATE : OperationType.UPDATE, path);
  }
}

export async function deleteTvChannel(channelId: string): Promise<void> {
  const path = `${CHANNELS_COLLECTION}/${channelId}`;
  try {
    await deleteDoc(doc(db, CHANNELS_COLLECTION, channelId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function reorderTvChannels(orderedChannels: TvChannel[]): Promise<void> {
  try {
    const batch = writeBatch(db);
    const now = new Date().toISOString();
    orderedChannels.forEach((ch, index) => {
      batch.update(doc(db, CHANNELS_COLLECTION, ch.id), {
        order: index,
        updatedAt: now
      });
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, CHANNELS_COLLECTION);
  }
}

export async function verifyTvChannelLiveStream(
  params: { youtubeLiveUrl?: string; youtubeChannelUrl?: string },
  idToken: string
): Promise<LiveVerificationResult> {
  const resp = await fetch('/api/tv/verify-live', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${idToken}`
    },
    body: JSON.stringify({
      youtubeLiveUrl: params.youtubeLiveUrl || '',
      youtubeChannelUrl: params.youtubeChannelUrl || ''
    })
  });

  const contentType = resp.headers.get('content-type') || '';
  if (!contentType.includes('application/json')) {
    return {
      verifiedLive: false,
      status: 'unverifiable',
      reason: 'Live stream verification service is unavailable in this environment.',
      checkedAt: new Date().toISOString()
    };
  }

  const data = await resp.json();
  if (!resp.ok) {
    return {
      verifiedLive: false,
      status: 'unverifiable',
      reason: data?.message || `Live verification failed (${resp.status}).`,
      checkedAt: new Date().toISOString()
    };
  }

  return data as LiveVerificationResult;
}
