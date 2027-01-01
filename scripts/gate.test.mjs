// npm run test:gate
import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { beforeEach, test } from 'node:test';
import gate from '../netlify/edge-functions/gate.js';
import { forget } from '../netlify/lib/session.js';

const SECRET = 'test-secret-test-secret-test-secret!';
let secret = SECRET;
// znit.io, which knows who still has access
let access, asked;
globalThis.fetch = async (url, init) => ((asked = { url, method: init.method || 'GET', cookie: init.headers.cookie }), access());
const says = (status, body = { user: 'ana', role: 'member' }) => () => new Response(JSON.stringify(body), { status });
beforeEach(() => ((access = says(200)), (asked = undefined), forget()));
globalThis.Netlify = { env: { get: (k) => (k === 'SESSION_SECRET' ? secret : undefined) } };

const b64 = (v) => Buffer.from(v).toString('base64url');
const sign = (data, key = SECRET) => {
  const p = b64(JSON.stringify(data));
  return `${p}.${createHmac('sha256', key).update(p).digest('base64url')}`;
};
const soon = () => Math.floor(Date.now() / 1000) + 60;
const get = async (path, cookie, accept = 'text/html') => {
  let served = false;
  const headers = { accept, ...(cookie ? { cookie } : {}) };
  const res = await gate(new Request(`https://dashboard.znit.io${path}`, { headers }), {
    next: async () => ((served = true), new Response('dashboard', { headers: { 'Cache-Control': 'public' } })),
  });
  return { res, served };
};

test('a valid session gets the dashboard, not to be kept in caches', async () => {
  const { res, served } = await get('/', `a=1; znit_session=${sign({ u: 'ana', exp: soon() })}`);
  assert.ok(served);
  assert.equal(await res.text(), 'dashboard');
  assert.equal(res.headers.get('cache-control'), 'private, no-store');
});

test('without a session a page goes to the login and a file is refused', async () => {
  const page = await get('/portfolio');
  assert.equal(page.res.headers.get('location'), 'https://znit.io/#login');
  assert.equal(page.served, false);
  const file = await get('/static/js/main.js', '', '*/*');
  assert.equal(file.res.status, 401);
  assert.equal(file.served, false);
});

test('forged, altered, expired and malformed sessions are refused', async () => {
  const good = sign({ u: 'ana', exp: soon() });
  const longer = b64(JSON.stringify({ u: 'ana', exp: soon() + 1e6 }));
  for (const v of [sign({ u: 'ana', exp: soon() }, 'x'.repeat(40)), `${longer}.${good.split('.')[1]}`, sign({ u: 'ana', exp: 1 }), sign({ u: 'ana' }), sign({ u: 'ana', exp: '9999999999' }), sign(null), good.split('.')[0], `${good}.x`, '.', '%%%.%%%', '']) {
    assert.equal((await get('/', `znit_session=${v}`)).served, false, v.slice(0, 40));
  }
  assert.equal((await get('/', `znit_user=ana; idToken=${good}`)).served, false);
});

test('without its secret, or with a short one, nobody gets in', async () => {
  for (const s of [undefined, '', 'short']) {
    secret = s;
    assert.equal((await get('/', `znit_session=${sign({ u: 'ana', exp: soon() }, s || 'x')}`)).served, false);
  }
  secret = SECRET;
});

test('logout clears both cookies on every subdomain and goes home', async () => {
  const { res, served } = await get('/logout', `znit_session=${sign({ u: 'ana', exp: soon() })}`);
  assert.equal(served, false);
  assert.equal(res.headers.get('location'), 'https://znit.io/');
  const c = res.headers.getSetCookie();
  assert.ok(c.length === 2 && c.every((x) => x.includes('Max-Age=0') && x.includes('Domain=znit.io')));
});

test('who lost the access is sent to the login, and the signature alone serves only files', async () => {
  const cookie = `x=1; znit_session=${sign({ u: 'ana', exp: soon() })}`;
  access = says(401, { error: 'session' });
  const { res, served } = await get('/', cookie);
  assert.deepEqual([served, res.headers.get('location')], [false, 'https://znit.io/#login']);
  assert.ok(asked.cookie.startsWith('znit_session=') && !asked.cookie.includes('x=1'));
  assert.ok((await get('/static/js/main.js', cookie, '*/*')).served);
});

test('an answer is used for a while; without any, nothing is served', async () => {
  const cookie = `znit_session=${sign({ u: 'ana', exp: soon() })}`;
  access = says(503, {});
  const down = await get('/', cookie);
  assert.deepEqual([down.served, down.res.status], [false, 503]);
  access = says(200);
  assert.ok((await get('/', cookie)).served);
  access = says(503, {});
  assert.ok((await get('/', cookie)).served);
});

test('logout is told to znit.io, and happens even if it does not answer', async () => {
  const cookie = `znit_session=${sign({ u: 'ana', exp: soon() })}`;
  access = () => Promise.reject(new Error('down'));
  const { res } = await get('/logout', cookie);
  assert.deepEqual([asked.url, asked.method, asked.cookie], ['https://znit.io/api/session', 'DELETE', cookie]);
  assert.equal(res.headers.getSetCookie().length, 2);
});
