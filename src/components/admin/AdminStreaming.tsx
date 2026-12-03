import React, { useState, useEffect, useMemo } from 'react';
import {
  Video, Search, Film, Tv, Play, Save, Trash2, Plus,
  Subtitles, CheckCircle2, AlertCircle, Globe, ShieldCheck,
  UploadCloud, X, Eye
} from 'lucide-react';
import {
  MovieItem,
  StreamingConfig,
  QualitySource,
  SubtitleTrack
} from '../../types/movie';
import {
  getStreamingConfig,
  saveMovieStreamingConfig,
  saveEpisodeStreamingConfig,
  removeStreamingSource,
  validateStreamUrl,
  validateSubtitleUrl,
  getEpisodeConfigKey
} from '../../services/streamingService';
import { readSubtitleFileText } from '../../services/storageService';
import { VideoPlayerModal } from '../VideoPlayerModal';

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
  const [providerName, setProviderName] = useState('Authorized CDN');
  const [streamUrl, setStreamUrl] = useState('');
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

    if (selectedMovie.type === 'movie') {
      const legacyQualities: QualitySource[] = (selectedMovie.videoSources || []).map(entry => {
        if (entry.includes('|')) {
          const [label, ...rest] = entry.split('|');
          return { label: label.trim(), url: rest.join('|').trim() };
        }
        return { label: 'HD', url: entry.trim() };
      }).filter(q => Boolean(q.url));

      const isTb = loadedConfig?.streamType === 'terabox_share';
      setProviderName(loadedConfig?.providerName || (isTb ? 'TeraBox' : 'TeraBox / Direct Stream'));
      setStreamUrl(loadedConfig?.streamUrl || selectedMovie.streamUrl || '');
      setQualities(loadedConfig?.qualities?.length ? loadedConfig.qualities : legacyQualities);
      setSubtitles(loadedConfig?.subtitles || []);
    } else {
      const season = selectedMovie.seasons?.[selectedSeasonIdx];
      const episode = season?.episodes?.[selectedEpisodeIdx];
      if (!season || !episode) {
        setProviderName('TeraBox / Direct Stream');
        setStreamUrl('');
        setQualities([]);
        setSubtitles([]);
        return;
      }
      const key = getEpisodeConfigKey(season.seasonNumber, episode.episodeNumber);
      const epCfg = loadedConfig?.episodes?.[key];

      setProviderName(epCfg?.providerName || loadedConfig?.providerName || 'TeraBox / Direct Stream');
      setStreamUrl(epCfg?.streamUrl || episode.streamUrl || '');
      setQualities(epCfg?.qualities || []);
      setSubtitles(epCfg?.subtitles || []);
    }
  }, [selectedMovie, loadedConfig, selectedSeasonIdx, selectedEpisodeIdx]);

  const urlValidation = useMemo(() => {
    if (!streamUrl.trim()) return null;
    return validateStreamUrl(streamUrl);
  }, [streamUrl]);

  const handleAddQuality = () => {
    setErrorMsg(null);
    const check = validateStreamUrl(newQualityUrl);
    if (!check.valid) {
      setErrorMsg(check.error || 'Invalid quality stream URL.');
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

  const handleSaveConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedMovie) return;
    setErrorMsg(null);
    setIsSaving(true);

    try {
      if (selectedMovie.type === 'movie') {
        const saved = await saveMovieStreamingConfig(selectedMovie, {
          providerName,
          streamUrl,
          qualities,
          subtitles,
          enabled: true
        });
        setLoadedConfig(saved);
        await onRefreshMovies?.();
        showToast(`Saved streaming config for "${selectedMovie.title}".`);
      } else {
        const season = selectedMovie.seasons?.[selectedSeasonIdx];
        const episode = season?.episodes?.[selectedEpisodeIdx];
        if (!season || !episode) {
          throw new Error('Select a valid season and episode first.');
        }

        const primaryUrlCheck = validateStreamUrl(streamUrl);
        const primaryUrl = primaryUrlCheck.valid
          ? primaryUrlCheck.normalizedUrl!
          : qualities[0]?.url || '';

        if (!primaryUrl) {
          throw new Error('A valid TeraBox sharing link or MP4/HLS (.m3u8) URL is required for this episode.');
        }

        const classifiedPrimary = validateStreamUrl(primaryUrl);
        const saved = await saveEpisodeStreamingConfig(selectedMovie, {
          seasonNumber: season.seasonNumber,
          episodeNumber: episode.episodeNumber,
          providerName: providerName.trim() || (classifiedPrimary.isTeraBox ? 'TeraBox' : 'Direct Stream'),
          streamUrl: primaryUrl,
          streamType: classifiedPrimary.type || 'mp4',
          qualities,
          subtitles
        });
        setLoadedConfig(saved);
        await onRefreshMovies?.();
        showToast(`Saved stream for S${season.seasonNumber} E${episode.episodeNumber} — ${episode.title}`);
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
        setQualities([]);
        setSubtitles([]);
        await onRefreshMovies?.();
        showToast(`Removed stream source for S${season.seasonNumber} E${episode.episodeNumber}`);
      } else {
        await removeStreamingSource(selectedMovie);
        setLoadedConfig(null);
        setStreamUrl('');
        setQualities([]);
        setSubtitles([]);
        await onRefreshMovies?.();
        showToast(`Removed streaming configuration for "${selectedMovie.title}"`);
      }
    } catch (err: any) {
      setErrorMsg(err?.message || 'Failed to remove streaming configuration.');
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

    const urlCheck = validateStreamUrl(streamUrl);
    const primaryUrl = urlCheck.valid ? urlCheck.normalizedUrl! : qualities[0]?.url || '';
    if (!primaryUrl) {
      setErrorMsg('Enter a valid TeraBox sharing link or MP4 / HLS (.m3u8) URL before testing playback.');
      return;
    }

    const tempType = validateStreamUrl(primaryUrl).type || 'mp4';

    if (selectedMovie.type === 'movie') {
      const previewCfg: StreamingConfig = {
        id: selectedMovie.id,
        movieId: selectedMovie.id,
        contentType: 'movie',
        providerName,
        streamUrl: primaryUrl,
        streamType: tempType,
        qualities,
        subtitles,
        enabled: true,
        updatedAt: new Date().toISOString()
      };
      setTestingPreview({
        movie: selectedMovie,
        config: previewCfg,
        seasonIdx: 0,
        episodeIdx: 0
      });
    } else {
      const season = selectedMovie.seasons?.[selectedSeasonIdx];
      const episode = season?.episodes?.[selectedEpisodeIdx];
      if (!season || !episode) return;
      const key = getEpisodeConfigKey(season.seasonNumber, episode.episodeNumber);
      const previewCfg: StreamingConfig = {
        ...(loadedConfig || {
          id: selectedMovie.id,
          movieId: selectedMovie.id,
          contentType: 'tv',
          providerName,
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
            providerName,
            streamUrl: primaryUrl,
            streamType: tempType,
            qualities,
            subtitles
          }
        }
      };
      setTestingPreview({
        movie: selectedMovie,
        config: previewCfg,
        seasonIdx: selectedSeasonIdx,
        episodeIdx: selectedEpisodeIdx
      });
    }
  };

  const activeSeason = selectedMovie?.seasons?.[selectedSeasonIdx];
  const activeEpisode = activeSeason?.episodes?.[selectedEpisodeIdx];

  return (
    <div className="flex flex-col gap-6">
      {toast && (
        <div className="fixed top-20 right-6 z-50 p-4 rounded-2xl bg-emerald-600 text-white font-bold text-xs shadow-2xl flex items-center gap-2 animate-in fade-in duration-200">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{toast}</span>
        </div>
      )}

      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-extrabold text-white tracking-tight flex items-center gap-2.5">
            <Video className="w-6 h-6 text-pink-400" />
            <span>TeraBox &amp; Streaming Configuration</span>
          </h2>
          <p className="text-xs text-slate-300 mt-1">
            Attach or update TeraBox sharing links, direct MP4/HLS streams, resolution variants, and subtitles for any movie or episode.
          </p>
        </div>

        <div className="px-3.5 py-2 rounded-xl bg-[#dc143c]/15 border border-red-500/30 text-pink-300 text-[11px] font-mono flex items-center gap-2">
          <ShieldCheck className="w-4 h-4 text-pink-400 shrink-0" />
          <span>Stored in streamingConfigs</span>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left Panel: Content Picker */}
        <div className="p-5 rounded-3xl bg-[#14060c] border border-red-500/20 flex flex-col gap-4 max-h-[78vh]">
          <div className="relative">
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Search movies or series..."
              className="w-full bg-[#16070d] border border-red-500/20 rounded-xl pl-10 pr-3 py-2 text-xs text-white placeholder-slate-400 focus:outline-none focus:border-[#e11d48]"
            />
          </div>

          <div className="flex items-center gap-1.5">
            {(['all', 'movie', 'tv'] as const).map(t => (
              <button
                key={t}
                onClick={() => setTypeFilter(t)}
                className={`flex-1 py-1.5 rounded-xl text-xs font-semibold capitalize transition-colors ${
                  typeFilter === t ? 'bg-gradient-to-r from-[#dc143c] to-[#ff2e88] text-white shadow-md shadow-red-600/25' : 'bg-white/5 text-slate-300 hover:bg-white/10'
                }`}
              >
                {t === 'tv' ? 'TV Series' : t === 'movie' ? 'Movies' : 'All'}
              </button>
            ))}
          </div>

          <div className="flex-1 overflow-y-auto flex flex-col gap-2 pr-1">
            {filteredCatalog.map(item => {
              const configured = Boolean(
                item.hasStreamingSource ||
                item.streamUrl ||
                (item.videoSources && item.videoSources.length > 0) ||
                (item.streamingEpisodeKeys && item.streamingEpisodeKeys.length > 0)
              );
              const isSelected = selectedMovie?.id === item.id;

              return (
                <button
                  key={item.id}
                  onClick={() => setSelectedId(item.id)}
                  className={`w-full text-left p-3 rounded-2xl border transition-all flex items-center gap-3 ${
                    isSelected
                      ? 'bg-[#dc143c]/20 border-[#ff2e88] shadow-lg shadow-red-600/15'
                      : 'bg-white/5 border-white/5 hover:border-red-500/35'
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
                    <div className="w-10 h-14 rounded-lg bg-slate-900 border border-white/10 flex items-center justify-center shrink-0">
                      <Film className="w-4 h-4 text-slate-600" />
                    </div>
                  )}
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <span className="text-xs font-bold text-white truncate">{item.title}</span>
                    </div>
                    <div className="flex items-center gap-1.5 text-[10px] text-slate-300 mt-0.5">
                      {item.type === 'tv' ? <Tv className="w-3 h-3 text-rose-400" /> : <Film className="w-3 h-3 text-pink-400" />}
                      <span>{item.releaseYear}</span>
                      <span>·</span>
                      <span className={item.status === 'draft' ? 'text-amber-400' : 'text-emerald-400'}>
                        {item.status || 'published'}
                      </span>
                    </div>
                    <div className="mt-1">
                      <span className={`inline-block px-2 py-0.5 rounded-full text-[9px] font-mono font-bold ${
                        configured
                          ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                          : 'bg-black/40 text-slate-300 border border-white/10'
                      }`}>
                        {configured ? 'Stream Configured' : 'Not Configured'}
                      </span>
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Right Panel: Streaming Form */}
        <div className="lg:col-span-2 p-6 rounded-3xl bg-[#14060c] border border-red-500/20 flex flex-col gap-6">
          {!selectedMovie ? (
            <div className="py-28 flex flex-col items-center justify-center text-center gap-3">
              <Video className="w-12 h-12 text-pink-400/50" />
              <h3 className="text-base font-bold text-white">Select a Movie or TV Series</h3>
              <p className="text-xs text-slate-300 max-w-md">
                Choose any title on the left to attach or update a TeraBox sharing link, direct MP4/HLS streaming URL, resolution options, and subtitles.
              </p>
            </div>
          ) : (
            <form onSubmit={handleSaveConfig} className="flex flex-col gap-6">
              {/* Target Title Banner */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-red-500/15">
                <div className="flex items-center gap-4 min-w-0">
                  {selectedMovie.posterUrl ? (
                    <img
                      src={selectedMovie.posterUrl}
                      alt={selectedMovie.title}
                      className="w-12 h-16 rounded-xl object-cover shrink-0 border border-white/10"
                      referrerPolicy="no-referrer"
                    />
                  ) : (
                    <div className="w-12 h-16 rounded-xl bg-slate-900 border border-white/10 flex items-center justify-center shrink-0">
                      <Film className="w-5 h-5 text-slate-600" />
                    </div>
                  )}
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <h3 className="text-lg font-extrabold text-white truncate">{selectedMovie.title}</h3>
                    </div>
                    <p className="text-xs text-slate-400 mt-0.5">
                      {selectedMovie.type === 'tv' ? 'TV Series (Per-Episode Streaming)' : 'Feature Film'} · {selectedMovie.releaseYear}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={handleTogglePublish}
                    className={`px-3.5 py-2 rounded-xl text-xs font-bold border transition-colors ${
                      selectedMovie.status === 'draft'
                        ? 'bg-emerald-600/20 hover:bg-emerald-600/30 text-emerald-300 border-emerald-500/30'
                        : 'bg-amber-600/20 hover:bg-amber-600/30 text-amber-300 border-amber-500/30'
                    }`}
                  >
                    {selectedMovie.status === 'draft' ? 'Publish Title' : 'Unpublish (Draft)'}
                  </button>
                </div>
              </div>

              {errorMsg && (
                <div className="p-3.5 rounded-2xl bg-red-600/15 border border-red-500/30 text-red-300 text-xs flex items-center justify-between gap-3">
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
                <div className="p-4 rounded-2xl bg-[#090205] border border-red-500/20 flex flex-col gap-3">
                  <div className="flex items-center justify-between flex-wrap gap-2">
                    <span className="text-xs font-bold text-slate-200 uppercase tracking-wider">
                      Select Season & Episode
                    </span>
                    <div className="flex items-center gap-1.5 flex-wrap">
                      {(selectedMovie.seasons || []).map((s, sIdx) => (
                        <button
                          key={s.seasonNumber}
                          type="button"
                          onClick={() => { setSelectedSeasonIdx(sIdx); setSelectedEpisodeIdx(0); }}
                          className={`px-3 py-1 rounded-lg text-xs font-semibold transition-colors ${
                            selectedSeasonIdx === sIdx
                              ? 'bg-gradient-to-r from-[#dc143c] to-[#ff2e88] text-white'
                              : 'bg-white/5 text-slate-300 hover:text-white'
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
                                ? 'bg-[#dc143c]/20 border-[#ff2e88] text-white'
                                : 'bg-white/5 border-white/5 text-slate-200 hover:bg-white/10'
                            }`}
                          >
                            <span className="text-xs font-semibold truncate">
                              E{ep.episodeNumber}: {ep.title}
                            </span>
                            <span className={`text-[9px] font-mono px-1.5 py-0.5 rounded shrink-0 ${
                              hasEpStream ? 'bg-emerald-500/20 text-emerald-300' : 'bg-white/10 text-slate-300'
                            }`}>
                              {hasEpStream ? 'Set' : 'None'}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  ) : (
                    <p className="text-xs text-slate-300">
                      No episodes found on this series yet. Add seasons/episodes in TV Series & Episodes CMS first.
                    </p>
                  )}
                </div>
              )}

              {loadingConfig ? (
                <div className="py-10 text-center text-xs text-slate-300 font-mono">
                  Loading streaming configuration...
                </div>
              ) : (selectedMovie.type === 'movie' || activeEpisode) && (
                <>
                  {/* Primary TeraBox Link / Direct Stream & Provider */}
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <div className="flex flex-col gap-1.5">
                      <label className="text-xs font-bold text-slate-300 uppercase">Provider / Label</label>
                      <input
                        type="text"
                        value={providerName}
                        onChange={(e) => setProviderName(e.target.value)}
                        placeholder="e.g. TeraBox, Direct CDN"
                        className="bg-[#090205] border border-red-500/20 rounded-xl px-3.5 py-2.5 text-xs text-white focus:outline-none focus:border-[#e11d48]"
                      />
                    </div>

                    <div className="sm:col-span-2 flex flex-col gap-1.5">
                      <label className="text-xs font-bold text-slate-300 uppercase">
                        TeraBox Sharing Link or Direct MP4 / HLS (.m3u8) URL
                      </label>
                      <input
                        type="url"
                        value={streamUrl}
                        onChange={(e) => setStreamUrl(e.target.value)}
                        placeholder="https://terabox.com/s/... or https://.../video.mp4"
                        className="bg-[#090205] border border-red-500/20 rounded-xl px-3.5 py-2.5 text-xs text-white font-mono focus:outline-none focus:border-[#e11d48]"
                      />
                      {urlValidation && (
                        <span className={`text-[10px] font-mono ${
                          !urlValidation.valid
                            ? 'text-red-400'
                            : urlValidation.mode === 'terabox_share'
                              ? 'text-pink-300'
                              : 'text-emerald-400'
                        }`}>
                          {!urlValidation.valid
                            ? urlValidation.error
                            : urlValidation.mode === 'terabox_share'
                              ? 'TeraBox share link detected — viewers will see an "Open in TeraBox" button'
                              : `Direct ${urlValidation.type?.toUpperCase()} playback URL detected`}
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Genuine Video Quality Variants */}
                  <div className="p-4 rounded-2xl bg-[#090205] border border-red-500/20 flex flex-col gap-3">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-white uppercase tracking-wider">
                        Genuine Available Video Qualities ({qualities.length})
                      </span>
                      <span className="text-[10px] text-slate-400">
                        Only configured qualities appear in player settings
                      </span>
                    </div>

                    {qualities.length > 0 && (
                      <div className="flex flex-col gap-2">
                        {qualities.map((q, idx) => (
                          <div key={idx} className="flex items-center justify-between gap-3 px-3 py-2 rounded-xl bg-[#14060c] border border-red-500/20 text-xs">
                            <div className="flex items-center gap-2 min-w-0">
                              <span className="px-2 py-0.5 rounded bg-[#dc143c]/25 text-pink-300 font-mono text-[10px] shrink-0">
                                {q.label}
                              </span>
                              <span className="text-slate-200 font-mono text-[11px] truncate">{q.url}</span>
                            </div>
                            <button
                              type="button"
                              onClick={() => handleRemoveQuality(idx)}
                              className="text-slate-400 hover:text-red-400 shrink-0"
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
                        className="bg-[#14060c] border border-red-500/20 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-[#e11d48]"
                      >
                        {GENUINE_QUALITY_LABELS.map(lbl => (
                          <option key={lbl} value={lbl}>{lbl}</option>
                        ))}
                      </select>
                      <input
                        type="url"
                        value={newQualityUrl}
                        onChange={(e) => setNewQualityUrl(e.target.value)}
                        placeholder="https://... (MP4 or .m3u8 for this quality)"
                        className="sm:col-span-2 bg-[#14060c] border border-red-500/20 rounded-xl px-3 py-2 text-xs text-white font-mono text-[11px] focus:outline-none focus:border-[#e11d48]"
                      />
                      <button
                        type="button"
                        onClick={handleAddQuality}
                        className="px-3 py-2 rounded-xl bg-[#dc143c]/20 hover:bg-[#dc143c]/30 text-pink-200 border border-red-500/30 text-xs font-semibold flex items-center justify-center gap-1"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Add Quality</span>
                      </button>
                    </div>
                  </div>

                  {/* Subtitles (.srt / .vtt upload or URL) */}
                  <div className="p-4 rounded-2xl bg-[#090205] border border-red-500/20 flex flex-col gap-3">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-white uppercase tracking-wider flex items-center gap-2">
                        <Subtitles className="w-4 h-4 text-pink-400" />
                        <span>Subtitles (.SRT & .VTT) ({subtitles.length})</span>
                      </span>
                    </div>

                    {subtitles.length > 0 && (
                      <div className="flex flex-col gap-2">
                        {subtitles.map(sub => (
                          <div key={sub.id} className="flex items-center justify-between gap-3 px-3 py-2 rounded-xl bg-[#14060c] border border-red-500/20 text-xs">
                            <div className="flex items-center gap-2 min-w-0">
                              <span className="px-2 py-0.5 rounded bg-[#ff2e88]/20 text-pink-200 font-mono text-[10px] uppercase shrink-0">
                                {sub.language} · {sub.format}
                              </span>
                              <span className="text-white font-semibold truncate">{sub.label}</span>
                              <span className="text-slate-400 font-mono text-[10px] truncate">
                                {sub.content ? '(Uploaded file)' : sub.url}
                              </span>
                            </div>
                            <button
                              type="button"
                              onClick={() => handleRemoveSubtitle(sub.id)}
                              className="text-slate-400 hover:text-red-400 shrink-0"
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
                        className="bg-[#14060c] border border-red-500/20 rounded-xl px-3 py-2 text-xs text-white font-mono focus:outline-none focus:border-[#e11d48]"
                      />
                      <input
                        type="text"
                        value={newSubLabel}
                        onChange={(e) => setNewSubLabel(e.target.value)}
                        placeholder="Label (English CC)"
                        className="bg-[#14060c] border border-red-500/20 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-[#e11d48]"
                      />
                      <input
                        type="url"
                        value={newSubUrl}
                        onChange={(e) => setNewSubUrl(e.target.value)}
                        placeholder="Subtitle URL (.vtt / .srt)..."
                        className="sm:col-span-2 bg-[#14060c] border border-red-500/20 rounded-xl px-3 py-2 text-xs text-white font-mono text-[11px] focus:outline-none focus:border-[#e11d48]"
                      />
                      <button
                        type="button"
                        onClick={handleAddSubtitleUrl}
                        className="px-3 py-2 rounded-xl bg-[#ff2e88]/20 hover:bg-[#ff2e88]/30 text-pink-200 border border-pink-500/30 text-xs font-semibold"
                      >
                        + Add URL
                      </button>
                      <label className="px-3 py-2 rounded-xl bg-[#dc143c]/20 hover:bg-[#dc143c]/30 text-pink-200 border border-red-500/30 text-xs font-semibold text-center cursor-pointer flex items-center justify-center gap-1">
                        <UploadCloud className="w-3.5 h-3.5" />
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
                  <div className="flex items-center justify-between flex-wrap gap-3 pt-4 border-t border-red-500/15">
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={handleTestPlayback}
                        className="px-4 py-2.5 rounded-xl bg-[#ff2e88]/20 hover:bg-[#ff2e88]/30 text-pink-200 border border-pink-500/30 font-bold text-xs flex items-center gap-2 transition-colors"
                      >
                        <Play className="w-3.5 h-3.5 fill-current" />
                        <span>Test Playback</span>
                      </button>

                      <button
                        type="button"
                        disabled={isRemoving}
                        onClick={handleRemoveConfig}
                        className="px-4 py-2.5 rounded-xl bg-red-600/15 hover:bg-red-600/25 text-red-300 border border-red-500/30 font-semibold text-xs flex items-center gap-1.5 transition-colors disabled:opacity-50"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>{isRemoving ? 'Removing...' : 'Remove Stream'}</span>
                      </button>
                    </div>

                    <button
                      type="submit"
                      disabled={isSaving}
                      className="px-6 py-2.5 rounded-xl cine-btn-primary text-white font-bold text-xs flex items-center gap-2 transition-all disabled:opacity-50"
                    >
                      <Save className="w-4 h-4" />
                      <span>{isSaving ? 'Saving...' : 'Save Streaming Configuration'}</span>
                    </button>
                  </div>
                </>
              )}
            </form>
          )}
        </div>
      </div>

      {/* Test Playback Preview Modal */}
      {testingPreview && (
        <VideoPlayerModal
          movie={testingPreview.movie}
          initialSeasonIdx={testingPreview.seasonIdx}
          initialEpisodeIdx={testingPreview.episodeIdx}
          previewStreamingConfig={testingPreview.config}
          isTestPreview={true}
          onClose={() => setTestingPreview(null)}
        />
      )}
    </div>
  );
};
