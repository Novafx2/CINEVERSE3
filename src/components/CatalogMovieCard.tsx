import React, { useEffect, useState } from 'react';
import { Download, Loader2, Play } from 'lucide-react';
import { MovieItem, StreamingConfig } from '../types/movie';
import { MovieCard } from './MovieCard';
import { auth } from '../lib/firebase';
import { useAuth } from '../context/AuthContext';
import { useMembership } from '../context/MembershipContext';
import { useTheme } from '../context/ThemeContext';
import { fetchAuthorizedStreamingConfigResult } from '../services/streamingService';
import { authorizeDownloadViaServer } from '../services/membershipService';
import { getMovieCanonicalPath, getWatchCanonicalPath } from '../data/seoKeywords';
import { isMovieUnreleased } from '../services/movieAvailabilityService';
import { NotifyMeButton } from './NotifyMeButton';

interface CatalogMovieCardProps {
  movie: MovieItem;
  onSelect: (movie: MovieItem) => void;
  onPlay: (movie: MovieItem) => void;
  onOpenMembership?: () => void;
}

const streamingConfigCache = new Map<string, StreamingConfig | null>();
const pendingConfigRequests = new Map<string, Promise<StreamingConfig | null>>();

async function loadCachedStreamingConfig(
  movie: Pick<MovieItem, 'id' | 'type' | 'genres' | 'accessTier'>,
  cacheKey: string
): Promise<StreamingConfig | null> {
  if (streamingConfigCache.has(cacheKey)) {
    return streamingConfigCache.get(cacheKey) ?? null;
  }
  const existing = pendingConfigRequests.get(cacheKey);
  if (existing) return existing;

  const req = fetchAuthorizedStreamingConfigResult(movie)
    .then(({ config }) => {
      streamingConfigCache.set(cacheKey, config);
      pendingConfigRequests.delete(cacheKey);
      return config;
    })
    .catch(() => {
      pendingConfigRequests.delete(cacheKey);
      return null;
    });

  pendingConfigRequests.set(cacheKey, req);
  return req;
}

function triggerBrowserDownload(
  downloadUrl: string,
  method: 'direct' | 'google_drive' | 'none',
  filename: string
) {
  if (!downloadUrl || typeof document === 'undefined') return;
  const link = document.createElement('a');
  link.href = downloadUrl;
  if (method === 'direct') {
    link.download = filename;
  }
  link.target = '_blank';
  link.rel = 'noopener noreferrer';
  link.style.display = 'none';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

/**
 * Movies Catalog Page card wrapper with free Watch Now streaming and
 * subscription-protected Download Now actions.
 */
export const CatalogMovieCard: React.FC<CatalogMovieCardProps> = React.memo(({
  movie,
  onSelect,
  onPlay
}) => {
  const { theme } = useTheme();
  const isLight = theme === 'light';
  const { user, isAdmin } = useAuth();
  const {
    membership,
    isUniversalPremium,
    openPremiumModal,
    refreshMembership
  } = useMembership();
  const cacheKey = movie.id;

  const [streamingConfig, setStreamingConfig] = useState<StreamingConfig | null>(
    () => streamingConfigCache.get(cacheKey) ?? null
  );
  const [isCheckingDownload, setIsCheckingDownload] = useState(false);
  const [downloadMessage, setDownloadMessage] = useState<{
    type: 'info' | 'error';
    text: string;
  } | null>(null);

  useEffect(() => {
    let mounted = true;
    setDownloadMessage(null);

    if (streamingConfigCache.has(cacheKey)) {
      setStreamingConfig(streamingConfigCache.get(cacheKey) ?? null);
      return () => {
        mounted = false;
      };
    }

    const mayHaveExternalConfig = Boolean(
      movie.hasStreamingSource ||
        movie.streamingMode ||
        movie.streamUrl ||
        movie.originalStreamUrl ||
        movie.externalFileId ||
        (movie.videoSources && movie.videoSources.length > 0)
    );

    if (!mayHaveExternalConfig) {
      setStreamingConfig(null);
      return () => {
        mounted = false;
      };
    }

    loadCachedStreamingConfig(movie, cacheKey).then((cfg) => {
      if (mounted) {
        setStreamingConfig(cfg);
      }
    });

    return () => {
      mounted = false;
    };
  }, [
    cacheKey,
    movie,
    movie.id,
    movie.hasStreamingSource,
    movie.streamingMode,
    movie.streamUrl,
    movie.originalStreamUrl,
    movie.externalFileId,
    movie.videoSources
  ]);

  const hasStream = Boolean(
    movie.hasStreamingSource ||
      movie.streamUrl ||
      (movie.videoSources && movie.videoSources.length > 0) ||
      (streamingConfig &&
        streamingConfig.enabled !== false &&
        (streamingConfig.streamUrl ||
          streamingConfig.originalStreamUrl ||
          streamingConfig.externalFileId ||
          (streamingConfig.qualities && streamingConfig.qualities.length > 0)))
  );

  const isUnreleased = isMovieUnreleased(movie, streamingConfig);
  const watchHref = !isUnreleased && hasStream ? getWatchCanonicalPath(movie) : getMovieCanonicalPath(movie);

  const handleWatchClick = (e: React.MouseEvent<HTMLAnchorElement>) => {
    if (!e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey && e.button === 0) {
      e.preventDefault();
      if (!isUnreleased && hasStream) {
        onPlay(movie);
      } else {
        onSelect(movie);
      }
    }
  };

  const handleDownloadButtonClick = async () => {
    if (isCheckingDownload) return;
    setDownloadMessage(null);

    const hasDownloadEntitlement =
      isAdmin || (Boolean(user) && isUniversalPremium && membership.hasDownloadAccess);
    if (!hasDownloadEntitlement || !auth.currentUser) {
      openPremiumModal({ reason: 'download' });
      return;
    }

    setIsCheckingDownload(true);
    try {
      const idToken = await auth.currentUser.getIdToken();
      const res = await authorizeDownloadViaServer({ movieId: movie.id }, idToken);
      if (!res.ok) {
        if (res.status === 401 || res.status === 403 || res.code === 'PREMIUM_REQUIRED') {
          void refreshMembership();
          openPremiumModal({ reason: 'download' });
        } else {
          setDownloadMessage({
            type: 'error',
            text: res.message || 'Download file is unavailable for this movie.'
          });
        }
        return;
      }

      if (res.supported && res.downloadUrl) {
        triggerBrowserDownload(res.downloadUrl, res.method, res.filename);
        setDownloadMessage({
          type: 'info',
          text:
            res.method === 'google_drive'
              ? 'Opening Google Drive download...'
              : 'Starting movie download...'
        });
      } else {
        setDownloadMessage({
          type: 'error',
          text: res.reason || 'Download file is unavailable for this movie.'
        });
      }
    } catch {
      setDownloadMessage({
        type: 'error',
        text: 'Unable to start download right now. Please try again.'
      });
    } finally {
      setIsCheckingDownload(false);
    }
  };

  const downloadBtnBaseClass =
    'w-full min-h-[36px] sm:min-h-[38px] px-2.5 sm:px-3 py-1.5 rounded-xl text-[11px] sm:text-xs font-bold flex items-center justify-center gap-1.5 transition-all active:scale-[0.98] whitespace-nowrap';

  const downloadBtnThemeClass = isLight
    ? 'bg-[#F4F1FC] hover:bg-[#EAE3FB] text-[#1E1B4B] border border-[#7C3AED]/25 hover:border-[#7C3AED]/60 shadow-sm'
    : 'bg-[#191B24] hover:bg-[#232633] text-white border border-white/15 hover:border-[#8B5CF6]/65';

  const watchBtnClass =
    'cine-btn-primary w-full min-h-[36px] sm:min-h-[38px] px-2.5 sm:px-3 py-1.5 rounded-xl text-[11px] sm:text-xs font-bold uppercase tracking-wider text-white flex items-center justify-center gap-1.5 whitespace-nowrap active:scale-[0.98]';

  return (
    <div
      data-testid={`catalog-movie-card-${movie.id}`}
      className={`cv-catalog-card-shell flex flex-col rounded-2xl p-2 transition-colors ${
        isLight
          ? 'bg-white border border-violet-200/80 hover:border-[#7C3AED]/45 shadow-[0_12px_28px_-14px_rgba(30,27,75,0.12)]'
          : 'bg-[#11121A] border border-white/[0.12] hover:border-[#8B5CF6]/50 shadow-[0_14px_30px_-14px_rgba(0,0,0,0.9)]'
      }`}
    >
      <MovieCard movie={movie} fluid onSelect={onSelect} onPlay={onPlay} />

      <div className="pt-2 flex flex-col gap-1.5">
        {isUnreleased ? (
          <NotifyMeButton
            movie={movie}
            size="compact"
            fullWidth
            showConfirmation
          />
        ) : (
          <>
            <a
              href={watchHref}
              onClick={handleWatchClick}
              aria-label={`Watch Now: ${movie.title}`}
              data-testid={`catalog-watch-now-${movie.id}`}
              className={watchBtnClass}
            >
              <Play className="w-3.5 h-3.5 fill-white shrink-0" />
              <span>Watch Now</span>
            </a>

            <button
              type="button"
              disabled={isCheckingDownload}
              onClick={() => void handleDownloadButtonClick()}
              aria-label={`Download Now: ${movie.title}`}
              title={`Download ${movie.title}`}
              data-testid={`catalog-download-now-${movie.id}`}
              className={`${downloadBtnBaseClass} ${downloadBtnThemeClass} ${
                isCheckingDownload ? 'cursor-wait opacity-75' : 'cursor-pointer'
              }`}
            >
              {isCheckingDownload ? (
                <Loader2 className={`w-3.5 h-3.5 animate-spin shrink-0 ${isLight ? 'text-[#6D28D9]' : 'text-[#A78BFA]'}`} />
              ) : (
                <Download className={`w-3.5 h-3.5 shrink-0 ${isLight ? 'text-[#6D28D9]' : 'text-[#A78BFA]'}`} />
              )}
              <span>{isCheckingDownload ? 'Checking...' : 'Download Now'}</span>
            </button>

            {downloadMessage && (
              <div
                role="status"
                data-testid={`catalog-download-msg-${movie.id}`}
                className={`rounded-lg px-2 py-1.5 text-[10.5px] leading-snug border flex items-start justify-between gap-1.5 ${
                  downloadMessage.type === 'info'
                    ? isLight
                      ? 'bg-emerald-50 border-emerald-300/80 text-emerald-900'
                      : 'bg-emerald-500/10 border-emerald-500/35 text-emerald-200'
                    : isLight
                      ? 'bg-amber-50 border-amber-300/80 text-amber-900'
                      : 'bg-amber-500/10 border-amber-500/35 text-amber-200'
                }`}
              >
                <span>{downloadMessage.text}</span>
                <button
                  type="button"
                  onClick={() => setDownloadMessage(null)}
                  aria-label="Dismiss download message"
                  className={`font-bold underline shrink-0 cursor-pointer ${
                    isLight ? 'text-[#6D28D9]' : 'text-[#A78BFA]'
                  }`}
                >
                  ×
                </button>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
});
