import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCheck,
  ChevronDown,
  Copy,
  ExternalLink,
  Headphones,
  HelpCircle,
  Loader2,
  Mail,
  MessageSquare,
  RotateCcw,
  Send,
  Users,
  X,
  Zap
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import {
  DEFAULT_SUPPORT_SETTINGS,
  SupportConversation,
  SupportMessage,
  SupportSettings
} from '../types/support';
import {
  clearLocalSupportSession,
  fetchConversationMessagesByRange,
  findLatestMemberConversation,
  formatSupportTimestamp,
  isSafeNavigationUrl,
  isValidSupportEmail,
  markConversationReadByVisitor,
  playSupportNotificationChime,
  readLocalSupportSession,
  sendVisitorMessage,
  startSupportConversationAndSendFirstMessage,
  submitContactSupportRequest,
  subscribeConversationDoc,
  subscribeSupportSettings,
  writeLocalSupportSession
} from '../services/supportService';

type WidgetView = 'menu' | 'chat' | 'email' | 'faq' | 'contact-form';

interface SupportWidgetProps {
  onNavigatePath?: (path: string) => void;
}

const CINEVERSE_FAQS: ReadonlyArray<{ q: string; a: string }> = [
  {
    q: 'How do I watch movies or series in HD?',
    a: 'Open any movie or series card and click Watch Now. CINEVERSE supports direct player playback as well as verified external sources depending on the title.'
  },
  {
    q: 'Why is a Google Drive or external video not loading?',
    a: 'Some mobile browsers block third-party embeds or require switching between primary and backup player servers. Try tapping Switch Server inside the Watch page, or report the title to Support.'
  },
  {
    q: 'How do I sync my Watchlist and Continue Watching?',
    a: 'Sign in using Google from the top-right account menu. Your Watchlist and playback progress sync automatically across mobile, tablet, and desktop.'
  },
  {
    q: 'How do I switch between Dark Mode and Light Mode?',
    a: 'Open your profile menu in the top-right corner and select Appearance to switch instantly between Dark and Light themes.'
  },
  {
    q: 'How quickly does CINEVERSE Support reply?',
    a: 'When our team status shows Online, Live Chat messages appear directly in our Admin inbox in real time. If offline, your conversation stays saved and we respond as soon as we return.'
  }
];

/** Bespoke inline vector mascot inspired by the friendly CINEVERSE support bot */
const SupportMascotAvatar: React.FC<{ isLight: boolean }> = ({ isLight }) => (
  <svg
    viewBox="0 0 88 88"
    className="w-16 h-16 sm:w-[70px] sm:h-[70px] shrink-0 drop-shadow-[0_8px_16px_rgba(99,102,241,0.38)]"
    aria-hidden="true"
  >
    <defs>
      <linearGradient id="cvBotHead" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stopColor="#FFFFFF" />
        <stop offset="100%" stopColor={isLight ? '#DDD6FE' : '#C7D2FE'} />
      </linearGradient>
      <linearGradient id="cvBotAccent" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stopColor="#8B5CF6" />
        <stop offset="55%" stopColor="#4F46E5" />
        <stop offset="100%" stopColor="#06B6D4" />
      </linearGradient>
      <linearGradient id="cvBotVisor" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stopColor="#0F172A" />
        <stop offset="100%" stopColor="#020617" />
      </linearGradient>
    </defs>

    {/* Headphone band */}
    <path
      d="M21 43 C21 24, 67 24, 67 43"
      fill="none"
      stroke="url(#cvBotAccent)"
      strokeWidth="5.5"
      strokeLinecap="round"
    />
    {/* Left & Right Ear Cups */}
    <rect x="13" y="37" width="10" height="19" rx="5" fill="url(#cvBotAccent)" />
    <rect x="65" y="37" width="10" height="19" rx="5" fill="url(#cvBotAccent)" />
    <circle cx="18" cy="46.5" r="2.2" fill="#A5F3FC" />
    <circle cx="70" cy="46.5" r="2.2" fill="#A5F3FC" />

    {/* Robot Head */}
    <rect
      x="22"
      y="27"
      width="44"
      height="36"
      rx="16"
      fill="url(#cvBotHead)"
      stroke={isLight ? '#A78BFA' : '#818CF8'}
      strokeWidth="1.5"
    />
    {/* Visor */}
    <rect x="27" y="34" width="34" height="22" rx="10" fill="url(#cvBotVisor)" />
    {/* Smiling Cyan Eyes */}
    <path
      d="M34 44.5 Q37 40.5 40 44.5"
      fill="none"
      stroke="#22D3EE"
      strokeWidth="2.8"
      strokeLinecap="round"
    />
    <path
      d="M48 44.5 Q51 40.5 54 44.5"
      fill="none"
      stroke="#22D3EE"
      strokeWidth="2.8"
      strokeLinecap="round"
    />
    {/* Smile */}
    <path
      d="M40.5 49.5 Q44 52.5 47.5 49.5"
      fill="none"
      stroke="#38BDF8"
      strokeWidth="2.2"
      strokeLinecap="round"
    />

    {/* Shoulders & Mic */}
    <path
      d="M27 66 C27 59, 61 59, 61 66 L64 80 C64 82, 24 82, 24 80 Z"
      fill="url(#cvBotHead)"
      stroke={isLight ? '#C4B5FD' : '#6366F1'}
      strokeWidth="1.4"
    />
    <circle cx="44" cy="72" r="4" fill="url(#cvBotAccent)" />
    <circle cx="44" cy="72" r="1.7" fill="#67E8F9" />

    {/* Mic Boom */}
    <path
      d="M67 52 Q65 59 53 56"
      fill="none"
      stroke="#6366F1"
      strokeWidth="2.4"
      strokeLinecap="round"
    />
    <circle cx="52" cy="56" r="2.2" fill="#22D3EE" />
  </svg>
);

export const SupportWidget: React.FC<SupportWidgetProps> = ({ onNavigatePath }) => {
  const { user, firebaseUser, isLoading: isAuthLoading } = useAuth();
  const { theme } = useTheme();
  const isLight = theme === 'light';

  const [settings, setSettings] = useState<SupportSettings>(DEFAULT_SUPPORT_SETTINGS);
  const [isOpen, setIsOpen] = useState(false);
  const [view, setView] = useState<WidgetView>('menu');
  const [hasInteracted, setHasInteracted] = useState(false);

  // Live Chat State (defer member-owned sessions until auth settles)
  const [conversationId, setConversationId] = useState<string | null>(() => {
    const local = readLocalSupportSession();
    if (local?.visitorUid) return null;
    return local?.conversationId || null;
  });
  const [conversation, setConversation] = useState<SupportConversation | null>(null);
  const [messages, setMessages] = useState<SupportMessage[]>([]);
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [visitorName, setVisitorName] = useState(() => {
    const local = readLocalSupportSession();
    return local?.visitorUid ? '' : local?.visitorName || '';
  });
  const [visitorEmail, setVisitorEmail] = useState(() => {
    const local = readLocalSupportSession();
    return local?.visitorUid ? '' : local?.visitorEmail || '';
  });
  const [chatInput, setChatInput] = useState('');
  const [isSendingChat, setIsSendingChat] = useState(false);
  const [chatError, setChatError] = useState<string | null>(null);

  // Contact Support Form State
  const [contactName, setContactName] = useState('');
  const [contactEmail, setContactEmail] = useState('');
  const [contactCategory, setContactCategory] = useState('General Inquiry');
  const [contactSubject, setContactSubject] = useState('');
  const [contactMessage, setContactMessage] = useState('');
  const [contactHoneypot, setContactHoneypot] = useState('');
  const [isSubmittingContact, setIsSubmittingContact] = useState(false);
  const [contactFeedback, setContactFeedback] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  // FAQ & Email helpers
  const [openFaqIdx, setOpenFaqIdx] = useState<number | null>(0);
  const [copiedEmail, setCopiedEmail] = useState(false);

  const chatEndRef = useRef<HTMLDivElement | null>(null);
  const loadedMaxSeqRef = useRef<number>(0);
  const inFlightMaxSeqRef = useRef<number>(0);
  const prevAdminMsgCountRef = useRef<number>(0);
  const lastMarkedReadRef = useRef<string>('');

  // Sync authenticated profile name & email into forms
  useEffect(() => {
    if (user) {
      setVisitorName((prev) => prev || user.name || '');
      setVisitorEmail((prev) => prev || user.email || '');
      setContactName((prev) => prev || user.name || '');
      setContactEmail((prev) => prev || user.email || '');
    }
  }, [user]);

  // Subscribe to global support settings in real time
  useEffect(() => {
    return subscribeSupportSettings((next) => {
      setSettings(next);
    });
  }, []);

  // Restore or clear support session once Firebase Auth state is known
  useEffect(() => {
    if (isAuthLoading) return;

    const resetSessionState = () => {
      setConversationId(null);
      setConversation(null);
      setMessages([]);
      loadedMaxSeqRef.current = 0;
      inFlightMaxSeqRef.current = 0;
      prevAdminMsgCountRef.current = 0;
      lastMarkedReadRef.current = '';
    };

    const localSession = readLocalSupportSession();

    if (!firebaseUser?.uid) {
      if (localSession?.visitorUid) {
        clearLocalSupportSession();
        resetSessionState();
        setVisitorName('');
        setVisitorEmail('');
      } else if (localSession?.conversationId) {
        setConversationId(localSession.conversationId);
        setVisitorName((prev) => prev || localSession.visitorName);
        setVisitorEmail((prev) => prev || localSession.visitorEmail);
      }
      return;
    }

    if (localSession?.visitorUid && localSession.visitorUid !== firebaseUser.uid) {
      clearLocalSupportSession();
      resetSessionState();
    } else if (localSession?.conversationId) {
      setConversationId(localSession.conversationId);
      setVisitorName((prev) => prev || localSession.visitorName);
      setVisitorEmail((prev) => prev || localSession.visitorEmail);
      return;
    }

    let cancelled = false;
    void findLatestMemberConversation(firebaseUser.uid).then((latest) => {
      if (cancelled || !latest) return;
      setConversationId(latest.id);
      setVisitorName(latest.visitorName);
      setVisitorEmail(latest.visitorEmail);
      writeLocalSupportSession({
        conversationId: latest.id,
        visitorName: latest.visitorName,
        visitorEmail: latest.visitorEmail,
        visitorUid: latest.visitorUid
      });
    });

    return () => {
      cancelled = true;
    };
  }, [isAuthLoading, firebaseUser?.uid]);

  // Subscribe to current conversation document in real time (only after auth settles)
  useEffect(() => {
    if (isAuthLoading) return;

    if (!conversationId) {
      setConversation(null);
      setMessages([]);
      loadedMaxSeqRef.current = 0;
      inFlightMaxSeqRef.current = 0;
      lastMarkedReadRef.current = '';
      return;
    }

    const localSession = readLocalSupportSession();
    if (
      localSession?.conversationId === conversationId &&
      localSession.visitorUid &&
      localSession.visitorUid !== firebaseUser?.uid
    ) {
      return;
    }

    inFlightMaxSeqRef.current = 0;
    return subscribeConversationDoc(
      conversationId,
      (nextConv) => {
        if (!nextConv) {
          clearLocalSupportSession();
          setConversationId(null);
          setConversation(null);
          setMessages([]);
          loadedMaxSeqRef.current = 0;
          inFlightMaxSeqRef.current = 0;
          lastMarkedReadRef.current = '';
          return;
        }
        setConversation(nextConv);
      },
      (errCode) => {
        if (errCode.includes('permission-denied')) {
          clearLocalSupportSession();
          setConversationId(null);
          setConversation(null);
          setMessages([]);
          loadedMaxSeqRef.current = 0;
          inFlightMaxSeqRef.current = 0;
          lastMarkedReadRef.current = '';
        }
      }
    );
  }, [isAuthLoading, conversationId, firebaseUser?.uid]);

  // Incrementally load any newly added messages when conversation.messageCount changes
  const conversationMessageCount = conversation?.messageCount || 0;
  const conversationUnreadForVisitor = Boolean(conversation?.unreadForVisitor);

  useEffect(() => {
    if (!conversationId || !conversation) return;
    const targetCount = conversationMessageCount;
    if (targetCount <= 0) {
      setMessages([]);
      loadedMaxSeqRef.current = 0;
      inFlightMaxSeqRef.current = 0;
      return;
    }

    const startSeq = Math.max(loadedMaxSeqRef.current, inFlightMaxSeqRef.current) + 1;
    if (startSeq > targetCount) return;

    inFlightMaxSeqRef.current = targetCount;
    let cancelled = false;
    setLoadingMessages(loadedMaxSeqRef.current === 0 && startSeq === 1);
    void fetchConversationMessagesByRange(conversationId, startSeq, targetCount)
      .then((fetched) => {
        if (cancelled) return;
        setMessages((prev) => {
          const map = new Map<number, SupportMessage>();
          prev.forEach((m) => map.set(m.seq, m));
          fetched.forEach((m) => map.set(m.seq, m));
          return Array.from(map.values()).sort((a, b) => a.seq - b.seq);
        });
        const maxFetched = fetched.reduce((acc, m) => Math.max(acc, m.seq), loadedMaxSeqRef.current);
        loadedMaxSeqRef.current = Math.max(loadedMaxSeqRef.current, maxFetched);

        const adminCount = fetched.filter((m) => m.senderType === 'admin').length;
        if (
          prevAdminMsgCountRef.current > 0 &&
          adminCount > 0 &&
          settings.notifySoundEnabled
        ) {
          playSupportNotificationChime();
        }
        prevAdminMsgCountRef.current = Math.max(prevAdminMsgCountRef.current, targetCount);
      })
      .finally(() => {
        if (cancelled && inFlightMaxSeqRef.current === targetCount) {
          inFlightMaxSeqRef.current = loadedMaxSeqRef.current;
        }
        if (!cancelled) setLoadingMessages(false);
      });

    return () => {
      cancelled = true;
    };
  }, [conversationId, conversation, conversationMessageCount, settings.notifySoundEnabled]);

  // Mark incoming admin replies as read when visitor is actively viewing Live Chat
  useEffect(() => {
    if (
      isOpen &&
      view === 'chat' &&
      conversationId &&
      conversationUnreadForVisitor
    ) {
      const markKey = `${conversationId}:${conversationMessageCount}`;
      if (lastMarkedReadRef.current === markKey) return;
      lastMarkedReadRef.current = markKey;
      void markConversationReadByVisitor(conversationId, conversationMessageCount);
    }
  }, [isOpen, view, conversationId, conversationUnreadForVisitor, conversationMessageCount]);

  // Auto-scroll to newest message
  useEffect(() => {
    if (isOpen && view === 'chat') {
      chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [isOpen, view, messages.length]);

  const handleToggleOpen = useCallback(() => {
    setHasInteracted(true);
    setIsOpen((prev) => !prev);
  }, []);

  const navigateAction = useCallback(
    (targetUrl: string) => {
      const trimmed = targetUrl.trim();
      if (!trimmed || !isSafeNavigationUrl(trimmed)) return;
      if (trimmed.startsWith('/')) {
        setIsOpen(false);
        if (onNavigatePath) {
          onNavigatePath(trimmed);
        } else {
          window.location.href = trimmed;
        }
        return;
      }
      const a = document.createElement('a');
      a.href = trimmed;
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
    },
    [onNavigatePath]
  );

  const handleStartOrSendChat = async (e: React.FormEvent) => {
    e.preventDefault();
    setChatError(null);
    const trimmedMsg = chatInput.trim();
    if (!trimmedMsg) return;

    setIsSendingChat(true);
    try {
      if (!conversationId || !conversation) {
        const created = await startSupportConversationAndSendFirstMessage({
          visitorName: visitorName || user?.name || '',
          visitorEmail: visitorEmail || user?.email || '',
          visitorUid: firebaseUser?.uid || null,
          text: trimmedMsg
        });
        setConversationId(created.id);
        setConversation(created);
        setChatInput('');
      } else {
        await sendVisitorMessage({
          conversationId,
          visitorName: visitorName || conversation.visitorName || user?.name || 'Visitor',
          visitorUid: firebaseUser?.uid || null,
          text: trimmedMsg
        });
        setChatInput('');
      }
    } catch (err: any) {
      setChatError(err?.message || 'Unable to send message right now. Please try again.');
    } finally {
      setIsSendingChat(false);
    }
  };

  const handleStartNewConversation = () => {
    clearLocalSupportSession();
    setConversationId(null);
    setConversation(null);
    setMessages([]);
    loadedMaxSeqRef.current = 0;
    inFlightMaxSeqRef.current = 0;
    prevAdminMsgCountRef.current = 0;
    lastMarkedReadRef.current = '';
    setChatError(null);
  };

  const handleCopyEmail = async () => {
    try {
      await navigator.clipboard.writeText(settings.supportEmail);
      setCopiedEmail(true);
      setTimeout(() => setCopiedEmail(false), 2200);
    } catch {
      // Clipboard blocked in some contexts; mailto link remains available
    }
  };

  const handleSubmitContactForm = async (e: React.FormEvent) => {
    e.preventDefault();
    setContactFeedback(null);
    setIsSubmittingContact(true);
    try {
      await submitContactSupportRequest({
        name: contactName,
        email: contactEmail,
        category: contactCategory,
        subject: contactSubject,
        message: contactMessage,
        visitorUid: firebaseUser?.uid || null,
        honeypot: contactHoneypot
      });
      setContactSubject('');
      setContactMessage('');
      setContactFeedback({
        type: 'success',
        text: 'Message received! Our CINEVERSE support team will reply via email soon.'
      });
    } catch (err: any) {
      setContactFeedback({
        type: 'error',
        text: err?.message || 'Could not send message. Please check your entries.'
      });
    } finally {
      setIsSubmittingContact(false);
    }
  };

  const hasUnreadAdminReply = Boolean(conversation?.unreadForVisitor);
  const showLauncherDot =
    hasUnreadAdminReply || (!hasInteracted && settings.liveChatEnabled && settings.adminOnline);

  const supportCards = useMemo(
    () => [
      {
        id: 'email' as const,
        title: 'Email Support',
        subtitle: settings.supportEmail,
        icon: Mail,
        darkIconBg: 'bg-[#8B5CF6]/20 border-[#A78BFA]/35 text-[#C4B5FD]',
        lightIconBg: 'bg-[#7C3AED] text-white shadow-sm shadow-[#7C3AED]/30',
        onClick: () => setView('email')
      },
      {
        id: 'chat' as const,
        title: 'Live Chat',
        subtitle: !settings.liveChatEnabled
          ? 'Live Chat Paused · Leave a Request'
          : settings.adminOnline
            ? '24/7 Support · Online Now'
            : '24/7 Support · Leave a Message',
        icon: MessageSquare,
        badge: hasUnreadAdminReply ? 'New Reply' : undefined,
        darkIconBg: 'bg-[#06B6D4]/20 border-[#22D3EE]/35 text-[#67E8F9]',
        lightIconBg: 'bg-[#0EA5E9] text-white shadow-sm shadow-[#0EA5E9]/30',
        onClick: () => {
          if (settings.liveChatEnabled) {
            setView('chat');
          } else {
            setView('contact-form');
          }
        }
      },
      {
        id: 'community' as const,
        title: 'Join Our Community',
        subtitle: 'Discuss & Get Help',
        icon: Users,
        darkIconBg: 'bg-[#10B981]/20 border-[#34D399]/35 text-[#6EE7B7]',
        lightIconBg: 'bg-[#10B981] text-white shadow-sm shadow-[#10B981]/30',
        onClick: () => navigateAction(settings.communityUrl || '/world-cinema')
      },
      {
        id: 'faq' as const,
        title: 'FAQ',
        subtitle: 'Find Answers',
        icon: HelpCircle,
        darkIconBg: 'bg-[#F59E0B]/20 border-[#FBBF24]/35 text-[#FCD34D]',
        lightIconBg: 'bg-[#F59E0B] text-white shadow-sm shadow-[#F59E0B]/30',
        onClick: () => {
          const faqTarget = (settings.faqUrl || '#faq').trim();
          if (faqTarget && faqTarget !== '#faq') {
            navigateAction(faqTarget);
          } else {
            setView('faq');
          }
        }
      },
      {
        id: 'contact' as const,
        title: 'Contact Support',
        subtitle: 'Get Personalized Help',
        icon: Headphones,
        darkIconBg: 'bg-[#6366F1]/20 border-[#818CF8]/35 text-[#A5B4FC]',
        lightIconBg: 'bg-[#6366F1] text-white shadow-sm shadow-[#6366F1]/30',
        onClick: () => {
          const target = (settings.contactSupportUrl || '#contact-form').trim();
          if (target && target !== '#contact-form' && target !== '/contact') {
            navigateAction(target);
          } else {
            setView('contact-form');
          }
        }
      }
    ],
    [settings, hasUnreadAdminReply, navigateAction]
  );

  if (!settings.widgetEnabled) {
    return null;
  }

  const isBottomLeft = settings.widgetPosition === 'bottom-left';
  const positionContainerClass = isBottomLeft
    ? 'bottom-[78px] left-3 sm:left-5 lg:bottom-6 lg:left-6 items-start'
    : 'bottom-[78px] right-3 sm:right-5 lg:bottom-6 lg:right-6 items-end';

  const panelBorderStyle = isLight
    ? {
        background:
          'linear-gradient(155deg, rgba(255, 255, 255, 0.97) 0%, rgba(244, 240, 255, 0.96) 55%, rgba(238, 245, 255, 0.97) 100%) padding-box, linear-gradient(135deg, rgba(124, 58, 237, 0.55) 0%, rgba(59, 130, 246, 0.45) 55%, rgba(6, 182, 212, 0.45) 100%) border-box',
        border: '1.5px solid transparent'
      }
    : {
        background:
          'linear-gradient(155deg, rgba(13, 12, 28, 0.94) 0%, rgba(8, 11, 24, 0.95) 55%, rgba(12, 10, 26, 0.95) 100%) padding-box, linear-gradient(135deg, rgba(139, 92, 246, 0.8) 0%, rgba(59, 130, 246, 0.72) 55%, rgba(34, 211, 238, 0.72) 100%) border-box',
        border: '1.5px solid transparent'
      };

  const launcherBorderStyle = isLight
    ? {
        background:
          'linear-gradient(145deg, #FFFFFF 0%, #EFE9FF 100%) padding-box, linear-gradient(135deg, #7C3AED 0%, #3B82F6 55%, #06B6D4 100%) border-box',
        border: '2px solid transparent'
      }
    : {
        background:
          'linear-gradient(145deg, rgba(24, 18, 48, 0.95) 0%, rgba(15, 23, 52, 0.96) 100%) padding-box, linear-gradient(135deg, #A855F7 0%, #6366F1 50%, #22D3EE 100%) border-box',
        border: '2px solid transparent'
      };

  return (
    <div
      className={`fixed z-50 flex flex-col gap-3 pointer-events-none ${positionContainerClass}`}
    >
      {/* Expanded Contact / Support Panel */}
      {isOpen && (
        <section
          aria-label="CINEVERSE Contact and Support"
          style={panelBorderStyle}
          className={`pointer-events-auto w-[calc(100vw-1.5rem)] sm:w-[376px] max-h-[min(620px,calc(100vh-146px))] lg:max-h-[min(640px,calc(100vh-116px))] rounded-[26px] backdrop-blur-2xl flex flex-col overflow-hidden transition-all duration-200 animate-in fade-in slide-in-from-bottom-4 ${
            isLight
              ? 'text-[#0F172A] shadow-[0_24px_56px_-12px_rgba(79,70,229,0.28),0_0_28px_-8px_rgba(59,130,246,0.22)]'
              : 'text-white shadow-[0_26px_64px_-12px_rgba(0,0,0,0.95),0_0_34px_-8px_rgba(139,92,246,0.45),0_0_22px_-8px_rgba(6,182,212,0.3)]'
          }`}
        >
          {/* PANEL VIEW 1: MAIN CONTACT US MENU (Exact Reference Layout) */}
          {view === 'menu' && (
            <>
              {/* Header Banner with Robot Mascot */}
              <div
                className={`relative px-5 pt-4 pb-3.5 flex items-center gap-3 overflow-hidden ${
                  isLight
                    ? 'bg-gradient-to-br from-[#EFE9FF]/90 via-[#F5F3FF]/85 to-[#E0F2FE]/80 border-b border-indigo-200/60'
                    : 'bg-gradient-to-br from-[#2A145A]/55 via-[#111936]/60 to-[#0C213A]/50 border-b border-white/10'
                }`}
              >
                <SupportMascotAvatar isLight={isLight} />

                <div className="flex-1 min-w-0 pr-7">
                  <h2
                    className={`text-xl sm:text-[22px] font-extrabold tracking-tight leading-tight ${
                      isLight ? 'text-[#0F172A]' : 'text-white'
                    }`}
                  >
                    Contact Us
                  </h2>
                  <p
                    className={`text-xs font-medium mt-0.5 leading-snug ${
                      isLight ? 'text-[#475569]' : 'text-[#CBD5E1]'
                    }`}
                  >
                    {settings.welcomeMessage}
                  </p>
                  <div className="mt-1.5 inline-flex items-center gap-1.5 text-[11px] font-semibold">
                    <span
                      className={`w-2 h-2 rounded-full ${
                        settings.adminOnline
                          ? 'bg-emerald-500 shadow-[0_0_8px_rgba(16,185,129,0.85)]'
                          : 'bg-amber-400'
                      }`}
                    />
                    <span className={isLight ? 'text-[#334155]' : 'text-[#CBD5E1]'}>
                      {settings.adminOnline ? 'Support Online' : 'Team Offline · Leave Message'}
                    </span>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setIsOpen(false)}
                  aria-label="Close Contact Us panel"
                  className={`absolute top-3.5 right-3.5 w-8 h-8 rounded-full flex items-center justify-center transition-colors cursor-pointer ${
                    isLight
                      ? 'bg-[#E2E8F0]/80 hover:bg-[#CBD5E1] text-[#334155]'
                      : 'bg-white/10 hover:bg-white/20 text-white border border-white/15'
                  }`}
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Five Contact Options */}
              <div className="p-3.5 flex flex-col gap-2.5 overflow-y-auto">
                {supportCards.map((card) => {
                  const Icon = card.icon;
                  return (
                    <button
                      key={card.id}
                      type="button"
                      onClick={card.onClick}
                      className={`group w-full px-3.5 py-2.5 rounded-2xl border flex items-center gap-3.5 text-left transition-all duration-200 cursor-pointer active:scale-[0.99] ${
                        isLight
                          ? 'bg-white/90 hover:bg-white border-indigo-200/70 hover:border-violet-400/75 shadow-[0_4px_14px_-6px_rgba(79,70,229,0.16)] hover:shadow-[0_8px_20px_-6px_rgba(124,58,237,0.22)]'
                          : 'bg-white/[0.045] hover:bg-white/[0.09] border-white/10 hover:border-[#8B5CF6]/55 shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]'
                      }`}
                    >
                      <div
                        className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 border transition-transform duration-200 group-hover:scale-105 ${
                          isLight ? `${card.lightIconBg} border-transparent` : card.darkIconBg
                        }`}
                      >
                        <Icon className="w-5 h-5" />
                      </div>

                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2">
                          <span
                            className={`text-sm font-bold leading-tight truncate ${
                              isLight ? 'text-[#0F172A]' : 'text-white'
                            }`}
                          >
                            {card.title}
                          </span>
                          {card.badge && (
                            <span className="px-2 py-0.5 rounded-full bg-gradient-to-r from-[#7C3AED] to-[#06B6D4] text-white text-[10px] font-bold whitespace-nowrap">
                              {card.badge}
                            </span>
                          )}
                        </div>
                        <p
                          className={`text-xs truncate mt-0.5 ${
                            isLight ? 'text-[#64748B]' : 'text-[#94A3B8]'
                          }`}
                        >
                          {card.subtitle}
                        </p>
                      </div>

                      <ArrowRight
                        className={`w-4 h-4 shrink-0 transition-transform duration-200 group-hover:translate-x-0.5 ${
                          isLight
                            ? 'text-[#4F46E5] group-hover:text-[#7C3AED]'
                            : 'text-[#60A5FA] group-hover:text-[#22D3EE]'
                        }`}
                      />
                    </button>
                  );
                })}

                {/* Bottom Footer Strip */}
                <div
                  className={`mt-1 px-4 py-2.5 rounded-2xl border flex items-center justify-center gap-2 text-xs font-semibold ${
                    isLight
                      ? 'bg-[#EAE6FA]/75 border-indigo-200/70 text-[#312E81]'
                      : 'bg-white/[0.04] border-white/10 text-[#E2E8F0]'
                  }`}
                >
                  <Zap
                    className={`w-3.5 h-3.5 shrink-0 ${
                      isLight ? 'text-amber-500 fill-amber-400' : 'text-[#8B5CF6] fill-[#8B5CF6]'
                    }`}
                  />
                  <span>We&apos;re always here for you!</span>
                </div>
              </div>
            </>
          )}

          {/* PANEL VIEW 2: REAL-TIME LIVE CHAT */}
          {view === 'chat' && (
            <div className="flex flex-col h-[500px] max-h-[calc(100vh-150px)]">
              {/* Chat Header */}
              <div
                className={`px-4 py-3 flex items-center justify-between gap-2 shrink-0 border-b ${
                  isLight
                    ? 'bg-gradient-to-r from-[#F3EFFF] to-[#E8F4FF] border-indigo-200/70'
                    : 'bg-gradient-to-r from-[#1A1336]/90 to-[#0D1A33]/90 border-white/10'
                }`}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <button
                    type="button"
                    onClick={() => setView('menu')}
                    aria-label="Back to Contact Us menu"
                    className={`w-8 h-8 rounded-xl flex items-center justify-center transition-colors cursor-pointer shrink-0 ${
                      isLight
                        ? 'bg-white/80 hover:bg-white text-[#334155] border border-indigo-200/60'
                        : 'bg-white/10 hover:bg-white/15 text-white'
                    }`}
                  >
                    <ArrowLeft className="w-4 h-4" />
                  </button>

                  <div className="min-w-0">
                    <div
                      className={`text-sm font-bold truncate ${
                        isLight ? 'text-[#0F172A]' : 'text-white'
                      }`}
                    >
                      CINEVERSE Live Chat
                    </div>
                    <div className="flex items-center gap-1.5 text-[11px] font-medium">
                      <span
                        className={`w-2 h-2 rounded-full ${
                          settings.adminOnline ? 'bg-emerald-500' : 'bg-amber-400'
                        }`}
                      />
                      <span className={isLight ? 'text-[#475569]' : 'text-[#94A3B8]'}>
                        {settings.adminOnline ? 'Admin Online' : 'Admin Offline'}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  {conversation?.status === 'resolved' && (
                    <button
                      type="button"
                      onClick={handleStartNewConversation}
                      title="Start New Conversation"
                      className={`px-2.5 py-1.5 rounded-lg text-[11px] font-semibold flex items-center gap-1 cursor-pointer ${
                        isLight
                          ? 'bg-white text-[#4F46E5] border border-indigo-200 hover:bg-indigo-50'
                          : 'bg-white/10 text-[#A5B4FC] hover:bg-white/15'
                      }`}
                    >
                      <RotateCcw className="w-3 h-3" />
                      <span>New</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setIsOpen(false)}
                    aria-label="Close Live Chat"
                    className={`w-8 h-8 rounded-full flex items-center justify-center transition-colors cursor-pointer ${
                      isLight
                        ? 'bg-white/80 hover:bg-[#E2E8F0] text-[#334155]'
                        : 'bg-white/10 hover:bg-white/20 text-white'
                    }`}
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {/* Chat Messages Area */}
              <div className="flex-1 overflow-y-auto p-4 flex flex-col gap-3">
                {/* Availability Banner */}
                <div
                  className={`px-3.5 py-2.5 rounded-2xl text-xs leading-relaxed border ${
                    settings.adminOnline
                      ? isLight
                        ? 'bg-indigo-50/90 border-indigo-200/80 text-[#312E81]'
                        : 'bg-[#6366F1]/12 border-[#6366F1]/30 text-[#E0E7FF]'
                      : isLight
                        ? 'bg-amber-50 border-amber-200 text-amber-900'
                        : 'bg-amber-500/12 border-amber-500/30 text-amber-200'
                  }`}
                >
                  {settings.adminOnline ? settings.welcomeMessage : settings.offlineMessage}
                </div>

                {/* New Visitor Identity Form (when no active conversation yet) */}
                {(!conversationId || !conversation) && (
                  <div
                    className={`p-3.5 rounded-2xl border flex flex-col gap-2.5 ${
                      isLight
                        ? 'bg-white/90 border-indigo-200/70'
                        : 'bg-white/[0.04] border-white/10'
                    }`}
                  >
                    <div
                      className={`text-xs font-bold ${
                        isLight ? 'text-[#0F172A]' : 'text-white'
                      }`}
                    >
                      Start a Conversation
                    </div>
                    <p
                      className={`text-[11px] leading-relaxed ${
                        isLight ? 'text-[#64748B]' : 'text-[#94A3B8]'
                      }`}
                    >
                      Enter your details below and send a message to connect directly with our administrator.
                    </p>
                    <div className="flex flex-col gap-2">
                      <input
                        type="text"
                        value={visitorName}
                        onChange={(e) => setVisitorName(e.target.value)}
                        placeholder="Your Name"
                        maxLength={100}
                        required
                        className={`w-full px-3 py-2 rounded-xl text-xs border outline-none transition-colors ${
                          isLight
                            ? 'bg-[#F8FAFC] border-slate-300 text-[#0F172A] focus:border-[#6366F1]'
                            : 'bg-[#090C18] border-white/15 text-white focus:border-[#8B5CF6]'
                        }`}
                      />
                      <input
                        type="email"
                        value={visitorEmail}
                        onChange={(e) => setVisitorEmail(e.target.value)}
                        placeholder="Your Email (e.g. you@example.com)"
                        maxLength={180}
                        required
                        className={`w-full px-3 py-2 rounded-xl text-xs border outline-none transition-colors ${
                          isLight
                            ? 'bg-[#F8FAFC] border-slate-300 text-[#0F172A] focus:border-[#6366F1]'
                            : 'bg-[#090C18] border-white/15 text-white focus:border-[#8B5CF6]'
                        }`}
                      />
                    </div>
                  </div>
                )}

                {loadingMessages && (
                  <div className="flex items-center justify-center py-6 gap-2 text-xs opacity-70">
                    <Loader2 className="w-4 h-4 animate-spin text-[#8B5CF6]" />
                    <span>Loading conversation...</span>
                  </div>
                )}

                {messages.map((msg) => {
                  const isVisitor = msg.senderType === 'visitor';
                  const isReadByAdmin =
                    isVisitor && conversation ? msg.seq <= conversation.adminLastReadSeq : false;

                  return (
                    <div
                      key={msg.id}
                      className={`flex flex-col max-w-[85%] ${
                        isVisitor ? 'self-end items-end' : 'self-start items-start'
                      }`}
                    >
                      <div
                        className={`text-[10px] font-semibold mb-1 px-1 ${
                          isLight ? 'text-[#64748B]' : 'text-[#94A3B8]'
                        }`}
                      >
                        {isVisitor ? 'You' : msg.senderName || 'CINEVERSE Support'}
                      </div>
                      <div
                        className={`px-3.5 py-2.5 rounded-2xl text-xs leading-relaxed whitespace-pre-wrap break-words ${
                          isVisitor
                            ? 'bg-gradient-to-br from-[#6366F1] via-[#7C3AED] to-[#4F46E5] text-white rounded-br-sm shadow-md shadow-[#6366F1]/25'
                            : isLight
                              ? 'bg-white border border-indigo-200/80 text-[#0F172A] rounded-bl-sm shadow-sm'
                              : 'bg-white/[0.08] border border-white/15 text-white rounded-bl-sm'
                        }`}
                      >
                        {msg.text}
                      </div>
                      <div
                        className={`flex items-center gap-1 text-[10px] mt-1 px-1 tabular-nums ${
                          isLight ? 'text-[#64748B]' : 'text-[#94A3B8]'
                        }`}
                      >
                        <span>{formatSupportTimestamp(msg.createdAtMs)}</span>
                        {isVisitor && (
                          <span
                            className="inline-flex items-center gap-0.5"
                            title={isReadByAdmin ? 'Read by Support' : 'Delivered'}
                          >
                            {isReadByAdmin ? (
                              <CheckCheck className="w-3.5 h-3.5 text-cyan-400" />
                            ) : (
                              <Check className="w-3 h-3 opacity-70" />
                            )}
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })}

                {conversation?.status === 'resolved' && (
                  <div
                    className={`px-3.5 py-2.5 rounded-xl text-[11px] text-center border ${
                      isLight
                        ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                        : 'bg-emerald-500/12 border-emerald-500/30 text-emerald-300'
                    }`}
                  >
                    This conversation was marked as resolved. Send a message below to reopen it, or click &quot;New&quot; above.
                  </div>
                )}

                <div ref={chatEndRef} />
              </div>

              {/* Error Bar */}
              {chatError && (
                <div className="mx-3.5 mb-2 px-3 py-2 rounded-xl bg-red-500/15 border border-red-500/35 text-red-400 text-[11px] font-medium">
                  {chatError}
                </div>
              )}

              {/* Message Composer */}
              <form
                onSubmit={handleStartOrSendChat}
                className={`p-3 border-t flex items-end gap-2 shrink-0 ${
                  isLight
                    ? 'bg-white/95 border-indigo-200/70'
                    : 'bg-[#090C18]/90 border-white/10'
                }`}
              >
                <textarea
                  rows={1}
                  value={chatInput}
                  onChange={(e) => setChatInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.shiftKey) {
                      e.preventDefault();
                      void handleStartOrSendChat(e);
                    }
                  }}
                  placeholder={
                    conversationId && conversation
                      ? 'Type your message...'
                      : 'Write your first message...'
                  }
                  maxLength={1500}
                  className={`flex-1 resize-none px-3.5 py-2.5 rounded-xl text-xs border outline-none max-h-24 transition-colors ${
                    isLight
                      ? 'bg-[#F8FAFC] border-slate-300 text-[#0F172A] placeholder-slate-400 focus:border-[#6366F1]'
                      : 'bg-white/[0.06] border-white/15 text-white placeholder-slate-400 focus:border-[#8B5CF6]'
                  }`}
                />
                <button
                  type="submit"
                  disabled={
                    isSendingChat ||
                    !chatInput.trim() ||
                    (!conversation && (!visitorName.trim() || !isValidSupportEmail(visitorEmail)))
                  }
                  aria-label="Send message"
                  className="h-10 px-4 rounded-xl bg-gradient-to-r from-[#6366F1] via-[#7C3AED] to-[#06B6D4] text-white font-bold text-xs flex items-center justify-center gap-1.5 shadow-md shadow-[#6366F1]/30 hover:brightness-110 disabled:opacity-45 disabled:cursor-not-allowed transition-all cursor-pointer shrink-0"
                >
                  {isSendingChat ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <>
                      <Send className="w-3.5 h-3.5" />
                      <span>Send</span>
                    </>
                  )}
                </button>
              </form>
            </div>
          )}

          {/* PANEL VIEW 3: EMAIL SUPPORT */}
          {view === 'email' && (
            <div className="flex flex-col">
              <div
                className={`px-4 py-3.5 flex items-center justify-between border-b ${
                  isLight
                    ? 'bg-gradient-to-r from-[#F3EFFF] to-[#E8F4FF] border-indigo-200/70'
                    : 'bg-gradient-to-r from-[#1A1336]/90 to-[#0D1A33]/90 border-white/10'
                }`}
              >
                <div className="flex items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => setView('menu')}
                    aria-label="Back to menu"
                    className={`w-8 h-8 rounded-xl flex items-center justify-center cursor-pointer ${
                      isLight
                        ? 'bg-white/80 hover:bg-white text-[#334155] border border-indigo-200/60'
                        : 'bg-white/10 hover:bg-white/15 text-white'
                    }`}
                  >
                    <ArrowLeft className="w-4 h-4" />
                  </button>
                  <h3 className={`text-sm font-bold ${isLight ? 'text-[#0F172A]' : 'text-white'}`}>
                    Email Support
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setIsOpen(false)}
                  aria-label="Close"
                  className={`w-8 h-8 rounded-full flex items-center justify-center cursor-pointer ${
                    isLight ? 'hover:bg-slate-200 text-[#334155]' : 'hover:bg-white/15 text-white'
                  }`}
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="p-5 flex flex-col gap-4">
                <p className={`text-xs leading-relaxed ${isLight ? 'text-[#475569]' : 'text-[#CBD5E1]'}`}>
                  Reach our team directly via email for account support, broken video reports, or rights notices.
                </p>

                <div
                  className={`p-3.5 rounded-2xl border flex items-center justify-between gap-2 ${
                    isLight
                      ? 'bg-white border-indigo-200/80'
                      : 'bg-white/[0.05] border-white/15'
                  }`}
                >
                  <span className="font-mono text-xs font-semibold truncate text-[#8B5CF6]">
                    {settings.supportEmail}
                  </span>
                  <button
                    type="button"
                    onClick={handleCopyEmail}
                    className={`px-3 py-1.5 rounded-xl text-[11px] font-bold flex items-center gap-1.5 cursor-pointer shrink-0 ${
                      isLight
                        ? 'bg-indigo-50 text-[#4F46E5] hover:bg-indigo-100'
                        : 'bg-white/10 text-white hover:bg-white/15'
                    }`}
                  >
                    {copiedEmail ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>{copiedEmail ? 'Copied' : 'Copy'}</span>
                  </button>
                </div>

                <div className="flex flex-col gap-2">
                  <a
                    href={
                      isValidSupportEmail(settings.supportEmail)
                        ? `mailto:${settings.supportEmail.trim()}?subject=${encodeURIComponent('CINEVERSE Support Request')}`
                        : '#'
                    }
                    onClick={(e) => {
                      if (!isValidSupportEmail(settings.supportEmail)) {
                        e.preventDefault();
                      }
                    }}
                    className="w-full py-3 px-4 rounded-xl bg-gradient-to-r from-[#6366F1] to-[#8B5CF6] text-white text-xs font-bold flex items-center justify-center gap-2 shadow-md shadow-[#6366F1]/30 hover:brightness-110 transition-all"
                  >
                    <Mail className="w-4 h-4" />
                    <span>Open Email App</span>
                    <ExternalLink className="w-3.5 h-3.5 opacity-80" />
                  </a>

                  <button
                    type="button"
                    onClick={() => setView('contact-form')}
                    className={`w-full py-2.5 px-4 rounded-xl text-xs font-semibold border cursor-pointer transition-colors ${
                      isLight
                        ? 'bg-white border-slate-300 text-[#0F172A] hover:bg-slate-50'
                        : 'bg-white/5 border-white/15 text-white hover:bg-white/10'
                    }`}
                  >
                    Or Send a Support Request Here
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* PANEL VIEW 4: FAQ */}
          {view === 'faq' && (
            <div className="flex flex-col max-h-[520px]">
              <div
                className={`px-4 py-3.5 flex items-center justify-between border-b shrink-0 ${
                  isLight
                    ? 'bg-gradient-to-r from-[#F3EFFF] to-[#E8F4FF] border-indigo-200/70'
                    : 'bg-gradient-to-r from-[#1A1336]/90 to-[#0D1A33]/90 border-white/10'
                }`}
              >
                <div className="flex items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => setView('menu')}
                    aria-label="Back to menu"
                    className={`w-8 h-8 rounded-xl flex items-center justify-center cursor-pointer ${
                      isLight
                        ? 'bg-white/80 hover:bg-white text-[#334155] border border-indigo-200/60'
                        : 'bg-white/10 hover:bg-white/15 text-white'
                    }`}
                  >
                    <ArrowLeft className="w-4 h-4" />
                  </button>
                  <h3 className={`text-sm font-bold ${isLight ? 'text-[#0F172A]' : 'text-white'}`}>
                    Frequently Asked Questions
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setIsOpen(false)}
                  aria-label="Close"
                  className={`w-8 h-8 rounded-full flex items-center justify-center cursor-pointer ${
                    isLight ? 'hover:bg-slate-200 text-[#334155]' : 'hover:bg-white/15 text-white'
                  }`}
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="p-4 flex flex-col gap-2.5 overflow-y-auto">
                {CINEVERSE_FAQS.map((item, idx) => {
                  const open = openFaqIdx === idx;
                  return (
                    <div
                      key={item.q}
                      className={`rounded-2xl border overflow-hidden transition-colors ${
                        isLight
                          ? 'bg-white/95 border-indigo-200/75'
                          : 'bg-white/[0.04] border-white/10'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => setOpenFaqIdx(open ? null : idx)}
                        className="w-full px-3.5 py-3 text-left flex items-center justify-between gap-2 text-xs font-bold cursor-pointer"
                      >
                        <span className={isLight ? 'text-[#0F172A]' : 'text-white'}>{item.q}</span>
                        <ChevronDown
                          className={`w-4 h-4 shrink-0 transition-transform ${
                            open ? 'rotate-180 text-[#8B5CF6]' : 'opacity-60'
                          }`}
                        />
                      </button>
                      {open && (
                        <div
                          className={`px-3.5 pb-3 text-xs leading-relaxed border-t pt-2.5 ${
                            isLight
                              ? 'border-slate-100 text-[#475569]'
                              : 'border-white/10 text-[#CBD5E1]'
                          }`}
                        >
                          {item.a}
                        </div>
                      )}
                    </div>
                  );
                })}

                <button
                  type="button"
                  onClick={() => setView('chat')}
                  className="mt-1 w-full py-2.5 px-4 rounded-xl bg-gradient-to-r from-[#6366F1] to-[#8B5CF6] text-white text-xs font-bold cursor-pointer hover:brightness-110 transition-all"
                >
                  Still need help? Start Live Chat
                </button>
              </div>
            </div>
          )}

          {/* PANEL VIEW 5: CONTACT SUPPORT REQUEST FORM */}
          {view === 'contact-form' && (
            <div className="flex flex-col max-h-[560px]">
              <div
                className={`px-4 py-3.5 flex items-center justify-between border-b shrink-0 ${
                  isLight
                    ? 'bg-gradient-to-r from-[#F3EFFF] to-[#E8F4FF] border-indigo-200/70'
                    : 'bg-gradient-to-r from-[#1A1336]/90 to-[#0D1A33]/90 border-white/10'
                }`}
              >
                <div className="flex items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => setView('menu')}
                    aria-label="Back to menu"
                    className={`w-8 h-8 rounded-xl flex items-center justify-center cursor-pointer ${
                      isLight
                        ? 'bg-white/80 hover:bg-white text-[#334155] border border-indigo-200/60'
                        : 'bg-white/10 hover:bg-white/15 text-white'
                    }`}
                  >
                    <ArrowLeft className="w-4 h-4" />
                  </button>
                  <h3 className={`text-sm font-bold ${isLight ? 'text-[#0F172A]' : 'text-white'}`}>
                    Contact Support
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setIsOpen(false)}
                  aria-label="Close"
                  className={`w-8 h-8 rounded-full flex items-center justify-center cursor-pointer ${
                    isLight ? 'hover:bg-slate-200 text-[#334155]' : 'hover:bg-white/15 text-white'
                  }`}
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <form onSubmit={handleSubmitContactForm} className="p-4 flex flex-col gap-2.5 overflow-y-auto">
                {/* Anti-spam honeypot */}
                <input
                  type="text"
                  name="company"
                  tabIndex={-1}
                  autoComplete="off"
                  value={contactHoneypot}
                  onChange={(e) => setContactHoneypot(e.target.value)}
                  className="hidden"
                  aria-hidden="true"
                />

                {contactFeedback && (
                  <div
                    className={`px-3 py-2.5 rounded-xl text-xs font-medium border ${
                      contactFeedback.type === 'success'
                        ? 'bg-emerald-500/15 border-emerald-500/35 text-emerald-500'
                        : 'bg-red-500/15 border-red-500/35 text-red-400'
                    }`}
                  >
                    {contactFeedback.text}
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <input
                    type="text"
                    required
                    maxLength={100}
                    value={contactName}
                    onChange={(e) => setContactName(e.target.value)}
                    placeholder="Your Name"
                    className={`w-full px-3 py-2 rounded-xl text-xs border outline-none ${
                      isLight
                        ? 'bg-white border-slate-300 text-[#0F172A] focus:border-[#6366F1]'
                        : 'bg-white/[0.06] border-white/15 text-white focus:border-[#8B5CF6]'
                    }`}
                  />
                  <input
                    type="email"
                    required
                    maxLength={180}
                    value={contactEmail}
                    onChange={(e) => setContactEmail(e.target.value)}
                    placeholder="Email Address"
                    className={`w-full px-3 py-2 rounded-xl text-xs border outline-none ${
                      isLight
                        ? 'bg-white border-slate-300 text-[#0F172A] focus:border-[#6366F1]'
                        : 'bg-white/[0.06] border-white/15 text-white focus:border-[#8B5CF6]'
                    }`}
                  />
                </div>

                <select
                  value={contactCategory}
                  onChange={(e) => setContactCategory(e.target.value)}
                  className={`w-full px-3 py-2 rounded-xl text-xs border outline-none ${
                    isLight
                      ? 'bg-white border-slate-300 text-[#0F172A] focus:border-[#6366F1]'
                      : 'bg-[#090C18] border-white/15 text-white focus:border-[#8B5CF6]'
                  }`}
                >
                  <option value="General Inquiry">General Inquiry</option>
                  <option value="Streaming & Links">Streaming &amp; Broken Links</option>
                  <option value="Account & Watchlist">Account &amp; Watchlist</option>
                  <option value="Bug Report">Bug Report</option>
                  <option value="Rights & Removal">Rights &amp; Content Removal</option>
                </select>

                <input
                  type="text"
                  required
                  maxLength={140}
                  value={contactSubject}
                  onChange={(e) => setContactSubject(e.target.value)}
                  placeholder="Subject"
                  className={`w-full px-3 py-2 rounded-xl text-xs border outline-none ${
                    isLight
                      ? 'bg-white border-slate-300 text-[#0F172A] focus:border-[#6366F1]'
                      : 'bg-white/[0.06] border-white/15 text-white focus:border-[#8B5CF6]'
                  }`}
                />

                <textarea
                  rows={4}
                  required
                  maxLength={2000}
                  value={contactMessage}
                  onChange={(e) => setContactMessage(e.target.value)}
                  placeholder="Tell us how we can help..."
                  className={`w-full px-3 py-2.5 rounded-xl text-xs border outline-none resize-none ${
                    isLight
                      ? 'bg-white border-slate-300 text-[#0F172A] focus:border-[#6366F1]'
                      : 'bg-white/[0.06] border-white/15 text-white focus:border-[#8B5CF6]'
                  }`}
                />

                <button
                  type="submit"
                  disabled={isSubmittingContact}
                  className="w-full py-3 px-4 rounded-xl bg-gradient-to-r from-[#6366F1] via-[#7C3AED] to-[#06B6D4] text-white text-xs font-bold flex items-center justify-center gap-2 shadow-md shadow-[#6366F1]/30 hover:brightness-110 disabled:opacity-50 cursor-pointer transition-all"
                >
                  {isSubmittingContact ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <>
                      <Send className="w-3.5 h-3.5" />
                      <span>Send Message to Support</span>
                    </>
                  )}
                </button>
              </form>
            </div>
          )}
        </section>
      )}

      {/* Floating Circular Headset Launcher Button */}
      <button
        type="button"
        onClick={handleToggleOpen}
        aria-label={isOpen ? 'Close Contact Us panel' : 'Open Contact Us & Support'}
        aria-expanded={isOpen}
        style={launcherBorderStyle}
        className={`pointer-events-auto relative w-14 h-14 rounded-full flex items-center justify-center transition-all duration-200 hover:scale-105 active:scale-95 cursor-pointer ${
          isLight
            ? 'text-[#6D28D9] shadow-[0_10px_28px_-4px_rgba(124,58,237,0.38),0_0_18px_-4px_rgba(59,130,246,0.35)]'
            : 'text-white shadow-[0_10px_30px_-4px_rgba(0,0,0,0.9),0_0_24px_-2px_rgba(139,92,246,0.7),0_0_18px_-4px_rgba(34,211,238,0.5)]'
        }`}
      >
        {isOpen ? (
          <X className="w-6 h-6 transition-transform duration-200" />
        ) : (
          <Headphones className="w-6 h-6 transition-transform duration-200" strokeWidth={2.2} />
        )}

        {showLauncherDot && (
          <span
            aria-label={hasUnreadAdminReply ? 'Unread support reply' : 'Support notification'}
            className={`absolute -top-0.5 -right-0.5 w-3.5 h-3.5 rounded-full bg-[#EF4444] border-2 shadow-[0_0_10px_rgba(239,68,68,0.9)] ${
              isLight ? 'border-white' : 'border-[#0A0D18]'
            }`}
          />
        )}
      </button>
    </div>
  );
};
