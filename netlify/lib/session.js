// Who is asking, for the edge functions. The login on znit.io (landing-page, netlify/lib/access.mjs) signs the cookie.
// The signature is checked here; whether the person still has access, and their role, only znit.io knows.
//
// Variable, set in Netlify, scope Functions:
//   SESSION_SECRET    the same value as on the landing page's site

export const ACCESS = 'https://znit.io';
const FRESH = 20_000; // how long an answer is used again
const KEEP = 10 * 60_000; // and for how long when znit.io does not answer
const known = new Map();

const bytes = (s) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
const valueIn = (cookies) => (cookies || '').split(/;\s*/).find((c) => c.startsWith('znit_session='))?.slice('znit_session='.length);

/** What the login signed ({ u: name, exp }), or null. */
export const readSession = async (cookies, secret) => {
  if (!secret || secret.length < 32) return null;
  const [payload, sig, extra] = (valueIn(cookies) || '').split('.');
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

/** The same request to znit.io, as the person: only their session and what browser it is go along. */
export const toAccess = (path, request, init = {}) =>
  fetch(ACCESS + path, {
    ...init,
    headers: { ...init.headers, cookie: `znit_session=${valueIn(request.headers.get('cookie'))}`, 'user-agent': request.headers.get('user-agent') || '' },
    redirect: 'manual',
    signal: AbortSignal.timeout(10_000),
  });

export const forget = () => known.clear();

/** { user, role } when the session still counts, null when it does not. Throws when that cannot be known. */
export const whoIs = async (request, { fresh = false } = {}) => {
  const cookies = request.headers.get('cookie');
  const session = await readSession(cookies, Netlify.env.get('SESSION_SECRET'));
  if (!session) return null;
  const id = valueIn(cookies);
  const last = known.get(id);
  if (!fresh && last && Date.now() - last.at < FRESH) return last.who;
  try {
    const res = await toAccess('/api/session', request);
    if (res.status === 401) {
      known.delete(id);
      return null;
    }
    if (res.status !== 200) throw new Error(`access: ${res.status}`);
    const who = await res.json();
    if (known.size > 500) known.clear();
    known.set(id, { at: Date.now(), who });
    return who;
  } catch (error) {
    if (last && Date.now() - last.at < KEEP) return last.who;
    throw error;
  }
};

export const answer = (status, body) =>
  new Response(JSON.stringify(typeof body === 'string' ? { error: body } : body), { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'private, no-store' } });
