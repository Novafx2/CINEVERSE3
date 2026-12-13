import React, { useState, useEffect, useRef } from 'react';
import { 
  Tv, Plus, Edit3, Trash2, Layers, Check, X, 
  AlertCircle, Video, Eye, Sparkles, Link2 
} from 'lucide-react';
import { MovieItem, Season, Episode } from '../../types/movie';
import { languagesList } from '../../data/mockMovies';
import { ImageUploadField, ImageUploadState } from './ImageUploadField';
import { MetadataFetcherModal, FetcherPostAction } from './MetadataFetcherModal';
import type { ExternalMetadataResult } from '../../services/serverMetadataService';
import { classifyPlaybackLink } from '../../services/streamingService';
import { triggerAutoPublishNotificationIfEnabled } from '../../services/pushNotificationService';
import { AssistantFormDraft, logAdminActivity } from '../../services/aiAssistantClient';
import { isWebSeriesItem } from './AdminOverview';

interface AdminSeriesProps {
  movies: MovieItem[];
  onSaveMovie: (movie: MovieItem) => Promise<boolean>;
  onRemoveMovie: (id: string) => Promise<boolean>;
  onConfigureStreaming?: (seriesId: string) => void;
  onPreviewMovie?: (movie: MovieItem) => void;
  initialEditMovieId?: string | null;
  onClearInitialEdit?: () => void;
  seriesScope?: 'all' | 'tv_series' | 'web_series';
  initialAssistantDraft?: AssistantFormDraft | null;
  onClearAssistantDraft?: () => void;
  initialOpenCreate?: boolean;
  onClearInitialOpenCreate?: () => void;
}

export const AdminSeries: React.FC<AdminSeriesProps> = ({
  movies,
  onSaveMovie,
  onRemoveMovie,
  onConfigureStreaming,
  onPreviewMovie,
  initialEditMovieId,
  onClearInitialEdit,
  seriesScope = 'all',
  initialAssistantDraft,
  onClearAssistantDraft,
  initialOpenCreate,
  onClearInitialOpenCreate
}) => {
  const [selectedSeries, setSelectedSeries] = useState<MovieItem | null>(null);
  const [editingSeries, setEditingSeries] = useState<Partial<MovieItem> | null>(null);
  const [editingEpisode, setEditingEpisode] = useState<{
    seasonIdx: number;
    episodeIdx: number | null; // null if creating new
    episode: Partial<Episode>;
  } | null>(null);
  const [isDeletingId, setIsDeletingId] = useState<string | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [posterUploadState, setPosterUploadState] = useState<ImageUploadState>({ uploading: false, error: null });
  const [backdropUploadState, setBackdropUploadState] = useState<ImageUploadState>({ uploading: false, error: null });
  const [heroBannerUploadState, setHeroBannerUploadState] = useState<ImageUploadState>({ uploading: false, error: null });
  const [episodeUploadState, setEpisodeUploadState] = useState<ImageUploadState>({ uploading: false, error: null });
  const [isMetadataFetcherOpen, setIsMetadataFetcherOpen] = useState(false);
  const seriesDetailsRef = useRef<HTMLDivElement | null>(null);
  const seriesPosterRef = useRef<HTMLDivElement | null>(null);
  const seriesWatchLinkRef = useRef<HTMLInputElement | null>(null);

  const handleSelectSeriesMetadataResult = (result: ExternalMetadataResult, postAction?: FetcherPostAction) => {
    if (!editingSeries) return;
    setEditingSeries({
      ...editingSeries,
      title: result.title,
      originalTitle: result.originalTitle || editingSeries.originalTitle,
      synopsis: result.synopsis || editingSeries.synopsis,
      releaseDate: result.releaseDate || editingSeries.releaseDate,
      releaseYear: result.releaseYear || editingSeries.releaseYear,
      genres: result.genres && result.genres.length > 0 ? result.genres : editingSeries.genres,
      language: result.language || editingSeries.language,
      originalLanguage: result.language || editingSeries.originalLanguage,
      countryOfOrigin: result.countryOfOrigin || editingSeries.countryOfOrigin,
      director: result.director || editingSeries.director,
      imdbRating: typeof result.rating === 'number' ? result.rating : editingSeries.imdbRating,
      duration: result.seasonsCount
        ? `${result.seasonsCount} Season${result.seasonsCount > 1 ? 's' : ''}`
        : editingSeries.duration,
      // Only set provider poster/backdrop when genuinely returned; never overwrite an existing custom poster with empty string
      posterUrl: result.posterUrl ? result.posterUrl : editingSeries.posterUrl,
      backdropUrl: result.backdropUrl
        ? result.backdropUrl
        : result.posterUrl
          ? result.posterUrl
          : editingSeries.backdropUrl,
      cast:
        result.cast && result.cast.length > 0
          ? result.cast.map(c => ({ name: c.name, role: c.role || 'Cast', avatar: c.avatar || '' }))
          : editingSeries.cast,
      dataSource: {
        provider: result.provider,
        sourceId: result.sourceId,
        license: result.license,
        attribution: result.attribution,
        permalink: result.permalink
      }
    });

    if (postAction === 'edit') {
      setTimeout(() => seriesDetailsRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 120);
    } else if (postAction === 'poster') {
      setTimeout(() => seriesPosterRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 120);
    } else if (postAction === 'watch_link') {
      setTimeout(() => {
        seriesWatchLinkRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
        seriesWatchLinkRef.current?.focus();
      }, 120);
    }

    showToast(`Loaded metadata for "${result.title}" (${result.releaseYear || 'N/A'}). Existing episode watch links preserved.`);
  };

  const tvSeries = movies.filter((m) => {
    if (m.type !== 'tv') return false;
    if (seriesScope === 'web_series') return isWebSeriesItem(m);
    if (seriesScope === 'tv_series') return !isWebSeriesItem(m);
    return true;
  });
  const availableLanguages = Array.from(new Set([...languagesList.filter(l => l !== 'All'), 'English', 'Japanese', 'Spanish', 'French', 'Korean', 'German']));

  useEffect(() => {
    if (initialEditMovieId) {
      const target = movies.find(m => m.id === initialEditMovieId && m.type === 'tv');
      if (target) {
        setSelectedSeries(target);
        setEditingSeries(JSON.parse(JSON.stringify(target)));
      }
      onClearInitialEdit?.();
    }
  }, [initialEditMovieId, movies, onClearInitialEdit]);

  const handleStartCreateSeries = () => {
    const isWeb = seriesScope === 'web_series';
    setEditingSeries({
      id: `series_${Date.now()}`,
      title: '',
      slug: '',
      type: 'tv',
      contentFormat: isWeb ? 'web_series' : 'tv_series',
      genres: isWeb ? ['Web Series', 'Drama'] : ['Drama'],
      releaseYear: new Date().getFullYear(),
      releaseDate: '',
      duration: '1 Season',
      rating: 'TV-MA',
      imdbRating: 8.5,
      matchScore: 95,
      popularity: 8800,
      language: 'English',
      synopsis: '',
      director: '',
      posterUrl: '',
      backdropUrl: '',
      heroBannerUrl: '',
      trailerUrl: '',
      status: 'published',
      publishingStatus: 'published',
      featured: false,
      heroFeatured: false,
      trending: false,
      seasons: [
        {
          seasonNumber: 1,
          title: 'Season 1',
          episodes: [
            {
              episodeNumber: 1,
              title: 'Episode 1',
              duration: '45m',
              synopsis: 'Premiere episode.',
              thumbnail: '',
              streamUrl: ''
            }
          ]
        }
      ],
      cast: [],
      reviews: []
    });
  };

  useEffect(() => {
    if (
      initialAssistantDraft &&
      (initialAssistantDraft.targetType === 'tv' || initialAssistantDraft.targetType === 'web_series')
    ) {
      const isWeb = initialAssistantDraft.targetType === 'web_series' || seriesScope === 'web_series';
      const genres =
        initialAssistantDraft.genres && initialAssistantDraft.genres.length > 0
          ? initialAssistantDraft.genres
          : isWeb
            ? ['Web Series', 'Drama']
            : ['Drama'];
      setEditingSeries({
        id: `series_${Date.now()}`,
        title: initialAssistantDraft.title || '',
        slug: '',
        type: 'tv',
        contentFormat: isWeb ? 'web_series' : 'tv_series',
        genres,
        releaseYear: initialAssistantDraft.releaseYear || new Date().getFullYear(),
        releaseDate: '',
        duration: initialAssistantDraft.runtime || '1 Season',
        rating: 'TV-MA',
        imdbRating: typeof initialAssistantDraft.imdbRating === 'number' ? initialAssistantDraft.imdbRating : 8.5,
        matchScore: 95,
        popularity: 8800,
        language: initialAssistantDraft.language || 'English',
        synopsis: initialAssistantDraft.synopsis || '',
        director: initialAssistantDraft.director || '',
        posterUrl: initialAssistantDraft.posterUrl || '',
        backdropUrl: initialAssistantDraft.posterUrl || '',
        heroBannerUrl: '',
        trailerUrl: '',
        status: 'published',
        publishingStatus: 'published',
        featured: false,
        heroFeatured: false,
        trending: false,
        seasons: [
          {
            seasonNumber: 1,
            title: 'Season 1',
            episodes: [
              {
                episodeNumber: 1,
                title: 'Episode 1',
                duration: '45m',
                synopsis: 'Premiere episode.',
                thumbnail: initialAssistantDraft.posterUrl || '',
                streamUrl: ''
              }
            ]
          }
        ],
        cast: initialAssistantDraft.cast || [],
        reviews: [],
        seoTitle: initialAssistantDraft.seoTitle,
        seoDescription: initialAssistantDraft.seoDescription,
        seoKeywords: initialAssistantDraft.seoKeywords
      });
      onClearAssistantDraft?.();
    }
  }, [initialAssistantDraft, onClearAssistantDraft, seriesScope]);

  useEffect(() => {
    if (initialOpenCreate) {
      handleStartCreateSeries();
      onClearInitialOpenCreate?.();
    }
  }, [initialOpenCreate, onClearInitialOpenCreate]);

  const handleStartEditSeries = (series: MovieItem) => {
    setEditingSeries(JSON.parse(JSON.stringify(series)));
  };

  const anySeriesUploadInProgress =
    posterUploadState.uploading || backdropUploadState.uploading || heroBannerUploadState.uploading;
  const anySeriesUploadFailed = Boolean(
    posterUploadState.error || backdropUploadState.error || heroBannerUploadState.error
  );

  const handleSaveSeries = async (e: React.FormEvent, forceStatus?: 'published' | 'draft') => {
    e.preventDefault();
    if (!editingSeries || !editingSeries.title) return;
    if (anySeriesUploadInProgress) {
      setErrorMessage('Please wait for the series image upload to finish before saving.');
      return;
    }
    if (anySeriesUploadFailed) {
      setErrorMessage('Series image upload failed. Please retry or remove the failed image before saving.');
      return;
    }

    try {
      const statusToSave = forceStatus || editingSeries.status || 'published';
      const cleanHeroBannerUrl = (editingSeries.heroBannerUrl || '').trim();
      const seriesUrl = (editingSeries.streamUrl || '').trim();
      const seriesLinkClass = seriesUrl ? classifyPlaybackLink(seriesUrl) : null;
      if (seriesUrl && seriesLinkClass && !seriesLinkClass.valid) {
        setErrorMessage(seriesLinkClass.error || 'Please enter a valid video or share link.');
        return;
      }

      const updatedSeries: MovieItem = {
        ...(editingSeries as MovieItem),
        slug: editingSeries.slug || editingSeries.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, ''),
        streamUrl: seriesLinkClass?.normalizedUrl || seriesUrl,
        originalStreamUrl: seriesLinkClass?.normalizedUrl || seriesUrl || undefined,
        externalFileId: seriesLinkClass?.externalFileId,
        heroBannerUrl: cleanHeroBannerUrl,
        heroBannerPublicId: cleanHeroBannerUrl ? editingSeries.heroBannerPublicId : undefined,
        heroFeatured: Boolean(editingSeries.heroFeatured),
        status: statusToSave,
        publishingStatus: statusToSave,
        updatedAt: new Date().toISOString()
      };

      const existingSeries = movies.find((m) => m.id === updatedSeries.id);
      const wasAlreadyPublished =
        Boolean(existingSeries) && existingSeries?.status !== 'draft';

      await onSaveMovie(updatedSeries);
      void logAdminActivity({
        action: existingSeries ? 'update_series' : 'create_series',
        category: 'content',
        targetId: updatedSeries.id,
        summary: `${existingSeries ? 'Updated' : 'Published'} ${seriesScope === 'web_series' ? 'web series' : 'TV series'} "${updatedSeries.title}"`
      });
      if (statusToSave === 'published' && !wasAlreadyPublished) {
        void triggerAutoPublishNotificationIfEnabled(updatedSeries, 'tv');
      }
      setErrorMessage(null);
      if (selectedSeries?.id === updatedSeries.id) {
        setSelectedSeries(updatedSeries);
      }
      setToastMessage(`Series "${updatedSeries.title}" saved as ${statusToSave.toUpperCase()}!`);
      setTimeout(() => setToastMessage(null), 3000);
      setEditingSeries(null);
    } catch (err: any) {
      setErrorMessage(`Save error: ${err.message || 'Permission denied'}`);
    }
  };

  const handleAddSeason = async () => {
    if (!selectedSeries) return;
    const currentSeasons = selectedSeries.seasons ? [...selectedSeries.seasons] : [];
    const newSeasonNumber = currentSeasons.length + 1;
    const newSeason: Season = {
      seasonNumber: newSeasonNumber,
      title: `Season ${newSeasonNumber}`,
      episodes: [
        {
          episodeNumber: 1,
          title: `Episode 1`,
          duration: '45m',
          synopsis: 'Opening chapter of the season.',
          thumbnail: selectedSeries.backdropUrl || 'https://images.unsplash.com/photo-1516321318423-f06f85e504b3?w=300',
          streamUrl: ''
        }
      ]
    };

    const updatedSeries: MovieItem = {
      ...selectedSeries,
      duration: `${newSeasonNumber} Seasons`,
      seasons: [...currentSeasons, newSeason]
    };

    await onSaveMovie(updatedSeries);
    setSelectedSeries(updatedSeries);
    showToast(`Added Season ${newSeasonNumber}`);
  };

  const handleSaveEpisode = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedSeries || !editingEpisode) return;
    if (episodeUploadState.uploading) {
      setErrorMessage('Please wait for the episode thumbnail upload to finish before saving.');
      return;
    }
    if (episodeUploadState.error) {
      setErrorMessage('Episode thumbnail upload failed. Please retry or remove the failed image before saving.');
      return;
    }

    const { seasonIdx, episodeIdx, episode } = editingEpisode;
    const seasons = selectedSeries.seasons ? [...selectedSeries.seasons] : [];
    if (!seasons[seasonIdx]) return;

    const targetSeason = { ...seasons[seasonIdx] };
    const episodes = [...targetSeason.episodes];

    const epUrl = (episode.streamUrl || '').trim();
    const epClass = epUrl ? classifyPlaybackLink(epUrl) : null;
    if (epUrl && epClass && !epClass.valid) {
      setErrorMessage(epClass.error || 'Please enter a valid episode video or share link.');
      return;
    }

    const normalizedEpUrl = epClass?.normalizedUrl || epUrl;
    if (episodeIdx === null) {
      const newEpNumber = episodes.length + 1;
      episodes.push({
        episodeNumber: newEpNumber,
        title: episode.title || `Episode ${newEpNumber}`,
        duration: episode.duration || '50m',
        synopsis: episode.synopsis || '',
        thumbnail: episode.thumbnail || selectedSeries.backdropUrl,
        ...(episode.thumbnailPublicId ? { thumbnailPublicId: episode.thumbnailPublicId } : {}),
        streamUrl: normalizedEpUrl,
        ...(normalizedEpUrl ? { originalStreamUrl: normalizedEpUrl } : {}),
        ...(epClass?.externalFileId ? { externalFileId: epClass.externalFileId } : {})
      });
    } else {
      episodes[episodeIdx] = {
        ...episodes[episodeIdx],
        ...episode,
        streamUrl: normalizedEpUrl,
        originalStreamUrl: normalizedEpUrl || undefined,
        externalFileId: epClass?.externalFileId
      } as Episode;
    }

    targetSeason.episodes = episodes;
    seasons[seasonIdx] = targetSeason;

    const updatedSeries: MovieItem = {
      ...selectedSeries,
      seasons,
      updatedAt: new Date().toISOString()
    };

    await onSaveMovie(updatedSeries);
    if (episodeIdx === null && updatedSeries.status !== 'draft') {
      void triggerAutoPublishNotificationIfEnabled(updatedSeries, 'episode');
    }
    setSelectedSeries(updatedSeries);
    setEditingEpisode(null);
    showToast('Episode saved successfully!');
  };

  const handleDeleteEpisode = async (seasonIdx: number, episodeIdx: number) => {
    if (!selectedSeries || !selectedSeries.seasons) return;
    const seasons = [...selectedSeries.seasons];
    const targetSeason = { ...seasons[seasonIdx] };
    targetSeason.episodes = targetSeason.episodes.filter((_, idx) => idx !== episodeIdx);
    seasons[seasonIdx] = targetSeason;

    const updatedSeries: MovieItem = {
      ...selectedSeries,
      seasons
    };

    await onSaveMovie(updatedSeries);
    setSelectedSeries(updatedSeries);
    showToast('Episode deleted');
  };

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3000);
  };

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

      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-extrabold text-white tracking-tight flex items-center gap-2">
            <Tv className="w-6 h-6 text-pink-400" />
            <span>
              {seriesScope === 'web_series'
                ? 'Web Series & Episodes'
                : seriesScope === 'tv_series'
                  ? 'TV Series & Episodes'
                  : 'TV & Web Series CMS'}
            </span>
          </h2>
          <p className="text-xs text-slate-300">
            Manage multi-season episodes, thumbnails, and TeraBox or direct stream URLs ({tvSeries.length} titles)
          </p>
        </div>

        <button
          onClick={handleStartCreateSeries}
          className="px-5 py-2.5 rounded-xl cine-btn-primary text-white font-bold text-xs flex items-center gap-2 transition-all hover:scale-105 shrink-0"
        >
          <Plus className="w-4 h-4" />
          <span>
            {seriesScope === 'web_series' ? 'Add New Web Series' : 'Add New TV Series'}
          </span>
        </button>
      </div>

      {/* Grid of Series & Detailed Episode Manager */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        
        {/* Left Column: Series List */}
        <div className="p-6 rounded-3xl bg-[#14060c] border border-red-500/20 flex flex-col gap-4">
          <h3 className="text-sm font-bold text-slate-200 uppercase tracking-wider">
            Series Catalog
          </h3>

          <div className="flex flex-col gap-3">
            {tvSeries.map(series => (
              <div
                key={series.id}
                onClick={() => setSelectedSeries(series)}
                className={`p-3.5 rounded-2xl border transition-all cursor-pointer flex items-center justify-between gap-3 ${selectedSeries?.id === series.id ? 'bg-[#dc143c]/20 border-[#ff2e88] shadow-lg shadow-red-600/15' : 'bg-white/5 border-white/5 hover:border-red-500/35'}`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  {series.posterUrl ? (
                    <img
                      src={series.posterUrl}
                      alt={series.title}
                      className="w-10 h-14 rounded-lg object-cover shrink-0 bg-slate-900"
                      referrerPolicy="no-referrer"
                    />
                  ) : (
                    <div className="w-10 h-14 rounded-lg bg-slate-900 border border-white/10 flex items-center justify-center shrink-0">
                      <Tv className="w-4 h-4 text-slate-500" />
                    </div>
                  )}
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <h4 className="font-bold text-white text-sm truncate">{series.title}</h4>
                    </div>
                    <p className="text-xs text-slate-400 flex items-center gap-1.5 mt-0.5">
                      <span>{series.seasons?.length || 1} Seasons</span>
                      <span>·</span>
                      <span>{series.releaseYear}</span>
                      <span>·</span>
                      <span className={`text-[10px] font-semibold uppercase ${series.status === 'draft' ? 'text-amber-400' : 'text-emerald-400'}`}>
                        {series.status || 'published'}
                      </span>
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-1 shrink-0">
                  <button
                    onClick={(e) => { e.stopPropagation(); handleStartEditSeries(series); }}
                    aria-label="Edit Series"
                    className="p-2 rounded-lg bg-white/5 hover:bg-white/10 text-slate-300"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                  </button>
                  <button
                    onClick={(e) => { e.stopPropagation(); setIsDeletingId(series.id); }}
                    aria-label="Delete Series"
                    className="p-2 rounded-lg bg-white/5 hover:bg-red-600/20 text-red-400"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Right Column: Seasons & Episodes Manager */}
        <div className="lg:col-span-2 p-6 rounded-3xl bg-[#14060c] border border-red-500/20 flex flex-col gap-6">
          {selectedSeries ? (
            <div className="flex flex-col gap-6">
              
              {/* Active Series Header */}
              <div className="flex items-center justify-between pb-4 border-b border-red-500/15 flex-wrap gap-4">
                <div className="flex items-center gap-4">
                  {selectedSeries.posterUrl ? (
                    <img
                      src={selectedSeries.posterUrl}
                      alt={selectedSeries.title}
                      className="w-12 h-16 rounded-xl object-cover bg-slate-900"
                      referrerPolicy="no-referrer"
                    />
                  ) : (
                    <div className="w-12 h-16 rounded-xl bg-slate-900 border border-white/10 flex items-center justify-center shrink-0">
                      <Tv className="w-5 h-5 text-slate-500" />
                    </div>
                  )}
                  <div>
                    <h3 className="text-lg font-bold text-white">{selectedSeries.title}</h3>
                    <p className="text-xs text-pink-300">
                      {(selectedSeries.genres || []).join(', ')} · {selectedSeries.rating} · {selectedSeries.language || 'English'}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2 flex-wrap">
                  {onPreviewMovie && (
                    <button
                      onClick={() => onPreviewMovie(selectedSeries)}
                      className="px-3.5 py-2 rounded-xl bg-white/5 hover:bg-white/10 text-slate-200 font-semibold text-xs border border-red-500/20 flex items-center gap-1.5"
                    >
                      <Eye className="w-3.5 h-3.5" />
                      <span>Preview</span>
                    </button>
                  )}
                  {onConfigureStreaming && (
                    <button
                      onClick={() => onConfigureStreaming(selectedSeries.id)}
                      className="px-3.5 py-2 rounded-xl bg-[#ff2e88]/15 hover:bg-[#ff2e88]/25 text-pink-200 font-semibold text-xs border border-pink-500/30 flex items-center gap-1.5"
                    >
                      <Video className="w-3.5 h-3.5" />
                      <span>Configure Streaming</span>
                    </button>
                  )}
                  <button
                    onClick={handleAddSeason}
                    className="px-4 py-2 rounded-xl bg-white/5 hover:bg-white/10 text-white font-semibold text-xs border border-red-500/20 flex items-center gap-2"
                  >
                    <Plus className="w-3.5 h-3.5 text-pink-400" />
                    <span>Add Season</span>
                  </button>
                </div>
              </div>

              {/* Seasons List */}
              <div className="flex flex-col gap-6">
                {(selectedSeries.seasons || []).map((season, seasonIdx) => (
                  <div key={season.seasonNumber} className="p-4 rounded-2xl bg-white/5 border border-red-500/15 flex flex-col gap-4">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <Layers className="w-4 h-4 text-pink-400" />
                        <h4 className="font-bold text-white text-sm">{season.title}</h4>
                        <span className="text-xs text-slate-300">({season.episodes.length} Episodes)</span>
                      </div>

                      <button
                        onClick={() => setEditingEpisode({
                          seasonIdx,
                          episodeIdx: null,
                          episode: {
                            title: `Episode ${season.episodes.length + 1}`,
                            duration: '45m',
                            synopsis: '',
                            thumbnail: selectedSeries.backdropUrl,
                            streamUrl: ''
                          }
                        })}
                        className="px-3 py-1 rounded-lg bg-[#dc143c]/25 hover:bg-[#dc143c] text-pink-200 hover:text-white text-xs font-semibold flex items-center gap-1.5 transition-colors"
                      >
                        <Plus className="w-3 h-3" />
                        <span>Add Episode</span>
                      </button>
                    </div>

                    {/* Episodes list */}
                    <div className="flex flex-col gap-2 pt-1">
                      {season.episodes.map((ep, epIdx) => (
                        <div key={ep.episodeNumber} className="flex items-center justify-between p-3 rounded-xl bg-[#090205] border border-red-500/15 hover:border-[#ff2e88]/40 transition-colors gap-3">
                          <div className="flex items-center gap-3 min-w-0">
                            {(ep.thumbnail || selectedSeries.backdropUrl) ? (
                              <img
                                src={ep.thumbnail || selectedSeries.backdropUrl}
                                alt={ep.title}
                                className="w-16 h-10 rounded-lg object-cover shrink-0 bg-slate-900"
                                referrerPolicy="no-referrer"
                              />
                            ) : (
                              <div className="w-16 h-10 rounded-lg bg-slate-900 border border-white/10 flex items-center justify-center shrink-0">
                                <Tv className="w-4 h-4 text-slate-500" />
                              </div>
                            )}
                            <div className="min-w-0">
                              <div className="text-xs font-bold text-white flex items-center gap-2">
                                <span className="truncate">{ep.episodeNumber}. {ep.title}</span>
                                {ep.streamUrl && (
                                  <span className="text-[9px] px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-300 font-mono flex items-center gap-1 shrink-0">
                                    <Video className="w-2.5 h-2.5" />
                                    <span>Stream Set</span>
                                  </span>
                                )}
                              </div>
                              <div className="text-[10px] text-slate-400 line-clamp-1">{ep.synopsis || 'No synopsis'} · {ep.duration}</div>
                            </div>
                          </div>

                          <div className="flex items-center gap-2 shrink-0">
                            <button
                              onClick={() => setEditingEpisode({
                                seasonIdx,
                                episodeIdx: epIdx,
                                episode: { ...ep }
                              })}
                              className="p-1.5 rounded-lg bg-white/5 hover:bg-white/10 text-slate-300"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                            </button>
                            <button
                              onClick={() => handleDeleteEpisode(seasonIdx, epIdx)}
                              className="p-1.5 rounded-lg bg-white/5 hover:bg-red-600/20 text-red-400"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>

            </div>
          ) : (
            <div className="py-24 flex flex-col items-center justify-center text-center gap-3">
              <Tv className="w-12 h-12 text-slate-600" />
              <h4 className="text-base font-bold text-white">Select a TV Series to Manage Seasons & Episodes</h4>
              <p className="text-xs text-slate-400 max-w-sm">
                Click any TV series in the left catalog to configure seasons, episode descriptions, and authorized per-episode video streams.
              </p>
            </div>
          )}
        </div>

      </div>

      {/* Add / Edit Series Modal */}
      {editingSeries && (
        <div className="fixed inset-0 z-50 bg-black/90 backdrop-blur-xl flex items-center justify-center p-4 overflow-y-auto animate-in fade-in duration-200">
          <div className="relative w-full max-w-2xl bg-[#0d0408] rounded-3xl border border-red-500/25 p-6 sm:p-8 shadow-2xl my-auto flex flex-col gap-6">
            <div className="flex items-center justify-between pb-4 border-b border-red-500/15 flex-wrap gap-3">
              <div className="flex items-center gap-3 flex-wrap">
                <div className="flex items-center gap-2">
                  <Tv className="w-5 h-5 text-pink-400" />
                  <h3 className="text-xl font-bold text-white">
                    {editingSeries.title ? `Edit Series: ${editingSeries.title}` : 'New TV Series'}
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
              <button onClick={() => setEditingSeries(null)} className="p-2 rounded-full bg-white/5 text-slate-300 hover:text-white">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={(e) => handleSaveSeries(e)} className="flex flex-col gap-4 max-h-[75vh] overflow-y-auto pr-1">
              {/* Live Metadata & Poster Card Preview Strip */}
              {(editingSeries.title || editingSeries.posterUrl || editingSeries.dataSource?.sourceId) && (
                <div className="p-3.5 rounded-2xl bg-[#16070d] border border-red-500/20 flex items-start gap-3.5">
                  <div className="w-16 h-24 rounded-xl overflow-hidden bg-neutral-950 border border-white/10 shrink-0 flex items-center justify-center">
                    {editingSeries.posterUrl ? (
                      <img
                        src={editingSeries.posterUrl}
                        alt={editingSeries.title || 'Series poster preview'}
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
                        {editingSeries.title || 'Untitled Series'}
                      </span>
                      {editingSeries.dataSource?.provider && (
                        <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-300 border border-emerald-500/25">
                          {editingSeries.dataSource.provider.toUpperCase()} · {editingSeries.dataSource.sourceId}
                        </span>
                      )}
                    </div>
                    <div className="text-[11px] text-neutral-400">
                      {[
                        editingSeries.releaseDate || editingSeries.releaseYear || 'Year N/A',
                        editingSeries.language || 'Language N/A',
                        editingSeries.countryOfOrigin
                      ]
                        .filter(Boolean)
                        .join(' · ')}
                    </div>
                    <div className="flex items-center gap-2 pt-1 flex-wrap">
                      <button
                        type="button"
                        onClick={() => seriesPosterRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' })}
                        className="px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/15 text-[11px] font-semibold text-white"
                      >
                        Replace Poster
                      </button>
                      <button
                        type="button"
                        onClick={() => seriesDetailsRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' })}
                        className="px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/15 text-[11px] font-semibold text-white"
                      >
                        Edit Details
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          seriesWatchLinkRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
                          seriesWatchLinkRef.current?.focus();
                        }}
                        className="px-2.5 py-1 rounded-lg bg-emerald-600/25 hover:bg-emerald-600/40 text-emerald-200 border border-emerald-500/30 text-[11px] font-semibold"
                      >
                        Add Watch Link
                      </button>
                    </div>
                  </div>
                </div>
              )}

              <div ref={seriesDetailsRef} className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="flex flex-col gap-1.5">
                  <label className="text-xs font-bold text-slate-300 uppercase">Title</label>
                  <input
                    type="text"
                    required
                    value={editingSeries.title || ''}
                    onChange={(e) => setEditingSeries({ ...editingSeries, title: e.target.value })}
                    className="bg-[#16070d] border border-red-500/20 rounded-xl px-4 py-2.5 text-xs text-white focus:outline-none focus:border-[#e11d48]"
                  />
                </div>
                <div className="grid grid-cols-3 gap-2">
                  <div className="flex flex-col gap-1.5">
                    <label className="text-xs font-bold text-slate-300 uppercase">Release Year</label>
                    <input
                      type="number"
                      value={editingSeries.releaseYear || 2026}
                      onChange={(e) => setEditingSeries({ ...editingSeries, releaseYear: Number(e.target.value) })}
                      className="bg-[#16070d] border border-red-500/20 rounded-xl px-3 py-2.5 text-xs text-white focus:outline-none focus:border-[#e11d48]"
                    />
                  </div>
                  <div className="flex flex-col gap-1.5">
                    <label className="text-xs font-bold text-slate-300 uppercase">Release Date</label>
                    <input
                      type="text"
                      value={editingSeries.releaseDate || ''}
                      placeholder="YYYY-MM-DD"
                      onChange={(e) => setEditingSeries({ ...editingSeries, releaseDate: e.target.value })}
                      className="bg-[#16070d] border border-red-500/20 rounded-xl px-3 py-2.5 text-xs text-white focus:outline-none focus:border-[#e11d48]"
                    />
                  </div>
                  <div className="flex flex-col gap-1.5">
                    <label className="text-xs font-bold text-slate-300 uppercase">Rating</label>
                    <input
                      type="text"
                      value={editingSeries.rating || 'TV-MA'}
                      onChange={(e) => setEditingSeries({ ...editingSeries, rating: e.target.value })}
                      className="bg-[#16070d] border border-red-500/20 rounded-xl px-3 py-2.5 text-xs text-white focus:outline-none focus:border-[#e11d48]"
                    />
                  </div>
                </div>
              </div>

              <div className="flex flex-col gap-1.5">
                <label className="text-xs font-bold text-slate-300 uppercase">Synopsis</label>
                <textarea
                  rows={3}
                  value={editingSeries.synopsis || ''}
                  onChange={(e) => setEditingSeries({ ...editingSeries, synopsis: e.target.value })}
                  className="bg-[#16070d] border border-red-500/20 rounded-xl px-4 py-2 text-xs text-white resize-none focus:outline-none focus:border-[#e11d48]"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="flex flex-col gap-1.5">
                  <label className="text-xs font-bold text-slate-300 uppercase">Original Title</label>
                  <input
                    type="text"
                    value={editingSeries.originalTitle || ''}
                    placeholder="Original / local-language title"
                    onChange={(e) => setEditingSeries({ ...editingSeries, originalTitle: e.target.value })}
                    className="bg-[#16070d] border border-red-500/20 rounded-xl px-4 py-2 text-xs text-white focus:outline-none focus:border-[#e11d48]"
                  />
                </div>
                <div className="flex flex-col gap-1.5">
                  <label className="text-xs font-bold text-slate-300 uppercase">Country of Origin</label>
                  <input
                    type="text"
                    value={editingSeries.countryOfOrigin || ''}
                    placeholder="e.g. South Korea, Turkey, Japan, United States"
                    onChange={(e) => setEditingSeries({ ...editingSeries, countryOfOrigin: e.target.value })}
                    className="bg-[#16070d] border border-red-500/20 rounded-xl px-4 py-2 text-xs text-white focus:outline-none focus:border-[#e11d48]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="flex flex-col gap-1.5">
                  <label className="text-xs font-bold text-slate-300 uppercase">Creator / Showrunner</label>
                  <input
                    type="text"
                    value={editingSeries.director || ''}
                    onChange={(e) => setEditingSeries({ ...editingSeries, director: e.target.value })}
                    className="bg-[#16070d] border border-red-500/20 rounded-xl px-4 py-2 text-xs text-white focus:outline-none focus:border-[#e11d48]"
                  />
                </div>
                <div className="flex flex-col gap-1.5">
                  <label className="text-xs font-bold text-slate-300 uppercase">Language</label>
                  <input
                    type="text"
                    value={editingSeries.language || 'English'}
                    onChange={(e) => setEditingSeries({ ...editingSeries, language: e.target.value })}
                    list="admin-series-language-suggestions"
                    className="bg-[#16070d] border border-red-500/20 rounded-xl px-4 py-2 text-xs text-white focus:outline-none focus:border-[#e11d48]"
                  />
                  <datalist id="admin-series-language-suggestions">
                    {availableLanguages.map(lang => (
                      <option key={lang} value={lang} />
                    ))}
                    <option value="Turkish" />
                    <option value="Urdu" />
                    <option value="Hindi" />
                    <option value="Arabic" />
                    <option value="Chinese" />
                  </datalist>
                </div>
                <div className="flex flex-col gap-1.5">
                  <label className="text-xs font-bold text-slate-300 uppercase">Genres (comma separated)</label>
                  <input
                    type="text"
                    value={editingSeries.genres ? editingSeries.genres.join(', ') : ''}
                    onChange={(e) => setEditingSeries({
                      ...editingSeries,
                      genres: e.target.value.split(',').map(s => s.trim()).filter(Boolean)
                    })}
                    className="bg-[#16070d] border border-red-500/20 rounded-xl px-4 py-2 text-xs text-white focus:outline-none focus:border-[#e11d48]"
                  />
                </div>
              </div>

              <div ref={seriesPosterRef} className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <ImageUploadField
                  label="Series Poster (3:4)"
                  folder="posters"
                  contentId={editingSeries.id || 'series'}
                  value={editingSeries.posterUrl || ''}
                  publicId={editingSeries.posterPublicId}
                  onChange={(url) => setEditingSeries(prev => (prev ? { ...prev, posterUrl: url } : prev))}
                  onPublicIdChange={(pubId) => setEditingSeries(prev => (prev ? { ...prev, posterPublicId: pubId } : prev))}
                  onUploadStateChange={setPosterUploadState}
                  aspect="poster"
                />
                <ImageUploadField
                  label="Series Backdrop (16:9)"
                  folder="backdrops"
                  contentId={editingSeries.id || 'series'}
                  value={editingSeries.backdropUrl || ''}
                  publicId={editingSeries.backdropPublicId}
                  onChange={(url) => setEditingSeries(prev => (prev ? { ...prev, backdropUrl: url } : prev))}
                  onPublicIdChange={(pubId) => setEditingSeries(prev => (prev ? { ...prev, backdropPublicId: pubId } : prev))}
                  onUploadStateChange={setBackdropUploadState}
                  aspect="backdrop"
                />
              </div>

              <div className="p-3.5 rounded-2xl bg-[#16070d] border border-red-500/20 flex flex-col gap-2">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <span className="text-xs font-bold text-slate-200 uppercase">
                    Homepage Hero Banner (Optional 3:1 Wide)
                  </span>
                  <label className="flex items-center gap-2 cursor-pointer text-xs text-amber-300 font-semibold">
                    <input
                      type="checkbox"
                      checked={editingSeries.heroFeatured || false}
                      onChange={(e) => setEditingSeries({ ...editingSeries, heroFeatured: e.target.checked })}
                      className="accent-[#e11d48] rounded"
                    />
                    <span>Pin to Hero Banner</span>
                  </label>
                </div>
                <ImageUploadField
                  label="Custom Series Hero Banner (3:1 Wide)"
                  folder="hero_banners"
                  contentId={editingSeries.id || 'series'}
                  value={editingSeries.heroBannerUrl || ''}
                  publicId={editingSeries.heroBannerPublicId}
                  onChange={(url) => setEditingSeries(prev => (prev ? { ...prev, heroBannerUrl: url } : prev))}
                  onPublicIdChange={(pubId) => setEditingSeries(prev => (prev ? { ...prev, heroBannerPublicId: pubId } : prev))}
                  onUploadStateChange={setHeroBannerUploadState}
                  aspect="banner"
                />
              </div>

              {/* Manual Watch Link (Series / Primary Stream — never overwritten by Metadata Fetcher) */}
              <div className="flex flex-col gap-1.5 p-3.5 rounded-2xl bg-[#16070d] border border-red-500/20">
                <label className="text-xs font-bold text-slate-200 uppercase flex items-center gap-1.5">
                  <Link2 className="w-3.5 h-3.5 text-pink-400" />
                  <span>Watch Link (Manual Authorized URL)</span>
                </label>
                <input
                  ref={seriesWatchLinkRef}
                  type="url"
                  value={editingSeries.streamUrl || ''}
                  onChange={(e) => setEditingSeries({ ...editingSeries, streamUrl: e.target.value })}
                  className="bg-[#090205] border border-red-500/20 rounded-xl px-4 py-2.5 text-xs text-white font-mono focus:outline-none focus:border-[#e11d48]"
                  placeholder="https://.../stream.m3u8, YouTube/Vimeo/Drive, or TeraBox link (optional; or set per episode)"
                />
                {editingSeries.streamUrl?.trim() && (() => {
                  const seriesLink = classifyPlaybackLink(editingSeries.streamUrl!);
                  return (
                    <span className={`text-[10px] font-mono ${!seriesLink.valid ? 'text-red-400' : seriesLink.providerKey === 'google_drive' ? 'text-amber-300' : 'text-emerald-300'}`}>
                      {seriesLink.valid
                        ? `${seriesLink.providerName}${seriesLink.externalFileId ? ` · File ID: ${seriesLink.externalFileId}` : ''} · ${seriesLink.note || seriesLink.type.toUpperCase()}`
                        : seriesLink.error}
                    </span>
                  );
                })()}
                <span className="text-[10px] text-slate-400">
                  Metadata fetcher never modifies or deletes your Watch Links. Per-episode links can also be edited in the Seasons &amp; Episodes panel.
                </span>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="flex flex-col gap-1.5">
                  <label className="text-xs font-bold text-slate-300 uppercase">Trailer URL</label>
                  <input
                    type="url"
                    value={editingSeries.trailerUrl || ''}
                    onChange={(e) => setEditingSeries({ ...editingSeries, trailerUrl: e.target.value })}
                    className="bg-[#16070d] border border-red-500/20 rounded-xl px-4 py-2 text-xs text-white font-mono text-[11px] focus:outline-none focus:border-[#e11d48]"
                    placeholder="https://www.youtube.com/watch?v=..."
                  />
                </div>
                <div className="flex flex-col gap-1.5">
                  <label className="text-xs font-bold text-slate-300 uppercase">Publishing Status</label>
                  <select
                    value={editingSeries.status || 'published'}
                    onChange={(e) => setEditingSeries({ ...editingSeries, status: e.target.value as any })}
                    className="bg-[#16070d] border border-red-500/20 rounded-xl px-4 py-2 text-xs text-white focus:outline-none focus:border-[#e11d48]"
                  >
                    <option value="published">Published</option>
                    <option value="draft">Draft (Private)</option>
                    <option value="archived">Archived</option>
                  </select>
                </div>
              </div>

              <div className="flex items-center gap-6 pt-1">
                <label className="flex items-center gap-2 cursor-pointer text-xs text-slate-200">
                  <input
                    type="checkbox"
                    checked={editingSeries.featured || false}
                    onChange={(e) => setEditingSeries({ ...editingSeries, featured: e.target.checked })}
                    className="accent-[#e11d48] rounded"
                  />
                  <span>Featured Series</span>
                </label>

                <label className="flex items-center gap-2 cursor-pointer text-xs text-slate-200">
                  <input
                    type="checkbox"
                    checked={editingSeries.trending || false}
                    onChange={(e) => setEditingSeries({ ...editingSeries, trending: e.target.checked })}
                    className="accent-[#e11d48] rounded"
                  />
                  <span>Trending Series</span>
                </label>
              </div>

              <div className="flex items-center justify-end gap-3 pt-4 border-t border-red-500/15 flex-wrap">
                <button
                  type="button"
                  onClick={() => setEditingSeries(null)}
                  className="px-5 py-2.5 rounded-xl bg-white/5 text-slate-200 text-xs font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={anySeriesUploadInProgress}
                  onClick={(e) => handleSaveSeries(e, 'draft')}
                  className="px-5 py-2.5 rounded-xl bg-amber-600/20 hover:bg-amber-600/30 text-amber-300 border border-amber-500/30 text-xs font-bold disabled:opacity-50"
                >
                  Save as Draft
                </button>
                <button
                  type="button"
                  disabled={anySeriesUploadInProgress}
                  onClick={(e) => handleSaveSeries(e, 'published')}
                  className="px-6 py-2.5 rounded-xl cine-btn-primary text-white font-bold text-xs disabled:opacity-50"
                >
                  {anySeriesUploadInProgress ? 'Waiting for Upload...' : 'Save & Publish Series'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Add / Edit Episode Modal */}
      {editingEpisode && (
        <div className="fixed inset-0 z-50 bg-black/90 backdrop-blur-xl flex items-center justify-center p-4 animate-in fade-in duration-200">
          <div className="relative w-full max-w-lg max-h-[90vh] overflow-y-auto bg-[#0d0408] rounded-3xl border border-red-500/25 p-6 shadow-2xl flex flex-col gap-4">
            <div className="flex items-center justify-between pb-3 border-b border-red-500/15">
              <h4 className="font-bold text-white text-base">
                {editingEpisode.episodeIdx === null ? 'Add New Episode' : 'Edit Episode'}
              </h4>
              <button onClick={() => setEditingEpisode(null)} className="p-1 rounded-full bg-white/5 text-slate-300 hover:text-white">
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveEpisode} className="flex flex-col gap-3">
              <div className="flex flex-col gap-1">
                <label className="text-xs font-bold text-slate-300 uppercase">Episode Title</label>
                <input
                  type="text"
                  required
                  value={editingEpisode.episode.title || ''}
                  onChange={(e) => setEditingEpisode({
                    ...editingEpisode,
                    episode: { ...editingEpisode.episode, title: e.target.value }
                  })}
                  className="bg-[#16070d] border border-red-500/20 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-[#e11d48]"
                />
              </div>

              <div className="flex flex-col gap-1">
                <label className="text-xs font-bold text-slate-300 uppercase">Duration</label>
                <input
                  type="text"
                  value={editingEpisode.episode.duration || '50m'}
                  onChange={(e) => setEditingEpisode({
                    ...editingEpisode,
                    episode: { ...editingEpisode.episode, duration: e.target.value }
                  })}
                  className="bg-[#16070d] border border-red-500/20 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-[#e11d48]"
                />
              </div>

              <div className="flex flex-col gap-1">
                <label className="text-xs font-bold text-slate-300 uppercase">Episode Synopsis</label>
                <textarea
                  rows={3}
                  value={editingEpisode.episode.synopsis || ''}
                  onChange={(e) => setEditingEpisode({
                    ...editingEpisode,
                    episode: { ...editingEpisode.episode, synopsis: e.target.value }
                  })}
                  className="bg-[#16070d] border border-red-500/20 rounded-xl px-3 py-2 text-xs text-white resize-none focus:outline-none focus:border-[#e11d48]"
                />
              </div>

              <ImageUploadField
                label="Episode Thumbnail (Cloudinary)"
                folder="backdrops"
                contentId={`${selectedSeries?.id || 'series'}_s${editingEpisode.seasonIdx + 1}_ep${editingEpisode.episode.episodeNumber || 'new'}`}
                value={editingEpisode.episode.thumbnail || ''}
                publicId={editingEpisode.episode.thumbnailPublicId}
                onChange={(url) =>
                  setEditingEpisode((prev) =>
                    prev ? { ...prev, episode: { ...prev.episode, thumbnail: url } } : prev
                  )
                }
                onPublicIdChange={(pubId) =>
                  setEditingEpisode((prev) =>
                    prev ? { ...prev, episode: { ...prev.episode, thumbnailPublicId: pubId } } : prev
                  )
                }
                onUploadStateChange={setEpisodeUploadState}
                aspect="backdrop"
              />

              <div className="flex flex-col gap-1">
                <label className="text-xs font-bold text-slate-300 uppercase">
                  Episode Video / Share / Embed URL
                </label>
                <input
                  type="url"
                  placeholder="https://.../ep.mp4, .m3u8, .mpd, YouTube/Vimeo/Drive, or TeraBox link"
                  value={editingEpisode.episode.streamUrl || ''}
                  onChange={(e) => setEditingEpisode({
                    ...editingEpisode,
                    episode: { ...editingEpisode.episode, streamUrl: e.target.value }
                  })}
                  className="bg-[#16070d] border border-red-500/20 rounded-xl px-3 py-2 text-xs text-white font-mono text-[11px] focus:outline-none focus:border-[#e11d48]"
                />
                {editingEpisode.episode.streamUrl?.trim() && (() => {
                  const epClass = classifyPlaybackLink(editingEpisode.episode.streamUrl!);
                  return (
                    <span className={`text-[10px] font-mono ${!epClass.valid ? 'text-red-400' : epClass.providerKey === 'google_drive' ? 'text-amber-300' : 'text-emerald-300'}`}>
                      {epClass.valid
                        ? `${epClass.providerName}${epClass.externalFileId ? ` · File ID: ${epClass.externalFileId}` : ''} · ${epClass.providerKey === 'google_drive' ? 'Validate accessibility in Video Streaming panel' : epClass.playableInApp ? 'Plays in player' : 'Opens on original platform'}`
                        : epClass.error}
                    </span>
                  );
                })()}
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-red-500/15">
                <button
                  type="button"
                  onClick={() => setEditingEpisode(null)}
                  className="px-4 py-2 rounded-xl bg-white/5 text-slate-200 text-xs"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={episodeUploadState.uploading}
                  className="px-5 py-2 rounded-xl cine-btn-primary text-white font-bold text-xs disabled:opacity-50"
                >
                  {episodeUploadState.uploading ? 'Waiting for Upload...' : 'Save Episode'}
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
              <h4 className="text-lg font-bold text-white">Delete TV Series?</h4>
              <p className="text-xs text-slate-400 mt-1">
                This will delete the entire series including all seasons and episodes from Firestore.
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
                onClick={async () => {
                  await onRemoveMovie(isDeletingId);
                  if (selectedSeries?.id === isDeletingId) setSelectedSeries(null);
                  setIsDeletingId(null);
                  showToast('Series deleted');
                }}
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
        onSelectResult={handleSelectSeriesMetadataResult}
        defaultTypeFilter="tv"
        existingMovies={movies}
        onOpenExisting={(existing) => setEditingSeries(JSON.parse(JSON.stringify(existing)))}
      />
    </div>
  );
};
