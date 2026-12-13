import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  Plus, Search, Edit3, Trash2, Check, X, Film,
  AlertCircle, Video, Eye, ChevronDown, ExternalLink,
  Link2, Globe, EyeOff, Tag, AlignLeft, Clock, Activity, RefreshCw, Sparkles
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
  const [statusFilter, setStatusFilter] = useState<'all' | 'published' | 'draft'>('all');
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
      (statusFilter === 'draft' && m.status === 'draft');

    return matchesSearch && matchesStatus;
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
        ? verifiedStreamType === 'mp4' ||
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
      const wasAlreadyPublished =
        Boolean(existingMovieRecord) && existingMovieRecord?.status !== 'draft';

      await onSaveMovie(movieToSave);
      void logAdminActivity({
        action: existingMovieRecord ? 'update_movie' : 'create_movie',
        category: 'content',
        targetId: movieToSave.id,
        summary: `${existingMovieRecord ? 'Updated' : 'Published'} movie "${movieToSave.title}" (${statusToSave})`
      });

      if (trimmedLink) {
        await saveMovieStreamingConfig(movieToSave, {
          providerName: primaryClassified?.providerName,
          streamUrl: trimmedLink,
          streamTypeOverride: verifiedStreamType,
          backupStreamUrl: trimmedBackup || undefined,
          qualities: [],
          subtitles: [],
          enabled: true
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
        statusToSave === 'published'
          ? `"${movieToSave.title}" published to CINEVERSE!`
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

      {/* Header & Primary Add Movie CTA */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-extrabold text-white tracking-tight flex items-center gap-2">
            <Film className="w-6 h-6 text-[#E50935]" />
            <span>Movies &amp; TeraBox Catalog</span>
          </h2>
          <p className="text-xs text-[#B8B4BC] mt-1">
            Upload a poster, enter the movie title, paste a TeraBox sharing or stream link, and publish ({featureMovies.length} movies)
          </p>
        </div>

        <button
          onClick={handleStartCreate}
          className="px-5 py-2.5 rounded-xl cine-btn-primary text-white font-bold text-xs flex items-center gap-2 transition-all hover:scale-105 shrink-0"
        >
          <Plus className="w-4 h-4" />
          <span>Add Movie</span>
        </button>
      </div>

      {/* Filter & Search Bar */}
      <div className="p-4 rounded-2xl bg-[#141017] border border-white/10 flex flex-col sm:flex-row items-center justify-between gap-4">
        <div className="relative flex-1 w-full">
          <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-[#B8B4BC]" />
          <input
            type="text"
            placeholder="Search movies by title..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full bg-[#09090D] border border-white/10 rounded-xl pl-10 pr-4 py-2 text-xs text-white placeholder-[#B8B4BC]/60 focus:outline-none focus:border-[#E50935]"
          />
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <span className="text-xs text-[#B8B4BC] font-semibold">Status:</span>
          {(['all', 'published', 'draft'] as const).map(s => (
            <button
              key={s}
              onClick={() => setStatusFilter(s)}
              className={`px-3 py-1.5 rounded-xl text-xs font-semibold capitalize transition-colors ${
                statusFilter === s ? 'bg-[#E50935] text-white shadow-md shadow-[#E50935]/25' : 'bg-white/5 text-[#B8B4BC] hover:bg-white/10 hover:text-white'
              }`}
            >
              {s}
            </button>
          ))}
        </div>
      </div>

      {/* Movies Management List (Mobile Cards + Desktop Table) */}
      <div className="rounded-3xl bg-[#141017] border border-white/10 overflow-hidden shadow-xl">
        {/* Mobile Card View (< md) */}
        <div className="md:hidden divide-y divide-white/10">
          {filteredMovies.length === 0 ? (
            <div className="px-4 py-12 text-center text-slate-400 text-xs">
              No movies found. Click <strong className="text-white">Add Movie</strong> to upload a poster and publish your first title.
            </div>
          ) : (
            filteredMovies.map(movie => {
              const hasStream = Boolean(
                movie.hasStreamingSource ||
                movie.streamUrl ||
                (movie.videoSources && movie.videoSources.length > 0)
              );
              const isDraft = movie.status === 'draft';

              return (
                <div key={movie.id} className="p-4 flex flex-col gap-3">
                  <div className="flex items-start gap-3">
                    {movie.posterUrl ? (
                      <img
                        src={movie.posterUrl}
                        alt={movie.title}
                        className="w-14 h-20 rounded-xl object-cover shrink-0 bg-slate-900 border border-white/10"
                        referrerPolicy="no-referrer"
                      />
                    ) : (
                      <div className="w-14 h-20 rounded-xl bg-slate-900 border border-white/10 flex items-center justify-center shrink-0">
                        <Film className="w-5 h-5 text-slate-500" />
                      </div>
                    )}

                    <div className="flex-1 min-w-0 flex flex-col gap-1">
                      <div className="flex items-start justify-between gap-2">
                        <h3 className="font-bold text-white text-sm leading-snug line-clamp-2">
                          {movie.title}
                        </h3>
                        <button
                          type="button"
                          onClick={() => handleTogglePublishStatus(movie)}
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold border shrink-0 ${
                            isDraft
                              ? 'bg-amber-500/20 text-amber-300 border-amber-500/30'
                              : 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30'
                          }`}
                        >
                          {isDraft ? <EyeOff className="w-3 h-3" /> : <Globe className="w-3 h-3" />}
                          <span className="capitalize">{movie.status || 'published'}</span>
                        </button>
                      </div>

                      <div className="text-[11px] text-slate-400">
                        {[
                          movie.releaseYear,
                          movie.duration && movie.duration !== 'Feature Film' ? movie.duration : null,
                          movie.language
                        ]
                          .filter(Boolean)
                          .join(' · ')}
                      </div>

                      <div className="text-[11px] text-slate-400 truncate">
                        {(movie.genres || []).join(', ') || 'Movies'}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-2 pt-1">
                    {hasStream ? (
                      <button
                        type="button"
                        onClick={() => onConfigureStreaming?.(movie.id)}
                        className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 font-mono text-[11px] min-h-[40px]"
                      >
                        {movie.streamingMode === 'terabox_share' || movie.streamingMode === 'external_share' ? (
                          <ExternalLink className="w-3.5 h-3.5" />
                        ) : (
                          <Video className="w-3.5 h-3.5" />
                        )}
                        <span>
                          {movie.streamingMode === 'terabox_share'
                            ? 'TeraBox Set'
                            : movie.streamingMode === 'embed'
                              ? 'Embed Set'
                              : movie.streamingMode === 'external_share'
                                ? 'External Link'
                                : 'Stream Set'}
                        </span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => onConfigureStreaming?.(movie.id)}
                        className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white/5 text-slate-200 border border-red-500/20 text-[11px] font-mono min-h-[40px]"
                      >
                        <Link2 className="w-3.5 h-3.5" />
                        <span>Add Link</span>
                      </button>
                    )}

                    <div className="flex items-center gap-1.5">
                      {onPreviewMovie && (
                        <button
                          type="button"
                          onClick={() => onPreviewMovie(movie)}
                          title="Preview Public Movie Page"
                          className="p-2.5 rounded-xl bg-white/5 hover:bg-white/10 text-slate-300 min-h-[40px] min-w-[40px] flex items-center justify-center"
                        >
                          <Eye className="w-4 h-4" />
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => handleStartEdit(movie)}
                        aria-label="Edit movie"
                        title="Edit Movie"
                        className="p-2.5 rounded-xl bg-white/5 hover:bg-white/10 text-slate-200 min-h-[40px] min-w-[40px] flex items-center justify-center"
                      >
                        <Edit3 className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setIsDeletingId(movie.id)}
                        aria-label="Delete movie"
                        title="Delete Movie"
                        className="p-2.5 rounded-xl bg-white/5 hover:bg-red-600/20 text-red-400 min-h-[40px] min-w-[40px] flex items-center justify-center"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Desktop Table View (md+) */}
        <div className="hidden md:block overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="text-slate-300 uppercase tracking-wider bg-white/5 border-b border-red-500/15 text-[10px]">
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
                  <td colSpan={4} className="px-6 py-14 text-center text-slate-400 text-xs">
                    No movies found. Click <strong className="text-white">Add Movie</strong> to upload a poster and publish your first title.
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
                            <div className="font-bold text-white text-sm truncate">{movie.title}</div>
                            <div className="text-[11px] text-slate-400 mt-0.5">
                              {movie.releaseYear} · {(movie.genres || []).join(', ') || 'Movies'}
                            </div>
                          </div>
                        </div>
                      </td>

                      <td className="px-4 py-4">
                        <button
                          type="button"
                          onClick={() => handleTogglePublishStatus(movie)}
                          title={isDraft ? 'Click to Publish' : 'Click to Unpublish (Draft)'}
                          className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-semibold border transition-colors ${
                            isDraft
                              ? 'bg-amber-500/20 text-amber-300 border-amber-500/30 hover:bg-amber-500/30'
                              : 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30 hover:bg-emerald-500/30'
                          }`}
                        >
                          {isDraft ? <EyeOff className="w-3 h-3" /> : <Globe className="w-3 h-3" />}
                          <span className="capitalize">{movie.status || 'published'}</span>
                        </button>
                      </td>

                      <td className="px-4 py-4">
                        {hasStream ? (
                          <button
                            type="button"
                            onClick={() => onConfigureStreaming?.(movie.id)}
                            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-300 border border-emerald-500/30 font-mono text-[11px] transition-colors"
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
                            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-white/5 hover:bg-[#dc143c]/20 text-slate-200 hover:text-pink-300 border border-red-500/20 text-[11px] font-mono transition-colors"
                          >
                            <Link2 className="w-3.5 h-3.5" />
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
                              className="p-2 rounded-xl bg-white/5 hover:bg-white/10 text-slate-300 hover:text-white transition-colors"
                            >
                              <Eye className="w-4 h-4" />
                            </button>
                          )}
                          {onConfigureStreaming && (
                            <button
                              onClick={() => onConfigureStreaming(movie.id)}
                              title="Configure TeraBox / Streaming Link"
                              className="p-2 rounded-xl bg-[#ff2e88]/15 hover:bg-[#ff2e88]/30 text-pink-300 transition-colors"
                            >
                              <Video className="w-4 h-4" />
                            </button>
                          )}
                          <button
                            onClick={() => handleStartEdit(movie)}
                            aria-label="Edit movie"
                            title="Edit Movie"
                            className="p-2 rounded-xl bg-white/5 hover:bg-white/10 text-slate-300 hover:text-white transition-colors"
                          >
                            <Edit3 className="w-4 h-4" />
                          </button>
                          <button
                            onClick={() => setIsDeletingId(movie.id)}
                            aria-label="Delete movie"
                            title="Delete Movie"
                            className="p-2 rounded-xl bg-white/5 hover:bg-red-600/20 text-red-400 transition-colors"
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

      {/* Simple Add / Edit Movie Modal */}
      {editingMovie && (
        <div className="fixed inset-0 z-50 bg-black/90 backdrop-blur-xl flex items-center justify-center p-0 sm:p-4 overflow-y-auto animate-in fade-in duration-200">
          <div className="relative w-full max-w-2xl bg-[#141017] rounded-none sm:rounded-3xl border-0 sm:border sm:border-white/10 p-4 sm:p-8 shadow-2xl min-h-screen sm:min-h-0 max-h-screen sm:max-h-[92vh] my-auto flex flex-col gap-4 sm:gap-5">
            <div className="flex items-center justify-between pb-3 sm:pb-4 border-b border-white/10 shrink-0">
              <div className="flex items-center gap-2.5 min-w-0 flex-wrap">
                <div className="flex items-center gap-2">
                  <Film className="w-5 h-5 text-[#E50935] shrink-0" />
                  <h3 className="text-lg sm:text-xl font-bold text-white truncate">
                    {editingMovie.title ? `Edit "${editingMovie.title}"` : 'Add New Movie'}
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setIsMetadataFetcherOpen(true)}
                  className="px-3 py-1.5 rounded-xl bg-red-600/20 hover:bg-red-600/30 border border-red-500/30 text-red-300 text-xs font-bold flex items-center gap-1.5 transition-colors shadow-sm"
                >
                  <Sparkles className="w-3.5 h-3.5 text-red-400" />
                  <span>Auto-Fetch Metadata</span>
                </button>
              </div>

              <button
                onClick={handleCloseModal}
                className="p-2.5 rounded-full bg-white/5 hover:bg-white/10 text-[#B8B4BC] hover:text-white shrink-0 min-h-[42px] min-w-[42px] flex items-center justify-center"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {formError && (
              <div className="p-3.5 rounded-2xl bg-[#E50935]/15 border border-[#E50935]/30 text-red-300 text-xs flex items-center justify-between gap-2 shrink-0">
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
                <div className="p-3.5 rounded-2xl bg-[#0d0910] border border-white/10 flex items-start gap-3.5">
                  <div className="w-16 h-24 rounded-xl overflow-hidden bg-neutral-950 border border-white/10 shrink-0 flex items-center justify-center">
                    {editingMovie.posterUrl ? (
                      <img
                        src={editingMovie.posterUrl}
                        alt={editingMovie.title || 'Poster preview'}
                        className="w-full h-full object-cover"
                        referrerPolicy="no-referrer"
                      />
                    ) : (
                      <div className="text-center p-1 text-[9px] text-neutral-500">No Poster</div>
                    )}
                  </div>
                  <div className="flex-1 min-w-0 space-y-1">
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <span className="text-xs font-extrabold text-white truncate">
                        {editingMovie.title || 'Untitled Movie'}
                      </span>
                      {editingMovie.dataSource?.provider && (
                        <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-300 border border-emerald-500/25">
                          {editingMovie.dataSource.provider.toUpperCase()} · {editingMovie.dataSource.sourceId}
                        </span>
                      )}
                    </div>
                    <div className="text-[11px] text-neutral-400">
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
                        className="px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/15 text-[11px] font-semibold text-white"
                      >
                        Replace Poster
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setShowOptionalDetails(true);
                          setTimeout(() => optionalDetailsRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 80);
                        }}
                        className="px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/15 text-[11px] font-semibold text-white"
                      >
                        Edit Details
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          watchLinkInputRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
                          watchLinkInputRef.current?.focus();
                        }}
                        className="px-2.5 py-1 rounded-lg bg-emerald-600/25 hover:bg-emerald-600/40 text-emerald-200 border border-emerald-500/30 text-[11px] font-semibold"
                      >
                        Add Watch Link
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {/* 1. Movie Title */}
              <div className="flex flex-col gap-1.5">
                <label className="text-xs font-bold text-white uppercase tracking-wider">
                  1. Movie Title <span className="text-[#E50935]">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={editingMovie.title || ''}
                  onChange={(e) => setEditingMovie({ ...editingMovie, title: e.target.value })}
                  className="bg-[#09090D] border border-white/10 rounded-xl px-4 py-3 text-sm text-white placeholder-[#B8B4BC]/60 focus:outline-none focus:border-[#E50935]"
                  placeholder="Enter movie title..."
                />
              </div>

              {/* 2. Dedicated Genre Selection System */}
              <div className="flex flex-col gap-3 p-4 rounded-2xl bg-[#0d0910] border border-white/10">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <div className="flex items-center gap-2">
                    <Tag className="w-4 h-4 text-[#E50935]" />
                    <label className="text-xs font-bold text-white uppercase tracking-wider">
                      2. Movie Genres
                    </label>
                    <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-white/5 text-[#B8B4BC] border border-white/10">
                      {(editingMovie.genres || []).length} selected
                    </span>
                  </div>

                  {(editingMovie.genres || []).length > 0 && (
                    <button
                      type="button"
                      onClick={handleClearAllGenres}
                      className="text-[11px] text-[#B8B4BC] hover:text-[#E50935] font-semibold transition-colors"
                    >
                      Clear all genres
                    </button>
                  )}
                </div>

                <p className="text-[11px] text-[#B8B4BC]">
                  Click any genre chip to toggle selection. You can select multiple genres to categorize this title.
                </p>

                {/* Active Selected Tags Strip */}
                {(editingMovie.genres || []).length > 0 && (
                  <div className="flex items-center gap-1.5 flex-wrap pt-0.5 pb-1">
                    {(editingMovie.genres || []).map(g => (
                      <span
                        key={g}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#E50935] text-white text-xs font-bold shadow-sm shadow-[#E50935]/25"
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
                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold transition-all ${
                          isSelected
                            ? 'bg-[#E50935] text-white border border-[#E50935] shadow-sm shadow-[#E50935]/30 scale-[1.02]'
                            : 'bg-[#141017] text-[#B8B4BC] border border-white/10 hover:border-white/25 hover:text-white hover:bg-white/5'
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
                    className="flex-1 bg-[#09090D] border border-white/10 rounded-xl px-3 py-2 text-xs text-white placeholder-[#B8B4BC]/60 focus:outline-none focus:border-[#E50935]"
                  />
                  <button
                    type="button"
                    onClick={handleAddCustomGenre}
                    disabled={!customGenreInput.trim()}
                    className="px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/20 disabled:opacity-40 text-white text-xs font-semibold transition-colors flex items-center gap-1.5 shrink-0"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add Tag</span>
                  </button>
                </div>
              </div>

              {/* 3. Dedicated Movie Description Field */}
              <div className="flex flex-col gap-2 p-4 rounded-2xl bg-[#0d0910] border border-white/10">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <div className="flex items-center gap-2">
                    <AlignLeft className="w-4 h-4 text-[#E50935]" />
                    <label className="text-xs font-bold text-white uppercase tracking-wider">
                      3. Movie Description &amp; Synopsis
                    </label>
                  </div>

                  {editingMovie.synopsis && (
                    <button
                      type="button"
                      onClick={() => setEditingMovie({ ...editingMovie, synopsis: '' })}
                      className="text-[11px] text-[#B8B4BC] hover:text-[#E50935] font-semibold transition-colors"
                    >
                      Clear description
                    </button>
                  )}
                </div>

                <p className="text-[11px] text-[#B8B4BC]">
                  Large multi-paragraph editor. Preserves line breaks, paragraph separations, and narrative formatting when saved.
                </p>

                <textarea
                  rows={6}
                  value={editingMovie.synopsis || ''}
                  onChange={(e) => setEditingMovie({ ...editingMovie, synopsis: e.target.value })}
                  className="w-full bg-[#09090D] border border-white/10 rounded-xl p-3.5 text-sm text-white placeholder-[#B8B4BC]/50 focus:outline-none focus:border-[#E50935] leading-relaxed resize-y min-h-[140px] whitespace-pre-wrap font-sans"
                  placeholder="Write the full movie synopsis...&#10;&#10;Paragraph 1: Overview of the story and main characters.&#10;&#10;Paragraph 2: The turning point, stakes, and cinematic experience."
                />

                <div className="flex items-center justify-between text-[11px] text-[#B8B4BC] pt-1">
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
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 p-4 rounded-2xl bg-[#0d0910] border border-white/10">
                {/* Movie Duration */}
                <div className="flex flex-col gap-1.5">
                  <div className="flex items-center gap-2">
                    <Clock className="w-4 h-4 text-[#E50935]" />
                    <label className="text-xs font-bold text-white uppercase tracking-wider">
                      4. Movie Duration
                    </label>
                  </div>
                  <p className="text-[11px] text-[#B8B4BC]">
                    Manual runtime entry (e.g. 2h 18m, 1h 45m).
                  </p>
                  <input
                    type="text"
                    value={editingMovie.duration || ''}
                    onChange={(e) => setEditingMovie({ ...editingMovie, duration: e.target.value })}
                    placeholder="e.g. 2h 18m"
                    className="bg-[#09090D] border border-white/10 rounded-xl px-4 py-2.5 text-xs text-white placeholder-[#B8B4BC]/60 focus:outline-none focus:border-[#E50935]"
                  />
                </div>

                {/* Movie Language */}
                <div className="flex flex-col gap-1.5">
                  <div className="flex items-center gap-2">
                    <Globe className="w-4 h-4 text-[#E50935]" />
                    <label className="text-xs font-bold text-white uppercase tracking-wider">
                      5. Movie Language
                    </label>
                  </div>
                  <p className="text-[11px] text-[#B8B4BC]">
                    Manual text entry (e.g. English, Hindi, Urdu, Korean, Japanese). No forced dropdown.
                  </p>
                  <input
                    type="text"
                    value={editingMovie.language || ''}
                    onChange={(e) => setEditingMovie({ ...editingMovie, language: e.target.value })}
                    placeholder="e.g. English, Hindi, Urdu, Korean, Japanese..."
                    list="admin-language-suggestions"
                    className="bg-[#09090D] border border-white/10 rounded-xl px-4 py-2.5 text-xs text-white placeholder-[#B8B4BC]/60 focus:outline-none focus:border-[#E50935]"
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
                <label className="text-xs font-bold text-white uppercase tracking-wider">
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
              <div className="flex flex-col gap-2.5 p-4 rounded-2xl bg-[#0d0910] border border-white/10">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <label className="text-xs font-bold text-white uppercase tracking-wider">
                    Hero Banner Image (Wide 3:1 · Optional)
                  </label>
                  <label className="flex items-center gap-2 cursor-pointer text-xs text-white">
                    <input
                      type="checkbox"
                      checked={editingMovie.heroFeatured || false}
                      onChange={(e) => setEditingMovie({ ...editingMovie, heroFeatured: e.target.checked })}
                      className="accent-[#E50935] rounded"
                    />
                    <span className="font-semibold text-[11px] text-amber-300">Pin to Hero Banner</span>
                  </label>
                </div>
                <p className="text-[11px] text-[#B8B4BC]">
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
              <div className="flex flex-col gap-3 p-4 rounded-2xl bg-[#0d0910] border border-white/10">
                <div className="flex items-center justify-between gap-2">
                  <label className="text-xs font-bold text-white uppercase tracking-wider">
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
                      className="text-[11px] text-[#B8B4BC] hover:text-[#E50935] transition-colors"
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
                    placeholder="https://.../movie.mp4, .webm, .m3u8, .mpd, YouTube/Vimeo/Drive, or https://1024terabox.com/s/..."
                    className="flex-1 bg-[#09090D] border border-white/10 rounded-xl px-4 py-3 text-xs text-white font-mono placeholder-[#B8B4BC]/60 focus:outline-none focus:border-[#E50935]"
                  />
                  <button
                    type="button"
                    disabled={!teraboxLink.trim() || isInspectingLink || loadingStreamLink}
                    onClick={handleInspectMovieLink}
                    className="px-4 py-2.5 rounded-xl bg-white/10 hover:bg-white/20 disabled:opacity-40 text-white text-xs font-semibold flex items-center justify-center gap-1.5 shrink-0 transition-colors"
                  >
                    <Activity className="w-3.5 h-3.5 text-[#E50935]" />
                    <span>{isInspectingLink ? 'Checking...' : 'Check Link'}</span>
                  </button>
                </div>

                {loadingStreamLink ? (
                  <span className="text-[11px] text-[#B8B4BC] font-mono">Loading saved link...</span>
                ) : linkPreview ? (() => {
                  const isDrive =
                    linkPreview.providerKey === 'google_drive' ||
                    Boolean(linkPreview.externalFileId);
                  const driveChecked = Boolean(linkInspection?.checkedOnServer);
                  const driveFailed = driveChecked && linkInspection?.playable === false;
                  const driveProcessing = driveChecked && Boolean(linkInspection?.stillProcessing);
                  const driveNeedsCheck = isDrive && linkPreview.valid && !driveChecked;
                  const tone =
                    !linkPreview.valid || (driveFailed && !driveProcessing)
                      ? 'bg-red-950/30 border-red-500/40 text-red-300'
                      : driveProcessing || driveNeedsCheck
                        ? 'bg-amber-950/30 border-amber-500/40 text-amber-200'
                        : linkPreview.mode === 'terabox_share' || linkPreview.mode === 'external_share'
                          ? 'bg-pink-950/25 border-pink-500/30 text-[#F04478]'
                          : linkPreview.mode === 'embed'
                            ? 'bg-sky-950/25 border-sky-500/30 text-sky-300'
                            : 'bg-emerald-950/25 border-emerald-500/30 text-emerald-300';
                  const statusText = !linkPreview.valid
                    ? 'Unsupported'
                    : driveFailed
                      ? linkInspection?.driveStatus === 'restricted'
                        ? 'Access Restricted'
                        : linkInspection?.driveStatus === 'not_found'
                          ? 'Unavailable (404)'
                          : linkInspection?.driveStatus === 'quota_exceeded'
                            ? 'Quota Exceeded'
                            : linkInspection?.driveStatus === 'processing'
                              ? 'Still Processing'
                              : 'Unavailable'
                      : driveNeedsCheck
                        ? 'Format Valid · Click Check Link'
                        : isDrive && driveChecked && linkInspection?.playable
                          ? 'Verified Accessible · Cinverse Player'
                          : linkPreview.type.toUpperCase().replace('_', ' ');

                  return (
                    <div className={`p-2.5 rounded-xl border text-[11px] font-mono flex flex-col gap-1 ${tone}`}>
                      <div className="flex items-center justify-between gap-2 flex-wrap">
                        <span className="font-bold">
                          {linkPreview.providerName} · {statusText}
                        </span>
                        {(linkInspection?.externalFileId || linkPreview.externalFileId) && (
                          <span className="text-[10px] px-2 py-0.5 rounded bg-black/40">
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
                  <span className="text-[11px] text-[#B8B4BC]">
                    Optional at upload time. Supports direct MP4/WebM/HLS/DASH streams, official YouTube/Vimeo/Drive embeds, or TeraBox share links.
                  </span>
                )}

                {/* Optional Backup Link */}
                <div className="flex flex-col gap-1.5 pt-2 border-t border-white/10">
                  <div className="flex items-center justify-between gap-2">
                    <label className="text-[11px] font-bold text-[#B8B4BC] uppercase flex items-center gap-1.5">
                      <RefreshCw className="w-3 h-3 text-[#E50935]" />
                      <span>Backup Link (Optional Failover)</span>
                    </label>
                    {backupLink && (
                      <button
                        type="button"
                        onClick={() => setBackupLink('')}
                        className="text-[11px] text-[#B8B4BC] hover:text-[#E50935]"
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
                    className="bg-[#09090D] border border-white/10 rounded-xl px-4 py-2.5 text-xs text-white font-mono placeholder-[#B8B4BC]/60 focus:outline-none focus:border-[#E50935]"
                  />
                  {backupLinkPreview && (
                    <span className={`text-[10px] font-mono ${backupLinkPreview.valid ? 'text-emerald-300' : 'text-red-400'}`}>
                      {backupLinkPreview.valid
                        ? `Backup detected: ${backupLinkPreview.providerName} (${backupLinkPreview.type.toUpperCase()})`
                        : backupLinkPreview.error}
                    </span>
                  )}
                </div>
              </div>

              {/* 8. Additional Movie Details (Collapsible) */}
              <div ref={optionalDetailsRef} className="border border-white/10 rounded-2xl bg-[#19151B] overflow-hidden">
                <button
                  type="button"
                  onClick={() => setShowOptionalDetails(prev => !prev)}
                  className="w-full px-4 py-3 flex items-center justify-between text-xs font-bold text-white hover:bg-white/5 transition-colors"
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
                        <label className="text-[11px] font-bold text-[#B8B4BC] uppercase">Year</label>
                        <input
                          type="number"
                          value={editingMovie.releaseYear || new Date().getFullYear()}
                          onChange={(e) => setEditingMovie({ ...editingMovie, releaseYear: Number(e.target.value) })}
                          className="bg-[#09090D] border border-white/10 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-[#E50935]"
                        />
                      </div>
                      <div className="flex flex-col gap-1">
                        <label className="text-[11px] font-bold text-[#B8B4BC] uppercase">Rating / Content Advisory</label>
                        <input
                          type="text"
                          value={editingMovie.rating || 'PG-13'}
                          onChange={(e) => setEditingMovie({ ...editingMovie, rating: e.target.value })}
                          placeholder="e.g. PG-13, R, TV-MA"
                          className="bg-[#09090D] border border-white/10 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-[#E50935]"
                        />
                      </div>
                    </div>

                    <div className="flex flex-col gap-1">
                      <label className="text-[11px] font-bold text-[#B8B4BC] uppercase">Director</label>
                      <input
                        type="text"
                        value={editingMovie.director || ''}
                        onChange={(e) => setEditingMovie({ ...editingMovie, director: e.target.value })}
                        placeholder="Optional director name"
                        className="bg-[#09090D] border border-white/10 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-[#E50935]"
                      />
                    </div>

                    <div className="flex flex-col gap-1">
                      <label className="text-[11px] font-bold text-[#B8B4BC] uppercase">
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
                        className="bg-[#09090D] border border-white/10 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-[#E50935]"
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
                      <label className="flex items-center gap-2 cursor-pointer text-xs text-white">
                        <input
                          type="checkbox"
                          checked={editingMovie.featured || false}
                          onChange={(e) => setEditingMovie({ ...editingMovie, featured: e.target.checked })}
                          className="accent-[#E50935] rounded"
                        />
                        <span>Featured on Homepage</span>
                      </label>

                      <label className="flex items-center gap-2 cursor-pointer text-xs text-white">
                        <input
                          type="checkbox"
                          checked={editingMovie.trending || false}
                          onChange={(e) => setEditingMovie({ ...editingMovie, trending: e.target.checked })}
                          className="accent-[#E50935] rounded"
                        />
                        <span>Trending</span>
                      </label>
                    </div>
                  </div>
                )}
              </div>

              {/* 4. Publish / Draft Actions */}
              <div className="flex items-center justify-end gap-3 pt-4 border-t border-red-500/15 flex-wrap">
                <button
                  type="button"
                  onClick={handleCloseModal}
                  className="px-5 py-2.5 rounded-xl bg-white/5 hover:bg-white/10 text-slate-200 font-semibold text-xs"
                >
                  Cancel
                </button>

                <button
                  type="button"
                  disabled={isSaving || anyUploadInProgress}
                  onClick={(e) => handleSaveForm(e, 'draft')}
                  className="px-5 py-2.5 rounded-xl bg-amber-600/20 hover:bg-amber-600/30 text-amber-300 border border-amber-500/30 font-bold text-xs transition-colors disabled:opacity-50"
                >
                  Save as Draft
                </button>

                <button
                  type="submit"
                  disabled={isSaving || anyUploadInProgress}
                  className="px-6 py-2.5 rounded-xl cine-btn-primary text-white font-bold text-xs transition-all disabled:opacity-50"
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
        <div className="fixed inset-0 z-50 bg-black/90 backdrop-blur-xl flex items-center justify-center p-4 animate-in fade-in duration-150">
          <div className="w-full max-w-sm bg-[#0d0408] rounded-3xl border border-red-500/30 p-6 flex flex-col gap-4 shadow-2xl">
            <div className="w-12 h-12 rounded-2xl bg-red-600/20 text-red-400 flex items-center justify-center mx-auto">
              <AlertCircle className="w-6 h-6" />
            </div>
            <div className="text-center">
              <h4 className="text-lg font-bold text-white">Delete Movie?</h4>
              <p className="text-xs text-slate-400 mt-1">
                Are you sure you want to permanently remove this movie and its streaming link from Firestore?
              </p>
            </div>
            <div className="grid grid-cols-2 gap-3 pt-2">
              <button
                onClick={() => setIsDeletingId(null)}
                className="py-2.5 rounded-xl bg-white/5 hover:bg-white/10 text-slate-300 font-semibold text-xs"
              >
                Cancel
              </button>
              <button
                onClick={handleConfirmDelete}
                className="py-2.5 rounded-xl bg-red-600 hover:bg-red-500 text-white font-bold text-xs shadow-lg shadow-red-600/30"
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
