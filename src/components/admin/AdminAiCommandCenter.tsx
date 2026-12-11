import React, { useState } from 'react';
import {
  Sparkles,
  Bot,
  Search,
  TrendingUp,
  Lightbulb,
  BarChart3,
  HelpCircle,
  Copy,
  Check,
  Send,
  Loader2,
  AlertTriangle,
  Film,
  CheckCircle2,
  ExternalLink
} from 'lucide-react';
import { MovieItem } from '../../types/movie';

interface AdminAiCommandCenterProps {
  movies: MovieItem[];
  onApplyToCatalogue?: (draft: {
    title: string;
    description: string;
    genres: string[];
    type: 'movie' | 'tv';
  }) => void;
}

type AiModuleId =
  | 'catalogue'
  | 'seo'
  | 'ideas'
  | 'trending'
  | 'growth'
  | 'ask';

export const AdminAiCommandCenter: React.FC<AdminAiCommandCenterProps> = ({
  movies,
  onApplyToCatalogue
}) => {
  const [activeModule, setActiveModule] = useState<AiModuleId>('catalogue');
  const [inputText, setInputText] = useState('');
  const [contentType, setContentType] = useState<'movie' | 'tv' | 'web-series' | 'anime'>('movie');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [responseContent, setResponseContent] = useState<string | null>(null);
  const [providerInfo, setProviderInfo] = useState<{ provider: string; model?: string; hasGroqKey?: boolean } | null>(null);
  const [copied, setCopied] = useState(false);
  const [appliedDraft, setAppliedDraft] = useState(false);

  // Quick stats for context-aware queries
  const movieCount = movies.filter((m) => m.type === 'movie').length;
  const tvCount = movies.filter((m) => m.type === 'tv').length;
  const totalCount = movies.length;

  const modules = [
    {
      id: 'catalogue',
      label: 'AI Catalogue Builder',
      icon: Film,
      description: 'Generate descriptions, loglines, genres, keywords, and SEO tags'
    },
    {
      id: 'seo',
      label: 'SEO Growth Assistant',
      icon: Search,
      description: 'Optimized title tags, meta descriptions, semantic keywords & structured data'
    },
    {
      id: 'ideas',
      label: 'Website Ideas Generator',
      icon: Lightbulb,
      description: 'Engagement features, retention widgets, seasonal events & collections'
    },
    {
      id: 'trending',
      label: 'Trending Content Finder',
      icon: TrendingUp,
      description: 'Find library gaps, regional demand & high-retention streaming titles'
    },
    {
      id: 'growth',
      label: 'Website Growth Advisor',
      icon: BarChart3,
      description: 'Catalogue balance analysis, viewer retention & promotional cadence'
    },
    {
      id: 'ask',
      label: 'Ask CINEVERSE AI',
      icon: HelpCircle,
      description: 'General platform intelligence, streaming configuration & tech help'
    }
  ] as const;

  const handleRunAi = async () => {
    const query = inputText.trim();
    if (!query) return;

    setLoading(true);
    setError(null);
    setResponseContent(null);
    setAppliedDraft(false);

    try {
      const resp = await fetch('/api/ai/command', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          module: activeModule,
          prompt: query,
          context: {
            contentType,
            totalMovies: movieCount,
            totalSeries: tvCount,
            totalCatalog: totalCount
          }
        })
      });

      if (!resp.ok) {
        throw new Error(`AI request failed with status ${resp.status}`);
      }

      const data = await resp.json();
      setResponseContent(data.content || 'No output generated.');
      setProviderInfo({
        provider: data.provider || 'built-in',
        model: data.model,
        hasGroqKey: data.hasGroqKey
      });
    } catch (e: any) {
      setError(e.message || 'Failed to communicate with AI Command Center.');
    } finally {
      setLoading(false);
    }
  };

  const handleCopy = () => {
    if (!responseContent) return;
    navigator.clipboard.writeText(responseContent);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleApplyDraft = () => {
    if (!onApplyToCatalogue || !inputText.trim()) return;
    onApplyToCatalogue({
      title: inputText.trim(),
      description: responseContent ? responseContent.slice(0, 300) : '',
      genres: ['Drama', 'Thriller'],
      type: contentType === 'movie' ? 'movie' : 'tv'
    });
    setAppliedDraft(true);
  };

  return (
    <div className="flex flex-col gap-6">
      {/* Header Banner */}
      <div className="p-6 rounded-3xl bg-gradient-to-r from-[#170e22] via-[#10101f] to-[#1f0d14] border border-white/10 relative overflow-hidden shadow-2xl">
        <div className="absolute -top-16 -right-16 w-64 h-64 rounded-full bg-[#E50935]/15 blur-3xl pointer-events-none" />
        <div className="absolute -bottom-16 left-1/3 w-64 h-64 rounded-full bg-[#3B82F6]/15 blur-3xl pointer-events-none" />

        <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#E50935]/20 border border-[#E50935]/40 text-[#E50935] text-xs font-bold">
              <Sparkles className="w-3.5 h-3.5" />
              <span>CINEVERSE AI Command Center</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-black text-white tracking-tight flex items-center gap-2">
              Streaming Platform AI Assistant
            </h1>
            <p className="text-xs sm:text-sm text-[#B8B4BC] max-w-2xl leading-relaxed">
              Powered by Groq API high-throughput inference with built-in streaming domain intelligence.
              Accelerate catalogue preparation, metadata enrichment, SEO growth, and audience retention.
            </p>
          </div>

          <div className="shrink-0 flex items-center gap-2 bg-black/40 border border-white/10 px-3.5 py-2 rounded-2xl text-xs">
            <Bot className="w-4 h-4 text-[#3B82F6]" />
            <div>
              <span className="text-white/60 block text-[10px]">Active AI Engine</span>
              <span className="font-bold text-white text-[11px]">
                {providerInfo?.hasGroqKey ? 'Groq Llama 3.3 Versatile' : 'CINEVERSE Built-in Engine'}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Module Selector Tabs */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
        {modules.map((mod) => {
          const Icon = mod.icon;
          const isActive = activeModule === mod.id;
          return (
            <button
              key={mod.id}
              onClick={() => {
                setActiveModule(mod.id as AiModuleId);
                setResponseContent(null);
                setError(null);
              }}
              className={`p-3.5 rounded-2xl border text-left flex flex-col gap-2 transition-all ${
                isActive
                  ? 'bg-gradient-to-b from-[#E50935]/20 to-[#E50935]/5 border-[#E50935]/80 shadow-lg shadow-[#E50935]/20 ring-1 ring-[#E50935]/40'
                  : 'bg-[#141017]/80 hover:bg-[#1a1520] border-white/10 hover:border-white/20'
              }`}
            >
              <div className="flex items-center justify-between">
                <span className={`p-2 rounded-xl ${isActive ? 'bg-[#E50935] text-white' : 'bg-white/5 text-[#B8B4BC]'}`}>
                  <Icon className="w-4 h-4" />
                </span>
                {isActive && <span className="w-2 h-2 rounded-full bg-[#E50935] animate-pulse" />}
              </div>
              <div>
                <div className={`text-xs font-bold leading-tight ${isActive ? 'text-white' : 'text-[#B8B4BC]'}`}>
                  {mod.label}
                </div>
              </div>
            </button>
          );
        })}
      </div>

      {/* Input Workspace & Guardrail Warnings */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-5 flex flex-col gap-4 bg-[#141017]/90 border border-white/10 p-5 rounded-3xl">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-white flex items-center gap-2">
              <span>✍️</span>
              <span>Input Parameters</span>
            </h2>
            <span className="text-[11px] text-white/50 capitalize font-mono">
              Module: {activeModule}
            </span>
          </div>

          {/* Content Type Selector (for catalogue & trending) */}
          {(activeModule === 'catalogue' || activeModule === 'trending') && (
            <div className="flex items-center gap-1.5 p-1 bg-black/40 rounded-xl border border-white/10 text-xs">
              {(['movie', 'tv', 'web-series', 'anime'] as const).map((t) => (
                <button
                  key={t}
                  onClick={() => setContentType(t)}
                  className={`flex-1 py-1.5 px-2 rounded-lg font-semibold capitalize text-center transition-colors ${
                    contentType === t ? 'bg-[#E50935] text-white' : 'text-[#B8B4BC] hover:text-white'
                  }`}
                >
                  {t.replace('-', ' ')}
                </button>
              ))}
            </div>
          )}

          {/* Query / Title Input */}
          <div className="flex flex-col gap-2">
            <label className="text-xs font-semibold text-white/80">
              {activeModule === 'catalogue'
                ? 'Title to Analyze (Movie, TV Series, or Anime):'
                : activeModule === 'seo'
                ? 'Page or Title to Optimize:'
                : activeModule === 'ideas'
                ? 'Focus Area (e.g. "Mobile retention", "Interactive features"):'
                : activeModule === 'trending'
                ? 'Genre / Regional Market (e.g. "Korean Dramas", "Cyberpunk Sci-Fi"):'
                : activeModule === 'growth'
                ? 'Platform Target (e.g. "Increase repeat watch time"):'
                : 'Your Question to CINEVERSE AI:'}
            </label>
            <textarea
              value={inputText}
              onChange={(e) => setInputText(e.target.value)}
              placeholder={
                activeModule === 'catalogue'
                  ? 'e.g. "Interstellar" or "Kabhi Main Kabhi Tum"'
                  : activeModule === 'seo'
                  ? 'e.g. "CINEVERSE Homepage" or "John Wick: Chapter 4"'
                  : activeModule === 'ideas'
                  ? 'e.g. "Features to increase mobile watch parties"'
                  : 'Ask CINEVERSE AI anything about streaming, SEO, or content...'
              }
              rows={4}
              className="w-full p-3.5 bg-black/50 border border-white/10 focus:border-[#E50935] rounded-2xl text-xs text-white placeholder-white/40 focus:outline-none transition-colors"
            />
          </div>

          {/* Quick Suggestions Buttons */}
          <div className="space-y-1.5">
            <span className="text-[10px] text-white/40 uppercase tracking-wider font-bold">Quick Prompts:</span>
            <div className="flex flex-wrap gap-1.5 text-[11px]">
              {activeModule === 'catalogue' && (
                <>
                  <button onClick={() => setInputText('Dune: Part Two')} className="px-2.5 py-1 rounded-lg bg-white/5 hover:bg-white/10 text-white/80 border border-white/10">Dune: Part Two</button>
                  <button onClick={() => setInputText('Kabhi Main Kabhi Tum')} className="px-2.5 py-1 rounded-lg bg-white/5 hover:bg-white/10 text-white/80 border border-white/10">Kabhi Main Kabhi Tum</button>
                  <button onClick={() => setInputText('Queen of Tears')} className="px-2.5 py-1 rounded-lg bg-white/5 hover:bg-white/10 text-white/80 border border-white/10">Queen of Tears</button>
                </>
              )}
              {activeModule === 'seo' && (
                <>
                  <button onClick={() => setInputText('Free Movies Streaming')} className="px-2.5 py-1 rounded-lg bg-white/5 hover:bg-white/10 text-white/80 border border-white/10">Free Movies Streaming</button>
                  <button onClick={() => setInputText('Worldwide Cinema By Country')} className="px-2.5 py-1 rounded-lg bg-white/5 hover:bg-white/10 text-white/80 border border-white/10">Worldwide Cinema</button>
                </>
              )}
              {activeModule === 'ideas' && (
                <>
                  <button onClick={() => setInputText('Live Watch Party Synchronization')} className="px-2.5 py-1 rounded-lg bg-white/5 hover:bg-white/10 text-white/80 border border-white/10">Live Watch Parties</button>
                  <button onClick={() => setInputText('Interactive Trivia Overlay')} className="px-2.5 py-1 rounded-lg bg-white/5 hover:bg-white/10 text-white/80 border border-white/10">Trivia Overlay</button>
                </>
              )}
              {(activeModule === 'trending' || activeModule === 'growth' || activeModule === 'ask') && (
                <>
                  <button onClick={() => setInputText('What international genres have highest viewer retention?')} className="px-2.5 py-1 rounded-lg bg-white/5 hover:bg-white/10 text-white/80 border border-white/10">Top Retention Genres</button>
                  <button onClick={() => setInputText('How should we schedule push notifications for new releases?')} className="px-2.5 py-1 rounded-lg bg-white/5 hover:bg-white/10 text-white/80 border border-white/10">Push Scheduling</button>
                </>
              )}
            </div>
          </div>

          {/* Action Trigger */}
          <button
            onClick={handleRunAi}
            disabled={loading || !inputText.trim()}
            className="w-full mt-2 py-3 rounded-2xl cine-btn-primary text-white font-bold text-xs flex items-center justify-center gap-2 transition-all disabled:opacity-50"
          >
            {loading ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Generating with AI...</span>
              </>
            ) : (
              <>
                <Send className="w-3.5 h-3.5" />
                <span>Execute AI Command</span>
              </>
            )}
          </button>

          {/* Guardrail Safety Disclaimer */}
          <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/20 text-[11px] text-amber-200/80 flex items-start gap-2">
            <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
            <span>
              <strong>Platform Guardrails Active:</strong> AI never automatically modifies your live database or overwrites existing titles. All suggestions require explicit admin approval.
            </span>
          </div>
        </div>

        {/* Output Workspace */}
        <div className="lg:col-span-7 flex flex-col gap-4 bg-[#141017]/90 border border-white/10 p-5 rounded-3xl min-h-[420px]">
          <div className="flex items-center justify-between border-b border-white/10 pb-3">
            <div className="flex items-center gap-2">
              <Bot className="w-4 h-4 text-[#3B82F6]" />
              <h2 className="text-sm font-bold text-white">AI Output &amp; Recommendations</h2>
            </div>

            {responseContent && (
              <div className="flex items-center gap-2">
                <button
                  onClick={handleCopy}
                  className="px-2.5 py-1 rounded-lg bg-white/5 hover:bg-white/10 text-white/80 hover:text-white text-xs flex items-center gap-1.5 transition-colors"
                >
                  {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copied ? 'Copied' : 'Copy'}</span>
                </button>

                {activeModule === 'catalogue' && onApplyToCatalogue && (
                  <button
                    onClick={handleApplyDraft}
                    disabled={appliedDraft}
                    className="px-3 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold flex items-center gap-1.5 transition-colors disabled:opacity-50"
                  >
                    {appliedDraft ? <CheckCircle2 className="w-3.5 h-3.5" /> : <ExternalLink className="w-3.5 h-3.5" />}
                    <span>{appliedDraft ? 'Draft Sent' : 'Send to Add Form'}</span>
                  </button>
                )}
              </div>
            )}
          </div>

          {/* Output Display Area */}
          <div className="flex-1 overflow-y-auto">
            {loading && (
              <div className="h-64 flex flex-col items-center justify-center gap-3 text-white/60">
                <Loader2 className="w-8 h-8 animate-spin text-[#E50935]" />
                <span className="text-xs font-medium">Processing query with streaming model...</span>
              </div>
            )}

            {error && (
              <div className="p-4 rounded-2xl bg-red-500/10 border border-red-500/30 text-red-300 text-xs flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0 text-red-400" />
                <span>{error}</span>
              </div>
            )}

            {!loading && !error && responseContent && (
              <div className="text-xs text-white/90 leading-relaxed space-y-3 font-sans whitespace-pre-wrap">
                {responseContent}
              </div>
            )}

            {!loading && !error && !responseContent && (
              <div className="h-64 flex flex-col items-center justify-center text-center p-6 text-white/40">
                <Sparkles className="w-10 h-10 mb-2 opacity-30 text-[#E50935]" />
                <p className="text-sm font-semibold text-white/60">AI Workspace Ready</p>
                <p className="text-xs max-w-sm mt-1 text-white/40">
                  Select a module on the left, type a title, query, or topic, and click Execute to generate structured streaming insights.
                </p>
              </div>
            )}
          </div>

          {/* Status info footer */}
          {providerInfo && (
            <div className="pt-3 border-t border-white/5 flex items-center justify-between text-[11px] text-white/40">
              <span>Provider: <strong className="text-white/70">{providerInfo.provider}</strong></span>
              {providerInfo.model && <span>Model: <code className="text-white/70">{providerInfo.model}</code></span>}
              <span>Guardrails: <strong className="text-emerald-400">Enforced</strong></span>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
