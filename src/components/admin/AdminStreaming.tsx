import React, { useState, useEffect, useMemo } from 'react';
import {
  Video, Search, Film, Tv, Play, Save, Trash2, Plus,
  Subtitles, CheckCircle2, AlertCircle, ShieldCheck,
  UploadCloud, X, Activity, RefreshCw, ExternalLink
} from 'lucide-react';
import {
  MovieItem,
  StreamingConfig,
  QualitySource,
  SubtitleTrack,
  StreamType
} from '../../types/movie';
import {
  getStreamingConfig,
  saveMovieStreamingConfig,
  saveEpisodeStreamingConfig,
  removeStreamingSource,
  classifyPlaybackLink,
  inspectPlaybackLinkOnServer,
  ServerLinkInspectionResult,
  validateSubtitleUrl,
  getEpisodeConfigKey
} from '../../services/streamingService';
import { readSubtitleFileText } from '../../services/storageService';
import { AdminStreamPreviewModal } from './AdminStreamPreviewModal';

interface AdminStreamingProps {
  movies: MovieItem[];
  initialSelectedMovieId?: string | null;
  onSaveMovie: (movie: MovieItem) => Promise<boolean>;
  onRefreshMovies?: () => Promise<void> | void;
}

const GENUINE_QUALITY_LABELS = [
  'Auto',
  '2160p 4K',
  '1440p 2K',
  '1080p Full HD',
  '720p HD',
  '480p',
  '360p'
];

export const AdminStreaming: React.FC<AdminStreamingProps> = ({
  movies,
  initialSelectedMovieId,
  onSaveMovie,
  onRefreshMovies
}) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [typeFilter, setTypeFilter] = useState<'all' | 'movie' | 'tv'>('all');
  const [selectedId, setSelectedId] = useState<string | null>(initialSelectedMovieId || null);

  // Loaded streaming config from Firestore streamingConfigs/{id}
  const [loadedConfig, setLoadedConfig] = useState<StreamingConfig | null>(null);
  const [loadingConfig, setLoadingConfig] = useState(false);

  // TV Season/Episode selection
  const [selectedSeasonIdx, setSelectedSeasonIdx] = useState(0);
  const [selectedEpisodeIdx, setSelectedEpisodeIdx] = useState(0);

  // Form states for current target (movie or selected episode)
  const [providerName, setProviderName] = useState('');
  const [streamUrl, setStreamUrl] = useState('');
  const [backupStreamUrl, setBackupStreamUrl] = useState('');
  const [verifiedStreamType, setVerifiedStreamType] = useState<StreamType | undefined>(undefined);
  const [inspectionReport, setInspectionReport] = useState<ServerLinkInspectionResult | null>(null);
  const [isInspecting, setIsInspecting] = useState(false);

  const [qualities, setQualities] = useState<QualitySource[]>([]);
  const [subtitles, setSubtitles] = useState<SubtitleTrack[]>([]);

  // Quality add helper
  const [newQualityLabel, setNewQualityLabel] = useState('1080p Full HD');
  const [newQualityUrl, setNewQualityUrl] = useState('');

  // Subtitle add helper
  const [newSubLang, setNewSubLang] = useState('en');
  const [newSubLabel, setNewSubLabel] = useState('English (CC)');
  const [newSubUrl, setNewSubUrl] = useState('');

  // Action states
  const [isSaving, setIsSaving] = useState(false);
  const [isRemoving, setIsRemoving] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [testingPreview, setTestingPreview] = useState<{
    movie: MovieItem;
    config: StreamingConfig;
    seasonIdx: number;
    episodeIdx: number;
  } | null>(null);

  useEffect(() => {
    if (initialSelectedMovieId) {
      setSelectedId(initialSelectedMovieId);
    }
  }, [initialSelectedMovieId]);

  const selectedMovie = useMemo(
    () => movies.find(m => m.id === selectedId) || null,
    [movies, selectedId]
  );

  const filteredCatalog = useMemo(() => {
    return movies.filter(m => {
      const matchesSearch = m.title.toLowerCase().includes(searchTerm.toLowerCase());
      const matchesType = typeFilter === 'all' || m.type === typeFilter;
      return matchesSearch && matchesType;
    });
  }, [movies, searchTerm, typeFilter]);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 3500);
  };

  // Fetch streamingConfigs/{id} whenever selectedMovie changes
  useEffect(() => {
    let active = true;
    async function load() {
      if (!selectedMovie) {
        setLoadedConfig(null);
        return;
      }
      setLoadingConfig(true);
      setErrorMsg(null);
      setInspectionReport(null);
      setVerifiedStreamType(undefined);
      setSelectedSeasonIdx(0);
      setSelectedEpisodeIdx(0);
      const cfg = await getStreamingConfig(selectedMovie.id);
      if (active) {
        setLoadedConfig(cfg);
        setLoadingConfig(false);
      }
    }
    load();
    return () => { active = false; };
  }, [selectedMovie?.id]);

  // Populate editor fields from loadedConfig (for Movie or active TV Episode)
  useEffect(() => {
    if (!selectedMovie) return;
    setInspectionReport(null);

    if (selectedMovie.type === 'movie') {
      const legacyQualities: QualitySource[] = (selectedMovie.videoSources || []).map(entry => {
        if (entry.includes('|')) {
          const [label, ...rest] = entry.split('|');
          return { label: label.trim(), url: rest.join('|').trim() };
        }
        return { label: 'HD', url: entry.trim() };
      }).filter(q => Boolean(q.url));

      setProviderName(loadedConfig?.providerName || '');
      setStreamUrl(loadedConfig?.originalStreamUrl || loadedConfig?.streamUrl || selectedMovie.originalStreamUrl || selectedMovie.streamUrl || '');
      setBackupStreamUrl(loadedConfig?.backupStreamUrl || '');
      setVerifiedStreamType(loadedConfig?.streamType);
      setQualities(loadedConfig?.qualities?.length ? loadedConfig.qualities : legacyQualities);
      setSubtitles(loadedConfig?.subtitles || []);
    } else {
      const season = selectedMovie.seasons?.[selectedSeasonIdx];
      const episode = season?.episodes?.[selectedEpisodeIdx];
      if (!season || !episode) {
        setProviderName('');
        setStreamUrl('');
        setBackupStreamUrl('');
        setVerifiedStreamType(undefined);
        setQualities([]);
        setSubtitles([]);
        return;
      }
      const key = getEpisodeConfigKey(season.seasonNumber, episode.episodeNumber);
      const epCfg = loadedConfig?.episodes?.[key];

      setProviderName(epCfg?.providerName || '');
      setStreamUrl(epCfg?.originalStreamUrl || epCfg?.streamUrl || episode.originalStreamUrl || episode.streamUrl || '');
      setBackupStreamUrl(epCfg?.backupStreamUrl || '');
      setVerifiedStreamType(epCfg?.streamType);
      setQualities(epCfg?.qualities || []);
      setSubtitles(epCfg?.subtitles || []);
    }
  }, [selectedMovie, loadedConfig, selectedSeasonIdx, selectedEpisodeIdx]);

  const urlClassification = useMemo(() => {
    if (!streamUrl.trim()) return null;
    return classifyPlaybackLink(streamUrl);
  }, [streamUrl]);

  const backupClassification = useMemo(() => {
    if (!backupStreamUrl.trim()) return null;
    return classifyPlaybackLink(backupStreamUrl);
  }, [backupStreamUrl]);

  const handlePrimaryUrlChange = (nextVal: string) => {
    setStreamUrl(nextVal);
    setVerifiedStreamType(undefined);
    setInspectionReport(null);
  };

  const handleInspectPrimaryLink = async () => {
    if (!streamUrl.trim()) {
      setErrorMsg('Paste a video URL first before validating.');
      return;
    }
    setErrorMsg(null);
    setIsInspecting(true);
    try {
      const report = await inspectPlaybackLinkOnServer(streamUrl);
      setInspectionReport(report);
      if (report.classification.valid && report.classification.type !== 'unsupported') {
        setVerifiedStreamType(report.classification.type);
        if (!providerName.trim()) {
          setProviderName(report.classification.providerName);
        }
      }
    } finally {
      setIsInspecting(false);
    }
  };

  const handleAddQuality = () => {
    setErrorMsg(null);
    const check = classifyPlaybackLink(newQualityUrl);
    if (!check.valid || check.mode !== 'direct') {
      setErrorMsg(
        check.error || 'Quality variants require direct MP4, WebM, HLS (.m3u8), or DASH (.mpd) URLs.'
      );
      return;
    }
    setQualities(prev => [
      ...prev.filter(q => q.label !== newQualityLabel),
      { label: newQualityLabel, url: check.normalizedUrl! }
    ]);
    setNewQualityUrl('');
  };

  const handleRemoveQuality = (idx: number) => {
    setQualities(prev => prev.filter((_, i) => i !== idx));
  };

  const handleSubtitleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    setErrorMsg(null);
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    try {
      const { format, content } = await readSubtitleFileText(file);
      const track: SubtitleTrack = {
        id: `sub_${Date.now()}`,
        language: newSubLang.trim() || 'en',
        label: newSubLabel.trim() || file.name,
        format,
        content
      };
      setSubtitles(prev => [...prev, track]);
      showToast(`Loaded subtitle file "${file.name}" (${format.toUpperCase()})`);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Failed to read subtitle file.');
    }
  };

  const handleAddSubtitleUrl = () => {
    setErrorMsg(null);
    if (!validateSubtitleUrl(newSubUrl)) {
      setErrorMsg('Please enter a valid http(s) WebVTT (.vtt) or SRT (.srt) subtitle URL.');
      return;
    }
    const format: 'srt' | 'vtt' = newSubUrl.toLowerCase().includes('.srt') ? 'srt' : 'vtt';
    const track: SubtitleTrack = {
      id: `sub_${Date.now()}`,
      language: newSubLang.trim() || 'en',
      label: newSubLabel.trim() || newSubLang.toUpperCase(),
      format,
      url: newSubUrl.trim()
    };
    setSubtitles(prev => [...prev, track]);
    setNewSubUrl('');
  };

  const handleRemoveSubtitle = (id: string) => {
    setSubtitles(prev => prev.filter(s => s.id !== id));
  };

  const buildPreviewConfig = (): StreamingConfig | null => {
    if (!selectedMovie) return null;
    const urlCheck = classifyPlaybackLink(streamUrl);
    const primaryUrl = urlCheck.valid ? urlCheck.normalizedUrl! : qualities[0]?.url || '';
    if (!primaryUrl) return null;

    const effectiveType: StreamType =
      urlCheck.providerKey === 'google_drive'
        ? 'embed'
        : verifiedStreamType && verifiedStreamType !== 'unsupported'
          ? verifiedStreamType
          : urlCheck.type || 'mp4';

    const backupCheck = backupStreamUrl.trim() ? classifyPlaybackLink(backupStreamUrl) : null;
    const effectiveProvider = providerName.trim() || urlCheck.providerName;

    if (selectedMovie.type === 'movie') {
      return {
        id: selectedMovie.id,
        movieId: selectedMovie.id,
        contentType: 'movie',
        providerName: effectiveProvider,
        streamUrl: primaryUrl,
        streamType: effectiveType,
        embedUrl: effectiveType === 'embed' ? urlCheck.embedUrl : undefined,
        backupStreamUrl: backupCheck?.valid ? backupCheck.normalizedUrl : undefined,
        backupStreamType: backupCheck?.valid ? backupCheck.type : undefined,
        backupProviderName: backupCheck?.valid ? backupCheck.providerName : undefined,
        qualities,
        subtitles,
        enabled: true,
        updatedAt: new Date().toISOString()
      };
    }

    const season = selectedMovie.seasons?.[selectedSeasonIdx];
    const episode = season?.episodes?.[selectedEpisodeIdx];
    if (!season || !episode) return null;
    const key = getEpisodeConfigKey(season.seasonNumber, episode.episodeNumber);

    return {
      ...(loadedConfig || {
        id: selectedMovie.id,
        movieId: selectedMovie.id,
        contentType: 'tv',
        providerName: effectiveProvider,
        streamUrl: '',
        streamType: 'mp4',
        qualities: [],
        subtitles: [],
        enabled: true,
        updatedAt: new Date().toISOString()
      }),
      episodes: {
        ...(loadedConfig?.episodes || {}),
        [key]: {
          seasonNumber: season.seasonNumber,
          episodeNumber: episode.episodeNumber,
          providerName: effectiveProvider,
          streamUrl: primaryUrl,
          streamType: effectiveType,
          embedUrl: effectiveType === 'embed' ? urlCheck.embedUrl : undefined,
          backupStreamUrl: backupCheck?.valid ? backupCheck.normalizedUrl : undefined,
          backupStreamType: backupCheck?.valid ? backupCheck.type : undefined,
          backupProviderName: backupCheck?.valid ? backupCheck.providerName : undefined,
          qualities,
          subtitles
        }
      }
    };
  };

  const persistStreamingConfig = async (): Promise<StreamingConfig | null> => {
    if (!selectedMovie) return null;

    if (selectedMovie.type === 'movie') {
      const saved = await saveMovieStreamingConfig(selectedMovie, {
        providerName,
        streamUrl,
        streamTypeOverride: verifiedStreamType,
        backupStreamUrl,
        qualities,
        subtitles,
        enabled: true
      });
      setLoadedConfig(saved);
      await onRefreshMovies?.();
      showToast(`Saved playback configuration for "${selectedMovie.title}".`);
      return saved;
    }

    const season = selectedMovie.seasons?.[selectedSeasonIdx];
    const episode = season?.episodes?.[selectedEpisodeIdx];
    if (!season || !episode) {
      throw new Error('Select a valid season and episode first.');
    }

    const primaryUrlCheck = classifyPlaybackLink(streamUrl);
    const primaryUrl = primaryUrlCheck.valid
      ? primaryUrlCheck.normalizedUrl!
      : qualities[0]?.url || '';

    if (!primaryUrl) {
      throw new Error(
        primaryUrlCheck.error ||
          'A valid stream URL (MP4/WebM/HLS/DASH), official embed URL, or TeraBox/external share link is required.'
      );
    }

    const effectiveType: StreamType =
      primaryUrlCheck.providerKey === 'google_drive'
        ? 'embed'
        : verifiedStreamType && verifiedStreamType !== 'unsupported'
          ? verifiedStreamType
          : primaryUrlCheck.type;

    const saved = await saveEpisodeStreamingConfig(selectedMovie, {
      seasonNumber: season.seasonNumber,
      episodeNumber: episode.episodeNumber,
      providerName: providerName.trim() || primaryUrlCheck.providerName,
      streamUrl: primaryUrl,
      streamType: effectiveType,
      embedUrl: effectiveType === 'embed' ? primaryUrlCheck.embedUrl : undefined,
      backupStreamUrl: backupStreamUrl.trim() || undefined,
      qualities,
      subtitles
    });
    setLoadedConfig(saved);
    await onRefreshMovies?.();
    showToast(`Saved stream for S${season.seasonNumber} E${episode.episodeNumber} — ${episode.title}`);
    return saved;
  };

  const handleSaveConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedMovie) return;
    setErrorMsg(null);
    setIsSaving(true);
    try {
      await persistStreamingConfig();
    } catch (err: any) {
      setErrorMsg(err?.message || 'Failed to save streaming configuration.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleSaveAndTest = async () => {
    if (!selectedMovie) return;
    setErrorMsg(null);
    setIsSaving(true);
    try {
      const saved = await persistStreamingConfig();
      if (saved) {
        setTestingPreview({
          movie: selectedMovie,
          config: saved,
          seasonIdx: selectedMovie.type === 'tv' ? selectedSeasonIdx : 0,
          episodeIdx: selectedMovie.type === 'tv' ? selectedEpisodeIdx : 0
        });
      }
    } catch (err: any) {
      setErrorMsg(err?.message || 'Failed to save streaming configuration.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleRemoveConfig = async () => {
    if (!selectedMovie) return;
    setErrorMsg(null);
    setIsRemoving(true);
    try {
      if (selectedMovie.type === 'tv') {
        const season = selectedMovie.seasons?.[selectedSeasonIdx];
        const episode = season?.episodes?.[selectedEpisodeIdx];
        if (!season || !episode) return;
        const updated = await removeStreamingSource(selectedMovie, {
          seasonNumber: season.seasonNumber,
          episodeNumber: episode.episodeNumber
        });
        setLoadedConfig(updated);
        setStreamUrl('');
        setBackupStreamUrl('');
        setVerifiedStreamType(undefined);
        setInspectionReport(null);
        setQualities([]);
        setSubtitles([]);
        await onRefreshMovies?.();
        showToast(`Cleared stream source for S${season.seasonNumber} E${episode.episodeNumber}`);
      } else {
        await removeStreamingSource(selectedMovie);
        setLoadedConfig(null);
        setStreamUrl('');
        setBackupStreamUrl('');
        setVerifiedStreamType(undefined);
        setInspectionReport(null);
        setQualities([]);
        setSubtitles([]);
        await onRefreshMovies?.();
        showToast(`Cleared streaming configuration for "${selectedMovie.title}"`);
      }
    } catch (err: any) {
      setErrorMsg(err?.message || 'Failed to clear streaming configuration.');
    } finally {
      setIsRemoving(false);
    }
  };

  const handleTogglePublish = async () => {
    if (!selectedMovie) return;
    const nextStatus = selectedMovie.status === 'draft' ? 'published' : 'draft';
    try {
      await onSaveMovie({
        ...selectedMovie,
        status: nextStatus,
        publishingStatus: nextStatus
      });
      showToast(`"${selectedMovie.title}" is now ${nextStatus.toUpperCase()}.`);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Failed to update publish status.');
    }
  };

  const handleTestPlayback = () => {
    if (!selectedMovie) return;
    setErrorMsg(null);

    if (urlClassification && !urlClassification.valid) {
      setErrorMsg(urlClassification.error || 'Enter a valid playable video or share link before testing playback.');
      return;
    }

    const previewCfg = buildPreviewConfig();
    if (!previewCfg) {
      setErrorMsg('Paste a valid MP4, WebM, HLS (.m3u8), DASH (.mpd), official embed, or TeraBox link first.');
      return;
    }

    setTestingPreview({
      movie: selectedMovie,
      config: previewCfg,
      seasonIdx: selectedMovie.type === 'tv' ? selectedSeasonIdx : 0,
      episodeIdx: selectedMovie.type === 'tv' ? selectedEpisodeIdx : 0
    });
  };

  const activeSeason = selectedMovie?.seasons?.[selectedSeasonIdx];
  const activeEpisode = activeSeason?.episodes?.[selectedEpisodeIdx];

  const getCatalogBadgeLabel = (item: MovieItem) => {
    const configured = Boolean(
      item.hasStreamingSource ||
        item.streamUrl ||
        (item.videoSources && item.videoSources.length > 0) ||
        (item.streamingEpisodeKeys && item.streamingEpisodeKeys.length > 0)
    );
    if (!configured) return { label: 'Not Configured', tone: 'cv-admin-surface cv-admin-text-muted border-white/10' };
    if (item.streamingMode === 'terabox_share') {
      return { label: 'TeraBox Share', tone: 'bg-violet-500/15 text-violet-400 border-violet-500/30' };
    }
    if (item.streamingMode === 'embed') {
      return { label: 'Official Embed', tone: 'bg-sky-500/15 text-sky-400 border-sky-500/30' };
    }
    if (item.streamingMode === 'external_share') {
      return { label: 'External Link', tone: 'bg-amber-500/15 text-amber-400 border-amber-500/30' };
    }
    return { label: 'Direct Stream', tone: 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30' };
  };

  const effectivePreviewClass = inspectionReport?.classification || urlClassification;

  return (
    <div className="flex flex-col gap-6 font-inter">
      {toast && (
        <div className="fixed top-20 right-6 z-50 p-4 rounded-2xl bg-emerald-600 text-white cv-admin-keep-white font-bold text-xs shadow-2xl flex items-center gap-2 animate-in fade-in duration-200">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{toast}</span>
        </div>
      )}

      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold font-space-grotesk cv-admin-text-main tracking-tight flex items-center gap-2.5">
            <Video className="w-6 h-6 text-[#8B5CF6]" />
            <span>Universal Video &amp; Link Manager</span>
          </h2>
          <p className="text-xs cv-admin-text-muted mt-1">
            Paste MP4, WebM, HLS (.m3u8), DASH (.mpd), YouTube/Vimeo/Drive embeds, or TeraBox share links. CINEVERSE auto-detects link type, validates reachability, and supports backup failover.
          </p>
        </div>

        <div className="px-3.5 py-2 rounded-xl bg-[#6366F1]/10 border border-[#6366F1]/30 text-[#8B5CF6] text-[11px] font-mono flex items-center gap-2 shrink-0">
          <ShieldCheck className="w-4 h-4 shrink-0" />
          <span>Stored in streamingConfigs</span>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left Panel: Content Picker */}
        <div className="p-5 rounded-3xl cv-admin-card flex flex-col gap-4 max-h-[78vh]">
          <div className="relative">
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 cv-admin-text-muted" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Search movies or series..."
              className="w-full cv-admin-input rounded-xl pl-10 pr-3 py-2 text-xs placeholder:opacity-60"
            />
          </div>

          <div className="flex items-center gap-1.5">
            {(['all', 'movie', 'tv'] as const).map(t => (
              <button
                key={t}
                type="button"
                onClick={() => setTypeFilter(t)}
                className={`flex-1 py-1.5 rounded-xl text-xs font-semibold capitalize transition-colors ${
                  typeFilter === t ? 'cv-admin-btn-primary text-white' : 'cv-admin-btn-secondary'
                }`}
              >
                {t === 'tv' ? 'TV Series' : t === 'movie' ? 'Movies' : 'All'}
              </button>
            ))}
          </div>

          <div className="flex-1 overflow-y-auto flex flex-col gap-2 pr-1">
            {filteredCatalog.map(item => {
              const badge = getCatalogBadgeLabel(item);
              const isSelected = selectedMovie?.id === item.id;

              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setSelectedId(item.id)}
                  className={`w-full text-left p-3 rounded-2xl border transition-all flex items-center gap-3 ${
                    isSelected
                      ? 'bg-[#6366F1]/15 border-[#8B5CF6]/60 shadow-lg shadow-indigo-500/10'
                      : 'cv-admin-surface hover:border-[#8B5CF6]/40'
                  }`}
                >
                  {item.posterUrl ? (
                    <img
                      src={item.posterUrl}
                      alt={item.title}
                      className="w-10 h-14 rounded-lg object-cover shrink-0 bg-slate-900"
                      referrerPolicy="no-referrer"
                    />
                  ) : (
                    <div className="w-10 h-14 rounded-lg cv-admin-input flex items-center justify-center shrink-0">
                      <Film className="w-4 h-4 cv-admin-text-muted" />
                    </div>
                  )}
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <span className="text-xs font-bold cv-admin-text-main truncate">{item.title}</span>
                    </div>
                    <div className="flex items-center gap-1.5 text-[10px] cv-admin-text-muted mt-0.5">
                      {item.type === 'tv' ? <Tv className="w-3 h-3 text-[#6366F1]" /> : <Film className="w-3 h-3 text-[#8B5CF6]" />}
                      <span>{item.releaseYear}</span>
                      <span>·</span>
                      <span className={item.status === 'draft' ? 'text-amber-500 font-semibold' : 'text-emerald-500 font-semibold'}>
                        {item.status || 'published'}
                      </span>
                    </div>
                    <div className="mt-1">
                      <span className={`inline-block px-2 py-0.5 rounded-full text-[9px] font-mono font-bold border ${badge.tone}`}>
                        {badge.label}
                      </span>
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Right Panel: Streaming Form */}
        <div className="lg:col-span-2 p-5 sm:p-6 rounded-3xl cv-admin-card flex flex-col gap-6">
          {!selectedMovie ? (
            <div className="py-28 flex flex-col items-center justify-center text-center gap-3">
              <Video className="w-12 h-12 text-[#8B5CF6]/60" />
              <h3 className="text-base font-bold font-space-grotesk cv-admin-text-main">Select a Movie or TV Series</h3>
              <p className="text-xs cv-admin-text-muted max-w-md">
                Choose any title on the left to paste a primary video URL, optional backup link, quality variants, and subtitles.
              </p>
            </div>
          ) : (
            <form onSubmit={handleSaveConfig} className="flex flex-col gap-6">
              {/* Target Title Banner */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-white/10">
                <div className="flex items-center gap-4 min-w-0">
                  {selectedMovie.posterUrl ? (
                    <img
                      src={selectedMovie.posterUrl}
                      alt={selectedMovie.title}
                      className="w-12 h-16 rounded-xl object-cover shrink-0 border border-white/10"
                      referrerPolicy="no-referrer"
                    />
                  ) : (
                    <div className="w-12 h-16 rounded-xl cv-admin-surface border border-white/10 flex items-center justify-center shrink-0">
                      <Film className="w-5 h-5 cv-admin-text-muted" />
                    </div>
                  )}
                  <div className="min-w-0">
                    <h3 className="text-lg font-bold font-space-grotesk cv-admin-text-main truncate">{selectedMovie.title}</h3>
                    <p className="text-xs cv-admin-text-muted mt-0.5">
                      {selectedMovie.type === 'tv' ? 'TV Series (Per-Episode Links)' : 'Feature Film'} · {selectedMovie.releaseYear}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0 flex-wrap">
                  <span className={`px-3 py-1.5 rounded-xl text-[11px] font-mono border ${getCatalogBadgeLabel(selectedMovie).tone}`}>
                    {getCatalogBadgeLabel(selectedMovie).label}
                  </span>
                  <button
                    type="button"
                    onClick={handleTogglePublish}
                    className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-colors ${
                      selectedMovie.status === 'draft'
                        ? 'cv-admin-btn-success'
                        : 'cv-admin-btn-warning'
                    }`}
                  >
                    {selectedMovie.status === 'draft' ? 'Publish Title' : 'Unpublish (Draft)'}
                  </button>
                </div>
              </div>

              {errorMsg && (
                <div className="p-3.5 rounded-2xl bg-red-500/10 border border-red-500/30 text-red-400 text-xs flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <AlertCircle className="w-4 h-4 shrink-0" />
                    <span>{errorMsg}</span>
                  </div>
                  <button type="button" onClick={() => setErrorMsg(null)}>
                    <X className="w-4 h-4" />
                  </button>
                </div>
              )}

              {/* TV Series Episode Selector */}
              {selectedMovie.type === 'tv' && (
                <div className="p-4 rounded-2xl cv-admin-surface border border-white/10 flex flex-col gap-3">
                  <div className="flex items-center justify-between flex-wrap gap-2">
                    <span className="text-xs font-bold font-space-grotesk cv-admin-text-main uppercase tracking-wider">
                      Select Season &amp; Episode
                    </span>
                    <div className="flex items-center gap-1.5 flex-wrap">
                      {(selectedMovie.seasons || []).map((s, sIdx) => (
                        <button
                          key={s.seasonNumber}
                          type="button"
                          onClick={() => { setSelectedSeasonIdx(sIdx); setSelectedEpisodeIdx(0); }}
                          className={`px-3 py-1 rounded-lg text-xs font-semibold transition-colors ${
                            selectedSeasonIdx === sIdx
                              ? 'cv-admin-btn-primary text-white'
                              : 'cv-admin-btn-secondary'
                          }`}
                        >
                          {s.title}
                        </button>
                      ))}
                    </div>
                  </div>

                  {activeSeason && activeSeason.episodes.length > 0 ? (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-44 overflow-y-auto pr-1">
                      {activeSeason.episodes.map((ep, eIdx) => {
                        const key = getEpisodeConfigKey(activeSeason.seasonNumber, ep.episodeNumber);
                        const hasEpStream = Boolean(loadedConfig?.episodes?.[key]?.streamUrl || ep.streamUrl);
                        return (
                          <button
                            key={ep.episodeNumber}
                            type="button"
                            onClick={() => setSelectedEpisodeIdx(eIdx)}
                            className={`p-2.5 rounded-xl border text-left flex items-center justify-between gap-2 transition-colors ${
                              selectedEpisodeIdx === eIdx
                                ? 'bg-[#6366F1]/15 border-[#8B5CF6]/60 cv-admin-text-main'
                                : 'cv-admin-card border-white/10 cv-admin-text-muted hover:border-[#8B5CF6]/40'
                            }`}
                          >
                            <span className="text-xs font-semibold cv-admin-text-main truncate">
                              E{ep.episodeNumber}: {ep.title}
                            </span>
                            <span className={`text-[9px] font-mono px-1.5 py-0.5 rounded shrink-0 ${
                              hasEpStream ? 'bg-emerald-500/20 text-emerald-400' : 'cv-admin-surface cv-admin-text-muted'
                            }`}>
                              {hasEpStream ? 'Set' : 'None'}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  ) : (
                    <p className="text-xs cv-admin-text-muted">
                      No episodes found on this series yet. Add seasons/episodes in TV Series &amp; Episodes CMS first.
                    </p>
                  )}
                </div>
              )}

              {loadingConfig ? (
                <div className="py-10 text-center text-xs cv-admin-text-muted font-mono">
                  Loading streaming configuration...
                </div>
              ) : (selectedMovie.type === 'movie' || activeEpisode) && (
                <>
                  {/* Primary Video Link + Auto-Detection + Server Check */}
                  <div className="p-4 rounded-2xl cv-admin-surface border border-white/10 flex flex-col gap-4">
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                      <div className="flex flex-col gap-1.5">
                        <label className="text-xs font-bold cv-admin-text-muted uppercase">Provider Label (Optional)</label>
                        <input
                          type="text"
                          value={providerName}
                          onChange={(e) => setProviderName(e.target.value)}
                          placeholder={effectivePreviewClass?.providerName || 'Auto-detected provider'}
                          className="cv-admin-input rounded-xl px-3.5 py-2.5 text-xs"
                        />
                      </div>

                      <div className="sm:col-span-2 flex flex-col gap-1.5">
                        <div className="flex items-center justify-between gap-2">
                          <label className="text-xs font-bold cv-admin-text-muted uppercase">
                            Primary Video / Share / Embed URL
                          </label>
                          {streamUrl && (
                            <button
                              type="button"
                              onClick={() => handlePrimaryUrlChange('')}
                              className="text-[11px] cv-admin-text-muted hover:text-red-400"
                            >
                              Clear URL
                            </button>
                          )}
                        </div>
                        <div className="flex flex-col sm:flex-row gap-2">
                          <input
                            type="url"
                            value={streamUrl}
                            onChange={(e) => handlePrimaryUrlChange(e.target.value)}
                            placeholder="https://.../movie.m3u8, .mp4, Google Drive sharing URL, YouTube/Vimeo embed, or TeraBox link"
                            className="flex-1 cv-admin-input rounded-xl px-3.5 py-2.5 text-xs font-mono"
                          />
                          <button
                            type="button"
                            disabled={isInspecting || !streamUrl.trim()}
                            onClick={handleInspectPrimaryLink}
                            className="px-4 py-2.5 rounded-xl cv-admin-btn-secondary disabled:opacity-40 text-xs font-semibold flex items-center justify-center gap-1.5 shrink-0"
                          >
                            <Activity className="w-3.5 h-3.5 text-[#8B5CF6]" />
                            <span>{isInspecting ? 'Checking...' : 'Check Link'}</span>
                          </button>
                        </div>
                      </div>
                    </div>

                    {/* Auto-Detected Link Type & Accessibility Card */}
                    {effectivePreviewClass && (() => {
                      const isDrive =
                        effectivePreviewClass.providerKey === 'google_drive' ||
                        Boolean(effectivePreviewClass.externalFileId);
                      const isFileHost = effectivePreviewClass.providerKey === 'filehost';
                      const driveChecked = Boolean(inspectionReport?.checkedOnServer);
                      const driveFailed =
                        driveChecked && inspectionReport?.playable === false;
                      const driveProcessing =
                        driveChecked && Boolean(inspectionReport?.stillProcessing);

                      const cardTone =
                        !effectivePreviewClass.valid || (driveFailed && !driveProcessing)
                          ? 'bg-red-500/10 border-red-500/35 text-red-400'
                          : driveProcessing
                            ? 'bg-amber-500/10 border-amber-500/35 text-amber-400'
                            : effectivePreviewClass.mode === 'direct'
                              ? 'bg-emerald-500/10 border-emerald-500/35 text-emerald-400'
                              : effectivePreviewClass.mode === 'embed'
                                ? 'bg-sky-500/10 border-sky-500/35 text-sky-400'
                                : 'bg-[#6366F1]/10 border-[#8B5CF6]/35 text-[#8B5CF6]';

                      const statusBadge = !effectivePreviewClass.valid
                        ? 'Unsupported'
                        : driveFailed
                          ? isFileHost
                            ? inspectionReport?.fileHostStatus === 'embed_blocked'
                              ? 'Embed Blocked'
                              : inspectionReport?.fileHostStatus === 'signed_link_error'
                                ? 'Signed Link Error'
                                : inspectionReport?.fileHostStatus === 'not_found'
                                  ? 'File Not Found'
                                  : inspectionReport?.fileHostStatus === 'restricted'
                                    ? 'Access Restricted'
                                    : inspectionReport?.fileHostStatus === 'processing'
                                      ? 'Still Processing'
                                      : inspectionReport?.fileHostStatus === 'non_video'
                                        ? 'Non-Video File'
                                        : 'Unavailable'
                            : inspectionReport?.driveStatus === 'restricted'
                              ? 'Access Restricted'
                              : inspectionReport?.driveStatus === 'not_found'
                                ? 'File Not Found'
                                : inspectionReport?.driveStatus === 'quota_exceeded'
                                  ? 'Quota Exceeded'
                                  : inspectionReport?.driveStatus === 'processing'
                                    ? 'Still Processing'
                                    : inspectionReport?.driveStatus === 'non_video'
                                      ? 'Non-Video File'
                                      : 'Unavailable'
                          : isDrive && driveChecked && inspectionReport?.playable
                            ? 'Accessible · Embedded Player'
                            : isDrive
                              ? 'Official Preview Embed'
                              : isFileHost && driveChecked && inspectionReport?.playable
                                ? 'Accessible · Embedded Player'
                                : isFileHost
                                  ? 'Official /e/ Embed'
                                  : effectivePreviewClass.mode === 'direct'
                                    ? 'Plays in CINEVERSE Player'
                                    : effectivePreviewClass.mode === 'embed'
                                      ? 'Official Iframe Embed'
                                      : effectivePreviewClass.mode === 'terabox_share' ||
                                          effectivePreviewClass.mode === 'external_share'
                                        ? 'Opens on Original Platform'
                                        : 'Unsupported';

                      return (
                        <div className={`p-3 rounded-xl border text-xs flex flex-col gap-1.5 ${cardTone}`}>
                          <div className="flex items-center justify-between gap-2 flex-wrap">
                            <div className="flex items-center gap-2 font-bold">
                              {effectivePreviewClass.valid && !driveFailed ? (
                                effectivePreviewClass.mode === 'direct' || effectivePreviewClass.mode === 'embed' ? (
                                  <Play className="w-3.5 h-3.5" />
                                ) : (
                                  <ExternalLink className="w-3.5 h-3.5" />
                                )
                              ) : (
                                <AlertCircle className="w-3.5 h-3.5" />
                              )}
                              <span>
                                Detected: {effectivePreviewClass.providerName} ·{' '}
                                {isDrive
                                  ? 'GOOGLE DRIVE'
                                  : isFileHost
                                    ? 'EMBED'
                                    : effectivePreviewClass.type.toUpperCase().replace('_', ' ')}
                              </span>
                            </div>
                            <span className="font-mono text-[10px] px-2 py-0.5 rounded cv-admin-card border border-white/10">
                              {statusBadge}
                            </span>
                          </div>
                          {(effectivePreviewClass.externalFileId || inspectionReport?.externalFileId) && (
                            <div className="text-[10px] font-mono opacity-90">
                              Extracted File ID:{' '}
                              <span className="font-bold select-all">
                                {inspectionReport?.externalFileId || effectivePreviewClass.externalFileId}
                              </span>
                            </div>
                          )}
                          <p className="text-[11px] opacity-90">
                            {inspectionReport?.message || effectivePreviewClass.error || effectivePreviewClass.note}
                          </p>
                          {inspectionReport?.checkedOnServer && (
                            <div className="text-[10px] font-mono opacity-80 flex flex-wrap gap-3 pt-0.5">
                              <span>HTTP: {inspectionReport.status ?? 'N/A'}</span>
                              {inspectionReport.contentType && (
                                <span>MIME: {inspectionReport.contentType}</span>
                              )}
                              {typeof inspectionReport.embedAllowed === 'boolean' && (
                                <span>Framing: {inspectionReport.embedAllowed ? 'Allowed' : 'Blocked'}</span>
                              )}
                              {inspectionReport.corsAllowed !== null && (
                                <span>CORS Header: {inspectionReport.corsAllowed ? 'Present' : 'Missing'}</span>
                              )}
                              {inspectionReport.acceptRanges && <span>Seekable: Yes</span>}
                            </div>
                          )}
                        </div>
                      );
                    })()}

                    {/* Optional Backup Link */}
                    <div className="flex flex-col gap-1.5 pt-2 border-t border-white/10">
                      <div className="flex items-center justify-between gap-2">
                        <label className="text-xs font-bold cv-admin-text-muted uppercase flex items-center gap-1.5">
                          <RefreshCw className="w-3.5 h-3.5 text-[#8B5CF6]" />
                          <span>Backup Link (Optional Failover)</span>
                        </label>
                        {backupStreamUrl && (
                          <button
                            type="button"
                            onClick={() => setBackupStreamUrl('')}
                            className="text-[11px] cv-admin-text-muted hover:text-red-400"
                          >
                            Clear backup
                          </button>
                        )}
                      </div>
                      <input
                        type="url"
                        value={backupStreamUrl}
                        onChange={(e) => setBackupStreamUrl(e.target.value)}
                        placeholder="Optional fallback MP4, .m3u8, embed URL, or TeraBox link if primary fails..."
                        className="cv-admin-input rounded-xl px-3.5 py-2.5 text-xs font-mono"
                      />
                      {backupClassification && (
                        <span
                          className={`text-[10px] font-mono ${
                            backupClassification.valid ? 'text-emerald-400' : 'text-red-400'
                          }`}
                        >
                          {backupClassification.valid
                            ? `Backup ready: ${backupClassification.providerName} (${backupClassification.type.toUpperCase()})`
                            : backupClassification.error}
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Genuine Video Quality Variants (for Direct Streams) */}
                  <div className="p-4 rounded-2xl cv-admin-surface border border-white/10 flex flex-col gap-3">
                    <div className="flex items-center justify-between flex-wrap gap-2">
                      <span className="text-xs font-bold font-space-grotesk cv-admin-text-main uppercase tracking-wider">
                        Optional Resolution Variants ({qualities.length})
                      </span>
                      <span className="text-[10px] cv-admin-text-muted">
                        Only configured direct MP4/WebM/HLS/DASH URLs appear in player settings
                      </span>
                    </div>

                    {qualities.length > 0 && (
                      <div className="flex flex-col gap-2">
                        {qualities.map((q, idx) => (
                          <div key={idx} className="flex items-center justify-between gap-3 px-3 py-2 rounded-xl cv-admin-card border border-white/10 text-xs">
                            <div className="flex items-center gap-2 min-w-0">
                              <span className="px-2 py-0.5 rounded bg-[#6366F1]/15 text-[#8B5CF6] font-mono text-[10px] shrink-0">
                                {q.label}
                              </span>
                              <span className="cv-admin-text-main font-mono text-[11px] truncate">{q.url}</span>
                            </div>
                            <button
                              type="button"
                              onClick={() => handleRemoveQuality(idx)}
                              className="cv-admin-text-muted hover:text-red-400 shrink-0"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        ))}
                      </div>
                    )}

                    <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
                      <select
                        value={newQualityLabel}
                        onChange={(e) => setNewQualityLabel(e.target.value)}
                        className="cv-admin-input rounded-xl px-3 py-2 text-xs"
                      >
                        {GENUINE_QUALITY_LABELS.map(lbl => (
                          <option key={lbl} value={lbl}>{lbl}</option>
                        ))}
                      </select>
                      <input
                        type="url"
                        value={newQualityUrl}
                        onChange={(e) => setNewQualityUrl(e.target.value)}
                        placeholder="https://... (.mp4, .webm, .m3u8, or .mpd)"
                        className="sm:col-span-2 cv-admin-input rounded-xl px-3 py-2 text-xs font-mono text-[11px]"
                      />
                      <button
                        type="button"
                        onClick={handleAddQuality}
                        className="px-3 py-2 rounded-xl cv-admin-btn-secondary text-xs font-semibold flex items-center justify-center gap-1"
                      >
                        <Plus className="w-3.5 h-3.5 text-[#8B5CF6]" />
                        <span>Add Quality</span>
                      </button>
                    </div>
                  </div>

                  {/* Subtitles (.srt / .vtt upload or URL) */}
                  <div className="p-4 rounded-2xl cv-admin-surface border border-white/10 flex flex-col gap-3">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold font-space-grotesk cv-admin-text-main uppercase tracking-wider flex items-center gap-2">
                        <Subtitles className="w-4 h-4 text-[#8B5CF6]" />
                        <span>Subtitles (.SRT &amp; .VTT) ({subtitles.length})</span>
                      </span>
                    </div>

                    {subtitles.length > 0 && (
                      <div className="flex flex-col gap-2">
                        {subtitles.map(sub => (
                          <div key={sub.id} className="flex items-center justify-between gap-3 px-3 py-2 rounded-xl cv-admin-card border border-white/10 text-xs">
                            <div className="flex items-center gap-2 min-w-0">
                              <span className="px-2 py-0.5 rounded bg-[#6366F1]/15 text-[#8B5CF6] font-mono text-[10px] uppercase shrink-0">
                                {sub.language} · {sub.format}
                              </span>
                              <span className="cv-admin-text-main font-semibold truncate">{sub.label}</span>
                              <span className="cv-admin-text-muted font-mono text-[10px] truncate">
                                {sub.content ? '(Uploaded file)' : sub.url}
                              </span>
                            </div>
                            <button
                              type="button"
                              onClick={() => handleRemoveSubtitle(sub.id)}
                              className="cv-admin-text-muted hover:text-red-400 shrink-0"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        ))}
                      </div>
                    )}

                    <div className="grid grid-cols-1 sm:grid-cols-6 gap-2 items-center">
                      <input
                        type="text"
                        value={newSubLang}
                        onChange={(e) => setNewSubLang(e.target.value)}
                        placeholder="Code (en)"
                        className="cv-admin-input rounded-xl px-3 py-2 text-xs font-mono"
                      />
                      <input
                        type="text"
                        value={newSubLabel}
                        onChange={(e) => setNewSubLabel(e.target.value)}
                        placeholder="Label (English CC)"
                        className="cv-admin-input rounded-xl px-3 py-2 text-xs"
                      />
                      <input
                        type="url"
                        value={newSubUrl}
                        onChange={(e) => setNewSubUrl(e.target.value)}
                        placeholder="Subtitle URL (.vtt / .srt)..."
                        className="sm:col-span-2 cv-admin-input rounded-xl px-3 py-2 text-xs font-mono text-[11px]"
                      />
                      <button
                        type="button"
                        onClick={handleAddSubtitleUrl}
                        className="px-3 py-2 rounded-xl cv-admin-btn-secondary text-xs font-semibold"
                      >
                        + Add URL
                      </button>
                      <label className="px-3 py-2 rounded-xl cv-admin-btn-secondary text-xs font-semibold text-center cursor-pointer flex items-center justify-center gap-1">
                        <UploadCloud className="w-3.5 h-3.5 text-[#8B5CF6]" />
                        <span>Upload</span>
                        <input
                          type="file"
                          accept=".srt,.vtt"
                          onChange={handleSubtitleFileUpload}
                          className="hidden"
                        />
                      </label>
                    </div>
                  </div>

                  {/* Action Buttons */}
                  <div className="flex items-center justify-between flex-wrap gap-3 pt-4 border-t border-white/10">
                    <div className="flex items-center gap-2 flex-wrap">
                      <button
                        type="button"
                        onClick={handleTestPlayback}
                        className="px-4 py-2.5 rounded-xl cv-admin-btn-secondary font-bold text-xs flex items-center gap-2"
                      >
                        <Play className="w-3.5 h-3.5 text-[#8B5CF6] fill-current" />
                        <span>Test Preview</span>
                      </button>

                      <button
                        type="button"
                        disabled={isRemoving}
                        onClick={handleRemoveConfig}
                        className="px-4 py-2.5 rounded-xl cv-admin-btn-danger font-semibold text-xs flex items-center gap-1.5 disabled:opacity-50"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>{isRemoving ? 'Clearing...' : 'Clear Stream'}</span>
                      </button>
                    </div>

                    <div className="flex items-center gap-2 flex-wrap">
                      <button
                        type="button"
                        disabled={isSaving}
                        onClick={handleSaveAndTest}
                        className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white cv-admin-keep-white font-bold text-xs flex items-center gap-2 transition-colors disabled:opacity-50"
                      >
                        <Play className="w-3.5 h-3.5 fill-current" />
                        <span>{isSaving ? 'Saving...' : 'Save & Test Playback'}</span>
                      </button>

                      <button
                        type="submit"
                        disabled={isSaving}
                        className="px-6 py-2.5 rounded-xl cv-admin-btn-primary text-white font-bold text-xs flex items-center gap-2 disabled:opacity-50"
                      >
                        <Save className="w-4 h-4" />
                        <span>{isSaving ? 'Saving...' : 'Save Link'}</span>
                      </button>
                    </div>
                  </div>
                </>
              )}
            </form>
          )}
        </div>
      </div>

      {/* Test Playback Preview Modal */}
      {testingPreview && (
        <AdminStreamPreviewModal
          movie={testingPreview.movie}
          initialSeasonIdx={testingPreview.seasonIdx}
          initialEpisodeIdx={testingPreview.episodeIdx}
          previewStreamingConfig={testingPreview.config}
          onClose={() => setTestingPreview(null)}
        />
      )}
    </div>
  );
};
