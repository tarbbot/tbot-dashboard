// Nothing of the dashboard is served, page or file, without a session from the login on znit.io (landing-page,
// netlify/functions/login.mjs). It runs on Netlify's edge before any file; if it breaks, Netlify answers with an error
// page, not with the dashboard.

import { readSession, toAccess, whoIs } from '../lib/session.js';

const LOGIN = 'https://znit.io/#login';
const HOME = 'https://znit.io/';

const go = (to, cookies = []) => {
  const headers = new Headers({ Location: to, 'Cache-Control': 'no-store' });
  cookies.forEach((c) => headers.append('Set-Cookie', c));
  return new Response(null, { status: 302, headers });
};

export default async (request, context) => {
  const url = new URL(request.url);
  if (url.pathname === '/logout') {
    // only so the sign-out is on record: the person leaves either way
    if (await readSession(request.headers.get('cookie'), Netlify.env.get('SESSION_SECRET'))) await toAccess('/api/session', request, { method: 'DELETE' }).catch(() => undefined);
    const scope = `Path=/; Max-Age=0; Secure; SameSite=Lax${/(^|\.)znit\.io$/.test(url.hostname) ? '; Domain=znit.io' : ''}`;
    return go(HOME, [`znit_session=; HttpOnly; ${scope}`, `znit_user=; ${scope}`]);
  }
  const html = (request.headers.get('accept') || '').includes('text/html');
  // a page asks znit.io whether the person still has access; for its files, which hold no data, the signature is enough
  let allowed;
  try {
    allowed = html ? await whoIs(request) : await readSession(request.headers.get('cookie'), Netlify.env.get('SESSION_SECRET'));
  } catch {
    return new Response('Não foi possível conferir o seu acesso agora. Recarregue a página em instantes.', { status: 503, headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store', 'Retry-After': '10' } });
  }
  if (!allowed) return html ? go(LOGIN) : new Response('Unauthorized', { status: 401, headers: { 'Cache-Control': 'no-store' } });
  const page = await context.next();
  const res = new Response(page.body, page);
  // a copy kept by the browser or by a proxy would outlive the session
  res.headers.set('Cache-Control', 'private, no-store');
  res.headers.set('X-Robots-Tag', 'noindex, nofollow');
  res.headers.set('X-Frame-Options', 'DENY');
  return res;
};

export const config = { path: '/*' };
