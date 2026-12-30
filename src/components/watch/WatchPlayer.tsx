import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  ChevronDown,
  Crown,
  ExternalLink,
  Film,
  Layers,
  Lock,
  Maximize,
  Minimize,
  Pause,
  PictureInPicture2,
  Play,
  RectangleHorizontal,
  RefreshCw,
  RotateCcw,
  RotateCw,
  Settings,
  ShieldAlert,
  SkipForward,
  Subtitles,
  VideoOff,
  Volume1,
  Volume2,
  VolumeX
} from 'lucide-react';
import Hls from 'hls.js';
import { MediaPlayer as DashMediaPlayer, supportsMediaSource as dashSupportsMediaSource } from 'dashjs';
import { Episode, MovieItem, StreamingConfig } from '../../types/movie';
import { useAuth } from '../../context/AuthContext';
import {
  convertSrtToVtt,
  fetchAuthorizedStreamingConfigResult,
  resolvePlaybackTarget
} from '../../services/streamingService';
import {
  buildProgressKey,
  parseRuntimeToSeconds
} from '../../services/watchProgressService';
import { getOptimizedImageUrl } from '../../utils/seoImage';
import {
  getProviderCompatibilityNote,
  identifyVideoProvider,
  needsUniversalServerResolution,
  resolveVideoLinkForPlayback,
  UniversalResolutionResult
} from '../../services/universalVideoResolver';

interface WatchPlayerProps {
  movie: MovieItem;
  seasonIdx?: number;
  episodeIdx?: number;
  onEpisodeChange?: (seasonIdx: number, episodeIdx: number) => void;
  previewStreamingConfig?: StreamingConfig | null;
  isTestPreview?: boolean;
  isTheaterMode?: boolean;
  onToggleTheaterMode?: () => void;
  onNavigatePath?: (path: string) => void;
}

const SPEED_OPTIONS = [0.5, 0.75, 1, 1.25, 1.5, 2];

function formatClock(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '0:00';
  const total = Math.floor(seconds);
  const hrs = Math.floor(total / 3600);
  const mins = Math.floor((total % 3600) / 60);
  const secs = total % 60;
  if (hrs > 0) {
    return `${hrs}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${mins}:${String(secs).padStart(2, '0')}`;
}

export const WatchPlayer: React.FC<WatchPlayerProps> = ({
  movie,
  seasonIdx = 0,
  episodeIdx = 0,
  onEpisodeChange,
  previewStreamingConfig,
  isTestPreview = false,
  isTheaterMode = false,
  onToggleTheaterMode,
  onNavigatePath
}) => {
  const { saveProgress, getProgress } = useAuth();
  const containerRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const progressBarRef = useRef<HTMLDivElement>(null);
  const controlsTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastTapRef = useRef<{ time: number; x: number }>({ time: 0, x: 0 });

  const [streamingConfig, setStreamingConfig] = useState<StreamingConfig | null>(
    previewStreamingConfig ?? null
  );
  const [loadingConfig, setLoadingConfig] = useState<boolean>(
    previewStreamingConfig === undefined
  );
  const [configLoadError, setConfigLoadError] = useState<string | null>(null);
  const [configReloadToken, setConfigReloadToken] = useState(0);

  const [currentSeasonIdx, setCurrentSeasonIdx] = useState(seasonIdx);
  const [currentEpisodeIdx, setCurrentEpisodeIdx] = useState(episodeIdx);

  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [volume, setVolume] = useState(1);
  const [isMuted, setIsMuted] = useState(false);
  const [playbackSpeed, setPlaybackSpeed] = useState(1);
  const [quality, setQuality] = useState('');
  const [activeSubtitleId, setActiveSubtitleId] = useState('off');
  const [resolvedSubtitleUrl, setResolvedSubtitleUrl] = useState<string | null>(null);

  const [controlsVisible, setControlsVisible] = useState(true);
  const [isBuffering, setIsBuffering] = useState(false);
  const [playbackError, setPlaybackError] = useState<string | null>(null);
  const [embedUnavailableError, setEmbedUnavailableError] = useState<string | null>(null);
  const [universalResolution, setUniversalResolution] = useState<{
    status: 'idle' | 'resolving' | 'resolved' | 'unavailable';
    forUrl: string;
    result: UniversalResolutionResult | null;
  }>({ status: 'idle', forUrl: '', result: null });
  const [usingBackup, setUsingBackup] = useState(false);
  const [failoverNotice, setFailoverNotice] = useState<string | null>(null);
  const [retryToken, setRetryToken] = useState(0);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [embedLoaded, setEmbedLoaded] = useState(false);

  const [showSettingsMenu, setShowSettingsMenu] = useState(false);
  const [showSubtitlesMenu, setShowSubtitlesMenu] = useState(false);
  const [showQualityMenu, setShowQualityMenu] = useState(false);
  const [showSpeedMenu, setShowSpeedMenu] = useState(false);
  const [isDraggingSeek, setIsDraggingSeek] = useState(false);
  const [hoverTime, setHoverTime] = useState<number | null>(null);
  const [hoverPct, setHoverPct] = useState(0);
  const [seekRipple, setSeekRipple] = useState<'left' | 'right' | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  const showToast = useCallback((msg: string) => {
    setToastMsg(msg);
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => setToastMsg(null), 2600);
  }, []);

  useEffect(() => {
    setCurrentSeasonIdx(seasonIdx);
    setCurrentEpisodeIdx(episodeIdx);
  }, [seasonIdx, episodeIdx, movie.id]);

  useEffect(() => {
    setUsingBackup(false);
    setFailoverNotice(null);
    setPlaybackError(null);
    setEmbedUnavailableError(null);
    setUniversalResolution({ status: 'idle', forUrl: '', result: null });
    setEmbedLoaded(false);
    setCurrentTime(0);
    setDuration(0);
  }, [movie.id, currentSeasonIdx, currentEpisodeIdx]);

  const currentSeason =
    movie.type === 'tv' && movie.seasons ? movie.seasons[currentSeasonIdx] : undefined;
  const currentEpisode: Episode | null =
    currentSeason && currentSeason.episodes?.[currentEpisodeIdx]
      ? currentSeason.episodes[currentEpisodeIdx]
      : null;

  // Fetch streamingConfig directly for free public playback (unless admin preview injected one)
  useEffect(() => {
    if (previewStreamingConfig !== undefined) {
      setStreamingConfig(previewStreamingConfig);
      setConfigLoadError(null);
      setLoadingConfig(false);
      return;
    }

    let mounted = true;
    async function loadConfig() {
      setLoadingConfig(true);
      setConfigLoadError(null);
      const result = await fetchAuthorizedStreamingConfigResult(movie);
      if (mounted) {
        setStreamingConfig(result.config);
        setConfigLoadError(result.error);
        setLoadingConfig(false);
      }
    }
    loadConfig();
    return () => {
      mounted = false;
    };
  }, [movie, previewStreamingConfig, configReloadToken]);

  const playback = useMemo(() => {
    return resolvePlaybackTarget(
      movie,
      streamingConfig,
      currentSeason?.seasonNumber,
      currentEpisode?.episodeNumber
    );
  }, [movie, streamingConfig, currentSeason?.seasonNumber, currentEpisode?.episodeNumber]);

  const baseEffectiveSource = useMemo(() => {
    if (usingBackup && playback.backupTarget) {
      return {
        hasSource: true,
        mode: playback.backupTarget.mode,
        streamType: playback.backupTarget.streamType,
        isTeraBox: playback.backupTarget.isTeraBox,
        isGoogleDrive: playback.backupTarget.isGoogleDrive,
        isFileHost: playback.backupTarget.isFileHost,
        externalFileId: playback.backupTarget.externalFileId,
        providerName: playback.backupTarget.providerName,
        streamUrl: playback.backupTarget.streamUrl,
        embedUrl: playback.backupTarget.embedUrl,
        qualities: [] as typeof playback.qualities,
        subtitles: playback.backupTarget.mode === 'direct' ? playback.subtitles : []
      };
    }
    return {
      hasSource: playback.hasSource,
      mode: playback.mode,
      streamType: playback.streamType,
      isTeraBox: playback.isTeraBox,
      isGoogleDrive: playback.isGoogleDrive,
      isFileHost: playback.isFileHost,
      externalFileId: playback.externalFileId,
      providerName: playback.providerName,
      streamUrl: playback.streamUrl,
      embedUrl: playback.embedUrl,
      qualities: playback.qualities,
      subtitles: playback.subtitles
    };
  }, [playback, usingBackup]);

  // On-demand Universal Video Link Resolution (ONLY triggers for supported share hosts like Dropbox & pCloud)
  useEffect(() => {
    const candidateUrl = baseEffectiveSource.streamUrl || '';
    if (
      loadingConfig ||
      configLoadError ||
      !baseEffectiveSource.hasSource ||
      baseEffectiveSource.mode !== 'external_share' ||
      !needsUniversalServerResolution(candidateUrl)
    ) {
      setUniversalResolution({ status: 'idle', forUrl: '', result: null });
      return;
    }

    let cancelled = false;
    setUniversalResolution({ status: 'resolving', forUrl: candidateUrl, result: null });

    resolveVideoLinkForPlayback(candidateUrl, { forceRefresh: retryToken > 0 })
      .then((res) => {
        if (cancelled) return;
        if (res.ok && res.playbackMode === 'direct' && res.resolvedUrl) {
          setUniversalResolution({ status: 'resolved', forUrl: candidateUrl, result: res });
        } else {
          setUniversalResolution({ status: 'unavailable', forUrl: candidateUrl, result: res });
        }
      })
      .catch(() => {
        if (!cancelled) {
          setUniversalResolution({ status: 'unavailable', forUrl: candidateUrl, result: null });
        }
      });

    return () => {
      cancelled = true;
    };
  }, [
    loadingConfig,
    configLoadError,
    baseEffectiveSource.hasSource,
    baseEffectiveSource.mode,
    baseEffectiveSource.streamUrl,
    retryToken
  ]);

  const effectiveSource = useMemo(() => {
    const candidateUrl = baseEffectiveSource.streamUrl || '';
    if (
      baseEffectiveSource.mode === 'external_share' &&
      universalResolution.status === 'resolved' &&
      universalResolution.forUrl === candidateUrl &&
      universalResolution.result?.resolvedUrl
    ) {
      const resolved = universalResolution.result;
      const resolvedStreamType = resolved.streamType || 'mp4';
      const omitAnonymousCors =
        resolvedStreamType !== 'hls' &&
        (resolved.corsAllowed === false ||
          (resolved.provider === 'pcloud' && resolved.corsAllowed !== true));
      return {
        ...baseEffectiveSource,
        mode: 'direct' as const,
        streamType: resolvedStreamType,
        providerName: resolved.providerName || baseEffectiveSource.providerName,
        streamUrl: resolved.resolvedUrl,
        originalShareUrl: candidateUrl,
        resolvedByUniversal: true,
        useAnonymousCors: !omitAnonymousCors
      };
    }

    return {
      ...baseEffectiveSource,
      originalShareUrl: candidateUrl,
      resolvedByUniversal: false,
      useAnonymousCors: true
    };
  }, [baseEffectiveSource, universalResolution]);

  const externalCompatibilityMessage = useMemo(() => {
    const candidateUrl = baseEffectiveSource.streamUrl || '';
    if (
      universalResolution.status === 'unavailable' &&
      universalResolution.forUrl === candidateUrl &&
      universalResolution.result?.message
    ) {
      return universalResolution.result.message;
    }
    if (!candidateUrl) return null;
    const providerInfo = identifyVideoProvider(candidateUrl);
    if (providerInfo.provider === 'terabox' || providerInfo.provider === 'mega') {
      return getProviderCompatibilityNote(candidateUrl);
    }
    if (providerInfo.provider === 'dropbox' && providerInfo.isFolder) {
      return getProviderCompatibilityNote(candidateUrl);
    }
    if (providerInfo.provider === 'pcloud' && (!providerInfo.fileId || providerInfo.isFolder)) {
      return getProviderCompatibilityNote(candidateUrl);
    }
    return null;
  }, [baseEffectiveSource.streamUrl, universalResolution]);

  // Verify Google Drive embed accessibility via /api/video/check-drive
  useEffect(() => {
    setEmbedUnavailableError(null);
    if (
      effectiveSource.mode !== 'embed' ||
      !effectiveSource.isGoogleDrive ||
      !effectiveSource.externalFileId
    ) {
      return;
    }
    let cancelled = false;
    fetch(`/api/video/check-drive?id=${encodeURIComponent(effectiveSource.externalFileId)}`)
      .then(async (resp) => {
        const ct = (resp.headers.get('content-type') || '').toLowerCase();
        if (!resp.ok || !ct.includes('application/json')) return null;
        return resp.json();
      })
      .then((data) => {
        if (!cancelled && data && data.accessible === false && data.driveStatus !== 'unverified') {
          setEmbedUnavailableError(
            data.message || 'This Google Drive video is private, restricted, or unavailable.'
          );
        }
      })
      .catch(() => {
        // Ignore network errors on static deployments; iframe attempts official /preview embed
      });
    return () => {
      cancelled = true;
    };
  }, [effectiveSource.mode, effectiveSource.isGoogleDrive, effectiveSource.externalFileId, retryToken]);

  // Verify FileHost official /e/ embed accessibility & framing headers via /api/video/check-filehost
  useEffect(() => {
    if (
      effectiveSource.mode !== 'embed' ||
      !effectiveSource.isFileHost ||
      !effectiveSource.streamUrl
    ) {
      return;
    }
    let cancelled = false;
    fetch(`/api/video/check-filehost?url=${encodeURIComponent(effectiveSource.streamUrl)}`)
      .then(async (resp) => {
        const ct = (resp.headers.get('content-type') || '').toLowerCase();
        if (!resp.ok || !ct.includes('application/json')) return null;
        return resp.json();
      })
      .then((data) => {
        if (!cancelled && data && data.accessible === false && data.fileHostStatus !== 'unverified') {
          setEmbedUnavailableError(
            data.message || 'This FileHost video is unavailable or cannot be embedded.'
          );
        }
      })
      .catch(() => {
        // Ignore network errors on static deployments; iframe attempts official /e/ embed
      });
    return () => {
      cancelled = true;
    };
  }, [effectiveSource.mode, effectiveSource.isFileHost, effectiveSource.streamUrl, retryToken]);

  const isHlsBase =
    effectiveSource.streamType === 'hls' ||
    Boolean(effectiveSource.streamUrl?.toLowerCase().includes('.m3u8'));
  const isDashBase =
    effectiveSource.streamType === 'dash' ||
    Boolean(effectiveSource.streamUrl?.toLowerCase().includes('.mpd'));

  const activeQualitySources = useMemo(
    () => effectiveSource.qualities.filter((q) => q.enabled !== false),
    [effectiveSource.qualities]
  );

  const hasMultipleRealQualities = useMemo(() => {
    const distinctCount = new Set(
      activeQualitySources
        .filter((q) => Boolean(q.label?.trim()) && Boolean(q.url?.trim()))
        .map((q) => q.label.trim())
    ).size;
    return distinctCount > 1;
  }, [activeQualitySources]);

  const availableQualities = useMemo(() => {
    if (!hasMultipleRealQualities) {
      return ['Auto'];
    }
    const labels = activeQualitySources.map((q) => q.label);
    if ((isHlsBase || isDashBase) && !labels.includes('Auto')) {
      labels.unshift('Auto');
    }
    return Array.from(new Set(labels));
  }, [hasMultipleRealQualities, activeQualitySources, isHlsBase, isDashBase]);

  useEffect(() => {
    if (availableQualities.length === 0) return;
    if (!availableQualities.includes(quality)) {
      setQuality(availableQualities[0]);
    }
  }, [availableQualities, quality]);

  const activeSubtitleTrack = useMemo(
    () => effectiveSource.subtitles.find(s => s.id === activeSubtitleId) || null,
    [effectiveSource.subtitles, activeSubtitleId]
  );

  useEffect(() => {
    if (activeSubtitleId !== 'off' && !effectiveSource.subtitles.some(s => s.id === activeSubtitleId)) {
      setActiveSubtitleId('off');
    }
  }, [effectiveSource.subtitles, activeSubtitleId]);

  useEffect(() => {
    let createdBlobUrl: string | null = null;
    let cancelled = false;

    async function loadSubtitles() {
      if (!activeSubtitleTrack) {
        setResolvedSubtitleUrl(null);
        return;
      }
      if (activeSubtitleTrack.content) {
        const vtt =
          activeSubtitleTrack.format === 'srt'
            ? convertSrtToVtt(activeSubtitleTrack.content)
            : activeSubtitleTrack.content;
        createdBlobUrl = URL.createObjectURL(new Blob([vtt], { type: 'text/vtt' }));
        if (!cancelled) setResolvedSubtitleUrl(createdBlobUrl);
        return;
      }
      if (activeSubtitleTrack.url) {
        if (
          activeSubtitleTrack.format === 'srt' ||
          activeSubtitleTrack.url.toLowerCase().endsWith('.srt')
        ) {
          try {
            const resp = await fetch(activeSubtitleTrack.url);
            const raw = await resp.text();
            const vtt = convertSrtToVtt(raw);
            createdBlobUrl = URL.createObjectURL(new Blob([vtt], { type: 'text/vtt' }));
            if (!cancelled) setResolvedSubtitleUrl(createdBlobUrl);
          } catch {
            if (!cancelled) setResolvedSubtitleUrl(activeSubtitleTrack.url);
          }
        } else {
          if (!cancelled) setResolvedSubtitleUrl(activeSubtitleTrack.url);
        }
      }
    }

    loadSubtitles();
    return () => {
      cancelled = true;
      if (createdBlobUrl) URL.revokeObjectURL(createdBlobUrl);
    };
  }, [activeSubtitleTrack]);

  const isTvEpisode = movie.type === 'tv' && Boolean(currentEpisode);
  const progressKey = buildProgressKey(
    movie.id,
    currentSeasonIdx,
    currentEpisodeIdx,
    isTvEpisode
  );
  const existingProgress = getProgress(progressKey);

  // Refs for reliable async resume, throttling, and unmount/unload checkpoint saves
  const existingProgressRef = useRef(existingProgress);
  existingProgressRef.current = existingProgress;
  const saveProgressRef = useRef(saveProgress);
  saveProgressRef.current = saveProgress;
  const latestDirectTimeRef = useRef(0);
  const latestDirectDurationRef = useRef(0);
  const didApplyResumeForKeyRef = useRef<string | null>(null);
  const userSeekedForKeyRef = useRef<string | null>(null);
  const initialDirectSavedForKeyRef = useRef<string | null>(null);

  const estimatedRuntimeSeconds = useMemo(
    () => parseRuntimeToSeconds(currentEpisode?.duration || movie.runtime || movie.duration),
    [currentEpisode?.duration, movie.runtime, movie.duration]
  );

  const persistProgressSnapshot = useCallback(
    (
      key: string,
      mId: string,
      contentType: 'movie' | 'tv',
      sIdx: number,
      eIdx: number,
      pos: number,
      dur: number,
      opts?: { completed?: boolean; force?: boolean }
    ) => {
      if (isTestPreview || !key || !Number.isFinite(dur) || dur <= 0) return;
      void saveProgressRef.current(key, pos, dur, {
        movieId: mId,
        contentType,
        seasonIdx: sIdx,
        episodeIdx: eIdx,
        completed: opts?.completed,
        force: opts?.force
      });
    },
    [isTestPreview]
  );

  const activeVideoSrc = useMemo(() => {
    if (!effectiveSource.hasSource || effectiveSource.mode !== 'direct') return '';
    const matched = activeQualitySources.find((q) => q.label === quality);
    if (matched?.url) {
      return matched.url;
    }
    return activeQualitySources.find((q) => Boolean(q.url))?.url || effectiveSource.streamUrl || '';
  }, [effectiveSource, activeQualitySources, quality]);

  const handleFatalStreamFailure = useCallback(
    (reason: string) => {
      if (!usingBackup && playback.backupTarget) {
        setFailoverNotice(
          `Primary stream failed. Switched automatically to backup (${playback.backupTarget.providerName}).`
        );
        setUsingBackup(true);
        setPlaybackError(null);
        return;
      }
      setPlaybackError(reason);
      setIsPlaying(false);
    },
    [usingBackup, playback.backupTarget]
  );

  const selectEpisode = useCallback(
    (sIdx: number, eIdx: number) => {
      setCurrentSeasonIdx(sIdx);
      setCurrentEpisodeIdx(eIdx);
      onEpisodeChange?.(sIdx, eIdx);
    },
    [onEpisodeChange]
  );

  const hasNextEpisode = useMemo(() => {
    if (movie.type !== 'tv' || !movie.seasons?.length) return false;
    const season = movie.seasons[currentSeasonIdx];
    if (!season) return false;
    if (currentEpisodeIdx + 1 < season.episodes.length) return true;
    return Boolean(movie.seasons[currentSeasonIdx + 1]?.episodes?.length);
  }, [movie.type, movie.seasons, currentSeasonIdx, currentEpisodeIdx]);

  const goToNextEpisode = useCallback(() => {
    if (movie.type !== 'tv' || !movie.seasons?.length) return;
    const season = movie.seasons[currentSeasonIdx];
    if (season && currentEpisodeIdx + 1 < season.episodes.length) {
      selectEpisode(currentSeasonIdx, currentEpisodeIdx + 1);
    } else if (movie.seasons[currentSeasonIdx + 1]?.episodes?.length) {
      selectEpisode(currentSeasonIdx + 1, 0);
    }
  }, [movie.type, movie.seasons, currentSeasonIdx, currentEpisodeIdx, selectEpisode]);

  // Direct HTML5 / HLS / DASH playback engine
  useEffect(() => {
    const video = videoRef.current;
    if (!video || !activeVideoSrc || effectiveSource.mode !== 'direct') return;

    setPlaybackError(null);
    setIsBuffering(true);
    let hlsInstance: Hls | null = null;
    let dashInstance: ReturnType<ReturnType<typeof DashMediaPlayer>['create']> | null = null;
    let cancelled = false;

    const snapshotMovieId = movie.id;
    const snapshotContentType: 'movie' | 'tv' = isTvEpisode ? 'tv' : 'movie';
    const snapshotSeasonIdx = isTvEpisode ? currentSeasonIdx : 0;
    const snapshotEpisodeIdx = isTvEpisode ? currentEpisodeIdx : 0;
    const snapshotProgressKey = progressKey;

    didApplyResumeForKeyRef.current = null;
    userSeekedForKeyRef.current = null;
    initialDirectSavedForKeyRef.current = null;
    latestDirectTimeRef.current = 0;
    latestDirectDurationRef.current = 0;

    const applySavedResumeIfEligible = () => {
      if (cancelled) return false;
      const saved = existingProgressRef.current;
      if (
        didApplyResumeForKeyRef.current === snapshotProgressKey ||
        userSeekedForKeyRef.current === snapshotProgressKey ||
        isTestPreview ||
        !saved ||
        saved.completed ||
        saved.position <= 2
      ) {
        return false;
      }
      if (video.duration > 0 && saved.position >= video.duration * 0.95) {
        return false;
      }
      didApplyResumeForKeyRef.current = snapshotProgressKey;
      try {
        video.currentTime = saved.position;
        latestDirectTimeRef.current = saved.position;
        setCurrentTime(saved.position);
        return true;
      } catch {
        return false;
      }
    };

    const resumeAndPlay = () => {
      if (cancelled) return;
      applySavedResumeIfEligible();
      video
        .play()
        .then(() => {
          if (!cancelled) setIsPlaying(true);
        })
        .catch(() => {
          if (!cancelled) setIsPlaying(false);
        });
    };

    const flushDirectProgress = (opts?: { completed?: boolean; force?: boolean }) => {
      if (isTestPreview) return;
      const cur = latestDirectTimeRef.current || video.currentTime || 0;
      const dur = latestDirectDurationRef.current || video.duration || 0;
      if (dur <= 0 || (!opts?.completed && cur < 1)) return;
      persistProgressSnapshot(
        snapshotProgressKey,
        snapshotMovieId,
        snapshotContentType,
        snapshotSeasonIdx,
        snapshotEpisodeIdx,
        cur,
        dur,
        opts
      );
    };

    const srcLower = activeVideoSrc.toLowerCase();
    const treatAsHls = effectiveSource.streamType === 'hls' || srcLower.includes('.m3u8');
    const treatAsDash = effectiveSource.streamType === 'dash' || srcLower.includes('.mpd');

    if (treatAsHls) {
      if (Hls.isSupported()) {
        hlsInstance = new Hls({
          enableWorker: true,
          lowLatencyMode: false,
          backBufferLength: 90
        });
        hlsInstance.loadSource(activeVideoSrc);
        hlsInstance.attachMedia(video);
        hlsInstance.on(Hls.Events.MANIFEST_PARSED, () => {
          if (!cancelled) {
            setIsBuffering(false);
            video
              .play()
              .then(() => {
                if (!cancelled) setIsPlaying(true);
              })
              .catch(() => {
                if (!cancelled) setIsPlaying(false);
              });
          }
        });
        hlsInstance.on(Hls.Events.ERROR, (_event, data) => {
          if (data.fatal && !cancelled) {
            if (data.type === Hls.ErrorTypes.NETWORK_ERROR) {
              hlsInstance?.startLoad();
              setTimeout(() => {
                if (!cancelled && video.readyState === 0) {
                  setIsBuffering(false);
                  handleFatalStreamFailure(
                    'Unable to load HLS (.m3u8) stream. Check CORS headers or link validity.'
                  );
                }
              }, 3500);
            } else if (data.type === Hls.ErrorTypes.MEDIA_ERROR) {
              hlsInstance?.recoverMediaError();
            } else {
              setIsBuffering(false);
              handleFatalStreamFailure('Fatal HLS playback error occurred.');
            }
          }
        });
      } else if (video.canPlayType('application/vnd.apple.mpegurl')) {
        video.src = activeVideoSrc;
      } else {
        setIsBuffering(false);
        handleFatalStreamFailure('HLS playback is not supported in this browser.');
      }
    } else if (treatAsDash) {
      if (dashSupportsMediaSource()) {
        dashInstance = DashMediaPlayer().create();
        dashInstance.on(DashMediaPlayer.events.ERROR, () => {
          if (!cancelled) {
            setIsBuffering(false);
            handleFatalStreamFailure('Unable to load MPEG-DASH (.mpd) stream.');
          }
        });
        dashInstance.initialize(video, activeVideoSrc, true);
      } else if (video.canPlayType('application/dash+xml')) {
        video.src = activeVideoSrc;
      } else {
        setIsBuffering(false);
        handleFatalStreamFailure('MPEG-DASH is not supported in this browser.');
      }
    } else {
      video.src = activeVideoSrc;
    }

    const onLoadedMetadata = () => {
      if (!cancelled) {
        const dur = video.duration || 0;
        latestDirectDurationRef.current = dur;
        setDuration(dur);
        resumeAndPlay();
      }
    };
    const onTimeUpdate = () => {
      const cur = video.currentTime || 0;
      const dur = video.duration || 0;
      latestDirectTimeRef.current = cur;
      if (dur > 0) latestDirectDurationRef.current = dur;
      setCurrentTime(cur);
      setDuration(dur);

      // Auto-register movie/episode into Continue Watching as soon as genuine playback advances
      if (
        !cancelled &&
        !isTestPreview &&
        dur > 0 &&
        cur >= 2 &&
        initialDirectSavedForKeyRef.current !== snapshotProgressKey
      ) {
        initialDirectSavedForKeyRef.current = snapshotProgressKey;
        flushDirectProgress({ force: true });
      }
    };
    const onWaiting = () => {
      if (!cancelled) setIsBuffering(true);
    };
    const onCanPlay = () => {
      if (!cancelled) setIsBuffering(false);
    };
    const onPlay = () => {
      if (!cancelled) setIsPlaying(true);
    };
    const onPause = () => {
      if (!cancelled) setIsPlaying(false);
      flushDirectProgress({ force: true });
    };
    const onSeeked = () => {
      userSeekedForKeyRef.current = snapshotProgressKey;
      const cur = video.currentTime || 0;
      const dur = video.duration || 0;
      latestDirectTimeRef.current = cur;
      if (dur > 0) latestDirectDurationRef.current = dur;
      flushDirectProgress({ force: true });
    };
    const onError = () => {
      if (cancelled) return;
      setIsBuffering(false);
      handleFatalStreamFailure(
        'This video URL could not be played. It may be expired, blocked by CORS/hotlink protection, or an unsupported format.'
      );
    };
    const onEnded = () => {
      if (cancelled) return;
      setIsPlaying(false);
      setIsBuffering(false);
      const dur = latestDirectDurationRef.current || video.duration || 0;
      if (dur > 0) {
        latestDirectTimeRef.current = dur;
        flushDirectProgress({ completed: true, force: true });
      }
      if (hasNextEpisode) {
        goToNextEpisode();
      }
    };

    const onVisibilityOrHide = () => {
      if (document.visibilityState === 'hidden') {
        flushDirectProgress({ force: true });
      }
    };
    const onPageHide = () => {
      flushDirectProgress({ force: true });
    };

    video.addEventListener('loadedmetadata', onLoadedMetadata);
    video.addEventListener('loadeddata', onCanPlay);
    video.addEventListener('timeupdate', onTimeUpdate);
    video.addEventListener('waiting', onWaiting);
    video.addEventListener('loadstart', onWaiting);
    video.addEventListener('canplay', onCanPlay);
    video.addEventListener('playing', onCanPlay);
    video.addEventListener('play', onPlay);
    video.addEventListener('pause', onPause);
    video.addEventListener('seeked', onSeeked);
    video.addEventListener('error', onError);
    video.addEventListener('ended', onEnded);
    document.addEventListener('visibilitychange', onVisibilityOrHide);
    window.addEventListener('pagehide', onPageHide);
    window.addEventListener('beforeunload', onPageHide);

    return () => {
      cancelled = true;
      // Flush latest captured timestamp BEFORE resetting <video> src
      flushDirectProgress({ force: true });
      setIsBuffering(false);
      video.removeEventListener('loadedmetadata', onLoadedMetadata);
      video.removeEventListener('loadeddata', onCanPlay);
      video.removeEventListener('timeupdate', onTimeUpdate);
      video.removeEventListener('waiting', onWaiting);
      video.removeEventListener('loadstart', onWaiting);
      video.removeEventListener('canplay', onCanPlay);
      video.removeEventListener('playing', onCanPlay);
      video.removeEventListener('play', onPlay);
      video.removeEventListener('pause', onPause);
      video.removeEventListener('seeked', onSeeked);
      video.removeEventListener('error', onError);
      video.removeEventListener('ended', onEnded);
      document.removeEventListener('visibilitychange', onVisibilityOrHide);
      window.removeEventListener('pagehide', onPageHide);
      window.removeEventListener('beforeunload', onPageHide);
      if (hlsInstance) hlsInstance.destroy();
      if (dashInstance) dashInstance.destroy();
      video.removeAttribute('src');
      video.load();
    };
  }, [
    activeVideoSrc,
    effectiveSource.mode,
    effectiveSource.streamType,
    isTestPreview,
    retryToken,
    movie.id,
    isTvEpisode,
    currentSeasonIdx,
    currentEpisodeIdx,
    progressKey,
    handleFatalStreamFailure,
    persistProgressSnapshot,
    hasNextEpisode,
    goToNextEpisode
  ]);

  // Apply resume if progress hydrates asynchronously right after metadata loaded
  useEffect(() => {
    const video = videoRef.current;
    if (
      isTestPreview ||
      effectiveSource.mode !== 'direct' ||
      !video ||
      !existingProgress ||
      existingProgress.completed ||
      existingProgress.position <= 2
    ) {
      return;
    }
    if (
      didApplyResumeForKeyRef.current === progressKey ||
      userSeekedForKeyRef.current === progressKey
    ) {
      return;
    }
    if (video.readyState >= 1 && video.currentTime < 3) {
      if (video.duration > 0 && existingProgress.position >= video.duration * 0.95) {
        return;
      }
      didApplyResumeForKeyRef.current = progressKey;
      try {
        video.currentTime = existingProgress.position;
        latestDirectTimeRef.current = existingProgress.position;
        setCurrentTime(existingProgress.position);
      } catch {
        // Ignore seek timing restrictions
      }
    }
  }, [existingProgress, progressKey, effectiveSource.mode, isTestPreview]);

  // Save direct playback progress periodically (10s interval)
  useEffect(() => {
    if (isTestPreview || effectiveSource.mode !== 'direct' || !activeVideoSrc) return;
    const interval = setInterval(() => {
      const video = videoRef.current;
      if (video && !video.paused && video.duration > 0 && video.currentTime >= 1) {
        persistProgressSnapshot(
          progressKey,
          movie.id,
          isTvEpisode ? 'tv' : 'movie',
          isTvEpisode ? currentSeasonIdx : 0,
          isTvEpisode ? currentEpisodeIdx : 0,
          video.currentTime,
          video.duration
        );
      }
    }, 10000);
    return () => clearInterval(interval);
  }, [
    isTestPreview,
    effectiveSource.mode,
    activeVideoSrc,
    progressKey,
    movie.id,
    isTvEpisode,
    currentSeasonIdx,
    currentEpisodeIdx,
    persistProgressSnapshot
  ]);

  // Automatic Continue Watching session tracking for embed players (including Google Drive /preview)
  // without altering Google Drive URLs, file IDs, or iframe DOM access constraints.
  useEffect(() => {
    if (
      isTestPreview ||
      loadingConfig ||
      configLoadError ||
      embedUnavailableError ||
      !effectiveSource.hasSource ||
      effectiveSource.mode !== 'embed' ||
      !embedLoaded
    ) {
      return;
    }

    const snapshotMovieId = movie.id;
    const snapshotContentType: 'movie' | 'tv' = isTvEpisode ? 'tv' : 'movie';
    const snapshotSeasonIdx = isTvEpisode ? currentSeasonIdx : 0;
    const snapshotEpisodeIdx = isTvEpisode ? currentEpisodeIdx : 0;
    const snapshotProgressKey = progressKey;
    const initialSaved = existingProgressRef.current;
    const baseDur = estimatedRuntimeSeconds > 0 ? estimatedRuntimeSeconds : 5400;

    let trackedDuration = baseDur;
    let trackedPosition =
      initialSaved && !initialSaved.completed && initialSaved.position > 0
        ? Math.min(baseDur, initialSaved.position)
        : 0;
    let activeWatchSeconds = 0;
    let registeredInitial = false;
    let didComplete = false;

    const flushEmbedProgress = (force = false) => {
      if (trackedPosition < 3 && !didComplete) return;
      persistProgressSnapshot(
        snapshotProgressKey,
        snapshotMovieId,
        snapshotContentType,
        snapshotSeasonIdx,
        snapshotEpisodeIdx,
        trackedPosition,
        trackedDuration,
        { completed: didComplete, force }
      );
    };

    const handleEmbedMessage = (event: MessageEvent) => {
      try {
        const rawData = typeof event.data === 'string' ? JSON.parse(event.data) : event.data;
        if (!rawData || typeof rawData !== 'object') return;
        const msgTime = Number(rawData.currentTime ?? rawData.seconds ?? rawData.time);
        const msgDur = Number(rawData.duration);
        if (Number.isFinite(msgDur) && msgDur > 10 && msgDur <= 86400) {
          trackedDuration = msgDur;
        }
        if (Number.isFinite(msgTime) && msgTime >= 0 && msgTime <= trackedDuration) {
          trackedPosition = msgTime;
        }
        if (rawData.event === 'ended' || rawData.ended === true) {
          didComplete = true;
          trackedPosition = trackedDuration;
          flushEmbedProgress(true);
        }
      } catch {
        // Ignore unrelated third-party postMessage frames
      }
    };

    const tick = setInterval(() => {
      if (typeof document !== 'undefined' && document.visibilityState !== 'visible') return;
      if (didComplete) return;
      activeWatchSeconds += 1;
      trackedPosition = Math.min(trackedDuration, trackedPosition + 1);

      if (!registeredInitial && activeWatchSeconds >= 3) {
        registeredInitial = true;
        flushEmbedProgress(true);
      } else if (activeWatchSeconds % 15 === 0) {
        flushEmbedProgress(false);
      }

      if (trackedDuration >= 30 && trackedPosition / trackedDuration >= 0.95) {
        didComplete = true;
        flushEmbedProgress(true);
      }
    }, 1000);

    const handleHidden = () => {
      if (document.visibilityState === 'hidden') {
        flushEmbedProgress(true);
      }
    };
    const handleUnload = () => {
      flushEmbedProgress(true);
    };

    window.addEventListener('message', handleEmbedMessage);
    document.addEventListener('visibilitychange', handleHidden);
    window.addEventListener('pagehide', handleUnload);
    window.addEventListener('beforeunload', handleUnload);

    return () => {
      clearInterval(tick);
      window.removeEventListener('message', handleEmbedMessage);
      document.removeEventListener('visibilitychange', handleHidden);
      window.removeEventListener('pagehide', handleUnload);
      window.removeEventListener('beforeunload', handleUnload);
      flushEmbedProgress(true);
    };
  }, [
    isTestPreview,
    loadingConfig,
    configLoadError,
    embedUnavailableError,
    effectiveSource.hasSource,
    effectiveSource.mode,
    embedLoaded,
    movie.id,
    isTvEpisode,
    currentSeasonIdx,
    currentEpisodeIdx,
    progressKey,
    estimatedRuntimeSeconds,
    persistProgressSnapshot
  ]);

  // Sync volume & playback speed
  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    video.volume = isMuted ? 0 : volume;
    video.muted = isMuted;
  }, [volume, isMuted]);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    video.playbackRate = playbackSpeed;
  }, [playbackSpeed]);

  // Fullscreen listener
  useEffect(() => {
    const handleFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener('fullscreenchange', handleFsChange);
    return () => document.removeEventListener('fullscreenchange', handleFsChange);
  }, []);

  const revealControls = useCallback(() => {
    setControlsVisible(true);
    if (controlsTimerRef.current) clearTimeout(controlsTimerRef.current);
    controlsTimerRef.current = setTimeout(() => {
      if (
        isPlaying &&
        !showSettingsMenu &&
        !showSubtitlesMenu &&
        !showQualityMenu &&
        !showSpeedMenu &&
        !isDraggingSeek
      ) {
        setControlsVisible(false);
      }
    }, 2800);
  }, [isPlaying, showSettingsMenu, showSubtitlesMenu, showQualityMenu, showSpeedMenu, isDraggingSeek]);

  const togglePlayPause = useCallback(() => {
    const video = videoRef.current;
    if (!video) return;
    if (video.paused) {
      video.play().catch(() => {});
    } else {
      video.pause();
    }
    revealControls();
  }, [revealControls]);

  const seekBy = useCallback(
    (delta: number) => {
      const video = videoRef.current;
      if (!video || !Number.isFinite(video.duration)) return;
      const next = Math.max(0, Math.min(video.duration, video.currentTime + delta));
      video.currentTime = next;
      setCurrentTime(next);
      showToast(delta > 0 ? `+${delta}s` : `${delta}s`);
      revealControls();
    },
    [revealControls, showToast]
  );

  const toggleMute = useCallback(() => {
    setIsMuted(prev => !prev);
    revealControls();
  }, [revealControls]);

  const toggleFullscreen = useCallback(async () => {
    const el = containerRef.current;
    if (!el) return;
    try {
      if (document.fullscreenElement) {
        await document.exitFullscreen();
      } else {
        await el.requestFullscreen();
      }
    } catch {
      // Ignore fullscreen denial in restricted iframes
    }
  }, []);

  const togglePictureInPicture = useCallback(async () => {
    const video = videoRef.current;
    if (!video || typeof document === 'undefined') return;
    try {
      if (document.pictureInPictureElement) {
        await document.exitPictureInPicture();
      } else if (document.pictureInPictureEnabled && video.requestPictureInPicture) {
        await video.requestPictureInPicture();
      }
    } catch {
      showToast('Picture-in-Picture unavailable');
    }
  }, [showToast]);

  // Scoped keyboard shortcuts (only active when not typing in form fields)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName?.toLowerCase();
      if (
        tag === 'input' ||
        tag === 'textarea' ||
        tag === 'select' ||
        (e.target as HTMLElement | null)?.isContentEditable
      ) {
        return;
      }
      if (effectiveSource.mode !== 'direct') {
        if (e.key.toLowerCase() === 'f') {
          e.preventDefault();
          void toggleFullscreen();
        } else if (e.key.toLowerCase() === 't' && onToggleTheaterMode) {
          e.preventDefault();
          onToggleTheaterMode();
        }
        return;
      }

      switch (e.key) {
        case ' ':
        case 'k':
        case 'K':
          e.preventDefault();
          togglePlayPause();
          break;
        case 'ArrowLeft':
        case 'j':
        case 'J':
          e.preventDefault();
          seekBy(-10);
          break;
        case 'ArrowRight':
        case 'l':
        case 'L':
          e.preventDefault();
          seekBy(10);
          break;
        case 'm':
        case 'M':
          e.preventDefault();
          toggleMute();
          break;
        case 'f':
        case 'F':
          e.preventDefault();
          void toggleFullscreen();
          break;
        case 't':
        case 'ArrowUp':
          e.preventDefault();
          setVolume(prev => {
            const next = Math.min(1, Math.round((prev + 0.05) * 100) / 100);
            showToast(`Volume ${Math.round(next * 100)}%`);
            return next;
          });
          setIsMuted(false);
          revealControls();
          break;
        case 'ArrowDown':
          e.preventDefault();
          setVolume(prev => {
            const next = Math.max(0, Math.round((prev - 0.05) * 100) / 100);
            showToast(`Volume ${Math.round(next * 100)}%`);
            return next;
          });
          revealControls();
          break;
        case 't':
        case 'T':
          if (onToggleTheaterMode) {
            e.preventDefault();
            onToggleTheaterMode();
          }
          break;
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    effectiveSource.mode,
    togglePlayPause,
    seekBy,
    toggleMute,
    toggleFullscreen,
    onToggleTheaterMode,
    revealControls,
    showToast
  ]);

  const handleProgressBarSeek = useCallback(
    (clientX: number) => {
      const bar = progressBarRef.current;
      const video = videoRef.current;
      if (!bar || !video || !duration) return;
      const rect = bar.getBoundingClientRect();
      const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
      const targetTime = ratio * duration;
      video.currentTime = targetTime;
      setCurrentTime(targetTime);
    },
    [duration]
  );

  const handleSeekMouseDown = (e: React.MouseEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDraggingSeek(true);
    handleProgressBarSeek(e.clientX);
    revealControls();
  };

  const handleSeekTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    setIsDraggingSeek(true);
    if (e.touches[0]) {
      handleProgressBarSeek(e.touches[0].clientX);
    }
    revealControls();
  };

  useEffect(() => {
    if (!isDraggingSeek) return;
    const onMouseMove = (e: MouseEvent) => {
      handleProgressBarSeek(e.clientX);
    };
    const onMouseUp = () => {
      setIsDraggingSeek(false);
    };
    const onTouchMove = (e: TouchEvent) => {
      if (e.touches[0]) handleProgressBarSeek(e.touches[0].clientX);
    };
    const onTouchEnd = () => {
      setIsDraggingSeek(false);
    };

    window.addEventListener('mousemove', onMouseMove);
    window.addEventListener('mouseup', onMouseUp);
    window.addEventListener('touchmove', onTouchMove);
    window.addEventListener('touchend', onTouchEnd);
    return () => {
      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('mouseup', onMouseUp);
      window.removeEventListener('touchmove', onTouchMove);
      window.removeEventListener('touchend', onTouchEnd);
    };
  }, [isDraggingSeek, handleProgressBarSeek]);

  const handleVideoSurfaceClick = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const now = Date.now();
    const tapX = e.clientX - rect.left;
    const delta = now - lastTapRef.current.time;

    if (delta < 280 && Math.abs(tapX - lastTapRef.current.x) < 120) {
      if (tapX < rect.width * 0.4) {
        seekBy(-10);
        setSeekRipple('left');
      } else if (tapX > rect.width * 0.6) {
        seekBy(10);
        setSeekRipple('right');
      } else {
        togglePlayPause();
      }
      setTimeout(() => setSeekRipple(null), 500);
      lastTapRef.current = { time: 0, x: 0 };
      return;
    }

    lastTapRef.current = { time: now, x: tapX };
    togglePlayPause();
  };

  const posterBackdrop = getOptimizedImageUrl(movie.backdropUrl || movie.posterUrl, 1280);
  const progressPct = duration > 0 ? Math.min(100, (currentTime / duration) * 100) : 0;

  return (
    <div className="flex flex-col gap-3">
      {/* Main Responsive 16:9 Theater Player Frame */}
      <div
        ref={containerRef}
        onMouseMove={revealControls}
        onMouseLeave={() => {
          if (isPlaying && !showSettingsMenu && !showSubtitlesMenu) setControlsVisible(false);
        }}
        className="cv-watch-player-frame relative w-full aspect-[4/3] sm:aspect-[16/10] md:aspect-video landscape:aspect-video max-lg:landscape:max-h-[calc(100dvh-4.5rem)] min-h-[280px] sm:min-h-[360px] md:min-h-0 landscape:min-h-0 rounded-2xl sm:rounded-3xl overflow-hidden bg-[#05060B] border border-white/20 shadow-[0_24px_64px_-12px_rgba(0,0,0,0.95)] select-none"
      >
        {/* Loading State */}
        {loadingConfig && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-[#05060B] text-white z-20 p-6 text-center">
            <div className="w-10 h-10 rounded-full border-2 border-[#8B5CF6] border-t-transparent animate-spin" />
            <p className="text-xs sm:text-sm font-semibold text-slate-300">
              Loading playback source...
            </p>
          </div>
        )}

        {/* Firestore Streaming Config Error */}
        {!loadingConfig && configLoadError && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-[#05060B] text-white z-20 p-6 text-center">
            <AlertCircle className="w-10 h-10 text-[#A78BFA]" />
            <h2 className="text-base sm:text-lg font-bold">Unable to Load Stream Configuration</h2>
            <p className="text-xs sm:text-sm text-slate-300 max-w-md">{configLoadError}</p>
            <button
              type="button"
              onClick={() => setConfigReloadToken(prev => prev + 1)}
              className="px-4 py-2.5 rounded-xl bg-[#7C3AED] hover:bg-[#6D28D9] text-white text-xs font-bold flex items-center gap-2 cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Retry</span>
            </button>
          </div>
        )}

        {/* No Source / Unsupported Link */}
        {!loadingConfig && !configLoadError && !effectiveSource.hasSource && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-[#07080F] text-white z-20 p-6 text-center">
            {posterBackdrop && (
              <img
                src={posterBackdrop}
                alt={movie.title}
                className="absolute inset-0 w-full h-full object-cover opacity-20 blur-sm"
                referrerPolicy="no-referrer"
              />
            )}
            <div className="relative z-10 flex flex-col items-center gap-3 max-w-md">
              <div className="w-14 h-14 rounded-2xl bg-white/10 border border-white/15 flex items-center justify-center">
                <VideoOff className="w-7 h-7 text-amber-400" />
              </div>
              <h2 className="text-base sm:text-lg font-bold">
                {playback.streamType === 'unsupported'
                  ? 'Incompatible Streaming Format'
                  : 'Streaming Source Pending'}
              </h2>
              <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
                {playback.errorMessage ||
                  `No authorized video link has been configured for "${movie.title}" yet. You can still read details, join comments, and explore recommendations below.`}
              </p>
            </div>
          </div>
        )}

        {/* External Share Card (TeraBox or external host links) */}
        {!loadingConfig &&
          !configLoadError &&
          effectiveSource.hasSource &&
          (effectiveSource.mode === 'terabox_share' || effectiveSource.mode === 'external_share') && (
            <div className="absolute inset-0 flex flex-col items-center justify-center bg-[#07080F] text-white p-6 text-center">
              {posterBackdrop && (
                <img
                  src={posterBackdrop}
                  alt={movie.title}
                  className="absolute inset-0 w-full h-full object-cover opacity-25 blur-[3px]"
                  referrerPolicy="no-referrer"
                />
              )}
              <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/70 to-black/55" />
              <div className="relative z-10 flex flex-col items-center gap-4 max-w-md">
                <span className="px-3 py-1 rounded-full bg-white/10 border border-white/20 text-[11px] font-semibold uppercase tracking-wider text-white">
                  {effectiveSource.isTeraBox
                    ? 'TeraBox External Link'
                    : effectiveSource.providerName || 'External Stream Host'}
                </span>
                <h2 className="text-lg sm:text-xl font-bold leading-snug">
                  {currentEpisode ? `${movie.title} · ${currentEpisode.title}` : movie.title}
                </h2>
                <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
                  {universalResolution.status === 'resolving' &&
                  universalResolution.forUrl === (effectiveSource.streamUrl || '')
                    ? `Checking ${effectiveSource.providerName || 'video'} link for in-player streaming...`
                    : externalCompatibilityMessage ||
                      `This title uses an external share link hosted on ${
                        effectiveSource.providerName || 'an external platform'
                      }. Open it directly in a new tab to watch.`}
                </p>
                {universalResolution.status === 'resolving' &&
                  universalResolution.forUrl === (effectiveSource.streamUrl || '') && (
                    <div className="w-6 h-6 rounded-full border-2 border-[#8B5CF6] border-t-transparent animate-spin" />
                  )}
                <div className="flex items-center gap-3 flex-wrap justify-center">
                  {effectiveSource.streamUrl && (
                    <a
                      href={effectiveSource.streamUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="px-5 py-2.5 rounded-xl bg-[#7C3AED] hover:bg-[#6D28D9] text-white text-xs sm:text-sm font-bold flex items-center gap-2 shadow-lg shadow-[#7C3AED]/40"
                    >
                      <ExternalLink className="w-4 h-4" />
                      <span>
                        {effectiveSource.isTeraBox
                          ? 'Open in TeraBox'
                          : `Open on ${effectiveSource.providerName || 'Platform'}`}
                      </span>
                    </a>
                  )}
                  {universalResolution.status === 'unavailable' &&
                    universalResolution.forUrl === (effectiveSource.streamUrl || '') &&
                    needsUniversalServerResolution(effectiveSource.streamUrl) && (
                      <button
                        type="button"
                        onClick={() => setRetryToken(t => t + 1)}
                        className="px-4 py-2.5 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-semibold border border-white/15 flex items-center gap-1.5 cursor-pointer"
                      >
                        <RefreshCw className="w-3.5 h-3.5" />
                        <span>Retry</span>
                      </button>
                    )}
                  {!usingBackup && playback.backupTarget && (
                    <button
                      type="button"
                      onClick={() => {
                        setUsingBackup(true);
                        setFailoverNotice(
                          `Switched to backup source (${playback.backupTarget!.providerName}).`
                        );
                      }}
                      className="px-4 py-2.5 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-semibold border border-white/15 cursor-pointer"
                    >
                      Try Backup ({playback.backupTarget.providerName})
                    </button>
                  )}
                </div>
              </div>
            </div>
          )}

        {/* Official Embed Mode (Google Drive /preview, YouTube, Vimeo, Dailymotion) */}
        {!loadingConfig &&
          !configLoadError &&
          effectiveSource.hasSource &&
          effectiveSource.mode === 'embed' && (
            <>
              {embedUnavailableError ? (
                <div className="absolute inset-0 flex flex-col items-center justify-center bg-[#07080F] text-white p-6 text-center z-20 gap-3">
                  <ShieldAlert className="w-10 h-10 text-amber-400" />
                  <h2 className="text-base sm:text-lg font-bold">
                    {effectiveSource.isGoogleDrive
                      ? 'Google Drive Playback Notice'
                      : effectiveSource.isFileHost
                        ? 'FileHost Playback Notice'
                        : 'Embedded Video Unavailable'}
                  </h2>
                  <p className="text-xs sm:text-sm text-slate-300 max-w-md leading-relaxed">
                    {embedUnavailableError}
                  </p>
                  {effectiveSource.isGoogleDrive && (
                    <p className="text-[11px] text-amber-300/80 max-w-md bg-amber-500/10 px-3 py-1.5 rounded-lg border border-amber-500/20">
                      Tip: Ensure your Google Drive file sharing setting is set to &quot;Anyone with the link can view&quot; so mobile phones and desktop browsers can preview it without restrictions.
                    </p>
                  )}
                  <div className="flex items-center gap-3 flex-wrap justify-center pt-1">
                    <button
                      type="button"
                      onClick={() => {
                        setEmbedUnavailableError(null);
                        setRetryToken(t => t + 1);
                      }}
                      className="px-4 py-2.5 rounded-xl bg-[#7C3AED] hover:bg-[#6D28D9] text-white text-xs font-bold flex items-center gap-2 cursor-pointer"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                      <span>Retry</span>
                    </button>
                    {!usingBackup && playback.backupTarget && (
                      <button
                        type="button"
                        onClick={() => {
                          setEmbedUnavailableError(null);
                          setUsingBackup(true);
                        }}
                        className="px-4 py-2.5 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-semibold border border-white/15 cursor-pointer"
                      >
                        Switch to Backup ({playback.backupTarget.providerName})
                      </button>
                    )}
                    {effectiveSource.externalFileId ? (
                      <a
                        href={`https://drive.google.com/file/d/${effectiveSource.externalFileId}/view`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold flex items-center gap-1.5 shadow-md"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                        <span>Open in Google Drive</span>
                      </a>
                    ) : effectiveSource.streamUrl ? (
                      <a
                        href={effectiveSource.streamUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold flex items-center gap-1.5 shadow-md"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                        <span>
                          {effectiveSource.isFileHost
                            ? 'Open on FileHost'
                            : effectiveSource.isGoogleDrive
                              ? 'Open Drive File'
                              : `Open on ${effectiveSource.providerName || 'Platform'}`}
                        </span>
                      </a>
                    ) : null}
                  </div>
                </div>
              ) : (
                <div className="relative w-full h-full bg-black">
                  <iframe
                    key={`${effectiveSource.embedUrl || effectiveSource.streamUrl}-${retryToken}`}
                    src={effectiveSource.embedUrl || effectiveSource.streamUrl}
                    title={currentEpisode ? `${movie.title} - ${currentEpisode.title}` : movie.title}
                    onLoad={() => setEmbedLoaded(true)}
                    className="w-full h-full border-0"
                    allow="autoplay; encrypted-media; fullscreen; picture-in-picture; clipboard-write; web-share"
                    allowFullScreen
                    referrerPolicy="no-referrer-when-downgrade"
                  />

                  {/* Floating utility buttons in top corners matching reference image */}
                  <div className="absolute top-2 left-2 sm:top-3 sm:left-3 z-20 flex items-center gap-1.5 sm:gap-2">
                    {onToggleTheaterMode && (
                      <button
                        type="button"
                        onClick={onToggleTheaterMode}
                        title={isTheaterMode ? 'Default View (T)' : 'Theater Mode (T)'}
                        className="w-8 h-8 rounded-xl cv-glass-pill text-white/90 hover:text-white flex items-center justify-center cursor-pointer active:scale-95 transition-all"
                      >
                        <RectangleHorizontal className="w-4 h-4" />
                      </button>
                    )}
                    {!usingBackup && playback.backupTarget && (
                      <button
                        type="button"
                        onClick={() => {
                          setUsingBackup(true);
                          setFailoverNotice(
                            `Switched to backup stream (${playback.backupTarget!.providerName}).`
                          );
                        }}
                        className="h-8 px-3 rounded-xl cv-glass-pill hover:text-[#A78BFA] text-white text-[11px] font-semibold cursor-pointer active:scale-95 transition-all"
                      >
                        Switch Source
                      </button>
                    )}
                  </div>

                  {effectiveSource.streamUrl && (
                    <a
                      href={effectiveSource.streamUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      title="Open video in new tab"
                      className="absolute top-2 right-2 sm:top-3 sm:right-3 z-20 w-8 h-8 rounded-xl cv-glass-pill text-white/90 hover:text-white flex items-center justify-center cursor-pointer active:scale-95 transition-all"
                    >
                      <ExternalLink className="w-4 h-4" />
                    </a>
                  )}
                </div>
              )}
            </>
          )}

        {/* Direct HTML5 / HLS / DASH Video Player */}
        {!loadingConfig &&
          !configLoadError &&
          effectiveSource.hasSource &&
          effectiveSource.mode === 'direct' && (
            <>
              <video
                ref={videoRef}
                playsInline
                poster={posterBackdrop || undefined}
                crossOrigin={
                  effectiveSource.useAnonymousCors === false && effectiveSource.subtitles.length === 0
                    ? undefined
                    : 'anonymous'
                }
                className="w-full h-full object-contain bg-black"
              >
                {resolvedSubtitleUrl && activeSubtitleTrack && (
                  <track
                    key={activeSubtitleTrack.id}
                    kind="subtitles"
                    src={resolvedSubtitleUrl}
                    srcLang={activeSubtitleTrack.language || 'en'}
                    label={activeSubtitleTrack.label}
                    default
                  />
                )}
              </video>

              {/* Click / Double-Tap Surface */}
              <div
                onClick={handleVideoSurfaceClick}
                className="absolute inset-0 z-10 cursor-pointer"
                aria-label="Toggle playback"
              />

              {/* Top Bar Branding Overlay (YouTube style, matches mockup) */}
              <div
                className={`pointer-events-none absolute inset-x-0 top-0 z-20 p-4 flex items-center justify-between transition-opacity duration-300 ${
                  controlsVisible || !isPlaying ? 'opacity-100' : 'opacity-0'
                }`}
              >
                {/* Verified Publisher Badge */}
                <div className="flex items-center gap-2 px-3 py-1.5 rounded-full bg-black/75 border border-white/15 shadow-lg">
                  <div className="w-5 h-5 rounded-full bg-[#7C3AED] flex items-center justify-center shrink-0">
                    <Film className="w-3 h-3 text-white" />
                  </div>
                  <span className="text-xs font-black tracking-wider text-white">CINEVERSE</span>
                  <svg className="w-4 h-4 text-sky-400 fill-sky-400 shrink-0" viewBox="0 0 24 24">
                    <path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm-2 15l-5-5 1.41-1.41L10 14.17l7.59-7.59L19 8l-9 9z" />
                  </svg>
                </div>

                {/* HD Stream Badge */}
                <div className="px-2.5 py-1 rounded-md bg-black/75 border border-white/20 text-[11px] font-black tracking-widest text-white/90 shadow-lg">
                  HD
                </div>
              </div>

              {/* Seek Ripple Indicators */}
              {seekRipple && (
                <div
                  className={`pointer-events-none absolute top-1/2 -translate-y-1/2 z-20 px-4 py-2 rounded-full bg-black/85 text-white text-xs font-bold border border-white/15 ${
                    seekRipple === 'left' ? 'left-8' : 'right-8'
                  }`}
                >
                  {seekRipple === 'left' ? '-10s' : '+10s'}
                </div>
              )}

              {/* Toast Feedback */}
              {toastMsg && (
                <div className="pointer-events-none absolute top-16 left-1/2 -translate-x-1/2 z-30 px-3.5 py-1.5 rounded-full bg-black/85 border border-white/20 text-white text-xs font-semibold shadow-xl animate-fade-in">
                  {toastMsg}
                </div>
              )}

              {/* Buffering Spinner */}
              {isBuffering && !playbackError && (
                <div className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center bg-black/20">
                  <div className="w-14 h-14 rounded-full border-3 border-[#8B5CF6] border-t-transparent animate-spin" />
                </div>
              )}

              {/* Center Play Overlay When Paused (matches mockup) */}
              {!isPlaying && !isBuffering && !playbackError && (
                <button
                  type="button"
                  onClick={togglePlayPause}
                  aria-label="Play video"
                  className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 z-20 w-20 h-20 sm:w-24 sm:h-24 rounded-full bg-black/75 hover:bg-black/90 border border-white/30 text-white flex items-center justify-center shadow-2xl transition-transform hover:scale-110 cursor-pointer group"
                >
                  <Play className="w-9 h-9 sm:w-11 sm:h-11 fill-white text-white ml-1 group-hover:scale-105 transition-transform" />
                </button>
              )}

              {/* Playback Error Overlay */}
              {playbackError && (
                <div className="absolute inset-0 z-30 flex flex-col items-center justify-center bg-black/90 text-white p-6 text-center gap-3">
                  <AlertCircle className="w-10 h-10 text-[#A78BFA]" />
                  <h2 className="text-base sm:text-lg font-bold">Playback Error</h2>
                  <p className="text-xs sm:text-sm text-slate-300 max-w-md">{playbackError}</p>
                  <div className="flex items-center gap-2.5 flex-wrap justify-center pt-1">
                    <button
                      type="button"
                      onClick={() => {
                        setPlaybackError(null);
                        setRetryToken(t => t + 1);
                      }}
                      className="px-4 py-2.5 rounded-xl bg-[#7C3AED] hover:bg-[#6D28D9] text-white text-xs font-bold flex items-center gap-2 cursor-pointer shadow-lg shadow-[#7C3AED]/30"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                      <span>Retry Stream</span>
                    </button>
                    {!usingBackup && playback.backupTarget && (
                      <button
                        type="button"
                        onClick={() => {
                          setPlaybackError(null);
                          setUsingBackup(true);
                        }}
                        className="px-4 py-2.5 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-semibold border border-white/15 cursor-pointer"
                      >
                        Try Backup ({playback.backupTarget.providerName})
                      </button>
                    )}
                    {effectiveSource.resolvedByUniversal && effectiveSource.originalShareUrl && (
                      <a
                        href={effectiveSource.originalShareUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="px-4 py-2.5 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-semibold border border-white/15 flex items-center gap-1.5"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                        <span>Open on {effectiveSource.providerName || 'Provider'}</span>
                      </a>
                    )}
                  </div>
                </div>
              )}

              {/* Custom Bottom Controls Scrim */}
              <div
                className={`absolute inset-x-0 bottom-0 z-20 pt-12 pb-3 px-3 sm:px-5 bg-gradient-to-t from-black/95 via-black/75 to-transparent transition-opacity duration-200 ${
                  controlsVisible || !isPlaying ? 'opacity-100' : 'opacity-0 pointer-events-none'
                }`}
              >
                {/* Seek Progress Bar */}
                <div
                  ref={progressBarRef}
                  role="slider"
                  aria-label="Video seekbar"
                  aria-valuemin={0}
                  aria-valuemax={Math.round(duration || 0)}
                  aria-valuenow={Math.round(currentTime)}
                  onMouseDown={handleSeekMouseDown}
                  onTouchStart={handleSeekTouchStart}
                  onMouseMove={(e) => {
                    const rect = e.currentTarget.getBoundingClientRect();
                    const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
                    setHoverPct(ratio * 100);
                    setHoverTime(ratio * duration);
                  }}
                  onMouseLeave={() => setHoverTime(null)}
                  onClick={(e) => {
                    e.stopPropagation();
                    handleProgressBarSeek(e.clientX);
                  }}
                  className="relative h-5 flex items-center cursor-pointer group/bar"
                >
                  {hoverTime !== null && duration > 0 && (
                    <div
                      style={{ left: `${hoverPct}%` }}
                      className="absolute -top-7 -translate-x-1/2 px-2 py-0.5 rounded bg-black/95 border border-white/20 text-[11px] font-mono tabular-nums text-white pointer-events-none shadow-lg z-30"
                    >
                      {formatClock(hoverTime)}
                    </div>
                  )}
                  <div className="w-full h-1 group-hover/bar:h-1.5 transition-all rounded-full bg-white/25 overflow-visible relative">
                    <div
                      className="h-full bg-[#7C3AED] rounded-full relative"
                      style={{ width: `${progressPct}%` }}
                    >
                      {/* Scrubber thumb circle matching mockup */}
                      <div className="absolute right-0 top-1/2 -translate-y-1/2 translate-x-1/2 w-3.5 h-3.5 rounded-full bg-[#8B5CF6] border-2 border-white shadow-md transition-transform scale-100 group-hover/bar:scale-125" />
                    </div>
                  </div>
                </div>

                {/* Controls Row */}
                <div className="flex items-center justify-between gap-2 pt-1 text-white">
                  {/* Left Controls */}
                  <div className="flex items-center gap-1 sm:gap-2">
                    {/* Play / Pause */}
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        togglePlayPause();
                      }}
                      aria-label={isPlaying ? 'Pause' : 'Play'}
                      title={isPlaying ? 'Pause (Space / K)' : 'Play (Space / K)'}
                      className="p-1.5 sm:p-2 rounded-lg hover:bg-white/15 text-white transition-colors cursor-pointer"
                    >
                      {isPlaying ? (
                        <Pause className="w-5 h-5 sm:w-6 sm:h-6 fill-white" />
                      ) : (
                        <Play className="w-5 h-5 sm:w-6 sm:h-6 fill-white" />
                      )}
                    </button>

                    {/* Rewind 10 seconds */}
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        seekBy(-10);
                      }}
                      aria-label="Rewind 10 seconds"
                      title="Rewind 10s (Left Arrow / J)"
                      className="p-1.5 sm:p-2 rounded-lg hover:bg-white/15 text-white transition-colors cursor-pointer"
                    >
                      <svg className="w-5 h-5 sm:w-5.5 sm:h-5.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                        <path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8" strokeLinecap="round" strokeLinejoin="round" />
                        <polyline points="3 3 3 8 8 8" strokeLinecap="round" strokeLinejoin="round" />
                        <text x="12" y="15.5" fontSize="7.5" fontWeight="bold" fill="currentColor" textAnchor="middle" stroke="none">10</text>
                      </svg>
                    </button>

                    {/* Forward 10 seconds */}
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        seekBy(10);
                      }}
                      aria-label="Forward 10 seconds"
                      title="Forward 10s (Right Arrow / L)"
                      className="p-1.5 sm:p-2 rounded-lg hover:bg-white/15 text-white transition-colors cursor-pointer"
                    >
                      <svg className="w-5 h-5 sm:w-5.5 sm:h-5.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                        <path d="M21 12a9 9 0 1 1-9-9 9.75 9.75 0 0 1 6.74 2.74L21 8" strokeLinecap="round" strokeLinejoin="round" />
                        <polyline points="21 3 21 8 16 8" strokeLinecap="round" strokeLinejoin="round" />
                        <text x="12" y="15.5" fontSize="7.5" fontWeight="bold" fill="currentColor" textAnchor="middle" stroke="none">10</text>
                      </svg>
                    </button>

                    {hasNextEpisode && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          goToNextEpisode();
                        }}
                        aria-label="Next Episode"
                        title="Next Episode"
                        className="p-1.5 sm:p-2 rounded-lg hover:bg-white/15 text-white transition-colors cursor-pointer"
                      >
                        <SkipForward className="w-4 h-4 sm:w-5 sm:h-5 fill-white" />
                      </button>
                    )}

                    {/* Volume & Mute */}
                    <div
                      onClick={(e) => e.stopPropagation()}
                      className="flex items-center gap-1.5 group/vol"
                    >
                      <button
                        type="button"
                        onClick={toggleMute}
                        aria-label={isMuted ? 'Unmute' : 'Mute'}
                        title={isMuted ? 'Unmute (M)' : 'Mute (M)'}
                        className="p-1.5 sm:p-2 rounded-lg hover:bg-white/15 text-white transition-colors cursor-pointer"
                      >
                        {isMuted || volume === 0 ? (
                          <VolumeX className="w-5 h-5" />
                        ) : volume < 0.5 ? (
                          <Volume1 className="w-5 h-5" />
                        ) : (
                          <Volume2 className="w-5 h-5" />
                        )}
                      </button>
                      <input
                        type="range"
                        min={0}
                        max={1}
                        step={0.05}
                        value={isMuted ? 0 : volume}
                        aria-label="Volume"
                        onChange={(e) => {
                          const v = parseFloat(e.target.value);
                          setVolume(v);
                          if (v > 0 && isMuted) setIsMuted(false);
                        }}
                        className="hidden sm:block w-16 sm:w-20 accent-[#8B5CF6] cursor-pointer"
                      />
                    </div>

                    {/* Time Display */}
                    <div className="text-[11px] sm:text-xs font-mono tabular-nums text-white/90 pl-1 whitespace-nowrap">
                      {formatClock(currentTime)} / {formatClock(duration)}
                    </div>
                  </div>

                  {/* Right Controls */}
                  <div className="flex items-center gap-1 sm:gap-1.5 relative">
                    {/* Quality Dropdown Button (matches mockup) */}
                    <div className="relative">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setShowQualityMenu(prev => !prev);
                          setShowSpeedMenu(false);
                          setShowSettingsMenu(false);
                          setShowSubtitlesMenu(false);
                        }}
                        aria-label="Video Quality"
                        title="Video Quality"
                        className="px-2 sm:px-2.5 py-1 rounded-lg bg-black/50 hover:bg-white/15 border border-white/15 text-xs font-semibold text-white flex items-center gap-1 transition-colors cursor-pointer"
                      >
                        <span>{quality || 'Auto'}</span>
                        <ChevronDown className="w-3.5 h-3.5 opacity-80" />
                      </button>

                      {showQualityMenu && (
                        <div
                          onClick={(e) => e.stopPropagation()}
                          className="absolute right-0 bottom-11 w-56 rounded-xl bg-[#11131E]/95 border border-white/15 p-2 shadow-2xl backdrop-blur-xl text-xs z-50 flex flex-col gap-1"
                        >
                          <div className="flex items-center justify-between px-2 py-1 text-xs font-bold text-white border-b border-white/10 mb-1">
                            <span>Quality</span>
                            <span className="px-1.5 py-0.5 rounded bg-white/15 text-[10px] font-extrabold text-white">
                              HD
                            </span>
                          </div>

                          {availableQualities.map((qLabel) => {
                            const badgeLabel = qLabel.toLowerCase().includes('4k')
                              ? '4K'
                              : qLabel.toLowerCase().includes('1080')
                                ? 'HD'
                                : null;
                            return (
                              <button
                                key={qLabel}
                                type="button"
                                data-testid={`quality-option-${qLabel}`}
                                onClick={() => {
                                  setQuality(qLabel);
                                  setShowQualityMenu(false);
                                  showToast(`Quality: ${qLabel}`);
                                }}
                                className={`w-full px-2.5 py-2 rounded-lg flex items-center justify-between gap-2 text-left transition-colors cursor-pointer ${
                                  quality === qLabel
                                    ? 'bg-[#7C3AED]/25 text-white font-bold'
                                    : 'hover:bg-white/10 text-slate-200'
                                }`}
                              >
                                <span className="flex items-center gap-2 min-w-0">
                                  {quality === qLabel && <Check className="w-3.5 h-3.5 text-[#A78BFA] shrink-0" />}
                                  <span className="truncate">{qLabel}</span>
                                </span>
                                {badgeLabel && (
                                  <span className="px-1.5 py-0.5 rounded border border-white/15 bg-white/10 text-[9px] font-extrabold uppercase shrink-0 text-[#A78BFA]">
                                    {badgeLabel}
                                  </span>
                                )}
                              </button>
                            );
                          })}
                          {!hasMultipleRealQualities && (
                            <p className="px-2 pt-1 text-[10px] text-slate-400 italic">
                              Source stream auto-adapts to connection.
                            </p>
                          )}
                        </div>
                      )}
                    </div>

                    {/* Speed Dropdown Button (matches mockup) */}
                    <div className="relative">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setShowSpeedMenu(prev => !prev);
                          setShowQualityMenu(false);
                          setShowSettingsMenu(false);
                          setShowSubtitlesMenu(false);
                        }}
                        aria-label="Playback Speed"
                        title="Playback Speed"
                        className="px-2 sm:px-2.5 py-1 rounded-lg bg-black/50 hover:bg-white/15 border border-white/15 text-xs font-semibold text-white flex items-center gap-1 transition-colors cursor-pointer"
                      >
                        <span>{playbackSpeed === 1 ? '1.0x' : `${playbackSpeed}x`}</span>
                        <ChevronDown className="w-3.5 h-3.5 opacity-80" />
                      </button>

                      {showSpeedMenu && (
                        <div
                          onClick={(e) => e.stopPropagation()}
                          className="absolute right-0 bottom-11 w-44 rounded-xl bg-[#11131E]/95 border border-white/15 p-2 shadow-2xl backdrop-blur-xl text-xs z-50 flex flex-col gap-1"
                        >
                          <div className="px-2 py-1 text-xs font-bold text-white border-b border-white/10 mb-1">
                            Playback Speed
                          </div>
                          {SPEED_OPTIONS.map((spd) => (
                            <button
                              key={spd}
                              type="button"
                              onClick={() => {
                                setPlaybackSpeed(spd);
                                setShowSpeedMenu(false);
                                showToast(`Speed: ${spd}x`);
                              }}
                              className={`w-full px-2.5 py-1.5 rounded-lg flex items-center justify-between text-left transition-colors cursor-pointer ${
                                playbackSpeed === spd
                                  ? 'bg-[#7C3AED]/25 text-white font-bold'
                                  : 'hover:bg-white/10 text-slate-200'
                              }`}
                            >
                              <span>{spd === 1 ? 'Normal (1.0x)' : `${spd}x`}</span>
                              {playbackSpeed === spd && <Check className="w-3.5 h-3.5 text-[#A78BFA]" />}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>

                    {/* Settings Gear */}
                    <div className="relative">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setShowSettingsMenu(prev => !prev);
                          setShowQualityMenu(false);
                          setShowSpeedMenu(false);
                          setShowSubtitlesMenu(false);
                        }}
                        aria-label="Player settings"
                        title="Settings"
                        className="p-1.5 sm:p-2 rounded-lg hover:bg-white/15 text-white transition-colors cursor-pointer"
                      >
                        <Settings className="w-4 h-4 sm:w-5 sm:h-5" />
                      </button>

                      {showSettingsMenu && (
                        <div
                          onClick={(e) => e.stopPropagation()}
                          className="absolute right-0 bottom-11 w-52 rounded-xl bg-[#11131E]/95 border border-white/15 p-3 shadow-2xl backdrop-blur-xl text-xs z-50 flex flex-col gap-3"
                        >
                          <div>
                            <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1.5">
                              Playback Speed
                            </div>
                            <div className="grid grid-cols-3 gap-1">
                              {SPEED_OPTIONS.map((spd) => (
                                <button
                                  key={spd}
                                  type="button"
                                  onClick={() => {
                                    setPlaybackSpeed(spd);
                                    showToast(`Speed: ${spd}x`);
                                  }}
                                  className={`py-1 rounded font-mono text-[11px] cursor-pointer ${
                                    playbackSpeed === spd
                                      ? 'bg-[#7C3AED] text-white font-bold'
                                      : 'bg-white/5 hover:bg-white/15 text-slate-200'
                                  }`}
                                >
                                  {spd}x
                                </button>
                              ))}
                            </div>
                          </div>

                          {effectiveSource.subtitles.length > 0 && (
                            <div>
                              <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1.5">
                                Subtitles
                              </div>
                              <div className="flex flex-col gap-1 max-h-32 overflow-y-auto">
                                <button
                                  type="button"
                                  onClick={() => setActiveSubtitleId('off')}
                                  className="px-2 py-1 rounded hover:bg-white/10 flex items-center justify-between cursor-pointer"
                                >
                                  <span>Off</span>
                                  {activeSubtitleId === 'off' && <Check className="w-3.5 h-3.5 text-[#A78BFA]" />}
                                </button>
                                {effectiveSource.subtitles.map((sub) => (
                                  <button
                                    key={sub.id}
                                    type="button"
                                    onClick={() => setActiveSubtitleId(sub.id)}
                                    className="px-2 py-1 rounded hover:bg-white/10 flex items-center justify-between cursor-pointer"
                                  >
                                    <span className="truncate">{sub.label}</span>
                                    {activeSubtitleId === sub.id && <Check className="w-3.5 h-3.5 text-[#A78BFA]" />}
                                  </button>
                                ))}
                              </div>
                            </div>
                          )}
                        </div>
                      )}
                    </div>

                    {/* Subtitles Button if subtitles exist */}
                    {effectiveSource.subtitles.length > 0 && (
                      <div className="relative">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setShowSubtitlesMenu(prev => !prev);
                            setShowSettingsMenu(false);
                            setShowQualityMenu(false);
                            setShowSpeedMenu(false);
                          }}
                          aria-label="Subtitles"
                          title="Subtitles"
                          className={`p-1.5 sm:p-2 rounded-lg hover:bg-white/15 transition-colors cursor-pointer ${
                            activeSubtitleId !== 'off' ? 'text-[#A78BFA]' : 'text-white'
                          }`}
                        >
                          <Subtitles className="w-4 h-4 sm:w-5 sm:h-5" />
                        </button>
                        {showSubtitlesMenu && (
                          <div
                            onClick={(e) => e.stopPropagation()}
                            className="absolute right-0 bottom-11 w-44 rounded-xl bg-[#11131E]/95 border border-white/15 p-1.5 shadow-2xl backdrop-blur-xl text-xs z-50"
                          >
                            <button
                              type="button"
                              onClick={() => {
                                setActiveSubtitleId('off');
                                setShowSubtitlesMenu(false);
                              }}
                              className="w-full px-2.5 py-1.5 rounded-lg hover:bg-white/10 flex items-center justify-between cursor-pointer"
                            >
                              <span>Off</span>
                              {activeSubtitleId === 'off' && <Check className="w-3.5 h-3.5 text-[#A78BFA]" />}
                            </button>
                            {effectiveSource.subtitles.map(sub => (
                              <button
                                key={sub.id}
                                type="button"
                                onClick={() => {
                                  setActiveSubtitleId(sub.id);
                                  setShowSubtitlesMenu(false);
                                }}
                                className="w-full px-2.5 py-1.5 rounded-lg hover:bg-white/10 flex items-center justify-between cursor-pointer"
                              >
                                <span className="truncate">{sub.label}</span>
                                {activeSubtitleId === sub.id && (
                                  <Check className="w-3.5 h-3.5 text-[#A78BFA]" />
                                )}
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                    )}

                    {/* PiP */}
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        void togglePictureInPicture();
                      }}
                      aria-label="Picture in Picture"
                      title="Picture-in-Picture"
                      className="hidden sm:flex p-1.5 sm:p-2 rounded-lg hover:bg-white/15 text-white transition-colors cursor-pointer"
                    >
                      <PictureInPicture2 className="w-4 h-4 sm:w-5 sm:h-5" />
                    </button>

                    {/* Theater Toggle */}
                    {onToggleTheaterMode && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onToggleTheaterMode();
                        }}
                        aria-label={isTheaterMode ? 'Exit theater mode' : 'Theater mode'}
                        title={isTheaterMode ? 'Default View (T)' : 'Theater Mode (T)'}
                        className={`hidden md:flex p-1.5 sm:p-2 rounded-lg hover:bg-white/15 transition-colors cursor-pointer ${
                          isTheaterMode ? 'text-[#A78BFA]' : 'text-white'
                        }`}
                      >
                        <RectangleHorizontal className="w-4 h-4 sm:w-5 sm:h-5" />
                      </button>
                    )}

                    {/* Fullscreen */}
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        void toggleFullscreen();
                      }}
                      aria-label={isFullscreen ? 'Exit fullscreen' : 'Fullscreen'}
                      title={isFullscreen ? 'Exit Fullscreen (F)' : 'Fullscreen (F)'}
                      className="p-1.5 sm:p-2 rounded-lg hover:bg-white/15 text-white transition-colors cursor-pointer"
                    >
                      {isFullscreen ? (
                        <Minimize className="w-4 h-4 sm:w-5 sm:h-5" />
                      ) : (
                        <Maximize className="w-4 h-4 sm:w-5 sm:h-5" />
                      )}
                    </button>
                  </div>
                </div>
              </div>
            </>
          )}
      </div>

      {/* Automatic Backup Failover Notice */}
      {failoverNotice && (
        <div className="px-4 py-2.5 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-700 dark:text-amber-300 text-xs flex items-center justify-between gap-3">
          <span>{failoverNotice}</span>
          <button
            type="button"
            onClick={() => setFailoverNotice(null)}
            className="font-bold underline underline-offset-2 shrink-0 cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* TV Series Season & Episode Switcher */}
      {movie.type === 'tv' && movie.seasons && movie.seasons.length > 0 && (
        <div className="rounded-2xl cv-ref-glass-card-subtle cv-dark-surface p-3.5 sm:p-4 flex flex-col gap-3">
          <div className="flex items-center justify-between gap-3 flex-wrap">
            <div className="flex items-center gap-2 text-xs sm:text-sm font-bold text-white">
              <Layers className="w-4 h-4 text-[#A78BFA]" />
              <span>Episodes</span>
              {currentEpisode && (
                <span className="text-xs font-medium text-white/60">
                  · Playing S{currentSeason?.seasonNumber} E{currentEpisode.episodeNumber}
                </span>
              )}
            </div>
            <div className="flex items-center gap-1.5 flex-wrap">
              {movie.seasons.map((season, sIdx) => (
                <button
                  key={season.seasonNumber}
                  type="button"
                  onClick={() => selectEpisode(sIdx, 0)}
                  className={`min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                    currentSeasonIdx === sIdx
                      ? 'bg-[#7C3AED] text-white'
                      : 'bg-white/10 text-white/75 hover:bg-white/15 hover:text-white'
                  }`}
                >
                  {season.title || `Season ${season.seasonNumber}`}
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center gap-2 overflow-x-auto pb-1 scrollbar-none">
            {(currentSeason?.episodes || []).map((ep, eIdx) => {
              const active = eIdx === currentEpisodeIdx;
              return (
                <button
                  key={ep.episodeNumber}
                  type="button"
                  onClick={() => selectEpisode(currentSeasonIdx, eIdx)}
                  className={`min-h-[40px] px-3.5 py-2 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 flex items-center gap-2 border transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#7C3AED] border-[#7C3AED] text-white shadow-md shadow-[#7C3AED]/25'
                      : 'bg-[#120E1D] border-white/12 text-white/80 hover:border-[#8B5CF6]/55 hover:text-white'
                  }`}
                >
                  <span className="font-mono tabular-nums opacity-80">E{ep.episodeNumber}</span>
                  <span className="max-w-[160px] truncate">{ep.title}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};
