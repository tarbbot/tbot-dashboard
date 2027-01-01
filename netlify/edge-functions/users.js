// The way to znit.io's record of people, at the dashboard's own address:
//   GET /api/session     who is signed in and with which role; the page calls it every minute while in view
//   /api/me              one's own access: the password and the sessions
//   /api/users           the people and their sessions, for administrators (landing-page, netlify/functions/users.mjs)
import { answer, forget, toAccess, whoIs } from '../lib/session.js';

export default async (request) => {
  const url = new URL(request.url);
  const post = request.method === 'POST';
  if (!['GET /api/session', 'GET /api/me', 'POST /api/me', 'GET /api/users', 'POST /api/users'].includes(`${request.method} ${url.pathname}`)) return answer(404, 'route');
  // the cookie also travels from other znit.io sites, so a change must come from this one
  if (post && request.headers.get('origin') !== url.origin) return answer(403, 'origin');
  try {
    const who = await whoIs(request, { fresh: url.pathname === '/api/session' });
    if (!who) return answer(401, 'session');
    if (url.pathname === '/api/session') return answer(200, who);
    if (url.pathname === '/api/users' && who.role !== 'admin') return answer(403, 'admin'); // znit.io checks it again
    const res = await toAccess(url.pathname, request, post ? { method: 'POST', headers: { 'content-type': 'application/json' }, body: (await request.text()).slice(0, 2000) } : {});
    if (post) forget();
    return new Response(res.body, { status: res.status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'private, no-store' } });
  } catch {
    return answer(502, 'unreachable');
  }
};

export const config = { path: ['/api/session', '/api/me', '/api/users'] };
