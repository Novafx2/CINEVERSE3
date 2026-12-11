import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  Sparkles, Bot, Send, Loader2, Minimize2, Maximize2, X, Image as ImageIcon,
  RefreshCw, ShieldCheck, Globe, AlertTriangle, Clock, ChevronUp, ChevronDown,
  CheckCircle2, ExternalLink, PlusCircle, Zap, RotateCcw, Copy, Check
} from 'lucide-react';
import {
  GroqQuotaMetrics,
  formatPakistanTime,
  getInitialEmptyQuotaMetrics
} from '../services/groqQuotaService';
import { MovieItem } from '../types/movie';
import { auth } from '../lib/firebase';

interface GroqFloatingAssistantProps {
  onSaveMovie?: (movie: MovieItem) => Promise<any>;
  onRefreshMovies?: () => Promise<any> | void;
}

interface ResearchedMovieDraft {
  title: string;
  originalTitle?: string;
  type: 'movie' | 'tv';
  releaseYear: number | null;
  releaseDate?: string | null;
  description: string;
  genres: string[];
  country: string;
  language: string;
  rating: number | null;
  runtime?: string | null;
  director?: string | null;
  cast: string[];
  posterUrl?: string;
  backdropUrl?: string;
  sources?: Array<{ title: string; url: string; provider: string }>;
  missingFields?: string[];
}

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant' | 'system';
  content: string;
  timestamp: string;
  isError?: boolean;
  retryPrompt?: string;
  researchData?: ResearchedMovieDraft;
  posterUrl?: string;
  posterPrompt?: string;
}

const DEFAULT_MODEL = 'llama-3.3-70b-versatile';

export const GroqFloatingAssistant: React.FC<GroqFloatingAssistantProps> = ({
  onSaveMovie,
  onRefreshMovies
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [isMinimized, setIsMinimized] = useState(false);
  const [isMaximized, setIsMaximized] = useState(false);
  const [activeTab, setActiveTab] = useState<'chat' | 'quota' | 'studio' | 'research'>('chat');

  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: 'welcome',
      role: 'assistant',
      content: `### GROQ V.5 ENGINE (Admin Secured)\n\nConnected exclusively inside your CINEVERSE Admin Panel.\n\nAsk me to:\n• Research any movie, drama, or TV series via open web encyclopedias\n• Audit missing posters or duplicate titles in your catalog\n• Generate promotional 2:3 posters (when an image provider key is configured)\n• Monitor real Groq quota headers in Pakistan Time (PKT)`,
      timestamp: formatPakistanTime(new Date())
    }
  ]);
  const [inputText, setInputText] = useState('');
  const [isLoading, setIsLoading] = useState(false);

  // Engine configuration & quota state
  const [hasGroqKey, setHasGroqKey] = useState<boolean | null>(null);
  const [availableModels, setAvailableModels] = useState<string[]>([
    'llama-3.3-70b-versatile',
    'llama-3.1-8b-instant',
    'meta-llama/llama-4-scout-17b-16e-instruct'
  ]);
  const [selectedModel, setSelectedModel] = useState<string>(DEFAULT_MODEL);
  const [imageStudioStatus, setImageStudioStatus] = useState<{
    configured: boolean;
    activeProvider: string;
  }>({ configured: false, activeProvider: 'Checking...' });

  const [quota, setQuota] = useState<GroqQuotaMetrics>(getInitialEmptyQuotaMetrics());
  const [livePktClock, setLivePktClock] = useState<string>(formatPakistanTime(new Date()));
  const [isRefreshingQuota, setIsRefreshingQuota] = useState(false);
  const [isRateLimited, setIsRateLimited] = useState(false);
  const [rateLimitRetrySeconds, setRateLimitRetrySeconds] = useState(0);

  // Inline notification banner (replaces window.alert)
  const [statusBanner, setStatusBanner] = useState<{
    type: 'success' | 'error' | 'info';
    text: string;
  } | null>(null);

  // Research review-before-save draft state keyed by message ID
  const [editingDraftId, setEditingDraftId] = useState<string | null>(null);
  const [draftEdits, setDraftEdits] = useState<{
    title: string;
    type: 'movie' | 'tv';
    releaseYear: string;
    description: string;
    posterUrl: string;
  } | null>(null);
  const [isImportingDraft, setIsImportingDraft] = useState(false);
  const [customResearchQuery, setCustomResearchQuery] = useState('');

  // Poster studio state
  const [posterPrompt, setPosterPrompt] = useState('');
  const [posterStyle, setPosterStyle] = useState('cinematic');
  const [isGeneratingPoster, setIsGeneratingPoster] = useState(false);
  const [generatedPosters, setGeneratedPosters] = useState<
    Array<{ url: string; prompt: string; style: string; provider?: string }>
  >([]);
  const [copiedUrlIdx, setCopiedUrlIdx] = useState<number | null>(null);

  const chatEndRef = useRef<HTMLDivElement>(null);

  const showNotice = useCallback((type: 'success' | 'error' | 'info', text: string) => {
    setStatusBanner({ type, text });
  }, []);

  async function getAdminAuthHeaders() {
    const token = auth.currentUser ? await auth.currentUser.getIdToken() : '';
    return {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {})
    };
  }

  const fetchEngineConfigAndQuota = useCallback(async () => {
    setIsRefreshingQuota(true);
    try {
      const headers = await getAdminAuthHeaders();
      const resp = await fetch('/api/groq/config', { headers });
      if (!resp.ok) {
        if (resp.status === 404) {
          showNotice(
            'error',
            'Backend route /api/groq/config returned 404. Ensure Netlify Functions or Express server are deployed.'
          );
        }
        return;
      }
      const data = await resp.json();
      if (typeof data.hasGroqKey === 'boolean') setHasGroqKey(data.hasGroqKey);
      if (Array.isArray(data.availableModels) && data.availableModels.length > 0) {
        setAvailableModels(data.availableModels);
      }
      if (typeof data.configuredModel === 'string' && data.configuredModel) {
        setSelectedModel((prev) => prev || data.configuredModel);
      }
      if (data.imageStudio) {
        setImageStudioStatus({
          configured: Boolean(data.imageStudio.configured),
          activeProvider: data.imageStudio.activeProvider || 'Not Configured'
        });
      }
      if (data.quota) {
        setQuota(data.quota);
      }
    } catch {
      // Non-fatal background check
    } finally {
      setIsRefreshingQuota(false);
    }
  }, [showNotice]);

  useEffect(() => {
    fetchEngineConfigAndQuota();
    const interval = setInterval(fetchEngineConfigAndQuota, 30000);
    return () => clearInterval(interval);
  }, [fetchEngineConfigAndQuota]);

  // Live PKT clock tick when drawer is open on quota tab
  useEffect(() => {
    if (!isOpen) return;
    const clock = setInterval(() => {
      setLivePktClock(formatPakistanTime(new Date()));
    }, 1000);
    return () => clearInterval(clock);
  }, [isOpen]);

  // Rate limit countdown timer
  useEffect(() => {
    if (rateLimitRetrySeconds <= 0) return;
    const timer = setInterval(() => {
      setRateLimitRetrySeconds((prev) => {
        if (prev <= 1) {
          setIsRateLimited(false);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(timer);
  }, [rateLimitRetrySeconds]);

  // Auto scroll chat
  useEffect(() => {
    if (isOpen && !isMinimized && activeTab === 'chat') {
      chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages, isOpen, isMinimized, activeTab, isLoading]);

  const handleSendMessage = async (textToSend?: string, options?: { isRetry?: boolean }) => {
    const text = (textToSend ?? inputText).trim();
    if (!text || isLoading || isRateLimited) return;

    if (!textToSend) setInputText('');
    setStatusBanner(null);

    const userMsg: ChatMessage = {
      id: `msg_${Date.now()}`,
      role: 'user',
      content: text,
      timestamp: formatPakistanTime(new Date())
    };

    const conversationSnapshot = options?.isRetry
      ? messages.filter((m) => !m.isError)
      : [...messages.filter((m) => !m.isError), userMsg];

    if (!options?.isRetry) {
      setMessages((prev) => [...prev, userMsg]);
    }
    setActiveTab('chat');
    setIsLoading(true);

    try {
      const headers = await getAdminAuthHeaders();
      const resp = await fetch('/api/groq/chat', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          messages: conversationSnapshot.map((m) => ({ role: m.role, content: m.content })),
          model: selectedModel
        })
      });

      const data = await resp.json().catch(() => ({} as Record<string, any>));

      if (data.quota) {
        setQuota(data.quota);
      }

      if (resp.status === 401 || resp.status === 403) {
        throw new Error(data.message || 'Access denied: Verified administrator sign-in required.');
      }

      if (resp.status === 429) {
        const retrySec = Number(data.retryAfterSeconds) > 0 ? Number(data.retryAfterSeconds) : 60;
        setIsRateLimited(true);
        setRateLimitRetrySeconds(retrySec);
        throw new Error(data.message || 'Groq API quota or rate limit exceeded (HTTP 429).');
      }

      if (!resp.ok) {
        throw new Error(
          data.message || `Server returned status ${resp.status} for /api/groq/chat.`
        );
      }

      setHasGroqKey(true);
      const assistantReply = data.message?.content || 'Task processed by GROQ V.5 ENGINE.';

      setMessages((prev) => [
        ...prev,
        {
          id: `msg_asst_${Date.now()}`,
          role: 'assistant',
          content: assistantReply,
          timestamp: formatPakistanTime(new Date()),
          researchData: data.researchData
        }
      ]);
    } catch (err: any) {
      const errMsg = err?.message || 'Failed to communicate with Groq AI backend.';
      setMessages((prev) => [
        ...prev,
        {
          id: `msg_err_${Date.now()}`,
          role: 'assistant',
          content: errMsg,
          timestamp: formatPakistanTime(new Date()),
          isError: true,
          retryPrompt: text
        }
      ]);
    } finally {
      setIsLoading(false);
    }
  };

  const handleGeneratePoster = async () => {
    if (!posterPrompt.trim() || isGeneratingPoster) return;
    setIsGeneratingPoster(true);
    setStatusBanner(null);

    try {
      const headers = await getAdminAuthHeaders();
      const resp = await fetch('/api/ai/generate-image', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          prompt: posterPrompt.trim(),
          style: posterStyle,
          aspectRatio: '2:3'
        })
      });

      const data = await resp.json().catch(() => ({} as Record<string, any>));
      if (!resp.ok || !data.ok || !data.imageUrl) {
        showNotice('error', data.message || `Poster generation failed (HTTP ${resp.status}).`);
        return;
      }

      setGeneratedPosters((prev) => [
        {
          url: data.imageUrl,
          prompt: posterPrompt.trim(),
          style: posterStyle,
          provider: data.provider
        },
        ...prev
      ]);
      showNotice('success', `Generated poster via ${data.provider || 'AI Image Studio'}.`);
    } catch (e: any) {
      showNotice('error', e?.message || 'Network error while generating poster.');
    } finally {
      setIsGeneratingPoster(false);
    }
  };

  const openDraftEditor = (msgId: string, research: ResearchedMovieDraft) => {
    setEditingDraftId(msgId);
    setDraftEdits({
      title: research.title || '',
      type: research.type === 'tv' ? 'tv' : 'movie',
      releaseYear: research.releaseYear ? String(research.releaseYear) : '',
      description: research.description || '',
      posterUrl: research.posterUrl || ''
    });
  };

  const handleConfirmImport = async (research: ResearchedMovieDraft) => {
    if (!onSaveMovie) {
      showNotice('error', 'Database save callback is currently unavailable.');
      return;
    }
    const finalTitle = (draftEdits?.title || research.title || '').trim();
    if (!finalTitle) {
      showNotice('error', 'A title is required before saving to the library.');
      return;
    }
    const parsedYear = draftEdits?.releaseYear
      ? parseInt(draftEdits.releaseYear, 10)
      : research.releaseYear;

    setIsImportingDraft(true);
    setStatusBanner(null);
    try {
      const newMovie: MovieItem = {
        id: `movie_${Date.now()}`,
        title: finalTitle,
        originalTitle: research.originalTitle || finalTitle,
        type: draftEdits?.type || (research.type === 'tv' ? 'tv' : 'movie'),
        releaseYear: parsedYear || new Date().getFullYear(),
        releaseDate: research.releaseDate || undefined,
        synopsis:
          (draftEdits?.description || research.description || '').trim() ||
          `Verified encyclopedia summary for ${finalTitle}.`,
        posterUrl: (draftEdits?.posterUrl || research.posterUrl || '').trim(),
        backdropUrl: (draftEdits?.posterUrl || research.backdropUrl || research.posterUrl || '').trim(),
        genres: Array.isArray(research.genres) && research.genres.length > 0 ? research.genres : ['Drama'],
        countryOfOrigin: research.country || 'US',
        language: research.language || 'English',
        imdbRating: typeof research.rating === 'number' ? research.rating : 0,
        rating: 'PG-13',
        matchScore: 90,
        duration: research.runtime || '',
        cast: Array.isArray(research.cast)
          ? research.cast.map((c: string) => ({ name: c, role: 'Cast', avatar: '' }))
          : [],
        director: research.director || '',
        reviews: [],
        status: 'published',
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
      };

      await onSaveMovie(newMovie);
      setEditingDraftId(null);
      setDraftEdits(null);
      showNotice('success', `Saved "${newMovie.title}" to CINEVERSE library.`);
      await onRefreshMovies?.();
    } catch (e: any) {
      showNotice('error', `Import error: ${e?.message || 'Failed to save record.'}`);
    } finally {
      setIsImportingDraft(false);
    }
  };

  const handleCopyPosterUrl = async (url: string, idx: number) => {
    try {
      await navigator.clipboard.writeText(url);
      setCopiedUrlIdx(idx);
      setTimeout(() => setCopiedUrlIdx(null), 2000);
    } catch {
      showNotice('info', 'Copy failed. Right-click the image to save.');
    }
  };

  const hasValidReqBar =
    quota.requestsUsed !== null && quota.requestLimit !== null && quota.requestLimit > 0;
  const percentUsed = hasValidReqBar
    ? Math.min(100, Math.round((quota.requestsUsed! / quota.requestLimit!) * 100))
    : null;

  return (
    <div className="fixed bottom-20 md:bottom-6 right-3 sm:right-6 z-50 font-sans">
      {/* Floating Trigger Button (Admin Only) */}
      {!isOpen && (
        <button
          type="button"
          onClick={() => setIsOpen(true)}
          aria-label="Open GROQ V.5 ENGINE Admin AI Assistant"
          className="group relative flex items-center gap-2.5 sm:gap-3 px-3.5 sm:px-5 py-2.5 sm:py-3.5 rounded-full bg-gradient-to-r from-[#0a0c16] via-[#121829] to-[#1a0f1c] border border-[#3B82F6]/60 hover:border-[#E50935] shadow-[0_0_28px_rgba(59,130,246,0.3)] hover:shadow-[0_0_35px_rgba(229,9,53,0.45)] transition-all duration-300 hover:scale-[1.03]"
        >
          <div className="relative flex items-center justify-center w-8 h-8 rounded-full bg-gradient-to-tr from-[#3B82F6] to-[#E50935] text-white shadow-md shrink-0">
            <Sparkles className="w-4 h-4" />
          </div>
          <div className="flex flex-col text-left">
            <span className="text-[11px] sm:text-xs font-black tracking-wider text-white flex items-center gap-1.5 whitespace-nowrap">
              <span>GROQ V.5 ENGINE</span>
              <span
                className={`w-2 h-2 rounded-full ${
                  hasGroqKey === false ? 'bg-amber-400' : 'bg-emerald-400'
                }`}
              />
            </span>
            <span className="text-[10px] text-emerald-400 font-mono flex items-center gap-1 whitespace-nowrap">
              <ShieldCheck className="w-3 h-3 shrink-0" />
              <span>Admin Secured</span>
            </span>
          </div>
        </button>
      )}

      {/* Main Floating Chat & Dashboard Panel */}
      {isOpen && (
        <div
          className={`flex flex-col bg-[#0a0c16]/95 border border-[#3B82F6]/50 backdrop-blur-2xl shadow-[0_20px_60px_rgba(0,0,0,0.85)] rounded-3xl overflow-hidden transition-all duration-300 ${
            isMaximized
              ? 'fixed inset-3 sm:inset-8 z-50 w-auto h-auto'
              : isMinimized
              ? 'w-72 sm:w-80 h-16'
              : 'w-[calc(100vw-1.5rem)] max-w-[460px] h-[74vh] max-h-[640px]'
          }`}
        >
          {/* Header */}
          <div className="px-4 py-3.5 bg-gradient-to-r from-[#121829] via-[#101424] to-[#1a0e18] border-b border-white/10 flex items-center justify-between gap-2 shrink-0">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-7 h-7 rounded-full bg-gradient-to-br from-[#3B82F6] to-[#E50935] flex items-center justify-center text-white shadow-sm shrink-0">
                <Bot className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <div className="text-xs font-black text-white flex items-center gap-1.5">
                  <span className="truncate">GROQ V.5 ENGINE</span>
                  <span className="text-[9px] px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-400 font-mono font-bold flex items-center gap-1 shrink-0">
                    <ShieldCheck className="w-2.5 h-2.5" /> Admin
                  </span>
                </div>
                <div className="text-[10px] text-[#B8B4BC] font-mono truncate">
                  {hasGroqKey === false
                    ? 'GROQ_API_KEY Missing on Server'
                    : hasGroqKey === true
                    ? `Live Groq • ${selectedModel}`
                    : 'Connecting Backend...'}
                </div>
              </div>
            </div>

            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={() => setIsMinimized(!isMinimized)}
                className="p-1.5 rounded-xl hover:bg-white/10 text-white/70 hover:text-white transition-colors"
                aria-label={isMinimized ? 'Expand assistant' : 'Minimize assistant'}
                title={isMinimized ? 'Expand' : 'Minimize'}
              >
                {isMinimized ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
              </button>
              <button
                type="button"
                onClick={() => {
                  setIsMinimized(false);
                  setIsMaximized(!isMaximized);
                }}
                className="p-1.5 rounded-xl hover:bg-white/10 text-white/70 hover:text-white transition-colors"
                aria-label={isMaximized ? 'Restore size' : 'Maximize assistant'}
                title={isMaximized ? 'Restore' : 'Maximize'}
              >
                {isMaximized ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
              </button>
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                className="p-1.5 rounded-xl hover:bg-red-500/20 text-red-400 hover:text-red-300 transition-colors"
                aria-label="Close assistant"
                title="Close"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {!isMinimized && (
            <>
              {/* Navigation Tabs */}
              <div className="grid grid-cols-4 gap-1 p-2 bg-[#0e1222] border-b border-white/10 text-xs font-bold shrink-0">
                {[
                  { id: 'chat', label: 'Chat', icon: Bot },
                  { id: 'quota', label: 'Quota', icon: Zap },
                  { id: 'studio', label: 'Posters', icon: ImageIcon },
                  { id: 'research', label: 'Research', icon: Globe }
                ].map((tab) => {
                  const Icon = tab.icon;
                  const isActive = activeTab === tab.id;
                  return (
                    <button
                      type="button"
                      key={tab.id}
                      onClick={() => setActiveTab(tab.id as any)}
                      className={`py-2 px-1.5 rounded-xl flex items-center justify-center gap-1.5 transition-all ${
                        isActive
                          ? 'bg-[#3B82F6] text-white shadow-md'
                          : 'text-[#B8B4BC] hover:text-white hover:bg-white/5'
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5 shrink-0" />
                      <span className="truncate text-[11px]">{tab.label}</span>
                    </button>
                  );
                })}
              </div>

              {/* Inline Status / Error Notice Banner */}
              {statusBanner && (
                <div
                  className={`px-3.5 py-2.5 border-b text-[11px] flex items-center justify-between gap-2 shrink-0 ${
                    statusBanner.type === 'error'
                      ? 'bg-red-500/15 border-red-500/30 text-red-200'
                      : statusBanner.type === 'success'
                      ? 'bg-emerald-500/15 border-emerald-500/30 text-emerald-200'
                      : 'bg-blue-500/15 border-blue-500/30 text-blue-200'
                  }`}
                >
                  <div className="flex items-center gap-2 min-w-0">
                    {statusBanner.type === 'success' ? (
                      <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                    ) : (
                      <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
                    )}
                    <span className="leading-snug">{statusBanner.text}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setStatusBanner(null)}
                    className="p-1 rounded hover:bg-white/10 shrink-0"
                    aria-label="Dismiss notice"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}

              {/* Rate Limit Alert Banner */}
              {isRateLimited && (
                <div className="p-3 bg-red-500/20 border-b border-red-500/40 text-red-200 text-xs flex items-center gap-2 shrink-0">
                  <AlertTriangle className="w-4 h-4 text-red-400 shrink-0" />
                  <div>
                    <strong>
                      {quota.limitType === 'spending_limit' ? 'Spending Limit' : 'Rate Limit'} (HTTP 429):
                    </strong>{' '}
                    Cooldown{' '}
                    <span className="font-mono tabular-nums font-bold text-white">
                      {rateLimitRetrySeconds}s
                    </span>{' '}
                    (Reset: {quota.pakistanResetTimeStr})
                  </div>
                </div>
              )}

              {/* TAB 1: CHAT AGENT */}
              {activeTab === 'chat' && (
                <div className="flex-1 flex flex-col min-h-0">
                  {/* Active Model Selector Strip */}
                  <div className="px-3.5 py-2 border-b border-white/5 bg-black/40 flex items-center justify-between gap-2 text-[10px] shrink-0">
                    <span className="text-white/50 font-mono">Model:</span>
                    <select
                      aria-label="Select Groq model"
                      value={selectedModel}
                      onChange={(e) => setSelectedModel(e.target.value)}
                      className="bg-[#121829] border border-white/10 rounded-lg px-2 py-1 text-[11px] text-white font-mono focus:outline-none focus:border-[#3B82F6] max-w-[230px]"
                    >
                      {availableModels.map((modelId) => (
                        <option key={modelId} value={modelId}>
                          {modelId}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="flex-1 overflow-y-auto p-3.5 sm:p-4 space-y-4">
                    {messages.map((m) => {
                      const isUser = m.role === 'user';
                      const isEditingThis = editingDraftId === m.id && draftEdits !== null;
                      return (
                        <div key={m.id} className={`flex flex-col ${isUser ? 'items-end' : 'items-start'}`}>
                          <div className="text-[10px] text-white/40 mb-1 font-mono tabular-nums">
                            {isUser ? 'Admin' : 'GROQ V.5 ENGINE'} • {m.timestamp}
                          </div>
                          <div
                            className={`p-3.5 rounded-2xl text-xs leading-relaxed max-w-[92%] whitespace-pre-wrap break-words ${
                              isUser
                                ? 'bg-gradient-to-r from-[#E50935] to-[#9E0E2A] text-white shadow-md'
                                : m.isError
                                ? 'bg-red-950/50 border border-red-500/40 text-red-100 shadow-md'
                                : 'bg-[#141a2e] border border-white/10 text-white/90 shadow-md font-sans'
                            }`}
                          >
                            {m.isError ? (
                              <div className="space-y-2.5">
                                <div className="flex items-start gap-2">
                                  <AlertTriangle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
                                  <span>{m.content}</span>
                                </div>
                                {m.retryPrompt && (
                                  <button
                                    type="button"
                                    disabled={isLoading || isRateLimited}
                                    onClick={() => handleSendMessage(m.retryPrompt, { isRetry: true })}
                                    className="px-3 py-1.5 rounded-xl bg-red-600/80 hover:bg-red-600 text-white font-bold text-[11px] flex items-center gap-1.5 transition-colors disabled:opacity-50"
                                  >
                                    <RotateCcw className="w-3.5 h-3.5" />
                                    <span>Retry Request</span>
                                  </button>
                                )}
                              </div>
                            ) : (
                              m.content
                            )}

                            {/* Review-Before-Add Verified Research Card */}
                            {m.researchData && (
                              <div className="mt-3 pt-3 border-t border-white/10 space-y-2.5">
                                <div className="flex items-center justify-between gap-2 flex-wrap">
                                  <span className="text-[11px] text-emerald-400 font-semibold">
                                    Independent Research Ready ({m.researchData.type.toUpperCase()})
                                  </span>
                                  {m.researchData.sources && m.researchData.sources.length > 0 && (
                                    <div className="flex items-center gap-2 flex-wrap">
                                      {m.researchData.sources.slice(0, 2).map((src, i) => (
                                        <a
                                          key={i}
                                          href={src.url}
                                          target="_blank"
                                          rel="noreferrer"
                                          className="text-[10px] text-[#60A5FA] hover:underline flex items-center gap-0.5"
                                        >
                                          <span>{src.provider}</span>
                                          <ExternalLink className="w-2.5 h-2.5" />
                                        </a>
                                      ))}
                                    </div>
                                  )}
                                </div>

                                {isEditingThis ? (
                                  <div className="p-2.5 rounded-xl bg-black/50 border border-white/15 space-y-2 text-[11px]">
                                    <input
                                      type="text"
                                      value={draftEdits.title}
                                      onChange={(e) =>
                                        setDraftEdits((prev) =>
                                          prev ? { ...prev, title: e.target.value } : prev
                                        )
                                      }
                                      placeholder="Title"
                                      className="w-full px-2.5 py-1.5 rounded-lg bg-black/60 border border-white/10 text-white"
                                    />
                                    <div className="grid grid-cols-2 gap-2">
                                      <select
                                        value={draftEdits.type}
                                        onChange={(e) =>
                                          setDraftEdits((prev) =>
                                            prev
                                              ? {
                                                  ...prev,
                                                  type: e.target.value === 'tv' ? 'tv' : 'movie'
                                                }
                                              : prev
                                          )
                                        }
                                        className="px-2 py-1.5 rounded-lg bg-black/60 border border-white/10 text-white"
                                      >
                                        <option value="movie">Movie</option>
                                        <option value="tv">TV Series</option>
                                      </select>
                                      <input
                                        type="text"
                                        value={draftEdits.releaseYear}
                                        onChange={(e) =>
                                          setDraftEdits((prev) =>
                                            prev ? { ...prev, releaseYear: e.target.value } : prev
                                          )
                                        }
                                        placeholder="Year"
                                        className="px-2.5 py-1.5 rounded-lg bg-black/60 border border-white/10 text-white"
                                      />
                                    </div>
                                    <input
                                      type="text"
                                      value={draftEdits.posterUrl}
                                      onChange={(e) =>
                                        setDraftEdits((prev) =>
                                          prev ? { ...prev, posterUrl: e.target.value } : prev
                                        )
                                      }
                                      placeholder="Verified Poster URL (optional)"
                                      className="w-full px-2.5 py-1.5 rounded-lg bg-black/60 border border-white/10 text-white"
                                    />
                                    <textarea
                                      rows={3}
                                      value={draftEdits.description}
                                      onChange={(e) =>
                                        setDraftEdits((prev) =>
                                          prev ? { ...prev, description: e.target.value } : prev
                                        )
                                      }
                                      placeholder="Synopsis"
                                      className="w-full px-2.5 py-1.5 rounded-lg bg-black/60 border border-white/10 text-white"
                                    />
                                    <div className="flex items-center gap-2 pt-1">
                                      <button
                                        type="button"
                                        disabled={isImportingDraft}
                                        onClick={() => handleConfirmImport(m.researchData!)}
                                        className="flex-1 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold flex items-center justify-center gap-1 disabled:opacity-50"
                                      >
                                        {isImportingDraft ? (
                                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                        ) : (
                                          <PlusCircle className="w-3.5 h-3.5" />
                                        )}
                                        <span>Confirm &amp; Save</span>
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => {
                                          setEditingDraftId(null);
                                          setDraftEdits(null);
                                        }}
                                        className="px-2.5 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white"
                                      >
                                        Cancel
                                      </button>
                                    </div>
                                  </div>
                                ) : (
                                  onSaveMovie && (
                                    <div className="flex items-center gap-2">
                                      <button
                                        type="button"
                                        onClick={() => openDraftEditor(m.id, m.researchData!)}
                                        className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs flex items-center gap-1.5 shadow-sm transition-all"
                                      >
                                        <PlusCircle className="w-3.5 h-3.5" />
                                        <span>Review &amp; Add to Library</span>
                                      </button>
                                    </div>
                                  )
                                )}
                              </div>
                            )}
                          </div>
                        </div>
                      );
                    })}

                    {isLoading && (
                      <div className="flex items-center gap-2.5 p-3 rounded-2xl bg-[#141a2e] border border-white/10 text-xs text-white/70 w-fit animate-pulse">
                        <Loader2 className="w-4 h-4 animate-spin text-[#3B82F6]" />
                        <span>Querying Groq AI Engine...</span>
                      </div>
                    )}
                    <div ref={chatEndRef} />
                  </div>

                  {/* Input bar */}
                  <div className="p-3 border-t border-white/10 bg-[#0e1222] flex items-center gap-2 shrink-0">
                    <input
                      type="text"
                      value={inputText}
                      onChange={(e) => setInputText(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' && !e.shiftKey) {
                          e.preventDefault();
                          handleSendMessage();
                        }
                      }}
                      disabled={isLoading || isRateLimited}
                      placeholder="Ask research, audit missing posters, or chat..."
                      className="flex-1 min-w-0 bg-black/60 border border-white/10 focus:border-[#3B82F6] px-3.5 py-2.5 rounded-2xl text-xs text-white placeholder-white/40 focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => handleSendMessage()}
                      disabled={isLoading || !inputText.trim() || isRateLimited}
                      aria-label="Send message"
                      className="px-3.5 py-2.5 rounded-2xl bg-[#3B82F6] hover:bg-blue-600 text-white font-bold text-xs flex items-center justify-center transition-all disabled:opacity-50 shrink-0"
                    >
                      {isLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
                    </button>
                  </div>
                </div>
              )}

              {/* TAB 2: LIVE QUOTA DASHBOARD (Pakistan Time / Asia/Karachi) */}
              {activeTab === 'quota' && (
                <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4 text-xs">
                  <div className="p-4 rounded-2xl bg-gradient-to-r from-blue-950/40 to-indigo-950/40 border border-[#3B82F6]/30 space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-white uppercase tracking-wider text-[11px]">
                        Groq Quota (Asia/Karachi PKT)
                      </span>
                      <button
                        type="button"
                        onClick={fetchEngineConfigAndQuota}
                        disabled={isRefreshingQuota}
                        className="px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/20 text-white font-mono text-[10px] flex items-center gap-1 disabled:opacity-50"
                      >
                        <RefreshCw className={`w-3 h-3 ${isRefreshingQuota ? 'animate-spin' : ''}`} />
                        <span>Refresh</span>
                      </button>
                    </div>

                    {percentUsed !== null ? (
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between text-white/70 font-mono tabular-nums">
                          <span>{percentUsed}% Used</span>
                          <span>{Math.max(0, 100 - percentUsed)}% Remaining</span>
                        </div>
                        <div className="w-full h-2 rounded-full bg-black/60 overflow-hidden">
                          <div
                            className="h-full bg-gradient-to-r from-[#3B82F6] to-[#E50935] transition-all duration-500"
                            style={{ width: `${percentUsed}%` }}
                          />
                        </div>
                      </div>
                    ) : (
                      <p className="text-[11px] text-white/60 leading-relaxed">
                        Send a Groq chat prompt to capture live <code className="text-white/90">x-ratelimit-*</code> API response headers from Groq.
                      </p>
                    )}
                  </div>

                  <div className="grid grid-cols-2 gap-3 font-mono tabular-nums">
                    <div className="p-3 rounded-xl bg-black/50 border border-white/10 space-y-1">
                      <span className="text-white/50 text-[10px] block">Requests Remaining</span>
                      <span className="text-sm font-bold text-emerald-400">
                        {quota.requestsRemaining !== null ? quota.requestsRemaining.toLocaleString() : 'N/A'}
                      </span>
                    </div>
                    <div className="p-3 rounded-xl bg-black/50 border border-white/10 space-y-1">
                      <span className="text-white/50 text-[10px] block">Request Limit</span>
                      <span className="text-sm font-bold text-white">
                        {quota.requestLimit !== null ? quota.requestLimit.toLocaleString() : 'N/A'}
                      </span>
                    </div>
                    <div className="p-3 rounded-xl bg-black/50 border border-white/10 space-y-1">
                      <span className="text-white/50 text-[10px] block">Tokens Remaining</span>
                      <span className="text-sm font-bold text-emerald-400">
                        {quota.tokensRemaining !== null ? quota.tokensRemaining.toLocaleString() : 'N/A'}
                      </span>
                    </div>
                    <div className="p-3 rounded-xl bg-black/50 border border-white/10 space-y-1">
                      <span className="text-white/50 text-[10px] block">Token Limit</span>
                      <span className="text-sm font-bold text-white">
                        {quota.tokenLimit !== null ? quota.tokenLimit.toLocaleString() : 'N/A'}
                      </span>
                    </div>
                    <div className="p-3 rounded-xl bg-black/50 border border-white/10 space-y-1">
                      <span className="text-white/50 text-[10px] block">Session Requests</span>
                      <span className="text-sm font-bold text-white">{quota.appSessionRequests}</span>
                    </div>
                    <div className="p-3 rounded-xl bg-black/50 border border-white/10 space-y-1">
                      <span className="text-white/50 text-[10px] block">Session Tokens</span>
                      <span className="text-sm font-bold text-white">
                        {quota.appSessionTokens.toLocaleString()}
                      </span>
                    </div>
                  </div>

                  <div className="p-3.5 rounded-xl bg-black/50 border border-white/10 space-y-2 font-mono tabular-nums">
                    <div className="flex items-center justify-between">
                      <span className="text-white/60 flex items-center gap-1.5">
                        <Clock className="w-3.5 h-3.5 text-[#3B82F6]" />
                        <span>Pakistan Time:</span>
                      </span>
                      <span className="font-bold text-white">{livePktClock}</span>
                    </div>
                    <div className="flex items-center justify-between border-t border-white/5 pt-2">
                      <span className="text-white/60">Next Quota Reset (PKT):</span>
                      <span className="font-bold text-emerald-400">{quota.pakistanResetTimeStr}</span>
                    </div>
                  </div>
                </div>
              )}

              {/* TAB 3: AI POSTER STUDIO */}
              {activeTab === 'studio' && (
                <div className="flex-1 overflow-y-auto p-4 space-y-4 text-xs">
                  <div className="p-3 rounded-xl bg-black/50 border border-white/10 flex items-center justify-between">
                    <span className="text-white/60">Active Image Provider:</span>
                    <span
                      className={`font-mono font-bold ${
                        imageStudioStatus.configured ? 'text-emerald-400' : 'text-amber-300'
                      }`}
                    >
                      {imageStudioStatus.activeProvider}
                    </span>
                  </div>

                  <div className="space-y-2">
                    <label className="font-semibold text-white/80">
                      Cinematic Poster Prompt (2:3 Portrait)
                    </label>
                    <textarea
                      rows={3}
                      value={posterPrompt}
                      onChange={(e) => setPosterPrompt(e.target.value)}
                      placeholder="e.g. Cyberpunk detective standing in rain under neon Tokyo lights, cinematic poster art..."
                      className="w-full p-3 bg-black/60 border border-white/10 focus:border-[#3B82F6] rounded-2xl text-white placeholder-white/40 focus:outline-none"
                    />
                  </div>

                  <div className="flex items-center gap-2">
                    <select
                      value={posterStyle}
                      onChange={(e) => setPosterStyle(e.target.value)}
                      className="flex-1 p-2.5 bg-black/60 border border-white/10 rounded-xl text-white"
                    >
                      <option value="cinematic">Cinematic 4K Master</option>
                      <option value="retro-poster">Vintage 80s Illustrated Poster</option>
                      <option value="drama-thumbnail">Drama Key Visual Portrait</option>
                      <option value="category-banner">Category Showcase Art</option>
                    </select>

                    <button
                      type="button"
                      onClick={handleGeneratePoster}
                      disabled={isGeneratingPoster || !posterPrompt.trim()}
                      className="px-4 py-2.5 rounded-xl bg-[#E50935] hover:bg-[#c8082e] text-white font-bold flex items-center gap-1.5 transition-all disabled:opacity-50"
                    >
                      {isGeneratingPoster ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <Sparkles className="w-4 h-4" />
                      )}
                      <span>Generate</span>
                    </button>
                  </div>

                  <div className="p-2.5 rounded-xl bg-amber-500/10 border border-amber-500/20 text-[11px] text-amber-200">
                    <strong>Note:</strong> Requires <code className="text-white">IMAGE_GENERATION_API_KEY</code> or{' '}
                    <code className="text-white">GEMINI_API_KEY</code> on the server. AI artwork is original synthetic media.
                  </div>

                  <div className="grid grid-cols-2 gap-3 pt-1">
                    {generatedPosters.map((p, idx) => (
                      <div key={idx} className="p-2 rounded-xl bg-black/40 border border-white/10 space-y-2">
                        <div className="aspect-[2/3] rounded-lg overflow-hidden bg-neutral-900">
                          <img src={p.url} alt={p.prompt} className="w-full h-full object-cover" />
                        </div>
                        <div className="flex items-center justify-between gap-1">
                          <p className="text-[10px] text-white/70 truncate flex-1">{p.prompt}</p>
                          <button
                            type="button"
                            onClick={() => handleCopyPosterUrl(p.url, idx)}
                            className="p-1 rounded bg-white/10 hover:bg-white/20 text-white shrink-0"
                            title="Copy poster URL"
                          >
                            {copiedUrlIdx === idx ? (
                              <Check className="w-3 h-3 text-emerald-400" />
                            ) : (
                              <Copy className="w-3 h-3" />
                            )}
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* TAB 4: INDEPENDENT RESEARCH */}
              {activeTab === 'research' && (
                <div className="flex-1 overflow-y-auto p-4 space-y-4 text-xs">
                  <div className="p-4 rounded-2xl bg-[#141a2e] border border-white/10 space-y-3">
                    <h4 className="font-bold text-white flex items-center gap-2">
                      <Globe className="w-4 h-4 text-[#3B82F6]" />
                      <span>Independent Open Web Research</span>
                    </h4>
                    <p className="text-white/70 leading-relaxed text-[11px]">
                      Queries Wikipedia REST, Wikidata (CC0), and DuckDuckGo web knowledge directly without TMDB, TVMaze, IMDb, or OMDb APIs. Unverified fields remain blank for manual review.
                    </p>
                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        value={customResearchQuery}
                        onChange={(e) => setCustomResearchQuery(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' && customResearchQuery.trim()) {
                            handleSendMessage(`Research movie or series: ${customResearchQuery.trim()}`);
                            setCustomResearchQuery('');
                          }
                        }}
                        placeholder="Enter title (e.g. Parizaad, Dune)..."
                        className="flex-1 bg-black/60 border border-white/10 focus:border-[#3B82F6] px-3 py-2 rounded-xl text-xs text-white placeholder-white/40 focus:outline-none"
                      />
                      <button
                        type="button"
                        disabled={!customResearchQuery.trim() || isLoading}
                        onClick={() => {
                          handleSendMessage(`Research movie or series: ${customResearchQuery.trim()}`);
                          setCustomResearchQuery('');
                        }}
                        className="px-3.5 py-2 rounded-xl bg-[#3B82F6] hover:bg-blue-600 text-white font-bold disabled:opacity-50"
                      >
                        Go
                      </button>
                    </div>
                    <button
                      type="button"
                      disabled={isLoading}
                      onClick={() => handleSendMessage('Research movie Interstellar')}
                      className="w-full py-2.5 rounded-xl bg-white/10 hover:bg-white/15 text-white font-semibold transition-all disabled:opacity-50"
                    >
                      Quick Test: Research Interstellar
                    </button>
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      )}
    </div>
  );
};
