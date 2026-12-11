import React, { useState, useEffect, useRef } from 'react';
import {
  Sparkles, Bot, Send, Loader2, AlertTriangle, Film, CheckCircle2,
  ExternalLink, Image, Search, HardDrive, RefreshCw, Trash2, Check,
  Copy, ArrowRight, ShieldCheck, Database, Wrench, X, Eye, FileText,
  Sliders, Plus, Globe, Radio, TrendingUp, HelpCircle, StopCircle,
  UploadCloud, Hash
} from 'lucide-react';
import { MovieItem } from '../../types/movie';
import { GroqChatMessage } from '../../services/groqEngineService';
import { auth } from '../../lib/firebase';

interface AdminAiCommandCenterProps {
  movies: MovieItem[];
  onSaveMovie?: (movie: MovieItem) => Promise<boolean | void>;
  onRefreshMovies?: () => Promise<void> | void;
  onApplyToCatalogue?: (draft: {
    title: string;
    description: string;
    genres: string[];
    type: 'movie' | 'tv';
  }) => void;
}

type EngineTab = 'agent' | 'image_studio' | 'metadata_intelligence' | 'config' | 'audit_logs';

export const AdminAiCommandCenter: React.FC<AdminAiCommandCenterProps> = ({
  movies,
  onSaveMovie,
  onRefreshMovies
}) => {
  const [activeTab, setActiveTab] = useState<EngineTab>('agent');

  // Chat agent state
  const [messages, setMessages] = useState<GroqChatMessage[]>([
    {
      role: 'assistant',
      content: `### ⚡ GROQ V.5 ENGINE Online\n\nI am your autonomous entertainment command assistant. I possess 17 real tool integrations connected to your live CINEVERSE database and media services.\n\nHow can I assist you with catalog management, metadata research, or promotional artwork today?`
    }
  ]);
  const [inputText, setInputText] = useState('');
  const [isGenerating, setIsGenerating] = useState(false);
  const [abortController, setAbortController] = useState<AbortController | null>(null);
  const [selectedModel, setSelectedModel] = useState('llama-3.3-70b-versatile');
  const [engineConfig, setEngineConfig] = useState<{
    hasGroqKey: boolean;
    configuredModel: string;
    availableModels: string[];
    imageStudio: any;
    metadataProviders: any;
  } | null>(null);

  // Tool execution results history for display
  const [recentToolExecutions, setRecentToolExecutions] = useState<any[]>([]);
  const [actionLogs, setActionLogs] = useState<Array<{
    id: string;
    timestamp: string;
    toolName: string;
    arguments: any;
    status: 'success' | 'error';
    summary: string;
  }>>([]);

  // AI Image Studio state
  const [imagePrompt, setImagePrompt] = useState('');
  const [imageStyle, setImageStyle] = useState('cinematic');
  const [aspectRatio, setAspectRatio] = useState('2:3');
  const [isGeneratingImage, setIsGeneratingImage] = useState(false);
  const [generatedImages, setGeneratedImages] = useState<Array<{
    id: string;
    url: string;
    prompt: string;
    style: string;
    aspectRatio: string;
    timestamp: string;
  }>>([]);
  const [selectedMovieForAttachment, setSelectedMovieForAttachment] = useState<string>('');
  const [attachFeedback, setAttachFeedback] = useState<string | null>(null);

  // Metadata Intelligence search state
  const [researchQuery, setResearchQuery] = useState('');
  const [researchType, setResearchType] = useState<'all' | 'movie' | 'tv'>('all');
  const [isResearching, setIsResearching] = useState(false);
  const [researchResults, setResearchResults] = useState<any[]>([]);

  // Notification feedback
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const chatBottomRef = useRef<HTMLDivElement>(null);

  async function getAdminAuthHeaders(): Promise<Record<string, string>> {
    const token = auth.currentUser ? await auth.currentUser.getIdToken() : '';
    return {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {})
    };
  }

  // Load server engine config on mount
  useEffect(() => {
    (async () => {
      try {
        const headers = await getAdminAuthHeaders();
        const r = await fetch('/api/groq/config', { headers });
        const data = await r.json().catch(() => ({}));
        if (r.ok && data.ok) {
          setEngineConfig(data);
          if (data.configuredModel) setSelectedModel(data.configuredModel);
        }
      } catch (e) {
        console.warn('Failed to load Groq engine config:', e);
      }
    })();
  }, []);

  // Auto-scroll chat to bottom
  useEffect(() => {
    chatBottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isGenerating]);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3500);
  };

  // ==========================================
  // CHAT AGENT EXECUTION
  // ==========================================
  const handleSendMessage = async (textToSend?: string) => {
    const text = (textToSend || inputText).trim();
    if (!text || isGenerating) return;

    setInputText('');
    const userMsg: GroqChatMessage = { role: 'user', content: text, timestamp: new Date().toLocaleTimeString() };
    const nextMessages = [...messages, userMsg];
    setMessages(nextMessages);
    setIsGenerating(true);

    const controller = new AbortController();
    setAbortController(controller);

    try {
      const headers = await getAdminAuthHeaders();
      const resp = await fetch('/api/groq/chat', {
        method: 'POST',
        headers,
        signal: controller.signal,
        body: JSON.stringify({
          messages: nextMessages,
          model: selectedModel
        })
      });

      const data = await resp.json().catch(() => ({} as Record<string, any>));
      if (!resp.ok) {
        throw new Error(data.message || `Groq Engine returned HTTP status ${resp.status}`);
      }
      const assistantMsg: GroqChatMessage = {
        role: 'assistant',
        content: data.message?.content || 'Action executed successfully.',
        timestamp: new Date().toLocaleTimeString()
      };

      setMessages((prev) => [...prev, assistantMsg]);

      // Record any tool executions
      if (Array.isArray(data.toolExecutions) && data.toolExecutions.length > 0) {
        setRecentToolExecutions((prev) => [...data.toolExecutions, ...prev].slice(0, 15));
        for (const exec of data.toolExecutions) {
          setActionLogs((prev) => [
            {
              id: `log_${Date.now()}_${Math.random()}`,
              timestamp: new Date().toLocaleTimeString(),
              toolName: exec.toolName,
              arguments: exec.arguments,
              status: exec.result?.status === 'error' ? 'error' : 'success',
              summary: exec.result?.message || 'Completed'
            },
            ...prev
          ]);
        }
      }
    } catch (err: any) {
      if (err.name === 'AbortError') {
        setMessages((prev) => [
          ...prev,
          { role: 'assistant', content: '⚠️ Generation stopped by administrator.', timestamp: new Date().toLocaleTimeString() }
        ]);
      } else {
        setMessages((prev) => [
          ...prev,
          { role: 'assistant', content: `❌ Error: ${err.message || 'Execution failed.'}`, timestamp: new Date().toLocaleTimeString() }
        ]);
      }
    } finally {
      setIsGenerating(false);
      setAbortController(null);
    }
  };

  const handleStopGeneration = () => {
    abortController?.abort();
  };

  const handleClearChat = () => {
    setMessages([
      {
        role: 'assistant',
        content: `### ⚡ GROQ V.5 ENGINE Conversation Reset\n\nSession initialized. Issue natural-language commands to audit content, research titles, or generate original promotional artwork.`
      }
    ]);
  };

  // ==========================================
  // AI IMAGE STUDIO HANDLERS
  // ==========================================
  const handleGenerateArtwork = async () => {
    if (!imagePrompt.trim() || isGeneratingImage) return;
    setIsGeneratingImage(true);
    try {
      const headers = await getAdminAuthHeaders();
      const resp = await fetch('/api/ai/generate-image', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          prompt: imagePrompt.trim(),
          style: imageStyle,
          aspectRatio
        })
      });
      const data = await resp.json().catch(() => ({} as Record<string, any>));
      if (data.ok && data.imageUrl) {
        const item = {
          id: `img_${Date.now()}`,
          url: data.imageUrl,
          prompt: imagePrompt.trim(),
          style: imageStyle,
          aspectRatio,
          timestamp: new Date().toLocaleTimeString()
        };
        setGeneratedImages((prev) => [item, ...prev]);
        showToast('Generated original artwork via AI Image Studio.');
      } else {
        showToast(data.message || 'Failed to generate image.');
      }
    } catch (e: any) {
      showToast(e?.message || 'Network error during image generation.');
    } finally {
      setIsGeneratingImage(false);
    }
  };

  // Attach generated artwork directly to an existing movie / drama in the database
  const handleAttachArtworkToMovie = async (imageUrl: string, type: 'poster' | 'backdrop') => {
    if (!selectedMovieForAttachment || !onSaveMovie) {
      setAttachFeedback('Please select a target movie or series from the dropdown.');
      return;
    }
    const target = movies.find((m) => m.id === selectedMovieForAttachment);
    if (!target) return;

    try {
      const updated: MovieItem = {
        ...target,
        ...(type === 'poster' ? { posterUrl: imageUrl } : { backdropUrl: imageUrl }),
        updatedAt: new Date().toISOString()
      };
      await onSaveMovie(updated);
      setAttachFeedback(`Successfully attached artwork as ${type} for "${target.title}".`);
      showToast(`Updated ${type} for "${target.title}".`);
      await onRefreshMovies?.();
    } catch (e: any) {
      setAttachFeedback(`Failed to update movie: ${e.message}`);
    }
  };

  // ==========================================
  // METADATA INTELLIGENCE HANDLERS
  // ==========================================
  const handleResearchMetadata = async () => {
    if (!researchQuery.trim() || isResearching) return;
    setIsResearching(true);
    try {
      const headers = await getAdminAuthHeaders();
      const resp = await fetch('/api/groq/tools/execute', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          toolName: 'independent_movie_research',
          parameters: { query: researchQuery.trim(), type: researchType }
        })
      });
      const data = await resp.json().catch(() => ({} as Record<string, any>));
      if (resp.ok && data.ok && data.data?.verifiedResults) {
        setResearchResults(data.data.verifiedResults);
      } else {
        setResearchResults([]);
        showToast(data.message || `Research returned HTTP ${resp.status}.`);
      }
    } catch {
      setResearchResults([]);
      showToast('Failed to contact research endpoint.');
    } finally {
      setIsResearching(false);
    }
  };

  const handleImportResearchedItem = async (item: any) => {
    if (!onSaveMovie) {
      showToast('Database save handler is unavailable.');
      return;
    }
    try {
      const newMovie: MovieItem = {
        id: `movie_${Date.now()}`,
        title: item.title,
        originalTitle: item.originalTitle,
        type: item.type === 'tv' ? 'tv' : 'movie',
        releaseYear: item.releaseYear || new Date().getFullYear(),
        releaseDate: item.releaseDate,
        synopsis: item.description || item.synopsis || `Official synopsis for ${item.title}.`,
        posterUrl: item.posterUrl || '',
        backdropUrl: item.backdropUrl || item.posterUrl || '',
        genres: Array.isArray(item.genres) && item.genres.length > 0 ? item.genres : ['Drama'],
        countryOfOrigin: item.country || item.countryOfOrigin || 'US',
        language: item.language || 'English',
        imdbRating: typeof item.rating === 'number' ? item.rating : 0,
        rating: 'PG-13',
        matchScore: 90,
        duration: item.runtime || (item.runtimeMinutes ? `${item.runtimeMinutes}m` : ''),
        cast: Array.isArray(item.cast)
          ? item.cast.map((c: string) => ({ name: c, role: 'Cast', avatar: '' }))
          : [],
        director: item.director || '',
        reviews: [],
        status: 'published',
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
      };
      await onSaveMovie(newMovie);
      showToast(`Imported "${item.title}" into CINEVERSE library.`);
      await onRefreshMovies?.();
    } catch (e: any) {
      showToast(`Import error: ${e.message}`);
    }
  };

  return (
    <div className="flex flex-col gap-6 text-white animate-fadeIn">
      {/* Toast Notice */}
      {toastMessage && (
        <div className="fixed top-20 right-6 z-50 p-4 rounded-2xl bg-[#141017] border border-[#E50935]/50 shadow-2xl flex items-center gap-3 text-xs text-white">
          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          <span>{toastMessage}</span>
        </div>
      )}

      {/* Main Engine Header Banner */}
      <div className="p-6 rounded-3xl bg-gradient-to-r from-[#170e22] via-[#0d1226] to-[#1c0c16] border border-[#3B82F6]/40 relative overflow-hidden shadow-2xl">
        <div className="pointer-events-none absolute -top-20 -right-20 w-80 h-80 rounded-full bg-[#E50935]/15 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-20 left-1/3 w-80 h-80 rounded-full bg-[#3B82F6]/15 blur-3xl" />

        <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-5">
          <div className="space-y-1.5">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-gradient-to-r from-[#E50935]/20 to-[#8B5CF6]/20 border border-[#E50935]/50 text-white text-xs font-bold shadow-sm">
              <Sparkles className="w-3.5 h-3.5 text-[#E50935]" />
              <span className="tracking-wide">GROQ V.5 ENGINE</span>
              <span className="text-white/40">•</span>
              <span className="text-emerald-400 font-mono text-[11px]">Production Tool Active</span>
            </div>

            <h1 className="text-2xl sm:text-3xl md:text-4xl font-black text-white tracking-tight flex items-center gap-3">
              <span>CINEVERSE AI Command Center</span>
            </h1>

            <p className="text-xs sm:text-sm text-[#B8B4BC] max-w-3xl leading-relaxed">
              Autonomous entertainment operations engine powered by Groq LLM inference, 17 controlled backend tools,
              worldwide movie &amp; drama research intelligence, and integrated AI Image Studio.
            </p>
          </div>

          {/* Engine Status Badges */}
          <div className="shrink-0 flex flex-col sm:flex-row md:flex-col gap-2">
            <div className="flex items-center gap-2.5 px-3.5 py-2 rounded-2xl bg-black/50 border border-white/10 text-xs">
              <Bot className="w-4 h-4 text-[#3B82F6]" />
              <div>
                <span className="text-white/50 text-[10px] block font-mono">LLM Inference</span>
                <span className="font-bold text-white text-[11px] truncate">
                  {engineConfig?.hasGroqKey ? `Groq Cloud (${selectedModel})` : 'GROQ_API_KEY Setup Needed'}
                </span>
              </div>
            </div>

            <div className="flex items-center gap-2.5 px-3.5 py-2 rounded-2xl bg-black/50 border border-white/10 text-xs">
              <Image className="w-4 h-4 text-[#8B5CF6]" />
              <div>
                <span className="text-white/50 text-[10px] block font-mono">Image Studio</span>
                <span className="font-bold text-white text-[11px]">
                  {engineConfig?.imageStudio?.activeProvider || 'Modular Image Provider'}
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Primary Module Navigation Tabs */}
      <div className="flex items-center gap-2 overflow-x-auto scrollbar-none pb-1 border-b border-white/10">
        {[
          { id: 'agent', label: 'AI Agent Terminal', icon: Bot },
          { id: 'image_studio', label: 'AI Image Studio', icon: Image },
          { id: 'metadata_intelligence', label: 'Worldwide Metadata Research', icon: Globe },
          { id: 'config', label: 'Engine Config & API Keys', icon: Sliders },
          { id: 'audit_logs', label: `Action Audit Logs (${actionLogs.length})`, icon: ShieldCheck }
        ].map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id as EngineTab)}
              className={`px-4 py-2.5 rounded-2xl text-xs font-bold flex items-center gap-2 whitespace-nowrap transition-all ${
                isActive
                  ? 'cine-btn-primary text-white shadow-lg shadow-[#E50935]/25 ring-1 ring-white/20'
                  : 'bg-[#141017] hover:bg-[#1c1622] text-[#B8B4BC] hover:text-white border border-white/5'
              }`}
            >
              <Icon className="w-4 h-4 shrink-0" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* ============================================================== */}
      {/* TAB 1: AI AGENT COMMAND TERMINAL (Core Conversational Interface) */}
      {/* ============================================================== */}
      {activeTab === 'agent' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Main Chat Stream */}
          <div className="lg:col-span-8 flex flex-col h-[650px] bg-[#141017] border border-white/10 rounded-3xl overflow-hidden shadow-2xl">
            {/* Terminal Header */}
            <div className="p-4 border-b border-white/10 flex items-center justify-between bg-[#191420]">
              <div className="flex items-center gap-2.5">
                <span className="w-3 h-3 rounded-full bg-emerald-500 animate-pulse" />
                <span className="text-xs font-bold text-white">Groq V.5 Command Terminal</span>
                <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-white/10 text-white/60">
                  {selectedModel}
                </span>
              </div>

              <div className="flex items-center gap-2">
                {isGenerating && (
                  <button
                    onClick={handleStopGeneration}
                    className="px-2.5 py-1 rounded-xl bg-red-600/30 hover:bg-red-600/50 text-red-300 text-xs font-semibold flex items-center gap-1 transition-colors"
                  >
                    <StopCircle className="w-3.5 h-3.5" />
                    <span>Stop</span>
                  </button>
                )}
                <button
                  onClick={handleClearChat}
                  className="px-2.5 py-1 rounded-xl bg-white/5 hover:bg-white/10 text-white/70 hover:text-white text-xs font-semibold transition-colors"
                >
                  New Session
                </button>
              </div>
            </div>

            {/* Messages Scroll Area */}
            <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4">
              {messages.map((msg, index) => {
                const isUser = msg.role === 'user';
                return (
                  <div
                    key={index}
                    className={`flex flex-col ${isUser ? 'items-end' : 'items-start'} max-w-full`}
                  >
                    <div className="flex items-center gap-2 mb-1 text-[11px] text-white/40">
                      <span>{isUser ? 'Administrator' : 'GROQ V.5 ENGINE'}</span>
                      {msg.timestamp && <span>• {msg.timestamp}</span>}
                    </div>

                    <div
                      className={`p-4 rounded-2xl text-xs leading-relaxed max-w-[90%] whitespace-pre-wrap ${
                        isUser
                          ? 'bg-gradient-to-r from-[#9E0E2A] to-[#6A0C20] border border-[#E50935]/40 text-white shadow-md'
                          : 'bg-black/60 border border-white/10 text-white/90 shadow-md font-sans'
                      }`}
                    >
                      {msg.content}
                    </div>
                  </div>
                );
              })}

              {isGenerating && (
                <div className="flex items-center gap-2.5 p-3 rounded-2xl bg-black/40 border border-white/10 text-xs text-white/70 w-fit animate-pulse">
                  <Loader2 className="w-4 h-4 animate-spin text-[#E50935]" />
                  <span>GROQ V.5 is evaluating intent and executing tools...</span>
                </div>
              )}
              <div ref={chatBottomRef} />
            </div>

            {/* Quick Command Suggestions Chips */}
            <div className="px-4 py-2 border-t border-white/5 bg-black/40 flex items-center gap-1.5 overflow-x-auto scrollbar-none">
              <span className="text-[10px] text-white/40 uppercase font-bold shrink-0">Try:</span>
              {[
                'Find missing posters in Indian entertainment section',
                'Find duplicate movie entries',
                'Research Pakistani drama Parizaad',
                'Find latest entertainment news for Pakistan',
                'Generate a poster for a sci-fi cyberpunk movie',
                'Get website analytics and catalog balance'
              ].map((chip) => (
                <button
                  key={chip}
                  disabled={isGenerating}
                  onClick={() => handleSendMessage(chip)}
                  className="px-2.5 py-1 rounded-lg bg-white/5 hover:bg-white/10 text-[11px] text-white/75 hover:text-white whitespace-nowrap transition-colors border border-white/5"
                >
                  {chip}
                </button>
              ))}
            </div>

            {/* Input Bar */}
            <div className="p-3.5 border-t border-white/10 bg-[#191420] flex items-center gap-2">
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
                disabled={isGenerating}
                placeholder="Ask GROQ V.5 to audit posters, create dramas, research metadata, or generate artwork..."
                className="flex-1 bg-black/50 border border-white/10 focus:border-[#E50935] px-4 py-2.5 rounded-2xl text-xs text-white placeholder-white/40 focus:outline-none transition-colors"
              />

              <button
                onClick={() => handleSendMessage()}
                disabled={isGenerating || !inputText.trim()}
                className="px-4 py-2.5 rounded-2xl cine-btn-primary text-white font-bold text-xs flex items-center gap-1.5 transition-all disabled:opacity-50"
              >
                {isGenerating ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
                <span className="hidden sm:inline">Send</span>
              </button>
            </div>
          </div>

          {/* Right Panel: Tool Execution Feed & Inspector */}
          <div className="lg:col-span-4 flex flex-col h-[650px] bg-[#141017] border border-white/10 rounded-3xl p-5 overflow-hidden shadow-2xl">
            <div className="flex items-center justify-between border-b border-white/10 pb-3">
              <div className="flex items-center gap-2">
                <Wrench className="w-4 h-4 text-[#3B82F6]" />
                <h3 className="text-sm font-bold text-white">Live Tool Executions</h3>
              </div>
              <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-white/10 text-emerald-400">
                Authorized
              </span>
            </div>

            <div className="flex-1 overflow-y-auto pt-3 space-y-3">
              {recentToolExecutions.map((exec, idx) => (
                <div
                  key={idx}
                  className="p-3.5 rounded-2xl bg-black/50 border border-white/10 space-y-2 text-xs"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-[#3B82F6] font-bold text-[11px]">
                      ⚡ {exec.toolName}()
                    </span>
                    <span className="text-[10px] px-1.5 py-0.2 rounded bg-emerald-500/20 text-emerald-300">
                      Executed
                    </span>
                  </div>

                  <p className="text-[11px] text-[#B8B4BC] leading-relaxed">
                    {exec.result?.message || 'Operation completed.'}
                  </p>

                  {/* Render Visual Highlights for tool data if available */}
                  {exec.result?.data?.results && (
                    <div className="p-2 bg-white/5 rounded-xl space-y-1">
                      <span className="text-[10px] text-white/50 block font-mono">Matched Entries:</span>
                      {exec.result.data.results.slice(0, 3).map((r: any) => (
                        <div key={r.id} className="text-[11px] text-white font-medium truncate">
                          • {r.title} ({r.releaseYear || 'N/A'})
                        </div>
                      ))}
                    </div>
                  )}

                  {exec.result?.data?.imageUrl && (
                    <div className="mt-2 aspect-video rounded-xl overflow-hidden border border-white/10">
                      <img src={exec.result.data.imageUrl} alt="Generated" className="w-full h-full object-cover" />
                    </div>
                  )}
                </div>
              ))}

              {recentToolExecutions.length === 0 && (
                <div className="h-full flex flex-col items-center justify-center text-center p-6 text-white/40">
                  <Database className="w-8 h-8 mb-2 opacity-30 text-[#3B82F6]" />
                  <p className="text-xs font-semibold text-white/60">No tools executed yet</p>
                  <p className="text-[11px] text-white/40 mt-1 max-w-xs">
                    Try asking: "Find missing posters in Indian section" or "Find duplicate movie entries".
                  </p>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ============================================================== */}
      {/* TAB 2: AI IMAGE STUDIO (Dedicated Visual Artwork Workspace) */}
      {/* ============================================================== */}
      {activeTab === 'image_studio' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Left Prompt Controls */}
            <div className="lg:col-span-5 p-6 rounded-3xl bg-[#141017] border border-white/10 flex flex-col gap-4">
              <div>
                <h3 className="text-base font-bold text-white flex items-center gap-2">
                  <Image className="w-5 h-5 text-[#8B5CF6]" />
                  <span>AI Image Studio Generator</span>
                </h3>
                <p className="text-xs text-[#B8B4BC] mt-0.5">
                  Generate promotional artwork, cinematic backgrounds, and thumbnails
                </p>
              </div>

              {/* Prompt Input */}
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-white/80">Creative Prompt</label>
                <textarea
                  rows={4}
                  value={imagePrompt}
                  onChange={(e) => setImagePrompt(e.target.value)}
                  placeholder="e.g. Neon-lit dystopian city with solitary detective in trench coat, anamorphic rain reflections..."
                  className="w-full p-3.5 bg-black/50 border border-white/10 focus:border-[#8B5CF6] rounded-2xl text-xs text-white placeholder-white/40 focus:outline-none transition-colors"
                />
              </div>

              {/* Style Presets */}
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-white/80">Artwork Style</label>
                <div className="grid grid-cols-2 gap-2 text-xs">
                  {[
                    { id: 'cinematic', label: 'Cinematic 4K' },
                    { id: 'retro-poster', label: 'Retro 80s Poster' },
                    { id: 'drama-thumbnail', label: 'Drama Key Visual' },
                    { id: 'news-graphic', label: 'News Graphic' },
                    { id: 'category-banner', label: 'Hero Banner' }
                  ].map((st) => (
                    <button
                      key={st.id}
                      type="button"
                      onClick={() => setImageStyle(st.id)}
                      className={`p-2 rounded-xl text-left font-medium transition-colors ${
                        imageStyle === st.id
                          ? 'bg-[#8B5CF6] text-white font-bold'
                          : 'bg-white/5 text-[#B8B4BC] hover:bg-white/10 hover:text-white'
                      }`}
                    >
                      {st.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Aspect Ratio */}
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-white/80">Aspect Ratio</label>
                <div className="grid grid-cols-4 gap-2 text-xs">
                  {[
                    { id: '16:9', label: '16:9 Landscape' },
                    { id: '2:3', label: '2:3 Poster' },
                    { id: '1:1', label: '1:1 Square' },
                    { id: '9:16', label: '9:16 Vertical' }
                  ].map((ar) => (
                    <button
                      key={ar.id}
                      type="button"
                      onClick={() => setAspectRatio(ar.id)}
                      className={`p-2 rounded-xl text-center font-medium transition-colors ${
                        aspectRatio === ar.id
                          ? 'bg-[#E50935] text-white font-bold'
                          : 'bg-white/5 text-[#B8B4BC] hover:bg-white/10 hover:text-white'
                      }`}
                    >
                      {ar.id}
                    </button>
                  ))}
                </div>
              </div>

              <button
                onClick={handleGenerateArtwork}
                disabled={isGeneratingImage || !imagePrompt.trim()}
                className="w-full mt-2 py-3 rounded-2xl cine-btn-primary text-white font-bold text-xs flex items-center justify-center gap-2 transition-all disabled:opacity-50"
              >
                {isGeneratingImage ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Rendering Artwork...</span>
                  </>
                ) : (
                  <>
                    <Sparkles className="w-4 h-4" />
                    <span>Generate Artwork</span>
                  </>
                )}
              </button>

              <div className="p-3 rounded-xl bg-purple-500/10 border border-purple-500/20 text-[11px] text-purple-200/80">
                <strong>Copyright Protection:</strong> All artwork generated is original synthetic media tagged with AI licensing metadata.
              </div>
            </div>

            {/* Right Generated Artwork Preview & Direct Database Attachment */}
            <div className="lg:col-span-7 p-6 rounded-3xl bg-[#141017] border border-white/10 flex flex-col gap-4">
              <div className="flex items-center justify-between border-b border-white/10 pb-3">
                <h3 className="text-sm font-bold text-white">Generated Gallery &amp; Database Attachment</h3>
                <span className="text-xs text-white/50">{generatedImages.length} Assets Generated</span>
              </div>

              {/* Attach to Movie / Drama Controls */}
              {generatedImages.length > 0 && (
                <div className="p-3.5 rounded-2xl bg-black/40 border border-white/10 space-y-2.5">
                  <span className="text-xs font-bold text-white block">
                    Attach Selected Artwork to Existing Title:
                  </span>
                  <div className="flex flex-col sm:flex-row items-center gap-2">
                    <select
                      value={selectedMovieForAttachment}
                      onChange={(e) => {
                        setSelectedMovieForAttachment(e.target.value);
                        setAttachFeedback(null);
                      }}
                      className="w-full sm:flex-1 px-3 py-2 bg-black/60 border border-white/15 rounded-xl text-xs text-white"
                    >
                      <option value="">-- Choose target movie / TV series --</option>
                      {movies.map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.title} ({m.releaseYear || 'N/A'}) • {m.type.toUpperCase()}
                        </option>
                      ))}
                    </select>

                    <div className="flex items-center gap-2 w-full sm:w-auto">
                      <button
                        type="button"
                        onClick={() => handleAttachArtworkToMovie(generatedImages[0].url, 'poster')}
                        className="flex-1 sm:flex-none px-3.5 py-2 rounded-xl bg-[#E50935] hover:bg-[#c8082e] text-white text-xs font-bold transition-colors"
                      >
                        Set as Poster
                      </button>
                      <button
                        type="button"
                        onClick={() => handleAttachArtworkToMovie(generatedImages[0].url, 'backdrop')}
                        className="flex-1 sm:flex-none px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold transition-colors"
                      >
                        Set as Backdrop
                      </button>
                    </div>
                  </div>

                  {attachFeedback && (
                    <span className="text-xs text-emerald-400 block">{attachFeedback}</span>
                  )}
                </div>
              )}

              {/* Images Grid */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 flex-1 overflow-y-auto">
                {generatedImages.map((img) => (
                  <div
                    key={img.id}
                    className="p-3 rounded-2xl bg-black/50 border border-white/10 flex flex-col gap-2.5 group"
                  >
                    <div className="relative aspect-video rounded-xl overflow-hidden bg-neutral-900">
                      <img src={img.url} alt={img.prompt} className="w-full h-full object-cover" />
                      <span className="absolute top-2 right-2 px-2 py-0.5 rounded bg-black/80 text-[10px] text-white font-mono">
                        {img.aspectRatio}
                      </span>
                    </div>

                    <p className="text-[11px] text-[#B8B4BC] line-clamp-2">{img.prompt}</p>

                    <div className="pt-2 border-t border-white/5 flex items-center justify-between text-xs">
                      <span className="text-[10px] text-white/50">{img.style}</span>
                      <a
                        href={img.url}
                        target="_blank"
                        rel="noreferrer"
                        className="text-[#3B82F6] hover:underline flex items-center gap-1 font-semibold text-[11px]"
                      >
                        <span>Full Res</span>
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    </div>
                  </div>
                ))}

                {generatedImages.length === 0 && (
                  <div className="col-span-full h-64 flex flex-col items-center justify-center text-center p-6 text-white/40">
                    <Image className="w-10 h-10 mb-2 opacity-30 text-[#8B5CF6]" />
                    <p className="text-xs font-semibold text-white/60">No artwork generated in this session</p>
                    <p className="text-[11px] text-white/40 mt-1 max-w-sm">
                      Use the left panel to generate posters, drama thumbnails, or banners.
                    </p>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ============================================================== */}
      {/* TAB 3: WORLDWIDE METADATA INTELLIGENCE (Wikidata / TVmaze / IA) */}
      {/* ============================================================== */}
      {activeTab === 'metadata_intelligence' && (
        <div className="p-6 rounded-3xl bg-[#141017] border border-white/10 space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h3 className="text-base font-bold text-white flex items-center gap-2">
                <Globe className="w-5 h-5 text-[#3B82F6]" />
                <span>Independent Movie &amp; Drama Research</span>
              </h3>
              <p className="text-xs text-[#B8B4BC] mt-0.5">
                Retrieve open encyclopedic &amp; web facts across Wikipedia REST, Wikidata (CC0), and DuckDuckGo (zero TMDB/TVMaze/IMDb APIs)
              </p>
            </div>
          </div>

          {/* Search bar */}
          <div className="flex flex-col sm:flex-row items-center gap-2.5">
            <input
              type="text"
              value={researchQuery}
              onChange={(e) => setResearchQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') handleResearchMetadata();
              }}
              placeholder="Search title (e.g. Parizaad, Queen of Tears, Kuruluş: Osman, Interstellar)..."
              className="flex-1 w-full bg-black/50 border border-white/10 focus:border-[#3B82F6] px-4 py-2.5 rounded-2xl text-xs text-white placeholder-white/40 focus:outline-none"
            />
            <div className="flex items-center gap-2 w-full sm:w-auto">
              <select
                value={researchType}
                onChange={(e) => setResearchType(e.target.value as any)}
                className="px-3 py-2.5 bg-black/60 border border-white/15 rounded-2xl text-xs text-white"
              >
                <option value="all">All Content</option>
                <option value="movie">Movies</option>
                <option value="tv">TV / Dramas</option>
              </select>

              <button
                onClick={handleResearchMetadata}
                disabled={isResearching || !researchQuery.trim()}
                className="px-5 py-2.5 rounded-2xl cine-btn-primary text-white text-xs font-bold flex items-center gap-1.5 transition-all disabled:opacity-50"
              >
                {isResearching ? <Loader2 className="w-4 h-4 animate-spin" /> : <Search className="w-4 h-4" />}
                <span>Research</span>
              </button>
            </div>
          </div>

          {/* Results Grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {researchResults.map((r, idx) => (
              <div
                key={idx}
                className="p-4 rounded-2xl bg-black/40 border border-white/10 flex flex-col justify-between gap-3 group"
              >
                <div className="flex items-start gap-3">
                  {r.posterUrl ? (
                    <img
                      src={r.posterUrl}
                      alt={r.title}
                      className="w-16 h-24 object-cover rounded-xl shrink-0 border border-white/10"
                    />
                  ) : (
                    <div className="w-16 h-24 rounded-xl bg-white/5 flex items-center justify-center text-white/30 text-xs shrink-0 font-mono">
                      No Poster
                    </div>
                  )}

                  <div className="min-w-0 flex-1">
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-blue-500/20 text-blue-400 uppercase">
                      {r.provider}
                    </span>
                    <h4 className="text-sm font-bold text-white truncate mt-1">{r.title}</h4>
                    {r.originalTitle && (
                      <p className="text-xs text-[#B8B4BC] truncate">{r.originalTitle}</p>
                    )}
                    <span className="text-[11px] text-white/50 block mt-0.5">
                      {r.releaseYear || 'N/A'} • {r.countryName || r.countryOfOrigin || 'International'}
                    </span>
                  </div>
                </div>

                <p className="text-xs text-[#B8B4BC] line-clamp-3 leading-relaxed">
                  {r.synopsis || 'Verified open knowledge catalog record.'}
                </p>

                <div className="pt-2 border-t border-white/5 flex items-center justify-between">
                  <span className="text-[10px] text-emerald-400 font-mono">{r.confidenceScore}</span>
                  <button
                    onClick={() => handleImportResearchedItem(r)}
                    className="px-3 py-1 rounded-xl cine-btn-primary text-white text-xs font-bold transition-all"
                  >
                    Import Record
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ============================================================== */}
      {/* TAB 4: ENGINE CONFIGURATION & CREDENTIALS */}
      {/* ============================================================== */}
      {activeTab === 'config' && (
        <div className="p-6 rounded-3xl bg-[#141017] border border-white/10 space-y-6">
          <div>
            <h3 className="text-base font-bold text-white flex items-center gap-2">
              <Sliders className="w-5 h-5 text-[#E50935]" />
              <span>GROQ V.5 Engine Credentials &amp; Architecture</span>
            </h3>
            <p className="text-xs text-[#B8B4BC] mt-0.5">
              Secure backend environment variables configuration (never exposed in client code)
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="p-4 rounded-2xl bg-black/40 border border-white/10 space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-white">Groq API Key (GROQ_API_KEY)</span>
                <span className={`text-[10px] px-2 py-0.5 rounded font-bold ${
                  engineConfig?.hasGroqKey ? 'bg-emerald-500/20 text-emerald-400' : 'bg-amber-500/20 text-amber-300'
                }`}>
                  {engineConfig?.hasGroqKey ? 'Configured in Environment' : 'Optional / Using Local Engine'}
                </span>
              </div>
              <p className="text-xs text-[#B8B4BC] leading-relaxed">
                Groq API powers high-speed Llama 3 inference. To enable live cloud inference, add <code className="text-white">GROQ_API_KEY=&quot;gsk_...&quot;</code> to your server environment variables.
              </p>
            </div>

            <div className="p-4 rounded-2xl bg-black/40 border border-white/10 space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-white">Selected Groq Model ID</span>
                <span className="text-[10px] px-2 py-0.5 rounded bg-blue-500/20 text-blue-400 font-mono">
                  {selectedModel}
                </span>
              </div>
              <div className="flex flex-wrap gap-2 pt-1">
                {(engineConfig?.availableModels && engineConfig.availableModels.length > 0
                  ? engineConfig.availableModels
                  : ['llama-3.3-70b-versatile', 'llama-3.1-8b-instant', 'meta-llama/llama-4-scout-17b-16e-instruct']
                ).map((m) => (
                  <button
                    key={m}
                    onClick={() => {
                      setSelectedModel(m);
                      showToast(`Selected Groq model: ${m}`);
                    }}
                    className={`px-3 py-1 rounded-xl text-xs font-mono font-medium transition-colors ${
                      selectedModel === m ? 'bg-[#E50935] text-white' : 'bg-white/5 text-[#B8B4BC] hover:text-white'
                    }`}
                  >
                    {m}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ============================================================== */}
      {/* TAB 5: AUDIT LOGS */}
      {/* ============================================================== */}
      {activeTab === 'audit_logs' && (
        <div className="p-6 rounded-3xl bg-[#141017] border border-white/10 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-base font-bold text-white flex items-center gap-2">
              <ShieldCheck className="w-5 h-5 text-emerald-400" />
              <span>AI Action Audit Logs</span>
            </h3>
            <span className="text-xs text-white/50">{actionLogs.length} Logged Actions</span>
          </div>

          <div className="space-y-2.5">
            {actionLogs.map((log) => (
              <div
                key={log.id}
                className="p-3.5 rounded-xl bg-black/40 border border-white/10 flex items-center justify-between gap-4 text-xs"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span className="font-mono text-[10px] text-white/50">{log.timestamp}</span>
                  <span className="font-mono font-bold text-[#3B82F6]">{log.toolName}</span>
                  <span className="text-[#B8B4BC] truncate">{log.summary}</span>
                </div>
                <span className="text-[10px] px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-400 font-bold uppercase shrink-0">
                  {log.status}
                </span>
              </div>
            ))}

            {actionLogs.length === 0 && (
              <div className="py-12 text-center text-white/40 text-xs">
                No tool execution logs in this session. Ask GROQ V.5 to audit posters or research metadata.
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
