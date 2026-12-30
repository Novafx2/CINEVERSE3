import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  Plus, Search, Edit3, Trash2, Check, X, Film,
  AlertCircle, Video, Eye, ChevronDown, ExternalLink,
  Link2, Globe, EyeOff, Tag, AlignLeft, Clock, Activity, RefreshCw, Sparkles,
  SlidersHorizontal, LayoutGrid, List, Bell
} from 'lucide-react';
import { MovieItem, StreamType } from '../../types/movie';
import { languagesList } from '../../data/mockMovies';
import { ImageUploadField, ImageUploadState } from './ImageUploadField';
import { MetadataFetcherModal, FetcherPostAction } from './MetadataFetcherModal';
import type { ExternalMetadataResult } from '../../services/serverMetadataService';
import {
  classifyPlaybackLink,
  inspectPlaybackLinkOnServer,
  ServerLinkInspectionResult,
  getStreamingConfig,
  saveMovieStreamingConfig,
  removeStreamingSource
} from '../../services/streamingService';
import { triggerAutoPublishNotificationIfEnabled } from '../../services/pushNotificationService';
import { AssistantFormDraft, logAdminActivity } from '../../services/aiAssistantClient';
import {
  hasConfiguredPlaybackSource,
  isMovieUnreleased
} from '../../services/movieAvailabilityService';

export const ADMIN_GENRE_OPTIONS: readonly string[] = [
  'Action',
  'Adventure',
  'Animation',
  'Biography',
  'Comedy',
  'Crime',
  'Documentary',
  'Drama',
  'Family',
  'Fantasy',
  'History',
  'Horror',
  'Music',
  'Musical',
  'Mystery',
  'Romance',
  'Sci-Fi',
  'Sports',
  'Thriller',
  'War',
  'Western'
] as const;

interface AdminMoviesProps {
  movies: MovieItem[];
  onSaveMovie: (movie: MovieItem) => Promise<boolean>;
  onRemoveMovie: (id: string) => Promise<boolean>;
  onRefreshMovies?: () => Promise<void> | void;
  onConfigureStreaming?: (movieId: string) => void;
  onPreviewMovie?: (movie: MovieItem) => void;
  initialEditMovieId?: string | null;
  onClearInitialEdit?: () => void;
  initialAssistantDraft?: AssistantFormDraft | null;
  onClearAssistantDraft?: () => void;
  initialOpenCreate?: boolean;
  onClearInitialOpenCreate?: () => void;
}

export const AdminMovies: React.FC<AdminMoviesProps> = ({
  movies,
  onSaveMovie,
  onRemoveMovie,
  onRefreshMovies,
  onConfigureStreaming,
  onPreviewMovie,
  initialEditMovieId,
  onClearInitialEdit,
  initialAssistantDraft,
  onClearAssistantDraft,
  initialOpenCreate,
  onClearInitialOpenCreate
}) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'published' | 'draft' | 'unreleased'>('all');
  const [selectedCategoryFilter, setSelectedCategoryFilter] = useState<string>('all');
  const [viewMode, setViewMode] = useState<'grid' | 'table'>('grid');
  const [editingMovie, setEditingMovie] = useState<Partial<MovieItem> | null>(null);
  const [teraboxLink, setTeraboxLink] = useState('');
  const [backupLink, setBackupLink] = useState('');
  const [verifiedStreamType, setVerifiedStreamType] = useState<StreamType | undefined>(undefined);
  const [linkInspection, setLinkInspection] = useState<ServerLinkInspectionResult | null>(null);
  const [isInspectingLink, setIsInspectingLink] = useState(false);
  const [hadExistingStreamConfig, setHadExistingStreamConfig] = useState(false);
  const [loadingStreamLink, setLoadingStreamLink] = useState(false);
  const [showOptionalDetails, setShowOptionalDetails] = useState(false);
  const [customGenreInput, setCustomGenreInput] = useState('');
  const [isMetadataFetcherOpen, setIsMetadataFetcherOpen] = useState(false);
  const posterSectionRef = useRef<HTMLDivElement | null>(null);
  const watchLinkInputRef = useRef<HTMLInputElement | null>(null);
  const optionalDetailsRef = useRef<HTMLDivElement | null>(null);

  const handleSelectMetadataResult = (result: ExternalMetadataResult, postAction?: FetcherPostAction) => {
    if (!editingMovie) return;
    const runtimeLabel = result.runtimeMinutes ? `${result.runtimeMinutes}m` : editingMovie.duration;
    setEditingMovie({
      ...editingMovie,
      title: result.title,
      originalTitle: result.originalTitle || editingMovie.originalTitle,
      synopsis: result.synopsis || editingMovie.synopsis,
      releaseDate: result.releaseDate || editingMovie.releaseDate,
      releaseYear: result.releaseYear || editingMovie.releaseYear,
      genres: result.genres && result.genres.length > 0 ? result.genres : editingMovie.genres,
      language: result.language || editingMovie.language,
      originalLanguage: result.language || editingMovie.originalLanguage,
      countryOfOrigin: result.countryOfOrigin || editingMovie.countryOfOrigin,
      director: result.director || editingMovie.director,
      runtime: runtimeLabel,
      duration: runtimeLabel,
      imdbRating: typeof result.rating === 'number' ? result.rating : editingMovie.imdbRating,
      // Only set provider poster/backdrop when genuinely returned; never overwrite an existing custom poster with empty string
      posterUrl: result.posterUrl ? result.posterUrl : editingMovie.posterUrl,
      backdropUrl: result.backdropUrl
        ? result.backdropUrl
        : result.posterUrl
          ? result.posterUrl
          : editingMovie.backdropUrl,
      cast:
        result.cast && result.cast.length > 0
          ? result.cast.map(c => ({ name: c.name, role: c.role || 'Cast', avatar: c.avatar || '' }))
          : editingMovie.cast,
      dataSource: {
        provider: result.provider,
        sourceId: result.sourceId,
        license: result.license,
        attribution: result.attribution,
        permalink: result.permalink
      }
    });

    if (postAction === 'edit') {
      setShowOptionalDetails(true);
      setTimeout(() => optionalDetailsRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 120);
    } else if (postAction === 'poster') {
      setTimeout(() => posterSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 120);
    } else if (postAction === 'watch_link') {
      setTimeout(() => {
        watchLinkInputRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
        watchLinkInputRef.current?.focus();
      }, 120);
    }

    showToast(
      `Loaded metadata for "${result.title}" (${result.releaseYear || 'N/A'}). Existing watch links preserved.`
    );
  };

  const handleToggleGenre = (genre: string) => {
    if (!editingMovie) return;
    const current = editingMovie.genres || [];
    const exists = current.includes(genre);
    const updated = exists ? current.filter(g => g !== genre) : [...current, genre];
    setEditingMovie({ ...editingMovie, genres: updated });
  };

  const handleRemoveGenre = (genreToRemove: string) => {
    if (!editingMovie) return;
    setEditingMovie({
      ...editingMovie,
      genres: (editingMovie.genres || []).filter(g => g !== genreToRemove)
    });
  };

  const handleAddCustomGenre = () => {
    const clean = customGenreInput.trim();
    if (!clean || !editingMovie) return;
    const current = editingMovie.genres || [];
    if (!current.some(g => g.toLowerCase() === clean.toLowerCase())) {
      setEditingMovie({
        ...editingMovie,
        genres: [...current, clean]
      });
    }
    setCustomGenreInput('');
  };

  const handleClearAllGenres = () => {
    if (!editingMovie) return;
    setEditingMovie({ ...editingMovie, genres: [] });
  };

  const [isDeletingId, setIsDeletingId] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [posterUploadState, setPosterUploadState] = useState<ImageUploadState>({ uploading: false, error: null });
  const [backdropUploadState, setBackdropUploadState] = useState<ImageUploadState>({ uploading: false, error: null });
  const [heroBannerUploadState, setHeroBannerUploadState] = useState<ImageUploadState>({ uploading: false, error: null });
  const originalPosterUrlRef = useRef<string>('');

  const featureMovies = movies.filter(m => m.type === 'movie');

  useEffect(() => {
    if (initialEditMovieId) {
      const target = movies.find(m => m.id === initialEditMovieId && m.type === 'movie');
      if (target) {
        void handleStartEdit(target);
      }
      onClearInitialEdit?.();
    }
  }, [initialEditMovieId, movies, onClearInitialEdit]);

  useEffect(() => {
    if (initialAssistantDraft && initialAssistantDraft.targetType === 'movie') {
      const currentYear = new Date().getFullYear();
      originalPosterUrlRef.current = initialAssistantDraft.posterUrl || '';
      setFormError(null);
      setShowOptionalDetails(true);
      setTeraboxLink('');
      setBackupLink('');
      setVerifiedStreamType(undefined);
      setLinkInspection(null);
      setCustomGenreInput('');
      setHadExistingStreamConfig(false);
      setEditingMovie({
        id: `movie_${Date.now()}`,
        title: initialAssistantDraft.title || '',
        slug: '',
        type: 'movie',
        contentFormat: 'movie',
        genres: initialAssistantDraft.genres && initialAssistantDraft.genres.length > 0 ? initialAssistantDraft.genres : ['Drama'],
        releaseYear: initialAssistantDraft.releaseYear || currentYear,
        releaseDate: '',
        duration: initialAssistantDraft.runtime || '',
        runtime: initialAssistantDraft.runtime || '',
        rating: 'PG-13',
        imdbRating: typeof initialAssistantDraft.imdbRating === 'number' ? initialAssistantDraft.imdbRating : 8.0,
        matchScore: 95,
        popularity: 9000,
        language: initialAssistantDraft.language || 'English',
        synopsis: initialAssistantDraft.synopsis || '',
        director: initialAssistantDraft.director || '',
        aliases: [],
        posterUrl: initialAssistantDraft.posterUrl || '',
        backdropUrl: initialAssistantDraft.posterUrl || '',
        heroBannerUrl: '',
        trailerUrl: '',
        streamUrl: '',
        videoSources: [],
        featured: false,
        heroFeatured: false,
        trending: false,
        status: 'published',
        publishingStatus: 'published',
        cast: initialAssistantDraft.cast || [],
        reviews: [],
        seoTitle: initialAssistantDraft.seoTitle,
        seoDescription: initialAssistantDraft.seoDescription,
        seoKeywords: initialAssistantDraft.seoKeywords
      });
      onClearAssistantDraft?.();
    }
  }, [initialAssistantDraft, onClearAssistantDraft]);

  useEffect(() => {
    if (initialOpenCreate) {
      handleStartCreate();
      onClearInitialOpenCreate?.();
    }
  }, [initialOpenCreate, onClearInitialOpenCreate]);

  const filteredMovies = featureMovies.filter(m => {
    const matchesSearch =
      m.title.toLowerCase().includes(searchTerm.toLowerCase()) ||
      (m.genres || []).some(g => g.toLowerCase().includes(searchTerm.toLowerCase())) ||
      (m.director || '').toLowerCase().includes(searchTerm.toLowerCase());

    const matchesStatus =
      statusFilter === 'all' ||
      (statusFilter === 'published' && (m.status === 'published' || !m.status)) ||
      (statusFilter === 'draft' && m.status === 'draft') ||
      (statusFilter === 'unreleased' && isMovieUnreleased(m));

    const matchesCategory =
      selectedCategoryFilter === 'all' ||
      (m.genres || []).some(g => g.toLowerCase() === selectedCategoryFilter.toLowerCase());

    return matchesSearch && matchesStatus && matchesCategory;
  });

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3200);
  };

  const linkPreview = useMemo(() => {
    if (linkInspection) return linkInspection.classification;
    if (!teraboxLink.trim()) return null;
    return classifyPlaybackLink(teraboxLink);
  }, [teraboxLink, linkInspection]);

  const backupLinkPreview = useMemo(() => {
    if (!backupLink.trim()) return null;
    return classifyPlaybackLink(backupLink);
  }, [backupLink]);

  const handleInspectMovieLink = async () => {
    if (!teraboxLink.trim()) return;
    setIsInspectingLink(true);
    try {
      const report = await inspectPlaybackLinkOnServer(teraboxLink);
      setLinkInspection(report);
      if (report.classification.valid && report.classification.type !== 'unsupported') {
        setVerifiedStreamType(report.classification.type);
      }
    } finally {
      setIsInspectingLink(false);
    }
  };

  const handleStartCreate = () => {
    const currentYear = new Date().getFullYear();
    originalPosterUrlRef.current = '';
    setFormError(null);
    setShowOptionalDetails(false);
    setTeraboxLink('');
    setBackupLink('');
    setVerifiedStreamType(undefined);
    setLinkInspection(null);
    setCustomGenreInput('');
    setHadExistingStreamConfig(false);
    setEditingMovie({
      id: `movie_${Date.now()}`,
      title: '',
      slug: '',
      type: 'movie',
      genres: [],
      releaseYear: currentYear,
      releaseDate: '',
      duration: '',
      runtime: '',
      rating: 'PG-13',
      imdbRating: 8.0,
      matchScore: 95,
      popularity: 9000,
      language: 'English',
      synopsis: '',
      director: '',
      aliases: [],
      posterUrl: '',
      backdropUrl: '',
      heroBannerUrl: '',
      trailerUrl: '',
      streamUrl: '',
      videoSources: [],
      featured: false,
      heroFeatured: false,
      trending: false,
      status: 'published',
      publishingStatus: 'published',
      cast: [],
      reviews: []
    });
  };

  const handleStartEdit = async (movie: MovieItem) => {
    originalPosterUrlRef.current = movie.posterUrl || '';
    setFormError(null);
    setShowOptionalDetails(false);
    setCustomGenreInput('');
    setEditingMovie(JSON.parse(JSON.stringify(movie)));
    setTeraboxLink(movie.originalStreamUrl || movie.streamUrl || '');
    setBackupLink('');
    setVerifiedStreamType(undefined);
    setLinkInspection(null);
    setHadExistingStreamConfig(Boolean(movie.hasStreamingSource || movie.streamUrl || movie.externalFileId));
    setLoadingStreamLink(true);
    try {
      const cfg = await getStreamingConfig(movie.id);
      if (cfg?.originalStreamUrl || cfg?.streamUrl) {
        setTeraboxLink(cfg.originalStreamUrl || cfg.streamUrl);
        setVerifiedStreamType(cfg.streamType);
        setHadExistingStreamConfig(true);
      } else if (cfg?.qualities?.[0]?.url) {
        setTeraboxLink(cfg.qualities[0].url);
        setVerifiedStreamType(cfg.streamType);
        setHadExistingStreamConfig(true);
      }
      if (cfg?.backupStreamUrl) {
        setBackupLink(cfg.backupStreamUrl);
      }
    } finally {
      setLoadingStreamLink(false);
    }
  };

  const handleCloseModal = () => {
    originalPosterUrlRef.current = '';
    setEditingMovie(null);
    setTeraboxLink('');
    setBackupLink('');
    setVerifiedStreamType(undefined);
    setLinkInspection(null);
    setCustomGenreInput('');
    setFormError(null);
    setPosterUploadState({ uploading: false, error: null });
    setBackdropUploadState({ uploading: false, error: null });
    setHeroBannerUploadState({ uploading: false, error: null });
  };

  const anyUploadInProgress =
    posterUploadState.uploading || backdropUploadState.uploading || heroBannerUploadState.uploading;
  const anyUploadFailed = Boolean(
    posterUploadState.error || backdropUploadState.error || heroBannerUploadState.error
  );

  const handleSaveForm = async (e: React.FormEvent, forceStatus?: 'published' | 'draft') => {
    e.preventDefault();
    if (!editingMovie || isSaving) return;

    if (anyUploadInProgress) {
      setFormError('Please wait for the image upload to finish before publishing.');
      return;
    }

    if (anyUploadFailed) {
      setFormError('Image upload failed. Click Retry Upload, Keep Previous Image, or Remove before saving.');
      return;
    }

    const cleanTitle = (editingMovie.title || '').trim();
    if (!cleanTitle) {
      setFormError('Please enter a movie title.');
      return;
    }

    const trimmedLink = teraboxLink.trim();
    const trimmedBackup = backupLink.trim();
    if (trimmedLink) {
      const check = classifyPlaybackLink(trimmedLink);
      if (!check.valid) {
        setFormError(check.error || 'Please enter a valid video stream, embed, or share link.');
        return;
      }
    }
    if (trimmedBackup) {
      const bCheck = classifyPlaybackLink(trimmedBackup);
      if (!bCheck.valid) {
        setFormError(`Backup link invalid: ${bCheck.error || 'Enter a valid http:// or https:// URL.'}`);
        return;
      }
    }

    setFormError(null);
    setIsSaving(true);
    try {
      const statusToSave = forceStatus || editingMovie.status || 'published';
      const currentYear = new Date().getFullYear();

      const nextPosterUrl = editingMovie.posterUrl || '';
      const shouldSyncBackdrop =
        !editingMovie.backdropUrl ||
        editingMovie.backdropUrl === originalPosterUrlRef.current;
      const nextBackdropUrl = shouldSyncBackdrop
        ? nextPosterUrl
        : (editingMovie.backdropUrl || '');

      const primaryClassified = trimmedLink ? classifyPlaybackLink(trimmedLink) : null;
      const effectiveMode: MovieItem['streamingMode'] = trimmedLink
        ? primaryClassified?.providerKey === 'google_drive'
          ? 'embed'
          : verifiedStreamType === 'mp4' ||
              verifiedStreamType === 'webm' ||
              verifiedStreamType === 'hls' ||
              verifiedStreamType === 'dash'
            ? 'direct'
            : primaryClassified?.mode === 'terabox_share'
              ? 'terabox_share'
              : primaryClassified?.mode === 'embed'
                ? 'embed'
                : primaryClassified?.mode === 'external_share'
                  ? 'external_share'
                  : 'direct'
        : undefined;

      const movieToSave: MovieItem = {
        ...(editingMovie as MovieItem),
        title: cleanTitle,
        slug:
          editingMovie.slug ||
          cleanTitle
            .toLowerCase()
            .replace(/[^a-z0-9]+/g, '-')
            .replace(/(^-|-$)/g, ''),
        type: 'movie',
        genres: editingMovie.genres && editingMovie.genres.length > 0 ? editingMovie.genres : ['Movies'],
        releaseYear: editingMovie.releaseYear || currentYear,
        duration: (editingMovie.duration || '').trim() || 'Feature Film',
        runtime: (editingMovie.duration || '').trim() || editingMovie.runtime || 'Feature Film',
        rating: editingMovie.rating || 'PG-13',
        imdbRating: typeof editingMovie.imdbRating === 'number' ? editingMovie.imdbRating : 8.0,
        matchScore: typeof editingMovie.matchScore === 'number' ? editingMovie.matchScore : 95,
        language: (editingMovie.language || '').trim() || 'English',
        synopsis: editingMovie.synopsis || '',
        aliases: (editingMovie.aliases || []).map(a => a.trim()).filter(Boolean),
        posterUrl: nextPosterUrl,
        backdropUrl: nextBackdropUrl,
        heroBannerUrl: (editingMovie.heroBannerUrl || '').trim(),
        heroBannerPublicId: (editingMovie.heroBannerUrl || '').trim()
          ? editingMovie.heroBannerPublicId
          : undefined,
        heroFeatured: Boolean(editingMovie.heroFeatured),
        cast: editingMovie.cast || [],
        reviews: editingMovie.reviews || [],
        status: statusToSave,
        publishingStatus: statusToSave,
        hasStreamingSource: Boolean(trimmedLink) || false,
        streamingMode: effectiveMode,
        externalFileId: primaryClassified?.externalFileId,
        streamUrl: '',
        videoSources: [],
        updatedAt: new Date().toISOString()
      };

      const existingMovieRecord = movies.find((m) => m.id === movieToSave.id);
      const previouslyHadPlaybackSource = existingMovieRecord
        ? hasConfiguredPlaybackSource(existingMovieRecord)
        : false;
      const wasUnreleased =
        existingMovieRecord?.releaseStatus === 'unreleased' ||
        editingMovie.releaseStatus === 'unreleased';
      const wasUnavailableBeforeSave = wasUnreleased || !previouslyHadPlaybackSource;
      const nextReleaseStatus: 'available' | 'unreleased' = trimmedLink
        ? 'available'
        : editingMovie.releaseStatus === 'unreleased'
          ? 'unreleased'
          : 'available';
      movieToSave.releaseStatus = nextReleaseStatus;
      if (trimmedLink && wasUnavailableBeforeSave) {
        movieToSave.releasedAt = new Date().toISOString();
      }
      const wasAlreadyPublished =
        Boolean(existingMovieRecord) && existingMovieRecord?.status !== 'draft';

      await onSaveMovie(movieToSave);
      void logAdminActivity({
        action: existingMovieRecord ? 'update_movie' : 'create_movie',
        category: 'content',
        targetId: movieToSave.id,
        summary: `${existingMovieRecord ? 'Updated' : 'Published'} movie "${movieToSave.title}" (${statusToSave}, ${nextReleaseStatus})`
      });

      if (trimmedLink) {
        await saveMovieStreamingConfig(movieToSave, {
          providerName: primaryClassified?.providerName,
          streamUrl: trimmedLink,
          streamTypeOverride: verifiedStreamType,
          backupStreamUrl: trimmedBackup || undefined,
          enabled: true,
          previousReleaseStatus: wasUnreleased ? 'unreleased' : 'available',
          previousHadPlaybackSource: previouslyHadPlaybackSource
        });
        await onRefreshMovies?.();
      } else if (hadExistingStreamConfig) {
        await removeStreamingSource(movieToSave);
        await onRefreshMovies?.();
      }

      if (statusToSave === 'published' && !wasAlreadyPublished) {
        void triggerAutoPublishNotificationIfEnabled(movieToSave, 'movie');
      }

      setErrorMessage(null);
      showToast(
        trimmedLink && wasUnavailableBeforeSave
          ? `"${movieToSave.title}" is now Available! Subscribed users have been notified.`
          : !trimmedLink
            ? `"${movieToSave.title}" saved — Notify Me When Available is active automatically until a Watch Link is added.`
            : statusToSave === 'published'
              ? `"${movieToSave.title}" published!`
              : `"${movieToSave.title}" saved as draft.`
      );
      handleCloseModal();
    } catch (err: any) {
      setFormError(`Save failed: ${err.message || 'Permission denied'}`);
    } finally {
      setIsSaving(false);
    }
  };

  const handleTogglePublishStatus = async (movie: MovieItem) => {
    const nextStatus: 'published' | 'draft' = movie.status === 'draft' ? 'published' : 'draft';
    try {
      const updated: MovieItem = {
        ...movie,
        status: nextStatus,
        publishingStatus: nextStatus,
        updatedAt: new Date().toISOString()
      };
      await onSaveMovie(updated);
      if (nextStatus === 'published') {
        void triggerAutoPublishNotificationIfEnabled(updated, 'movie');
      }
      showToast(`"${movie.title}" is now ${nextStatus}.`);
    } catch (err: any) {
      setErrorMessage(`Update failed: ${err.message || 'Permission denied'}`);
    }
  };

  const handleConfirmDelete = async () => {
    if (!isDeletingId) return;
    try {
      const target = movies.find((m) => m.id === isDeletingId);
      await onRemoveMovie(isDeletingId);
      void logAdminActivity({
        action: 'delete_movie',
        category: 'content',
        targetId: isDeletingId,
        summary: `Deleted movie "${target?.title || isDeletingId}"`
      });
      setErrorMessage(null);
      showToast('Movie deleted successfully');
      setIsDeletingId(null);
    } catch (err: any) {
      setErrorMessage(`Delete error: ${err.message || 'Permission denied'}`);
    }
  };

  const availableLanguages = Array.from(
    new Set([
      ...languagesList.filter(l => l !== 'All'),
      'English',
      'Japanese',
      'Spanish',
      'French',
      'Korean',
      'German',
      'Hindi',
      'Italian'
    ])
  );

  return (
    <div className="flex flex-col gap-6">
      {/* Toast Notification */}
      {toastMessage && (
        <div className="fixed top-20 right-6 z-50 p-4 rounded-2xl bg-emerald-600 text-white font-bold text-xs shadow-2xl flex items-center gap-2 animate-in fade-in duration-200">
          <Check className="w-4 h-4" />
          <span>{toastMessage}</span>
        </div>
      )}

      {errorMessage && (
        <div className="p-4 rounded-2xl bg-red-600/10 border border-red-500/30 text-red-400 text-xs flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{errorMessage}</span>
          </div>
          <button onClick={() => setErrorMessage(null)} className="p-1 hover:bg-white/10 rounded-lg">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Header & Primary Add Movie CTA (Matching Panel 2) */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-extrabold cv-admin-text-main tracking-tight flex items-center gap-2.5 font-space-grotesk">
            <div className="w-9 h-9 rounded-xl bg-purple-500/20 border border-purple-500/30 flex items-center justify-center text-[#8B5CF6]">
              <Film className="w-5 h-5" />
            </div>
            <span>Content Management</span>
          </h2>
          <p className="text-xs cv-admin-text-muted mt-1 font-inter">
            Manage all your movies, TV series and content in one place.
          </p>
        </div>

        <button
          onClick={handleStartCreate}
          className="px-5 py-2.5 rounded-xl cv-admin-btn-primary font-bold text-xs flex items-center gap-2 transition-all shrink-0 cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>Add New Content</span>
        </button>
      </div>

      {/* Filter & Search Bar (Matching Panel 2) */}
      <div className="p-4 rounded-2xl cv-admin-card flex flex-col lg:flex-row items-center justify-between gap-4">
        <div className="relative flex-1 w-full">
          <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 cv-admin-text-muted" />
          <input
            type="text"
            placeholder="Search movies by title, year..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full cv-admin-input rounded-xl pl-10 pr-4 py-2.5 text-xs transition-colors"
          />
        </div>

        <div className="flex items-center gap-2.5 w-full lg:w-auto flex-wrap">
          {/* Status Dropdown */}
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as any)}
            className="cv-admin-input rounded-xl px-3 py-2.5 text-xs cursor-pointer"
          >
            <option value="all">All Status</option>
            <option value="published">Published</option>
            <option value="draft">Draft</option>
            <option value="unreleased">No Watch Link / Notify Me</option>
          </select>

          {/* Category Dropdown */}
          <select
            value={selectedCategoryFilter}
            onChange={(e) => setSelectedCategoryFilter(e.target.value)}
            className="cv-admin-input rounded-xl px-3 py-2.5 text-xs cursor-pointer"
          >
            <option value="all">All Categories</option>
            {ADMIN_GENRE_OPTIONS.map((g) => (
              <option key={g} value={g}>{g}</option>
            ))}
          </select>

          <button
            type="button"
            className="px-3 py-2.5 rounded-xl cv-admin-btn-secondary text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            <SlidersHorizontal className="w-3.5 h-3.5 cv-admin-text-muted" />
            <span>Filter</span>
          </button>

          {/* View Mode Toggle (Grid / Table) */}
          <div className="flex items-center gap-1 cv-admin-surface border p-1 rounded-xl ml-auto lg:ml-0">
            <button
              type="button"
              onClick={() => setViewMode('grid')}
              title="Grid View"
              className={`p-1.5 rounded-lg transition-colors cursor-pointer ${
                viewMode === 'grid' ? 'bg-[#8B5CF6] text-white cv-admin-keep-white shadow-sm' : 'cv-admin-text-muted hover:cv-admin-text-main'
              }`}
            >
              <LayoutGrid className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setViewMode('table')}
              title="Table View"
              className={`p-1.5 rounded-lg transition-colors cursor-pointer ${
                viewMode === 'table' ? 'bg-[#8B5CF6] text-white cv-admin-keep-white shadow-sm' : 'cv-admin-text-muted hover:cv-admin-text-main'
              }`}
            >
              <List className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>

      {/* Movies Management List (Panel 2 Card Grid + Table Toggle) */}
      {viewMode === 'grid' ? (
        <div>
          {filteredMovies.length === 0 ? (
            <div className="p-12 text-center text-slate-400 text-xs cv-admin-card rounded-3xl border border-white/10">
              No movies found. Click <strong className="text-white">Add New Content</strong> to publish your first title.
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
              {filteredMovies.map(movie => {
                const isDraft = movie.status === 'draft';
                return (
                  <div
                    key={movie.id}
                    className="group relative flex flex-col justify-between rounded-2xl cv-admin-card border border-white/10 p-3 hover:border-[#8B5CF6]/50 transition-all shadow-md"
                  >
                    <div className="flex flex-col gap-2.5">
                      {/* Portrait Poster Container */}
                      <div className="relative w-full aspect-[3/4] rounded-xl overflow-hidden bg-slate-900 border border-white/10">
                        {movie.posterUrl ? (
                          <img
                            src={movie.posterUrl}
                            alt={movie.title}
                            className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                            referrerPolicy="no-referrer"
                          />
                        ) : (
                          <div className="w-full h-full flex items-center justify-center text-slate-500">
                            <Film className="w-8 h-8" />
                          </div>
                        )}
                      </div>

                      {/* Title & Year · Genre */}
                      <div className="flex flex-col min-w-0">
                        <h3 className="font-bold cv-admin-text-main text-sm font-space-grotesk truncate" title={movie.title}>
                          {movie.title}
                        </h3>
                        <div className="text-[11px] cv-admin-text-muted truncate">
                          {movie.releaseYear || '2023'} · {(movie.genres || []).slice(0, 1).join(', ') || 'Action'}
                        </div>
                      </div>

                      {/* Published / Draft / Release Status Pill Badges */}
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <button
                          type="button"
                          onClick={() => handleTogglePublishStatus(movie)}
                          title="Click to toggle publish status"
                          className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-bold border transition-colors cursor-pointer ${
                            isDraft
                              ? 'bg-amber-500/15 border-amber-500/30 text-amber-500'
                              : 'bg-emerald-500/15 border-emerald-500/30 text-emerald-500'
                          }`}
                        >
                          <span>◆</span>
                          <span className="capitalize">{movie.status || 'Published'}</span>
                        </button>
                        {isMovieUnreleased(movie) && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#7C3AED]/20 border border-[#8B5CF6]/45 text-[#C4B5FD]">
                            <Bell className="w-2.5 h-2.5" />
                            <span>Unreleased</span>
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Circular Action Buttons Row (Eye Preview, Pencil Edit, Trash Delete) */}
                    <div className="flex items-center justify-between pt-3 mt-2 border-t border-white/10">
                      <button
                        type="button"
                        onClick={() => onPreviewMovie?.(movie)}
                        title="Preview Movie"
                        className="w-8 h-8 rounded-full cv-admin-surface border hover:bg-[#6366F1] cv-admin-text-muted hover:text-white flex items-center justify-center transition-colors cursor-pointer"
                      >
                        <Eye className="w-3.5 h-3.5" />
                      </button>

                      <button
                        type="button"
                        onClick={() => handleStartEdit(movie)}
                        title="Edit Movie"
                        className="w-8 h-8 rounded-full cv-admin-surface border hover:bg-[#8B5CF6] cv-admin-text-muted hover:text-white flex items-center justify-center transition-colors cursor-pointer"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                      </button>

                      <button
                        type="button"
                        onClick={() => setIsDeletingId(movie.id)}
                        title="Delete Movie"
                        className="w-8 h-8 rounded-full cv-admin-surface border hover:bg-red-500/20 cv-admin-text-muted hover:text-red-500 flex items-center justify-center transition-colors cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      ) : (
        <div className="rounded-3xl cv-admin-card overflow-hidden">
          <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="cv-admin-text-muted uppercase tracking-wider cv-admin-surface border-b border-white/10 text-[10px]">
              <tr>
                <th className="px-6 py-4">Poster &amp; Movie Title</th>
                <th className="px-4 py-4">Publish Status</th>
                <th className="px-4 py-4">TeraBox / Streaming Link</th>
                <th className="px-6 py-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5">
              {filteredMovies.length === 0 ? (
                <tr>
                  <td colSpan={4} className="px-6 py-14 text-center cv-admin-text-muted text-xs">
                    No movies found. Click <strong className="cv-admin-text-main">Add Movie</strong> to upload a poster and publish your first title.
                  </td>
                </tr>
              ) : (
                filteredMovies.map(movie => {
                  const hasStream = Boolean(
                    movie.hasStreamingSource ||
                    movie.streamUrl ||
                    (movie.videoSources && movie.videoSources.length > 0)
                  );
                  const isDraft = movie.status === 'draft';

                  return (
                    <tr key={movie.id} className="hover:bg-white/5 transition-colors">
                      <td className="px-6 py-4">
                        <div className="flex items-center gap-3.5">
                          {movie.posterUrl ? (
                            <img
                              src={movie.posterUrl}
                              alt={movie.title}
                              className="w-11 h-16 rounded-lg object-cover shrink-0 bg-slate-900 border border-white/10"
                              referrerPolicy="no-referrer"
                            />
                          ) : (
                            <div className="w-11 h-16 rounded-lg bg-slate-900 border border-white/10 flex items-center justify-center shrink-0">
                              <Film className="w-4 h-4 text-slate-500" />
                            </div>
                          )}
                          <div className="min-w-0">
                            <div className="font-bold cv-admin-text-main text-sm truncate">{movie.title}</div>
                            <div className="text-[11px] cv-admin-text-muted mt-0.5">
                              {movie.releaseYear} · {(movie.genres || []).join(', ') || 'Movies'}
                            </div>
                          </div>
                        </div>
                      </td>

                      <td className="px-4 py-4">
                        <div className="flex flex-col items-start gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleTogglePublishStatus(movie)}
                            title={isDraft ? 'Click to Publish' : 'Click to Unpublish (Draft)'}
                            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-semibold border transition-colors ${
                              isDraft
                                ? 'bg-amber-500/15 text-amber-500 border-amber-500/30 hover:bg-amber-500/25'
                                : 'bg-emerald-500/15 text-emerald-500 border-emerald-500/30 hover:bg-emerald-500/25'
                            }`}
                          >
                            {isDraft ? <EyeOff className="w-3 h-3" /> : <Globe className="w-3 h-3" />}
                            <span className="capitalize">{movie.status || 'published'}</span>
                          </button>
                          <span
                            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold border ${
                              isMovieUnreleased(movie)
                                ? 'bg-[#7C3AED]/20 text-[#C4B5FD] border-[#8B5CF6]/40'
                                : 'bg-sky-500/10 text-sky-400 border-sky-500/25'
                            }`}
                          >
                            {isMovieUnreleased(movie) && <Bell className="w-2.5 h-2.5" />}
                            <span>{isMovieUnreleased(movie) ? 'Unreleased' : 'Available'}</span>
                          </span>
                        </div>
                      </td>

                      <td className="px-4 py-4">
                        {hasStream ? (
                          <button
                            type="button"
                            onClick={() => onConfigureStreaming?.(movie.id)}
                            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-500 border border-emerald-500/30 font-mono text-[11px] transition-colors cursor-pointer"
                          >
                            {movie.streamingMode === 'terabox_share' || movie.streamingMode === 'external_share' ? (
                              <ExternalLink className="w-3.5 h-3.5" />
                            ) : (
                              <Video className="w-3.5 h-3.5" />
                            )}
                            <span>
                              {movie.streamingMode === 'terabox_share'
                                ? 'TeraBox Link Set'
                                : movie.streamingMode === 'embed'
                                  ? 'Embed Link Set'
                                  : movie.streamingMode === 'external_share'
                                    ? 'External Link Set'
                                    : 'Stream Configured'}
                            </span>
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => onConfigureStreaming?.(movie.id)}
                            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl cv-admin-btn-secondary hover:border-[#8B5CF6]/45 text-[11px] font-mono transition-colors cursor-pointer"
                          >
                            <Link2 className="w-3.5 h-3.5 text-[#8B5CF6]" />
                            <span>Add TeraBox Link</span>
                          </button>
                        )}
                      </td>

                      <td className="px-6 py-4 text-right">
                        <div className="flex items-center justify-end gap-2">
                          {onPreviewMovie && (
                            <button
                              onClick={() => onPreviewMovie(movie)}
                              title="Preview Public Movie Page"
                              className="p-2 rounded-xl cv-admin-btn-secondary transition-colors cursor-pointer"
                            >
                              <Eye className="w-4 h-4" />
                            </button>
                          )}
                          {onConfigureStreaming && (
                            <button
                              onClick={() => onConfigureStreaming(movie.id)}
                              title="Configure TeraBox / Streaming Link"
                              className="p-2 rounded-xl bg-indigo-500/15 hover:bg-indigo-500/25 border border-indigo-500/25 text-[#8B5CF6] transition-colors cursor-pointer"
                            >
                              <Video className="w-4 h-4" />
                            </button>
                          )}
                          <button
                            onClick={() => handleStartEdit(movie)}
                            aria-label="Edit movie"
                            title="Edit Movie"
                            className="p-2 rounded-xl cv-admin-btn-secondary transition-colors cursor-pointer"
                          >
                            <Edit3 className="w-4 h-4" />
                          </button>
                          <button
                            onClick={() => setIsDeletingId(movie.id)}
                            aria-label="Delete movie"
                            title="Delete Movie"
                            className="p-2 rounded-xl cv-admin-btn-danger transition-colors cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
          </div>
        </div>
      )}

      {/* Simple Add / Edit Movie Modal */}
      {editingMovie && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xl flex items-center justify-center p-0 sm:p-4 overflow-y-auto animate-in fade-in duration-200">
          <div className="relative w-full max-w-2xl cv-admin-card rounded-none sm:rounded-3xl border-0 sm:border p-4 sm:p-8 shadow-2xl min-h-screen sm:min-h-0 max-h-screen sm:max-h-[92vh] my-auto flex flex-col gap-4 sm:gap-5">
            <div className="flex items-center justify-between pb-3 sm:pb-4 border-b border-white/10 shrink-0">
              <div className="flex items-center gap-2.5 min-w-0 flex-wrap">
                <div className="flex items-center gap-2">
                  <Film className="w-5 h-5 text-[#8B5CF6] shrink-0" />
                  <h3 className="text-lg sm:text-xl font-bold cv-admin-text-main font-space-grotesk truncate">
                    {editingMovie.title ? `Edit "${editingMovie.title}"` : 'Add New Movie'}
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setIsMetadataFetcherOpen(true)}
                  className="px-3 py-1.5 rounded-xl bg-indigo-500/15 hover:bg-indigo-500/25 border border-indigo-500/30 text-[#8B5CF6] text-xs font-bold flex items-center gap-1.5 transition-colors shadow-sm cursor-pointer"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>Auto-Fetch Metadata</span>
                </button>
              </div>

              <button
                onClick={handleCloseModal}
                className="p-2.5 rounded-full cv-admin-btn-secondary shrink-0 min-h-[42px] min-w-[42px] flex items-center justify-center cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {formError && (
              <div className="p-3.5 rounded-2xl bg-red-500/15 border border-red-500/30 text-red-400 text-xs flex items-center justify-between gap-2 shrink-0">
                <div className="flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{formError}</span>
                </div>
                <button type="button" onClick={() => setFormError(null)}>
                  <X className="w-4 h-4" />
                </button>
              </div>
            )}

            <form onSubmit={(e) => handleSaveForm(e, 'published')} className="flex flex-col gap-5 flex-1 overflow-y-auto pr-1 pb-4">
              {/* Live Metadata & Poster Card Preview Strip */}
              {(editingMovie.title || editingMovie.posterUrl || editingMovie.dataSource?.sourceId) && (
                <div className="p-3.5 rounded-2xl cv-admin-surface border flex items-start gap-3.5">
                  <div className="w-16 h-24 rounded-xl overflow-hidden bg-slate-900 border border-white/10 shrink-0 flex items-center justify-center">
                    {editingMovie.posterUrl ? (
                      <img
                        src={editingMovie.posterUrl}
                        alt={editingMovie.title || 'Poster preview'}
                        className="w-full h-full object-cover"
                        referrerPolicy="no-referrer"
                      />
                    ) : (
                      <div className="text-center p-1 text-[9px] cv-admin-text-muted">No Poster</div>
                    )}
                  </div>
                  <div className="flex-1 min-w-0 space-y-1">
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <span className="text-xs font-extrabold cv-admin-text-main truncate">
                        {editingMovie.title || 'Untitled Movie'}
                      </span>
                      {editingMovie.dataSource?.provider && (
                        <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-500 border border-emerald-500/25">
                          {editingMovie.dataSource.provider.toUpperCase()} · {editingMovie.dataSource.sourceId}
                        </span>
                      )}
                    </div>
                    <div className="text-[11px] cv-admin-text-muted">
                      {[
                        editingMovie.releaseDate || editingMovie.releaseYear || 'Year N/A',
                        editingMovie.language || 'Language N/A',
                        editingMovie.countryOfOrigin
                      ]
                        .filter(Boolean)
                        .join(' · ')}
                    </div>
                    <div className="flex items-center gap-2 pt-1 flex-wrap">
                      <button
                        type="button"
                        onClick={() => posterSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' })}
                        className="px-2.5 py-1 rounded-lg cv-admin-btn-secondary text-[11px] font-semibold cursor-pointer"
                      >
                        Replace Poster
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setShowOptionalDetails(true);
                          setTimeout(() => optionalDetailsRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 80);
                        }}
                        className="px-2.5 py-1 rounded-lg cv-admin-btn-secondary text-[11px] font-semibold cursor-pointer"
                      >
                        Edit Details
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          watchLinkInputRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
                          watchLinkInputRef.current?.focus();
                        }}
                        className="px-2.5 py-1 rounded-lg cv-admin-btn-success text-[11px] font-semibold cursor-pointer"
                      >
                        Add Watch Link
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {/* 1. Movie Title */}
              <div className="flex flex-col gap-1.5">
                <label className="text-xs font-bold cv-admin-text-main uppercase tracking-wider">
                  1. Movie Title <span className="text-[#8B5CF6]">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={editingMovie.title || ''}
                  onChange={(e) => setEditingMovie({ ...editingMovie, title: e.target.value })}
                  className="cv-admin-input rounded-xl px-4 py-3 text-sm"
                  placeholder="Enter movie title..."
                />
              </div>

              {/* Release Status (Available vs Unreleased / Notify Me) */}
              <div className="flex flex-col gap-2.5 p-4 rounded-2xl cv-admin-surface border">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <div className="flex items-center gap-2">
                    <Bell className="w-4 h-4 text-[#8B5CF6]" />
                    <label className="text-xs font-bold cv-admin-text-main uppercase tracking-wider">
                      Release Status
                    </label>
                  </div>
                  <span
                    className={`text-[10px] font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-full border ${
                      editingMovie.releaseStatus === 'unreleased'
                        ? 'bg-[#7C3AED]/20 border-[#8B5CF6]/45 text-[#C4B5FD]'
                        : 'bg-emerald-500/15 border-emerald-500/35 text-emerald-400'
                    }`}
                  >
                    {editingMovie.releaseStatus === 'unreleased' ? 'Notify Me Active' : 'Watch Now Ready'}
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    data-testid="admin-release-status-available"
                    onClick={() => setEditingMovie({ ...editingMovie, releaseStatus: 'available' })}
                    className={`px-3.5 py-2.5 rounded-xl text-xs font-bold border transition-all flex items-center justify-center gap-2 cursor-pointer ${
                      editingMovie.releaseStatus !== 'unreleased'
                        ? 'bg-emerald-500/20 border-emerald-500/50 text-emerald-300 shadow-sm'
                        : 'cv-admin-btn-secondary opacity-75'
                    }`}
                  >
                    <Check className="w-3.5 h-3.5" />
                    <span>Available</span>
                  </button>
                  <button
                    type="button"
                    data-testid="admin-release-status-unreleased"
                    onClick={() => setEditingMovie({ ...editingMovie, releaseStatus: 'unreleased' })}
                    className={`px-3.5 py-2.5 rounded-xl text-xs font-bold border transition-all flex items-center justify-center gap-2 cursor-pointer ${
                      editingMovie.releaseStatus === 'unreleased'
                        ? 'bg-[#7C3AED]/30 border-[#A78BFA]/70 text-white shadow-sm'
                        : 'cv-admin-btn-secondary opacity-75'
                    }`}
                  >
                    <Bell className="w-3.5 h-3.5" />
                    <span>Unreleased</span>
                  </button>
                </div>

                <p className="text-[11px] cv-admin-text-muted leading-relaxed">
                  Availability is detected automatically from each movie&apos;s Watch Link — movies without a playback source automatically display &quot;Notify Me When Available&quot; (no manual tagging required). Adding a valid Watch Link switches it to Watch Now and notifies all subscribers.
                </p>
              </div>

              {/* 2. Dedicated Genre Selection System */}
              <div className="flex flex-col gap-3 p-4 rounded-2xl cv-admin-surface border">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <div className="flex items-center gap-2">
                    <Tag className="w-4 h-4 text-[#8B5CF6]" />
                    <label className="text-xs font-bold cv-admin-text-main uppercase tracking-wider">
                      2. Movie Genres
                    </label>
                    <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full cv-admin-card cv-admin-text-muted border">
                      {(editingMovie.genres || []).length} selected
                    </span>
                  </div>

                  {(editingMovie.genres || []).length > 0 && (
                    <button
                      type="button"
                      onClick={handleClearAllGenres}
                      className="text-[11px] cv-admin-text-muted hover:text-[#8B5CF6] font-semibold transition-colors cursor-pointer"
                    >
                      Clear all genres
                    </button>
                  )}
                </div>

                <p className="text-[11px] cv-admin-text-muted">
                  Click any genre chip to toggle selection. You can select multiple genres to categorize this title.
                </p>

                {/* Active Selected Tags Strip */}
                {(editingMovie.genres || []).length > 0 && (
                  <div className="flex items-center gap-1.5 flex-wrap pt-0.5 pb-1">
                    {(editingMovie.genres || []).map(g => (
                      <span
                        key={g}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#8B5CF6] text-white cv-admin-keep-white text-xs font-bold shadow-sm"
                      >
                        <span>{g}</span>
                        <button
                          type="button"
                          onClick={() => handleRemoveGenre(g)}
                          title={`Remove ${g}`}
                          className="w-3.5 h-3.5 flex items-center justify-center rounded-full bg-black/30 hover:bg-black/60 text-white transition-colors"
                        >
                          <X className="w-2.5 h-2.5" />
                        </button>
                      </span>
                    ))}
                  </div>
                )}

                {/* Multi-Select Chip Grid */}
                <div className="flex items-center gap-1.5 flex-wrap pt-0.5">
                  {Array.from(new Set([...ADMIN_GENRE_OPTIONS, ...(editingMovie.genres || [])])).map(g => {
                    const isSelected = (editingMovie.genres || []).includes(g);
                    return (
                      <button
                        key={g}
                        type="button"
                        onClick={() => handleToggleGenre(g)}
                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold transition-all cursor-pointer ${
                          isSelected
                            ? 'cv-admin-btn-primary scale-[1.02]'
                            : 'cv-admin-btn-secondary'
                        }`}
                      >
                        {isSelected && <Check className="w-3 h-3 text-white" />}
                        <span>{g}</span>
                      </button>
                    );
                  })}
                </div>

                {/* Add Custom Genre Tag */}
                <div className="flex items-center gap-2 pt-2 border-t border-white/5">
                  <input
                    type="text"
                    value={customGenreInput}
                    onChange={(e) => setCustomGenreInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleAddCustomGenre();
                      }
                    }}
                    placeholder="Add custom genre tag (e.g. Anime, Superhero)..."
                    className="flex-1 cv-admin-input rounded-xl px-3 py-2 text-xs"
                  />
                  <button
                    type="button"
                    onClick={handleAddCustomGenre}
                    disabled={!customGenreInput.trim()}
                    className="px-3.5 py-2 rounded-xl cv-admin-btn-secondary disabled:opacity-40 text-xs font-semibold transition-colors flex items-center gap-1.5 shrink-0 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add Tag</span>
                  </button>
                </div>
              </div>

              {/* 3. Dedicated Movie Description Field */}
              <div className="flex flex-col gap-2 p-4 rounded-2xl cv-admin-surface border">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <div className="flex items-center gap-2">
                    <AlignLeft className="w-4 h-4 text-[#8B5CF6]" />
                    <label className="text-xs font-bold cv-admin-text-main uppercase tracking-wider">
                      3. Movie Description &amp; Synopsis
                    </label>
                  </div>

                  {editingMovie.synopsis && (
                    <button
                      type="button"
                      onClick={() => setEditingMovie({ ...editingMovie, synopsis: '' })}
                      className="text-[11px] cv-admin-text-muted hover:text-[#8B5CF6] font-semibold transition-colors cursor-pointer"
                    >
                      Clear description
                    </button>
                  )}
                </div>

                <p className="text-[11px] cv-admin-text-muted">
                  Large multi-paragraph editor. Preserves line breaks, paragraph separations, and narrative formatting when saved.
                </p>

                <textarea
                  rows={6}
                  value={editingMovie.synopsis || ''}
                  onChange={(e) => setEditingMovie({ ...editingMovie, synopsis: e.target.value })}
                  className="w-full cv-admin-input rounded-xl p-3.5 text-sm leading-relaxed resize-y min-h-[140px] whitespace-pre-wrap font-sans"
                  placeholder="Write the full movie synopsis...&#10;&#10;Paragraph 1: Overview of the story and main characters.&#10;&#10;Paragraph 2: The turning point, stakes, and cinematic experience."
                />

                <div className="flex items-center justify-between text-[11px] cv-admin-text-muted pt-1">
                  <span>Formatting and line breaks are preserved on the movie page.</span>
                  <span className="font-mono">
                    {(editingMovie.synopsis || '').length} characters ·{' '}
                    {(editingMovie.synopsis || '').trim()
                      ? (editingMovie.synopsis || '').trim().split(/\n\s*\n/).length
                      : 0}{' '}
                    paragraphs
                  </span>
                </div>
              </div>

              {/* 4. Movie Duration & Movie Language Customization */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 p-4 rounded-2xl cv-admin-surface border">
                {/* Movie Duration */}
                <div className="flex flex-col gap-1.5">
                  <div className="flex items-center gap-2">
                    <Clock className="w-4 h-4 text-[#8B5CF6]" />
                    <label className="text-xs font-bold cv-admin-text-main uppercase tracking-wider">
                      4. Movie Duration
                    </label>
                  </div>
                  <p className="text-[11px] cv-admin-text-muted">
                    Manual runtime entry (e.g. 2h 18m, 1h 45m).
                  </p>
                  <input
                    type="text"
                    value={editingMovie.duration || ''}
                    onChange={(e) => setEditingMovie({ ...editingMovie, duration: e.target.value })}
                    placeholder="e.g. 2h 18m"
                    className="cv-admin-input rounded-xl px-4 py-2.5 text-xs"
                  />
                </div>

                {/* Movie Language */}
                <div className="flex flex-col gap-1.5">
                  <div className="flex items-center gap-2">
                    <Globe className="w-4 h-4 text-[#8B5CF6]" />
                    <label className="text-xs font-bold cv-admin-text-main uppercase tracking-wider">
                      5. Movie Language
                    </label>
                  </div>
                  <p className="text-[11px] cv-admin-text-muted">
                    Manual text entry (e.g. English, Hindi, Urdu, Korean, Japanese). No forced dropdown.
                  </p>
                  <input
                    type="text"
                    value={editingMovie.language || ''}
                    onChange={(e) => setEditingMovie({ ...editingMovie, language: e.target.value })}
                    placeholder="e.g. English, Hindi, Urdu, Korean, Japanese..."
                    list="admin-language-suggestions"
                    className="cv-admin-input rounded-xl px-4 py-2.5 text-xs"
                  />
                  <datalist id="admin-language-suggestions">
                    {availableLanguages.map(lang => (
                      <option key={lang} value={lang} />
                    ))}
                    <option value="Urdu" />
                    <option value="Korean" />
                    <option value="Japanese" />
                    <option value="Hindi" />
                    <option value="Spanish" />
                    <option value="French" />
                    <option value="German" />
                    <option value="Italian" />
                    <option value="Chinese" />
                    <option value="Tamil" />
                    <option value="Telugu" />
                    <option value="Punjabi" />
                    <option value="Arabic" />
                    <option value="Russian" />
                    <option value="Turkish" />
                  </datalist>
                </div>
              </div>

              {/* 6. Movie Poster Image Upload */}
              <div ref={posterSectionRef} className="flex flex-col gap-1.5">
                <label className="text-xs font-bold cv-admin-text-main uppercase tracking-wider">
                  6. Movie Poster Image Upload / Replacement
                </label>
                <ImageUploadField
                  label="Movie Poster (JPG, PNG, WebP)"
                  folder="posters"
                  contentId={editingMovie.id || 'movie'}
                  value={editingMovie.posterUrl || ''}
                  publicId={editingMovie.posterPublicId}
                  onChange={(url) => setEditingMovie(prev => (prev ? { ...prev, posterUrl: url } : prev))}
                  onPublicIdChange={(pubId) => setEditingMovie(prev => (prev ? { ...prev, posterPublicId: pubId } : prev))}
                  onUploadStateChange={setPosterUploadState}
                  aspect="poster"
                />
              </div>

              {/* 6b. Homepage Hero Banner Image Upload */}
              <div className="flex flex-col gap-2.5 p-4 rounded-2xl cv-admin-surface border">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <label className="text-xs font-bold cv-admin-text-main uppercase tracking-wider">
                    Hero Banner Image (Wide 3:1 · Optional)
                  </label>
                  <label className="flex items-center gap-2 cursor-pointer text-xs cv-admin-text-main">
                    <input
                      type="checkbox"
                      checked={editingMovie.heroFeatured || false}
                      onChange={(e) => setEditingMovie({ ...editingMovie, heroFeatured: e.target.checked })}
                      className="accent-[#8B5CF6] rounded"
                    />
                    <span className="font-semibold text-[11px] text-amber-500">Pin to Hero Banner</span>
                  </label>
                </div>
                <p className="text-[11px] cv-admin-text-muted">
                  Upload a dedicated wide landscape banner (recommended ~3:1 ratio, e.g. 1500×500) for the homepage Hero slider. Preview, replace, or remove anytime.
                </p>
                <ImageUploadField
                  label="Custom Hero Banner (3:1 Landscape)"
                  folder="hero_banners"
                  contentId={editingMovie.id || 'movie'}
                  value={editingMovie.heroBannerUrl || ''}
                  publicId={editingMovie.heroBannerPublicId}
                  onChange={(url) => setEditingMovie(prev => (prev ? { ...prev, heroBannerUrl: url } : prev))}
                  onPublicIdChange={(pubId) => setEditingMovie(prev => (prev ? { ...prev, heroBannerPublicId: pubId } : prev))}
                  onUploadStateChange={setHeroBannerUploadState}
                  aspect="banner"
                />
              </div>

              {/* 7. Video / Streaming Link & Optional Backup */}
              <div className="flex flex-col gap-3 p-4 rounded-2xl cv-admin-surface border">
                <div className="flex items-center justify-between gap-2">
                  <label className="text-xs font-bold cv-admin-text-main uppercase tracking-wider">
                    7. Watch Link (Manual Authorized URL)
                  </label>
                  {teraboxLink && (
                    <button
                      type="button"
                      onClick={() => {
                        setTeraboxLink('');
                        setVerifiedStreamType(undefined);
                        setLinkInspection(null);
                      }}
                      className="text-[11px] cv-admin-text-muted hover:text-[#8B5CF6] transition-colors cursor-pointer"
                    >
                      Clear link
                    </button>
                  )}
                </div>

                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    ref={watchLinkInputRef}
                    type="url"
                    value={teraboxLink}
                    onChange={(e) => {
                      setTeraboxLink(e.target.value);
                      setVerifiedStreamType(undefined);
                      setLinkInspection(null);
                    }}
                    disabled={loadingStreamLink}
                    placeholder="https://.../movie.m3u8, .mp4, Google Drive sharing URL, YouTube/Vimeo embed, or TeraBox link"
                    className="flex-1 cv-admin-input rounded-xl px-4 py-3 text-xs font-mono"
                  />
                  <button
                    type="button"
                    disabled={!teraboxLink.trim() || isInspectingLink || loadingStreamLink}
                    onClick={handleInspectMovieLink}
                    className="px-4 py-2.5 rounded-xl cv-admin-btn-secondary disabled:opacity-40 text-xs font-semibold flex items-center justify-center gap-1.5 shrink-0 transition-colors cursor-pointer"
                  >
                    <Activity className="w-3.5 h-3.5 text-[#8B5CF6]" />
                    <span>{isInspectingLink ? 'Checking...' : 'Check Link'}</span>
                  </button>
                </div>

                {loadingStreamLink ? (
                  <span className="text-[11px] cv-admin-text-muted font-mono">Loading saved link...</span>
                ) : linkPreview ? (() => {
                  const isDrive =
                    linkPreview.providerKey === 'google_drive' ||
                    Boolean(linkPreview.externalFileId);
                  const isFileHost = linkPreview.providerKey === 'filehost';
                  const driveChecked = Boolean(linkInspection?.checkedOnServer);
                  const driveFailed = driveChecked && linkInspection?.playable === false;
                  const driveProcessing = driveChecked && Boolean(linkInspection?.stillProcessing);
                  const tone =
                    !linkPreview.valid || (driveFailed && !driveProcessing)
                      ? 'bg-red-500/10 border-red-500/40 text-red-400'
                      : driveProcessing
                        ? 'bg-amber-500/10 border-amber-500/40 text-amber-500'
                        : linkPreview.mode === 'terabox_share' || linkPreview.mode === 'external_share'
                          ? 'bg-purple-500/10 border-purple-500/30 text-purple-400'
                          : linkPreview.mode === 'embed'
                            ? 'bg-sky-500/10 border-sky-500/30 text-sky-400'
                            : 'bg-emerald-500/10 border-emerald-500/30 text-emerald-500';
                  const statusText = !linkPreview.valid
                    ? 'Unsupported'
                    : driveFailed
                      ? isFileHost
                        ? linkInspection?.fileHostStatus === 'embed_blocked'
                          ? 'Embed Blocked'
                          : linkInspection?.fileHostStatus === 'signed_link_error'
                            ? 'Signed Link Error'
                            : linkInspection?.fileHostStatus === 'not_found'
                              ? 'Unavailable (404)'
                              : linkInspection?.fileHostStatus === 'restricted'
                                ? 'Access Restricted'
                                : linkInspection?.fileHostStatus === 'processing'
                                  ? 'Still Processing'
                                  : linkInspection?.fileHostStatus === 'non_video'
                                    ? 'Non-Video File'
                                    : 'Unavailable'
                        : linkInspection?.driveStatus === 'restricted'
                          ? 'Access Restricted'
                          : linkInspection?.driveStatus === 'not_found'
                            ? 'Unavailable (404)'
                            : linkInspection?.driveStatus === 'quota_exceeded'
                              ? 'Quota Exceeded'
                              : linkInspection?.driveStatus === 'processing'
                                ? 'Still Processing'
                                : 'Unavailable'
                      : isDrive && driveChecked && linkInspection?.playable
                        ? 'Accessible · Embedded Player'
                        : isDrive
                          ? 'Official Preview Embed'
                          : isFileHost && driveChecked && linkInspection?.playable
                            ? 'Accessible · Embedded Player'
                            : isFileHost
                              ? 'Official /e/ Embed'
                              : linkPreview.type.toUpperCase().replace('_', ' ');

                  return (
                    <div className={`p-2.5 rounded-xl border text-[11px] font-mono flex flex-col gap-1 ${tone}`}>
                      <div className="flex items-center justify-between gap-2 flex-wrap">
                        <span className="font-bold">
                          {linkPreview.providerName} · {statusText}
                        </span>
                        {(linkInspection?.externalFileId || linkPreview.externalFileId) && (
                          <span className="text-[10px] px-2 py-0.5 rounded bg-black/25">
                            File ID: {linkInspection?.externalFileId || linkPreview.externalFileId}
                          </span>
                        )}
                      </div>
                      <span>
                        {linkInspection?.message || linkPreview.error || linkPreview.note}
                      </span>
                    </div>
                  );
                })() : (
                  <span className="text-[11px] cv-admin-text-muted">
                    Optional at upload time. Supports direct HLS (.m3u8), MP4/WebM/DASH streams, Google Drive sharing links (official preview embed), YouTube/Vimeo embeds, or TeraBox share links.
                  </span>
                )}

                {/* Optional Backup Link */}
                <div className="flex flex-col gap-1.5 pt-2 border-t border-white/10">
                  <div className="flex items-center justify-between gap-2">
                    <label className="text-[11px] font-bold cv-admin-text-muted uppercase flex items-center gap-1.5">
                      <RefreshCw className="w-3 h-3 text-[#8B5CF6]" />
                      <span>Backup Link (Optional Failover)</span>
                    </label>
                    {backupLink && (
                      <button
                        type="button"
                        onClick={() => setBackupLink('')}
                        className="text-[11px] cv-admin-text-muted hover:text-[#8B5CF6]"
                      >
                        Clear
                      </button>
                    )}
                  </div>
                  <input
                    type="url"
                    value={backupLink}
                    onChange={(e) => setBackupLink(e.target.value)}
                    disabled={loadingStreamLink}
                    placeholder="Optional backup stream, embed, or TeraBox URL..."
                    className="cv-admin-input rounded-xl px-4 py-2.5 text-xs font-mono"
                  />
                  {backupLinkPreview && (
                    <span className={`text-[10px] font-mono ${backupLinkPreview.valid ? 'text-emerald-500' : 'text-red-400'}`}>
                      {backupLinkPreview.valid
                        ? `Backup detected: ${backupLinkPreview.providerName} (${backupLinkPreview.type.toUpperCase()})`
                        : backupLinkPreview.error}
                    </span>
                  )}
                </div>
              </div>

              {/* 8. Additional Movie Details (Collapsible) */}
              <div ref={optionalDetailsRef} className="border rounded-2xl cv-admin-surface overflow-hidden">
                <button
                  type="button"
                  onClick={() => setShowOptionalDetails(prev => !prev)}
                  className="w-full px-4 py-3 flex items-center justify-between text-xs font-bold cv-admin-text-main hover:bg-indigo-500/5 transition-colors cursor-pointer"
                >
                  <span>Additional Movie Details (Release Year, Content Rating, Director, Aliases, Backdrop)</span>
                  <ChevronDown
                    className={`w-4 h-4 transition-transform ${showOptionalDetails ? 'rotate-180' : ''}`}
                  />
                </button>

                {showOptionalDetails && (
                  <div className="p-4 pt-2 border-t border-white/10 flex flex-col gap-4">
                    <div className="grid grid-cols-2 gap-3">
                      <div className="flex flex-col gap-1">
                        <label className="text-[11px] font-bold cv-admin-text-muted uppercase">Year</label>
                        <input
                          type="number"
                          value={editingMovie.releaseYear || new Date().getFullYear()}
                          onChange={(e) => setEditingMovie({ ...editingMovie, releaseYear: Number(e.target.value) })}
                          className="cv-admin-input rounded-xl px-3 py-2 text-xs"
                        />
                      </div>
                      <div className="flex flex-col gap-1">
                        <label className="text-[11px] font-bold cv-admin-text-muted uppercase">Rating / Content Advisory</label>
                        <input
                          type="text"
                          value={editingMovie.rating || 'PG-13'}
                          onChange={(e) => setEditingMovie({ ...editingMovie, rating: e.target.value })}
                          placeholder="e.g. PG-13, R, TV-MA"
                          className="cv-admin-input rounded-xl px-3 py-2 text-xs"
                        />
                      </div>
                    </div>

                    <div className="flex flex-col gap-1">
                      <label className="text-[11px] font-bold cv-admin-text-muted uppercase">Director</label>
                      <input
                        type="text"
                        value={editingMovie.director || ''}
                        onChange={(e) => setEditingMovie({ ...editingMovie, director: e.target.value })}
                        placeholder="Optional director name"
                        className="cv-admin-input rounded-xl px-3 py-2 text-xs"
                      />
                    </div>

                    <div className="flex flex-col gap-1">
                      <label className="text-[11px] font-bold cv-admin-text-muted uppercase">
                        Alternative Titles / Search Aliases (comma separated)
                      </label>
                      <input
                        type="text"
                        value={(editingMovie.aliases || []).join(', ')}
                        onChange={(e) =>
                          setEditingMovie({
                            ...editingMovie,
                            aliases: e.target.value
                              .split(',')
                              .map(s => s.trim())
                              .filter(Boolean)
                          })
                        }
                        placeholder="e.g. Avatar 2, Way of Water, Alternate Title"
                        className="cv-admin-input rounded-xl px-3 py-2 text-xs"
                      />
                    </div>

                    <ImageUploadField
                      label="Backdrop Image (Optional 16:9)"
                      folder="backdrops"
                      contentId={editingMovie.id || 'movie'}
                      value={editingMovie.backdropUrl || ''}
                      publicId={editingMovie.backdropPublicId}
                      onChange={(url) => setEditingMovie(prev => (prev ? { ...prev, backdropUrl: url } : prev))}
                      onPublicIdChange={(pubId) => setEditingMovie(prev => (prev ? { ...prev, backdropPublicId: pubId } : prev))}
                      onUploadStateChange={setBackdropUploadState}
                      aspect="backdrop"
                    />

                    <div className="flex flex-wrap items-center gap-6 pt-1">
                      <label className="flex items-center gap-2 cursor-pointer text-xs cv-admin-text-main">
                        <input
                          type="checkbox"
                          checked={editingMovie.featured || false}
                          onChange={(e) => setEditingMovie({ ...editingMovie, featured: e.target.checked })}
                          className="accent-[#8B5CF6] rounded"
                        />
                        <span>Featured on Homepage</span>
                      </label>

                      <label className="flex items-center gap-2 cursor-pointer text-xs cv-admin-text-main">
                        <input
                          type="checkbox"
                          checked={editingMovie.trending || false}
                          onChange={(e) => setEditingMovie({ ...editingMovie, trending: e.target.checked })}
                          className="accent-[#8B5CF6] rounded"
                        />
                        <span>Trending</span>
                      </label>
                    </div>
                  </div>
                )}
              </div>

              {/* 4. Publish / Draft Actions */}
              <div className="flex items-center justify-end gap-3 pt-4 border-t border-white/10 flex-wrap">
                <button
                  type="button"
                  onClick={handleCloseModal}
                  className="px-5 py-2.5 rounded-xl cv-admin-btn-secondary font-semibold text-xs cursor-pointer"
                >
                  Cancel
                </button>

                <button
                  type="button"
                  disabled={isSaving || anyUploadInProgress}
                  onClick={(e) => handleSaveForm(e, 'draft')}
                  className="px-5 py-2.5 rounded-xl cv-admin-btn-warning font-bold text-xs transition-colors disabled:opacity-50 cursor-pointer"
                >
                  Save as Draft
                </button>

                <button
                  type="submit"
                  disabled={isSaving || anyUploadInProgress}
                  className="px-6 py-2.5 rounded-xl cv-admin-btn-primary font-bold text-xs transition-all disabled:opacity-50 cursor-pointer"
                >
                  {anyUploadInProgress ? 'Waiting for Upload...' : isSaving ? 'Publishing...' : 'Publish Movie'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {isDeletingId && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xl flex items-center justify-center p-4 animate-in fade-in duration-150">
          <div className="w-full max-w-sm cv-admin-card rounded-3xl border border-red-500/30 p-6 flex flex-col gap-4 shadow-2xl">
            <div className="w-12 h-12 rounded-2xl bg-red-500/15 text-red-500 flex items-center justify-center mx-auto">
              <AlertCircle className="w-6 h-6" />
            </div>
            <div className="text-center">
              <h4 className="text-lg font-bold cv-admin-text-main font-space-grotesk">Delete Movie?</h4>
              <p className="text-xs cv-admin-text-muted mt-1">
                Are you sure you want to permanently remove this movie and its streaming link from Firestore?
              </p>
            </div>
            <div className="grid grid-cols-2 gap-3 pt-2">
              <button
                onClick={() => setIsDeletingId(null)}
                className="py-2.5 rounded-xl cv-admin-btn-secondary font-semibold text-xs cursor-pointer"
              >
                Cancel
              </button>
              <button
                onClick={handleConfirmDelete}
                className="py-2.5 rounded-xl bg-red-600 hover:bg-red-500 text-white cv-admin-keep-white font-bold text-xs shadow-lg shadow-red-600/30 cursor-pointer"
              >
                Delete
              </button>
            </div>
          </div>
        </div>
      )}
      {/* Metadata Fetcher Modal */}
      <MetadataFetcherModal
        isOpen={isMetadataFetcherOpen}
        onClose={() => setIsMetadataFetcherOpen(false)}
        onSelectResult={handleSelectMetadataResult}
        defaultTypeFilter="movie"
        existingMovies={movies}
        onOpenExisting={(existing) => void handleStartEdit(existing)}
      />
    </div>
  );
};
