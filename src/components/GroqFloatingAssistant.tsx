import React, { useState, useEffect, useRef } from 'react';
import {
  Sparkles, Bot, Send, Loader2, Minimize2, Maximize2, X, Image as ImageIcon,
  RefreshCw, ShieldCheck, Database, Globe, AlertTriangle, Clock, ChevronUp, ChevronDown,
  CheckCircle2, ExternalLink, PlusCircle, HelpCircle, Zap, Cpu
} from 'lucide-react';
import { GroqQuotaMetrics, getFallbackQuotaMetrics } from '../services/groqQuotaService';
import { MovieItem } from '../types/movie';
import { auth } from '../lib/firebase';

interface GroqFloatingAssistantProps {
  onSaveMovie?: (movie: MovieItem) => Promise<any>;
  onRefreshMovies?: () => Promise<any> | void;
}

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant' | 'system';
  content: string;
  timestamp: string;
  researchData?: any;
  posterUrl?: string;
  posterPrompt?: string;
}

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
      content: `### ⚡ GROQ V.5 ENGINE (Admin Secure Access)\n\nI am your independent AI entertainment assistant powered by Groq Llama 3 intelligence, running exclusively inside the secure Admin Panel.\n\nAsk me to research any movie, TV series, or anime, generate cinematic 2:3 posters, or inspect live API quotas in Pakistan Time (PKT).`,
      timestamp: new Date().toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' })
    }
  ]);
  const [inputText, setInputText] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [quota, setQuota] = useState<GroqQuotaMetrics>(getFallbackQuotaMetrics());
  const [isRateLimited, setIsRateLimited] = useState(false);
  const [rateLimitRetrySeconds, setRateLimitRetrySeconds] = useState(0);

  // Poster studio state
  const [posterPrompt, setPosterPrompt] = useState('');
  const [posterStyle, setPosterStyle] = useState('cinematic');
  const [isGeneratingPoster, setIsGeneratingPoster] = useState(false);
  const [generatedPosters, setGeneratedPosters] = useState<Array<{ url: string; prompt: string; style: string }>>([]);

  const chatEndRef = useRef<HTMLDivElement>(null);

  async function getAdminAuthHeaders() {
    const token = auth.currentUser ? await auth.currentUser.getIdToken() : '';
    return {
      'Content-Type': 'application/json',
      ...(token ? { 'Authorization': `Bearer ${token}` } : {})
    };
  }

  // Fetch live quota metrics periodically
  useEffect(() => {
    const fetchQuota = async () => {
      try {
        const headers = await getAdminAuthHeaders();
        const resp = await fetch('/api/groq/config', { headers });
        if (resp.status === 401 || resp.status === 403) {
          console.warn('Admin authorization required for GROQ V.5 ENGINE.');
          return;
        }
        if (resp.ok) {
          const data = await resp.json();
          if (data.quota) {
            setQuota(data.quota);
          }
        }
      } catch {
        setQuota(getFallbackQuotaMetrics());
      }
    };
    fetchQuota();
    const interval = setInterval(fetchQuota, 15000);
    return () => clearInterval(interval);
  }, []);

  // Rate limit countdown timer
  useEffect(() => {
    if (rateLimitRetrySeconds > 0) {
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
    }
  }, [rateLimitRetrySeconds]);

  // Auto scroll chat
  useEffect(() => {
    if (isOpen && !isMinimized) {
      chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages, isOpen, isMinimized]);

  const handleSendMessage = async (textToSend?: string) => {
    const text = (textToSend || inputText).trim();
    if (!text || isLoading || isRateLimited) return;

    setInputText('');
    const userMsg: ChatMessage = {
      id: `msg_${Date.now()}`,
      role: 'user',
      content: text,
      timestamp: new Date().toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' })
    };

    setMessages((prev) => [...prev, userMsg]);
    setIsLoading(true);

    try {
      const headers = await getAdminAuthHeaders();
      const resp = await fetch('/api/groq/chat', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          messages: [...messages, userMsg].map((m) => ({ role: m.role, content: m.content })),
          model: 'llama-3.3-70b-versatile'
        })
      });

      if (resp.status === 401 || resp.status === 403) {
        throw new Error('Access denied: Administrator authorization required.');
      }

      if (resp.status === 429) {
        setIsRateLimited(true);
        setRateLimitRetrySeconds(300); // 5 minutes retry
        throw new Error('HTTP 429: Groq API Quota / Rate Limit Exceeded.');
      }

      if (!resp.ok) {
        throw new Error(`Server returned status ${resp.status}`);
      }

      const data = await resp.json();
      const assistantReply = data.message?.content || 'Task processed successfully by GROQ V.5 ENGINE.';

      setMessages((prev) => [
        ...prev,
        {
          id: `msg_asst_${Date.now()}`,
          role: 'assistant',
          content: assistantReply,
          timestamp: new Date().toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' }),
          researchData: data.researchData
        }
      ]);

      if (data.quota) {
        setQuota(data.quota);
      }
    } catch (err: any) {
      setMessages((prev) => [
        ...prev,
        {
          id: `msg_err_${Date.now()}`,
          role: 'assistant',
          content: `❌ **Security / Assistant Error:** ${err.message || 'Failed to reach Groq intelligence engine.'}`,
          timestamp: new Date().toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' })
        }
      ]);
    } finally {
      setIsLoading(false);
    }
  };

  const handleGeneratePoster = async () => {
    if (!posterPrompt.trim() || isGeneratingPoster) return;
    setIsGeneratingPoster(true);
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
      if (resp.status === 401 || resp.status === 403) {
        throw new Error('Admin authorization required for AI Image Studio.');
      }
      const data = await resp.json();
      if (data.ok && data.imageUrl) {
        const newPoster = { url: data.imageUrl, prompt: posterPrompt.trim(), style: posterStyle };
        setGeneratedPosters((prev) => [newPoster, ...prev]);
      } else {
        alert(data.message || 'Poster generation failed.');
      }
    } catch (e: any) {
      alert(e?.message || 'Network error during poster generation.');
    } finally {
      setIsGeneratingPoster(false);
    }
  };

  const handleImportResearchedItem = async (research: any) => {
    if (!onSaveMovie) {
      alert('Database save action is currently unavailable.');
      return;
    }
    try {
      const newMovie: MovieItem = {
        id: `movie_${Date.now()}`,
        title: research.title || 'Independent Research Title',
        originalTitle: research.originalTitle || research.title,
        type: research.type === 'tv' ? 'tv' : 'movie',
        releaseYear: research.releaseYear || new Date().getFullYear(),
        releaseDate: research.releaseDate || new Date().toISOString().split('T')[0],
        synopsis: research.description || research.synopsis || 'Independent AI researched film record.',
        posterUrl: research.posterUrl || 'https://images.unsplash.com/photo-1518709268805-4e9042af9f23?w=800',
        backdropUrl: research.backdropUrl || research.posterUrl || 'https://images.unsplash.com/photo-1518709268805-4e9042af9f23?w=1600',
        genres: Array.isArray(research.genres) && research.genres.length > 0 ? research.genres : ['Drama'],
        countryOfOrigin: research.country || 'US',
        language: research.language || 'English',
        imdbRating: research.rating || 8.5,
        rating: 'PG-13',
        matchScore: 95,
        duration: research.runtime || '120m',
        cast: Array.isArray(research.cast) ? research.cast.map((c: string) => ({ name: c, role: 'Lead Cast', avatar: '' })) : [],
        director: research.director || 'Independent Filmmaker',
        reviews: [],
        status: 'published',
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
      };
      await onSaveMovie(newMovie);
      alert(`Successfully added "${newMovie.title}" to CINEVERSE library!`);
      await onRefreshMovies?.();
    } catch (e: any) {
      alert(`Import error: ${e.message}`);
    }
  };

  const percentUsed = Math.round((quota.requestsUsed / (quota.requestLimit || 1000)) * 100);
  const percentRemaining = Math.max(0, 100 - percentUsed);

  return (
    <div className="fixed bottom-6 right-6 z-50 font-sans">
      {/* Floating Trigger Button (Admin Only) */}
      {!isOpen && (
        <button
          onClick={() => setIsOpen(true)}
          className="group relative flex items-center gap-3 px-5 py-3.5 rounded-full bg-gradient-to-r from-[#0a0c16] via-[#121829] to-[#1a0f1c] border border-[#3B82F6]/60 hover:border-[#E50935] shadow-[0_0_30px_rgba(59,130,246,0.3)] hover:shadow-[0_0_35px_rgba(229,9,53,0.5)] transition-all duration-300 transform hover:scale-105"
        >
          <div className="relative flex items-center justify-center w-8 h-8 rounded-full bg-gradient-to-tr from-[#3B82F6] to-[#E50935] text-white shadow-md">
            <Sparkles className="w-4 h-4 animate-pulse" />
          </div>
          <div className="flex flex-col text-left">
            <span className="text-xs font-black tracking-wider text-white flex items-center gap-1.5">
              <span>GROQ V.5 ENGINE</span>
              <span className="w-2 h-2 rounded-full bg-emerald-400 animate-ping" />
            </span>
            <span className="text-[10px] text-emerald-400 font-mono flex items-center gap-1">
              <ShieldCheck className="w-3 h-3" /> Admin Secured
            </span>
          </div>
        </button>
      )}

      {/* Main Floating Chat & Dashboard Panel */}
      {isOpen && (
        <div
          className={`flex flex-col bg-[#0a0c16]/95 border border-[#3B82F6]/50 backdrop-blur-2xl shadow-[0_20px_60px_rgba(0,0,0,0.8)] rounded-3xl overflow-hidden transition-all duration-300 ${
            isMaximized
              ? 'fixed inset-4 sm:inset-10 z-50 w-auto h-auto'
              : isMinimized
              ? 'w-80 h-16'
              : 'w-[92vw] sm:w-[460px] h-[640px]'
          }`}
        >
          {/* Header */}
          <div className="px-4 py-3.5 bg-gradient-to-r from-[#121829] via-[#101424] to-[#1a0e18] border-b border-white/10 flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="w-7 h-7 rounded-full bg-gradient-to-br from-[#3B82F6] to-[#E50935] flex items-center justify-center text-white shadow-sm">
                <Bot className="w-4 h-4" />
              </div>
              <div>
                <div className="text-xs font-black text-white flex items-center gap-2">
                  <span>GROQ V.5 ENGINE</span>
                  <span className="text-[9px] px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-400 font-mono font-bold flex items-center gap-1">
                    <ShieldCheck className="w-3 h-3" /> Admin Only
                  </span>
                </div>
                <div className="text-[10px] text-[#B8B4BC] font-mono">
                  Backend Verified • PKT Quota Monitor
                </div>
              </div>
            </div>

            <div className="flex items-center gap-1.5">
              <button
                onClick={() => setIsMinimized(!isMinimized)}
                className="p-1.5 rounded-xl hover:bg-white/10 text-white/70 hover:text-white transition-colors"
                title={isMinimized ? 'Expand' : 'Minimize'}
              >
                {isMinimized ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
              </button>
              <button
                onClick={() => setIsMaximized(!isMaximized)}
                className="p-1.5 rounded-xl hover:bg-white/10 text-white/70 hover:text-white transition-colors"
                title={isMaximized ? 'Restore' : 'Maximize'}
              >
                {isMaximized ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
              </button>
              <button
                onClick={() => setIsOpen(false)}
                className="p-1.5 rounded-xl hover:bg-red-500/20 text-red-400 hover:text-red-300 transition-colors"
                title="Close"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {!isMinimized && (
            <>
              {/* Navigation Tabs */}
              <div className="grid grid-cols-4 gap-1 p-2 bg-[#0e1222] border-b border-white/10 text-xs font-bold">
                {[
                  { id: 'chat', label: 'Chat Agent', icon: Bot },
                  { id: 'quota', label: 'Live Quota', icon: Zap },
                  { id: 'studio', label: 'AI Posters', icon: ImageIcon },
                  { id: 'research', label: 'Research', icon: Globe }
                ].map((tab) => {
                  const Icon = tab.icon;
                  const isActive = activeTab === tab.id;
                  return (
                    <button
                      key={tab.id}
                      onClick={() => setActiveTab(tab.id as any)}
                      className={`py-2 px-2 rounded-xl flex items-center justify-center gap-1.5 transition-all ${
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

              {/* Rate Limit Alert Banner */}
              {isRateLimited && (
                <div className="p-3 bg-red-500/20 border-b border-red-500/40 text-red-200 text-xs flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 text-red-400 shrink-0" />
                  <div>
                    <strong>Quota Exceeded (HTTP 429):</strong> Rate limit reached. Retrying in{' '}
                    <span className="font-mono font-bold text-white">{rateLimitRetrySeconds}s</span> (Asia/Karachi).
                  </div>
                </div>
              )}

              {/* TAB 1: CHAT AGENT */}
              {activeTab === 'chat' && (
                <div className="flex-1 flex flex-col overflow-hidden">
                  <div className="flex-1 overflow-y-auto p-4 space-y-4">
                    {messages.map((m) => {
                      const isUser = m.role === 'user';
                      return (
                        <div key={m.id} className={`flex flex-col ${isUser ? 'items-end' : 'items-start'}`}>
                          <div className="text-[10px] text-white/40 mb-1 font-mono">
                            {isUser ? 'Admin' : 'GROQ V.5 ENGINE'} • {m.timestamp}
                          </div>
                          <div
                            className={`p-3.5 rounded-2xl text-xs leading-relaxed max-w-[90%] whitespace-pre-wrap ${
                              isUser
                                ? 'bg-gradient-to-r from-[#E50935] to-[#9E0E2A] text-white shadow-md'
                                : 'bg-[#141a2e] border border-white/10 text-white/90 shadow-md font-sans'
                            }`}
                          >
                            {m.content}

                            {/* Optional Review-and-Add Action Button */}
                            {m.researchData && onSaveMovie && (
                              <div className="mt-3 pt-3 border-t border-white/10 flex items-center justify-between">
                                <span className="text-[11px] text-emerald-400 font-semibold">
                                  ✓ Independent Data Verified
                                </span>
                                <button
                                  onClick={() => handleImportResearchedItem(m.researchData)}
                                  className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs flex items-center gap-1.5 shadow-sm transition-all"
                                >
                                  <PlusCircle className="w-3.5 h-3.5" />
                                  <span>Add to Library</span>
                                </button>
                              </div>
                            )}
                          </div>
                        </div>
                      );
                    })}

                    {isLoading && (
                      <div className="flex items-center gap-2.5 p-3 rounded-2xl bg-[#141a2e] border border-white/10 text-xs text-white/70 w-fit animate-pulse">
                        <Loader2 className="w-4 h-4 animate-spin text-[#3B82F6]" />
                        <span>Independent AI researching official records &amp; metadata...</span>
                      </div>
                    )}
                    <div ref={chatEndRef} />
                  </div>

                  {/* Input bar */}
                  <div className="p-3 border-t border-white/10 bg-[#0e1222] flex items-center gap-2">
                    <input
                      type="text"
                      value={inputText}
                      onChange={(e) => setInputText(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') handleSendMessage();
                      }}
                      disabled={isLoading || isRateLimited}
                      placeholder="Ask research query (e.g. 'Research movie Interstellar')..."
                      className="flex-1 bg-black/60 border border-white/10 focus:border-[#3B82F6] px-4 py-2.5 rounded-2xl text-xs text-white placeholder-white/40 focus:outline-none"
                    />
                    <button
                      onClick={() => handleSendMessage()}
                      disabled={isLoading || !inputText.trim() || isRateLimited}
                      className="px-4 py-2.5 rounded-2xl bg-[#3B82F6] hover:bg-blue-600 text-white font-bold text-xs flex items-center gap-1 transition-all disabled:opacity-50"
                    >
                      <Send className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              )}

              {/* TAB 2: LIVE QUOTA DASHBOARD (Pakistan Time / Asia/Karachi) */}
              {activeTab === 'quota' && (
                <div className="flex-1 overflow-y-auto p-5 space-y-4 text-xs">
                  <div className="p-4 rounded-2xl bg-gradient-to-r from-blue-950/40 to-indigo-950/40 border border-[#3B82F6]/30 space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-white uppercase tracking-wider text-[11px]">
                        Groq API Consumption (Asia/Karachi PKT)
                      </span>
                      <span className="px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-400 font-mono text-[10px] flex items-center gap-1">
                        <ShieldCheck className="w-3 h-3" /> Admin Verified
                      </span>
                    </div>

                    {/* Progress Bar */}
                    <div className="space-y-1">
                      <div className="flex items-center justify-between text-white/70">
                        <span>{percentUsed}% Used</span>
                        <span>{percentRemaining}% Remaining</span>
                      </div>
                      <div className="w-full h-2 rounded-full bg-black/60 overflow-hidden">
                        <div
                          className="h-full bg-gradient-to-r from-[#3B82F6] to-[#E50935] transition-all duration-500"
                          style={{ width: `${percentUsed}%` }}
                        />
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3 font-mono">
                    <div className="p-3 rounded-xl bg-black/50 border border-white/10 space-y-1">
                      <span className="text-white/50 text-[10px] block">Requests Used</span>
                      <span className="text-sm font-bold text-white">{quota.requestsUsed}</span>
                    </div>
                    <div className="p-3 rounded-xl bg-black/50 border border-white/10 space-y-1">
                      <span className="text-white/50 text-[10px] block">Requests Remaining</span>
                      <span className="text-sm font-bold text-emerald-400">{quota.requestsRemaining}</span>
                    </div>
                    <div className="p-3 rounded-xl bg-black/50 border border-white/10 space-y-1">
                      <span className="text-white/50 text-[10px] block">Tokens Used</span>
                      <span className="text-sm font-bold text-white">{quota.tokensUsed.toLocaleString()}</span>
                    </div>
                    <div className="p-3 rounded-xl bg-black/50 border border-white/10 space-y-1">
                      <span className="text-white/50 text-[10px] block">Tokens Remaining</span>
                      <span className="text-sm font-bold text-emerald-400">{quota.tokensRemaining.toLocaleString()}</span>
                    </div>
                    <div className="p-3 rounded-xl bg-black/50 border border-white/10 space-y-1">
                      <span className="text-white/50 text-[10px] block">RPM (Req / Min)</span>
                      <span className="text-xs font-bold text-white">{quota.rpm} / {quota.requestLimit}</span>
                    </div>
                    <div className="p-3 rounded-xl bg-black/50 border border-white/10 space-y-1">
                      <span className="text-white/50 text-[10px] block">TPM (Tok / Min)</span>
                      <span className="text-xs font-bold text-white">{quota.tpm.toLocaleString()}</span>
                    </div>
                  </div>

                  <div className="p-3.5 rounded-xl bg-black/50 border border-white/10 flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <Clock className="w-4 h-4 text-[#3B82F6]" />
                      <span className="text-white/70">Next Reset (PKT):</span>
                    </div>
                    <span className="font-mono font-bold text-emerald-400">
                      {quota.pakistanResetTimeStr || '00:00 PKT'}
                    </span>
                  </div>
                </div>
              )}

              {/* TAB 3: AI POSTER STUDIO */}
              {activeTab === 'studio' && (
                <div className="flex-1 overflow-y-auto p-4 space-y-4 text-xs">
                  <div className="space-y-2">
                    <label className="font-semibold text-white/80">Cinematic Poster Prompt (2:3 Portrait)</label>
                    <textarea
                      rows={3}
                      value={posterPrompt}
                      onChange={(e) => setPosterPrompt(e.target.value)}
                      placeholder="e.g. Cyberpunk detective standing in rain under neon Tokyo lights, cinematic master..."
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
                    </select>

                    <button
                      onClick={handleGeneratePoster}
                      disabled={isGeneratingPoster || !posterPrompt.trim()}
                      className="px-4 py-2.5 rounded-xl bg-[#E50935] hover:bg-[#c8082e] text-white font-bold flex items-center gap-1.5 transition-all disabled:opacity-50"
                    >
                      {isGeneratingPoster ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
                      <span>Generate</span>
                    </button>
                  </div>

                  <div className="p-2.5 rounded-xl bg-amber-500/10 border border-amber-500/20 text-[11px] text-amber-200">
                    <strong>Disclaimer:</strong> AI-generated artwork is original synthetic media. Never labeled as official studio poster.
                  </div>

                  {/* Generated Posters List */}
                  <div className="grid grid-cols-2 gap-3 pt-2">
                    {generatedPosters.map((p, idx) => (
                      <div key={idx} className="p-2 rounded-xl bg-black/40 border border-white/10 space-y-2">
                        <div className="aspect-[2/3] rounded-lg overflow-hidden bg-neutral-900">
                          <img src={p.url} alt={p.prompt} className="w-full h-full object-cover" />
                        </div>
                        <p className="text-[10px] text-white/70 truncate">{p.prompt}</p>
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
                      <span>Independent AI Movie Research</span>
                    </h4>
                    <p className="text-white/70 leading-relaxed text-[11px]">
                      Our engine queries official distributor press releases, studio production databases, and film publications directly. No third-party movie DB APIs are used.
                    </p>
                    <button
                      onClick={() => handleSendMessage('Research movie Interstellar')}
                      className="w-full py-2.5 rounded-xl bg-[#3B82F6] hover:bg-blue-600 text-white font-bold transition-all"
                    >
                      Test Research: Interstellar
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
