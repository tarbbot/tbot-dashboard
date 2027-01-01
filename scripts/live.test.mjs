// npm run test:gate
import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { beforeEach, test } from 'node:test';
import live from '../netlify/edge-functions/live.js';
import users from '../netlify/edge-functions/users.js';
import { forget } from '../netlify/lib/session.js';

const SECRET = 'test-secret-test-secret-test-secret!';
const SITE = 'https://dashboard.znit.io';
let env, sent, upstream;
globalThis.Netlify = { env: { get: (k) => env[k] } };
let role;
globalThis.fetch = async (url, init) => {
  if (url === 'https://znit.io/api/session') return role ? new Response(JSON.stringify({ user: 'josé', role })) : new Response('{}', { status: 401 });
  sent = { url, ...init };
  return upstream();
};
beforeEach(() => {
  env = { SESSION_SECRET: SECRET, LIVE_API_URL: 'https://api.test', LIVE_API_KEY: 'the-key' };
  sent = undefined;
  role = 'admin';
  forget();
  upstream = () => new Response('{"ok":true}', { status: 200, headers: { 'X-Internal': '1' } });
});

const cookie = (exp = Date.now() / 1000 + 60) => {
  const p = Buffer.from(JSON.stringify({ u: 'josé', exp })).toString('base64url');
  return `znit_session=${p}.${createHmac('sha256', SECRET).update(p).digest('base64url')}`;
};
const call = (path, { method = 'GET', headers = {}, body } = {}) => live(new Request(SITE + path, { method, body, headers: { cookie: cookie(), ...headers } }));

test('a signed-in visitor is passed on, with the key and the name', async () => {
  const res = await call('/api/live/execution?x=1', { headers: { authorization: 'Bearer mine', 'x-user': 'other' } });
  assert.deepEqual([res.status, await res.json(), res.headers.get('x-internal')], [200, { ok: true }, null]);
  assert.deepEqual([sent.url, sent.headers.Authorization, sent.headers['X-User']], ['https://api.test/execution?x=1', 'Bearer the-key', 'jos%C3%A9']);
});

test('no session, an expired one, or an unknown route reach nothing', async () => {
  assert.equal((await call('/api/live/execution', { headers: { cookie: '' } })).status, 401);
  assert.equal((await call('/api/live/execution', { headers: { cookie: cookie(1) } })).status, 401);
  assert.equal((await call('/api/live/other')).status, 404);
  assert.equal((await call('/api/live/experiments', { method: 'DELETE' })).status, 404);
  assert.equal(sent, undefined);
});

test('a discard is accepted from this site only', async () => {
  const post = (origin) => call('/api/live/experiments', { method: 'POST', body: '{"discard":1}', headers: origin ? { origin } : {} });
  assert.equal((await post()).status, 403);
  assert.equal((await post('https://znit.io')).status, 403);
  assert.equal(sent, undefined);
  assert.equal((await post(SITE)).status, 200);
  assert.deepEqual([sent.method, sent.body], ['POST', '{"discard":1}']);
});

test('setup and network failures have their own answers, never a 401', async () => {
  upstream = () => new Response('{}', { status: 401 });
  assert.equal((await call('/api/live/execution')).status, 503);
  upstream = () => Promise.reject(new Error('down'));
  assert.equal((await call('/api/live/execution')).status, 502);
  env.LIVE_API_URL = undefined;
  assert.deepEqual(await (await call('/api/live/execution')).json(), { error: 'not-configured' });
});

test('the signed request for the stream goes to whoever is signed in, and is not kept', async () => {
  assert.equal((await call('/api/live/stream', { headers: { cookie: '' } })).status, 401);
  assert.equal(sent, undefined);
  const res = await call('/api/live/stream');
  assert.deepEqual([res.status, sent.url, res.headers.get('cache-control')], [200, 'https://api.test/stream', 'private, no-store']);
});

test('a new experiment is for administrators; the rest is for everyone', async () => {
  role = 'member';
  const res = await call('/api/live/experiments', { method: 'POST', body: '{"discard":1}', headers: { origin: SITE } });
  assert.deepEqual([res.status, await res.json(), sent], [403, { error: 'admin' }, undefined]);
  assert.equal((await call('/api/live/experiments')).status, 200);
});

test('who lost the access gets no data', async () => {
  role = null;
  assert.equal((await call('/api/live/portfolio')).status, 401);
  assert.equal(sent, undefined);
});

test('people are reached by administrators, and changed from this site only', async () => {
  const ask = (path, { headers, ...init } = {}) => users(new Request(SITE + path, { ...init, headers: { cookie: cookie(), ...headers } }));
  const post = (headers) => ask('/api/users', { method: 'POST', body: '{"action":"disable","user":"a@b.c"}', headers });
  assert.deepEqual(await (await ask('/api/session')).json(), { user: 'josé', role: 'admin' });
  assert.equal((await post({ origin: 'https://znit.io' })).status, 403);
  assert.equal(sent, undefined);
  assert.equal((await post({ origin: SITE })).status, 200);
  assert.deepEqual([sent.url, sent.method, sent.headers['content-type'], sent.headers.cookie.startsWith('znit_session=')], ['https://znit.io/api/users', 'POST', 'application/json', true]);
  sent = undefined;
  role = 'member';
  assert.equal((await ask('/api/users')).status, 403);
  assert.equal((await post({ origin: SITE })).status, 403);
  assert.equal((await ask('/api/users', { headers: { cookie: '' } })).status, 401);
  assert.equal((await ask('/api/users', { method: 'DELETE' })).status, 404);
  assert.equal(sent, undefined);
});

test('each one reaches their own account, whatever the role', async () => {
  role = 'member';
  const ask = (headers, init) => users(new Request(`${SITE}/api/me`, { ...init, headers: { cookie: cookie(), ...headers } }));
  assert.equal((await ask({})).status, 200);
  assert.equal(sent.url, 'https://znit.io/api/me');
  sent = undefined;
  assert.equal((await ask({ origin: 'https://znit.io' }, { method: 'POST', body: '{}' })).status, 403);
  assert.equal(sent, undefined);
  assert.equal((await ask({ origin: SITE }, { method: 'POST', body: '{"action":"signout"}' })).status, 200);
  assert.deepEqual([sent.method, sent.body], ['POST', '{"action":"signout"}']);
});
