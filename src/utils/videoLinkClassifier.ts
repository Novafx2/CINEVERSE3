export type ClassifierStreamType =
  | 'mp4'
  | 'webm'
  | 'hls'
  | 'dash'
  | 'embed'
  | 'terabox_share'
  | 'external_share'
  | 'unsupported';

export type ClassifierPlaybackMode =
  | 'direct'
  | 'embed'
  | 'terabox_share'
  | 'external_share'
  | 'unsupported';

export interface PlaybackLinkClassification {
  valid: boolean;
  mode: ClassifierPlaybackMode;
  type: ClassifierStreamType;
  normalizedUrl?: string;
  playbackProxyUrl?: string;
  externalFileId?: string;
  providerKey?: 'google_drive' | 'filehost' | string;
  embedUrl?: string;
  providerName: string;
  isTeraBox: boolean;
  playableInApp: boolean;
  requiresOriginalPlatform: boolean;
  needsServerProbe?: boolean;
  note?: string;
  error?: string;
}

const TERABOX_DOMAINS = [
  'terabox.com',
  '1024terabox.com',
  'teraboxapp.com',
  'teraboxlink.com',
  'teraboxurl.com',
  'nephobox.com',
  'freeterabox.com',
  '4funbox.com',
  'mirrobox.com',
  'momerybox.com',
  'tibibox.com',
  'teraboxshare.com',
  'terasharelink.com',
  'dubox.com'
];

const EXTERNAL_SHARE_PROVIDERS: Array<{ domains: string[]; label: string; providerKey: string }> = [
  { domains: ['mega.nz', 'mega.co.nz'], label: 'MEGA', providerKey: 'mega' },
  { domains: ['pcloud.link', 'pcloud.com', 'pc.cd'], label: 'pCloud', providerKey: 'pcloud' },
  { domains: ['mediafire.com'], label: 'MediaFire', providerKey: 'mediafire' },
  { domains: ['1fichier.com'], label: '1fichier', providerKey: '1fichier' },
  { domains: ['pixeldrain.com'], label: 'Pixeldrain', providerKey: 'pixeldrain' },
  { domains: ['gofile.io'], label: 'Gofile', providerKey: 'gofile' },
  { domains: ['krakenfiles.com'], label: 'Krakenfiles', providerKey: 'krakenfiles' },
  { domains: ['dropbox.com', 'dropboxusercontent.com'], label: 'Dropbox', providerKey: 'dropbox' }
];

const NON_VIDEO_EXTENSIONS = [
  '.html',
  '.htm',
  '.php',
  '.asp',
  '.aspx',
  '.jsp',
  '.pdf',
  '.zip',
  '.rar',
  '.7z',
  '.tar',
  '.gz',
  '.exe',
  '.msi',
  '.dmg',
  '.apk',
  '.iso',
  '.jpg',
  '.jpeg',
  '.png',
  '.gif',
  '.webp',
  '.svg',
  '.ico',
  '.txt',
  '.srt',
  '.vtt',
  '.json',
  '.css',
  '.js',
  '.doc',
  '.docx'
];

function safeDecode(value: string): string {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

export function isTeraBoxHostname(hostname: string): boolean {
  const lower = hostname.toLowerCase();
  return TERABOX_DOMAINS.some(domain => lower === domain || lower.endsWith(`.${domain}`));
}

export interface GoogleDriveLinkInfo {
  isGoogleDrive: boolean;
  isFolder: boolean;
  fileId: string | null;
  canonicalUrl?: string;
}

/**
 * Parses standard Google Drive file URLs:
 * - https://drive.google.com/file/d/FILE_ID/view?usp=sharing
 * - https://drive.google.com/file/d/FILE_ID/preview
 * - https://drive.google.com/u/0/file/d/FILE_ID/view
 * - https://drive.google.com/open?id=FILE_ID
 * - https://drive.google.com/uc?id=FILE_ID
 * - https://drive.usercontent.google.com/download?id=FILE_ID&export=download
 * Also gracefully upgrades legacy saved /api/stream/drive?id=FILE_ID proxy paths.
 */
export function extractGoogleDriveInfo(rawUrl: string): GoogleDriveLinkInfo {
  const trimmed = (rawUrl || '').trim();
  if (!trimmed) {
    return { isGoogleDrive: false, isFolder: false, fileId: null };
  }

  // Handle legacy saved relative proxy path /api/stream/drive?id=FILE_ID
  if (trimmed.startsWith('/api/stream/drive')) {
    try {
      const dummy = new URL(trimmed, 'https://cineverse.local');
      const idParam = (dummy.searchParams.get('id') || '').trim();
      if (/^[a-zA-Z0-9_-]{10,128}$/.test(idParam)) {
        return {
          isGoogleDrive: true,
          isFolder: false,
          fileId: idParam,
          canonicalUrl: `https://drive.google.com/file/d/${idParam}/view`
        };
      }
    } catch {
      return { isGoogleDrive: false, isFolder: false, fileId: null };
    }
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { isGoogleDrive: false, isFolder: false, fileId: null };
  }

  const host = parsed.hostname.toLowerCase();
  const path = parsed.pathname;

  // Handle full origin URLs pointing to /api/stream/drive?id=FILE_ID
  if (path === '/api/stream/drive') {
    const idParam = (parsed.searchParams.get('id') || '').trim();
    if (/^[a-zA-Z0-9_-]{10,128}$/.test(idParam)) {
      return {
        isGoogleDrive: true,
        isFolder: false,
        fileId: idParam,
        canonicalUrl: `https://drive.google.com/file/d/${idParam}/view`
      };
    }
  }

  const isDriveHost =
    host === 'drive.google.com' ||
    host === 'docs.google.com' ||
    host === 'drive.usercontent.google.com';

  if (!isDriveHost) {
    return { isGoogleDrive: false, isFolder: false, fileId: null };
  }

  if (/\/folders\//i.test(path)) {
    return { isGoogleDrive: true, isFolder: true, fileId: null };
  }

  // /file/d/<FILE_ID>/..., /u/0/file/d/<FILE_ID>/..., /a/domain/file/d/<FILE_ID>/..., or /file/u/0/d/<FILE_ID>/...
  const filePathMatch = path.match(/\/file\/(?:u\/\d+\/)?d\/([a-zA-Z0-9_-]{10,128})(?:\/|$)/);
  if (filePathMatch?.[1]) {
    return {
      isGoogleDrive: true,
      isFolder: false,
      fileId: filePathMatch[1],
      canonicalUrl: parsed.toString()
    };
  }

  // /open?id=<FILE_ID>, /uc?id=<FILE_ID>, /uc?export=download&id=<FILE_ID>, /download?id=<FILE_ID>
  const idParam = (parsed.searchParams.get('id') || '').trim();
  if (/^[a-zA-Z0-9_-]{10,128}$/.test(idParam)) {
    return {
      isGoogleDrive: true,
      isFolder: false,
      fileId: idParam,
      canonicalUrl: parsed.toString()
    };
  }

  return { isGoogleDrive: true, isFolder: false, fileId: null };
}

export interface FileHostLinkInfo {
  isFileHost: boolean;
  isNonVideoPath: boolean;
  code: string | null;
  canonicalUrl?: string;
  embedUrl?: string;
}

/**
 * Parses official FileHost.net video URLs documented at https://filehost.net/api-docs:
 * - Watch URL: https://filehost.net/v/{code}
 * - Embed URL: https://filehost.net/e/{code}
 * Preserves authorized query parameters (e.g. signed-link params exp/sig, c_poster, c1_file, subtitle_json, autoplay).
 * Explicitly rejects non-video download/folder routes (/d/, /f/, /fd/).
 */
export function extractFileHostInfo(rawUrl: string): FileHostLinkInfo {
  const trimmed = (rawUrl || '').trim();
  if (!trimmed) {
    return { isFileHost: false, isNonVideoPath: false, code: null };
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { isFileHost: false, isNonVideoPath: false, code: null };
  }

  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    return { isFileHost: false, isNonVideoPath: false, code: null };
  }

  const host = parsed.hostname.toLowerCase();
  const isFileHostDomain = host === 'filehost.net' || host === 'www.filehost.net';
  if (!isFileHostDomain) {
    return { isFileHost: false, isNonVideoPath: false, code: null };
  }

  const path = parsed.pathname;

  // Non-video FileHost paths documented in robots.txt & API docs (/d/ download file, /f/ and /fd/ shared folders/files)
  if (/^\/(?:d|f|fd)(?:\/|$)/i.test(path)) {
    return { isFileHost: true, isNonVideoPath: true, code: null };
  }

  // Official video routes: /v/{code} or /e/{code}
  const match = path.match(/^\/(?:v|e)\/([a-zA-Z0-9_-]{3,64})(?:\/|$)/i);
  if (match?.[1]) {
    const code = match[1];
    const embed = new URL(`https://filehost.net/e/${encodeURIComponent(code)}`);
    parsed.searchParams.forEach((value, key) => {
      embed.searchParams.append(key, value);
    });
    return {
      isFileHost: true,
      isNonVideoPath: false,
      code,
      canonicalUrl: trimmed,
      embedUrl: embed.toString()
    };
  }

  return { isFileHost: true, isNonVideoPath: false, code: null };
}

export function isDisallowedHost(hostname: string): boolean {
  const lower = hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (
    lower === 'localhost' ||
    lower === '0.0.0.0' ||
    lower === '::1' ||
    lower === '::' ||
    lower.endsWith('.local') ||
    lower.endsWith('.internal') ||
    lower.endsWith('.localhost')
  ) {
    return true;
  }

  // IPv4 literals
  const ipv4Match = lower.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (ipv4Match) {
    const [, a, b] = ipv4Match.map(Number);
    if (
      a === 0 ||
      a === 10 ||
      a === 127 ||
      (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168) ||
      (a === 100 && b >= 64 && b <= 127)
    ) {
      return true;
    }
  }

  // IPv6 ULA / link-local
  if (/^(fc|fd|fe8|fe9|fea|feb)/i.test(lower)) {
    return true;
  }

  return false;
}

function formatHostDisplayName(hostname: string): string {
  const clean = hostname.replace(/^www\./i, '');
  const root = clean.split('.')[0] || clean;
  if (!root) return 'External Platform';
  return root.charAt(0).toUpperCase() + root.slice(1);
}

function detectDirectStreamFromUrl(parsed: URL): {
  type: 'hls' | 'dash' | 'mp4' | 'webm';
  providerName: string;
} | null {
  const rawPath = parsed.pathname.toLowerCase();
  const decodedPath = safeDecode(parsed.pathname).toLowerCase();
  const host = parsed.hostname.toLowerCase();
  const formatParam = (parsed.searchParams.get('format') || parsed.searchParams.get('type') || '').toLowerCase();
  const mediaParamCandidates = [
    parsed.searchParams.get('file') || '',
    parsed.searchParams.get('src') || '',
    parsed.searchParams.get('url') || '',
    parsed.searchParams.get('stream') || '',
    parsed.searchParams.get('video') || '',
    parsed.searchParams.get('playlist') || ''
  ]
    .map(v => safeDecode(v).toLowerCase())
    .filter(Boolean);

  // Check HLS (.m3u8)
  if (
    /\.m3u8($|[?#&/;])/i.test(rawPath) ||
    /\.m3u8($|[?#&/;])/i.test(decodedPath) ||
    mediaParamCandidates.some(v => /\.m3u8($|[?#&/;])/i.test(v)) ||
    formatParam === 'hls' ||
    formatParam === 'm3u8' ||
    (host.includes('stream.mux.com') && !rawPath.endsWith('.mp4')) ||
    (host.includes('cloudflarestream.com') && rawPath.includes('/manifest/video.m3u8'))
  ) {
    return {
      type: 'hls',
      providerName: host.includes('mux.com')
        ? 'Mux HLS'
        : host.includes('cloudflarestream.com')
          ? 'Cloudflare Stream'
          : 'HLS Stream'
    };
  }

  // Check DASH (.mpd)
  if (
    /\.mpd($|[?#&/;])/i.test(rawPath) ||
    /\.mpd($|[?#&/;])/i.test(decodedPath) ||
    mediaParamCandidates.some(v => /\.mpd($|[?#&/;])/i.test(v)) ||
    formatParam === 'dash' ||
    formatParam === 'mpd'
  ) {
    return {
      type: 'dash',
      providerName: 'MPEG-DASH Stream'
    };
  }

  // Dropbox special case: direct media only with raw=1 or dl=1
  if (host.endsWith('dropbox.com')) {
    const hasRaw = parsed.searchParams.get('raw') === '1' || parsed.searchParams.get('dl') === '1';
    if (!hasRaw) return null;
  }

  // Check WebM
  if (
    /\.webm($|[?#&/;])/i.test(rawPath) ||
    /\.webm($|[?#&/;])/i.test(decodedPath) ||
    mediaParamCandidates.some(v => /\.webm($|[?#&/;])/i.test(v))
  ) {
    return { type: 'webm', providerName: 'Direct WebM' };
  }

  // Check MP4 / M4V / MOV
  if (
    /\.(mp4|m4v|mov)($|[?#&/;])/i.test(rawPath) ||
    /\.(mp4|m4v|mov)($|[?#&/;])/i.test(decodedPath) ||
    mediaParamCandidates.some(v => /\.(mp4|m4v|mov)($|[?#&/;])/i.test(v))
  ) {
    return { type: 'mp4', providerName: 'Direct Video' };
  }

  return null;
}

function detectOfficialEmbedUrl(parsed: URL): { embedUrl: string; providerName: string } | null {
  const host = parsed.hostname.toLowerCase();
  const path = parsed.pathname;

  // YouTube
  if (
    host === 'youtube.com' ||
    host === 'www.youtube.com' ||
    host === 'm.youtube.com' ||
    host === 'youtube-nocookie.com' ||
    host === 'www.youtube-nocookie.com' ||
    host === 'youtu.be'
  ) {
    let videoId = '';
    if (host === 'youtu.be') {
      videoId = path.replace(/^\/+/, '').split('/')[0] || '';
    } else if (path.startsWith('/embed/')) {
      videoId = path.split('/embed/')[1]?.split('/')[0] || '';
    } else if (path.startsWith('/shorts/')) {
      videoId = path.split('/shorts/')[1]?.split('/')[0] || '';
    } else if (path.startsWith('/live/')) {
      videoId = path.split('/live/')[1]?.split('/')[0] || '';
    } else {
      videoId = parsed.searchParams.get('v') || '';
    }
    if (/^[a-zA-Z0-9_-]{6,20}$/.test(videoId)) {
      return {
        embedUrl: `https://www.youtube-nocookie.com/embed/${videoId}?autoplay=1&rel=0&modestbranding=1`,
        providerName: 'YouTube'
      };
    }
    return null;
  }

  // Vimeo
  if (host === 'vimeo.com' || host === 'www.vimeo.com' || host === 'player.vimeo.com') {
    const match =
      host === 'player.vimeo.com'
        ? path.match(/^\/video\/(\d{4,15})/)
        : path.match(/^\/(?:channels\/[^/]+\/|groups\/[^/]+\/videos\/|)(\d{4,15})/);
    if (match?.[1]) {
      return {
        embedUrl: `https://player.vimeo.com/video/${match[1]}?autoplay=1`,
        providerName: 'Vimeo'
      };
    }
    return null;
  }

  // Dailymotion
  if (
    host === 'dailymotion.com' ||
    host === 'www.dailymotion.com' ||
    host === 'dai.ly' ||
    host === 'geo.dailymotion.com'
  ) {
    let id = '';
    if (host === 'dai.ly') {
      id = path.replace(/^\/+/, '').split('/')[0] || '';
    } else if (host === 'geo.dailymotion.com') {
      id = parsed.searchParams.get('video') || '';
    } else {
      const m = path.match(/^\/(?:embed\/)?video\/([a-zA-Z0-9]+)/);
      id = m?.[1] || '';
    }
    if (/^[a-zA-Z0-9]{4,20}$/.test(id)) {
      return {
        embedUrl: `https://www.dailymotion.com/embed/video/${id}?autoplay=1`,
        providerName: 'Dailymotion'
      };
    }
    return null;
  }


  // Internet Archive
  if (host === 'archive.org' || host === 'www.archive.org') {
    const m = path.match(/^\/(?:details|embed)\/([a-zA-Z0-9._-]+)/);
    if (m?.[1]) {
      return {
        embedUrl: `https://archive.org/embed/${m[1]}`,
        providerName: 'Internet Archive'
      };
    }
    return null;
  }

  // Streamable
  if (host === 'streamable.com' || host === 'www.streamable.com') {
    const m = path.match(/^\/(?:e\/)?([a-zA-Z0-9]{4,16})$/);
    if (m?.[1]) {
      return {
        embedUrl: `https://streamable.com/e/${m[1]}`,
        providerName: 'Streamable'
      };
    }
    return null;
  }

  // Bunny Stream / Cloudflare Stream official iframe embeds
  if (host === 'iframe.mediadelivery.net' && path.startsWith('/embed/')) {
    return { embedUrl: parsed.toString(), providerName: 'Bunny Stream' };
  }
  if (
    (host.endsWith('cloudflarestream.com') || host === 'iframe.videodelivery.net') &&
    (path.includes('/iframe') || host === 'iframe.videodelivery.net')
  ) {
    return { embedUrl: parsed.toString(), providerName: 'Cloudflare Stream' };
  }

  // OK.ru video embed
  if (host === 'ok.ru' || host === 'www.ok.ru') {
    const m = path.match(/^\/(?:video|videoembed)\/(\d{6,20})/);
    if (m?.[1]) {
      return {
        embedUrl: `https://ok.ru/videoembed/${m[1]}`,
        providerName: 'OK.ru Video'
      };
    }
  }

  return null;
}

/**
 * Classifies any pasted video or share URL cleanly into:
 * - 'direct' (mp4, webm, hls .m3u8, dash .mpd) -> plays inside CINEVERSE VideoPlayerModal
 * - 'embed' (official YouTube, Vimeo, Dailymotion, Google Drive file, Internet Archive, Streamable, Bunny/Cloudflare iframe) -> plays safely in responsive iframe inside VideoPlayerModal
 * - 'terabox_share' (TeraBox / 1024terabox share pages) -> opens cleanly on TeraBox via "Open on Original Platform" without scraping or faking a video player
 * - 'external_share' (other file-share or unrecognized web watch pages) -> opens safely on the original platform unless server probe confirms a direct media Content-Type
 * - 'unsupported' (invalid syntax, unsafe protocol, localhost/private IP, non-video files like .pdf/.zip/.html/.jpg, or bare domain roots)
 */
export function classifyPlaybackLink(rawUrl: string): PlaybackLinkClassification {
  const trimmed = (rawUrl || '').trim();
  if (!trimmed) {
    return {
      valid: false,
      mode: 'unsupported',
      type: 'unsupported',
      providerName: 'None',
      isTeraBox: false,
      playableInApp: false,
      requiresOriginalPlatform: false,
      error: 'Please enter a video or streaming link.'
    };
  }

  // Legacy relative Google Drive proxy paths (/api/stream/drive?id=...) -> upgrade to official preview embed
  const earlyDrive = extractGoogleDriveInfo(trimmed);
  if (earlyDrive.isGoogleDrive && earlyDrive.fileId && trimmed.startsWith('/api/stream/drive')) {
    return {
      valid: true,
      mode: 'embed',
      type: 'embed',
      normalizedUrl: earlyDrive.canonicalUrl || `https://drive.google.com/file/d/${earlyDrive.fileId}/view`,
      embedUrl: `https://drive.google.com/file/d/${earlyDrive.fileId}/preview`,
      externalFileId: earlyDrive.fileId,
      providerKey: 'google_drive',
      providerName: 'Google Drive',
      isTeraBox: false,
      playableInApp: true,
      requiresOriginalPlatform: false,
      note: 'Google Drive file detected — plays inside CINEVERSE embedded player via official preview.'
    };
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return {
      valid: false,
      mode: 'unsupported',
      type: 'unsupported',
      providerName: 'Invalid URL',
      isTeraBox: false,
      playableInApp: false,
      requiresOriginalPlatform: false,
      error: 'Invalid URL format. Please enter a full https:// or http:// link.'
    };
  }

  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    return {
      valid: false,
      mode: 'unsupported',
      type: 'unsupported',
      providerName: 'Unsupported Protocol',
      isTeraBox: false,
      playableInApp: false,
      requiresOriginalPlatform: false,
      error: `Unsupported protocol "${parsed.protocol}". Only https:// and http:// URLs are allowed.`
    };
  }

  if (isDisallowedHost(parsed.hostname)) {
    return {
      valid: false,
      mode: 'unsupported',
      type: 'unsupported',
      providerName: parsed.hostname,
      isTeraBox: false,
      playableInApp: false,
      requiresOriginalPlatform: false,
      error: 'Localhost and private network URLs cannot be used for public streaming.'
    };
  }

  // Preserve exact trimmed URL so signed tokens / query strings saved in Admin Panel pass verbatim
  const normalizedUrl = trimmed;
  const host = parsed.hostname.toLowerCase();
  const isTeraBox = isTeraBoxHostname(host);
  const decodedPathLower = safeDecode(parsed.pathname).toLowerCase();

  // Google Drive sharing link detection -> construct official preview embed URL before any extension/direct rejection
  const driveInfo = extractGoogleDriveInfo(normalizedUrl);
  if (driveInfo.isGoogleDrive) {
    if (driveInfo.isFolder) {
      return {
        valid: false,
        mode: 'unsupported',
        type: 'unsupported',
        normalizedUrl,
        providerKey: 'google_drive',
        providerName: 'Google Drive Folder',
        isTeraBox: false,
        playableInApp: false,
        requiresOriginalPlatform: false,
        error: 'Google Drive folder links cannot be embedded as a video. Paste an individual Google Drive file link.'
      };
    }

    if (!driveInfo.fileId) {
      return {
        valid: false,
        mode: 'unsupported',
        type: 'unsupported',
        normalizedUrl,
        providerKey: 'google_drive',
        providerName: 'Google Drive',
        isTeraBox: false,
        playableInApp: false,
        requiresOriginalPlatform: false,
        error:
          'Could not extract a Google Drive file ID from this link. Paste a link like https://drive.google.com/file/d/FILE_ID/view or https://drive.google.com/open?id=FILE_ID.'
      };
    }

    return {
      valid: true,
      mode: 'embed',
      type: 'embed',
      normalizedUrl,
      embedUrl: `https://drive.google.com/file/d/${driveInfo.fileId}/preview`,
      externalFileId: driveInfo.fileId,
      providerKey: 'google_drive',
      providerName: 'Google Drive',
      isTeraBox: false,
      playableInApp: true,
      requiresOriginalPlatform: false,
      note: 'Google Drive file detected — plays inside CINEVERSE embedded player via official preview.'
    };
  }

  // FileHost.net official video embed detection (/v/CODE or /e/CODE -> https://filehost.net/e/CODE)
  const fileHostInfo = extractFileHostInfo(normalizedUrl);
  if (fileHostInfo.isFileHost) {
    if (fileHostInfo.isNonVideoPath) {
      return {
        valid: false,
        mode: 'unsupported',
        type: 'unsupported',
        normalizedUrl,
        providerKey: 'filehost',
        providerName: 'FileHost',
        isTeraBox: false,
        playableInApp: false,
        requiresOriginalPlatform: false,
        error:
          'FileHost file download and folder links (/d/, /f/, /fd/) cannot be embedded as a video player. Paste a FileHost video link such as https://filehost.net/v/VIDEO_CODE or https://filehost.net/e/VIDEO_CODE.'
      };
    }

    if (!fileHostInfo.code || !fileHostInfo.embedUrl) {
      return {
        valid: false,
        mode: 'unsupported',
        type: 'unsupported',
        normalizedUrl,
        providerKey: 'filehost',
        providerName: 'FileHost',
        isTeraBox: false,
        playableInApp: false,
        requiresOriginalPlatform: false,
        error:
          'Could not extract a FileHost video code from this link. Paste a video link like https://filehost.net/v/VIDEO_CODE or https://filehost.net/e/VIDEO_CODE.'
      };
    }

    return {
      valid: true,
      mode: 'embed',
      type: 'embed',
      normalizedUrl,
      embedUrl: fileHostInfo.embedUrl,
      providerKey: 'filehost',
      providerName: 'FileHost',
      isTeraBox: false,
      playableInApp: true,
      requiresOriginalPlatform: false,
      note: 'FileHost video detected — plays inside CINEVERSE embedded player via official /e/ embed. Click Check Link to verify availability and framing headers.'
    };
  }

  // 1. Direct media stream detection (.m3u8, .mpd, .webm, .mp4, .mov, .m4v)
  const directMatch = detectDirectStreamFromUrl(parsed);
  if (directMatch) {
    return {
      valid: true,
      mode: 'direct',
      type: directMatch.type,
      normalizedUrl,
      providerName: isTeraBox ? 'TeraBox Direct Stream' : directMatch.providerName,
      isTeraBox,
      playableInApp: true,
      requiresOriginalPlatform: false,
      note:
        directMatch.type === 'hls'
          ? 'HLS (.m3u8) adaptive stream — plays directly inside CINEVERSE player.'
          : directMatch.type === 'dash'
            ? 'MPEG-DASH (.mpd) adaptive stream — plays inside CINEVERSE player.'
            : `Direct ${directMatch.type.toUpperCase()} media URL — plays directly inside CINEVERSE player.`
    };
  }

  // 2. Reject obviously non-video file extensions (.pdf, .zip, .html, .jpg, etc.)
  if (NON_VIDEO_EXTENSIONS.some(ext => decodedPathLower.endsWith(ext))) {
    return {
      valid: false,
      mode: 'unsupported',
      type: 'unsupported',
      normalizedUrl,
      providerName: formatHostDisplayName(host),
      isTeraBox,
      playableInApp: false,
      requiresOriginalPlatform: false,
      error: 'This URL points to a webpage or non-video document and cannot be played as a video.'
    };
  }

  // 3. TeraBox sharing link detection (never assume a share link is a direct stream)
  if (isTeraBox) {
    const hasSharePath =
      parsed.pathname.length > 1 ||
      Boolean(parsed.searchParams.get('surl')) ||
      Boolean(parsed.searchParams.get('shareid'));

    if (!hasSharePath) {
      return {
        valid: false,
        mode: 'unsupported',
        type: 'unsupported',
        normalizedUrl,
        providerName: 'TeraBox',
        isTeraBox: true,
        playableInApp: false,
        requiresOriginalPlatform: false,
        error: 'Incomplete TeraBox link. Paste a complete share URL such as https://1024terabox.com/s/...'
      };
    }

    return {
      valid: true,
      mode: 'terabox_share',
      type: 'terabox_share',
      normalizedUrl,
      providerKey: 'terabox',
      providerName: 'TeraBox',
      isTeraBox: true,
      playableInApp: false,
      requiresOriginalPlatform: true,
      note: 'TeraBox share link detected — viewers will get a clean "Open in TeraBox" action rather than a fake player.'
    };
  }

  // 4. Official embed providers (YouTube, Vimeo, Dailymotion, Google Drive file, Internet Archive, Streamable, Bunny/Cloudflare iframe)
  const embedMatch = detectOfficialEmbedUrl(parsed);
  if (embedMatch) {
    return {
      valid: true,
      mode: 'embed',
      type: 'embed',
      normalizedUrl,
      embedUrl: embedMatch.embedUrl,
      providerName: embedMatch.providerName,
      isTeraBox: false,
      playableInApp: true,
      requiresOriginalPlatform: false,
      note: `${embedMatch.providerName} official embed detected — plays inside CINEVERSE embedded player.`
    };
  }

  // 5. Known external share portals (MEGA, pCloud, MediaFire, Dropbox share pages, etc.)
  for (const portal of EXTERNAL_SHARE_PROVIDERS) {
    if (portal.domains.some(d => host === d || host.endsWith(`.${d}`))) {
      return {
        valid: true,
        mode: 'external_share',
        type: 'external_share',
        normalizedUrl,
        providerKey: portal.providerKey,
        providerName: portal.label,
        isTeraBox: false,
        playableInApp: false,
        requiresOriginalPlatform: true,
        note:
          portal.providerKey === 'dropbox'
            ? 'Dropbox share link detected — saved as-is and verified for direct in-player streaming at playback time.'
            : portal.providerKey === 'pcloud'
              ? 'pCloud share link detected — saved as-is and resolved via pCloud’s official public link API at playback time.'
              : portal.providerKey === 'mega'
                ? 'MEGA share link detected — MEGA uses end-to-end encryption, so viewers receive an "Open on MEGA" button.'
                : `${portal.label} share page detected — viewers will see an "Open on ${portal.label}" button.`
      };
    }
  }

  // 6. Bare root homepage URL with no media path or video query -> unsupported
  const hasQueryMediaHint = Boolean(
    parsed.searchParams.get('v') ||
      parsed.searchParams.get('id') ||
      parsed.searchParams.get('stream') ||
      parsed.searchParams.get('video')
  );
  if ((parsed.pathname === '/' || parsed.pathname === '') && !hasQueryMediaHint) {
    return {
      valid: false,
      mode: 'unsupported',
      type: 'unsupported',
      normalizedUrl,
      providerName: formatHostDisplayName(host),
      isTeraBox: false,
      playableInApp: false,
      requiresOriginalPlatform: false,
      error: 'This URL points to a website homepage rather than a playable video stream or share link.'
    };
  }

  // 7. Unknown path without recognized media extension or embed host:
  // Safer than pretending it's an MP4 — route to external platform unless server probe detects a direct video/stream MIME type.
  const providerDisplay = formatHostDisplayName(host);
  return {
    valid: true,
    mode: 'external_share',
    type: 'external_share',
    normalizedUrl,
    providerName: providerDisplay,
    isTeraBox: false,
    playableInApp: false,
    requiresOriginalPlatform: true,
    needsServerProbe: true,
    note: `Unrecognized stream format on ${providerDisplay} — opens on original platform unless link validation confirms a direct MP4/WebM/HLS/DASH stream.`
  };
}

/**
 * Refines a URL classification using verified HTTP response headers from a server probe
 * (used safely for extensionless CDN URLs, or to detect expired 404/HTML error pages).
 */
export function refineClassificationWithHeaders(
  base: PlaybackLinkClassification,
  httpStatus: number | null,
  contentType: string
): PlaybackLinkClassification {
  const ct = (contentType || '').toLowerCase().split(';')[0].trim();

  if (httpStatus !== null && (httpStatus === 404 || httpStatus === 410)) {
    return {
      ...base,
      valid: false,
      mode: 'unsupported',
      type: 'unsupported',
      playableInApp: false,
      error: `Link returned HTTP ${httpStatus} (expired or removed).`
    };
  }

  // Never override TeraBox share pages, Google Drive custom-inspected links, or official embeds with generic HTML warnings
  if (base.mode === 'terabox_share' || base.mode === 'embed' || base.providerKey === 'google_drive') {
    return base;
  }

  if (ct === 'application/vnd.apple.mpegurl' || ct === 'application/x-mpegurl' || ct === 'audio/mpegurl') {
    return {
      ...base,
      valid: true,
      mode: 'direct',
      type: 'hls',
      playableInApp: true,
      requiresOriginalPlatform: false,
      needsServerProbe: false,
      note: `Server verified HLS stream (${ct}) — plays directly inside CINEVERSE player.`
    };
  }

  if (ct === 'application/dash+xml') {
    return {
      ...base,
      valid: true,
      mode: 'direct',
      type: 'dash',
      playableInApp: true,
      requiresOriginalPlatform: false,
      needsServerProbe: false,
      note: `Server verified DASH stream (${ct}) — plays inside CINEVERSE player.`
    };
  }

  if (ct === 'video/webm') {
    return {
      ...base,
      valid: true,
      mode: 'direct',
      type: 'webm',
      playableInApp: true,
      requiresOriginalPlatform: false,
      needsServerProbe: false,
      note: `Server verified WebM video (${ct}) — plays directly inside CINEVERSE player.`
    };
  }

  if (ct.startsWith('video/')) {
    return {
      ...base,
      valid: true,
      mode: 'direct',
      type: 'mp4',
      playableInApp: true,
      requiresOriginalPlatform: false,
      needsServerProbe: false,
      note: `Server verified direct video (${ct}) — plays directly inside CINEVERSE player.`
    };
  }

  // If a link claiming to be .mp4/.webm/.m3u8/.mpd actually serves text/html, warn/flag it!
  if (base.mode === 'direct' && (ct.startsWith('text/html') || ct === 'application/xhtml+xml')) {
    return {
      ...base,
      valid: false,
      mode: 'unsupported',
      type: 'unsupported',
      playableInApp: false,
      error: `URL returned an HTML webpage (${ct}) instead of a video stream. The link may be expired, gated, or a share page.`
    };
  }

  return base;
}
