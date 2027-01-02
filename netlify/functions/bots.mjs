// The way to the bots API (tbot-lambda-collection, serverless-tbot-management-api), for the Bots page, which comes from
// tbot-management-ui. Members and administrators alike. The paths are the API's own. A function and not an edge
// function, because signing in to the API's user pool is more work than the edge allows per request.
//
// Variables, set in Netlify, scope Functions:
//   BOTS_API_URL                                the API's address, without a slash at the end
//   BOTS_COGNITO_POOL, BOTS_COGNITO_CLIENT      the user pool whose tokens the API takes, and its client
//   BOTS_API_USER, BOTS_API_PASSWORD            the dashboard's own account there
//   SESSION_SECRET                              already used by gate.js
import { signIn } from '../lib/cognito.js';
import { answer, whoIs } from '../lib/session.js';

const ROUTES = [/^GET \/api\/bots$/, /^POST \/api\/bots$/, /^GET \/api\/bots\/(details|logs)\/[^/]+$/, /^POST \/api\/bots\/stop\/[^/]+$/, /^DELETE \/api\/bots\/delete\/[^/]+$/];
const SECRET = ['API_ENV', 'API_SECRET', 'DYNAMO_DB_ACCESS_KEY_ID', 'DYNAMO_DB_SECRET_ACCESS_KEY'];

// the API gives back each bot's keys, which no page shows: they stop here
const withoutKeys = (bot) => (bot?.config ? { ...bot, config: Object.fromEntries(Object.entries(bot.config).filter(([k]) => !SECRET.includes(k))) } : bot);

let pass; // the promise of a token, so requests at the same time sign in once
const tokenFor = async (account, fresh) => {
  const now = await pass?.catch(() => undefined);
  if (fresh || !now || now.until - Date.now() < 5 * 60_000) {
    pass = signIn(account);
    pass.catch(() => (pass = undefined));
  }
  return (await pass).token;
};
export const forgetToken = () => (pass = undefined);

export default async (request) => {
  const url = new URL(request.url);
  const who = await whoIs(request).catch(() => undefined);
  if (who === undefined) return answer(502, 'unreachable');
  if (!who) return answer(401, 'session');
  // an ARN has slashes, and something on the way may have decoded them
  const [, base, id] = url.pathname.match(/^(\/api\/bots\/(?:details|logs|stop|delete)\/)(.+)$/) || [];
  let path = url.pathname;
  try {
    if (base) path = base + encodeURIComponent(decodeURIComponent(id));
  } catch {
    return answer(404, 'route');
  }
  if (!ROUTES.some((r) => r.test(`${request.method} ${path}`))) return answer(404, 'route');
  const change = request.method !== 'GET';
  // the cookie also travels from other znit.io sites, so a change must come from this one
  if (change && request.headers.get('origin') !== url.origin) return answer(403, 'origin');

  const env = (name) => Netlify.env.get(name);
  const api = env('BOTS_API_URL');
  const account = { pool: env('BOTS_COGNITO_POOL'), client: env('BOTS_COGNITO_CLIENT'), user: env('BOTS_API_USER'), password: env('BOTS_API_PASSWORD') };
  if (!api || Object.values(account).some((v) => !v)) return answer(503, 'not-configured');

  const body = change ? (await request.text()).slice(0, 20_000) : undefined;
  const ask = async (fresh) =>
    fetch(api + path + url.search, {
      method: request.method,
      headers: { Authorization: `Bearer ${await tokenFor(account, fresh)}`, ...(body && { 'Content-Type': 'application/json' }) },
      ...(body && { body }),
      signal: AbortSignal.timeout(25_000),
    });
  try {
    let res = await ask(false);
    if (res.status === 401) res = await ask(true); // refused before anything ran, so asking again is safe
    // the API knows only the dashboard's account, so who asked for a change is on record here
    if (change) console.log(JSON.stringify({ bots: `${request.method} ${path}`, user: who.user, status: res.status }));
    // a refused account is a setup mistake, not the visitor's session
    if (res.status === 401 || res.status === 403) return answer(503, 'not-configured');
    const reply = await res.json();
    const data = reply.data?.bots ? { ...reply.data, bots: reply.data.bots.map(withoutKeys) } : withoutKeys(reply.data);
    return answer(res.status, { ...reply, ...(data !== undefined && { data }) });
  } catch (error) {
    console.error('bots', error.message);
    return /^cognito: (NotAuthorized|UserNotFound|ResourceNotFound)/.test(error.message) ? answer(503, 'not-configured') : answer(502, 'unreachable');
  }
};

export const config = { path: ['/api/bots', '/api/bots/*'] };
