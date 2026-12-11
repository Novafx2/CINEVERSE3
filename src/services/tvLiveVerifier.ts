import { assertSafeOutboundUrl } from './linkInspector';
import { LiveVerificationResult } from '../types/tvChannel';
import {
  extractYouTubeChannelId,
  extractYouTubeVideoId,
  isDirectHlsOrVideoUrl,
  isSafeHttpUrl,
  isYouTubeHostUrl,
  toYouTubeEmbedUrl
} from '../utils/tvChannelLinks';

const MAX_REDIRECTS = 3;
const FETCH_TIMEOUT_MS = 7000;

async function safeFetchText(targetUrl: string): Promise<{ finalUrl: string; status: number; contentType: string; text: string }> {
  let currentUrl = targetUrl;

  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    await assertSafeOutboundUrl(currentUrl);
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);

    try {
      const resp = await fetch(currentUrl, {
        method: 'GET',
        redirect: 'manual',
        signal: controller.signal,
        headers: {
          'User-Agent':
            'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36',
          'Accept-Language': 'en-US,en;q=0.9'
        }
      });

      if (resp.status >= 300 && resp.status < 400) {
        const loc = resp.headers.get('location');
        await resp.body?.cancel().catch(() => {});
        if (!loc || hop === MAX_REDIRECTS) {
          return {
            finalUrl: currentUrl,
            status: resp.status,
            contentType: resp.headers.get('content-type') || '',
            text: ''
          };
        }
        currentUrl = new URL(loc, currentUrl).toString();
        continue;
      }

      const contentType = resp.headers.get('content-type') || '';
      const reader = resp.body?.getReader();
      let text = '';
      if (reader) {
        const decoder = new TextDecoder();
        let bytesRead = 0;
        const maxBytes = 400_000;
        while (bytesRead < maxBytes) {
          const { done, value } = await reader.read();
          if (done || !value) break;
          bytesRead += value.byteLength;
          text += decoder.decode(value, { stream: true });
        }
        await reader.cancel().catch(() => {});
      }

      return {
        finalUrl: currentUrl,
        status: resp.status,
        contentType,
        text
      };
    } finally {
      clearTimeout(timer);
    }
  }

  throw new Error('Exceeded maximum redirect limit while verifying live stream.');
}

function resolveCandidateLiveWatchUrl(rawLiveUrl?: string, rawChannelUrl?: string): string | null {
  if (isSafeHttpUrl(rawLiveUrl)) {
    return rawLiveUrl!.trim();
  }
  if (isSafeHttpUrl(rawChannelUrl)) {
    const channelId = extractYouTubeChannelId(rawChannelUrl);
    if (channelId) {
      return `https://www.youtube.com/channel/${channelId}/live`;
    }
    const videoId = extractYouTubeVideoId(rawChannelUrl);
    if (videoId) {
      return `https://www.youtube.com/watch?v=${videoId}`;
    }
    try {
      const parsed = new URL(rawChannelUrl!.trim());
      if (isYouTubeHostUrl(rawChannelUrl)) {
        const pathClean = parsed.pathname.replace(/\/+$/, '');
        return `${parsed.origin}${pathClean}/live`;
      }
    } catch {
      return null;
    }
  }
  return null;
}

export async function verifyTvLiveStreamSafely(params: {
  youtubeLiveUrl?: string;
  youtubeChannelUrl?: string;
}): Promise<LiveVerificationResult> {
  const checkedAt = new Date().toISOString();
  const explicitLive = params.youtubeLiveUrl?.trim();
  const channelUrl = params.youtubeChannelUrl?.trim();

  if (explicitLive && !isSafeHttpUrl(explicitLive)) {
    return {
      verifiedLive: false,
      status: 'invalid',
      reason: 'The YouTube Live / Stream URL must start with http:// or https://.',
      checkedAt
    };
  }

  const candidateUrl = resolveCandidateLiveWatchUrl(explicitLive, channelUrl);
  if (!candidateUrl) {
    return {
      verifiedLive: false,
      status: 'invalid',
      reason: 'Enter a valid YouTube Live URL or YouTube Channel URL to verify live status.',
      checkedAt
    };
  }

  try {
    const directType = isDirectHlsOrVideoUrl(candidateUrl);
    if (directType === 'hls') {
      const resp = await safeFetchText(candidateUrl);
      if (resp.status >= 200 && resp.status < 300 && resp.text.includes('#EXTM3U')) {
        const isEndedVod = resp.text.includes('#EXT-X-ENDLIST');
        if (!isEndedVod) {
          return {
            verifiedLive: true,
            status: 'live',
            normalizedUrl: resp.finalUrl,
            embedUrl: resp.finalUrl,
            reason: 'Active HLS live stream manifest verified (#EXTM3U live).',
            checkedAt
          };
        }
        return {
          verifiedLive: false,
          status: 'not_live',
          normalizedUrl: resp.finalUrl,
          reason: 'HLS stream is a completed VOD playlist (#EXT-X-ENDLIST), not an active live stream.',
          checkedAt
        };
      }
      return {
        verifiedLive: false,
        status: 'not_live',
        normalizedUrl: resp.finalUrl,
        reason: `Stream URL returned HTTP ${resp.status} or invalid HLS manifest.`,
        checkedAt
      };
    }

    if (!isYouTubeHostUrl(candidateUrl)) {
      return {
        verifiedLive: false,
        status: 'unverifiable',
        normalizedUrl: candidateUrl,
        reason: 'Live badge verification supports YouTube Live URLs and HLS (.m3u8) live streams.',
        checkedAt
      };
    }

    const resp = await safeFetchText(candidateUrl);
    if (resp.status < 200 || resp.status >= 400) {
      return {
        verifiedLive: false,
        status: 'not_live',
        normalizedUrl: resp.finalUrl,
        reason: `YouTube destination returned HTTP ${resp.status}.`,
        checkedAt
      };
    }

    const body = resp.text;
    const isLiveNow =
      /"isLive"\s*:\s*true/i.test(body) ||
      /"isLiveNow"\s*:\s*true/i.test(body) ||
      (/"isLiveContent"\s*:\s*true/i.test(body) && /"liveBroadcastDetails"/i.test(body) && !/"endTimestamp"/i.test(body));

    const isUpcoming = /"isUpcoming"\s*:\s*true/i.test(body);
    const detectedEmbed =
      toYouTubeEmbedUrl(explicitLive || resp.finalUrl) ||
      (() => {
        const canonicalMatch = body.match(/<link\s+rel="canonical"\s+href="([^"]+)"/i);
        return canonicalMatch?.[1] ? toYouTubeEmbedUrl(canonicalMatch[1]) : undefined;
      })();

    if (isLiveNow && !isUpcoming) {
      return {
        verifiedLive: true,
        status: 'live',
        normalizedUrl: resp.finalUrl,
        embedUrl: detectedEmbed,
        reason: 'Verified active YouTube live broadcast.',
        checkedAt
      };
    }

    if (isUpcoming) {
      return {
        verifiedLive: false,
        status: 'not_live',
        normalizedUrl: resp.finalUrl,
        embedUrl: detectedEmbed,
        reason: 'Broadcast is scheduled/upcoming and not live yet.',
        checkedAt
      };
    }

    return {
      verifiedLive: false,
      status: 'not_live',
      normalizedUrl: resp.finalUrl,
      embedUrl: detectedEmbed,
      reason: 'No active live stream detected at this URL right now.',
      checkedAt
    };
  } catch (err: any) {
    return {
      verifiedLive: false,
      status: 'unverifiable',
      normalizedUrl: candidateUrl,
      reason: `Could not verify stream status (${err?.message || 'network timeout'}).`,
      checkedAt
    };
  }
}
