import React, { useEffect, useMemo, useState } from 'react';
import {
  TrendingUp,
  Search,
  CheckCircle2,
  AlertTriangle,
  ExternalLink,
  FileText,
  Sparkles,
  Copy,
  Check,
  Trash2,
  Edit3
} from 'lucide-react';
import { MovieItem } from '../../types/movie';
import { getMovieCanonicalPath } from '../../data/seoKeywords';
import { computeRouteSeoMeta } from '../../services/seoService';
import {
  ResearchPostDraft,
  deleteResearchPostDraft,
  listResearchPostDrafts,
  saveResearchPostDraft
} from '../../services/aiAssistantClient';

interface AdminSeoGrowthProps {
  movies: MovieItem[];
  onEditContent: (movie: MovieItem) => void;
  onOpenAiResearchPost: () => void;
}

export const AdminSeoGrowth: React.FC<AdminSeoGrowthProps> = ({
  movies,
  onEditContent,
  onOpenAiResearchPost
}) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [onlyNeedsWork, setOnlyNeedsWork] = useState(false);
  const [drafts, setDrafts] = useState<ResearchPostDraft[]>([]);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const loadDrafts = async () => {
    try {
      const list = await listResearchPostDrafts();
      setDrafts(list);
    } catch {
      // Ignore if empty
    }
  };

  useEffect(() => {
    void loadDrafts();
  }, []);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 3000);
  };

  const seoAuditRows = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return movies
      .map((m) => {
        const meta = computeRouteSeoMeta({ kind: 'movie', slugOrId: m.id }, movies, {
          activeDetailMovie: m
        });
        const issues: string[] = [];
        if (!m.posterUrl) issues.push('Missing poster');
        if (!m.synopsis || m.synopsis.trim().length < 40) issues.push('Short or empty synopsis');
        if (!m.genres || m.genres.length === 0) issues.push('Missing genres');
        if (!m.director) issues.push('Missing director');
        return {
          movie: m,
          canonicalPath: getMovieCanonicalPath(m),
          seoTitle: m.seoTitle || meta.title,
          seoDescription: m.seoDescription || meta.description,
          issues
        };
      })
      .filter((row) => {
        if (onlyNeedsWork && row.issues.length === 0) return false;
        if (!q) return true;
        return (
          row.movie.title.toLowerCase().includes(q) ||
          row.seoTitle.toLowerCase().includes(q) ||
          row.canonicalPath.toLowerCase().includes(q)
        );
      });
  }, [movies, searchTerm, onlyNeedsWork]);

  const healthyCount = useMemo(
    () => seoAuditRows.filter((r) => r.issues.length === 0).length,
    [seoAuditRows]
  );

  const handleCopy = (key: string, text: string) => {
    navigator.clipboard.writeText(text);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 2000);
  };

  const handleToggleDraftStatus = async (draft: ResearchPostDraft) => {
    const nextStatus: ResearchPostDraft['status'] =
      draft.status === 'draft' ? 'ready' : draft.status === 'ready' ? 'archived' : 'draft';
    await saveResearchPostDraft({ ...draft, status: nextStatus });
    await loadDrafts();
    showToast(`Updated "${draft.seoTitle}" status to ${nextStatus.toUpperCase()}.`);
  };

  const handleDeleteDraft = async (id: string) => {
    await deleteResearchPostDraft(id);
    await loadDrafts();
    showToast('Removed research post draft.');
  };

  return (
    <div className="flex flex-col gap-6">
      {toast && (
        <div className="fixed top-20 right-6 z-50 p-4 rounded-2xl bg-emerald-600 text-white font-bold text-xs shadow-2xl flex items-center gap-2">
          <Check className="w-4 h-4" />
          <span>{toast}</span>
        </div>
      )}

      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-extrabold text-white tracking-tight flex items-center gap-2.5">
            <TrendingUp className="w-6 h-6 text-[#E50935]" />
            <span>SEO &amp; Website Growth</span>
          </h2>
          <p className="text-xs text-[#B8B4BC] mt-1">
            Audit title metadata, manage XML sitemap &amp; structured data routes, and review research post drafts.
          </p>
        </div>

        <button
          type="button"
          onClick={onOpenAiResearchPost}
          className="px-4 py-2.5 rounded-xl cine-btn-primary text-white font-bold text-xs flex items-center gap-2 self-start sm:self-auto"
        >
          <Sparkles className="w-4 h-4" />
          <span>Create Research Post (AI)</span>
        </button>
      </div>

      {/* SEO Overview Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="p-5 rounded-2xl bg-[#141017] border border-white/10 flex flex-col gap-2">
          <span className="text-[11px] font-bold text-[#B8B4BC] uppercase">Catalog SEO Coverage</span>
          <div className="text-2xl font-extrabold text-white font-mono">
            {healthyCount} / {seoAuditRows.length}
          </div>
          <span className="text-[11px] text-emerald-400">
            Titles with complete poster, synopsis, genres, and director
          </span>
        </div>

        <div className="p-5 rounded-2xl bg-[#141017] border border-white/10 flex flex-col gap-2">
          <span className="text-[11px] font-bold text-[#B8B4BC] uppercase">Live Sitemap &amp; Robots</span>
          <div className="flex items-center gap-2 pt-1 flex-wrap">
            <a
              href="/sitemap.xml"
              target="_blank"
              rel="noopener noreferrer"
              className="px-3 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 text-xs text-white font-mono flex items-center gap-1.5 border border-white/10"
            >
              <span>/sitemap.xml</span>
              <ExternalLink className="w-3 h-3 text-pink-400" />
            </a>
            <a
              href="/robots.txt"
              target="_blank"
              rel="noopener noreferrer"
              className="px-3 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 text-xs text-white font-mono flex items-center gap-1.5 border border-white/10"
            >
              <span>/robots.txt</span>
              <ExternalLink className="w-3 h-3 text-pink-400" />
            </a>
          </div>
          <span className="text-[11px] text-[#B8B4BC]">Dynamically generated from published Firestore titles</span>
        </div>

        <div className="p-5 rounded-2xl bg-[#141017] border border-white/10 flex flex-col gap-2">
          <span className="text-[11px] font-bold text-[#B8B4BC] uppercase">Research Post Drafts</span>
          <div className="text-2xl font-extrabold text-white font-mono">{drafts.length}</div>
          <span className="text-[11px] text-[#B8B4BC]">Grounded SEO guides saved in Firestore</span>
        </div>
      </div>

      {/* Metadata Audit Table */}
      <div className="p-6 rounded-3xl bg-[#141017] border border-white/10 flex flex-col gap-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <h3 className="text-base font-bold text-white">Catalog Metadata &amp; Optimization Audit</h3>
          <div className="flex items-center gap-3 flex-wrap">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-[#B8B4BC] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Filter titles or slugs..."
                className="bg-[#09090D] border border-white/10 rounded-xl pl-8 pr-3 py-1.5 text-xs text-white focus:outline-none focus:border-[#E50935]"
              />
            </div>
            <button
              type="button"
              onClick={() => setOnlyNeedsWork((p) => !p)}
              className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition-colors ${
                onlyNeedsWork
                  ? 'bg-amber-500/20 border-amber-500/40 text-amber-200'
                  : 'bg-white/5 border-white/10 text-[#B8B4BC] hover:text-white'
              }`}
            >
              Needs Attention Only
            </button>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="text-[#B8B4BC] uppercase tracking-wider border-b border-white/10 text-[10px]">
              <tr>
                <th className="pb-3 pr-4">Title &amp; Canonical Path</th>
                <th className="pb-3 pr-4">SEO Title Preview</th>
                <th className="pb-3 pr-4">Audit</th>
                <th className="pb-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5">
              {seoAuditRows.slice(0, 25).map(({ movie, canonicalPath, seoTitle, issues }) => (
                <tr key={movie.id} className="hover:bg-white/5">
                  <td className="py-3 pr-4">
                    <div className="font-bold text-white">{movie.title}</div>
                    <div className="text-[10px] font-mono text-[#B8B4BC]">{canonicalPath}</div>
                  </td>
                  <td className="py-3 pr-4 text-slate-300 max-w-[320px] truncate">{seoTitle}</td>
                  <td className="py-3 pr-4">
                    {issues.length === 0 ? (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-300 text-[10px] font-semibold">
                        <CheckCircle2 className="w-3 h-3" />
                        <span>Optimized</span>
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-300 text-[10px] font-semibold">
                        <AlertTriangle className="w-3 h-3" />
                        <span>{issues.join(', ')}</span>
                      </span>
                    )}
                  </td>
                  <td className="py-3 text-right">
                    <button
                      type="button"
                      onClick={() => onEditContent(movie)}
                      className="px-3 py-1 rounded-lg bg-white/5 hover:bg-[#E50935] text-white text-[11px] font-semibold inline-flex items-center gap-1 transition-colors"
                    >
                      <Edit3 className="w-3 h-3" />
                      <span>Edit</span>
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Saved Research Post Drafts */}
      <div className="p-6 rounded-3xl bg-[#141017] border border-white/10 flex flex-col gap-4">
        <div className="flex items-center justify-between">
          <h3 className="text-base font-bold text-white flex items-center gap-2">
            <FileText className="w-4 h-4 text-pink-400" />
            <span>Research Posts &amp; Editorial Drafts</span>
          </h3>
        </div>

        {drafts.length === 0 ? (
          <p className="text-xs text-[#B8B4BC]">
            No research drafts saved yet. Use AI Movie Assistant → Create Research Post to generate and save SEO articles.
          </p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {drafts.map((d) => (
              <div
                key={d.id}
                className="p-4 rounded-2xl bg-[#09090D] border border-white/10 flex flex-col gap-3"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h4 className="text-xs font-bold text-white truncate">{d.seoTitle}</h4>
                    <p className="text-[11px] text-[#B8B4BC] line-clamp-2 mt-1">{d.seoDescription}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleToggleDraftStatus(d)}
                    className="px-2 py-0.5 rounded-full bg-white/10 hover:bg-white/15 text-[10px] font-bold uppercase text-pink-200 shrink-0"
                    title="Click to cycle status"
                  >
                    {d.status}
                  </button>
                </div>

                <div className="flex items-center justify-between pt-2 border-t border-white/5 text-[11px]">
                  <span className="text-[#B8B4BC]">Topic: {d.topic}</span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        handleCopy(
                          d.id,
                          `# ${d.seoTitle}\n\n${d.introduction}\n\n${d.movieInfo}\n\n${d.storyOverview}\n\n${d.castAndProduction}\n\n${d.conclusion}`
                        )
                      }
                      className="px-2.5 py-1 rounded-lg bg-white/5 hover:bg-white/10 text-slate-200 flex items-center gap-1"
                    >
                      {copiedKey === d.id ? (
                        <Check className="w-3 h-3 text-emerald-400" />
                      ) : (
                        <Copy className="w-3 h-3" />
                      )}
                      <span>{copiedKey === d.id ? 'Copied' : 'Copy'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleDeleteDraft(d.id)}
                      className="p-1.5 rounded-lg bg-white/5 hover:bg-red-600/20 text-slate-300 hover:text-red-400"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
