import { cleanCriteria, MAX_QUERY } from '../../src/lib/criteria.mjs';
import { askModel } from './ask-model.mjs';
import { DAY } from './limits.mjs';
import { Allowance } from './allowance.mjs';

export { Allowance };

/** A hash that changes every day, so a visitor can be counted without keeping their address. */
async function dailyCode(value, secret, day) {
  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey('raw', encoder.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const signed = await crypto.subtle.sign('HMAC', key, encoder.encode(`${day}:${value}`));
  return [...new Uint8Array(signed)].slice(0, 16).map(b => b.toString(16).padStart(2, '0')).join('');
}

/** Read at most `limit` bytes, whatever the content-length header claims. */
async function readBody(request, limit) {
  const reader = request.body?.getReader();
  if (!reader) return '';
  const decoder = new TextDecoder();
  let size = 0, text = '';
  for (;;) {
    const { done, value } = await reader.read();
    if (done) return text + decoder.decode();
    size += value.byteLength;
    if (size > limit) { await reader.cancel(); return null; }
    text += decoder.decode(value, { stream: true });
  }
}

export async function handle(request, env, { ask = askModel, now = Date.now() } = {}) {
  const allowed = (env.ALLOWED_ORIGINS ?? '').split(',').map(o => o.trim()).filter(Boolean);
  const origin = request.headers.get('origin');
  const known = allowed.includes(origin);
  const headers = { 'content-type': 'application/json', 'cache-control': 'no-store', vary: 'Origin' };
  if (known) headers['access-control-allow-origin'] = origin;
  const reply = (status, body) => new Response(JSON.stringify(body), { status, headers });

  if (new URL(request.url).pathname !== '/search') return reply(404, { error: 'not-found' });
  // Stops other websites using this from a browser. Direct callers are held by the limits below.
  if (!known) return reply(403, { error: 'origin' });
  if (request.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: { ...headers, 'access-control-allow-methods': 'POST', 'access-control-allow-headers': 'content-type', 'access-control-max-age': '86400' } });
  }
  if (request.method !== 'POST') return reply(405, { error: 'method' });

  const body = await readBody(request, 2048);
  if (body === null) return reply(413, { error: 'too-long' });
  let query;
  try { query = JSON.parse(body).query; } catch { return reply(400, { error: 'invalid' }); }
  if (typeof query !== 'string') return reply(400, { error: 'invalid' });
  query = query.replace(/\p{Cc}/gu, ' ').trim();
  if (!query) return reply(400, { error: 'invalid' });
  if (query.length > MAX_QUERY) return reply(413, { error: 'too-long' });

  if (!env.OPENROUTER_API_KEY || !env.VISITOR_SECRET) return reply(503, { error: 'unavailable' });

  // Fail closed: if the counter cannot be reached, the AI is not called.
  let granted;
  try {
    const address = request.headers.get('cf-connecting-ip') ?? 'unknown';
    const codes = await Promise.all([now, now - DAY].map(at => dailyCode(address, env.VISITOR_SECRET, new Date(at).toISOString().slice(0, 10))));
    const counter = env.ALLOWANCE.get(env.ALLOWANCE.idFromName('all'));
    granted = await counter.take(codes);
  } catch {
    return reply(503, { error: 'unavailable' });
  }
  if (!granted) return reply(429, { error: 'limit' });

  try {
    const raw = await ask(query, env);
    return reply(200, { criteria: cleanCriteria(raw, query) });
  } catch (error) {
    // Log the kind of failure only. Never the visitor's words or the reply.
    console.warn('search failed', error?.kind ?? error?.name ?? 'error');
    return error?.kind === 'limit' ? reply(429, { error: 'limit' }) : reply(503, { error: 'unavailable' });
  }
}

export default { fetch: (request, env) => handle(request, env) };
