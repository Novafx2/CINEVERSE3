import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Image as ImageIcon,
  Plus,
  Edit3,
  Trash2,
  Check,
  AlertCircle,
  Play,
  Info,
  Save,
  Eye,
  EyeOff,
  Globe,
  Link2,
  ArrowUp,
  ArrowDown,
  RefreshCw,
  Search,
  ChevronDown,
  Bookmark,
  Star,
  Loader2,
  X
} from 'lucide-react';
import { MovieItem } from '../../types/movie';
import {
  HERO_BANNER_LANGUAGES,
  HeroBannerMigrationState,
  HeroBannerRecord,
  parseGenreText,
  resolveLanguageLabel,
  sanitizeHeroRuntimeText
} from '../../types/heroBanner';
import { ImageUploadField, ImageUploadState } from './ImageUploadField';
import {
  ArtworkMood,
  analyzeImageArtworkMood,
  detectHeroTheme
} from '../../utils/heroTheme';
import { getOptimizedImageUrl } from '../../utils/seoImage';
import { logAdminActivity } from '../../services/aiAssistantClient';
import {
  autoImportExistingHeroBanners,
  generateUniqueHeroBannerId,
  removeHeroBanner,
  reorderHeroBanners,
  saveHeroBanner,
  subscribeHeroBannerMigrationState,
  subscribeHeroBanners
} from '../../services/heroBannerService';
import { useAuth } from '../../context/AuthContext';
import { WebFontFormat } from '../../utils/heroFonts';

interface AdminHeroBannersProps {
  movies: MovieItem[];
  moviesLoading?: boolean;
  onSaveMovie?: (movie: MovieItem) => Promise<boolean>;
  onRefreshMovies?: () => Promise<void> | void;
}

interface BannerDraftState {
  id: string;
  isNew: boolean;
  isReplaceMode: boolean;
  heroBannerUrl: string;
  heroBannerPublicId?: string;
  posterUrl?: string;
  backdropUrl?: string;
  title: string;
  language: string;
  description: string;
  releaseYear: string;
  imdbRating: string;
  ageRating: string;
  runtimeDisplay?: string;
  genreText: string;
  watchUrl: string;
  moreInfoUrl: string;
  linkedMovieId: string;
  sourceMovieId?: string;
  contentType?: 'movie' | 'tv';
  fontId?: string;
  fontFamily?: string;
  fontLabel?: string;
  customFontUrl?: string;
  customFontFormat?: WebFontFormat;
  status: 'published' | 'draft';
  order: number;
  createdAt: string;
}

const LOCKED_HERO_FONT_FAMILY = "'Montserrat', 'Plus Jakarta Sans', 'Inter', system-ui, sans-serif";
const LOCKED_HERO_FONT_WEIGHT = 800;
const LOCKED_HERO_LETTER_SPACING = '-0.015em';

function createEmptyDraft(nextOrder = 0): BannerDraftState {
  return {
    id: generateUniqueHeroBannerId(),
    isNew: true,
    isReplaceMode: false,
    heroBannerUrl: '',
    heroBannerPublicId: undefined,
    posterUrl: undefined,
    backdropUrl: undefined,
    title: '',
    language: '',
    description: '',
    releaseYear: '',
    imdbRating: '',
    ageRating: '',
    runtimeDisplay: undefined,
    genreText: '',
    watchUrl: '',
    moreInfoUrl: '',
    linkedMovieId: '',
    sourceMovieId: undefined,
    contentType: 'movie',
    fontId: 'default',
    status: 'published',
    order: nextOrder,
    createdAt: ''
  };
}

interface SearchableLanguageSelectProps {
  id?: string;
  value: string;
  onChange: (lang: string) => void;
  hasError?: boolean;
}

const SearchableLanguageSelect: React.FC<SearchableLanguageSelectProps> = ({
  id,
  value,
  onChange,
  hasError
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const containerRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!isOpen) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleEscape);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleEscape);
    };
  }, [isOpen]);

  useEffect(() => {
    if (isOpen) {
      window.setTimeout(() => searchInputRef.current?.focus(), 20);
    } else {
      setSearchTerm('');
    }
  }, [isOpen]);

  const filteredLanguages = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    if (!q) return [...HERO_BANNER_LANGUAGES];
    return HERO_BANNER_LANGUAGES.filter((lang) => lang.toLowerCase().includes(q));
  }, [searchTerm]);

  const trimmedSearch = searchTerm.trim();
  const hasExactMatch = HERO_BANNER_LANGUAGES.some(
    (lang) => lang.toLowerCase() === trimmedSearch.toLowerCase()
  );

  const handleSelect = (lang: string) => {
    onChange(lang);
    setIsOpen(false);
    setSearchTerm('');
  };

  return (
    <div ref={containerRef} className="relative">
      <button
        id={id}
        type="button"
        aria-haspopup="listbox"
        aria-expanded={isOpen}
        onClick={() => setIsOpen((prev) => !prev)}
        className={`w-full bg-[#09090D] border rounded-xl px-4 py-3 text-sm text-left flex items-center justify-between gap-2 transition-colors focus:outline-none ${
          hasError
            ? 'border-red-500/70 focus:border-red-500'
            : isOpen
              ? 'border-[#E50935]'
              : 'border-white/15 hover:border-white/30'
        }`}
      >
        <span className={value ? 'text-white font-medium' : 'text-[#B8B4BC]/60'}>
          {value || 'Select language (e.g. Hindi, Urdu, English, Korean)...'}
        </span>
        <ChevronDown
          className={`w-4 h-4 text-[#B8B4BC] shrink-0 transition-transform duration-150 ${
            isOpen ? 'rotate-180 text-white' : ''
          }`}
        />
      </button>

      {isOpen && (
        <div
          role="listbox"
          className="absolute z-40 left-0 right-0 mt-1.5 rounded-2xl bg-[#120F18] border border-white/15 shadow-2xl overflow-hidden"
        >
          <div className="p-2.5 border-b border-white/10 bg-[#0B0910] flex items-center gap-2">
            <Search className="w-3.5 h-3.5 text-[#B8B4BC] shrink-0" />
            <input
              ref={searchInputRef}
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Search or type custom language..."
              className="w-full bg-transparent text-xs text-white placeholder-[#B8B4BC]/55 focus:outline-none"
            />
            {searchTerm && (
              <button
                type="button"
                onClick={() => setSearchTerm('')}
                className="p-0.5 text-[#B8B4BC] hover:text-white"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <div className="max-h-56 overflow-y-auto py-1">
            {filteredLanguages.map((lang) => {
              const selected = value.toLowerCase() === lang.toLowerCase();
              return (
                <button
                  key={lang}
                  type="button"
                  role="option"
                  aria-selected={selected}
                  onClick={() => handleSelect(lang)}
                  className={`w-full px-3.5 py-2 text-xs text-left flex items-center justify-between transition-colors ${
                    selected
                      ? 'bg-[#E50935]/20 text-white font-bold'
                      : 'text-[#D6D2DC] hover:bg-white/10 hover:text-white'
                  }`}
                >
                  <span>{lang}</span>
                  {selected && <Check className="w-3.5 h-3.5 text-[#E50935]" />}
                </button>
              );
            })}

            {trimmedSearch && !hasExactMatch && (
              <button
                type="button"
                onClick={() => handleSelect(trimmedSearch)}
                className="w-full px-3.5 py-2.5 text-xs text-left text-emerald-300 hover:bg-emerald-500/15 border-t border-white/10 flex items-center justify-between gap-2 font-semibold"
              >
                <span>Use &ldquo;{trimmedSearch}&rdquo;</span>
                <Plus className="w-3.5 h-3.5 shrink-0" />
              </button>
            )}

            {filteredLanguages.length === 0 && !trimmedSearch && (
              <div className="px-3.5 py-3 text-xs text-[#B8B4BC] text-center">
                No languages found.
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

export const AdminHeroBanners: React.FC<AdminHeroBannersProps> = ({
  movies,
  moviesLoading = false
}) => {
  const { user, isAdmin } = useAuth();
  const [banners, setBanners] = useState<HeroBannerRecord[]>([]);
  const [loadingBanners, setLoadingBanners] = useState(true);
  const [migrationState, setMigrationState] = useState<HeroBannerMigrationState | null>(null);
  const [migrationLoaded, setMigrationLoaded] = useState(false);
  const [isAutoImporting, setIsAutoImporting] = useState(false);
  const importAttemptedRef = useRef(false);

  const [isFormOpen, setIsFormOpen] = useState(false);
  const [draft, setDraft] = useState<BannerDraftState>(() => createEmptyDraft(0));
  const [uploadState, setUploadState] = useState<ImageUploadState>({ uploading: false, error: null });
  const [fieldErrors, setFieldErrors] = useState<{
    bannerImage?: string;
    title?: string;
    language?: string;
  }>({});
  const [isSaving, setIsSaving] = useState(false);
  const [isReordering, setIsReordering] = useState(false);
  const [deletingBanner, setDeletingBanner] = useState<HeroBannerRecord | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [previewMood, setPreviewMood] = useState<ArtworkMood | null>(null);

  const formContainerRef = useRef<HTMLDivElement>(null);
  const imageUploadRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setLoadingBanners(true);
    const unsub = subscribeHeroBanners(
      true,
      (items) => {
        setBanners(items);
        setLoadingBanners(false);
      },
      (err) => {
        setLoadingBanners(false);
        setFeedback({
          type: 'error',
          text: err.message || 'Unable to sync Hero Banners.'
        });
      }
    );
    return () => unsub();
  }, []);

  useEffect(() => {
    const unsub = subscribeHeroBannerMigrationState(
      (state) => {
        setMigrationState(state);
        setMigrationLoaded(true);
      },
      () => {
        setMigrationLoaded(true);
      }
    );
    return () => unsub();
  }, []);

  // Automatically import existing website Hero Banners into management once
  useEffect(() => {
    if (
      !isAdmin ||
      !user ||
      importAttemptedRef.current ||
      loadingBanners ||
      !migrationLoaded ||
      moviesLoading ||
      movies.length === 0
    ) {
      return;
    }

    if (migrationState?.managed) {
      importAttemptedRef.current = true;
      return;
    }

    importAttemptedRef.current = true;
    setIsAutoImporting(true);
    void autoImportExistingHeroBanners(movies, banners, migrationState)
      .then((importedCount) => {
        if (importedCount > 0) {
          setFeedback({
            type: 'success',
            text: `Automatically imported ${importedCount} existing website Hero ${
              importedCount === 1 ? 'Banner' : 'Banners'
            } into management.`
          });
        }
      })
      .catch((err) => {
        importAttemptedRef.current = false;
        setFeedback({
          type: 'error',
          text: err?.message || 'Unable to auto-import existing Hero Banners.'
        });
      })
      .finally(() => {
        setIsAutoImporting(false);
      });
  }, [isAdmin, user, loadingBanners, migrationLoaded, moviesLoading, movies, banners, migrationState]);

  useEffect(() => {
    const rawUrl = draft.heroBannerUrl.trim();
    if (!rawUrl) {
      setPreviewMood(null);
      return;
    }
    let cancelled = false;
    const optimized = getOptimizedImageUrl(rawUrl, 900);
    void analyzeImageArtworkMood(optimized).then((mood) => {
      if (!cancelled) {
        setPreviewMood(mood);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [draft.heroBannerUrl]);

  const parsedGenres = useMemo(() => parseGenreText(draft.genreText), [draft.genreText]);

  const previewTheme = useMemo(() => {
    if (!draft.title.trim() && parsedGenres.length === 0 && !previewMood) {
      return detectHeroTheme(null);
    }
    return detectHeroTheme(
      {
        id: draft.id,
        title: draft.title.trim() || 'Banner Preview',
        type: draft.contentType || 'movie',
        genres: parsedGenres,
        releaseYear: Number(draft.releaseYear) || 0,
        rating: draft.ageRating.trim(),
        imdbRating: Number(draft.imdbRating) || 0,
        matchScore: 0,
        duration: '',
        synopsis: draft.description,
        posterUrl: draft.posterUrl || '',
        backdropUrl: draft.backdropUrl || '',
        heroBannerUrl: draft.heroBannerUrl,
        cast: [],
        director: '',
        reviews: []
      },
      previewMood
    );
  }, [
    draft.id,
    draft.title,
    draft.contentType,
    draft.releaseYear,
    draft.ageRating,
    draft.imdbRating,
    draft.description,
    draft.posterUrl,
    draft.backdropUrl,
    draft.heroBannerUrl,
    parsedGenres,
    previewMood
  ]);

  const catalogOptions = useMemo(
    () =>
      [...movies]
        .filter((m) => m.status !== 'archived' && m.title)
        .sort((a, b) => a.title.localeCompare(b.title)),
    [movies]
  );

  const resolveLinkedMovie = (banner: HeroBannerRecord): MovieItem | undefined => {
    if (banner.linkedMovieId) {
      const byId = movies.find((m) => m.id === banner.linkedMovieId);
      if (byId) return byId;
    }
    if (banner.sourceMovieId) {
      const bySource = movies.find((m) => m.id === banner.sourceMovieId);
      if (bySource) return bySource;
    }
    return movies.find((m) => m.title.trim().toLowerCase() === banner.title.trim().toLowerCase());
  };

  const buildDraftFromBanner = (banner: HeroBannerRecord, replaceMode: boolean): BannerDraftState => {
    const linked = resolveLinkedMovie(banner);
    const resolvedLanguage =
      banner.language || resolveLanguageLabel(linked?.language, linked?.originalLanguage);
    const resolvedDescription =
      banner.description !== undefined
        ? banner.description
        : (linked?.synopsis || linked?.tagline || '').trim();
    const resolvedYear = banner.releaseYear ?? (linked?.releaseYear || undefined);
    const resolvedImdb =
      banner.imdbRating ??
      (typeof linked?.imdbRating === 'number' && linked.imdbRating > 0 ? linked.imdbRating : undefined);
    const resolvedAgeRating = banner.ageRating ?? (linked?.rating?.trim() || undefined);
    const resolvedRuntime =
      banner.runtimeDisplay ?? sanitizeHeroRuntimeText(linked?.runtime, linked?.duration);

    return {
      id: banner.id,
      isNew: false,
      isReplaceMode: replaceMode,
      heroBannerUrl: banner.heroBannerUrl,
      heroBannerPublicId: banner.heroBannerPublicId,
      posterUrl: banner.posterUrl || linked?.posterUrl,
      backdropUrl: banner.backdropUrl || linked?.backdropUrl,
      title: banner.title,
      language: resolvedLanguage,
      description: resolvedDescription,
      releaseYear: resolvedYear ? String(resolvedYear) : '',
      imdbRating: resolvedImdb ? String(resolvedImdb) : '',
      ageRating: resolvedAgeRating || '',
      runtimeDisplay: resolvedRuntime || undefined,
      genreText: banner.genreText || banner.genres.join(', '),
      watchUrl: banner.watchUrl || '',
      moreInfoUrl: banner.moreInfoUrl || '',
      linkedMovieId: banner.linkedMovieId || linked?.id || '',
      sourceMovieId: banner.sourceMovieId,
      contentType: banner.contentType || linked?.type || 'movie',
      fontId: banner.fontId,
      fontFamily: banner.fontFamily,
      fontLabel: banner.fontLabel,
      customFontUrl: banner.customFontUrl,
      customFontFormat: banner.customFontFormat,
      status: banner.status,
      order: banner.order,
      createdAt: banner.createdAt
    };
  };

  const handleStartNew = () => {
    const nextOrder =
      banners.length > 0 ? Math.max(...banners.map((b) => b.order)) + 1 : 0;
    setDraft(createEmptyDraft(nextOrder));
    setFieldErrors({});
    setFeedback(null);
    setUploadState({ uploading: false, error: null });
    setIsFormOpen(true);
    window.setTimeout(() => {
      formContainerRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 30);
  };

  const handleEditBanner = (banner: HeroBannerRecord) => {
    setDraft(buildDraftFromBanner(banner, false));
    setFieldErrors({});
    setFeedback(null);
    setUploadState({ uploading: false, error: null });
    setIsFormOpen(true);
    window.setTimeout(() => {
      formContainerRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 30);
  };

  const handleReplaceBanner = (banner: HeroBannerRecord) => {
    setDraft(buildDraftFromBanner(banner, true));
    setFieldErrors({});
    setFeedback(null);
    setUploadState({ uploading: false, error: null });
    setIsFormOpen(true);
    window.setTimeout(() => {
      imageUploadRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }, 50);
  };

  const handleLinkCatalogChange = (selectedId: string) => {
    const match = movies.find((m) => m.id === selectedId);
    setDraft((prev) => {
      if (!match) {
        return { ...prev, linkedMovieId: '' };
      }
      const nextLanguage =
        prev.language.trim() ||
        resolveLanguageLabel(match.language, match.originalLanguage);
      const nextGenres = prev.genreText.trim() || (match.genres || []).join(', ');
      const nextDescription =
        prev.description.trim() || (match.synopsis || match.tagline || '').trim();
      const nextYear = prev.releaseYear.trim() || (match.releaseYear ? String(match.releaseYear) : '');
      const nextRating =
        prev.imdbRating.trim() ||
        (typeof match.imdbRating === 'number' && match.imdbRating > 0 ? String(match.imdbRating) : '');
      const nextAgeRating = prev.ageRating.trim() || (match.rating || '').trim();
      const nextTitle = prev.title.trim() || match.title;
      const nextArtwork =
        prev.heroBannerUrl.trim() ||
        (match.heroBannerUrl || match.backdropUrl || match.posterUrl || '').trim();

      return {
        ...prev,
        linkedMovieId: selectedId,
        title: nextTitle,
        language: nextLanguage,
        genreText: nextGenres,
        description: nextDescription,
        releaseYear: nextYear,
        imdbRating: nextRating,
        ageRating: nextAgeRating,
        heroBannerUrl: nextArtwork,
        posterUrl: prev.posterUrl || match.posterUrl,
        backdropUrl: prev.backdropUrl || match.backdropUrl,
        contentType: match.type || prev.contentType
      };
    });
  };

  const handleSave = async (targetStatus: 'published' | 'draft') => {
    if (isSaving) return;

    if (uploadState.uploading) {
      setFeedback({
        type: 'error',
        text: 'Please wait for the banner image upload to finish before saving.'
      });
      return;
    }

    if (uploadState.error) {
      setFeedback({
        type: 'error',
        text: 'Banner image upload failed. Click Retry Upload, Keep Previous Image, or Remove before saving.'
      });
      return;
    }

    const errors: { bannerImage?: string; title?: string; language?: string } = {};
    if (!draft.heroBannerUrl.trim()) {
      errors.bannerImage = 'Please upload a Poster / Hero Banner image.';
    }
    if (!draft.title.trim()) {
      errors.title = 'Please enter the Banner / Movie Name.';
    }
    if (!draft.language.trim()) {
      errors.language = 'Please select the movie language.';
    }

    if (errors.bannerImage || errors.title || errors.language) {
      setFieldErrors(errors);
      setFeedback({
        type: 'error',
        text: 'Please complete the required fields: Banner / Movie Name, Language, and Poster / Banner Image.'
      });
      return;
    }

    const parsedYear = draft.releaseYear.trim() ? Number(draft.releaseYear.trim()) : undefined;
    const validYear =
      parsedYear !== undefined && Number.isFinite(parsedYear) && parsedYear > 1800
        ? Math.trunc(parsedYear)
        : undefined;

    const parsedScore = draft.imdbRating.trim() ? Number(draft.imdbRating.trim()) : undefined;
    const validScore =
      parsedScore !== undefined && Number.isFinite(parsedScore) && parsedScore > 0
        ? Math.min(10, Math.round(parsedScore * 10) / 10)
        : undefined;

    setFieldErrors({});
    setIsSaving(true);
    setFeedback(null);

    try {
      const saved = await saveHeroBanner(
        {
          id: draft.id,
          title: draft.title.trim(),
          language: draft.language.trim(),
          description: draft.description.trim(),
          releaseYear: validYear,
          imdbRating: validScore,
          ageRating: draft.ageRating.trim() || undefined,
          runtimeDisplay: draft.runtimeDisplay,
          genreText: draft.genreText.trim(),
          genres: parseGenreText(draft.genreText),
          heroBannerUrl: draft.heroBannerUrl.trim(),
          heroBannerPublicId: draft.heroBannerPublicId,
          posterUrl: draft.posterUrl,
          backdropUrl: draft.backdropUrl,
          watchUrl: draft.watchUrl.trim() || undefined,
          moreInfoUrl: draft.moreInfoUrl.trim() || undefined,
          linkedMovieId: draft.linkedMovieId.trim() || undefined,
          sourceMovieId: draft.sourceMovieId,
          contentType: draft.contentType,
          fontId: draft.fontId,
          fontFamily: draft.fontFamily,
          fontLabel: draft.fontLabel,
          customFontUrl: draft.customFontUrl,
          customFontFormat: draft.customFontFormat,
          status: targetStatus,
          order: draft.order,
          createdAt: draft.createdAt,
          updatedAt: new Date().toISOString()
        },
        { isNew: draft.isNew }
      );

      void logAdminActivity({
        action: draft.isNew ? 'create_hero_banner' : 'update_hero_banner',
        category: 'content',
        targetId: saved.id,
        summary: `${draft.isNew ? 'Created' : 'Replaced/Updated'} Hero Banner "${saved.title}" (${saved.language}, ${saved.status})`
      });

      setIsFormOpen(false);
      setDraft(createEmptyDraft(banners.length + 1));
      setFeedback({
        type: 'success',
        text:
          saved.status === 'published'
            ? `Hero Banner "${saved.title}" is Active and live on the CINEVERSE homepage.`
            : `Hero Banner "${saved.title}" saved as Inactive.`
      });
    } catch (err: any) {
      setFeedback({
        type: 'error',
        text: err?.message || 'Failed to save Hero Banner.'
      });
    } finally {
      setIsSaving(false);
    }
  };

  const handleToggleStatus = async (banner: HeroBannerRecord) => {
    const nextStatus: 'published' | 'draft' = banner.status === 'draft' ? 'published' : 'draft';
    const linked = resolveLinkedMovie(banner);
    const resolvedLanguage =
      banner.language || resolveLanguageLabel(linked?.language, linked?.originalLanguage) || 'English';

    try {
      const updated = await saveHeroBanner(
        {
          ...banner,
          language: resolvedLanguage,
          status: nextStatus
        },
        { isNew: false }
      );
      if (isFormOpen && draft.id === updated.id) {
        setDraft((prev) => ({ ...prev, status: updated.status }));
      }
      setFeedback({
        type: 'success',
        text: `"${banner.title}" is now ${nextStatus === 'published' ? 'Active (Live on Homepage)' : 'Inactive (Hidden)'}.`
      });
    } catch (err: any) {
      setFeedback({
        type: 'error',
        text: err?.message || 'Unable to update banner status.'
      });
    }
  };

  const handleMoveOrder = async (index: number, direction: -1 | 1) => {
    const targetIndex = index + direction;
    if (isReordering || targetIndex < 0 || targetIndex >= banners.length) return;

    const reordered = [...banners];
    const [moved] = reordered.splice(index, 1);
    reordered.splice(targetIndex, 0, moved);
    const normalized = reordered.map((item, idx) => ({ ...item, order: idx }));

    setIsReordering(true);
    setBanners(normalized);
    try {
      await reorderHeroBanners(normalized);
      if (isFormOpen) {
        const match = normalized.find((b) => b.id === draft.id);
        if (match) {
          setDraft((prev) => ({ ...prev, order: match.order }));
        }
      }
      setFeedback({
        type: 'success',
        text: `Updated display order for "${moved.title}" (position #${targetIndex + 1}).`
      });
    } catch (err: any) {
      setFeedback({
        type: 'error',
        text: err?.message || 'Unable to update banner order.'
      });
    } finally {
      setIsReordering(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deletingBanner || isDeleting) return;
    setIsDeleting(true);
    try {
      await removeHeroBanner(deletingBanner);
      void logAdminActivity({
        action: 'delete_hero_banner',
        category: 'content',
        targetId: deletingBanner.id,
        summary: `Removed Hero Banner "${deletingBanner.title}"`
      });
      if (isFormOpen && draft.id === deletingBanner.id) {
        setIsFormOpen(false);
        setDraft(createEmptyDraft(Math.max(0, banners.length - 1)));
      }
      setFeedback({
        type: 'success',
        text: `Hero Banner "${deletingBanner.title}" removed from the public Hero section.`
      });
      setDeletingBanner(null);
    } catch (err: any) {
      setFeedback({
        type: 'error',
        text: err?.message || 'Failed to remove Hero Banner.'
      });
    } finally {
      setIsDeleting(false);
    }
  };

  const activeCount = banners.filter((b) => b.status === 'published').length;
  const previewYear = Number(draft.releaseYear) > 1800 ? Math.trunc(Number(draft.releaseYear)) : 0;
  const previewScore = Number(draft.imdbRating) > 0 ? Math.min(10, Number(draft.imdbRating)) : 0;

  return (
    <div className="flex flex-col gap-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-extrabold text-white tracking-tight flex items-center gap-2.5">
            <ImageIcon className="w-6 h-6 text-[#E50935]" />
            <span>Hero Banner Management</span>
          </h2>
          <p className="text-xs text-[#B8B4BC] mt-1">
            Manage every Hero Banner shown on the homepage ({activeCount} active · {banners.length} total). Edit details, set languages, upload custom artwork, reorder slides, or add new banners with instant updates.
          </p>
        </div>

        <button
          type="button"
          onClick={handleStartNew}
          className="px-4 py-2.5 rounded-xl cine-btn-primary text-white text-xs font-bold flex items-center gap-2 self-start sm:self-auto shrink-0 shadow-lg shadow-[#E50935]/25 transition-all"
        >
          <Plus className="w-4 h-4" />
          <span>Add Hero Banner</span>
        </button>
      </div>

      {isAutoImporting && (
        <div className="p-4 rounded-2xl bg-indigo-500/15 border border-indigo-400/30 text-indigo-200 text-xs flex items-center gap-2.5">
          <Loader2 className="w-4 h-4 animate-spin shrink-0" />
          <span>Detecting and importing your existing website Hero Banners into the management list...</span>
        </div>
      )}

      {feedback && (
        <div
          role="alert"
          className={`p-4 rounded-2xl border text-xs flex items-center justify-between gap-3 ${
            feedback.type === 'success'
              ? 'bg-emerald-600/15 border-emerald-500/35 text-emerald-300'
              : 'bg-red-600/15 border-red-500/35 text-red-300'
          }`}
        >
          <div className="flex items-center gap-2">
            {feedback.type === 'success' ? (
              <Check className="w-4 h-4 shrink-0" />
            ) : (
              <AlertCircle className="w-4 h-4 shrink-0" />
            )}
            <span>{feedback.text}</span>
          </div>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="text-xs font-semibold hover:underline shrink-0"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Add / Edit / Replace Hero Banner Form + Live Preview */}
      {isFormOpen && (
        <div
          ref={formContainerRef}
          className="p-5 sm:p-6 rounded-3xl bg-[#141017] border border-white/15 shadow-2xl flex flex-col gap-6"
        >
          <div className="flex items-center justify-between gap-3 flex-wrap border-b border-white/10 pb-4">
            <div>
              <h3 className="text-base sm:text-lg font-extrabold text-white">
                {draft.isNew
                  ? 'Add New Hero Banner'
                  : draft.isReplaceMode
                    ? `Replace Hero Banner: ${draft.title || 'Untitled'}`
                    : `Edit Hero Banner: ${draft.title || 'Untitled'}`}
              </h3>
              <p className="text-[11px] text-[#B8B4BC] mt-0.5">
                All changes publish immediately to the public Hero Banner when Active.
              </p>
            </div>

            <button
              type="button"
              onClick={() => {
                setIsFormOpen(false);
                setFieldErrors({});
              }}
              className="px-3 py-1.5 rounded-xl bg-white/5 hover:bg-white/10 text-xs font-semibold text-[#B8B4BC] hover:text-white flex items-center gap-1.5 transition-colors"
            >
              <X className="w-3.5 h-3.5" />
              <span>Close</span>
            </button>
          </div>

          {/* Live 3:1 Homepage Banner Preview */}
          <div className="flex flex-col gap-2">
            <div className="flex items-center justify-between text-xs font-bold text-white">
              <span className="flex items-center gap-1.5">
                <Eye className="w-3.5 h-3.5 text-[#E50935]" />
                <span>Live Homepage Banner Preview</span>
              </span>
              <span className="text-[11px] font-normal text-[#B8B4BC]">
                {draft.status === 'published' ? 'Active (Live on Homepage)' : 'Inactive (Hidden)'}
              </span>
            </div>

            <div className="relative w-full aspect-[3/1] min-h-[200px] rounded-2xl overflow-hidden bg-[#06050B] border border-white/15 flex flex-col justify-end shadow-2xl">
              <div
                className="pointer-events-none absolute -top-10 left-8 w-56 h-56 rounded-full blur-[90px] opacity-30 transition-colors duration-500"
                style={{ backgroundColor: previewTheme.nebulaLeft }}
              />
              <div
                className="pointer-events-none absolute -top-10 right-10 w-56 h-56 rounded-full blur-[90px] opacity-30 transition-colors duration-500"
                style={{ backgroundColor: previewTheme.nebulaRight }}
              />
              {draft.heroBannerUrl ? (
                <img
                  src={getOptimizedImageUrl(draft.heroBannerUrl, 1800)}
                  alt={draft.title || 'Hero Banner Preview'}
                  className="absolute inset-0 w-full h-full object-cover object-[center_24%]"
                  referrerPolicy="no-referrer"
                />
              ) : (
                <div className="absolute inset-0 bg-gradient-to-br from-[#161024] via-[#0B0914] to-[#050509] flex flex-col items-center justify-center gap-1 text-xs text-[#B8B4BC]">
                  <ImageIcon className="w-6 h-6 text-white/25" />
                  <span>Upload a banner image below to preview it live</span>
                </div>
              )}

              {/* Targeted Lower-Left Scrim Preserving Full Artwork Clarity */}
              <div
                className={`absolute inset-0 ${
                  previewTheme.scrimStrong
                    ? 'bg-[radial-gradient(ellipse_62%_78%_at_14%_92%,rgba(5,5,9,0.82)_0%,rgba(5,5,9,0.48)_46%,transparent_78%)]'
                    : 'bg-[radial-gradient(ellipse_58%_74%_at_14%_92%,rgba(5,5,9,0.72)_0%,rgba(5,5,9,0.36)_44%,transparent_75%)]'
                }`}
              />
              <div className="absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-[#050509]/85 via-[#050509]/30 to-transparent" />

              <div className="relative z-10 p-4 sm:p-6 max-w-[78%] flex flex-col items-start gap-1.5">
                <div
                  className="text-base sm:text-2xl text-white leading-tight truncate max-w-full drop-shadow-[0_3px_12px_rgba(0,0,0,0.95)]"
                  style={{
                    fontFamily: LOCKED_HERO_FONT_FAMILY,
                    fontWeight: LOCKED_HERO_FONT_WEIGHT,
                    letterSpacing: LOCKED_HERO_LETTER_SPACING
                  }}
                >
                  {draft.title.trim() || 'Banner / Movie Name'}
                </div>

                {/* Metadata row matching live Hero Banner */}
                <div className="flex flex-wrap items-center gap-2 text-[11px] font-medium text-white/95 drop-shadow-[0_2px_8px_rgba(0,0,0,0.95)]">
                  {previewScore > 0 && (
                    <span className="inline-flex items-center gap-1 font-bold text-amber-400 tabular-nums">
                      <Star className="w-3 h-3 fill-amber-400 text-amber-400" />
                      <span>{previewScore.toFixed(1)}</span>
                    </span>
                  )}
                  {previewYear > 0 && (
                    <>
                      {previewScore > 0 && <span className="text-white/30">·</span>}
                      <span className="text-white/85 tabular-nums">{previewYear}</span>
                    </>
                  )}
                  {draft.ageRating.trim() && (
                    <>
                      {(previewScore > 0 || previewYear > 0) && <span className="text-white/30">·</span>}
                      <span className="px-1.5 py-0.5 rounded border border-white/20 bg-white/10 text-[10px] font-bold uppercase tracking-wider text-white/90">
                        {draft.ageRating.trim()}
                      </span>
                    </>
                  )}
                  {(draft.language.trim() || !draft.isNew) && (
                    <>
                      {(previewScore > 0 || previewYear > 0 || draft.ageRating.trim()) && (
                        <span className="text-white/30">·</span>
                      )}
                      <span className="text-white/85">{draft.language.trim() || 'Language'}</span>
                    </>
                  )}
                  {parsedGenres.length > 0 && (
                    <>
                      <span className="text-white/30">·</span>
                      <span className="font-semibold" style={{ color: previewTheme.line2Color }}>
                        {parsedGenres.join(' · ')}
                      </span>
                    </>
                  )}
                </div>

                {draft.description.trim() && (
                  <p className="text-[11px] text-white/80 line-clamp-1 max-w-md drop-shadow-[0_2px_6px_rgba(0,0,0,0.9)]">
                    {draft.description.trim()}
                  </p>
                )}

                <div className="flex items-center gap-2 pt-1">
                  <span
                    className={`px-3.5 py-1.5 rounded-full text-[11px] font-bold text-white flex items-center gap-1.5 ${previewTheme.primaryButtonGradient}`}
                  >
                    <Play className="w-3 h-3 fill-white" />
                    <span>Watch Now</span>
                  </span>
                  <span className="px-3 py-1.5 rounded-full text-[11px] font-semibold text-white bg-[#12101F]/80 border border-white/15 flex items-center gap-1">
                    <Info className="w-3 h-3" />
                    <span>More Info</span>
                  </span>
                  {draft.linkedMovieId && (
                    <span className="px-2.5 py-1.5 rounded-full text-[11px] font-semibold text-white bg-[#12101F]/80 border border-white/15 flex items-center gap-1">
                      <Bookmark className="w-3 h-3" />
                      <span className="hidden sm:inline">Watchlist</span>
                    </span>
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* 1. Banner / Movie Name + 2. Language */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="flex flex-col gap-1.5">
              <label htmlFor="hero-banner-title" className="text-xs font-bold text-white uppercase tracking-wider">
                1. Banner / Movie Name <span className="text-[#E50935]">*</span>
              </label>
              <input
                id="hero-banner-title"
                type="text"
                value={draft.title}
                onChange={(e) => {
                  const value = e.target.value;
                  setDraft((prev) => ({ ...prev, title: value }));
                  if (value.trim()) {
                    setFieldErrors((prev) => ({ ...prev, title: undefined }));
                  }
                }}
                placeholder="Enter movie or banner title..."
                className="bg-[#09090D] border border-white/15 rounded-xl px-4 py-3 text-sm text-white placeholder-[#B8B4BC]/60 focus:outline-none focus:border-[#E50935]"
              />
              {fieldErrors.title && (
                <span className="text-xs text-red-400 flex items-center gap-1.5">
                  <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                  <span>{fieldErrors.title}</span>
                </span>
              )}
            </div>

            <div className="flex flex-col gap-1.5">
              <label htmlFor="hero-banner-language" className="text-xs font-bold text-white uppercase tracking-wider">
                2. Language <span className="text-[#E50935]">*</span>
              </label>
              <SearchableLanguageSelect
                id="hero-banner-language"
                value={draft.language}
                hasError={Boolean(fieldErrors.language)}
                onChange={(lang) => {
                  setDraft((prev) => ({ ...prev, language: lang }));
                  if (lang.trim()) {
                    setFieldErrors((prev) => ({ ...prev, language: undefined }));
                  }
                }}
              />
              {fieldErrors.language ? (
                <span className="text-xs text-red-400 flex items-center gap-1.5">
                  <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                  <span>{fieldErrors.language}</span>
                </span>
              ) : (
                <span className="text-[11px] text-[#B8B4BC]">
                  Displayed automatically as plain small text in the Hero Banner metadata row.
                </span>
              )}
            </div>
          </div>

          {/* 3. Poster / Banner Image (Direct Device Upload) */}
          <div
            ref={imageUploadRef}
            className={`flex flex-col gap-1.5 rounded-2xl transition-all ${
              draft.isReplaceMode ? 'ring-2 ring-[#E50935]/70 p-2 bg-[#E50935]/5' : ''
            }`}
          >
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <label className="text-xs font-bold text-white uppercase tracking-wider">
                3. Poster / Banner Image <span className="text-[#E50935]">*</span>
              </label>
              {draft.isReplaceMode && (
                <span className="text-[11px] font-semibold text-[#F04478]">
                  Click &ldquo;Replace Image&rdquo; below to upload new artwork directly from your device.
                </span>
              )}
            </div>
            <ImageUploadField
              label="Wide Hero Banner / Poster Artwork"
              folder="hero_banners"
              contentId={draft.id}
              value={draft.heroBannerUrl}
              publicId={draft.heroBannerPublicId}
              onChange={(url) => {
                setDraft((prev) => ({ ...prev, heroBannerUrl: url }));
                if (url.trim()) {
                  setFieldErrors((prev) => ({ ...prev, bannerImage: undefined }));
                }
              }}
              onPublicIdChange={(pubId) => setDraft((prev) => ({ ...prev, heroBannerPublicId: pubId }))}
              onUploadStateChange={setUploadState}
              aspect="banner"
            />
            {fieldErrors.bannerImage && (
              <span className="text-xs text-red-400 flex items-center gap-1.5">
                <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                <span>{fieldErrors.bannerImage}</span>
              </span>
            )}
          </div>

          {/* 4. Description */}
          <div className="flex flex-col gap-1.5">
            <label htmlFor="hero-banner-description" className="text-xs font-bold text-white uppercase tracking-wider">
              4. Description
            </label>
            <textarea
              id="hero-banner-description"
              rows={3}
              value={draft.description}
              onChange={(e) => setDraft((prev) => ({ ...prev, description: e.target.value }))}
              placeholder="Short cinematic description shown on the Hero Banner..."
              className="bg-[#09090D] border border-white/15 rounded-xl px-4 py-3 text-sm text-white placeholder-[#B8B4BC]/60 focus:outline-none focus:border-[#E50935] resize-y"
            />
          </div>

          {/* 5. Release Year + 6. Rating + 7. Age Rating + 8. Genre */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="flex flex-col gap-1.5">
              <label htmlFor="hero-banner-year" className="text-xs font-bold text-white uppercase tracking-wider">
                5. Release Year <span className="text-[10px] font-normal text-[#B8B4BC]">(Optional)</span>
              </label>
              <input
                id="hero-banner-year"
                type="number"
                min={1900}
                max={2100}
                value={draft.releaseYear}
                onChange={(e) => setDraft((prev) => ({ ...prev, releaseYear: e.target.value }))}
                placeholder="e.g. 2025"
                className="bg-[#09090D] border border-white/15 rounded-xl px-4 py-2.5 text-sm text-white placeholder-[#B8B4BC]/60 focus:outline-none focus:border-[#E50935]"
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <label htmlFor="hero-banner-rating" className="text-xs font-bold text-white uppercase tracking-wider">
                6. Rating <span className="text-[10px] font-normal text-[#B8B4BC]">(Optional)</span>
              </label>
              <input
                id="hero-banner-rating"
                type="number"
                step="0.1"
                min={0}
                max={10}
                value={draft.imdbRating}
                onChange={(e) => setDraft((prev) => ({ ...prev, imdbRating: e.target.value }))}
                placeholder="e.g. 8.5"
                className="bg-[#09090D] border border-white/15 rounded-xl px-4 py-2.5 text-sm text-white placeholder-[#B8B4BC]/60 focus:outline-none focus:border-[#E50935]"
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <label htmlFor="hero-banner-age-rating" className="text-xs font-bold text-white uppercase tracking-wider">
                7. Age Rating <span className="text-[10px] font-normal text-[#B8B4BC]">(Optional)</span>
              </label>
              <input
                id="hero-banner-age-rating"
                type="text"
                value={draft.ageRating}
                onChange={(e) => setDraft((prev) => ({ ...prev, ageRating: e.target.value }))}
                placeholder="e.g. PG-13, U/A, TV-MA"
                className="bg-[#09090D] border border-white/15 rounded-xl px-4 py-2.5 text-sm text-white placeholder-[#B8B4BC]/60 focus:outline-none focus:border-[#E50935]"
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <label htmlFor="hero-banner-genre" className="text-xs font-bold text-white uppercase tracking-wider">
                8. Genre <span className="text-[10px] font-normal text-[#B8B4BC]">(Optional)</span>
              </label>
              <input
                id="hero-banner-genre"
                type="text"
                value={draft.genreText}
                onChange={(e) => setDraft((prev) => ({ ...prev, genreText: e.target.value }))}
                placeholder="e.g. Action, Sci-Fi"
                className="bg-[#09090D] border border-white/15 rounded-xl px-4 py-2.5 text-sm text-white placeholder-[#B8B4BC]/60 focus:outline-none focus:border-[#E50935]"
              />
            </div>
          </div>

          {/* 9. Watch Now URL + 10. More Info URL */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="flex flex-col gap-1.5">
              <label htmlFor="hero-banner-watch-url" className="text-xs font-bold text-white uppercase tracking-wider">
                9. Watch Now URL <span className="text-[10px] font-normal text-[#B8B4BC]">(Optional)</span>
              </label>
              <input
                id="hero-banner-watch-url"
                type="text"
                value={draft.watchUrl}
                onChange={(e) => setDraft((prev) => ({ ...prev, watchUrl: e.target.value }))}
                placeholder="https://... or /movie/slug (optional)"
                className="bg-[#09090D] border border-white/15 rounded-xl px-4 py-2.5 text-sm text-white placeholder-[#B8B4BC]/60 focus:outline-none focus:border-[#E50935]"
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <label htmlFor="hero-banner-info-url" className="text-xs font-bold text-white uppercase tracking-wider">
                10. More Info URL <span className="text-[10px] font-normal text-[#B8B4BC]">(Optional)</span>
              </label>
              <input
                id="hero-banner-info-url"
                type="text"
                value={draft.moreInfoUrl}
                onChange={(e) => setDraft((prev) => ({ ...prev, moreInfoUrl: e.target.value }))}
                placeholder="https://... or /movie/slug (optional)"
                className="bg-[#09090D] border border-white/15 rounded-xl px-4 py-2.5 text-sm text-white placeholder-[#B8B4BC]/60 focus:outline-none focus:border-[#E50935]"
              />
            </div>
          </div>

          {/* 11. Catalog & Watchlist Integration + 12. Active / Inactive Toggle */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-start">
            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="hero-banner-linked-movie"
                className="text-xs font-bold text-white uppercase tracking-wider flex items-center gap-1.5"
              >
                <Link2 className="w-3.5 h-3.5 text-[#E50935]" />
                <span>11. Link Movie / Watchlist Integration</span>
              </label>
              <select
                id="hero-banner-linked-movie"
                value={draft.linkedMovieId}
                onChange={(e) => handleLinkCatalogChange(e.target.value)}
                className="bg-[#09090D] border border-white/15 rounded-xl px-4 py-2.5 text-xs text-white focus:outline-none focus:border-[#E50935]"
              >
                <option value="">None (Standalone Hero Banner)</option>
                {catalogOptions.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.title} ({item.releaseYear || 'N/A'} · {item.type === 'tv' ? 'Series' : 'Movie'})
                  </option>
                ))}
              </select>
              <span className="text-[11px] text-[#B8B4BC]">
                Preserves Watchlist, built-in player, and More Info modal when linked to a catalog title.
              </span>
            </div>

            <div className="flex flex-col gap-1.5">
              <span className="text-xs font-bold text-white uppercase tracking-wider">
                12. Visibility Status
              </span>
              <div className="flex items-center gap-2 p-1.5 rounded-xl bg-[#09090D] border border-white/15">
                <button
                  type="button"
                  onClick={() => setDraft((prev) => ({ ...prev, status: 'published' }))}
                  className={`flex-1 py-2 px-3 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition-all ${
                    draft.status === 'published'
                      ? 'bg-emerald-600/25 border border-emerald-500/40 text-emerald-200'
                      : 'text-[#B8B4BC] hover:text-white'
                  }`}
                >
                  <Globe className="w-3.5 h-3.5" />
                  <span>Active</span>
                </button>
                <button
                  type="button"
                  onClick={() => setDraft((prev) => ({ ...prev, status: 'draft' }))}
                  className={`flex-1 py-2 px-3 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition-all ${
                    draft.status === 'draft'
                      ? 'bg-amber-600/25 border border-amber-500/40 text-amber-200'
                      : 'text-[#B8B4BC] hover:text-white'
                  }`}
                >
                  <EyeOff className="w-3.5 h-3.5" />
                  <span>Inactive</span>
                </button>
              </div>
              <span className="text-[11px] text-[#B8B4BC]">
                Active banners appear immediately in the public Hero Banner carousel.
              </span>
            </div>
          </div>

          {/* Save Controls */}
          <div className="flex items-center justify-end gap-3 pt-3 border-t border-white/10 flex-wrap">
            {!draft.isNew && (
              <button
                type="button"
                onClick={() => {
                  const current = banners.find((b) => b.id === draft.id);
                  if (current) setDeletingBanner(current);
                }}
                className="px-4 py-2.5 rounded-xl bg-red-600/15 hover:bg-red-600/25 border border-red-500/30 text-red-300 text-xs font-bold flex items-center gap-1.5 mr-auto transition-colors"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Remove Banner</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => {
                setIsFormOpen(false);
                setFieldErrors({});
              }}
              className="px-4 py-2.5 rounded-xl bg-white/5 hover:bg-white/10 text-[#B8B4BC] hover:text-white text-xs font-semibold transition-colors"
            >
              Cancel
            </button>

            <button
              type="button"
              disabled={isSaving || uploadState.uploading}
              onClick={() => void handleSave(draft.status)}
              className="px-6 py-2.5 rounded-xl cine-btn-primary text-white text-xs font-bold flex items-center gap-2 transition-all disabled:opacity-50"
            >
              <Save className="w-4 h-4" />
              <span>
                {uploadState.uploading
                  ? 'Uploading Image...'
                  : isSaving
                    ? 'Saving...'
                    : draft.status === 'published'
                      ? 'Save & Activate Banner'
                      : 'Save Banner (Inactive)'}
              </span>
            </button>
          </div>
        </div>
      )}

      {/* Hero Banner Management List */}
      <div className="p-5 sm:p-6 rounded-3xl bg-[#141017] border border-white/10 flex flex-col gap-4">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <div>
            <h3 className="text-base font-extrabold text-white">
              Hero Banners ({banners.length})
            </h3>
            <p className="text-[11px] text-[#B8B4BC] mt-0.5">
              {activeCount} active in homepage rotation · Use arrows to reorder, click status to activate/deactivate, or edit/replace/remove any banner.
            </p>
          </div>
        </div>

        {loadingBanners ? (
          <div className="py-10 text-center text-xs text-[#B8B4BC] flex items-center justify-center gap-2">
            <Loader2 className="w-4 h-4 animate-spin text-[#E50935]" />
            <span>Loading Hero Banners...</span>
          </div>
        ) : banners.length === 0 ? (
          <div className="py-12 px-4 rounded-2xl bg-[#09090D] border border-dashed border-white/15 text-center flex flex-col items-center gap-3">
            <ImageIcon className="w-8 h-8 text-white/25" />
            <div className="text-sm font-bold text-white">No Hero Banners in list yet</div>
            <p className="text-xs text-[#B8B4BC] max-w-md">
              Click &ldquo;Add Hero Banner&rdquo; to upload artwork, set the movie name, language, and description, and activate it on the homepage.
            </p>
            <button
              type="button"
              onClick={handleStartNew}
              className="px-4 py-2 rounded-xl cine-btn-primary text-white text-xs font-bold flex items-center gap-1.5"
            >
              <Plus className="w-4 h-4" />
              <span>Add Hero Banner</span>
            </button>
          </div>
        ) : (
          <div className="flex flex-col gap-3">
            {banners.map((banner, index) => {
              const isEditingThis = isFormOpen && !draft.isNew && draft.id === banner.id;
              const isInactive = banner.status === 'draft';
              const linked = resolveLinkedMovie(banner);
              const displayLanguage =
                banner.language || resolveLanguageLabel(linked?.language, linked?.originalLanguage);
              const displayYear = banner.releaseYear ?? (linked?.releaseYear || 0);
              const displayScore =
                banner.imdbRating ??
                (typeof linked?.imdbRating === 'number' && linked.imdbRating > 0 ? linked.imdbRating : 0);
              const displayAgeRating = banner.ageRating ?? (linked?.rating || '');
              const cardTheme = detectHeroTheme({
                id: banner.id,
                title: banner.title,
                type: banner.contentType || linked?.type || 'movie',
                genres: banner.genres,
                releaseYear: displayYear,
                rating: displayAgeRating,
                imdbRating: displayScore,
                matchScore: 0,
                duration: '',
                synopsis: banner.description || '',
                posterUrl: banner.posterUrl || '',
                backdropUrl: banner.backdropUrl || '',
                heroBannerUrl: banner.heroBannerUrl,
                cast: [],
                director: '',
                reviews: []
              });

              return (
                <div
                  key={banner.id}
                  className={`rounded-2xl bg-[#09090D] border p-3 sm:p-4 flex flex-col lg:flex-row lg:items-center gap-4 transition-all ${
                    isEditingThis ? 'border-[#E50935] shadow-lg shadow-[#E50935]/15' : 'border-white/10 hover:border-white/20'
                  }`}
                >
                  {/* Poster / Banner Thumbnail Preview */}
                  <div className="relative w-full lg:w-64 aspect-[3/1] rounded-xl bg-black overflow-hidden shrink-0 border border-white/10">
                    <img
                      src={getOptimizedImageUrl(banner.heroBannerUrl, 720)}
                      alt={banner.title}
                      className="w-full h-full object-cover object-[center_24%]"
                      referrerPolicy="no-referrer"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-transparent to-black/25" />
                    <span className="absolute top-2 left-2 px-2 py-0.5 rounded-md bg-black/70 border border-white/15 text-[10px] font-bold text-white tabular-nums">
                      #{index + 1}
                    </span>
                  </div>

                  {/* Movie Name, Selected Language & Metadata */}
                  <div className="flex-1 min-w-0 flex flex-col gap-1.5">
                    <div className="flex items-center gap-2.5 flex-wrap">
                      <h4
                        className="text-base sm:text-lg text-white leading-tight truncate max-w-full"
                        style={{
                          fontFamily: LOCKED_HERO_FONT_FAMILY,
                          fontWeight: LOCKED_HERO_FONT_WEIGHT,
                          letterSpacing: LOCKED_HERO_LETTER_SPACING
                        }}
                      >
                        {banner.title}
                      </h4>

                      <button
                        type="button"
                        onClick={() => void handleToggleStatus(banner)}
                        title="Click to toggle Active / Inactive status"
                        className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold border transition-colors ${
                          isInactive
                            ? 'bg-amber-500/15 text-amber-300 border-amber-500/35 hover:bg-amber-500/25'
                            : 'bg-emerald-500/15 text-emerald-300 border-emerald-500/35 hover:bg-emerald-500/25'
                        }`}
                      >
                        {isInactive ? <EyeOff className="w-3 h-3" /> : <Globe className="w-3 h-3" />}
                        <span>{isInactive ? 'Inactive' : 'Active'}</span>
                      </button>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 text-xs text-[#D6D2DC]">
                      <span className="font-semibold text-white">
                        Language: <span className="text-[#B8B4BC] font-normal">{displayLanguage || 'Not set'}</span>
                      </span>
                      {displayYear > 0 && (
                        <>
                          <span className="text-white/25">·</span>
                          <span className="tabular-nums text-[#B8B4BC]">{displayYear}</span>
                        </>
                      )}
                      {displayScore > 0 && (
                        <>
                          <span className="text-white/25">·</span>
                          <span className="inline-flex items-center gap-1 text-amber-400 font-semibold tabular-nums">
                            <Star className="w-3 h-3 fill-amber-400" />
                            <span>{displayScore.toFixed(1)}</span>
                          </span>
                        </>
                      )}
                      {displayAgeRating && (
                        <>
                          <span className="text-white/25">·</span>
                          <span className="px-1.5 py-0.5 rounded bg-white/5 border border-white/15 text-[10px] font-bold uppercase text-white/85">
                            {displayAgeRating}
                          </span>
                        </>
                      )}
                      {banner.genres.length > 0 && (
                        <>
                          <span className="text-white/25">·</span>
                          <span className="font-medium truncate" style={{ color: cardTheme.line2Color }}>
                            {banner.genres.join(' · ')}
                          </span>
                        </>
                      )}
                    </div>

                    {(banner.description || linked?.synopsis) && (
                      <p className="text-xs text-[#B8B4BC] line-clamp-1">
                        {banner.description !== undefined ? banner.description : linked?.synopsis}
                      </p>
                    )}
                  </div>

                  {/* Action Controls: Order, Edit, Replace, Remove */}
                  <div className="flex items-center gap-2 flex-wrap lg:flex-nowrap shrink-0 pt-2 lg:pt-0 border-t lg:border-t-0 border-white/10">
                    <div className="flex items-center gap-1 mr-1" aria-label="Change display order">
                      <button
                        type="button"
                        disabled={index === 0 || isReordering}
                        onClick={() => void handleMoveOrder(index, -1)}
                        aria-label={`Move ${banner.title} up`}
                        title="Move Up"
                        className="p-2 rounded-xl bg-white/5 hover:bg-white/15 disabled:opacity-30 disabled:pointer-events-none text-white border border-white/10 transition-colors"
                      >
                        <ArrowUp className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={index === banners.length - 1 || isReordering}
                        onClick={() => void handleMoveOrder(index, 1)}
                        aria-label={`Move ${banner.title} down`}
                        title="Move Down"
                        className="p-2 rounded-xl bg-white/5 hover:bg-white/15 disabled:opacity-30 disabled:pointer-events-none text-white border border-white/10 transition-colors"
                      >
                        <ArrowDown className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    <button
                      type="button"
                      onClick={() => handleEditBanner(banner)}
                      className="px-3 py-2 rounded-xl bg-white/10 hover:bg-white/15 text-white text-xs font-semibold flex items-center gap-1.5 transition-colors"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                      <span>Edit</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => handleReplaceBanner(banner)}
                      className="px-3 py-2 rounded-xl bg-indigo-500/15 hover:bg-indigo-500/25 border border-indigo-400/30 text-indigo-200 text-xs font-semibold flex items-center gap-1.5 transition-colors"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                      <span>Replace</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setDeletingBanner(banner)}
                      aria-label={`Remove ${banner.title}`}
                      className="px-3 py-2 rounded-xl bg-red-600/15 hover:bg-red-600/25 border border-red-500/30 text-red-300 text-xs font-semibold flex items-center gap-1.5 transition-colors"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Remove</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Confirm Removal Modal */}
      {deletingBanner && (
        <div className="fixed inset-0 z-50 bg-black/90 backdrop-blur-xl flex items-center justify-center p-4 animate-in fade-in duration-150">
          <div className="w-full max-w-sm bg-[#141017] rounded-3xl border border-red-500/30 p-6 flex flex-col gap-4 shadow-2xl">
            <div className="w-12 h-12 rounded-2xl bg-red-600/20 text-red-400 flex items-center justify-center mx-auto">
              <AlertCircle className="w-6 h-6" />
            </div>
            <div className="text-center">
              <h4 className="text-lg font-bold text-white">Remove Hero Banner?</h4>
              <p className="text-xs text-[#B8B4BC] mt-1">
                This will immediately remove &ldquo;{deletingBanner.title}&rdquo; from the public Hero Banner without deleting any catalog movies.
              </p>
            </div>
            <div className="grid grid-cols-2 gap-3 pt-2">
              <button
                type="button"
                disabled={isDeleting}
                onClick={() => setDeletingBanner(null)}
                className="py-2.5 rounded-xl bg-white/5 hover:bg-white/10 text-white text-xs font-semibold"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isDeleting}
                onClick={() => void handleConfirmDelete()}
                className="py-2.5 rounded-xl bg-red-600 hover:bg-red-500 text-white text-xs font-bold shadow-lg shadow-red-600/30 disabled:opacity-50"
              >
                {isDeleting ? 'Removing...' : 'Remove'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
