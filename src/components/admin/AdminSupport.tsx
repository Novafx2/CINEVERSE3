import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Archive,
  Bell,
  Check,
  CheckCheck,
  CheckCircle2,
  Clock,
  Copy,
  ExternalLink,
  Headphones,
  Inbox,
  Loader2,
  Mail,
  MailOpen,
  MessageSquare,
  RefreshCw,
  RotateCcw,
  Save,
  Search,
  Send,
  Settings as SettingsIcon,
  Trash2,
  Users,
  Volume2,
  Wifi,
  WifiOff
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import {
  getSafeNotificationPermission,
  requestSafeNotificationPermission
} from '../../utils/safeBrowser';
import {
  ContactRequestStatus,
  DEFAULT_SUPPORT_SETTINGS,
  SupportContactRequest,
  SupportConversation,
  SupportMessage,
  SupportSettings
} from '../../types/support';
import {
  deleteContactRequest,
  formatSupportRelativeTime,
  formatSupportTimestamp,
  isValidSupportEmail,
  markConversationReadByAdmin,
  playSupportNotificationChime,
  saveSupportSettings,
  sendAdminReply,
  subscribeAdminConversationMessages,
  subscribeAllConversationsAdmin,
  subscribeContactRequestsAdmin,
  subscribeSupportSettings,
  triggerSupportBrowserNotification,
  updateContactRequestStatus,
  updateConversationStatus
} from '../../services/supportService';

type SupportSubTab = 'inbox' | 'messages' | 'settings';
type ConvFilter = 'all' | 'open' | 'unread' | 'resolved';
type RequestFilter = 'all' | 'unread' | 'read' | 'archived';

const VISITOR_ONLINE_WINDOW_MS = 5 * 60 * 1000;

export const AdminSupport: React.FC = () => {
  const { user, firebaseUser } = useAuth();

  const [subTab, setSubTab] = useState<SupportSubTab>('inbox');
  const [settings, setSettings] = useState<SupportSettings>(DEFAULT_SUPPORT_SETTINGS);
  const [settingsForm, setSettingsForm] = useState<SupportSettings>(DEFAULT_SUPPORT_SETTINGS);
  const [savingSettings, setSavingSettings] = useState(false);

  // Conversations & Messages
  const [conversations, setConversations] = useState<SupportConversation[]>([]);
  const [selectedConvId, setSelectedConvId] = useState<string | null>(null);
  const [convSearch, setConvSearch] = useState('');
  const [convFilter, setConvFilter] = useState<ConvFilter>('all');
  const [messages, setMessages] = useState<SupportMessage[]>([]);
  const [replyText, setReplyText] = useState('');
  const [sendingReply, setSendingReply] = useState(false);
  const [updatingStatus, setUpdatingStatus] = useState(false);

  // Contact Requests
  const [contactRequests, setContactRequests] = useState<SupportContactRequest[]>([]);
  const [selectedRequestId, setSelectedRequestId] = useState<string | null>(null);
  const [requestSearch, setRequestSearch] = useState('');
  const [requestFilter, setRequestFilter] = useState<RequestFilter>('all');

  const [toast, setToast] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [notifPermission, setNotifPermission] = useState<NotificationPermission | 'unsupported'>(() =>
    getSafeNotificationPermission()
  );

  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const prevTotalUnreadRef = useRef<number | null>(null);
  const lastAdminMarkedReadRef = useRef<string>('');

  const showToast = (type: 'success' | 'error', text: string) => {
    setToast({ type, text });
    setTimeout(() => setToast(null), 3500);
  };

  // Subscribe to supportSettings
  useEffect(() => {
    return subscribeSupportSettings((next) => {
      setSettings(next);
      setSettingsForm(next);
    });
  }, []);

  // Subscribe to all live chat conversations
  useEffect(() => {
    return subscribeAllConversationsAdmin((list) => {
      setConversations(list);
      setSelectedConvId((prev) => {
        if (prev && list.some((c) => c.id === prev)) return prev;
        return list[0]?.id || null;
      });
    });
  }, []);

  // Subscribe to contact form submissions
  useEffect(() => {
    return subscribeContactRequestsAdmin((list) => {
      setContactRequests(list);
      setSelectedRequestId((prev) => {
        if (prev && list.some((r) => r.id === prev)) return prev;
        return list[0]?.id || null;
      });
    });
  }, []);

  // Notify admin on newly arriving unread visitor messages
  useEffect(() => {
    const totalUnread = conversations.reduce((acc, c) => acc + (c.unreadCount || 0), 0);
    if (prevTotalUnreadRef.current !== null && totalUnread > prevTotalUnreadRef.current) {
      const latestUnread = conversations.find((c) => c.unreadCount > 0 && c.lastMessageSender === 'visitor');
      if (settings.notifySoundEnabled) {
        playSupportNotificationChime();
      }
      if (settings.notifyOnNewMessage && latestUnread) {
        triggerSupportBrowserNotification(
          `New CINEVERSE Live Chat from ${latestUnread.visitorName}`,
          latestUnread.lastMessageText
        );
      }
    }
    prevTotalUnreadRef.current = totalUnread;
  }, [conversations, settings.notifyOnNewMessage, settings.notifySoundEnabled]);

  const selectedConv = useMemo(
    () => conversations.find((c) => c.id === selectedConvId) || null,
    [conversations, selectedConvId]
  );

  // Subscribe to selected conversation messages in real time
  useEffect(() => {
    if (!selectedConvId) {
      setMessages([]);
      return;
    }
    return subscribeAdminConversationMessages(selectedConvId, (msgs) => {
      setMessages(msgs);
    });
  }, [selectedConvId]);

  const selectedConvMessageCount = selectedConv?.messageCount ?? 0;
  const selectedConvUnreadCount = selectedConv?.unreadCount ?? 0;

  // Mark conversation read when admin opens or views incoming message
  useEffect(() => {
    if (
      subTab === 'inbox' &&
      selectedConvId &&
      selectedConvUnreadCount > 0
    ) {
      const markKey = `${selectedConvId}:${selectedConvMessageCount}:${selectedConvUnreadCount}`;
      if (lastAdminMarkedReadRef.current === markKey) return;
      lastAdminMarkedReadRef.current = markKey;
      void markConversationReadByAdmin(selectedConvId, selectedConvMessageCount);
    }
  }, [subTab, selectedConvId, selectedConvUnreadCount, selectedConvMessageCount]);

  useEffect(() => {
    if (subTab === 'inbox' && messages.length > 0) {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [subTab, messages.length, selectedConvId]);

  const nowMs = Date.now();
  const isVisitorActiveOnline = (c: SupportConversation) =>
    c.visitorOnline && nowMs - (c.visitorLastActiveAtMs || 0) < VISITOR_ONLINE_WINDOW_MS;

  // Live Chat KPIs
  const stats = useMemo(() => {
    const totalConversations = conversations.length;
    const unreadMessages = conversations.reduce((acc, c) => acc + (c.unreadCount || 0), 0);
    const openConversations = conversations.filter((c) => c.status === 'open').length;
    const resolvedConversations = conversations.filter((c) => c.status === 'resolved').length;
    const onlineVisitors = conversations.filter(isVisitorActiveOnline).length;
    const waitingForReply = conversations.filter(
      (c) => c.status === 'open' && c.lastMessageSender === 'visitor'
    ).length;

    return {
      totalConversations,
      unreadMessages,
      openConversations,
      resolvedConversations,
      onlineVisitors,
      waitingForReply
    };
  }, [conversations]);

  const unreadContactCount = useMemo(
    () => contactRequests.filter((r) => r.status === 'unread').length,
    [contactRequests]
  );

  // Filtered conversation list
  const filteredConversations = useMemo(() => {
    const q = convSearch.trim().toLowerCase();
    return conversations.filter((c) => {
      if (convFilter === 'open' && c.status !== 'open') return false;
      if (convFilter === 'resolved' && c.status !== 'resolved') return false;
      if (convFilter === 'unread' && c.unreadCount <= 0) return false;
      if (!q) return true;
      return (
        c.visitorName.toLowerCase().includes(q) ||
        c.visitorEmail.toLowerCase().includes(q) ||
        c.lastMessageText.toLowerCase().includes(q) ||
        c.id.toLowerCase().includes(q)
      );
    });
  }, [conversations, convFilter, convSearch]);

  // Filtered contact messages
  const filteredRequests = useMemo(() => {
    const q = requestSearch.trim().toLowerCase();
    return contactRequests.filter((r) => {
      if (requestFilter !== 'all' && r.status !== requestFilter) return false;
      if (!q) return true;
      return (
        r.name.toLowerCase().includes(q) ||
        r.email.toLowerCase().includes(q) ||
        r.subject.toLowerCase().includes(q) ||
        r.message.toLowerCase().includes(q)
      );
    });
  }, [contactRequests, requestFilter, requestSearch]);

  const selectedRequest = useMemo(
    () => contactRequests.find((r) => r.id === selectedRequestId) || null,
    [contactRequests, selectedRequestId]
  );

  const handleToggleAdminOnline = async () => {
    const nextOnline = !settings.adminOnline;
    try {
      await saveSupportSettings({
        ...settings,
        adminOnline: nextOnline
      });
      showToast(
        'success',
        nextOnline
          ? 'Support status set to Online on the public website.'
          : 'Support status set to Offline (Offline message active).'
      );
    } catch (err: any) {
      showToast('error', err?.message || 'Failed to update availability.');
    }
  };

  const handleSendReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedConv || !firebaseUser?.uid || !replyText.trim()) return;
    setSendingReply(true);
    try {
      await sendAdminReply({
        conversationId: selectedConv.id,
        adminName: user?.name || 'CINEVERSE Support',
        adminUid: firebaseUser.uid,
        text: replyText
      });
      setReplyText('');
    } catch (err: any) {
      showToast('error', err?.message || 'Failed to send reply.');
    } finally {
      setSendingReply(false);
    }
  };

  const handleToggleConversationStatus = async (conv: SupportConversation) => {
    setUpdatingStatus(true);
    const nextStatus = conv.status === 'open' ? 'resolved' : 'open';
    try {
      await updateConversationStatus(conv.id, nextStatus);
      showToast(
        'success',
        nextStatus === 'resolved'
          ? 'Conversation marked as Resolved.'
          : 'Conversation reopened.'
      );
    } catch (err: any) {
      showToast('error', err?.message || 'Could not update conversation status.');
    } finally {
      setUpdatingStatus(false);
    }
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingSettings(true);
    try {
      await saveSupportSettings(settingsForm);
      showToast('success', 'Support settings saved and synchronized with the public widget.');
    } catch (err: any) {
      showToast('error', err?.message || 'Unable to save settings.');
    } finally {
      setSavingSettings(false);
    }
  };

  const handleRequestStatus = async (req: SupportContactRequest, next: ContactRequestStatus) => {
    try {
      await updateContactRequestStatus(req.id, next);
      showToast('success', `Message marked as ${next}.`);
    } catch (err: any) {
      showToast('error', err?.message || 'Failed to update contact message.');
    }
  };

  const handleDeleteRequest = async (req: SupportContactRequest) => {
    try {
      await deleteContactRequest(req.id);
      showToast('success', 'Contact message deleted.');
    } catch (err: any) {
      showToast('error', err?.message || 'Failed to delete contact message.');
    }
  };

  const handleRequestBrowserPermission = async () => {
    const result = await requestSafeNotificationPermission();
    setNotifPermission(result);
    if (result === 'granted') {
      showToast('success', 'Browser alerts enabled for incoming visitor chats.');
    }
  };

  const handleCopy = async (val: string, key: string) => {
    try {
      await navigator.clipboard.writeText(val);
      setCopiedId(key);
      setTimeout(() => setCopiedId(null), 1800);
    } catch {
      // Ignore clipboard failures
    }
  };

  return (
    <div className="flex flex-col gap-6 font-inter">
      {toast && (
        <div
          className={`cv-admin-keep-white fixed top-20 right-6 z-50 px-4 py-3 rounded-2xl font-bold text-xs shadow-2xl flex items-center gap-2 animate-in fade-in duration-200 ${
            toast.type === 'success' ? 'bg-emerald-600 text-white' : 'bg-red-600 text-white'
          }`}
        >
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{toast.text}</span>
        </div>
      )}

      {/* Section Header & Quick Availability Control */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-extrabold cv-admin-text-main tracking-tight flex items-center gap-2.5 font-space-grotesk">
            <div className="w-9 h-9 rounded-xl bg-indigo-500/20 border border-indigo-500/30 flex items-center justify-center text-[#8B5CF6]">
              <Headphones className="w-5 h-5" />
            </div>
            <span>Contact &amp; Support</span>
          </h2>
          <p className="text-xs cv-admin-text-muted mt-1">
            Manage real-time visitor live chats, contact form submissions, and floating widget settings.
          </p>
        </div>

        <div className="flex items-center gap-3 flex-wrap">
          <button
            type="button"
            onClick={handleToggleAdminOnline}
            className={`px-4 py-2.5 rounded-xl text-xs font-bold flex items-center gap-2 border transition-all cursor-pointer ${
              settings.adminOnline
                ? 'bg-emerald-500/15 border-emerald-500/35 text-emerald-400 hover:bg-emerald-500/25'
                : 'bg-amber-500/15 border-amber-500/35 text-amber-400 hover:bg-amber-500/25'
            }`}
          >
            {settings.adminOnline ? (
              <Wifi className="w-3.5 h-3.5" />
            ) : (
              <WifiOff className="w-3.5 h-3.5" />
            )}
            <span>Admin Status: {settings.adminOnline ? 'Online' : 'Offline'}</span>
          </button>

          <button
            type="button"
            onClick={() => setSubTab('settings')}
            className="px-4 py-2.5 rounded-xl cv-admin-btn-secondary text-xs font-semibold flex items-center gap-2 cursor-pointer"
          >
            <SettingsIcon className="w-3.5 h-3.5" />
            <span>Widget: {settings.widgetEnabled ? 'ON' : 'OFF'}</span>
          </button>
        </div>
      </div>

      {/* Subsection Tab Bar */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1 scrollbar-none">
        <button
          type="button"
          onClick={() => setSubTab('inbox')}
          className={`px-4 py-2.5 rounded-xl text-xs font-bold flex items-center gap-2 whitespace-nowrap cursor-pointer ${
            subTab === 'inbox' ? 'cv-admin-btn-primary' : 'cv-admin-btn-secondary'
          }`}
        >
          <MessageSquare className="w-3.5 h-3.5" />
          <span>Live Chat Inbox</span>
          {stats.unreadMessages > 0 && (
            <span className="px-2 py-0.5 rounded-full bg-white/20 text-[10px] font-extrabold tabular-nums">
              {stats.unreadMessages}
            </span>
          )}
        </button>

        <button
          type="button"
          onClick={() => setSubTab('messages')}
          className={`px-4 py-2.5 rounded-xl text-xs font-bold flex items-center gap-2 whitespace-nowrap cursor-pointer ${
            subTab === 'messages' ? 'cv-admin-btn-primary' : 'cv-admin-btn-secondary'
          }`}
        >
          <Inbox className="w-3.5 h-3.5" />
          <span>Contact Messages</span>
          {unreadContactCount > 0 && (
            <span className="px-2 py-0.5 rounded-full bg-white/20 text-[10px] font-extrabold tabular-nums">
              {unreadContactCount}
            </span>
          )}
        </button>

        <button
          type="button"
          onClick={() => setSubTab('settings')}
          className={`px-4 py-2.5 rounded-xl text-xs font-bold flex items-center gap-2 whitespace-nowrap cursor-pointer ${
            subTab === 'settings' ? 'cv-admin-btn-primary' : 'cv-admin-btn-secondary'
          }`}
        >
          <SettingsIcon className="w-3.5 h-3.5" />
          <span>Support Settings</span>
        </button>
      </div>

      {/* =================================================================
          SUBSECTION A, B, C: LIVE CHAT INBOX & REAL-TIME CONVERSATIONS
         ================================================================= */}
      {subTab === 'inbox' && (
        <div className="flex flex-col gap-6">
          {/* 6 Live Chat KPI Cards */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3.5">
            <div className="p-4 rounded-2xl cv-admin-card flex flex-col gap-1">
              <span className="text-[11px] font-semibold cv-admin-text-muted">Total Chats</span>
              <span className="text-2xl font-extrabold cv-admin-text-main font-space-grotesk tabular-nums">
                {stats.totalConversations}
              </span>
            </div>
            <div className="p-4 rounded-2xl cv-admin-card flex flex-col gap-1">
              <span className="text-[11px] font-semibold cv-admin-text-muted">Unread Messages</span>
              <span className="text-2xl font-extrabold text-[#8B5CF6] font-space-grotesk tabular-nums">
                {stats.unreadMessages}
              </span>
            </div>
            <div className="p-4 rounded-2xl cv-admin-card flex flex-col gap-1">
              <span className="text-[11px] font-semibold cv-admin-text-muted">Open Chats</span>
              <span className="text-2xl font-extrabold text-cyan-400 font-space-grotesk tabular-nums">
                {stats.openConversations}
              </span>
            </div>
            <div className="p-4 rounded-2xl cv-admin-card flex flex-col gap-1">
              <span className="text-[11px] font-semibold cv-admin-text-muted">Resolved</span>
              <span className="text-2xl font-extrabold text-emerald-500 font-space-grotesk tabular-nums">
                {stats.resolvedConversations}
              </span>
            </div>
            <div className="p-4 rounded-2xl cv-admin-card flex flex-col gap-1">
              <span className="text-[11px] font-semibold cv-admin-text-muted">Online Visitors</span>
              <span className="text-2xl font-extrabold text-emerald-400 font-space-grotesk tabular-nums">
                {stats.onlineVisitors}
              </span>
            </div>
            <div className="p-4 rounded-2xl cv-admin-card flex flex-col gap-1">
              <span className="text-[11px] font-semibold cv-admin-text-muted">Waiting for Reply</span>
              <span className="text-2xl font-extrabold text-amber-400 font-space-grotesk tabular-nums">
                {stats.waitingForReply}
              </span>
            </div>
          </div>

          {/* Two-Column Conversation Management Workspace */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 min-h-[560px]">
            {/* LEFT PANEL: Search, Filters & Conversation List */}
            <div className="lg:col-span-5 xl:col-span-4 rounded-3xl cv-admin-card flex flex-col overflow-hidden">
              <div className="p-4 border-b border-white/10 flex flex-col gap-3">
                <div className="relative">
                  <Search className="w-4 h-4 cv-admin-text-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={convSearch}
                    onChange={(e) => setConvSearch(e.target.value)}
                    placeholder="Search visitor name, email, or message..."
                    className="w-full cv-admin-input rounded-xl pl-9 pr-3 py-2 text-xs"
                  />
                </div>

                <div className="grid grid-cols-4 gap-1 p-1 rounded-xl cv-admin-surface border">
                  {(
                    [
                      { id: 'all', label: 'All' },
                      { id: 'open', label: 'Open' },
                      { id: 'unread', label: 'Unread' },
                      { id: 'resolved', label: 'Resolved' }
                    ] as const
                  ).map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setConvFilter(tab.id)}
                      className={`py-1.5 px-2 rounded-lg text-[11px] font-bold transition-colors cursor-pointer ${
                        convFilter === tab.id
                          ? 'cv-admin-btn-primary'
                          : 'cv-admin-text-muted hover:text-[#8B5CF6]'
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex-1 overflow-y-auto divide-y divide-white/5 max-h-[540px]">
                {filteredConversations.length === 0 ? (
                  <div className="p-8 text-center flex flex-col items-center gap-2">
                    <MessageSquare className="w-8 h-8 cv-admin-text-muted opacity-50" />
                    <div className="text-xs font-bold cv-admin-text-main">No conversations found</div>
                    <p className="text-[11px] cv-admin-text-muted max-w-[220px]">
                      Visitor chats started from the public Contact Us widget will appear here automatically in real time.
                    </p>
                  </div>
                ) : (
                  filteredConversations.map((conv) => {
                    const selected = conv.id === selectedConvId;
                    const online = isVisitorActiveOnline(conv);
                    const waitingReply =
                      conv.status === 'open' && conv.lastMessageSender === 'visitor';

                    return (
                      <button
                        key={conv.id}
                        type="button"
                        onClick={() => setSelectedConvId(conv.id)}
                        className={`w-full p-4 text-left flex items-start gap-3 transition-colors cursor-pointer ${
                          selected
                            ? 'bg-[#6366F1]/15 ring-1 ring-inset ring-[#8B5CF6]/45'
                            : 'hover:bg-indigo-500/5'
                        }`}
                      >
                        <div className="relative shrink-0">
                          <div className="cv-admin-keep-white w-10 h-10 rounded-xl bg-gradient-to-tr from-[#6366F1] to-[#8B5CF6] flex items-center justify-center text-white font-bold text-sm">
                            {conv.visitorName.charAt(0).toUpperCase()}
                          </div>
                          <span
                            title={online ? 'Visitor Online' : 'Visitor Offline'}
                            className={`absolute -bottom-0.5 -right-0.5 w-3 h-3 rounded-full border-2 border-[#121726] ${
                              online ? 'bg-emerald-500' : 'bg-slate-500'
                            }`}
                          />
                        </div>

                        <div className="flex-1 min-w-0">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-bold cv-admin-text-main truncate">
                              {conv.visitorName}
                            </span>
                            <span className="text-[10px] cv-admin-text-muted tabular-nums shrink-0">
                              {formatSupportRelativeTime(conv.lastMessageAtMs)}
                            </span>
                          </div>

                          <div className="text-[11px] cv-admin-text-muted truncate">
                            {conv.visitorEmail}
                          </div>

                          <p className="text-xs cv-admin-text-muted truncate mt-1">
                            {conv.lastMessageSender === 'admin' ? 'You: ' : ''}
                            {conv.lastMessageText || 'Conversation started'}
                          </p>

                          <div className="flex items-center justify-between gap-2 mt-2">
                            <div className="flex items-center gap-2 text-[10px] font-semibold">
                              <span
                                className={
                                  conv.status === 'resolved'
                                    ? 'text-emerald-500'
                                    : waitingReply
                                      ? 'text-amber-400'
                                      : 'text-cyan-400'
                                }
                              >
                                {conv.status === 'resolved'
                                  ? 'Resolved'
                                  : waitingReply
                                    ? 'Waiting for Reply'
                                    : 'Open'}
                              </span>
                            </div>

                            {conv.unreadCount > 0 && (
                              <span className="cv-admin-keep-white px-2 py-0.5 rounded-full bg-[#8B5CF6] text-white text-[10px] font-extrabold tabular-nums">
                                {conv.unreadCount}
                              </span>
                            )}
                          </div>
                        </div>
                      </button>
                    );
                  })
                )}
              </div>
            </div>

            {/* RIGHT PANEL: Active Conversation History & Admin Reply Composer */}
            <div className="lg:col-span-7 xl:col-span-8 rounded-3xl cv-admin-card flex flex-col overflow-hidden min-h-[540px]">
              {!selectedConv ? (
                <div className="flex-1 flex flex-col items-center justify-center p-10 text-center gap-3">
                  <div className="w-14 h-14 rounded-2xl bg-indigo-500/15 border border-indigo-500/30 flex items-center justify-center text-[#8B5CF6]">
                    <Headphones className="w-7 h-7" />
                  </div>
                  <h3 className="text-base font-bold cv-admin-text-main font-space-grotesk">
                    Select a Conversation
                  </h3>
                  <p className="text-xs cv-admin-text-muted max-w-sm leading-relaxed">
                    Choose a visitor thread from the left panel to view their full history and reply in real time.
                  </p>
                </div>
              ) : (
                <>
                  {/* Selected Visitor Header */}
                  <div className="p-4 sm:p-5 border-b border-white/10 flex flex-col sm:flex-row sm:items-center justify-between gap-3 cv-admin-surface">
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="cv-admin-keep-white w-11 h-11 rounded-2xl bg-gradient-to-tr from-[#6366F1] to-[#8B5CF6] flex items-center justify-center text-white font-bold text-base shrink-0">
                        {selectedConv.visitorName.charAt(0).toUpperCase()}
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <h3 className="text-sm font-extrabold cv-admin-text-main truncate font-space-grotesk">
                            {selectedConv.visitorName}
                          </h3>
                          <span className="text-[11px] font-semibold text-[#8B5CF6]">
                            {selectedConv.visitorType === 'member' ? 'Registered User' : 'Guest Visitor'}
                          </span>
                          <span
                            className={`text-[11px] font-semibold ${
                              isVisitorActiveOnline(selectedConv)
                                ? 'text-emerald-500'
                                : 'cv-admin-text-muted'
                            }`}
                          >
                            · {isVisitorActiveOnline(selectedConv) ? 'Online' : 'Offline'}
                          </span>
                        </div>
                        <div className="flex items-center gap-2 text-xs cv-admin-text-muted mt-0.5 flex-wrap">
                          <span className="truncate">{selectedConv.visitorEmail}</span>
                          <span>·</span>
                          <button
                            type="button"
                            onClick={() => handleCopy(selectedConv.id, 'conv-id')}
                            className="inline-flex items-center gap-1 font-mono text-[10px] hover:text-[#8B5CF6] cursor-pointer"
                            title="Copy Conversation ID"
                          >
                            <span>{selectedConv.id.slice(0, 14)}...</span>
                            {copiedId === 'conv-id' ? (
                              <Check className="w-3 h-3 text-emerald-500" />
                            ) : (
                              <Copy className="w-3 h-3" />
                            )}
                          </button>
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        disabled={updatingStatus}
                        onClick={() => handleToggleConversationStatus(selectedConv)}
                        className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer ${
                          selectedConv.status === 'open'
                            ? 'cv-admin-btn-success'
                            : 'cv-admin-btn-warning'
                        }`}
                      >
                        {selectedConv.status === 'open' ? (
                          <>
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>Mark as Resolved</span>
                          </>
                        ) : (
                          <>
                            <RotateCcw className="w-3.5 h-3.5" />
                            <span>Reopen Conversation</span>
                          </>
                        )}
                      </button>
                    </div>
                  </div>

                  {/* Conversation History */}
                  <div className="flex-1 overflow-y-auto p-4 sm:p-5 flex flex-col gap-3.5 max-h-[420px]">
                    {messages.map((msg) => {
                      const isAdminMsg = msg.senderType === 'admin';
                      const readByVisitor =
                        isAdminMsg && msg.seq <= selectedConv.visitorLastReadSeq;

                      return (
                        <div
                          key={msg.id}
                          className={`flex flex-col max-w-[82%] ${
                            isAdminMsg ? 'self-end items-end' : 'self-start items-start'
                          }`}
                        >
                          <div className="text-[11px] font-semibold cv-admin-text-muted mb-1 px-1">
                            {isAdminMsg
                              ? `${msg.senderName || 'You'} (Admin)`
                              : msg.senderName || selectedConv.visitorName}
                          </div>

                          <div
                            className={`px-4 py-2.5 rounded-2xl text-xs leading-relaxed whitespace-pre-wrap break-words ${
                              isAdminMsg
                                ? 'cv-admin-btn-primary rounded-br-sm'
                                : 'cv-admin-surface border cv-admin-text-main rounded-bl-sm'
                            }`}
                          >
                            {msg.text}
                          </div>

                          <div className="flex items-center gap-1.5 text-[10px] cv-admin-text-muted mt-1 px-1 tabular-nums">
                            <span>{formatSupportTimestamp(msg.createdAtMs)}</span>
                            {isAdminMsg && (
                              <span
                                className="inline-flex items-center gap-1"
                                title={readByVisitor ? 'Seen by visitor' : 'Delivered to visitor'}
                              >
                                {readByVisitor ? (
                                  <>
                                    <CheckCheck className="w-3.5 h-3.5 text-cyan-400" />
                                    <span>Seen</span>
                                  </>
                                ) : (
                                  <>
                                    <Check className="w-3 h-3" />
                                    <span>Sent</span>
                                  </>
                                )}
                              </span>
                            )}
                          </div>
                        </div>
                      );
                    })}
                    <div ref={messagesEndRef} />
                  </div>

                  {/* Admin Reply Box */}
                  <form
                    onSubmit={handleSendReply}
                    className="p-4 border-t border-white/10 cv-admin-surface flex flex-col sm:flex-row items-stretch sm:items-end gap-3"
                  >
                    <textarea
                      rows={2}
                      value={replyText}
                      onChange={(e) => setReplyText(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
                          e.preventDefault();
                          void handleSendReply(e);
                        }
                      }}
                      placeholder={`Reply to ${selectedConv.visitorName}... (Ctrl+Enter to send)`}
                      maxLength={1500}
                      className="flex-1 cv-admin-input rounded-2xl px-4 py-2.5 text-xs resize-none"
                    />
                    <button
                      type="submit"
                      disabled={sendingReply || !replyText.trim()}
                      className="cv-admin-btn-primary px-5 py-3 rounded-xl text-xs font-bold flex items-center justify-center gap-2 shrink-0 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
                    >
                      {sendingReply ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <>
                          <Send className="w-3.5 h-3.5" />
                          <span>Send Reply</span>
                        </>
                      )}
                    </button>
                  </form>
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {/* =================================================================
          SUBSECTION E: CONTACT MESSAGES INBOX
         ================================================================= */}
      {subTab === 'messages' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 min-h-[520px]">
          <div className="lg:col-span-5 rounded-3xl cv-admin-card flex flex-col overflow-hidden">
            <div className="p-4 border-b border-white/10 flex flex-col gap-3">
              <div className="relative">
                <Search className="w-4 h-4 cv-admin-text-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={requestSearch}
                  onChange={(e) => setRequestSearch(e.target.value)}
                  placeholder="Search sender, subject, or message..."
                  className="w-full cv-admin-input rounded-xl pl-9 pr-3 py-2 text-xs"
                />
              </div>

              <div className="grid grid-cols-4 gap-1 p-1 rounded-xl cv-admin-surface border">
                {(
                  [
                    { id: 'all', label: 'All' },
                    { id: 'unread', label: 'Unread' },
                    { id: 'read', label: 'Read' },
                    { id: 'archived', label: 'Archived' }
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setRequestFilter(tab.id)}
                    className={`py-1.5 px-2 rounded-lg text-[11px] font-bold transition-colors cursor-pointer ${
                      requestFilter === tab.id
                        ? 'cv-admin-btn-primary'
                        : 'cv-admin-text-muted hover:text-[#8B5CF6]'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex-1 overflow-y-auto divide-y divide-white/5 max-h-[520px]">
              {filteredRequests.length === 0 ? (
                <div className="p-8 text-center flex flex-col items-center gap-2">
                  <Inbox className="w-8 h-8 cv-admin-text-muted opacity-50" />
                  <div className="text-xs font-bold cv-admin-text-main">No contact messages</div>
                  <p className="text-[11px] cv-admin-text-muted max-w-[220px]">
                    Messages submitted via the Contact Support form will appear here.
                  </p>
                </div>
              ) : (
                filteredRequests.map((req) => {
                  const selected = req.id === selectedRequestId;
                  return (
                    <button
                      key={req.id}
                      type="button"
                      onClick={() => {
                        setSelectedRequestId(req.id);
                        if (req.status === 'unread') {
                          void updateContactRequestStatus(req.id, 'read');
                        }
                      }}
                      className={`w-full p-4 text-left flex flex-col gap-1.5 transition-colors cursor-pointer ${
                        selected
                          ? 'bg-[#6366F1]/15 ring-1 ring-inset ring-[#8B5CF6]/45'
                          : 'hover:bg-indigo-500/5'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold cv-admin-text-main truncate">
                          {req.name}
                        </span>
                        <span className="text-[10px] cv-admin-text-muted tabular-nums shrink-0">
                          {formatSupportRelativeTime(req.createdAtMs)}
                        </span>
                      </div>
                      <div className="text-[11px] font-semibold text-[#8B5CF6] truncate">
                        {req.subject}
                      </div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] cv-admin-text-muted truncate">
                          {req.email} · {req.category}
                        </span>
                        <span
                          className={`text-[10px] font-bold capitalize shrink-0 ${
                            req.status === 'unread'
                              ? 'text-cyan-400'
                              : req.status === 'archived'
                                ? 'text-amber-400'
                                : 'cv-admin-text-muted'
                          }`}
                        >
                          {req.status}
                        </span>
                      </div>
                    </button>
                  );
                })
              )}
            </div>
          </div>

          <div className="lg:col-span-7 rounded-3xl cv-admin-card flex flex-col overflow-hidden">
            {!selectedRequest ? (
              <div className="flex-1 flex flex-col items-center justify-center p-10 text-center gap-3">
                <Mail className="w-8 h-8 text-[#8B5CF6]" />
                <div className="text-sm font-bold cv-admin-text-main font-space-grotesk">
                  Select a Contact Message
                </div>
                <p className="text-xs cv-admin-text-muted max-w-sm">
                  View full message details, mark read or unread, reply via your configured support email, or archive resolved notices.
                </p>
              </div>
            ) : (
              <div className="flex flex-col h-full">
                <div className="p-5 border-b border-white/10 cv-admin-surface flex flex-col gap-3">
                  <div className="flex items-start justify-between gap-3 flex-wrap">
                    <div>
                      <div className="text-xs font-bold text-[#8B5CF6]">
                        {selectedRequest.category}
                      </div>
                      <h3 className="text-lg font-extrabold cv-admin-text-main font-space-grotesk mt-0.5">
                        {selectedRequest.subject}
                      </h3>
                      <div className="text-xs cv-admin-text-muted mt-1 flex items-center gap-2 flex-wrap">
                        <span className="font-semibold cv-admin-text-main">
                          {selectedRequest.name}
                        </span>
                        <span>&lt;{selectedRequest.email}&gt;</span>
                        <span>·</span>
                        <span className="inline-flex items-center gap-1 tabular-nums">
                          <Clock className="w-3 h-3" />
                          {new Date(selectedRequest.createdAtMs).toLocaleString()}
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 flex-wrap">
                      <button
                        type="button"
                        onClick={() =>
                          handleRequestStatus(
                            selectedRequest,
                            selectedRequest.status === 'unread' ? 'read' : 'unread'
                          )
                        }
                        className="px-3 py-2 rounded-xl cv-admin-btn-secondary text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                      >
                        <MailOpen className="w-3.5 h-3.5" />
                        <span>
                          {selectedRequest.status === 'unread' ? 'Mark Read' : 'Mark Unread'}
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={() =>
                          handleRequestStatus(
                            selectedRequest,
                            selectedRequest.status === 'archived' ? 'read' : 'archived'
                          )
                        }
                        className="px-3 py-2 rounded-xl cv-admin-btn-warning text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                      >
                        <Archive className="w-3.5 h-3.5" />
                        <span>
                          {selectedRequest.status === 'archived' ? 'Restore' : 'Archive'}
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={() => handleDeleteRequest(selectedRequest)}
                        className="px-3 py-2 rounded-xl cv-admin-btn-danger text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Delete</span>
                      </button>
                    </div>
                  </div>
                </div>

                <div className="p-6 flex-1 overflow-y-auto">
                  <div className="p-5 rounded-2xl cv-admin-surface border text-xs sm:text-sm leading-relaxed whitespace-pre-wrap cv-admin-text-main">
                    {selectedRequest.message}
                  </div>
                </div>

                <div className="p-4 border-t border-white/10 cv-admin-surface flex items-center justify-between gap-3 flex-wrap">
                  <div className="text-[11px] cv-admin-text-muted">
                    Configured reply-from: <span className="font-mono text-[#8B5CF6]">{settings.supportEmail}</span>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleCopy(selectedRequest.email, 'req-email')}
                      className="px-3.5 py-2 rounded-xl cv-admin-btn-secondary text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                    >
                      {copiedId === 'req-email' ? (
                        <Check className="w-3.5 h-3.5 text-emerald-500" />
                      ) : (
                        <Copy className="w-3.5 h-3.5" />
                      )}
                      <span>{copiedId === 'req-email' ? 'Email Copied' : 'Copy Email'}</span>
                    </button>

                    <a
                      href={
                        isValidSupportEmail(selectedRequest.email)
                          ? `mailto:${selectedRequest.email.trim()}?subject=${encodeURIComponent(
                              `Re: ${selectedRequest.subject}`
                            )}&body=${encodeURIComponent(
                              `Hi ${selectedRequest.name},\n\nThank you for contacting CINEVERSE Support (${settings.supportEmail}).\n\n`
                            )}`
                          : '#'
                      }
                      onClick={(e) => {
                        if (!isValidSupportEmail(selectedRequest.email)) {
                          e.preventDefault();
                        }
                      }}
                      className="cv-admin-btn-primary px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5"
                    >
                      <Mail className="w-3.5 h-3.5" />
                      <span>Reply via Email</span>
                      <ExternalLink className="w-3 h-3 opacity-80" />
                    </a>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* =================================================================
          SUBSECTION D: SUPPORT SETTINGS
         ================================================================= */}
      {subTab === 'settings' && (
        <form onSubmit={handleSaveSettings} className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-7 p-6 rounded-3xl cv-admin-card flex flex-col gap-5">
            <div>
              <h3 className="text-base font-bold cv-admin-text-main font-space-grotesk">
                Widget Visibility &amp; Availability
              </h3>
              <p className="text-xs cv-admin-text-muted mt-0.5">
                Changes saved here update the floating Contact Us widget and Live Chat on the public website immediately.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <label className="p-4 rounded-2xl cv-admin-surface border flex items-center justify-between gap-2 cursor-pointer">
                <div>
                  <div className="text-xs font-bold cv-admin-text-main">Contact Widget</div>
                  <div className="text-[11px] cv-admin-text-muted">Show on public site</div>
                </div>
                <input
                  type="checkbox"
                  checked={settingsForm.widgetEnabled}
                  onChange={(e) =>
                    setSettingsForm((prev) => ({ ...prev, widgetEnabled: e.target.checked }))
                  }
                  className="w-4 h-4 accent-[#8B5CF6]"
                />
              </label>

              <label className="p-4 rounded-2xl cv-admin-surface border flex items-center justify-between gap-2 cursor-pointer">
                <div>
                  <div className="text-xs font-bold cv-admin-text-main">Live Chat</div>
                  <div className="text-[11px] cv-admin-text-muted">Real-time chat mode</div>
                </div>
                <input
                  type="checkbox"
                  checked={settingsForm.liveChatEnabled}
                  onChange={(e) =>
                    setSettingsForm((prev) => ({ ...prev, liveChatEnabled: e.target.checked }))
                  }
                  className="w-4 h-4 accent-[#8B5CF6]"
                />
              </label>

              <label className="p-4 rounded-2xl cv-admin-surface border flex items-center justify-between gap-2 cursor-pointer">
                <div>
                  <div className="text-xs font-bold cv-admin-text-main">Admin Online</div>
                  <div className="text-[11px] cv-admin-text-muted">Online / Offline status</div>
                </div>
                <input
                  type="checkbox"
                  checked={settingsForm.adminOnline}
                  onChange={(e) =>
                    setSettingsForm((prev) => ({ ...prev, adminOnline: e.target.checked }))
                  }
                  className="w-4 h-4 accent-emerald-500"
                />
              </label>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="flex flex-col gap-1.5">
                <label className="text-xs font-semibold cv-admin-text-muted">
                  Support Email Address
                </label>
                <input
                  type="email"
                  required
                  maxLength={180}
                  value={settingsForm.supportEmail}
                  onChange={(e) =>
                    setSettingsForm((prev) => ({ ...prev, supportEmail: e.target.value }))
                  }
                  className="cv-admin-input rounded-xl px-3.5 py-2.5 text-xs"
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <label className="text-xs font-semibold cv-admin-text-muted">
                  Widget Position
                </label>
                <select
                  value={settingsForm.widgetPosition}
                  onChange={(e) =>
                    setSettingsForm((prev) => ({
                      ...prev,
                      widgetPosition: e.target.value === 'bottom-left' ? 'bottom-left' : 'bottom-right'
                    }))
                  }
                  className="cv-admin-input rounded-xl px-3.5 py-2.5 text-xs"
                >
                  <option value="bottom-right">Bottom Right (Recommended)</option>
                  <option value="bottom-left">Bottom Left</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="flex flex-col gap-1.5">
                <label className="text-xs font-semibold cv-admin-text-muted">Community URL</label>
                <input
                  type="text"
                  maxLength={500}
                  value={settingsForm.communityUrl}
                  onChange={(e) =>
                    setSettingsForm((prev) => ({ ...prev, communityUrl: e.target.value }))
                  }
                  placeholder="/world-cinema or https://..."
                  className="cv-admin-input rounded-xl px-3.5 py-2.5 text-xs"
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <label className="text-xs font-semibold cv-admin-text-muted">FAQ Page URL</label>
                <input
                  type="text"
                  maxLength={500}
                  value={settingsForm.faqUrl}
                  onChange={(e) =>
                    setSettingsForm((prev) => ({ ...prev, faqUrl: e.target.value }))
                  }
                  placeholder="#faq for built-in FAQ or URL"
                  className="cv-admin-input rounded-xl px-3.5 py-2.5 text-xs"
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <label className="text-xs font-semibold cv-admin-text-muted">
                  Contact Support Destination
                </label>
                <input
                  type="text"
                  maxLength={500}
                  value={settingsForm.contactSupportUrl}
                  onChange={(e) =>
                    setSettingsForm((prev) => ({ ...prev, contactSupportUrl: e.target.value }))
                  }
                  placeholder="#contact-form or /contact"
                  className="cv-admin-input rounded-xl px-3.5 py-2.5 text-xs"
                />
              </div>
            </div>

            <div className="flex flex-col gap-1.5">
              <label className="text-xs font-semibold cv-admin-text-muted">
                Welcome Message (Displayed in Contact Panel &amp; Online Chat)
              </label>
              <input
                type="text"
                required
                maxLength={300}
                value={settingsForm.welcomeMessage}
                onChange={(e) =>
                  setSettingsForm((prev) => ({ ...prev, welcomeMessage: e.target.value }))
                }
                className="cv-admin-input rounded-xl px-3.5 py-2.5 text-xs"
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <label className="text-xs font-semibold cv-admin-text-muted">
                Offline Message (Displayed when Admin Status is Offline)
              </label>
              <textarea
                rows={3}
                required
                maxLength={400}
                value={settingsForm.offlineMessage}
                onChange={(e) =>
                  setSettingsForm((prev) => ({ ...prev, offlineMessage: e.target.value }))
                }
                className="cv-admin-input rounded-xl px-3.5 py-2.5 text-xs resize-none"
              />
            </div>
          </div>

          <div className="lg:col-span-5 flex flex-col gap-6">
            <div className="p-6 rounded-3xl cv-admin-card flex flex-col gap-4">
              <h3 className="text-base font-bold cv-admin-text-main font-space-grotesk flex items-center gap-2">
                <Bell className="w-4 h-4 text-[#8B5CF6]" />
                <span>Admin Notification Preferences</span>
              </h3>

              <label className="p-4 rounded-2xl cv-admin-surface border flex items-center justify-between gap-3 cursor-pointer">
                <div>
                  <div className="text-xs font-bold cv-admin-text-main">
                    Desktop Alert on New Visitor Message
                  </div>
                  <div className="text-[11px] cv-admin-text-muted">
                    Show browser notification when Admin CMS is open and permission is granted.
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={settingsForm.notifyOnNewMessage}
                  onChange={(e) =>
                    setSettingsForm((prev) => ({
                      ...prev,
                      notifyOnNewMessage: e.target.checked
                    }))
                  }
                  className="w-4 h-4 accent-[#8B5CF6]"
                />
              </label>

              <label className="p-4 rounded-2xl cv-admin-surface border flex items-center justify-between gap-3 cursor-pointer">
                <div className="flex items-start gap-2.5">
                  <Volume2 className="w-4 h-4 text-cyan-400 shrink-0 mt-0.5" />
                  <div>
                    <div className="text-xs font-bold cv-admin-text-main">
                      Subtle Sound Chime
                    </div>
                    <div className="text-[11px] cv-admin-text-muted">
                      Play a soft audio chime for incoming chat messages and visitor replies.
                    </div>
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={settingsForm.notifySoundEnabled}
                  onChange={(e) =>
                    setSettingsForm((prev) => ({
                      ...prev,
                      notifySoundEnabled: e.target.checked
                    }))
                  }
                  className="w-4 h-4 accent-[#8B5CF6]"
                />
              </label>

              {notifPermission === 'default' && (
                <button
                  type="button"
                  onClick={handleRequestBrowserPermission}
                  className="px-4 py-2.5 rounded-xl cv-admin-btn-secondary text-xs font-bold flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Bell className="w-3.5 h-3.5 text-[#8B5CF6]" />
                  <span>Grant Browser Notification Permission</span>
                </button>
              )}

              <div className="text-[11px] cv-admin-text-muted">
                Browser notification status:{' '}
                <span className="font-semibold text-[#8B5CF6] capitalize">{notifPermission}</span>
              </div>
            </div>

            <div className="p-6 rounded-3xl cv-admin-card flex flex-col gap-3">
              <div className="flex items-center gap-2 text-xs font-bold cv-admin-text-main">
                <Users className="w-4 h-4 text-cyan-400" />
                <span>Real-Time Synchronization Active</span>
              </div>
              <p className="text-xs cv-admin-text-muted leading-relaxed">
                Conversations, visitor messages, admin replies, contact requests, and widget availability are persisted in Cloud Firestore and synchronized instantaneously across visitors and admins.
              </p>

              <div className="flex items-center gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setSettingsForm(settings)}
                  className="px-4 py-2.5 rounded-xl cv-admin-btn-secondary text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>Reset Changes</span>
                </button>

                <button
                  type="submit"
                  disabled={savingSettings}
                  className="flex-1 cv-admin-btn-primary px-5 py-2.5 rounded-xl text-xs font-bold flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                >
                  {savingSettings ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <>
                      <Save className="w-4 h-4" />
                      <span>Save Support Settings</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        </form>
      )}
    </div>
  );
};
