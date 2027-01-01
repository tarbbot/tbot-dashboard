import { useEffect, useState } from 'react';

export interface Session {
  user: string;
  role: 'admin' | 'member';
}

const EVERY = 60000;

/** Who is signed in, null until known. Asks again every minute while the page is in view, which is also how the time in
 *  use gets on record; when the access is over, goes to the login. What each role may do is decided on the server. */
export const useSession = (): Session | null => {
  const [session, setSession] = useState<Session | null>(null);
  useEffect(() => {
    let timer = 0;
    let stopped = false;
    const ask = async () => {
      window.clearTimeout(timer);
      if (document.hidden) return; // asks again when it is back in view
      try {
        const res = await fetch('/api/session');
        if (res.status === 401) return window.location.assign('/');
        const who = await res.json();
        if (res.ok && !stopped) setSession((was) => (was?.user === who.user && was?.role === who.role ? was : who));
      } catch {
        // no answer now: the next one tells
      }
      if (!stopped) timer = window.setTimeout(ask, EVERY);
    };
    ask();
    document.addEventListener('visibilitychange', ask);
    return () => {
      stopped = true;
      window.clearTimeout(timer);
      document.removeEventListener('visibilitychange', ask);
    };
  }, []);
  return session;
};
