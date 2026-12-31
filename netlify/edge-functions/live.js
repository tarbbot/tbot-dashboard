// The way to the live execution API (tbot-lambda-collection, serverless-live-execution-api). The browser never sees
// its address or its key, and only someone signed in gets through.
//
// Variables, set in Netlify, scope Functions:
//   LIVE_API_URL      the API's address, without a slash at the end
//   LIVE_API_KEY      the same value as on the API
//   SESSION_SECRET    already used by gate.js

import { readSession } from './gate.js';

const ROUTES = ['GET /api/live/execution', 'GET /api/live/experiments', 'GET /api/live/history', 'GET /api/live/portfolio', 'GET /api/live/stream', 'POST /api/live/experiments'];

const answer = (status, error) =>
  new Response(JSON.stringify({ error }), { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'private, no-store' } });

export default async (request) => {
  const url = new URL(request.url);
  // checked here too, so this never depends on the order in which edge functions run
  const session = await readSession(request.headers.get('cookie'), Netlify.env.get('SESSION_SECRET'));
  if (!session) return answer(401, 'session');
  if (!ROUTES.includes(`${request.method} ${url.pathname}`)) return answer(404, 'route');
  const post = request.method === 'POST';
  // the cookie also travels from other znit.io sites, so a change must come from this one
  if (post && request.headers.get('origin') !== url.origin) return answer(403, 'origin');

  const api = Netlify.env.get('LIVE_API_URL');
  const key = Netlify.env.get('LIVE_API_KEY');
  if (!api || !key) return answer(503, 'not-configured');
  try {
    const res = await fetch(api + url.pathname.slice('/api/live'.length) + url.search, {
      method: request.method,
      headers: { Authorization: `Bearer ${key}`, 'X-User': encodeURIComponent(session.u || ''), ...(post && { 'Content-Type': 'application/json' }) },
      ...(post && { body: (await request.text()).slice(0, 1000) }),
      signal: AbortSignal.timeout(25000),
    });
    // a refused key is a setup mistake, not the visitor's session
    if (res.status === 401) return answer(503, 'not-configured');
    return new Response(res.body, { status: res.status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'private, no-store' } });
  } catch {
    return answer(502, 'unreachable');
  }
};

export const config = { path: '/api/live/*' };
