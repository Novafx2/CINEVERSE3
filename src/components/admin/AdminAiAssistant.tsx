import React, { useEffect, useState } from 'react';
import {
  Sparkles,
  Film,
  Image as ImageIcon,
  FileText,
  Search,
  Eye,
  ArrowRight,
  Check,
  AlertCircle,
  ExternalLink,
  UploadCloud,
  Copy,
  Save,
  Trash2,
  Edit3,
  Loader2,
  X,
  Info,
  Palette,
  RefreshCw,
  Wand2
} from 'lucide-react';
import {
  AssistantCapabilities,
  AssistantFormDraft,
  GeneratedMovieDetailsResult,
  GeneratedPosterBriefResult,
  GeneratedPosterUploadResult,
  ResearchPostDraft,
  deleteResearchPostDraft,
  fetchAssistantCapabilities,
  listResearchPostDrafts,
  logAdminActivity,
  requestCloudflarePosterFromAssistant,
  requestMovieDetailsFromAssistant,
  requestPosterBriefFromAssistant,
  requestResearchPostFromAssistant,
  saveResearchPostDraft
} from '../../services/aiAssistantClient';
import { uploadImageToCloudinary, validateImageFile } from '../../services/storageService';
import { MovieItem } from '../../types/movie';

export type AiAssistantSubTab = 'details' | 'poster' | 'research';

interface AdminAiAssistantProps {
  initialSubTab?: AiAssistantSubTab;
  movies?: MovieItem[];
  onApplyToContentForm: (draft: AssistantFormDraft) => void;
  onSavePosterToExistingMovie?: (movieId: string, posterUrl: string) => Promise<void>;
}

const VISUAL_STYLES = [
  'Cinematic Dramatic',
  'Noir Thriller',
  'Sci-Fi Neon',
  'Romantic Warm',
  'Action IMAX',
  'Vintage Classic'
] as const;

export const AdminAiAssistant: React.FC<AdminAiAssistantProps> = ({
  initialSubTab = 'details',
  movies = [],
  onApplyToContentForm,
  onSavePosterToExistingMovie
}) => {
  const [subTab, setSubTab] = useState<AiAssistantSubTab>(initialSubTab);
  const [capabilities, setCapabilities] = useState<AssistantCapabilities | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    setSubTab(initialSubTab);
  }, [initialSubTab]);

  useEffect(() => {
    void fetchAssistantCapabilities()
      .then(setCapabilities)
      .catch(() => {
        // Non-fatal UI hint fallback
      });
    void refreshDrafts();
  }, []);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 3200);
  };

  // =========================================================================
  // FEATURE 1: Generate Movie Details
  // =========================================================================
  const [detailsQuery, setDetailsQuery] = useState('');
  const [detailsContentType, setDetailsContentType] = useState<'movie' | 'tv' | 'web_series'>('movie');
  const [detailsLangHint, setDetailsLangHint] = useState('');
  const [isGeneratingDetails, setIsGeneratingDetails] = useState(false);
  const [generatedDetails, setGeneratedDetails] = useState<GeneratedMovieDetailsResult | null>(null);
  const [previewDetailsOpen, setPreviewDetailsOpen] = useState(false);

  const handleGenerateDetails = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!detailsQuery.trim() || isGeneratingDetails) return;
    setErrorMsg(null);
    setIsGeneratingDetails(true);
    try {
      const result = await requestMovieDetailsFromAssistant({
        query: detailsQuery.trim(),
        contentType: detailsContentType,
        languageHint: detailsLangHint.trim() || undefined
      });
      setGeneratedDetails(result);
      await logAdminActivity({
        action: 'ai_generate_details',
        category: 'ai',
        summary: `Generated verified metadata for "${result.title}"`
      });
      showToast(`Generated details for "${result.title}".`);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Unable to generate movie details.');
    } finally {
      setIsGeneratingDetails(false);
    }
  };

  const handleApplyDetailsToForm = () => {
    if (!generatedDetails) return;
    onApplyToContentForm({
      targetType: generatedDetails.contentType,
      title: generatedDetails.title,
      releaseYear: generatedDetails.releaseYear || new Date().getFullYear(),
      synopsis: generatedDetails.overview,
      genres:
        generatedDetails.contentType === 'web_series' &&
        !generatedDetails.genres.some((g) => g.toLowerCase().includes('web series'))
          ? ['Web Series', ...generatedDetails.genres]
          : generatedDetails.genres,
      language: generatedDetails.language || 'English',
      runtime: generatedDetails.runtime || '',
      director: generatedDetails.director || '',
      cast: generatedDetails.cast.map((c) => ({ name: c.name, role: c.role, avatar: '' })),
      imdbRating: generatedDetails.imdbRating ?? undefined,
      posterUrl: uploadedPosterUrl || undefined,
      seoTitle: generatedDetails.seoTitle,
      seoDescription: generatedDetails.seoDescription,
      seoKeywords: generatedDetails.keywords
    });
  };

  // =========================================================================
  // FEATURE 2: Generate Movie Poster (Cloudflare Workers AI FLUX.1 Schnell -> Cloudinary)
  // =========================================================================
  const [posterMovieName, setPosterMovieName] = useState('');
  const [posterDescription, setPosterDescription] = useState('');
  const [posterStyle, setPosterStyle] = useState<string>('Cinematic Dramatic');
  const [isGeneratingPoster, setIsGeneratingPoster] = useState(false);
  const [posterSuccessMsg, setPosterSuccessMsg] = useState<string | null>(null);
  const [generatedPosterMeta, setGeneratedPosterMeta] = useState<GeneratedPosterUploadResult | null>(null);
  const [isGeneratingBrief, setIsGeneratingBrief] = useState(false);
  const [posterBrief, setPosterBrief] = useState<GeneratedPosterBriefResult | null>(null);
  const [posterFilePreview, setPosterFilePreview] = useState<string | null>(null);
  const [posterUploadPct, setPosterUploadPct] = useState<number | null>(null);
  const [uploadedPosterUrl, setUploadedPosterUrl] = useState<string>('');
  const [selectedMovieIdForPoster, setSelectedMovieIdForPoster] = useState<string>('');
  const [isSavingToMovie, setIsSavingToMovie] = useState(false);

  const handleGenerateAiPoster = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!posterMovieName.trim() || isGeneratingPoster) return;
    setErrorMsg(null);
    setPosterSuccessMsg(null);
    setIsGeneratingPoster(true);

    try {
      const result = await requestCloudflarePosterFromAssistant({
        movieTitle: posterMovieName.trim(),
        visualPrompt: posterDescription.trim(),
        visualStyle: posterStyle
      });
      setGeneratedPosterMeta(result);
      setUploadedPosterUrl(result.posterUrl);
      setPosterFilePreview(null);
      setPosterSuccessMsg(
        `AI poster generated with FLUX.1 Schnell and uploaded to Cloudinary for "${posterMovieName.trim()}".`
      );
      await logAdminActivity({
        action: 'ai_generate_poster_cloudflare',
        category: 'media',
        summary: `Generated FLUX.1 Schnell poster for "${posterMovieName.trim()}" and saved to Cloudinary`
      });
      showToast('AI poster generated and saved to Cloudinary.');
    } catch (err: any) {
      setErrorMsg(err?.message || 'Unable to generate AI movie poster.');
    } finally {
      setIsGeneratingPoster(false);
    }
  };

  const handleGeneratePosterBrief = async () => {
    if (!posterMovieName.trim() || isGeneratingBrief) return;
    setErrorMsg(null);
    setIsGeneratingBrief(true);
    try {
      const brief = await requestPosterBriefFromAssistant({
        movieName: posterMovieName.trim(),
        description: posterDescription.trim(),
        visualStyle: posterStyle
      });
      setPosterBrief(brief);
      await logAdminActivity({
        action: 'ai_poster_brief',
        category: 'ai',
        summary: `Created poster art direction brief for "${brief.movieName}"`
      });
      showToast('Poster creative brief generated.');
    } catch (err: any) {
      setErrorMsg(err?.message || 'Unable to generate poster creative brief.');
    } finally {
      setIsGeneratingBrief(false);
    }
  };

  const handleUploadPosterFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setErrorMsg(null);
    setPosterSuccessMsg(null);
    const check = validateImageFile(file);
    if (!check.valid) {
      setErrorMsg(check.error || 'Unsupported poster file.');
      return;
    }

    const preview = URL.createObjectURL(file);
    setPosterFilePreview(preview);
    setPosterUploadPct(0);

    try {
      const secureUrl = await uploadImageToCloudinary(
        file,
        'posters',
        `poster_${Date.now()}`,
        (pct) => setPosterUploadPct(pct)
      );
      setGeneratedPosterMeta(null);
      setUploadedPosterUrl(secureUrl);
      setPosterSuccessMsg('Poster uploaded and saved to Cloudinary.');
      await logAdminActivity({
        action: 'poster_cloudinary_save',
        category: 'media',
        summary: `Uploaded poster for "${posterMovieName.trim() || file.name}" to Cloudinary`
      });
      showToast('Poster uploaded and saved to Cloudinary.');
    } catch (err: any) {
      setErrorMsg(err?.message || 'Cloudinary poster upload failed.');
    } finally {
      setPosterUploadPct(null);
    }
  };

  const handleSavePosterToMovie = async () => {
    if (!uploadedPosterUrl || !selectedMovieIdForPoster || !onSavePosterToExistingMovie || isSavingToMovie) {
      return;
    }
    setErrorMsg(null);
    setIsSavingToMovie(true);
    try {
      await onSavePosterToExistingMovie(selectedMovieIdForPoster, uploadedPosterUrl);
      const targetTitle = movies.find((m) => m.id === selectedMovieIdForPoster)?.title || 'selected title';
      setPosterSuccessMsg(`Poster saved to "${targetTitle}" in Firestore.`);
      showToast(`Poster updated for "${targetTitle}".`);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Failed to save poster to the selected movie.');
    } finally {
      setIsSavingToMovie(false);
    }
  };

  // =========================================================================
  // FEATURE 3: Create Research Post
  // =========================================================================
  const [researchTopic, setResearchTopic] = useState('');
  const [researchAngle, setResearchAngle] = useState('');
  const [isGeneratingPost, setIsGeneratingPost] = useState(false);
  const [editingDraftId, setEditingDraftId] = useState<string | undefined>(undefined);
  const [postDraft, setPostDraft] = useState<{
    topic: string;
    seoTitle: string;
    seoDescription: string;
    introduction: string;
    movieInfo: string;
    storyOverview: string;
    castAndProduction: string;
    interestingFacts: string[];
    conclusion: string;
    keywords: string[];
    sources: Array<{ title: string; url: string }>;
    unavailableNotes: string[];
  } | null>(null);
  const [postMode, setPostMode] = useState<'edit' | 'preview'>('edit');
  const [isSavingDraft, setIsSavingDraft] = useState(false);
  const [savedDrafts, setSavedDrafts] = useState<ResearchPostDraft[]>([]);

  async function refreshDrafts() {
    try {
      const rows = await listResearchPostDrafts();
      setSavedDrafts(rows);
    } catch {
      // Ignore if initial collection is empty or loading
    }
  }

  const handleGenerateResearchPost = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!researchTopic.trim() || isGeneratingPost) return;
    setErrorMsg(null);
    setIsGeneratingPost(true);
    try {
      const generated = await requestResearchPostFromAssistant({
        topicOrMovie: researchTopic.trim(),
        focusAngle: researchAngle.trim() || undefined
      });
      setEditingDraftId(undefined);
      setPostDraft({
        topic: generated.topic,
        seoTitle: generated.seoTitle,
        seoDescription: generated.seoDescription,
        introduction: generated.introduction,
        movieInfo: generated.movieInfo,
        storyOverview: generated.storyOverview,
        castAndProduction: generated.castAndProduction,
        interestingFacts: generated.interestingFacts,
        conclusion: generated.conclusion,
        keywords: generated.keywords,
        sources: generated.sources,
        unavailableNotes: generated.unavailableNotes
      });
      setPostMode('edit');
      await logAdminActivity({
        action: 'ai_research_post',
        category: 'ai',
        summary: `Researched editorial post for "${generated.topic}"`
      });
      showToast('Research post generated with grounded sources.');
    } catch (err: any) {
      setErrorMsg(err?.message || 'Unable to generate research post.');
    } finally {
      setIsGeneratingPost(false);
    }
  };

  const handleSaveResearchDraft = async () => {
    if (!postDraft || isSavingDraft) return;
    setErrorMsg(null);
    setIsSavingDraft(true);
    try {
      const saved = await saveResearchPostDraft({
        id: editingDraftId,
        topic: postDraft.topic,
        seoTitle: postDraft.seoTitle,
        seoDescription: postDraft.seoDescription,
        introduction: postDraft.introduction,
        movieInfo: postDraft.movieInfo,
        storyOverview: postDraft.storyOverview,
        castAndProduction: postDraft.castAndProduction,
        interestingFacts: postDraft.interestingFacts,
        conclusion: postDraft.conclusion,
        keywords: postDraft.keywords,
        sources: postDraft.sources,
        status: 'draft'
      });
      setEditingDraftId(saved.id);
      await logAdminActivity({
        action: 'save_research_draft',
        category: 'seo',
        targetId: saved.id,
        summary: `Saved research post draft "${saved.seoTitle}"`
      });
      await refreshDrafts();
      showToast('Research post saved as draft in Firestore.');
    } catch (err: any) {
      setErrorMsg(err?.message || 'Failed to save draft.');
    } finally {
      setIsSavingDraft(false);
    }
  };

  const handleDeleteDraft = async (id: string) => {
    try {
      await deleteResearchPostDraft(id);
      if (editingDraftId === id) {
        setEditingDraftId(undefined);
      }
      await refreshDrafts();
      showToast('Research draft deleted.');
    } catch (err: any) {
      setErrorMsg(err?.message || 'Unable to delete draft.');
    }
  };

  const handleCopyMarkdown = () => {
    if (!postDraft) return;
    const md = [
      `# ${postDraft.seoTitle}`,
      '',
      postDraft.introduction,
      '',
      '## Title Information',
      postDraft.movieInfo,
      '',
      '## Story Overview',
      postDraft.storyOverview,
      '',
      '## Cast & Production',
      postDraft.castAndProduction,
      '',
      '## Key Facts',
      ...postDraft.interestingFacts.map((f) => `- ${f}`),
      '',
      '## Conclusion',
      postDraft.conclusion,
      '',
      postDraft.sources.length > 0 ? '## Sources' : '',
      ...postDraft.sources.map((s) => `- [${s.title}](${s.url})`)
    ]
      .filter(Boolean)
      .join('\n');

    navigator.clipboard.writeText(md);
    showToast('Copied article Markdown to clipboard.');
  };

  return (
    <div className="flex flex-col gap-6">
      {toast && (
        <div className="fixed top-20 right-6 z-50 p-4 rounded-2xl bg-emerald-600 text-white font-bold text-xs shadow-2xl flex items-center gap-2 animate-in fade-in duration-200">
          <Check className="w-4 h-4" />
          <span>{toast}</span>
        </div>
      )}

      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-extrabold text-white tracking-tight flex items-center gap-2.5">
            <Sparkles className="w-6 h-6 text-[#E50935]" />
            <span>AI Movie Assistant</span>
          </h2>
          <p className="text-xs text-[#B8B4BC] mt-1">
            {capabilities?.textProvider === 'groq'
              ? `Powered by Groq (${capabilities.textModel || 'llama-3.3-70b-versatile'}) to reduce manual cataloging work.`
              : capabilities?.textProvider === 'none'
                ? 'Configure GROQ_API_KEY (or GEMINI_API_KEY) on the server to enable movie details & research post generation.'
                : `Powered by ${capabilities?.textProvider === 'gemini' ? 'Google Gemini' : 'Server AI'} (${capabilities?.textModel || 'gemini-4-hydrogen'}) to reduce manual cataloging work.`}
          </p>
        </div>

        {/* 3 Clean Feature Tabs */}
        <div className="flex items-center gap-1.5 bg-[#141017] p-1.5 rounded-2xl border border-white/10 self-start sm:self-auto flex-wrap">
          <button
            type="button"
            onClick={() => setSubTab('details')}
            className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-2 transition-all ${
              subTab === 'details'
                ? 'cine-btn-primary text-white shadow-md shadow-[#E50935]/25'
                : 'text-[#B8B4BC] hover:text-white hover:bg-white/5'
            }`}
          >
            <Film className="w-3.5 h-3.5" />
            <span>Generate Movie Details</span>
          </button>

          <button
            type="button"
            onClick={() => setSubTab('poster')}
            className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-2 transition-all ${
              subTab === 'poster'
                ? 'cine-btn-primary text-white shadow-md shadow-[#E50935]/25'
                : 'text-[#B8B4BC] hover:text-white hover:bg-white/5'
            }`}
          >
            <ImageIcon className="w-3.5 h-3.5" />
            <span>Generate Movie Poster</span>
          </button>

          <button
            type="button"
            onClick={() => setSubTab('research')}
            className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-2 transition-all ${
              subTab === 'research'
                ? 'cine-btn-primary text-white shadow-md shadow-[#E50935]/25'
                : 'text-[#B8B4BC] hover:text-white hover:bg-white/5'
            }`}
          >
            <FileText className="w-3.5 h-3.5" />
            <span>Create Research Post</span>
          </button>
        </div>
      </div>

      {errorMsg && (
        <div className="p-4 rounded-2xl bg-red-600/10 border border-red-500/30 text-red-300 text-xs flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{errorMsg}</span>
          </div>
          <button onClick={() => setErrorMsg(null)} className="p-1 hover:bg-white/10 rounded-lg">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* =================================================================== */}
      {/* TAB 1: GENERATE MOVIE DETAILS                                       */}
      {/* =================================================================== */}
      {subTab === 'details' && (
        <div className="flex flex-col gap-6">
          <form
            onSubmit={handleGenerateDetails}
            className="p-6 rounded-3xl bg-[#141017] border border-white/10 flex flex-col gap-4"
          >
            <div className="grid grid-cols-1 md:grid-cols-12 gap-4">
              <div className="md:col-span-5 flex flex-col gap-1.5">
                <label className="text-[11px] font-bold text-[#B8B4BC] uppercase tracking-wider">
                  Movie / Series Title
                </label>
                <div className="relative">
                  <Search className="w-4 h-4 text-[#B8B4BC] absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    required
                    value={detailsQuery}
                    onChange={(e) => setDetailsQuery(e.target.value)}
                    placeholder="e.g. Stree 2, Parizaad, Mirzapur..."
                    className="w-full bg-[#09090D] border border-white/10 rounded-xl pl-10 pr-4 py-2.5 text-xs text-white placeholder-[#B8B4BC]/50 focus:outline-none focus:border-[#E50935]"
                  />
                </div>
              </div>

              <div className="md:col-span-3 flex flex-col gap-1.5">
                <label className="text-[11px] font-bold text-[#B8B4BC] uppercase tracking-wider">
                  Content Format
                </label>
                <select
                  value={detailsContentType}
                  onChange={(e) => setDetailsContentType(e.target.value as any)}
                  className="w-full bg-[#09090D] border border-white/10 rounded-xl px-3.5 py-2.5 text-xs text-white focus:outline-none focus:border-[#E50935]"
                >
                  <option value="movie">Movie</option>
                  <option value="tv">TV Series</option>
                  <option value="web_series">Web Series</option>
                </select>
              </div>

              <div className="md:col-span-4 flex flex-col gap-1.5">
                <label className="text-[11px] font-bold text-[#B8B4BC] uppercase tracking-wider">
                  Language / Region Hint (Optional)
                </label>
                <input
                  type="text"
                  value={detailsLangHint}
                  onChange={(e) => setDetailsLangHint(e.target.value)}
                  placeholder="e.g. Hindi, Urdu / Pakistan, Korean..."
                  className="w-full bg-[#09090D] border border-white/10 rounded-xl px-3.5 py-2.5 text-xs text-white placeholder-[#B8B4BC]/50 focus:outline-none focus:border-[#E50935]"
                />
              </div>
            </div>

            <div className="flex items-center justify-between gap-4 flex-wrap pt-1">
              <p className="text-[11px] text-[#B8B4BC]">
                Uses live web grounding to verify metadata. Unverifiable facts (like missing IMDb scores) are marked unavailable instead of guessed.
              </p>
              <button
                type="submit"
                disabled={isGeneratingDetails || !detailsQuery.trim()}
                className="px-5 py-2.5 rounded-xl cine-btn-primary text-white font-bold text-xs flex items-center gap-2 disabled:opacity-50"
              >
                {isGeneratingDetails ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Searching &amp; Generating...</span>
                  </>
                ) : (
                  <>
                    <Sparkles className="w-4 h-4" />
                    <span>Generate Details</span>
                  </>
                )}
              </button>
            </div>
          </form>

          {generatedDetails && (
            <div className="p-6 rounded-3xl bg-[#141017] border border-white/10 flex flex-col gap-5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-white/10 pb-4">
                <div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <h3 className="text-xl font-extrabold text-white">{generatedDetails.title}</h3>
                    {generatedDetails.releaseYear && (
                      <span className="px-2 py-0.5 rounded-lg bg-white/10 text-xs font-mono text-white">
                        {generatedDetails.releaseYear}
                      </span>
                    )}
                    <span className="px-2 py-0.5 rounded-lg bg-[#E50935]/20 border border-[#E50935]/40 text-pink-200 text-[10px] font-bold uppercase">
                      {generatedDetails.contentType.replace('_', ' ')}
                    </span>
                  </div>
                  <p className="text-xs text-[#B8B4BC] mt-1">
                    Review verified details below, preview the entry card, or apply directly to your Add/Edit Content form.
                  </p>
                </div>

                <div className="flex items-center gap-2.5 flex-wrap">
                  <button
                    type="button"
                    onClick={() => setPreviewDetailsOpen(true)}
                    className="px-4 py-2 rounded-xl bg-white/5 hover:bg-white/10 text-white text-xs font-semibold border border-white/10 flex items-center gap-1.5"
                  >
                    <Eye className="w-3.5 h-3.5" />
                    <span>Preview</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleApplyDetailsToForm}
                    className="px-4 py-2 rounded-xl cine-btn-primary text-white text-xs font-bold flex items-center gap-1.5"
                  >
                    <span>Apply to Form</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              {/* Metadata Grid */}
              <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-xs">
                <div className="p-3 rounded-xl bg-[#09090D] border border-white/5">
                  <div className="text-[10px] text-[#B8B4BC] uppercase">Language</div>
                  <div className="font-bold text-white mt-0.5">{generatedDetails.language || 'Unavailable'}</div>
                </div>
                <div className="p-3 rounded-xl bg-[#09090D] border border-white/5">
                  <div className="text-[10px] text-[#B8B4BC] uppercase">Runtime</div>
                  <div className="font-bold text-white mt-0.5">{generatedDetails.runtime || 'Unavailable'}</div>
                </div>
                <div className="p-3 rounded-xl bg-[#09090D] border border-white/5">
                  <div className="text-[10px] text-[#B8B4BC] uppercase">Director / Creator</div>
                  <div className="font-bold text-white mt-0.5">{generatedDetails.director || 'Unavailable'}</div>
                </div>
                <div className="p-3 rounded-xl bg-[#09090D] border border-white/5">
                  <div className="text-[10px] text-[#B8B4BC] uppercase">IMDb Rating</div>
                  <div className="font-bold text-white mt-0.5">
                    {generatedDetails.imdbRating !== null
                      ? `${generatedDetails.imdbRating} ★ (Verified)`
                      : 'Unavailable'}
                  </div>
                </div>
              </div>

              <div className="flex flex-col gap-1.5">
                <div className="text-[11px] font-bold text-[#B8B4BC] uppercase">Overview</div>
                <p className="text-xs text-slate-200 leading-relaxed bg-[#09090D] p-4 rounded-xl border border-white/5">
                  {generatedDetails.overview}
                </p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="flex flex-col gap-2">
                  <div className="text-[11px] font-bold text-[#B8B4BC] uppercase">Genres</div>
                  <div className="flex flex-wrap gap-1.5">
                    {generatedDetails.genres.map((g) => (
                      <span
                        key={g}
                        className="px-2.5 py-1 rounded-lg bg-white/5 border border-white/10 text-xs text-white"
                      >
                        {g}
                      </span>
                    ))}
                  </div>
                </div>

                <div className="flex flex-col gap-2">
                  <div className="text-[11px] font-bold text-[#B8B4BC] uppercase">Top Cast</div>
                  <div className="text-xs text-slate-200">
                    {generatedDetails.cast.length > 0
                      ? generatedDetails.cast.map((c) => `${c.name}${c.role !== 'Cast' ? ` (${c.role})` : ''}`).join(', ')
                      : 'Unavailable'}
                  </div>
                </div>
              </div>

              {/* SEO Output */}
              <div className="p-4 rounded-2xl bg-[#09090D] border border-white/10 flex flex-col gap-2">
                <div className="text-[11px] font-bold text-pink-300 uppercase">Generated SEO Metadata</div>
                <div className="text-xs text-white font-semibold">{generatedDetails.seoTitle}</div>
                <div className="text-xs text-[#B8B4BC]">{generatedDetails.seoDescription}</div>
                {generatedDetails.keywords.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {generatedDetails.keywords.map((kw) => (
                      <span key={kw} className="px-2 py-0.5 rounded bg-white/5 text-[10px] text-slate-300 font-mono">
                        {kw}
                      </span>
                    ))}
                  </div>
                )}
              </div>

              {generatedDetails.unavailableFields.length > 0 && (
                <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-200 text-xs flex items-center gap-2">
                  <Info className="w-4 h-4 shrink-0" />
                  <span>
                    Marked unavailable (not verified in search):{' '}
                    <strong>{generatedDetails.unavailableFields.join(', ')}</strong>
                  </span>
                </div>
              )}

              {generatedDetails.sources.length > 0 && (
                <div className="flex flex-col gap-1.5">
                  <div className="text-[11px] font-bold text-[#B8B4BC] uppercase">Verified Web Sources</div>
                  <div className="flex flex-wrap gap-2">
                    {generatedDetails.sources.map((src) => (
                      <a
                        key={src.url}
                        href={src.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="px-2.5 py-1 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-[11px] text-slate-200 flex items-center gap-1.5"
                      >
                        <ExternalLink className="w-3 h-3 text-pink-400" />
                        <span className="truncate max-w-[220px]">{src.title}</span>
                      </a>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* =================================================================== */}
      {/* TAB 2: GENERATE MOVIE POSTER (CLOUDFLARE FLUX.1 SCHNELL)            */}
      {/* =================================================================== */}
      {subTab === 'poster' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-7 flex flex-col gap-5">
            {capabilities && !capabilities.posterGeneration.available && (
              <div className="p-4 rounded-2xl bg-amber-500/10 border border-amber-500/30 text-amber-200 text-xs flex items-start gap-3">
                <Info className="w-4 h-4 shrink-0 mt-0.5 text-amber-400" />
                <div className="flex flex-col gap-1">
                  <span className="font-bold text-white">
                    Cloudflare Workers AI Environment Needed on Active Runtime
                  </span>
                  <span className="leading-relaxed text-amber-100/90">
                    {capabilities.posterGeneration.reason}
                  </span>
                </div>
              </div>
            )}

            {posterSuccessMsg && (
              <div className="p-4 rounded-2xl bg-emerald-600/10 border border-emerald-500/30 text-emerald-300 text-xs flex items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <Check className="w-4 h-4 shrink-0" />
                  <span>{posterSuccessMsg}</span>
                </div>
                <button
                  type="button"
                  onClick={() => setPosterSuccessMsg(null)}
                  className="p-1 hover:bg-white/10 rounded-lg"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            )}

            <form
              onSubmit={handleGenerateAiPoster}
              className="p-6 rounded-3xl bg-[#141017] border border-white/10 flex flex-col gap-4"
            >
              <div className="flex items-center justify-between gap-3 flex-wrap border-b border-white/10 pb-3">
                <div>
                  <h3 className="text-sm font-bold text-white flex items-center gap-2">
                    <Wand2 className="w-4 h-4 text-[#E50935]" />
                    <span>AI Movie Poster Generator</span>
                  </h3>
                  <p className="text-[11px] text-[#B8B4BC] mt-0.5">
                    Generates original movie posters via Cloudflare Workers AI (FLUX.1 Schnell) and saves directly to Cloudinary.
                  </p>
                </div>
                <span className="px-2.5 py-1 rounded-lg bg-white/5 border border-white/10 text-[10px] font-mono text-slate-300">
                  {capabilities?.posterGeneration.model || '@cf/black-forest-labs/flux-1-schnell'}
                </span>
              </div>

              <div className="flex flex-col gap-1.5">
                <label className="text-[11px] font-bold text-[#B8B4BC] uppercase tracking-wider">
                  Movie / Series Title
                </label>
                <input
                  type="text"
                  required
                  value={posterMovieName}
                  onChange={(e) => setPosterMovieName(e.target.value)}
                  placeholder="Enter movie or series title..."
                  className="w-full bg-[#09090D] border border-white/10 rounded-xl px-4 py-2.5 text-xs text-white placeholder-[#B8B4BC]/50 focus:outline-none focus:border-[#E50935]"
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <label className="text-[11px] font-bold text-[#B8B4BC] uppercase tracking-wider">
                  Visual Prompt / Poster Scene
                </label>
                <textarea
                  rows={3}
                  value={posterDescription}
                  onChange={(e) => setPosterDescription(e.target.value)}
                  placeholder="Describe the scene, atmosphere, central silhouette, lighting, colors, and mood..."
                  className="w-full bg-[#09090D] border border-white/10 rounded-xl px-4 py-2.5 text-xs text-white placeholder-[#B8B4BC]/50 focus:outline-none focus:border-[#E50935]"
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <label className="text-[11px] font-bold text-[#B8B4BC] uppercase tracking-wider">
                  Visual Style
                </label>
                <select
                  value={posterStyle}
                  onChange={(e) => setPosterStyle(e.target.value)}
                  className="w-full bg-[#09090D] border border-white/10 rounded-xl px-4 py-2.5 text-xs text-white focus:outline-none focus:border-[#E50935]"
                >
                  {VISUAL_STYLES.map((st) => (
                    <option key={st} value={st}>
                      {st}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex items-center justify-between gap-3 flex-wrap pt-2">
                <button
                  type="button"
                  onClick={() => void handleGeneratePosterBrief()}
                  disabled={isGeneratingBrief || isGeneratingPoster || !posterMovieName.trim()}
                  className="px-4 py-2.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-white font-semibold text-xs flex items-center gap-2 disabled:opacity-50"
                >
                  {isGeneratingBrief ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      <span>Drafting Brief...</span>
                    </>
                  ) : (
                    <>
                      <Palette className="w-3.5 h-3.5 text-pink-400" />
                      <span>Draft Art Brief (Optional)</span>
                    </>
                  )}
                </button>

                <div className="flex items-center gap-2">
                  {generatedPosterMeta && (
                    <button
                      type="button"
                      onClick={() => void handleGenerateAiPoster()}
                      disabled={isGeneratingPoster || !posterMovieName.trim()}
                      className="px-4 py-2.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-white font-semibold text-xs flex items-center gap-2 disabled:opacity-50"
                    >
                      <RefreshCw className={`w-3.5 h-3.5 ${isGeneratingPoster ? 'animate-spin' : ''}`} />
                      <span>Regenerate</span>
                    </button>
                  )}

                  <button
                    type="submit"
                    disabled={isGeneratingPoster || !posterMovieName.trim()}
                    className="px-5 py-2.5 rounded-xl cine-btn-primary text-white font-bold text-xs flex items-center gap-2 disabled:opacity-50"
                  >
                    {isGeneratingPoster ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        <span>Generating Poster...</span>
                      </>
                    ) : (
                      <>
                        <Sparkles className="w-4 h-4" />
                        <span>Generate AI Poster</span>
                      </>
                    )}
                  </button>
                </div>
              </div>
            </form>

            {posterBrief && (
              <div className="p-6 rounded-3xl bg-[#141017] border border-white/10 flex flex-col gap-4">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-bold text-white">
                    Art Direction Brief: {posterBrief.movieName}
                  </h3>
                  <span className="px-2.5 py-0.5 rounded-lg bg-white/5 text-[11px] text-pink-300 font-semibold">
                    2:3 Poster · {posterBrief.visualStyle}
                  </span>
                </div>
                <p className="text-xs text-slate-200 leading-relaxed">{posterBrief.conceptSummary}</p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  <div className="p-3 rounded-xl bg-[#09090D] border border-white/5">
                    <div className="text-[10px] text-[#B8B4BC] uppercase">Focal Composition</div>
                    <div className="text-slate-200 mt-1">{posterBrief.focalComposition}</div>
                  </div>
                  <div className="p-3 rounded-xl bg-[#09090D] border border-white/5">
                    <div className="text-[10px] text-[#B8B4BC] uppercase">Lighting &amp; Typography</div>
                    <div className="text-slate-200 mt-1">
                      {posterBrief.lightingAndMood} · {posterBrief.typographyDirection}
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-[11px] text-[#B8B4BC]">Palette:</span>
                  {posterBrief.colorPalette.map((hex) => (
                    <span
                      key={hex}
                      className="px-2 py-1 rounded-lg bg-[#09090D] border border-white/10 text-[11px] font-mono text-white flex items-center gap-1.5"
                    >
                      <span
                        className="w-3 h-3 rounded-sm border border-white/20"
                        style={{ backgroundColor: hex }}
                      />
                      {hex}
                    </span>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Right Column: Poster Preview, Cloudinary URL & Save Actions */}
          <div className="lg:col-span-5 p-6 rounded-3xl bg-[#141017] border border-white/10 flex flex-col gap-4 items-center text-center">
            <h3 className="text-sm font-bold text-white self-start">
              Poster Preview &amp; Cloudinary URL
            </h3>

            <div className="w-56 aspect-[2/3] rounded-2xl bg-[#09090D] border border-white/10 overflow-hidden flex items-center justify-center relative">
              {uploadedPosterUrl || posterFilePreview ? (
                <img
                  src={uploadedPosterUrl || posterFilePreview || ''}
                  alt={posterMovieName.trim() || 'Generated Poster Preview'}
                  className="w-full h-full object-cover"
                  referrerPolicy="no-referrer"
                />
              ) : (
                <div className="flex flex-col items-center gap-2 p-4 text-[#B8B4BC]">
                  <ImageIcon className="w-8 h-8 opacity-50" />
                  <span className="text-[11px]">Poster preview will appear here</span>
                </div>
              )}

              {isGeneratingPoster && (
                <div className="absolute inset-0 bg-black/75 backdrop-blur-sm flex flex-col items-center justify-center gap-2 p-4">
                  <Loader2 className="w-7 h-7 text-[#E50935] animate-spin" />
                  <span className="text-[11px] font-semibold text-white">
                    Rendering with FLUX.1 Schnell &amp; uploading to Cloudinary...
                  </span>
                </div>
              )}
            </div>

            {posterUploadPct !== null ? (
              <div className="w-full max-w-xs flex flex-col gap-1.5 text-xs">
                <div className="flex justify-between text-[#B8B4BC] font-mono">
                  <span>Uploading to Cloudinary...</span>
                  <span>{posterUploadPct}%</span>
                </div>
                <div className="w-full h-1.5 rounded-full bg-white/10 overflow-hidden">
                  <div
                    className="h-full bg-[#E50935] transition-all"
                    style={{ width: `${posterUploadPct}%` }}
                  />
                </div>
              </div>
            ) : (
              <label className="px-4 py-2 rounded-xl bg-white/5 hover:bg-white/10 text-[#B8B4BC] hover:text-white font-semibold text-xs cursor-pointer flex items-center gap-2 border border-white/10">
                <UploadCloud className="w-4 h-4 text-pink-400" />
                <span>{uploadedPosterUrl ? 'Or Upload Manual Poster File' : 'Upload Poster File Instead'}</span>
                <input
                  type="file"
                  className="hidden"
                  accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
                  onChange={handleUploadPosterFile}
                />
              </label>
            )}

            {uploadedPosterUrl && (
              <div className="w-full flex flex-col gap-3 pt-3 border-t border-white/10 text-left">
                <div className="flex items-center justify-between gap-2 bg-[#09090D] border border-white/10 rounded-xl px-3 py-2">
                  <span className="text-[10px] font-mono text-emerald-400 truncate">
                    {uploadedPosterUrl}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard.writeText(uploadedPosterUrl);
                      showToast('Cloudinary poster URL copied.');
                    }}
                    title="Copy Cloudinary URL"
                    className="p-1.5 rounded-lg bg-white/5 hover:bg-white/10 text-white shrink-0"
                  >
                    <Copy className="w-3.5 h-3.5" />
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() =>
                    onApplyToContentForm({
                      targetType: 'movie',
                      title: posterMovieName.trim() || undefined,
                      synopsis: posterDescription.trim() || undefined,
                      posterUrl: uploadedPosterUrl
                    })
                  }
                  className="w-full py-2.5 rounded-xl cine-btn-primary text-white font-bold text-xs flex items-center justify-center gap-2"
                >
                  <span>Apply Poster to New Movie Form</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>

                {onSavePosterToExistingMovie && movies.length > 0 && (
                  <div className="p-3 rounded-2xl bg-[#09090D] border border-white/10 flex flex-col gap-2">
                    <label className="text-[10px] font-bold text-[#B8B4BC] uppercase tracking-wider">
                      Or Save Directly to Existing Movie / Series
                    </label>
                    <select
                      value={selectedMovieIdForPoster}
                      onChange={(e) => setSelectedMovieIdForPoster(e.target.value)}
                      className="w-full bg-[#141017] border border-white/10 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-[#E50935]"
                    >
                      <option value="">Select title from catalog...</option>
                      {movies.map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.title} ({m.releaseYear}) · {m.type === 'movie' ? 'Movie' : 'Series'}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      disabled={!selectedMovieIdForPoster || isSavingToMovie}
                      onClick={() => void handleSavePosterToMovie()}
                      className="w-full py-2 rounded-xl bg-white/10 hover:bg-white/15 text-white font-bold text-xs flex items-center justify-center gap-2 disabled:opacity-40"
                    >
                      {isSavingToMovie ? (
                        <>
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          <span>Saving to Catalog...</span>
                        </>
                      ) : (
                        <>
                          <Save className="w-3.5 h-3.5 text-emerald-400" />
                          <span>Save Poster to Selected Title</span>
                        </>
                      )}
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* =================================================================== */}
      {/* TAB 3: CREATE RESEARCH POST                                         */}
      {/* =================================================================== */}
      {subTab === 'research' && (
        <div className="flex flex-col gap-6">
          <form
            onSubmit={handleGenerateResearchPost}
            className="p-6 rounded-3xl bg-[#141017] border border-white/10 flex flex-col gap-4"
          >
            <div className="grid grid-cols-1 md:grid-cols-12 gap-4">
              <div className="md:col-span-7 flex flex-col gap-1.5">
                <label className="text-[11px] font-bold text-[#B8B4BC] uppercase tracking-wider">
                  Movie Name or Entertainment Topic
                </label>
                <input
                  type="text"
                  required
                  value={researchTopic}
                  onChange={(e) => setResearchTopic(e.target.value)}
                  placeholder="e.g. Kalki 2898 AD, Best Pakistani Dramas of 2024, Squid Game..."
                  className="w-full bg-[#09090D] border border-white/10 rounded-xl px-4 py-2.5 text-xs text-white placeholder-[#B8B4BC]/50 focus:outline-none focus:border-[#E50935]"
                />
              </div>

              <div className="md:col-span-5 flex flex-col gap-1.5">
                <label className="text-[11px] font-bold text-[#B8B4BC] uppercase tracking-wider">
                  Editorial Focus Angle (Optional)
                </label>
                <input
                  type="text"
                  value={researchAngle}
                  onChange={(e) => setResearchAngle(e.target.value)}
                  placeholder="e.g. Cast deep-dive, cultural impact, production facts..."
                  className="w-full bg-[#09090D] border border-white/10 rounded-xl px-4 py-2.5 text-xs text-white placeholder-[#B8B4BC]/50 focus:outline-none focus:border-[#E50935]"
                />
              </div>
            </div>

            <div className="flex items-center justify-between gap-4 flex-wrap">
              <p className="text-[11px] text-[#B8B4BC]">
                Grounded with Google Search sources. Edit sections directly, preview the formatted article, or save as a draft in Firestore.
              </p>
              <button
                type="submit"
                disabled={isGeneratingPost || !researchTopic.trim()}
                className="px-5 py-2.5 rounded-xl cine-btn-primary text-white font-bold text-xs flex items-center gap-2 disabled:opacity-50"
              >
                {isGeneratingPost ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Researching &amp; Drafting...</span>
                  </>
                ) : (
                  <>
                    <FileText className="w-4 h-4" />
                    <span>Generate Research Post</span>
                  </>
                )}
              </button>
            </div>
          </form>

          {postDraft && (
            <div className="p-6 rounded-3xl bg-[#141017] border border-white/10 flex flex-col gap-5">
              {/* Toolbar */}
              <div className="flex items-center justify-between gap-3 flex-wrap border-b border-white/10 pb-4">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setPostMode('edit')}
                    className={`px-3.5 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 ${
                      postMode === 'edit' ? 'bg-[#E50935] text-white' : 'bg-white/5 text-[#B8B4BC] hover:text-white'
                    }`}
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                    <span>Edit</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setPostMode('preview')}
                    className={`px-3.5 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 ${
                      postMode === 'preview' ? 'bg-[#E50935] text-white' : 'bg-white/5 text-[#B8B4BC] hover:text-white'
                    }`}
                  >
                    <Eye className="w-3.5 h-3.5" />
                    <span>Preview</span>
                  </button>
                </div>

                <div className="flex items-center gap-2 flex-wrap">
                  <button
                    type="button"
                    onClick={handleCopyMarkdown}
                    className="px-3.5 py-1.5 rounded-xl bg-white/5 hover:bg-white/10 text-xs font-semibold text-white border border-white/10 flex items-center gap-1.5"
                  >
                    <Copy className="w-3.5 h-3.5" />
                    <span>Copy Markdown</span>
                  </button>
                  <button
                    type="button"
                    disabled={isSavingDraft}
                    onClick={handleSaveResearchDraft}
                    className="px-4 py-1.5 rounded-xl cine-btn-primary text-white text-xs font-bold flex items-center gap-1.5 disabled:opacity-50"
                  >
                    <Save className="w-3.5 h-3.5" />
                    <span>{isSavingDraft ? 'Saving...' : editingDraftId ? 'Update Draft' : 'Save as Draft'}</span>
                  </button>
                </div>
              </div>

              {postDraft.unavailableNotes.length > 0 && (
                <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-200 text-xs">
                  <strong>Unverified details omitted:</strong> {postDraft.unavailableNotes.join(' · ')}
                </div>
              )}

              {postMode === 'edit' ? (
                <div className="flex flex-col gap-4">
                  <div className="flex flex-col gap-1.5">
                    <label className="text-[11px] font-bold text-[#B8B4BC] uppercase">SEO-Friendly Title</label>
                    <input
                      type="text"
                      value={postDraft.seoTitle}
                      onChange={(e) => setPostDraft({ ...postDraft, seoTitle: e.target.value })}
                      className="bg-[#09090D] border border-white/10 rounded-xl px-3.5 py-2 text-xs text-white focus:outline-none focus:border-[#E50935]"
                    />
                  </div>

                  <div className="flex flex-col gap-1.5">
                    <label className="text-[11px] font-bold text-[#B8B4BC] uppercase">Introduction</label>
                    <textarea
                      rows={3}
                      value={postDraft.introduction}
                      onChange={(e) => setPostDraft({ ...postDraft, introduction: e.target.value })}
                      className="bg-[#09090D] border border-white/10 rounded-xl px-3.5 py-2 text-xs text-white focus:outline-none focus:border-[#E50935]"
                    />
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="flex flex-col gap-1.5">
                      <label className="text-[11px] font-bold text-[#B8B4BC] uppercase">Movie Information</label>
                      <textarea
                        rows={4}
                        value={postDraft.movieInfo}
                        onChange={(e) => setPostDraft({ ...postDraft, movieInfo: e.target.value })}
                        className="bg-[#09090D] border border-white/10 rounded-xl px-3.5 py-2 text-xs text-white focus:outline-none focus:border-[#E50935]"
                      />
                    </div>
                    <div className="flex flex-col gap-1.5">
                      <label className="text-[11px] font-bold text-[#B8B4BC] uppercase">Story Overview</label>
                      <textarea
                        rows={4}
                        value={postDraft.storyOverview}
                        onChange={(e) => setPostDraft({ ...postDraft, storyOverview: e.target.value })}
                        className="bg-[#09090D] border border-white/10 rounded-xl px-3.5 py-2 text-xs text-white focus:outline-none focus:border-[#E50935]"
                      />
                    </div>
                  </div>

                  <div className="flex flex-col gap-1.5">
                    <label className="text-[11px] font-bold text-[#B8B4BC] uppercase">Cast &amp; Production Info</label>
                    <textarea
                      rows={3}
                      value={postDraft.castAndProduction}
                      onChange={(e) => setPostDraft({ ...postDraft, castAndProduction: e.target.value })}
                      className="bg-[#09090D] border border-white/10 rounded-xl px-3.5 py-2 text-xs text-white focus:outline-none focus:border-[#E50935]"
                    />
                  </div>

                  <div className="flex flex-col gap-1.5">
                    <label className="text-[11px] font-bold text-[#B8B4BC] uppercase">
                      Interesting Facts (one per line)
                    </label>
                    <textarea
                      rows={4}
                      value={postDraft.interestingFacts.join('\n')}
                      onChange={(e) =>
                        setPostDraft({
                          ...postDraft,
                          interestingFacts: e.target.value
                            .split('\n')
                            .map((line) => line.trim())
                            .filter(Boolean)
                        })
                      }
                      className="bg-[#09090D] border border-white/10 rounded-xl px-3.5 py-2 text-xs text-white focus:outline-none focus:border-[#E50935]"
                    />
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="flex flex-col gap-1.5">
                      <label className="text-[11px] font-bold text-[#B8B4BC] uppercase">Conclusion</label>
                      <textarea
                        rows={3}
                        value={postDraft.conclusion}
                        onChange={(e) => setPostDraft({ ...postDraft, conclusion: e.target.value })}
                        className="bg-[#09090D] border border-white/10 rounded-xl px-3.5 py-2 text-xs text-white focus:outline-none focus:border-[#E50935]"
                      />
                    </div>
                    <div className="flex flex-col gap-1.5">
                      <label className="text-[11px] font-bold text-[#B8B4BC] uppercase">SEO Description</label>
                      <textarea
                        rows={3}
                        value={postDraft.seoDescription}
                        onChange={(e) => setPostDraft({ ...postDraft, seoDescription: e.target.value })}
                        className="bg-[#09090D] border border-white/10 rounded-xl px-3.5 py-2 text-xs text-white focus:outline-none focus:border-[#E50935]"
                      />
                    </div>
                  </div>
                </div>
              ) : (
                <article className="p-6 rounded-2xl bg-[#09090D] border border-white/10 flex flex-col gap-4 text-sm text-slate-200 leading-relaxed">
                  <h1 className="text-2xl font-extrabold text-white">{postDraft.seoTitle}</h1>
                  <p className="text-xs text-pink-300">{postDraft.seoDescription}</p>
                  <p>{postDraft.introduction}</p>
                  <h3 className="text-base font-bold text-white pt-2">Movie Information</h3>
                  <p>{postDraft.movieInfo}</p>
                  <h3 className="text-base font-bold text-white pt-2">Story Overview</h3>
                  <p>{postDraft.storyOverview}</p>
                  <h3 className="text-base font-bold text-white pt-2">Cast &amp; Production</h3>
                  <p>{postDraft.castAndProduction}</p>
                  {postDraft.interestingFacts.length > 0 && (
                    <>
                      <h3 className="text-base font-bold text-white pt-2">Interesting Facts</h3>
                      <ul className="list-disc pl-5 flex flex-col gap-1">
                        {postDraft.interestingFacts.map((fact, idx) => (
                          <li key={idx}>{fact}</li>
                        ))}
                      </ul>
                    </>
                  )}
                  <h3 className="text-base font-bold text-white pt-2">Conclusion</h3>
                  <p>{postDraft.conclusion}</p>
                </article>
              )}

              {postDraft.sources.length > 0 && (
                <div className="flex flex-col gap-2 pt-2 border-t border-white/10">
                  <div className="text-[11px] font-bold text-[#B8B4BC] uppercase">Web Sources</div>
                  <div className="flex flex-wrap gap-2">
                    {postDraft.sources.map((src) => (
                      <a
                        key={src.url}
                        href={src.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="px-2.5 py-1 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-[11px] text-slate-200 flex items-center gap-1.5"
                      >
                        <ExternalLink className="w-3 h-3 text-pink-400" />
                        <span className="truncate max-w-[220px]">{src.title}</span>
                      </a>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Saved Drafts List */}
          <div className="p-6 rounded-3xl bg-[#141017] border border-white/10 flex flex-col gap-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-white">Saved Research Drafts ({savedDrafts.length})</h3>
            </div>
            {savedDrafts.length === 0 ? (
              <p className="text-xs text-[#B8B4BC]">
                No saved drafts yet. Generate a research post above and click Save as Draft.
              </p>
            ) : (
              <div className="divide-y divide-white/5">
                {savedDrafts.map((d) => (
                  <div key={d.id} className="py-3 flex items-center justify-between gap-4">
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-white truncate">{d.seoTitle}</div>
                      <div className="text-[11px] text-[#B8B4BC] truncate">
                        Topic: {d.topic} · Updated {new Date(d.updatedAt).toLocaleDateString()}
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingDraftId(d.id);
                          setPostDraft({
                            topic: d.topic,
                            seoTitle: d.seoTitle,
                            seoDescription: d.seoDescription,
                            introduction: d.introduction,
                            movieInfo: d.movieInfo,
                            storyOverview: d.storyOverview,
                            castAndProduction: d.castAndProduction,
                            interestingFacts: d.interestingFacts || [],
                            conclusion: d.conclusion,
                            keywords: d.keywords || [],
                            sources: d.sources || [],
                            unavailableNotes: []
                          });
                          setPostMode('edit');
                        }}
                        className="px-3 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 text-xs text-white font-semibold"
                      >
                        Load
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleDeleteDraft(d.id)}
                        className="p-1.5 rounded-lg bg-white/5 hover:bg-red-600/20 text-slate-300 hover:text-red-400"
                        title="Delete draft"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Preview Modal for Generated Movie Details */}
      {previewDetailsOpen && generatedDetails && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="max-w-lg w-full rounded-3xl bg-[#141017] border border-white/15 p-6 flex flex-col gap-4 shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-extrabold text-white">Catalog Card Preview</h3>
              <button
                type="button"
                onClick={() => setPreviewDetailsOpen(false)}
                className="p-1.5 rounded-lg bg-white/5 hover:bg-white/10 text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-4 rounded-2xl bg-[#09090D] border border-white/10 flex gap-4">
              <div className="w-24 aspect-[2/3] rounded-xl bg-white/5 border border-white/10 overflow-hidden shrink-0 flex items-center justify-center">
                {uploadedPosterUrl ? (
                  <img src={uploadedPosterUrl} alt={generatedDetails.title} className="w-full h-full object-cover" />
                ) : (
                  <Film className="w-6 h-6 text-[#B8B4BC]" />
                )}
              </div>
              <div className="flex flex-col gap-1.5 min-w-0">
                <div className="text-base font-extrabold text-white">{generatedDetails.title}</div>
                <div className="text-[11px] text-pink-300 font-semibold">
                  {generatedDetails.releaseYear || 'Year N/A'} · {generatedDetails.language || 'Language N/A'} ·{' '}
                  {generatedDetails.runtime || 'Runtime N/A'}
                </div>
                <div className="text-xs text-slate-300 line-clamp-4">{generatedDetails.overview}</div>
              </div>
            </div>
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setPreviewDetailsOpen(false)}
                className="px-4 py-2 rounded-xl bg-white/5 text-xs text-white font-semibold"
              >
                Close
              </button>
              <button
                type="button"
                onClick={() => {
                  setPreviewDetailsOpen(false);
                  handleApplyDetailsToForm();
                }}
                className="px-4 py-2 rounded-xl cine-btn-primary text-xs text-white font-bold"
              >
                Apply to Form
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
