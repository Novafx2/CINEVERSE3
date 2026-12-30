import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where
} from 'firebase/firestore';
import { db } from '../lib/firebase';
import { handleFirestoreError, OperationType } from './watchProgressService';
import {
  ContactRequestStatus,
  ConversationStatus,
  DEFAULT_SUPPORT_SETTINGS,
  LocalSupportSession,
  SupportContactRequest,
  SupportConversation,
  SupportMessage,
  SupportSettings
} from '../types/support';
import { getSafeNotificationPermission } from '../utils/safeBrowser';

const SUPPORT_SESSION_STORAGE_KEY = 'cineverse_support_chat_session_v1';
const CHAT_RATE_LIMIT_KEY = 'cineverse_support_msg_timestamps_v1';
const CONTACT_RATE_LIMIT_KEY = 'cineverse_support_contact_timestamps_v1';

function toMillis(val: unknown, fallback = Date.now()): number {
  if (!val) return fallback;
  if (val instanceof Timestamp) return val.toMillis();
  if (typeof (val as { toMillis?: () => number }).toMillis === 'function') {
    return (val as { toMillis: () => number }).toMillis();
  }
  if (typeof val === 'number' && Number.isFinite(val)) return val;
  if (typeof val === 'string') {
    const parsed = Date.parse(val);
    if (!Number.isNaN(parsed)) return parsed;
  }
  return fallback;
}

function generateCryptoId(prefix: string, length = 32): string {
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
  const bytes = new Uint8Array(length);
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < length; i++) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  let token = '';
  for (let i = 0; i < length; i++) {
    token += alphabet[bytes[i] % alphabet.length];
  }
  return `${prefix}${token}`;
}

export function sanitizeSupportInput(raw: string, maxLength: number, allowNewlines = false): string {
  if (typeof raw !== 'string') return '';
  const cleaned = allowNewlines
    ? raw.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '').replace(/\r\n/g, '\n')
    : raw.replace(/[\u0000-\u001F\u007F]/g, ' ').replace(/\s+/g, ' ');
  return cleaned.trim().slice(0, maxLength);
}

export function isValidSupportEmail(email: string): boolean {
  const trimmed = email.trim();
  if (trimmed.length < 3 || trimmed.length > 180) return false;
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(trimmed);
}

export function isSafeNavigationUrl(url: string): boolean {
  const trimmed = url.trim();
  if (!trimmed) return false;
  if (trimmed.startsWith('/') || trimmed.startsWith('#')) return true;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:' || parsed.protocol === 'mailto:';
  } catch {
    return false;
  }
}

function checkSlidingRateLimit(
  storageKey: string,
  minIntervalMs: number,
  windowMs: number,
  maxInWindow: number
): string | null {
  if (typeof window === 'undefined') return null;
  try {
    const now = Date.now();
    const raw = localStorage.getItem(storageKey);
    const parsed: number[] = raw ? JSON.parse(raw) : [];
    const recent = Array.isArray(parsed)
      ? parsed.filter((ts) => typeof ts === 'number' && now - ts < windowMs)
      : [];

    const last = recent[recent.length - 1];
    if (last && now - last < minIntervalMs) {
      const waitSec = Math.max(1, Math.ceil((minIntervalMs - (now - last)) / 1000));
      return `Please wait ${waitSec}s before sending another message.`;
    }
    if (recent.length >= maxInWindow) {
      return 'Too many requests in a short time. Please wait a moment and try again.';
    }

    recent.push(now);
    localStorage.setItem(storageKey, JSON.stringify(recent));
    return null;
  } catch {
    return null;
  }
}

export function readLocalSupportSession(): LocalSupportSession | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = localStorage.getItem(SUPPORT_SESSION_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<LocalSupportSession>;
    if (
      typeof parsed.conversationId === 'string' &&
      /^[a-zA-Z0-9_\-]{28,128}$/.test(parsed.conversationId) &&
      typeof parsed.visitorName === 'string' &&
      typeof parsed.visitorEmail === 'string'
    ) {
      return {
        conversationId: parsed.conversationId,
        visitorName: parsed.visitorName,
        visitorEmail: parsed.visitorEmail,
        visitorUid: typeof parsed.visitorUid === 'string' ? parsed.visitorUid : null
      };
    }
    return null;
  } catch {
    return null;
  }
}

export function writeLocalSupportSession(session: LocalSupportSession): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(SUPPORT_SESSION_STORAGE_KEY, JSON.stringify(session));
  } catch {
    // Ignore storage quota errors
  }
}

export function clearLocalSupportSession(): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.removeItem(SUPPORT_SESSION_STORAGE_KEY);
  } catch {
    // Ignore storage errors
  }
}

function normalizeSettings(data: Record<string, any> | undefined): SupportSettings {
  if (!data) return { ...DEFAULT_SUPPORT_SETTINGS };
  return {
    id: 'global',
    widgetEnabled: typeof data.widgetEnabled === 'boolean' ? data.widgetEnabled : true,
    liveChatEnabled: typeof data.liveChatEnabled === 'boolean' ? data.liveChatEnabled : true,
    adminOnline: typeof data.adminOnline === 'boolean' ? data.adminOnline : true,
    supportEmail:
      typeof data.supportEmail === 'string' && data.supportEmail.trim()
        ? data.supportEmail.trim()
        : DEFAULT_SUPPORT_SETTINGS.supportEmail,
    communityUrl:
      typeof data.communityUrl === 'string' ? data.communityUrl.trim() : DEFAULT_SUPPORT_SETTINGS.communityUrl,
    faqUrl: typeof data.faqUrl === 'string' ? data.faqUrl.trim() : DEFAULT_SUPPORT_SETTINGS.faqUrl,
    contactSupportUrl:
      typeof data.contactSupportUrl === 'string'
        ? data.contactSupportUrl.trim()
        : DEFAULT_SUPPORT_SETTINGS.contactSupportUrl,
    welcomeMessage:
      typeof data.welcomeMessage === 'string' && data.welcomeMessage.trim()
        ? data.welcomeMessage.trim()
        : DEFAULT_SUPPORT_SETTINGS.welcomeMessage,
    offlineMessage:
      typeof data.offlineMessage === 'string' && data.offlineMessage.trim()
        ? data.offlineMessage.trim()
        : DEFAULT_SUPPORT_SETTINGS.offlineMessage,
    widgetPosition: data.widgetPosition === 'bottom-left' ? 'bottom-left' : 'bottom-right',
    notifyOnNewMessage: typeof data.notifyOnNewMessage === 'boolean' ? data.notifyOnNewMessage : true,
    notifySoundEnabled: typeof data.notifySoundEnabled === 'boolean' ? data.notifySoundEnabled : true,
    updatedAtMs: toMillis(data.updatedAt)
  };
}

function normalizeConversation(id: string, data: Record<string, any>): SupportConversation {
  return {
    id,
    visitorUid: typeof data.visitorUid === 'string' ? data.visitorUid : null,
    visitorName: String(data.visitorName || 'Visitor'),
    visitorEmail: String(data.visitorEmail || ''),
    visitorType: data.visitorType === 'member' ? 'member' : 'guest',
    status: data.status === 'resolved' ? 'resolved' : 'open',
    lastMessageText: String(data.lastMessageText || ''),
    lastMessageSender: data.lastMessageSender === 'admin' ? 'admin' : 'visitor',
    messageCount: typeof data.messageCount === 'number' ? data.messageCount : 0,
    unreadCount: typeof data.unreadCount === 'number' ? data.unreadCount : 0,
    unreadForVisitor: Boolean(data.unreadForVisitor),
    adminLastReadSeq: typeof data.adminLastReadSeq === 'number' ? data.adminLastReadSeq : 0,
    visitorLastReadSeq: typeof data.visitorLastReadSeq === 'number' ? data.visitorLastReadSeq : 0,
    visitorOnline: Boolean(data.visitorOnline),
    lastMessageAtMs: toMillis(data.lastMessageAt),
    visitorLastActiveAtMs: toMillis(data.visitorLastActiveAt),
    createdAtMs: toMillis(data.createdAt),
    updatedAtMs: toMillis(data.updatedAt)
  };
}

function normalizeMessage(id: string, data: Record<string, any>): SupportMessage {
  return {
    id,
    conversationId: String(data.conversationId || ''),
    seq: typeof data.seq === 'number' ? data.seq : 0,
    senderType: data.senderType === 'admin' ? 'admin' : 'visitor',
    senderName: String(data.senderName || 'Support'),
    senderUid: typeof data.senderUid === 'string' ? data.senderUid : null,
    visitorUid: typeof data.visitorUid === 'string' ? data.visitorUid : null,
    text: String(data.text || ''),
    createdAtMs: toMillis(data.createdAt)
  };
}

function normalizeContactRequest(id: string, data: Record<string, any>): SupportContactRequest {
  return {
    id,
    name: String(data.name || ''),
    email: String(data.email || ''),
    subject: String(data.subject || ''),
    category: String(data.category || 'General Inquiry'),
    message: String(data.message || ''),
    status:
      data.status === 'read' || data.status === 'archived' ? data.status : 'unread',
    visitorUid: typeof data.visitorUid === 'string' ? data.visitorUid : null,
    createdAtMs: toMillis(data.createdAt),
    updatedAtMs: toMillis(data.updatedAt)
  };
}

function createSharedSnapshot<T>(
  subscribeUnderlying: (emit: (val: T) => void) => () => void
): (onData: (val: T) => void) => () => void {
  const listeners = new Set<(val: T) => void>();
  let unsub: (() => void) | null = null;
  let hasLatest = false;
  let latestValue: T | undefined;

  return (onData: (val: T) => void) => {
    listeners.add(onData);
    if (hasLatest) {
      onData(latestValue as T);
    }
    if (!unsub) {
      unsub = subscribeUnderlying((val) => {
        hasLatest = true;
        latestValue = val;
        listeners.forEach((cb) => cb(val));
      });
    }
    return () => {
      listeners.delete(onData);
      if (listeners.size === 0 && unsub) {
        unsub();
        unsub = null;
        hasLatest = false;
        latestValue = undefined;
      }
    };
  };
}

const subscribeSupportSettingsShared = createSharedSnapshot<SupportSettings>((emit) => {
  const ref = doc(db, 'supportSettings', 'global');
  return onSnapshot(
    ref,
    (snap) => {
      if (snap.exists()) {
        emit(normalizeSettings(snap.data() as Record<string, any>));
      } else {
        emit({ ...DEFAULT_SUPPORT_SETTINGS });
      }
    },
    (err) => {
      console.warn('Support settings listener note:', err?.message || err);
      emit({ ...DEFAULT_SUPPORT_SETTINGS });
    }
  );
});

export function subscribeSupportSettings(
  onData: (settings: SupportSettings) => void
): () => void {
  return subscribeSupportSettingsShared(onData);
}

export async function saveSupportSettings(settings: Omit<SupportSettings, 'updatedAtMs'>): Promise<void> {
  const path = 'supportSettings/global';
  const cleanEmail = sanitizeSupportInput(settings.supportEmail, 180);
  if (!isValidSupportEmail(cleanEmail)) {
    throw new Error('Please provide a valid support email address.');
  }

  const payload = {
    id: 'global',
    widgetEnabled: Boolean(settings.widgetEnabled),
    liveChatEnabled: Boolean(settings.liveChatEnabled),
    adminOnline: Boolean(settings.adminOnline),
    supportEmail: cleanEmail,
    communityUrl: sanitizeSupportInput(settings.communityUrl || '/world-cinema', 500),
    faqUrl: sanitizeSupportInput(settings.faqUrl || '#faq', 500),
    contactSupportUrl: sanitizeSupportInput(settings.contactSupportUrl || '#contact-form', 500),
    welcomeMessage:
      sanitizeSupportInput(settings.welcomeMessage, 300) || DEFAULT_SUPPORT_SETTINGS.welcomeMessage,
    offlineMessage:
      sanitizeSupportInput(settings.offlineMessage, 400) || DEFAULT_SUPPORT_SETTINGS.offlineMessage,
    widgetPosition: settings.widgetPosition === 'bottom-left' ? 'bottom-left' : 'bottom-right',
    notifyOnNewMessage: Boolean(settings.notifyOnNewMessage),
    notifySoundEnabled: Boolean(settings.notifySoundEnabled),
    updatedAt: serverTimestamp()
  };

  try {
    await setDoc(doc(db, 'supportSettings', 'global'), payload);
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
    throw err;
  }
}

export function subscribeConversationDoc(
  conversationId: string,
  onData: (conv: SupportConversation | null) => void,
  onError?: (code: string) => void
): () => void {
  const trimmedId = (conversationId || '').trim();
  if (!/^[a-zA-Z0-9_\-]{28,128}$/.test(trimmedId)) {
    onData(null);
    return () => {};
  }
  const path = `supportConversations/${trimmedId}`;
  return onSnapshot(
    doc(db, 'supportConversations', trimmedId),
    (snap) => {
      if (!snap.exists()) {
        onData(null);
        return;
      }
      onData(normalizeConversation(snap.id, snap.data() as Record<string, any>));
    },
    (err: unknown) => {
      handleFirestoreError(err, OperationType.GET, path);
      const code =
        err && typeof err === 'object' && 'code' in err && typeof (err as { code?: unknown }).code === 'string'
          ? (err as { code: string }).code
          : 'unknown';
      onError?.(code);
      onData(null);
    }
  );
}

export async function findLatestMemberConversation(
  visitorUid: string
): Promise<SupportConversation | null> {
  const path = 'supportConversations';
  try {
    const q = query(
      collection(db, path),
      where('visitorUid', '==', visitorUid),
      limit(10)
    );
    const snap = await getDocs(q);
    if (snap.empty) return null;
    const list = snap.docs.map((d) =>
      normalizeConversation(d.id, d.data() as Record<string, any>)
    );
    list.sort((a, b) => b.updatedAtMs - a.updatedAtMs);
    return list[0] || null;
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
    return null;
  }
}

/**
 * Fetches messages sequentially by deterministic ID (`{conversationId}_m_{seq}`)
 * so both guests and signed-in visitors receive permanent admin replies safely
 * without opening unauthorized collection-wide list queries.
 */
export async function fetchConversationMessagesByRange(
  conversationId: string,
  fromSeq: number,
  toSeq: number
): Promise<SupportMessage[]> {
  if (!conversationId || toSeq < fromSeq || fromSeq < 1) return [];
  const start = Math.max(1, fromSeq);
  const end = Math.min(toSeq, start + 199);
  const seqs: number[] = [];
  for (let s = start; s <= end; s++) {
    seqs.push(s);
  }

  const docs = await Promise.all(
    seqs.map(async (seq) => {
      const msgId = `${conversationId}_m_${seq}`;
      try {
        const snap = await getDoc(doc(db, 'supportMessages', msgId));
        if (!snap.exists()) return null;
        return normalizeMessage(snap.id, snap.data() as Record<string, any>);
      } catch (err) {
        handleFirestoreError(err, OperationType.GET, `supportMessages/${msgId}`);
        return null;
      }
    })
  );

  return docs
    .filter((item): item is SupportMessage => item !== null)
    .sort((a, b) => a.seq - b.seq);
}

export async function startSupportConversationAndSendFirstMessage(params: {
  visitorName: string;
  visitorEmail: string;
  visitorUid: string | null;
  text: string;
}): Promise<SupportConversation> {
  const cleanName = sanitizeSupportInput(params.visitorName, 100);
  const cleanEmail = sanitizeSupportInput(params.visitorEmail, 180);
  const cleanText = sanitizeSupportInput(params.text, 1500, true);

  if (cleanName.length < 1) {
    throw new Error('Please enter your name.');
  }
  if (!isValidSupportEmail(cleanEmail)) {
    throw new Error('Please enter a valid email address.');
  }
  if (cleanText.length < 1) {
    throw new Error('Please write a message to start the chat.');
  }

  const rateError = checkSlidingRateLimit(CHAT_RATE_LIMIT_KEY, 1200, 30_000, 8);
  if (rateError) {
    throw new Error(rateError);
  }

  const conversationId = generateCryptoId('conv_', 32);
  const messageId = `${conversationId}_m_1`;
  const visitorUid = params.visitorUid || null;
  const visitorType = visitorUid ? 'member' : 'guest';
  const convRef = doc(db, 'supportConversations', conversationId);
  const msgRef = doc(db, 'supportMessages', messageId);

  try {
    await runTransaction(db, async (tx) => {
      tx.set(convRef, {
        id: conversationId,
        visitorUid,
        visitorName: cleanName,
        visitorEmail: cleanEmail,
        visitorType,
        status: 'open',
        lastMessageText: cleanText.slice(0, 500),
        lastMessageSender: 'visitor',
        messageCount: 1,
        unreadCount: 1,
        unreadForVisitor: false,
        adminLastReadSeq: 0,
        visitorLastReadSeq: 1,
        visitorOnline: true,
        lastMessageAt: serverTimestamp(),
        visitorLastActiveAt: serverTimestamp(),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp()
      });

      tx.set(msgRef, {
        id: messageId,
        conversationId,
        seq: 1,
        senderType: 'visitor',
        senderName: cleanName,
        senderUid: visitorUid,
        visitorUid,
        text: cleanText,
        createdAt: serverTimestamp()
      });
    });

    writeLocalSupportSession({
      conversationId,
      visitorName: cleanName,
      visitorEmail: cleanEmail,
      visitorUid
    });

    return {
      id: conversationId,
      visitorUid,
      visitorName: cleanName,
      visitorEmail: cleanEmail,
      visitorType,
      status: 'open',
      lastMessageText: cleanText.slice(0, 500),
      lastMessageSender: 'visitor',
      messageCount: 1,
      unreadCount: 1,
      unreadForVisitor: false,
      adminLastReadSeq: 0,
      visitorLastReadSeq: 1,
      visitorOnline: true,
      lastMessageAtMs: Date.now(),
      visitorLastActiveAtMs: Date.now(),
      createdAtMs: Date.now(),
      updatedAtMs: Date.now()
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `supportConversations/${conversationId}`);
    throw err;
  }
}

export async function sendVisitorMessage(params: {
  conversationId: string;
  visitorName: string;
  visitorUid: string | null;
  text: string;
}): Promise<number> {
  const cleanText = sanitizeSupportInput(params.text, 1500, true);
  if (!cleanText) {
    throw new Error('Please enter a message before sending.');
  }

  const rateError = checkSlidingRateLimit(CHAT_RATE_LIMIT_KEY, 1200, 30_000, 8);
  if (rateError) {
    throw new Error(rateError);
  }

  const convRef = doc(db, 'supportConversations', params.conversationId);
  const cleanName = sanitizeSupportInput(params.visitorName, 100) || 'Visitor';

  try {
    const newSeq = await runTransaction(db, async (tx) => {
      const snap = await tx.get(convRef);
      if (!snap.exists()) {
        throw new Error('This support conversation could not be found.');
      }
      const data = snap.data() as Record<string, any>;
      const nextSeq = (typeof data.messageCount === 'number' ? data.messageCount : 0) + 1;
      const nextUnread = (typeof data.unreadCount === 'number' ? data.unreadCount : 0) + 1;
      const msgVisitorUid = typeof data.visitorUid === 'string' ? data.visitorUid : null;
      const msgId = `${params.conversationId}_m_${nextSeq}`;

      tx.update(convRef, {
        status: 'open',
        lastMessageText: cleanText.slice(0, 500),
        lastMessageSender: 'visitor',
        lastMessageAt: serverTimestamp(),
        messageCount: nextSeq,
        unreadCount: nextUnread,
        visitorLastReadSeq: nextSeq,
        visitorOnline: true,
        visitorLastActiveAt: serverTimestamp(),
        updatedAt: serverTimestamp()
      });

      tx.set(doc(db, 'supportMessages', msgId), {
        id: msgId,
        conversationId: params.conversationId,
        seq: nextSeq,
        senderType: 'visitor',
        senderName: cleanName,
        senderUid: msgVisitorUid ? params.visitorUid || null : null,
        visitorUid: msgVisitorUid,
        text: cleanText,
        createdAt: serverTimestamp()
      });

      return nextSeq;
    });

    return newSeq;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `supportConversations/${params.conversationId}`);
    throw err;
  }
}

export async function markConversationReadByVisitor(
  conversationId: string,
  messageCount: number
): Promise<void> {
  const path = `supportConversations/${conversationId}`;
  try {
    await updateDoc(doc(db, 'supportConversations', conversationId), {
      unreadForVisitor: false,
      visitorLastReadSeq: Math.max(0, messageCount),
      visitorOnline: true,
      visitorLastActiveAt: serverTimestamp(),
      updatedAt: serverTimestamp()
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

const subscribeAllConversationsAdminShared = createSharedSnapshot<SupportConversation[]>(
  (emit) => {
    const path = 'supportConversations';
    const q = query(collection(db, path), orderBy('lastMessageAt', 'desc'), limit(120));
    return onSnapshot(
      q,
      (snap) => {
        const items = snap.docs.map((d) =>
          normalizeConversation(d.id, d.data() as Record<string, any>)
        );
        emit(items);
      },
      (err) => {
        handleFirestoreError(err, OperationType.LIST, path);
      }
    );
  }
);

export function subscribeAllConversationsAdmin(
  onData: (conversations: SupportConversation[]) => void
): () => void {
  return subscribeAllConversationsAdminShared(onData);
}

export function subscribeAdminConversationMessages(
  conversationId: string,
  onData: (messages: SupportMessage[]) => void
): () => void {
  const path = 'supportMessages';
  const q = query(
    collection(db, path),
    where('conversationId', '==', conversationId),
    limit(250)
  );
  return onSnapshot(
    q,
    (snap) => {
      const msgs = snap.docs
        .map((d) => normalizeMessage(d.id, d.data() as Record<string, any>))
        .sort((a, b) => a.seq - b.seq);
      onData(msgs);
    },
    (err) => {
      handleFirestoreError(err, OperationType.LIST, path);
    }
  );
}

export async function sendAdminReply(params: {
  conversationId: string;
  adminName: string;
  adminUid: string;
  text: string;
}): Promise<number> {
  const cleanText = sanitizeSupportInput(params.text, 1500, true);
  if (!cleanText) {
    throw new Error('Reply cannot be empty.');
  }
  const cleanAdminName = sanitizeSupportInput(params.adminName, 100) || 'CINEVERSE Support';
  const convRef = doc(db, 'supportConversations', params.conversationId);

  try {
    const newSeq = await runTransaction(db, async (tx) => {
      const snap = await tx.get(convRef);
      if (!snap.exists()) {
        throw new Error('Conversation no longer exists.');
      }
      const data = snap.data() as Record<string, any>;
      const nextSeq = (typeof data.messageCount === 'number' ? data.messageCount : 0) + 1;
      const visitorUid = typeof data.visitorUid === 'string' ? data.visitorUid : null;
      const msgId = `${params.conversationId}_m_${nextSeq}`;

      tx.update(convRef, {
        lastMessageText: cleanText.slice(0, 500),
        lastMessageSender: 'admin',
        lastMessageAt: serverTimestamp(),
        messageCount: nextSeq,
        unreadCount: 0,
        unreadForVisitor: true,
        adminLastReadSeq: nextSeq,
        updatedAt: serverTimestamp()
      });

      tx.set(doc(db, 'supportMessages', msgId), {
        id: msgId,
        conversationId: params.conversationId,
        seq: nextSeq,
        senderType: 'admin',
        senderName: cleanAdminName,
        senderUid: params.adminUid,
        visitorUid,
        text: cleanText,
        createdAt: serverTimestamp()
      });

      return nextSeq;
    });

    return newSeq;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `supportConversations/${params.conversationId}`);
    throw err;
  }
}

export async function markConversationReadByAdmin(
  conversationId: string,
  messageCount: number
): Promise<void> {
  const path = `supportConversations/${conversationId}`;
  try {
    await updateDoc(doc(db, 'supportConversations', conversationId), {
      unreadCount: 0,
      adminLastReadSeq: Math.max(0, messageCount),
      updatedAt: serverTimestamp()
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function updateConversationStatus(
  conversationId: string,
  status: ConversationStatus
): Promise<void> {
  const path = `supportConversations/${conversationId}`;
  try {
    await updateDoc(doc(db, 'supportConversations', conversationId), {
      status,
      updatedAt: serverTimestamp()
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
    throw err;
  }
}

export async function submitContactSupportRequest(params: {
  name: string;
  email: string;
  subject: string;
  category: string;
  message: string;
  visitorUid: string | null;
  honeypot?: string;
}): Promise<string> {
  if (params.honeypot && params.honeypot.trim().length > 0) {
    throw new Error('Submission rejected.');
  }

  const cleanName = sanitizeSupportInput(params.name, 100);
  const cleanEmail = sanitizeSupportInput(params.email, 180);
  const cleanSubject = sanitizeSupportInput(params.subject, 140);
  const cleanCategory = sanitizeSupportInput(params.category || 'General Inquiry', 60);
  const cleanMessage = sanitizeSupportInput(params.message, 2000, true);

  if (cleanName.length < 2) {
    throw new Error('Please enter your name (at least 2 characters).');
  }
  if (!isValidSupportEmail(cleanEmail)) {
    throw new Error('Please enter a valid email address.');
  }
  if (cleanSubject.length < 2) {
    throw new Error('Please provide a brief subject.');
  }
  if (cleanMessage.length < 5) {
    throw new Error('Please describe how we can help (at least 5 characters).');
  }

  const rateError = checkSlidingRateLimit(CONTACT_RATE_LIMIT_KEY, 15_000, 600_000, 3);
  if (rateError) {
    throw new Error(rateError);
  }

  const requestId = generateCryptoId('req_', 24);
  const path = `supportContactRequests/${requestId}`;
  try {
    await setDoc(doc(db, 'supportContactRequests', requestId), {
      id: requestId,
      name: cleanName,
      email: cleanEmail,
      subject: cleanSubject,
      category: cleanCategory,
      message: cleanMessage,
      status: 'unread',
      visitorUid: params.visitorUid || null,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp()
    });
    return requestId;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
    throw err;
  }
}

const subscribeContactRequestsAdminShared = createSharedSnapshot<SupportContactRequest[]>(
  (emit) => {
    const path = 'supportContactRequests';
    const q = query(collection(db, path), orderBy('createdAt', 'desc'), limit(120));
    return onSnapshot(
      q,
      (snap) => {
        const items = snap.docs.map((d) =>
          normalizeContactRequest(d.id, d.data() as Record<string, any>)
        );
        emit(items);
      },
      (err) => {
        handleFirestoreError(err, OperationType.LIST, path);
      }
    );
  }
);

export function subscribeContactRequestsAdmin(
  onData: (requests: SupportContactRequest[]) => void
): () => void {
  return subscribeContactRequestsAdminShared(onData);
}

export async function updateContactRequestStatus(
  requestId: string,
  status: ContactRequestStatus
): Promise<void> {
  const path = `supportContactRequests/${requestId}`;
  try {
    await updateDoc(doc(db, 'supportContactRequests', requestId), {
      status,
      updatedAt: serverTimestamp()
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
    throw err;
  }
}

export async function deleteContactRequest(requestId: string): Promise<void> {
  const path = `supportContactRequests/${requestId}`;
  try {
    await deleteDoc(doc(db, 'supportContactRequests', requestId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
    throw err;
  }
}

export function playSupportNotificationChime(): void {
  if (typeof window === 'undefined') return;
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(660, now);
    osc.frequency.exponentialRampToValueAtTime(880, now + 0.12);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.exponentialRampToValueAtTime(0.06, now + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.23);
    setTimeout(() => {
      void ctx.close().catch(() => {});
    }, 350);
  } catch {
    // Ignore audio context autoplay restrictions
  }
}

export function triggerSupportBrowserNotification(title: string, body: string): void {
  if (getSafeNotificationPermission() !== 'granted') return;
  try {
    const n = new Notification(title, {
      body: body.slice(0, 140),
      icon: '/icon-192.png'
    });
    setTimeout(() => n.close(), 6000);
  } catch {
    // Ignore notification display failures
  }
}

export function formatSupportTimestamp(ms: number): string {
  if (!ms) return '';
  try {
    return new Date(ms).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  } catch {
    return '';
  }
}

export function formatSupportRelativeTime(ms: number): string {
  if (!ms) return '';
  const diffSec = Math.max(0, Math.floor((Date.now() - ms) / 1000));
  if (diffSec < 60) return 'Just now';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHours = Math.floor(diffMin / 60);
  if (diffHours < 24) return `${diffHours}h ago`;
  const diffDays = Math.floor(diffHours / 24);
  if (diffDays < 7) return `${diffDays}d ago`;
  return new Date(ms).toLocaleDateString();
}
