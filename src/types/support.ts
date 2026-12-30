export type SupportWidgetPosition = 'bottom-right' | 'bottom-left';

export interface SupportSettings {
  id: 'global';
  widgetEnabled: boolean;
  liveChatEnabled: boolean;
  adminOnline: boolean;
  supportEmail: string;
  communityUrl: string;
  faqUrl: string;
  contactSupportUrl: string;
  welcomeMessage: string;
  offlineMessage: string;
  widgetPosition: SupportWidgetPosition;
  notifyOnNewMessage: boolean;
  notifySoundEnabled: boolean;
  updatedAtMs?: number;
}

export const DEFAULT_SUPPORT_SETTINGS: SupportSettings = {
  id: 'global',
  widgetEnabled: true,
  liveChatEnabled: true,
  adminOnline: true,
  supportEmail: 'support@cineverse.app',
  communityUrl: '/world-cinema',
  faqUrl: '#faq',
  contactSupportUrl: '#contact-form',
  welcomeMessage: "We're here to help! 💜",
  offlineMessage:
    "Our support team is currently offline. Send a message and we'll reply as soon as we're back!",
  widgetPosition: 'bottom-right',
  notifyOnNewMessage: true,
  notifySoundEnabled: true
};

export type ConversationStatus = 'open' | 'resolved';
export type SupportSenderType = 'visitor' | 'admin';
export type SupportVisitorType = 'member' | 'guest';

export interface SupportConversation {
  id: string;
  visitorUid: string | null;
  visitorName: string;
  visitorEmail: string;
  visitorType: SupportVisitorType;
  status: ConversationStatus;
  lastMessageText: string;
  lastMessageSender: SupportSenderType;
  messageCount: number;
  unreadCount: number;
  unreadForVisitor: boolean;
  adminLastReadSeq: number;
  visitorLastReadSeq: number;
  visitorOnline: boolean;
  lastMessageAtMs: number;
  visitorLastActiveAtMs: number;
  createdAtMs: number;
  updatedAtMs: number;
}

export interface SupportMessage {
  id: string;
  conversationId: string;
  seq: number;
  senderType: SupportSenderType;
  senderName: string;
  senderUid: string | null;
  visitorUid: string | null;
  text: string;
  createdAtMs: number;
}

export type ContactRequestStatus = 'unread' | 'read' | 'archived';

export interface SupportContactRequest {
  id: string;
  name: string;
  email: string;
  subject: string;
  category: string;
  message: string;
  status: ContactRequestStatus;
  visitorUid: string | null;
  createdAtMs: number;
  updatedAtMs: number;
}

export interface LocalSupportSession {
  conversationId: string;
  visitorName: string;
  visitorEmail: string;
  visitorUid: string | null;
}
