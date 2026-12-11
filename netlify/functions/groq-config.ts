import { handleGroqConfig } from '../../src/services/groqBackendCore';
import { getAuthorizationHeader, NetlifyEventLike, toNetlifyResponse } from './_shared';

export const handler = async (event: NetlifyEventLike) => {
  if ((event.httpMethod || 'GET').toUpperCase() !== 'GET') {
    return toNetlifyResponse(405, { ok: false, error: 'METHOD_NOT_ALLOWED', message: 'Use GET for /api/groq/config.' });
  }
  const result = await handleGroqConfig(getAuthorizationHeader(event));
  return toNetlifyResponse(result.status, result.body);
};
