import { handleGroqToolExecute } from '../../src/services/groqBackendCore';
import { getAuthorizationHeader, NetlifyEventLike, parseJsonBody, toNetlifyResponse } from './_shared';

export const handler = async (event: NetlifyEventLike) => {
  if ((event.httpMethod || 'POST').toUpperCase() !== 'POST') {
    return toNetlifyResponse(405, { ok: false, error: 'METHOD_NOT_ALLOWED', message: 'Use POST for /api/groq/tools/execute.' });
  }
  const body = parseJsonBody(event);
  const result = await handleGroqToolExecute(getAuthorizationHeader(event), body);
  return toNetlifyResponse(result.status, result.body);
};
