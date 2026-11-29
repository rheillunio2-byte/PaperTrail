// Minimal Supabase Auth (GoTrue) client over fetch. Passwords are hashed server-side by Supabase; this app never stores them.
// The anon key is a PUBLIC key by design: data access is enforced by Row Level Security (see supabase/schema.sql).
import { ServiceError } from './errors.js';

const SKEY = 'pt.session';
export const isConfigured = (cfg) => Boolean(cfg?.url && cfg?.anonKey && /^https?:\/\//.test(cfg.url));

export function createAuth(cfg, { fetchImpl = globalThis.fetch, storage = globalThis.localStorage, now = () => Date.now() } = {}) {
  const listeners = new Set(); let session = null;
  const emit = () => listeners.forEach((fn) => fn(session));
  const persist = (s) => { session = s; try { s ? storage.setItem(SKEY, JSON.stringify(s)) : storage.removeItem(SKEY); } catch { /* storage blocked: session lives in memory only */ } emit(); };
  try { const raw = storage.getItem(SKEY); if (raw) session = JSON.parse(raw); } catch { session = null; }

  const call = async (path, { method = 'POST', body, token } = {}) => {
    if (!isConfigured(cfg)) throw new ServiceError('Cloud sync is not configured. Add VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY (see README).', { code: 'not_configured' });
    let res;
    try { res = await fetchImpl(`${cfg.url}/auth/v1${path}`, { method, headers: { 'Content-Type': 'application/json', apikey: cfg.anonKey, ...(token ? { Authorization: `Bearer ${token}` } : {}) }, body: body ? JSON.stringify(body) : undefined }); }
    catch (e) { throw new ServiceError('Could not reach the account service.', { code: 'network', cause: e }); }
    let data = null; try { data = await res.json(); } catch { /* empty body */ }
    if (!res.ok) {
      const msg = data?.msg || data?.error_description || data?.message || 'Request failed.';
      throw new ServiceError(res.status === 429 ? 'Too many attempts. Please wait a moment and try again.' : res.status === 400 || res.status === 401 || res.status === 422 ? msg : msg, { code: res.status === 429 ? 'rate_limited' : res.status === 401 ? 'unauthorized' : 'auth', status: res.status });
    }
    return data;
  };
  const toSession = (d) => ({ access_token: d.access_token, refresh_token: d.refresh_token, expires_at: d.expires_at ? d.expires_at * 1000 : now() + (d.expires_in || 3600) * 1000, user: { id: d.user?.id, email: d.user?.email } });

  return {
    configured: isConfigured(cfg),
    get session() { return session; },
    onChange(fn) { listeners.add(fn); return () => listeners.delete(fn); },
    validateCredentials({ email, password }) {
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email || '')) return 'Enter a valid email address.';
      if (!password || password.length < 8) return 'Use a password of at least 8 characters.';
      return '';
    },
    async signUp({ email, password }) {
      const bad = this.validateCredentials({ email, password }); if (bad) throw new ServiceError(bad, { code: 'bad_input' });
      const d = await call('/signup', { body: { email, password } });
      if (d?.access_token) { persist(toSession(d)); return { signedIn: true }; }
      return { signedIn: false, needsConfirmation: true }; // project requires email confirmation
    },
    async signIn({ email, password }) {
      const bad = this.validateCredentials({ email, password }); if (bad) throw new ServiceError(bad, { code: 'bad_input' });
      persist(toSession(await call('/token?grant_type=password', { body: { email, password } }))); return session;
    },
    async signOut() { const t = session?.access_token; persist(null); if (t) { try { await call('/logout', { token: t }); } catch { /* local sign-out already done */ } } },
    /** Returns a valid access token, refreshing it if it expires within 60s. Signs out if refresh fails. */
    async token() {
      if (!session) throw new ServiceError('Please sign in.', { code: 'unauthorized' });
      if (session.expires_at - now() > 60000) return session.access_token;
      try { persist(toSession(await call('/token?grant_type=refresh_token', { body: { refresh_token: session.refresh_token } }))); return session.access_token; }
      catch (e) { persist(null); throw new ServiceError('Your session has expired. Please sign in again.', { code: 'unauthorized', cause: e }); }
    },
  };
}
