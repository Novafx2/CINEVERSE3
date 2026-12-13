import React, { useState, useEffect, useRef, useMemo } from 'react';
import {
  X, Play, Pause, Volume2, VolumeX, Maximize, Settings,
  RotateCcw, RotateCw, SkipForward, SkipBack, Subtitles, Check,
  VideoOff, AlertCircle, ExternalLink, RefreshCw, ShieldAlert
} from 'lucide-react';
import Hls from 'hls.js';
import { MediaPlayer as DashMediaPlayer, supportsMediaSource as dashSupportsMediaSource } from 'dashjs';
import { MovieItem, Episode, StreamingConfig } from '../types/movie';
import { useAuth } from '../context/AuthContext';
import {
  getStreamingConfig,
  resolvePlaybackTarget,
  convertSrtToVtt
} from '../services/streamingService';

interface VideoPlayerModalProps {
  movie: MovieItem | null;
  onClose: () => void;
  initialSeasonIdx?: number;
  initialEpisodeIdx?: number;
  previewStreamingConfig?: StreamingConfig | null;
  isTestPreview?: boolean;
}

export const VideoPlayerModal: React.FC<VideoPlayerModalProps> = ({
  movie,
  onClose,
  initialSeasonIdx = 0,
  initialEpisodeIdx = 0,
  previewStreamingConfig,
  isTestPreview = false
}) => {
  const { saveProgress, getProgress } = useAuth();
  const videoRef = useRef<HTMLVideoElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  const [streamingConfig, setStreamingConfig] = useState<StreamingConfig | null>(previewStreamingConfig ?? null);
  const [loadingConfig, setLoadingConfig] = useState<boolean>(previewStreamingConfig === undefined);

  const [isPlaying, setIsPlaying] = useState(true);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [volume, setVolume] = useState(1);
  const [isMuted, setIsMuted] = useState(false);
  const [playbackSpeed, setPlaybackSpeed] = useState(1);
  const [quality, setQuality] = useState('');
  const [activeSubtitleId, setActiveSubtitleId] = useState<string>('off');
  const [showSettings, setShowSettings] = useState(false);
  const [showSubtitlesMenu, setShowSubtitlesMenu] = useState(false);
  const [controlsVisible, setControlsVisible] = useState(true);
  const [playbackError, setPlaybackError] = useState<string | null>(null);
  const [isBuffering, setIsBuffering] = useState<boolean>(false);
  const [retryToken, setRetryToken] = useState<number>(0);
  const [usingBackup, setUsingBackup] = useState(false);
  const [failoverNotice, setFailoverNotice] = useState<string | null>(null);

  // TV Episode navigation state
  const [currentSeasonIdx, setCurrentSeasonIdx] = useState(initialSeasonIdx);
  const [currentEpisodeIdx, setCurrentEpisodeIdx] = useState(initialEpisodeIdx);

  const controlsTimeoutRef = useRef<any>(null);

  useEffect(() => {
    setCurrentSeasonIdx(initialSeasonIdx);
    setCurrentEpisodeIdx(initialEpisodeIdx);
    setUsingBackup(false);
    setFailoverNotice(null);
    setPlaybackError(null);
  }, [initialSeasonIdx, initialEpisodeIdx, movie?.id]);

  // Reset backup state when switching episodes inside player
  useEffect(() => {
    setUsingBackup(false);
    setFailoverNotice(null);
    setPlaybackError(null);
  }, [currentSeasonIdx, currentEpisodeIdx]);

  // Load streaming config from Firestore unless previewStreamingConfig was explicitly provided
  useEffect(() => {
    if (previewStreamingConfig !== undefined) {
      setStreamingConfig(previewStreamingConfig);
      setLoadingConfig(false);
      return;
    }

    let mounted = true;
    async function load() {
      if (!movie) return;
      setLoadingConfig(true);
      const cfg = await getStreamingConfig(movie.id);
      if (mounted) {
        setStreamingConfig(cfg);
        setLoadingConfig(false);
      }
    }
    load();
    return () => { mounted = false; };
  }, [movie?.id, previewStreamingConfig]);

  const currentSeason = movie?.type === 'tv' && movie.seasons ? movie.seasons[currentSeasonIdx] : undefined;
  const currentEpisode: Episode | null =
    currentSeason && currentSeason.episodes?.[currentEpisodeIdx]
      ? currentSeason.episodes[currentEpisodeIdx]
      : null;

  const playback = useMemo(() => {
    if (!movie) {
      return { hasSource: false, mode: 'none' as const, qualities: [], subtitles: [] };
    }
    return resolvePlaybackTarget(
      movie,
      streamingConfig,
      currentSeason?.seasonNumber,
      currentEpisode?.episodeNumber
    );
  }, [movie, streamingConfig, currentSeason?.seasonNumber, currentEpisode?.episodeNumber]);

  // Active effective target (primary vs backup failover)
  const effectiveSource = useMemo(() => {
    if (usingBackup && playback.backupTarget) {
      return {
        hasSource: true,
        mode: playback.backupTarget.mode,
        streamType: playback.backupTarget.streamType,
        isTeraBox: playback.backupTarget.isTeraBox,
        isGoogleDrive: playback.backupTarget.isGoogleDrive,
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
      providerName: playback.providerName,
      streamUrl: playback.streamUrl,
      embedUrl: playback.embedUrl,
      qualities: playback.qualities,
      subtitles: playback.subtitles
    };
  }, [playback, usingBackup]);

  const isHlsBase =
    effectiveSource.streamType === 'hls' ||
    Boolean(effectiveSource.streamUrl?.toLowerCase().includes('.m3u8'));
  const isDashBase =
    effectiveSource.streamType === 'dash' ||
    Boolean(effectiveSource.streamUrl?.toLowerCase().includes('.mpd'));

  // Only expose genuine configured qualities
  const availableQualities = useMemo(() => {
    const labels = effectiveSource.qualities.map(q => q.label);
    if ((isHlsBase || isDashBase) && !labels.includes('Auto')) {
      labels.unshift('Auto');
    }
    if (labels.length === 0 && effectiveSource.streamUrl) {
      return [isHlsBase || isDashBase ? 'Auto' : 'Default'];
    }
    return Array.from(new Set(labels));
  }, [effectiveSource.qualities, effectiveSource.streamUrl, isHlsBase, isDashBase]);

  useEffect(() => {
    if (availableQualities.length > 0 && !availableQualities.includes(quality)) {
      setQuality(availableQualities[0]);
    }
  }, [availableQualities, quality]);

  // Resolve blob/URL subtitle sources cleanly (.srt -> converted WebVTT blob URL)
  const [resolvedSubtitleUrl, setResolvedSubtitleUrl] = useState<string | null>(null);
  const activeSubtitleTrack = useMemo(
    () => effectiveSource.subtitles.find(s => s.id === activeSubtitleId) || null,
    [effectiveSource.subtitles, activeSubtitleId]
  );

  useEffect(() => {
    let createdBlobUrl: string | null = null;
    let cancelled = false;

    async function prepareTrack() {
      if (!activeSubtitleTrack) {
        setResolvedSubtitleUrl(null);
        return;
      }

      if (activeSubtitleTrack.content) {
        const vtt = activeSubtitleTrack.format === 'srt'
          ? convertSrtToVtt(activeSubtitleTrack.content)
          : activeSubtitleTrack.content;
        createdBlobUrl = URL.createObjectURL(new Blob([vtt], { type: 'text/vtt' }));
        if (!cancelled) setResolvedSubtitleUrl(createdBlobUrl);
        return;
      }

      if (activeSubtitleTrack.url) {
        if (activeSubtitleTrack.format === 'srt' || activeSubtitleTrack.url.toLowerCase().endsWith('.srt')) {
          try {
            const resp = await fetch(activeSubtitleTrack.url);
            const rawText = await resp.text();
            const vtt = convertSrtToVtt(rawText);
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

    prepareTrack();

    return () => {
      cancelled = true;
      if (createdBlobUrl) {
        URL.revokeObjectURL(createdBlobUrl);
      }
    };
  }, [activeSubtitleTrack]);

  // Reset subtitle selection if active track is unavailable on episode change
  useEffect(() => {
    if (activeSubtitleId !== 'off' && !effectiveSource.subtitles.some(s => s.id === activeSubtitleId)) {
      setActiveSubtitleId('off');
    }
  }, [effectiveSource.subtitles, activeSubtitleId]);

  const activeTitle = currentEpisode ? `${movie?.title}: ${currentEpisode.title}` : movie?.title;
  const progressKey = currentEpisode ? `${movie?.id}_s${currentSeasonIdx}_e${currentEpisodeIdx}` : movie?.id;
  const existingProgress = progressKey ? getProgress(progressKey) : undefined;

  const activeVideoSrc = useMemo(() => {
    if (!effectiveSource.hasSource || effectiveSource.mode !== 'direct') return '';
    const matchedQuality = effectiveSource.qualities.find(q => q.label === quality);
    return matchedQuality?.url || effectiveSource.streamUrl || effectiveSource.qualities[0]?.url || '';
  }, [effectiveSource, quality]);

  const handleFatalStreamFailure = (reason: string) => {
    if (!usingBackup && playback.backupTarget) {
      setFailoverNotice(
        `Primary stream failed (${reason}). Switched automatically to backup: ${playback.backupTarget.providerName}.`
      );
      setUsingBackup(true);
      setPlaybackError(null);
      setIsPlaying(true);
      return;
    }
    setPlaybackError(reason);
    setIsPlaying(false);
  };

  useEffect(() => {
    const video = videoRef.current;
    if (!video || !movie || !activeVideoSrc || effectiveSource.mode !== 'direct') return;

    setPlaybackError(null);
    setIsBuffering(true);
    let hlsInstance: Hls | null = null;
    let dashInstance: ReturnType<ReturnType<typeof DashMediaPlayer>['create']> | null = null;
    let cancelled = false;

    const srcLower = activeVideoSrc.toLowerCase();
    const treatAsHls = effectiveSource.streamType === 'hls' || srcLower.includes('.m3u8');
    const treatAsDash = effectiveSource.streamType === 'dash' || srcLower.includes('.mpd');

    if (treatAsHls) {
      if (Hls.isSupported()) {
        hlsInstance = new Hls();
        hlsInstance.loadSource(activeVideoSrc);
        hlsInstance.attachMedia(video);
        hlsInstance.on(Hls.Events.ERROR, (_event, data) => {
          if (data.fatal && !cancelled) {
            handleFatalStreamFailure(
              'Unable to load HLS (.m3u8) stream. Verify the URL is active and permits CORS.'
            );
          }
        });
      } else if (video.canPlayType('application/vnd.apple.mpegurl')) {
        video.src = activeVideoSrc;
      } else {
        handleFatalStreamFailure('HLS playback is not supported in this browser.');
      }
    } else if (treatAsDash) {
      if (dashSupportsMediaSource()) {
        dashInstance = DashMediaPlayer().create();
        dashInstance.on(DashMediaPlayer.events.ERROR, () => {
          if (!cancelled) {
            handleFatalStreamFailure(
              'Unable to load MPEG-DASH (.mpd) stream. Check manifest availability and CORS headers.'
            );
          }
        });
        dashInstance.initialize(video, activeVideoSrc, true);
      } else if (video.canPlayType('application/dash+xml')) {
        video.src = activeVideoSrc;
      } else {
        handleFatalStreamFailure('MPEG-DASH (.mpd) requires MediaSource Extensions, which this browser does not support.');
      }
    } else {
      video.src = activeVideoSrc;
    }

    if (!isTestPreview && existingProgress && existingProgress.position > 0) {
      video.currentTime = existingProgress.position;
    }

    const handleTimeUpdate = () => {
      setCurrentTime(video.currentTime);
      setDuration(video.duration || 0);
    };

    const handleWaiting = () => {
      if (!cancelled) setIsBuffering(true);
    };

    const handleCanPlay = () => {
      if (!cancelled) setIsBuffering(false);
    };

    const handleVideoError = async () => {
      if (cancelled) return;
      setIsBuffering(false);

      if (activeVideoSrc.startsWith('/api/stream/drive')) {
        try {
          const errResp = await fetch(activeVideoSrc, {
            headers: { Range: 'bytes=0-0' }
          });
          if (!errResp.ok && errResp.status !== 206) {
            const payload = await errResp.json().catch(() => null);
            if (!cancelled && payload?.message) {
              handleFatalStreamFailure(payload.message);
              return;
            }
          }
        } catch {
          // Fall back to generic Drive error below
        }
        if (!cancelled) {
          handleFatalStreamFailure(
            'Unable to stream this Google Drive video. Confirm sharing is set to "Anyone with the link can view", the file has finished processing, and quota limits have not been reached.'
          );
        }
        return;
      }

      handleFatalStreamFailure(
        'This video URL could not be played. It may be expired, blocked by CORS/hotlink rules, or an unsupported codec.'
      );
    };

    const handleEnded = () => {
      setIsPlaying(false);
      setIsBuffering(false);
      if (movie.type === 'tv' && movie.seasons) {
        const season = movie.seasons[currentSeasonIdx];
        if (season && currentEpisodeIdx + 1 < season.episodes.length) {
          setCurrentEpisodeIdx(prev => prev + 1);
          setIsPlaying(true);
        } else if (movie.seasons[currentSeasonIdx + 1]) {
          setCurrentSeasonIdx(prev => prev + 1);
          setCurrentEpisodeIdx(0);
          setIsPlaying(true);
        }
      }
    };

    video.addEventListener('timeupdate', handleTimeUpdate);
    video.addEventListener('waiting', handleWaiting);
    video.addEventListener('loadstart', handleWaiting);
    video.addEventListener('canplay', handleCanPlay);
    video.addEventListener('playing', handleCanPlay);
    video.addEventListener('error', handleVideoError);
    video.addEventListener('ended', handleEnded);

    return () => {
      cancelled = true;
      setIsBuffering(false);
      video.removeEventListener('timeupdate', handleTimeUpdate);
      video.removeEventListener('waiting', handleWaiting);
      video.removeEventListener('loadstart', handleWaiting);
      video.removeEventListener('canplay', handleCanPlay);
      video.removeEventListener('playing', handleCanPlay);
      video.removeEventListener('error', handleVideoError);
      video.removeEventListener('ended', handleEnded);
      if (hlsInstance) {
        hlsInstance.destroy();
      }
      if (dashInstance) {
        dashInstance.destroy();
      }
      video.removeAttribute('src');
      video.load();
    };
  }, [movie, activeVideoSrc, effectiveSource.mode, effectiveSource.streamType, currentSeasonIdx, currentEpisodeIdx, isTestPreview, retryToken]);

  // Periodic progress save (skipped in admin test preview or non-direct modes)
  useEffect(() => {
    if (isTestPreview || !activeVideoSrc || effectiveSource.mode !== 'direct') return;
    const interval = setInterval(() => {
      if (movie && videoRef.current && videoRef.current.currentTime > 0) {
        const key = currentEpisode ? `${movie.id}_s${currentSeasonIdx}_e${currentEpisodeIdx}` : movie.id;
        saveProgress(key, videoRef.current.currentTime, videoRef.current.duration || 7200);
      }
    }, 10000);
    return () => clearInterval(interval);
  }, [movie, currentSeasonIdx, currentEpisodeIdx, isTestPreview, activeVideoSrc, effectiveSource.mode]);

  const handleClose = () => {
    if (!isTestPreview && activeVideoSrc && movie && videoRef.current && videoRef.current.currentTime > 0) {
      const key = currentEpisode ? `${movie.id}_s${currentSeasonIdx}_e${currentEpisodeIdx}` : movie.id;
      saveProgress(key, videoRef.current.currentTime, videoRef.current.duration || 7200);
    }
    onClose();
  };

  const togglePlay = () => {
    if (!videoRef.current) return;
    if (isPlaying) {
      videoRef.current.pause();
    } else {
      videoRef.current.play().catch(() => {});
    }
    setIsPlaying(!isPlaying);
  };

  const handleSeek = (e: React.ChangeEvent<HTMLInputElement>) => {
    const time = Number(e.target.value);
    if (videoRef.current) {
      videoRef.current.currentTime = time;
      setCurrentTime(time);
    }
  };

  const handleVolumeChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = Number(e.target.value);
    setVolume(val);
    if (videoRef.current) {
      videoRef.current.volume = val;
      setIsMuted(val === 0);
    }
  };

  const toggleMute = () => {
    if (!videoRef.current) return;
    if (isMuted) {
      videoRef.current.volume = volume || 1;
      setIsMuted(false);
    } else {
      videoRef.current.volume = 0;
      setIsMuted(true);
    }
  };

  const changeSpeed = (speed: number) => {
    setPlaybackSpeed(speed);
    if (videoRef.current) {
      videoRef.current.playbackRate = speed;
    }
    setShowSettings(false);
  };

  const toggleFullscreen = () => {
    if (!containerRef.current) return;
    if (!document.fullscreenElement) {
      containerRef.current.requestFullscreen().catch(() => {});
    } else {
      document.exitFullscreen();
    }
  };

  const skipTime = (seconds: number) => {
    if (videoRef.current) {
      videoRef.current.currentTime = Math.min(duration || 0, Math.max(0, videoRef.current.currentTime + seconds));
    }
  };

  const handleMouseMove = () => {
    setControlsVisible(true);
    if (controlsTimeoutRef.current) clearTimeout(controlsTimeoutRef.current);
    controlsTimeoutRef.current = setTimeout(() => {
      if (isPlaying) setControlsVisible(false);
    }, 3500);
  };

  if (!movie) return null;

  const formatTime = (secs: number) => {
    if (isNaN(secs)) return '0:00';
    const mins = Math.floor(secs / 60);
    const remainSecs = Math.floor(secs % 60);
    const hrs = Math.floor(mins / 60);
    const remainMins = mins % 60;
    if (hrs > 0) {
      return `${hrs}:${remainMins < 10 ? '0' : ''}${remainMins}:${remainSecs < 10 ? '0' : ''}${remainSecs}`;
    }
    return `${remainMins}:${remainSecs < 10 ? '0' : ''}${remainSecs}`;
  };

  // Loading streaming configuration state
  if (loadingConfig) {
    return (
      <div className="fixed inset-0 z-50 bg-black flex flex-col items-center justify-center gap-4 text-white">
        <div className="w-10 h-10 rounded-full border-2 border-[#E50935] border-t-transparent animate-spin" />
        <p className="text-xs font-mono text-[#B8B4BC]">Resolving playback configuration...</p>
      </div>
    );
  }

  // External Share Link State (TeraBox share link or other file-sharing page)
  // NEVER show a fake HTML5 player — show clean "Open on Original Platform" + optional Backup Switcher
  if (
    effectiveSource.hasSource &&
    (effectiveSource.mode === 'terabox_share' || effectiveSource.mode === 'external_share') &&
    effectiveSource.streamUrl
  ) {
    const isTb = effectiveSource.mode === 'terabox_share' || effectiveSource.isTeraBox;
    const providerLabel = isTb ? 'TeraBox' : effectiveSource.providerName || 'Original Platform';

    return (
      <div className="fixed inset-0 z-50 bg-[#09090D]/95 backdrop-blur-xl flex items-center justify-center p-4 sm:p-6 animate-in fade-in duration-200">
        <div className="cine-card-glass max-w-lg w-full rounded-3xl p-6 sm:p-8 flex flex-col items-center text-center gap-5 shadow-2xl border border-white/15">
          {movie.posterUrl && (
            <img
              src={movie.posterUrl}
              alt={movie.title}
              className="w-28 h-40 rounded-2xl object-cover border border-white/15 shadow-xl"
              referrerPolicy="no-referrer"
            />
          )}

          <div className="flex flex-col gap-2">
            <span className="text-[11px] font-mono uppercase tracking-widest text-[#F04478]">
              {isTestPreview ? `Admin Preview · ${providerLabel}` : `${providerLabel} Watch Link`}
            </span>
            <h2 className="text-2xl font-extrabold text-white">{activeTitle}</h2>
            <p className="text-xs text-[#B8B4BC] leading-relaxed">
              {isTb
                ? 'Standard TeraBox share links open in TeraBox for playback rather than streaming directly in a browser video tag.'
                : `This link points to an external page on ${providerLabel}. Open it on the original platform to watch.`}
            </p>
            {usingBackup && (
              <span className="text-[11px] text-amber-300 font-mono">
                Currently viewing Backup Source
              </span>
            )}
          </div>

          <div className="flex flex-col sm:flex-row items-center gap-3 w-full">
            <a
              href={effectiveSource.streamUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="cine-btn-primary min-h-[44px] w-full py-3 px-6 rounded-xl text-white font-bold text-xs transition-all inline-flex items-center justify-center gap-2"
            >
              <ExternalLink className="w-4 h-4" />
              <span>{isTb ? 'Open in TeraBox' : `Open on ${providerLabel}`}</span>
            </a>

            {playback.backupTarget && (
              <button
                type="button"
                onClick={() => setUsingBackup(prev => !prev)}
                className="min-h-[44px] w-full sm:w-auto px-5 py-3 rounded-xl bg-emerald-600/20 hover:bg-emerald-600/30 text-emerald-200 font-semibold text-xs border border-emerald-500/30 transition-colors shrink-0 inline-flex items-center justify-center gap-1.5"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>
                  {usingBackup
                    ? 'Primary Link'
                    : `Backup (${playback.backupTarget.providerName})`}
                </span>
              </button>
            )}

            <button
              type="button"
              onClick={onClose}
              className="min-h-[44px] w-full sm:w-auto px-5 py-3 rounded-xl bg-white/5 hover:bg-white/10 text-white font-semibold text-xs border border-white/10 transition-colors shrink-0"
            >
              Back to CINEVERSE
            </button>
          </div>
        </div>
      </div>
    );
  }

  // Official Embed Playback State (YouTube, Vimeo, Dailymotion, Google Drive file, Internet Archive, Streamable, Bunny/Cloudflare iframe)
  if (effectiveSource.hasSource && effectiveSource.mode === 'embed' && effectiveSource.embedUrl) {
    return (
      <div className="fixed inset-0 z-50 bg-black flex flex-col animate-in fade-in duration-200">
        {/* Top Embed Controls Bar */}
        <div className="flex items-center justify-between gap-3 px-4 sm:px-6 py-3.5 bg-[#0d0408]/95 border-b border-white/10">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[40px] px-4 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-white font-semibold text-xs border border-white/10 shrink-0"
            >
              ← Back
            </button>
            <div className="min-w-0">
              <h2 className="text-sm sm:text-base font-bold text-white truncate flex items-center gap-2">
                <span className="truncate">{activeTitle}</span>
                {isTestPreview && (
                  <span className="px-2 py-0.5 rounded bg-amber-500/20 border border-amber-500/30 text-amber-300 font-mono text-[10px] shrink-0">
                    Admin Test
                  </span>
                )}
              </h2>
              <p className="text-[11px] font-mono text-[#F04478] truncate">
                {effectiveSource.providerName || 'Official Embed'} · Responsive Embedded Player
                {usingBackup ? ' (Backup Link)' : ''}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {movie.type === 'tv' && movie.seasons && (
              <>
                <button
                  type="button"
                  onClick={() => {
                    if (currentEpisodeIdx > 0) setCurrentEpisodeIdx(prev => prev - 1);
                    else if (currentSeasonIdx > 0) {
                      setCurrentSeasonIdx(prev => prev - 1);
                      setCurrentEpisodeIdx(movie.seasons![currentSeasonIdx - 1].episodes.length - 1);
                    }
                  }}
                  title="Previous Episode"
                  className="p-2 rounded-xl bg-white/10 hover:bg-white/20 text-white"
                >
                  <SkipBack className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const season = movie.seasons![currentSeasonIdx];
                    if (season && currentEpisodeIdx + 1 < season.episodes.length) {
                      setCurrentEpisodeIdx(prev => prev + 1);
                    } else if (movie.seasons![currentSeasonIdx + 1]) {
                      setCurrentSeasonIdx(prev => prev + 1);
                      setCurrentEpisodeIdx(0);
                    }
                  }}
                  title="Next Episode"
                  className="p-2 rounded-xl bg-white/10 hover:bg-white/20 text-white"
                >
                  <SkipForward className="w-4 h-4" />
                </button>
              </>
            )}

            {playback.backupTarget && (
              <button
                type="button"
                onClick={() => setUsingBackup(prev => !prev)}
                className="min-h-[40px] px-3 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-semibold inline-flex items-center gap-1.5"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">
                  {usingBackup ? 'Primary Source' : 'Switch to Backup'}
                </span>
              </button>
            )}

            {effectiveSource.streamUrl && (
              <a
                href={effectiveSource.streamUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="min-h-[40px] px-3.5 py-2 rounded-xl bg-[#E50935]/20 hover:bg-[#E50935]/35 text-pink-200 border border-[#E50935]/40 text-xs font-semibold inline-flex items-center gap-1.5"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Open Original</span>
              </a>
            )}

            <button
              type="button"
              onClick={onClose}
              aria-label="Close player"
              className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-xl bg-white/10 hover:bg-[#E50935] text-white transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Embedded Iframe Surface */}
        <div className="flex-1 flex items-center justify-center bg-black p-2 sm:p-6">
          <div className="w-full h-full max-w-6xl max-h-[82vh] aspect-video rounded-2xl overflow-hidden border border-white/15 bg-black shadow-2xl">
            <iframe
              key={effectiveSource.embedUrl}
              src={effectiveSource.embedUrl}
              title={`${activeTitle} — ${effectiveSource.providerName}`}
              className="w-full h-full border-0"
              allow="autoplay; encrypted-media; fullscreen; picture-in-picture"
              allowFullScreen
              referrerPolicy="strict-origin-when-cross-origin"
            />
          </div>
        </div>

        <div className="px-4 py-2 text-center text-[11px] text-[#B8B4BC] bg-[#09090D] border-t border-white/5">
          If the provider restricts embedding in your browser or region, click <strong className="text-white">Open Original</strong> above to watch directly on {effectiveSource.providerName}.
        </div>
      </div>
    );
  }

  // Clean "Streaming Not Available / Unsupported" state — NEVER play fake fallback videos
  if (!effectiveSource.hasSource || !activeVideoSrc) {
    return (
      <div className="fixed inset-0 z-50 bg-[#09090D]/95 backdrop-blur-xl flex items-center justify-center p-4 sm:p-6 animate-in fade-in duration-200">
        <div className="cine-card-glass max-w-lg w-full rounded-3xl p-6 sm:p-8 flex flex-col items-center text-center gap-5 shadow-2xl">
          <div className="w-16 h-16 rounded-2xl bg-amber-500/15 border border-amber-500/30 text-amber-400 flex items-center justify-center">
            {playback.streamType === 'unsupported' ? (
              <ShieldAlert className="w-8 h-8 text-[#E50935]" />
            ) : (
              <VideoOff className="w-8 h-8" />
            )}
          </div>

          <div className="flex flex-col gap-2">
            <h2 className="text-2xl font-extrabold text-white">
              {playback.streamType === 'unsupported' ? 'Unsupported Video Link' : 'Streaming Not Available'}
            </h2>
            <p className="text-xs text-[#B8B4BC] leading-relaxed">
              {playback.errorMessage
                ? playback.errorMessage
                : `No playable stream or supported link has been configured for ${activeTitle}.`}
              {movie.type === 'tv' && currentEpisode
                ? ` (Season ${currentSeason?.seasonNumber || currentSeasonIdx + 1}, Episode ${currentEpisode.episodeNumber})`
                : ''}
            </p>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="cine-btn-primary min-h-[44px] px-6 py-3 rounded-xl text-white font-bold text-xs transition-all"
          >
            Back to CINEVERSE
          </button>
        </div>
      </div>
    );
  }

  return (
    <div
      ref={containerRef}
      onMouseMove={handleMouseMove}
      className="fixed inset-0 z-50 bg-black flex items-center justify-center overflow-hidden animate-in fade-in duration-200"
    >
      {/* HTML5 Video Element (MP4 / WebM / HLS.js / Dash.js) */}
      <video
        ref={videoRef}
        autoPlay
        playsInline
        onClick={togglePlay}
        className="w-full h-full object-contain cursor-pointer"
        poster={currentEpisode?.thumbnail || movie.backdropUrl || movie.posterUrl}
      >
        {resolvedSubtitleUrl && activeSubtitleTrack && (
          <track
            key={resolvedSubtitleUrl}
            kind="subtitles"
            src={resolvedSubtitleUrl}
            srcLang={activeSubtitleTrack.language}
            label={activeSubtitleTrack.label}
            default
          />
        )}
      </video>

      {isBuffering && !playbackError && (
        <div className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-3 bg-black/40 pointer-events-none">
          <div className="w-10 h-10 rounded-full border-2 border-[#E50935] border-t-transparent animate-spin" />
          <span className="text-xs font-mono text-white/85">
            {effectiveSource.isGoogleDrive ? 'Loading Google Drive stream...' : 'Loading video stream...'}
          </span>
        </div>
      )}

      {failoverNotice && !playbackError && (
        <div className="absolute top-20 left-1/2 -translate-x-1/2 z-30 px-4 py-2 rounded-xl bg-emerald-600/90 text-white text-xs font-semibold shadow-lg flex items-center gap-2 max-w-[90vw]">
          <RefreshCw className="w-3.5 h-3.5 shrink-0" />
          <span className="truncate">{failoverNotice}</span>
        </div>
      )}

      {playbackError && (
        <div className="absolute inset-0 z-30 bg-black/85 flex items-center justify-center p-4 sm:p-6">
          <div className="max-w-md w-full bg-[#141017] border border-[#E50935]/40 rounded-3xl p-6 text-center flex flex-col items-center gap-4">
            <AlertCircle className="w-8 h-8 text-[#E50935]" />
            <h3 className="text-base font-bold text-white">Playback Error</h3>
            <p className="text-xs text-[#B8B4BC] leading-relaxed">{playbackError}</p>
            <div className="flex items-center gap-3 flex-wrap justify-center">
              <button
                type="button"
                onClick={() => {
                  setPlaybackError(null);
                  setIsPlaying(true);
                  setRetryToken(t => t + 1);
                }}
                className="min-h-[44px] px-5 py-2.5 rounded-xl bg-[#E50935] hover:bg-[#ff1b4b] text-white text-xs font-bold inline-flex items-center gap-1.5"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Retry</span>
              </button>
              {playback.backupTarget && (
                <button
                  type="button"
                  onClick={() => {
                    setPlaybackError(null);
                    setUsingBackup(prev => !prev);
                    setIsPlaying(true);
                  }}
                  className="min-h-[44px] px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold inline-flex items-center gap-1.5"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>{usingBackup ? 'Retry Primary' : `Try Backup (${playback.backupTarget.providerName})`}</span>
                </button>
              )}
              {activeVideoSrc && !effectiveSource.isGoogleDrive && !activeVideoSrc.startsWith('/api/stream/drive') && (
                <a
                  href={activeVideoSrc}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="cine-btn-primary min-h-[44px] px-5 py-2.5 rounded-xl text-white text-xs font-bold inline-flex items-center gap-1.5"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span>Open in New Tab</span>
                </a>
              )}
              <button
                type="button"
                onClick={handleClose}
                className="min-h-[44px] px-5 py-2.5 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-semibold"
              >
                Close Player
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Video Overlay Controls Container */}
      <div className={`absolute inset-0 z-20 flex flex-col justify-between p-4 sm:p-6 bg-gradient-to-t from-black/90 via-transparent to-black/80 transition-opacity duration-300 ${controlsVisible ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'}`}>

        {/* Top Bar */}
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 sm:gap-4 min-w-0">
            <button
              type="button"
              onClick={handleClose}
              aria-label="Back to details"
              className="min-h-[44px] px-4 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-white font-semibold text-xs flex items-center gap-2 backdrop-blur-md transition-colors border border-white/10 shrink-0"
            >
              <span>← Back</span>
            </button>
            <div className="min-w-0">
              <h2 className="text-sm sm:text-lg font-bold text-white tracking-wide flex items-center gap-2 truncate">
                <span className="truncate">{activeTitle}</span>
                {isTestPreview && (
                  <span className="px-2 py-0.5 rounded bg-amber-500/20 border border-amber-500/30 text-amber-300 font-mono text-[10px] shrink-0">
                    Admin Test Playback
                  </span>
                )}
              </h2>
              <p className="text-xs text-[#F04478] font-mono truncate">
                {movie.type === 'tv' && currentEpisode
                  ? `Season ${currentSeason?.seasonNumber || currentSeasonIdx + 1} · Episode ${currentEpisode.episodeNumber}`
                  : `${effectiveSource.providerName || 'Direct Stream'} · ${(effectiveSource.streamType || 'mp4').toUpperCase()} · ${quality || 'Standard'}`}
                {usingBackup ? ' · Backup' : ''}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            {playback.backupTarget && (
              <button
                type="button"
                onClick={() => {
                  setPlaybackError(null);
                  setFailoverNotice(null);
                  setUsingBackup(prev => !prev);
                }}
                title="Switch between Primary and Backup Link"
                className="hidden sm:inline-flex min-h-[44px] px-3 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-semibold backdrop-blur-md items-center gap-1.5"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>{usingBackup ? 'Primary' : 'Backup'}</span>
              </button>
            )}

            {/* Subtitles Button */}
            <div className="relative">
              <button
                type="button"
                onClick={() => { setShowSubtitlesMenu(!showSubtitlesMenu); setShowSettings(false); }}
                aria-label="Subtitles"
                className={`min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl backdrop-blur-md transition-colors ${activeSubtitleId !== 'off' ? 'bg-[#E50935] text-white' : 'bg-white/10 text-white hover:bg-white/20'}`}
              >
                <Subtitles className="w-5 h-5" />
              </button>

              {showSubtitlesMenu && (
                <div className="absolute right-0 mt-2 w-52 bg-[#141017]/95 backdrop-blur-xl border border-white/15 rounded-2xl p-3 shadow-2xl flex flex-col gap-1.5 z-30">
                  <div className="text-[10px] font-bold text-[#B8B4BC] uppercase tracking-wider px-2">Subtitles</div>
                  <button
                    type="button"
                    onClick={() => { setActiveSubtitleId('off'); setShowSubtitlesMenu(false); }}
                    className={`flex items-center justify-between px-3 py-2 rounded-xl text-xs font-medium transition-colors ${activeSubtitleId === 'off' ? 'bg-[#E50935] text-white' : 'text-[#B8B4BC] hover:bg-white/5'}`}
                  >
                    <span>Off</span>
                    {activeSubtitleId === 'off' && <Check className="w-3.5 h-3.5" />}
                  </button>
                  {effectiveSource.subtitles.length === 0 ? (
                    <div className="px-3 py-2 text-[11px] text-[#B8B4BC]/70">No subtitles configured</div>
                  ) : (
                    effectiveSource.subtitles.map(sub => (
                      <button
                        type="button"
                        key={sub.id}
                        onClick={() => { setActiveSubtitleId(sub.id); setShowSubtitlesMenu(false); }}
                        className={`flex items-center justify-between px-3 py-2 rounded-xl text-xs font-medium transition-colors ${activeSubtitleId === sub.id ? 'bg-[#E50935] text-white' : 'text-[#B8B4BC] hover:bg-white/5'}`}
                      >
                        <span className="truncate">{sub.label}</span>
                        {activeSubtitleId === sub.id && <Check className="w-3.5 h-3.5 shrink-0" />}
                      </button>
                    ))
                  )}
                </div>
              )}
            </div>

            {/* Settings Button */}
            <div className="relative">
              <button
                type="button"
                onClick={() => { setShowSettings(!showSettings); setShowSubtitlesMenu(false); }}
                aria-label="Player Settings"
                className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl bg-white/10 hover:bg-white/20 text-white backdrop-blur-md transition-colors"
              >
                <Settings className="w-5 h-5" />
              </button>

              {showSettings && (
                <div className="absolute right-0 mt-2 w-64 bg-[#141017]/95 backdrop-blur-xl border border-white/15 rounded-2xl p-4 shadow-2xl flex flex-col gap-3 z-30">
                  <div className="text-xs font-bold text-[#B8B4BC] uppercase tracking-wider">Playback Speed</div>
                  <div className="grid grid-cols-3 gap-1.5">
                    {[0.5, 0.75, 1, 1.25, 1.5, 2].map(speed => (
                      <button
                        type="button"
                        key={speed}
                        onClick={() => changeSpeed(speed)}
                        className={`py-1.5 rounded-xl text-xs font-medium transition-colors ${playbackSpeed === speed ? 'bg-[#E50935] text-white' : 'bg-white/5 text-[#B8B4BC] hover:bg-white/10'}`}
                      >
                        {speed}x
                      </button>
                    ))}
                  </div>

                  <div className="text-xs font-bold text-[#B8B4BC] uppercase tracking-wider pt-2">Video Quality</div>
                  <div className="grid grid-cols-2 gap-1.5">
                    {availableQualities.map(q => (
                      <button
                        type="button"
                        key={q}
                        onClick={() => { setQuality(q); setShowSettings(false); }}
                        className={`px-2.5 py-1.5 rounded-xl text-xs font-medium text-left transition-colors ${quality === q ? 'bg-[#E50935] text-white' : 'bg-white/5 text-[#B8B4BC] hover:bg-white/10'}`}
                      >
                        {q}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={handleClose}
              aria-label="Close player"
              className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl bg-white/10 hover:bg-[#E50935] text-white backdrop-blur-md transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Bottom Controls */}
        <div className="flex flex-col gap-3">
          {/* Interactive Progress Bar */}
          <div className="relative group/progress flex items-center">
            <input
              type="range"
              min={0}
              max={duration || 100}
              value={currentTime}
              onChange={handleSeek}
              className="w-full h-1.5 bg-white/20 rounded-lg appearance-none cursor-pointer accent-[#E50935] hover:h-2.5 transition-all"
            />
          </div>

          <div className="flex items-center justify-between text-white gap-2">
            <div className="flex items-center gap-3 sm:gap-4">
              <button type="button" onClick={togglePlay} aria-label={isPlaying ? 'Pause' : 'Play'} className="min-w-[36px] min-h-[36px] flex items-center justify-center hover:text-[#F04478] transition-colors">
                {isPlaying ? <Pause className="w-6 h-6" /> : <Play className="w-6 h-6 fill-white" />}
              </button>

              <button type="button" onClick={() => skipTime(-10)} aria-label="Rewind 10 seconds" className="hover:text-[#F04478] transition-colors hidden sm:block">
                <RotateCcw className="w-5 h-5" />
              </button>

              <button type="button" onClick={() => skipTime(10)} aria-label="Forward 10 seconds" className="hover:text-[#F04478] transition-colors hidden sm:block">
                <RotateCw className="w-5 h-5" />
              </button>

              {/* TV Episode Navigation */}
              {movie.type === 'tv' && movie.seasons && (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      if (currentEpisodeIdx > 0) setCurrentEpisodeIdx(prev => prev - 1);
                      else if (currentSeasonIdx > 0) {
                        setCurrentSeasonIdx(prev => prev - 1);
                        setCurrentEpisodeIdx(movie.seasons![currentSeasonIdx - 1].episodes.length - 1);
                      }
                    }}
                    title="Previous Episode"
                    className="p-2 rounded-lg bg-white/10 hover:bg-white/20 transition-colors"
                  >
                    <SkipBack className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const season = movie.seasons![currentSeasonIdx];
                      if (season && currentEpisodeIdx + 1 < season.episodes.length) {
                        setCurrentEpisodeIdx(prev => prev + 1);
                      } else if (movie.seasons![currentSeasonIdx + 1]) {
                        setCurrentSeasonIdx(prev => prev + 1);
                        setCurrentEpisodeIdx(0);
                      }
                    }}
                    title="Next Episode"
                    className="p-2 rounded-lg bg-white/10 hover:bg-white/20 transition-colors"
                  >
                    <SkipForward className="w-4 h-4" />
                  </button>
                </div>
              )}

              {/* Volume Slider */}
              <div className="flex items-center gap-2 group/vol">
                <button type="button" onClick={toggleMute} aria-label={isMuted ? 'Unmute' : 'Mute'} className="hover:text-[#F04478] transition-colors">
                  {isMuted || volume === 0 ? <VolumeX className="w-5 h-5" /> : <Volume2 className="w-5 h-5" />}
                </button>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={isMuted ? 0 : volume}
                  onChange={handleVolumeChange}
                  className="w-14 sm:w-24 h-1 bg-white/20 rounded-lg appearance-none cursor-pointer accent-[#E50935]"
                />
              </div>

              <span className="text-xs font-mono text-[#B8B4BC]">
                {formatTime(currentTime)} / {formatTime(duration)}
              </span>
            </div>

            <div className="flex items-center gap-3 text-xs font-medium text-[#B8B4BC]">
              <span className="hidden xs:inline-block sm:inline-block px-2 py-1 rounded bg-[#E50935]/20 border border-[#E50935]/35 text-white font-mono text-[10px]">
                {playbackSpeed}x · {quality || 'Default'}
              </span>
              <button type="button" onClick={toggleFullscreen} aria-label="Fullscreen" className="min-w-[36px] min-h-[36px] flex items-center justify-center hover:text-white transition-colors">
                <Maximize className="w-5 h-5" />
              </button>
            </div>
          </div>
        </div>

      </div>
    </div>
  );
};
