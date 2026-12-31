// One source of account data. While Binance's stream is up, each event is shown at once and then the data is read
// whole, for what an event does not carry. Without the stream, it is read every few seconds.
import { AccountEvent, parseEvent } from './events';
import { api, ApiError } from './live';

export type Via = 'socket' | 'poll';

interface Options<T> {
  path: string;
  every: number; // between readings, without the stream
  apart: number; // the least between readings, with it
  onData: (data: T, via: Via) => void;
  onError: (e: ApiError) => void;
  /** What an event changes by itself; without it, an event only asks for a reading. */
  merge?: (data: T, e: AccountEvent) => T;
  /** The data is not whole yet: ask again shortly. */
  partial?: (data: T) => boolean;
}

const AFTER = 500; // from an event to the reading, so that one covers a burst
const FLUSH = 80;
const REVIEW = 300000; // with the stream up and nothing happening: catches a new day, or a discard by someone else
const FIRST = 8000; // how long the stream has to open before the requests start
const PING = 10000; // a browser is not told of the server's pings, so silence only means a dead line if we ask
const SILENCE = 25000;
const MAX_WAIT = 60000;
const HIDDEN = 60000; // a tab nobody sees lets go of the stream after this

export const follow = <T,>({ path, every, apart, onData, onError, merge, partial }: Options<T>) => {
  let ws: WebSocket | null = null;
  let mode: 'opening' | 'socket' | 'poll' = 'opening';
  let value: T | undefined;
  let stopped = false;
  let joining = false;
  let asking = false;
  let fails = 0; // of the stream, in a row
  let misses = 0; // of the requests, in a row
  let skew: number | null = null; // the server's clock, from ours
  let since = 0; // when we last heard of something, in the server's time
  let heard: AccountEvent[] = []; // while a reading was on its way
  let askedAt = 0;
  let dueAt = Infinity;
  let next = 0;
  let flush = 0;
  let retry = 0;
  let watch = 0;
  let ping = 0;
  let first = 0;
  let rest = 0;

  const show = () => {
    window.clearTimeout(flush);
    flush = 0;
    if (value !== undefined && !stopped) onData(value, mode === 'poll' ? 'poll' : 'socket');
  };
  const askIn = (ms: number) => {
    if (stopped) return;
    const at = Date.now() + ms;
    if (at >= dueAt) return;
    dueAt = at;
    window.clearTimeout(next);
    next = window.setTimeout(ask, ms);
  };
  const askAfterEvent = () => askIn(Math.max(AFTER, askedAt + apart - Date.now()));
  const calm = () => {
    window.clearTimeout(next);
    dueAt = Infinity;
  };
  const ask = async () => {
    calm();
    if (asking || stopped || document.hidden) return;
    asking = true;
    askedAt = Date.now();
    heard = [];
    let wait: number | null = null;
    try {
      const data = await api<T>(since ? `${path}?since=${since}` : path);
      misses = 0;
      if (partial?.(data)) wait = 500;
      else {
        // what was heard meanwhile may or may not be in what was read
        value = merge ? heard.reduce(merge, data) : data;
        show();
      }
    } catch (e) {
      const error = e instanceof ApiError ? e : new ApiError(0, 'unreachable');
      wait = Math.min(MAX_WAIT, every * 2 ** misses++);
      if (error.status === 401 && mode === 'socket') {
        leave(); // the session is over, and what it opened goes with it
        lost();
      }
      if (!stopped) onError(error);
    }
    asking = false;
    if (wait !== null) askIn(wait);
    else if (mode === 'poll') askIn(every);
    else if (heard.length) askAfterEvent();
    else askIn(REVIEW);
  };

  const hear = (e: AccountEvent) => {
    since = Date.now() + (skew || 0);
    heard.push(e);
    if (merge && value !== undefined) {
      const changed = merge(value, e);
      if (changed !== value) {
        value = changed;
        flush = flush || window.setTimeout(show, FLUSH);
      }
    }
    if (!asking) askAfterEvent();
  };

  const poll = () => {
    if (mode === 'poll') return;
    mode = 'poll';
    show();
    askIn(0);
  };
  const lost = () => {
    window.clearTimeout(first);
    window.clearTimeout(watch);
    window.clearInterval(ping);
    if (stopped) return;
    poll();
    window.clearTimeout(retry);
    if (!document.hidden) retry = window.setTimeout(join, Math.min(MAX_WAIT, 2000 * 2 ** fails++));
  };
  const listen = (url: string, request: object) => {
    const mine = new WebSocket(url);
    ws = mine;
    const drop = () => {
      if (ws !== mine) return;
      ws = null; // a dead line can take long to confirm it closed, so nobody waits for it
      mine.close();
      lost();
    };
    const alive = () => {
      window.clearTimeout(watch);
      watch = window.setTimeout(drop, SILENCE);
    };
    alive();
    mine.onopen = () => mine.send(JSON.stringify(request));
    mine.onmessage = (m) => {
      if (ws !== mine) return;
      alive();
      const { id, status, event } = JSON.parse(m.data);
      if (id === 'subscribe') {
        if (status !== 200) return drop();
        window.clearTimeout(first);
        window.clearInterval(ping);
        ping = window.setInterval(() => mine.readyState === WebSocket.OPEN && mine.send('{"id":"ping","method":"ping"}'), PING);
        fails = 0;
        mode = 'socket';
        // from here on nothing is missed; what happened before this is read once more
        hear({ type: 'changed' });
        show();
        askIn(0);
        return;
      }
      if (!event) return;
      if (event.e === 'eventStreamTerminated' || event.e === 'serverShutdown') return drop();
      const e = parseEvent(event);
      if (e) hear(e);
    };
    mine.onclose = drop;
  };
  const join = async () => {
    window.clearTimeout(retry);
    if (ws || joining || stopped) return;
    joining = true;
    window.clearTimeout(first);
    first = window.setTimeout(poll, FIRST);
    try {
      const { url, request, at } = await api<{ url: string; request: object; at: number }>('stream');
      skew = at - Date.now();
      if (!stopped) listen(url, request);
    } catch {
      lost();
    }
    joining = false;
  };
  const leave = () => {
    const mine = ws;
    ws = null;
    mine?.close();
    window.clearTimeout(watch);
    window.clearTimeout(first);
    window.clearInterval(ping);
  };

  const onVisible = () => {
    window.clearTimeout(rest);
    if (document.hidden) {
      rest = window.setTimeout(leave, HIDDEN);
      window.clearTimeout(retry);
      return;
    }
    if (!ws) askIn(0); // nothing was being heard
    else if (dueAt === Infinity) askIn(0); // a reading was skipped while hidden
    join();
  };
  document.addEventListener('visibilitychange', onVisible);
  askIn(0); // does not wait for the stream to show something
  join();

  return {
    /** Now, whichever way. */
    retry: () => {
      fails = 0;
      misses = 0;
      askIn(0);
      join();
    },
    /** Newer data that came by another way. */
    set: (data: T) => {
      value = data;
      since = Date.now() + (skew || 0);
    },
    stop: () => {
      stopped = true;
      leave();
      [next, flush, retry, rest].forEach((t) => window.clearTimeout(t));
      document.removeEventListener('visibilitychange', onVisible);
    },
  };
};
export type Following<T> = ReturnType<typeof follow<T>>;
