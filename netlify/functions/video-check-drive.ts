import { inspectGoogleDrivePreview } from '../../src/services/linkInspector';

const NO_STORE_HEADERS = {
  'Content-Type': 'application/json; charset=utf-8',
  'Cache-Control': 'no-store'
};

export default async function handler(req: Request): Promise<Response> {
  if (req.method !== 'GET') {
    return Response.json(
      {
        accessible: false,
        driveStatus: 'unverified',
        errorCode: 'METHOD_NOT_ALLOWED',
        message: 'Use GET with query parameter ?id=<DRIVE_FILE_ID>.'
      },
      {
        status: 405,
        headers: {
          ...NO_STORE_HEADERS,
          Allow: 'GET'
        }
      }
    );
  }

  let fileId = '';
  try {
    const url = new URL(req.url);
    fileId = (url.searchParams.get('id') || '').trim();
  } catch {
    fileId = '';
  }

  if (!fileId || !/^[a-zA-Z0-9_-]{10,128}$/.test(fileId)) {
    return Response.json(
      {
        accessible: false,
        driveStatus: 'not_found',
        message: 'Invalid Google Drive File ID.'
      },
      {
        status: 400,
        headers: NO_STORE_HEADERS
      }
    );
  }

  try {
    const result = await inspectGoogleDrivePreview(fileId);
    return Response.json(result, {
      status: 200,
      headers: NO_STORE_HEADERS
    });
  } catch {
    return Response.json(
      {
        accessible: true,
        httpStatus: null,
        driveStatus: 'unverified',
        message: 'Unable to pre-verify Drive file; attempting official embed playback.'
      },
      {
        status: 200,
        headers: NO_STORE_HEADERS
      }
    );
  }
}
