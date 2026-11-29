import { ServiceError } from '../errors.js';

/** GET JSON with timeout and error mapping. `fetchImpl` is injectable for tests. */
export async function getJson(url, { provider, fetchImpl = globalThis.fetch, timeoutMs = 12000, signal } = {}) {
  if (!fetchImpl) throw new ServiceError('Network access is not available in this environment.', { code: 'network', provider });
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort('timeout'), timeoutMs);
  const onAbort = () => ctrl.abort('cancelled');
  signal?.addEventListener?.('abort', onAbort);
  try {
    const res = await fetchImpl(url, { headers: { Accept: 'application/json' }, signal: ctrl.signal });
    if (res.status === 404) throw new ServiceError('No matching record was found.', { code: 'not_found', status: 404, provider });
    if (res.status === 429) throw new ServiceError(`${provider} is rate limiting requests.`, { code: 'rate_limited', status: 429, provider });
    if (!res.ok) throw new ServiceError(`${provider} responded with status ${res.status}.`, { code: 'http', status: res.status, provider });
    try { return await res.json(); } catch (e) { throw new ServiceError(`${provider} returned an unreadable response.`, { code: 'bad_response', provider, cause: e }); }
  } catch (e) {
    if (e instanceof ServiceError) throw e;
    if (ctrl.signal.aborted) throw new ServiceError(ctrl.signal.reason === 'cancelled' ? 'Request cancelled.' : `${provider} timed out.`, { code: ctrl.signal.reason === 'cancelled' ? 'cancelled' : 'timeout', provider });
    throw new ServiceError(`Could not reach ${provider}.`, { code: 'network', provider, cause: e });
  } finally { clearTimeout(timer); signal?.removeEventListener?.('abort', onAbort); }
}
