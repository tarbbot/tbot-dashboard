// npm run test:gate
import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { beforeEach, test } from 'node:test';
import bots, { forgetToken } from '../netlify/functions/bots.mjs';
import { forget } from '../netlify/lib/session.js';

const SECRET = 'test-secret-test-secret-test-secret!';
const SITE = 'https://dashboard.znit.io';
const ARN = 'arn:aws:ecs:ap-southeast-1:1:task/cluster/abc';
let env, role, sent, logins, upstream;
globalThis.Netlify = { env: { get: (k) => env[k] } };
globalThis.fetch = async (url, init) => {
  if (url === 'https://znit.io/api/session') return role ? Response.json({ user: 'josé', role }) : new Response('{}', { status: 401 });
  if (url.startsWith('https://cognito-idp.')) {
    if (init.headers['X-Amz-Target'].endsWith('InitiateAuth')) return Response.json({ ChallengeParameters: { SRP_B: 'ab12', SALT: '0f', USER_ID_FOR_SRP: 'id', SECRET_BLOCK: 'AAAA' } });
    logins++;
    return Response.json({ AuthenticationResult: { IdToken: `token-${logins}`, ExpiresIn: 3600 } });
  }
  sent.push({ url, ...init });
  return upstream(init);
};
beforeEach(() => {
  env = { SESSION_SECRET: SECRET, BOTS_API_URL: 'https://api.test', BOTS_COGNITO_POOL: 'ap-southeast-1_abc', BOTS_COGNITO_CLIENT: 'c', BOTS_API_USER: 'u', BOTS_API_PASSWORD: 'p' };
  role = 'member';
  sent = [];
  logins = 0;
  forget();
  forgetToken();
  upstream = () => Response.json({ success: true, data: { bots: [], total: 0 } });
});

const cookie = () => {
  const p = Buffer.from(JSON.stringify({ u: 'josé', exp: Date.now() / 1000 + 60 })).toString('base64url');
  return `znit_session=${p}.${createHmac('sha256', SECRET).update(p).digest('base64url')}`;
};
const call = (path, { headers, ...init } = {}) => bots(new Request(SITE + path, { ...init, headers: { cookie: cookie(), ...headers } }));

test('members and administrators reach the bots, signing in once', async () => {
  assert.equal((await call('/api/bots')).status, 200);
  role = 'admin';
  forget();
  assert.equal((await call('/api/bots/logs/btc-usdt-1?limit=5')).status, 200);
  assert.deepEqual(sent.map((s) => [s.url, s.headers.Authorization]), [['https://api.test/api/bots', 'Bearer token-1'], ['https://api.test/api/bots/logs/btc-usdt-1?limit=5', 'Bearer token-1']]);
  assert.equal(logins, 1);
});

test('without access, or on another route, nothing is asked', async () => {
  assert.equal((await call('/api/bots', { headers: { cookie: '' } })).status, 401);
  for (const [method, path] of [['DELETE', '/api/bots'], ['POST', '/api/bots/details/x'], ['GET', '/api/bots/other/x'], ['GET', '/api/bots/details/%E0%A4%A']]) assert.equal((await call(path, { method, headers: { origin: SITE } })).status, 404, path);
  role = null;
  forget();
  assert.equal((await call('/api/bots')).status, 401);
  assert.equal(sent.length, 0);
});

test('a change comes from this site only, and an ARN arrives whole, encoded or not', async () => {
  for (const id of [encodeURIComponent(ARN), ARN]) {
    assert.equal((await call(`/api/bots/stop/${id}`, { method: 'POST' })).status, 403);
    assert.equal((await call(`/api/bots/stop/${id}`, { method: 'POST', headers: { origin: 'https://znit.io' } })).status, 403);
    assert.equal((await call(`/api/bots/stop/${id}`, { method: 'POST', headers: { origin: SITE } })).status, 200);
  }
  assert.equal((await call(`/api/bots/delete/${encodeURIComponent(ARN)}`, { method: 'DELETE', headers: { origin: SITE } })).status, 200);
  assert.deepEqual(sent.map((s) => `${s.method} ${s.url}`), [`POST https://api.test/api/bots/stop/${encodeURIComponent(ARN)}`, `POST https://api.test/api/bots/stop/${encodeURIComponent(ARN)}`, `DELETE https://api.test/api/bots/delete/${encodeURIComponent(ARN)}`]);
});

test('a new bot goes as it was written, and the keys of the others never reach the browser', async () => {
  const body = JSON.stringify({ config: { botName: 'b', API_SECRET: 'mine' } });
  assert.equal((await call('/api/bots', { method: 'POST', body, headers: { origin: SITE } })).status, 200);
  assert.equal(sent[0].body, body);
  upstream = () => Response.json({ success: true, data: { bots: [{ botId: '1', config: { BASE: 'BTC', API_ENV: 'k', API_SECRET: 's', DYNAMO_DB_ACCESS_KEY_ID: 'd', DYNAMO_DB_SECRET_ACCESS_KEY: 'e' } }], total: 1 } });
  assert.deepEqual((await (await call('/api/bots')).json()).data, { bots: [{ botId: '1', config: { BASE: 'BTC' } }], total: 1 });
  upstream = () => Response.json({ success: true, data: { botId: '1', config: { BASE: 'BTC', API_SECRET: 's' } } });
  assert.deepEqual((await (await call(`/api/bots/details/${encodeURIComponent(ARN)}`)).json()).data, { botId: '1', config: { BASE: 'BTC' } });
});

test('an old token is replaced once; what the API says passes, and setup failures are never a 401', async () => {
  upstream = ({ headers }) => (headers.Authorization === 'Bearer token-1' ? new Response('{}', { status: 401 }) : Response.json({ success: false, message: 'Failed to list bots', errors: 'Cluster not found.' }, { status: 500 }));
  const res = await call('/api/bots');
  assert.deepEqual([res.status, await res.json(), logins], [500, { success: false, message: 'Failed to list bots', errors: 'Cluster not found.' }, 2]);
  upstream = () => new Response('{}', { status: 401 });
  assert.equal((await call('/api/bots')).status, 503);
  upstream = () => Promise.reject(new Error('down'));
  assert.equal((await call('/api/bots')).status, 502);
  env.BOTS_API_PASSWORD = undefined;
  assert.deepEqual(await (await call('/api/bots')).json(), { error: 'not-configured' });
});
