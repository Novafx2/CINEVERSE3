import { Episode, MovieItem, StreamingConfig } from '../types/movie';
import {
  BackupPlaybackTarget,
  resolvePlaybackTarget,
  ResolvedPlaybackTarget
} from '../services/streamingService';
import {
  classifyPlaybackLink,
  extractGoogleDriveInfo,
  isDisallowedHost
} from './videoLinkClassifier';

export type DownloadMethod = 'direct' | 'google_drive' | 'none';

export interface ResolvedDownloadTarget {
  supported: boolean;
  method: DownloadMethod;
  downloadUrl?: string;
  filename: string;
  providerName?: string;
  qualityLabel?: string;
  reason?: string;
}

const DIRECT_DOWNLOADABLE_TYPES = new Set(['mp4', 'webm', 'mov', 'm4v']);

function isSafeDownloadHttpUrl(rawUrl?: string): string | null {
  const trimmed = (rawUrl || '').trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return null;
    }
    if (isDisallowedHost(parsed.hostname)) {
      return null;
    }
    return parsed.toString();
  } catch {
    return null;
  }
}

function getFileExtensionFromUrl(url: string, streamType?: string): string {
  if (streamType === 'webm') return 'webm';
  if (streamType === 'mp4') return 'mp4';
  try {
    const pathname = new URL(url).pathname.toLowerCase();
    if (pathname.endsWith('.webm')) return 'webm';
    if (pathname.endsWith('.mov')) return 'mov';
    if (pathname.endsWith('.m4v')) return 'm4v';
    if (pathname.endsWith('.mkv')) return 'mkv';
    if (pathname.endsWith('.mp4')) return 'mp4';
  } catch {
    // Fall through to default mp4
  }
  return 'mp4';
}

export function buildDownloadFilename(
  movie: MovieItem,
  episode?: Episode | null,
  streamType?: string,
  url?: string
): string {
  const safeBase = (movie.title || 'cineverse-video')
    .replace(/[<>:"/\\|?*\x00-\x1F]+/g, '')
    .trim()
    .replace(/\s+/g, '-');

  const parts = [safeBase || 'cineverse-video'];
  if (movie.type === 'tv' && episode) {
    const epNum = String(episode.episodeNumber).padStart(2, '0');
    parts.push(`E${epNum}`);
  } else if (movie.releaseYear) {
    parts.push(String(movie.releaseYear));
  }

  const ext = url ? getFileExtensionFromUrl(url, streamType) : streamType === 'webm' ? 'webm' : 'mp4';
  return `${parts.join('-')}.${ext}`;
}

export function buildGoogleDriveDownloadUrl(fileId: string): string {
  const safeId = fileId.trim();
  return `https://drive.usercontent.google.com/download?id=${encodeURIComponent(safeId)}&export=download&confirm=t`;
}

function resolveCandidateFromTarget(
  target: Pick<
    ResolvedPlaybackTarget | BackupPlaybackTarget,
    'mode' | 'streamType' | 'isGoogleDrive' | 'externalFileId' | 'originalUrl' | 'streamUrl' | 'providerName'
  >,
  movie: MovieItem,
  episode?: Episode | null
): ResolvedDownloadTarget | null {
  // 1. Official Google Drive direct download URL (public file ID only; no API keys or secrets)
  if (target.isGoogleDrive) {
    const driveId =
      target.externalFileId ||
      extractGoogleDriveInfo(target.originalUrl || target.streamUrl || '').fileId;
    if (driveId && /^[a-zA-Z0-9_-]{10,128}$/.test(driveId)) {
      const downloadUrl = buildGoogleDriveDownloadUrl(driveId);
      return {
        supported: true,
        method: 'google_drive',
        downloadUrl,
        filename: buildDownloadFilename(movie, episode, 'mp4'),
        providerName: target.providerName || 'Google Drive'
      };
    }
  }

  // 2. Direct downloadable video file (MP4 / WebM / MOV / M4V)
  const candidateUrl = isSafeDownloadHttpUrl(target.streamUrl || target.originalUrl);
  if (candidateUrl && target.mode === 'direct') {
    const streamType = target.streamType || classifyPlaybackLink(candidateUrl).type;
    if (DIRECT_DOWNLOADABLE_TYPES.has(streamType)) {
      return {
        supported: true,
        method: 'direct',
        downloadUrl: candidateUrl,
        filename: buildDownloadFilename(movie, episode, streamType, candidateUrl),
        providerName: target.providerName || 'Direct File'
      };
    }
  }

  return null;
}

function parseQualityScore(label: string): number {
  const match = (label || '').match(/(\d{3,4})\s*p/i);
  if (match?.[1]) return Number.parseInt(match[1], 10);
  if (/4k|uhd/i.test(label || '')) return 2160;
  if (/fhd|full\s*hd/i.test(label || '')) return 1080;
  if (/hd/i.test(label || '')) return 720;
  return 0;
}

/**
 * Resolves a safe, real downloadable URL from the movie or episode configuration
 * already saved in the Admin Panel without modifying database records or media links.
 */
export function resolveDownloadTarget(
  movie: MovieItem,
  streamingConfig: StreamingConfig | null,
  seasonIdx = 0,
  episodeIdx = 0
): ResolvedDownloadTarget {
  const currentSeason =
    movie.type === 'tv' && movie.seasons ? movie.seasons[seasonIdx] : undefined;
  const currentEpisode =
    currentSeason && currentSeason.episodes?.[episodeIdx]
      ? currentSeason.episodes[episodeIdx]
      : null;

  const fallbackFilename = buildDownloadFilename(movie, currentEpisode, 'mp4');
  const mediaLabel = movie.type === 'tv' ? 'this episode' : 'this movie';

  const playback = resolvePlaybackTarget(
    movie,
    streamingConfig,
    currentSeason?.seasonNumber,
    currentEpisode?.episodeNumber
  );

  // Check primary configured qualities first (prefer highest-quality direct downloadable file)
  if (playback.qualities && playback.qualities.length > 0) {
    const rankedQualities = [...playback.qualities]
      .filter((q) => Boolean(q?.url))
      .sort((a, b) => parseQualityScore(b.label) - parseQualityScore(a.label));

    for (const q of rankedQualities) {
      const safeUrl = isSafeDownloadHttpUrl(q.url);
      if (!safeUrl) continue;
      const classified = classifyPlaybackLink(safeUrl);
      if (classified.providerKey === 'google_drive' && classified.externalFileId) {
        return {
          supported: true,
          method: 'google_drive',
          downloadUrl: buildGoogleDriveDownloadUrl(classified.externalFileId),
          filename: buildDownloadFilename(movie, currentEpisode, 'mp4'),
          providerName: 'Google Drive',
          qualityLabel: q.label
        };
      }
      if (classified.valid && classified.mode === 'direct' && DIRECT_DOWNLOADABLE_TYPES.has(classified.type)) {
        return {
          supported: true,
          method: 'direct',
          downloadUrl: safeUrl,
          filename: buildDownloadFilename(movie, currentEpisode, classified.type, safeUrl),
          providerName: classified.providerName || 'Direct File',
          qualityLabel: q.label
        };
      }
    }
  }

  // Check primary resolved source
  const primaryCandidate = resolveCandidateFromTarget(playback, movie, currentEpisode);
  if (primaryCandidate) {
    return primaryCandidate;
  }

  // Check configured backup source in case primary is an embed/adaptive stream and backup is downloadable
  if (playback.backupTarget) {
    const backupCandidate = resolveCandidateFromTarget(playback.backupTarget, movie, currentEpisode);
    if (backupCandidate) {
      return backupCandidate;
    }
  }

  // Determine clear, accurate reason why download is unavailable
  if (!playback.hasSource) {
    return {
      supported: false,
      method: 'none',
      filename: fallbackFilename,
      reason: `No downloadable media URL is configured for ${mediaLabel} yet.`
    };
  }

  if (playback.streamType === 'hls' || playback.streamType === 'dash') {
    return {
      supported: false,
      method: 'none',
      filename: fallbackFilename,
      providerName: playback.providerName,
      reason: `Direct download isn't available for adaptive streaming (${playback.streamType.toUpperCase()}) sources.`
    };
  }

  if (playback.mode === 'terabox_share') {
    return {
      supported: false,
      method: 'none',
      filename: fallbackFilename,
      providerName: playback.providerName || 'TeraBox',
      reason: `Direct download isn't supported from TeraBox share links. Use the TeraBox link in the player to access it on TeraBox.`
    };
  }

  if (playback.mode === 'external_share') {
    const hostLabel = playback.providerName || 'the external host';
    return {
      supported: false,
      method: 'none',
      filename: fallbackFilename,
      providerName: hostLabel,
      reason: `Direct download isn't supported from ${hostLabel} share pages.`
    };
  }

  if (playback.mode === 'embed') {
    const hostLabel = playback.providerName || 'this provider';
    return {
      supported: false,
      method: 'none',
      filename: fallbackFilename,
      providerName: hostLabel,
      reason: `Direct download isn't supported for embedded streams from ${hostLabel}.`
    };
  }

  return {
    supported: false,
    method: 'none',
    filename: fallbackFilename,
    reason: `Downloading is not supported for the media URL configured for ${mediaLabel}.`
  };
}
