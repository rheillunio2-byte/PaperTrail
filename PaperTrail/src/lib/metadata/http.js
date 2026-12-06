import { ServiceError } from '../errors.js';

const RETRY_STATUS = new Set([429, 502, 503, 504]);
const defaultSleep = (ms, signal) => new Promise((resolve, reject) => {
  const t = setTimeout(resolve, ms);
  signal?.addEventListener?.('abort', () => { clearTimeout(t); reject(new ServiceError('Request cancelled.', { code: 'cancelled' })); }, { once: true });
});
/** Seconds or HTTP-date in Retry-After → milliseconds (undefined if absent or unusable). */
export function retryAfterMs(res, now = Date.now()) {
  const v = res?.headers?.get?.('retry-after'); if (!v) return undefined;
  const secs = Number(v); if (Number.isFinite(secs) && secs >= 0) return secs * 1000;
  const at = Date.parse(v); return Number.isFinite(at) ? Math.max(0, at - now) : undefined;
}

/**
 * GET JSON with a per-attempt timeout, bounded retries (429/502/503/504, honouring Retry-After, capped), an optional
 * response cache (pass a Map you own; only successful responses are cached) and consistent error mapping.
 * `fetchImpl`, `sleep` and `now` are injectable for tests.
 */
export async function getJson(url, { provider, fetchImpl = globalThis.fetch, timeoutMs = 12000, signal, retry = {}, sleep = defaultSleep, cache = null, cacheTtlMs = 300000, now = Date.now } = {}) {
  if (!fetchImpl) throw new ServiceError('Network access is not available in this environment.', { code: 'network', provider });
  const { retries = 2, baseMs = 600, maxMs = 4000 } = retry;
  if (cache) { const hit = cache.get(url); if (hit && now() - hit.at < cacheTtlMs) return hit.data; if (hit) cache.delete(url); }
  for (let attempt = 0; ; attempt++) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort('timeout'), timeoutMs);
    const onAbort = () => ctrl.abort('cancelled');
    signal?.addEventListener?.('abort', onAbort);
    let wait = null;
    try {
      const res = await fetchImpl(url, { headers: { Accept: 'application/json' }, signal: ctrl.signal });
      if (res.status === 404) throw new ServiceError('No matching record was found.', { code: 'not_found', status: 404, provider });
      if (RETRY_STATUS.has(res.status) && attempt < retries) wait = Math.min(retryAfterMs(res, now()) ?? baseMs * 2 ** attempt, maxMs);
      else if (res.status === 429) throw new ServiceError(`${provider} is rate limiting requests${attempt ? ` (still limited after ${attempt} retr${attempt === 1 ? 'y' : 'ies'})` : ''}.`, { code: 'rate_limited', status: 429, provider });
      else if (!res.ok) throw new ServiceError(`${provider} responded with status ${res.status}${attempt ? ` after ${attempt} retr${attempt === 1 ? 'y' : 'ies'}` : ''}.`, { code: 'http', status: res.status, provider });
      else {
        let data; try { data = await res.json(); } catch (e) { throw new ServiceError(`${provider} returned an unreadable response.`, { code: 'bad_response', provider, cause: e }); }
        if (cache) { if (cache.size >= 60) cache.delete(cache.keys().next().value); cache.set(url, { at: now(), data }); }
        return data;
      }
    } catch (e) {
      if (e instanceof ServiceError) throw e;
      if (ctrl.signal.aborted) throw new ServiceError(ctrl.signal.reason === 'cancelled' ? 'Request cancelled.' : `${provider} timed out.`, { code: ctrl.signal.reason === 'cancelled' ? 'cancelled' : 'timeout', provider });
      throw new ServiceError(`Could not reach ${provider}.`, { code: 'network', provider, cause: e });
    } finally { clearTimeout(timer); signal?.removeEventListener?.('abort', onAbort); }
    await sleep(wait, signal); // reached only when a retryable status was received
  }
}
