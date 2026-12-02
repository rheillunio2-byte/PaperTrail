// Request handling for /api/assistant: method/size checks, optional Supabase auth, rate limiting, then runAssistant.
import { runAssistant, RequestError } from './assistant-core.js';

const buckets = new Map(); // best-effort, per server instance (serverless instances are ephemeral; add a shared store for strict limits)
export function rateLimit(key, { limit, windowMs, now = Date.now() }) {
  const b = (buckets.get(key) || []).filter((t) => now - t < windowMs);
  if (b.length >= limit) { buckets.set(key, b); return false; }
  b.push(now); buckets.set(key, b);
  if (buckets.size > 5000) for (const [k, v] of buckets) if (!v.some((t) => now - t < windowMs)) buckets.delete(k);
  return true;
}
export const _resetRateLimits = () => buckets.clear();

async function verifySupabaseUser(token, env, fetchImpl) {
  try { const r = await fetchImpl(`${env.SUPABASE_URL.replace(/\/$/, '')}/auth/v1/user`, { headers: { apikey: env.SUPABASE_ANON_KEY || '', Authorization: `Bearer ${token}` } }); if (!r.ok) return null; const u = await r.json(); return u?.id ? { id: u.id } : null; } catch { return null; }
}

/** req: {method, headers, body (parsed object or string), ip}. Returns {status, json}. Never echoes upstream error text or secrets. */
export async function handleAssistant(req, { env = {}, fetchImpl = globalThis.fetch, now = Date.now() } = {}) {
  if (req.method !== 'POST') return { status: 405, json: { code: 'method_not_allowed', message: 'Use POST.' } };
  const apiKey = env.ANTHROPIC_API_KEY;
  if (!apiKey) return { status: 503, json: { code: 'not_configured', message: 'The AI assistant is not set up on this deployment. The site owner needs to add ANTHROPIC_API_KEY on the server (see the README).' } };
  let body = req.body; if (typeof body === 'string') { if (body.length > 250000) return { status: 413, json: { code: 'too_large', message: 'The request is too large.' } }; try { body = JSON.parse(body); } catch { return { status: 400, json: { code: 'bad_request', message: 'Send valid JSON.' } }; } }
  const requireAuth = env.ASSISTANT_REQUIRE_AUTH ? env.ASSISTANT_REQUIRE_AUTH === 'true' : Boolean(env.SUPABASE_URL);
  let who = `ip:${req.ip || 'unknown'}`;
  if (requireAuth) {
    if (!env.SUPABASE_URL) return { status: 503, json: { code: 'not_configured', message: 'Sign-in is required but SUPABASE_URL is not set on the server.' } };
    const m = /^Bearer\s+(.+)$/i.exec(req.headers?.authorization || ''); const user = m ? await verifySupabaseUser(m[1], env, fetchImpl) : null;
    if (!user) return { status: 401, json: { code: 'unauthorized', message: 'Sign in to use the AI assistant.' } };
    who = `user:${user.id}`;
  }
  const limit = Number(env.ASSISTANT_RATE_LIMIT) > 0 ? Number(env.ASSISTANT_RATE_LIMIT) : 30;
  if (!rateLimit(who, { limit, windowMs: 3600000, now })) return { status: 429, json: { code: 'rate_limited', message: `Hourly limit of ${limit} assistant requests reached. Try again later.` } };
  try { const out = await runAssistant(body, { apiKey, model: env.ANTHROPIC_MODEL || 'claude-sonnet-5-5', fetchImpl, maxTokens: Number(env.ASSISTANT_MAX_TOKENS) > 0 ? Number(env.ASSISTANT_MAX_TOKENS) : 1500 }); return { status: 200, json: out }; }
  catch (e) { if (e instanceof RequestError) return { status: e.status, json: { code: e.code, message: e.message } }; return { status: 500, json: { code: 'internal', message: 'Something went wrong on the server.' } }; }
}
