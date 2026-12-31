// Nothing of the dashboard is served, page or file, without a session from the login on znit.io (landing-page,
// netlify/functions/login.mjs). It runs on Netlify's edge before any file; if it breaks, Netlify answers with an error
// page, not with the dashboard.
//
// Variable, set in Netlify, scope Functions:
//   SESSION_SECRET    the same value as on the landing page's site

const LOGIN = 'https://znit.io/#login';
const HOME = 'https://znit.io/';

const bytes = (s) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));

/** What the login signed ({ u: name, exp }), or null. */
export const readSession = async (cookies, secret) => {
  if (!secret || secret.length < 32) return null;
  const value = (cookies || '').split(/;\s*/).find((c) => c.startsWith('znit_session='))?.slice('znit_session='.length);
  const [payload, sig, extra] = (value || '').split('.');
  if (!payload || !sig || extra !== undefined) return null;
  try {
    const text = new TextEncoder();
    const key = await crypto.subtle.importKey('raw', text.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['verify']);
    if (!(await crypto.subtle.verify('HMAC', key, bytes(sig), text.encode(payload)))) return null;
    const session = JSON.parse(new TextDecoder().decode(bytes(payload)));
    return typeof session.exp === 'number' && session.exp > Date.now() / 1000 ? session : null;
  } catch {
    return null;
  }
};

const go = (to, cookies = []) => {
  const headers = new Headers({ Location: to, 'Cache-Control': 'no-store' });
  cookies.forEach((c) => headers.append('Set-Cookie', c));
  return new Response(null, { status: 302, headers });
};

export default async (request, context) => {
  const url = new URL(request.url);
  if (url.pathname === '/logout') {
    const scope = `Path=/; Max-Age=0; Secure; SameSite=Lax${/(^|\.)znit\.io$/.test(url.hostname) ? '; Domain=znit.io' : ''}`;
    return go(HOME, [`znit_session=; HttpOnly; ${scope}`, `znit_user=; ${scope}`]);
  }
  if (!(await readSession(request.headers.get('cookie'), Netlify.env.get('SESSION_SECRET')))) {
    return (request.headers.get('accept') || '').includes('text/html')
      ? go(LOGIN)
      : new Response('Unauthorized', { status: 401, headers: { 'Cache-Control': 'no-store' } });
  }
  const page = await context.next();
  const res = new Response(page.body, page);
  // a copy kept by the browser or by a proxy would outlive the session
  res.headers.set('Cache-Control', 'private, no-store');
  res.headers.set('X-Robots-Tag', 'noindex, nofollow');
  res.headers.set('X-Frame-Options', 'DENY');
  return res;
};

export const config = { path: '/*' };
