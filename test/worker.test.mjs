import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { test } from 'node:test';
import { decide, LIMITS } from '../worker/src/limits.mjs';
import { askModel, ModelError } from '../worker/src/ask-model.mjs';

// `cloudflare:workers` only exists on Cloudflare, so stand in for the one class we use.
registerHooks({
  resolve: (name, context, next) => (name === 'cloudflare:workers'
    ? { url: 'data:text/javascript,export class DurableObject {}', shortCircuit: true }
    : next(name, context))
});
const { handle } = await import('../worker/src/index.mjs');

const SITE = 'https://site.example';
function setup({ granted = true, storageDown = false } = {}) {
  const calls = { ask: 0, visitors: [] };
  const env = {
    OPENROUTER_API_KEY: 'test', VISITOR_SECRET: 'test', ALLOWED_ORIGINS: SITE,
    ALLOWANCE: { idFromName: n => n, get: () => ({ take: async visitor => { if (storageDown) throw new Error('down'); calls.visitors.push(visitor); return granted; } }) }
  };
  const ask = async () => { calls.ask += 1; return { city: 'leeds', people: 60 }; };
  const send = (body, { origin = SITE, method = 'POST', ip = '203.0.113.7', using = ask, now } = {}) => handle(
    new Request('https://api.example/search', { method, headers: { origin, 'cf-connecting-ip': ip }, body: method === 'POST' ? (typeof body === 'string' ? body : JSON.stringify(body)) : undefined }),
    env, { ask: using, now }
  );
  return { calls, env, send };
}

test('answers with clean filters only', async () => {
  const { send } = setup();
  const response = await send({ query: 'hall for 60 in leeds' });
  assert.equal(response.status, 200);
  const { criteria } = await response.json();
  assert.equal(criteria.city, 'leeds');
  assert.equal(criteria.people, 60);
});

test('turns away bad requests before using any allowance', async () => {
  const { send, calls } = setup();
  assert.equal((await send({ query: 'x' }, { origin: 'https://other.example' })).status, 403);
  assert.equal((await send(null, { method: 'GET' })).status, 405);
  assert.equal((await send('not json')).status, 400);
  assert.equal((await send('null')).status, 400);
  assert.equal((await send({ query: 5 })).status, 400);
  assert.equal((await send({ query: 'a'.repeat(301) })).status, 413);
  assert.equal((await send({ query: 'a'.repeat(5000) })).status, 413);
  assert.deepEqual([calls.ask, calls.visitors.length], [0, 0]);
});

test('does not call the AI when the limit is reached or the counter is down', async () => {
  const full = setup({ granted: false });
  assert.equal((await full.send({ query: 'hall' })).status, 429);
  const down = setup({ storageDown: true });
  assert.equal((await down.send({ query: 'hall' })).status, 503);
  assert.deepEqual([full.calls.ask, down.calls.ask], [0, 0]);
});

test('counts visitors by a code that changes daily and is never their address', async () => {
  const { send, calls } = setup();
  const day = 86400000 * 20000;
  await send({ query: 'hall' }, { now: day });
  await send({ query: 'hall' }, { now: day + 1000 });
  await send({ query: 'hall' }, { now: day + 86400000 });
  const [[a], [b], [c, before]] = calls.visitors;
  assert.equal(a, b);
  assert.notEqual(a, c);
  assert.equal(before, a);
  assert.ok(!a.includes('203.0.113'));
});

test('a failed AI call becomes a plain error the page can fall back from', async () => {
  const { send } = setup();
  const failing = kind => async () => { throw new ModelError(kind); };
  assert.equal((await send({ query: 'hall' }, { using: failing('timeout') })).status, 503);
  assert.equal((await send({ query: 'hall' }, { using: failing('limit') })).status, 429);
  assert.equal((await send({ query: 'hall' }, { using: async () => 'nonsense' })).status, 503);
});

test('limits hold for the site and for one visitor', () => {
  const now = 1e12;
  const uses = (n, visitor, at = now - 3600000) => Array.from({ length: n }, () => ({ at, visitor }));
  assert.equal(decide([], 'a', now), true);
  assert.equal(decide(uses(LIMITS.siteDay, 'b'), 'a', now), false);
  assert.equal(decide(uses(LIMITS.visitorDay, 'a'), 'a', now), false);
  assert.equal(decide(uses(LIMITS.visitorDay, 'a'), 'b', now), true);
  assert.equal(decide(uses(LIMITS.visitorMinute, 'a', now - 1000), 'a', now), false);
  assert.equal(decide(uses(LIMITS.siteMinute, 'b', now - 1000), 'a', now), false);
});

test('one visitor cannot start again at midnight', () => {
  const uses = Array.from({ length: LIMITS.visitorMinute }, () => ({ at: 1e12 - 1000, visitor: 'old' }));
  assert.equal(decide(uses, ['new', 'old'], 1e12), false);
  assert.equal(decide(uses, ['other', 'other-old'], 1e12), true);
});

test('limits do not reset at midnight', () => {
  const midnight = 86400000 * 20000;
  const before = Array.from({ length: LIMITS.siteMinute }, () => ({ at: midnight - 1000, visitor: 'b' }));
  assert.equal(decide(before, 'a', midnight + 1000), false);
  const full = Array.from({ length: LIMITS.siteDay }, () => ({ at: midnight - 7200000, visitor: 'b' }));
  assert.equal(decide(full, 'a', midnight + 1000), false);
  assert.equal(decide(full, 'a', midnight + 86400000), true);
});

test('refuses to call a model that costs money', async () => {
  let called = false;
  const fetcher = async () => { called = true; };
  await assert.rejects(askModel('hall', { MODELS: 'z-ai/glm-5.3:free,z-ai/glm-5.3', OPENROUTER_API_KEY: 'x' }, { fetcher }), { kind: 'not-free' });
  assert.equal(called, false);
});

test('asks only for a provider that keeps nothing', async () => {
  let sent;
  const fetcher = async (_, init) => { sent = JSON.parse(init.body); return Response.json({ choices: [{ message: { tool_calls: [{ function: { name: 'record_request', arguments: '{"city":"leeds"}' } }] } }] }); };
  assert.deepEqual(await askModel('hall in leeds', { OPENROUTER_API_KEY: 'x' }, { fetcher }), { city: 'leeds' });
  assert.deepEqual(sent.provider, { zdr: true, data_collection: 'deny' });
  const chatty = async () => Response.json({ choices: [{ message: { content: 'Sure! Here are some halls' } }] });
  await assert.rejects(askModel('hall', { OPENROUTER_API_KEY: 'x' }, { fetcher: chatty }), { kind: 'bad-reply' });
  await assert.rejects(askModel('hall', { OPENROUTER_API_KEY: 'x' }, { fetcher: async () => new Response('', { status: 429 }) }), { kind: 'limit' });
});
