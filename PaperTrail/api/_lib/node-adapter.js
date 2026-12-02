// Adapts handleAssistant to Node's (req, res), used by the Vercel function and by the Vite dev server.
import { handleAssistant } from './handler.js';

async function readBody(req, limit = 250000) {
  if (req.body !== undefined && req.body !== null) return typeof req.body === 'string' ? req.body : JSON.stringify(req.body);
  const chunks = []; let n = 0;
  for await (const c of req) { n += c.length; if (n > limit) throw Object.assign(new Error('too large'), { code: 'too_large' }); chunks.push(c); }
  return Buffer.concat(chunks).toString('utf8');
}
export function createNodeHandler(getEnv = () => process.env, fetchImpl) {
  return async (req, res) => {
    let out;
    try { const body = req.method === 'POST' ? await readBody(req) : undefined; out = await handleAssistant({ method: req.method, headers: req.headers, body, ip: (req.headers['x-forwarded-for'] || req.socket?.remoteAddress || '').toString().split(',')[0].trim() }, { env: getEnv(), fetchImpl }); }
    catch (e) { out = e?.code === 'too_large' ? { status: 413, json: { code: 'too_large', message: 'The request is too large.' } } : { status: 500, json: { code: 'internal', message: 'Something went wrong on the server.' } }; }
    res.statusCode = out.status; res.setHeader('Content-Type', 'application/json; charset=utf-8'); res.setHeader('Cache-Control', 'no-store'); res.end(JSON.stringify(out.json));
  };
}
