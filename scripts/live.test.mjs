// npm run test:gate
import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { beforeEach, test } from 'node:test';
import live from '../netlify/edge-functions/live.js';

const SECRET = 'test-secret-test-secret-test-secret!';
const SITE = 'https://dashboard.znit.io';
let env, sent, upstream;
globalThis.Netlify = { env: { get: (k) => env[k] } };
globalThis.fetch = async (url, init) => ((sent = { url, ...init }), upstream());
beforeEach(() => {
  env = { SESSION_SECRET: SECRET, LIVE_API_URL: 'https://api.test', LIVE_API_KEY: 'the-key' };
  sent = undefined;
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

test('a signed-in visitor gets a ticket for the stream, good for a minute and until the session ends', async () => {
  assert.deepEqual(await (await call('/api/live/stream')).json(), { error: 'no-stream' });
  env.LIVE_STREAM_URL = 'wss://stream.test';
  assert.equal((await call('/api/live/stream', { headers: { cookie: '' } })).status, 401);
  const end = Math.floor(Date.now() / 1000) + 500;
  const { url } = await (await call('/api/live/stream', { headers: { cookie: cookie(end) } })).json();
  const [payload, sig] = url.slice('wss://stream.test/stream?ticket='.length).split('.');
  // the way the stream checks it
  assert.equal(sig, createHmac('sha256', 'the-key').update(`stream.${payload}`).digest('base64url'));
  const t = JSON.parse(Buffer.from(payload, 'base64url'));
  assert.deepEqual([t.u, t.end], ['josé', end]);
  assert.ok(Math.abs(t.exp - Date.now() / 1000 - 60) < 3);
  assert.equal(sent, undefined);
});
