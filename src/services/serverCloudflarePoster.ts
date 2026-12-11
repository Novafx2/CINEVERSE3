import {
  CLOUDINARY_ASSET_FOLDER,
  CLOUDINARY_UPLOAD_PRESET,
  CLOUDINARY_UPLOAD_URL
} from './cloudinaryConfig';

const DEFAULT_CLOUDFLARE_IMAGE_MODEL = '@cf/black-forest-labs/flux-1-schnell';

export interface CloudflarePosterConfigStatus {
  configured: boolean;
  model: string;
}

export interface GeneratedPosterUploadResult {
  posterUrl: string;
  publicId?: string;
  width?: number;
  height?: number;
  model: string;
  promptUsed: string;
}

export function getCloudflarePosterConfig(): {
  accountId: string;
  apiToken: string;
  model: string;
} {
  const accountId = (process.env.CLOUDFLARE_ACCOUNT_ID || '').trim();
  const apiToken = (process.env.CLOUDFLARE_API_TOKEN || '').trim();
  const rawModel = (process.env.CLOUDFLARE_IMAGE_MODEL || '').trim();
  const model = (rawModel || DEFAULT_CLOUDFLARE_IMAGE_MODEL).replace(/^\/+/, '');
  return { accountId, apiToken, model };
}

export function getCloudflarePosterStatus(): CloudflarePosterConfigStatus {
  const { accountId, apiToken, model } = getCloudflarePosterConfig();
  return {
    configured: Boolean(accountId && apiToken),
    model
  };
}

function buildCinematicPosterPrompt(input: {
  movieTitle: string;
  visualPrompt: string;
  visualStyle?: string;
}): string {
  const title = input.movieTitle.trim();
  const userScene = input.visualPrompt.trim();
  const style = (input.visualStyle || 'Cinematic Dramatic').trim();

  const styleClause = style ? `${style} visual aesthetic` : 'high-contrast theatrical visual aesthetic';
  const sceneClause = userScene
    ? userScene
    : `atmospheric original key art inspired by "${title}", dramatic hero silhouette, rich cinematic depth`;

  return [
    `Original vertical theatrical movie poster illustration for "${title}".`,
    `${sceneClause}.`,
    `${styleClause}, dramatic rim lighting, ultra-detailed film photography texture, crisp 2:3 vertical poster composition, balanced negative space at top and bottom.`,
    `No watermarks, no studio logos, no copyrighted characters, no messy random text.`
  ].join(' ');
}

function detectMimeFromBuffer(buf: Buffer, headerMime?: string | null): { mime: string; ext: string } {
  if (buf.length >= 4 && buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) {
    return { mime: 'image/png', ext: 'png' };
  }
  if (buf.length >= 2 && buf[0] === 0xff && buf[1] === 0xd8) {
    return { mime: 'image/jpeg', ext: 'jpg' };
  }
  if (
    buf.length >= 12 &&
    buf.toString('ascii', 0, 4) === 'RIFF' &&
    buf.toString('ascii', 8, 12) === 'WEBP'
  ) {
    return { mime: 'image/webp', ext: 'webp' };
  }
  const cleanHeader = (headerMime || '').toLowerCase();
  if (cleanHeader.includes('png')) return { mime: 'image/png', ext: 'png' };
  if (cleanHeader.includes('webp')) return { mime: 'image/webp', ext: 'webp' };
  return { mime: 'image/jpeg', ext: 'jpg' };
}

function sanitizeErrorMessage(raw: unknown): string {
  const text = typeof raw === 'string' ? raw : 'Poster generation failed.';
  // Strip any accidental bearer token echoes
  return text.replace(/Bearer\s+[A-Za-z0-9._\-]+/gi, 'Bearer [REDACTED]').slice(0, 300);
}

export async function generateAndUploadPosterWithCloudflare(input: {
  movieTitle: string;
  visualPrompt: string;
  visualStyle?: string;
}): Promise<GeneratedPosterUploadResult> {
  const { accountId, apiToken, model } = getCloudflarePosterConfig();

  if (!accountId || !apiToken) {
    const err: any = new Error(
      'Cloudflare Workers AI credentials (CLOUDFLARE_ACCOUNT_ID / CLOUDFLARE_API_TOKEN) are not configured on the server.'
    );
    err.statusCode = 503;
    err.code = 'CLOUDFLARE_NOT_CONFIGURED';
    throw err;
  }

  const promptUsed = buildCinematicPosterPrompt(input);
  const endpoint = `https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(accountId)}/ai/run/${model}`;

  const cfController = new AbortController();
  const cfTimer = setTimeout(() => cfController.abort(), 45_000);

  let cfResp: Response;
  try {
    cfResp = await fetch(endpoint, {
      method: 'POST',
      signal: cfController.signal,
      headers: {
        Authorization: `Bearer ${apiToken}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        prompt: promptUsed,
        steps: 6
      })
    });
  } catch (err: any) {
    clearTimeout(cfTimer);
    if (err?.name === 'AbortError') {
      throw new Error('Cloudflare Workers AI request timed out. Please try again.');
    }
    throw new Error('Network error while connecting to Cloudflare Workers AI.');
  } finally {
    clearTimeout(cfTimer);
  }

  const cfContentType = (cfResp.headers.get('content-type') || '').toLowerCase();
  let imageBuffer: Buffer | null = null;
  let detected = { mime: 'image/jpeg', ext: 'jpg' };

  if (cfContentType.includes('application/json')) {
    const cfJson = (await cfResp.json().catch(() => null)) as Record<string, any> | null;
    if (!cfResp.ok || cfJson?.success === false) {
      const cfMsg =
        cfJson?.errors?.[0]?.message ||
        cfJson?.messages?.[0] ||
        `Cloudflare Workers AI returned status ${cfResp.status}`;
      throw new Error(sanitizeErrorMessage(cfMsg));
    }

    const rawImage = cfJson?.result?.image;
    if (typeof rawImage !== 'string' || !rawImage.trim()) {
      throw new Error('Cloudflare Workers AI returned an empty image payload.');
    }

    const base64Body = rawImage.replace(/^data:image\/[a-z0-9+.-]+;base64,/i, '').trim();
    imageBuffer = Buffer.from(base64Body, 'base64');
    detected = detectMimeFromBuffer(imageBuffer, cfContentType);
  } else {
    if (!cfResp.ok) {
      const errText = await cfResp.text().catch(() => '');
      throw new Error(
        sanitizeErrorMessage(errText || `Cloudflare Workers AI returned status ${cfResp.status}`)
      );
    }
    const arrayBuf = await cfResp.arrayBuffer();
    imageBuffer = Buffer.from(arrayBuf);
    detected = detectMimeFromBuffer(imageBuffer, cfContentType);
  }

  if (!imageBuffer || imageBuffer.length < 256) {
    throw new Error('Generated poster image was empty or invalid.');
  }

  // Upload generated poster directly to existing Cloudinary preset & folder
  const safeSlug =
    input.movieTitle
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/(^-|-$)/g, '')
      .slice(0, 48) || 'cineverse-poster';

  const formData = new FormData();
  const imageBlob = new Blob([new Uint8Array(imageBuffer)], { type: detected.mime });
  formData.append('file', imageBlob, `${safeSlug}-${Date.now()}.${detected.ext}`);
  formData.append('upload_preset', CLOUDINARY_UPLOAD_PRESET);
  formData.append('folder', CLOUDINARY_ASSET_FOLDER);

  const cldResp = await fetch(CLOUDINARY_UPLOAD_URL, {
    method: 'POST',
    body: formData
  });

  const cldJson = (await cldResp.json().catch(() => null)) as Record<string, any> | null;
  if (!cldResp.ok || !cldJson?.secure_url) {
    const cldMsg =
      cldJson?.error?.message || `Cloudinary upload failed with HTTP ${cldResp.status}`;
    throw new Error(sanitizeErrorMessage(cldMsg));
  }

  return {
    posterUrl: String(cldJson.secure_url),
    publicId: typeof cldJson.public_id === 'string' ? cldJson.public_id : undefined,
    width: typeof cldJson.width === 'number' ? cldJson.width : undefined,
    height: typeof cldJson.height === 'number' ? cldJson.height : undefined,
    model,
    promptUsed
  };
}
