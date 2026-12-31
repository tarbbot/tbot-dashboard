// One source of data, by websocket while it works and by asking every few seconds when it does not.
import { api, ApiError } from './live';

export type Via = 'socket' | 'poll';

interface Options<T> {
  topic: string; // what to ask the stream for
  path: string; // the same data, by request
  every: number;
  onData: (data: T, via: Via) => void;
  onError: (e: ApiError) => void;
  /** The data is not whole yet: ask again shortly. */
  partial?: (data: T) => boolean;
}

const FIRST = 8000; // how long the stream has to bring the first data before the requests start
const SILENCE = 25000; // the stream says something every 10 seconds
const MAX_WAIT = 60000;
const HIDDEN = 60000; // a tab nobody sees lets go of the stream after this

export const follow = <T,>({ topic, path, every, onData, onError, partial }: Options<T>) => {
  let ws: WebSocket | null = null;
  let joining = false;
  let polling = false;
  let asking = false;
  let stopped = false;
  let fails = 0; // of the stream, in a row
  let misses = 0; // of the requests, in a row
  let retry = 0;
  let next = 0;
  let watch = 0;
  let first = 0;
  let rest = 0;

  const ask = async () => {
    window.clearTimeout(next);
    if (!polling || asking || stopped) return;
    asking = true;
    let wait = every;
    try {
      const data = await api<T>(path);
      misses = 0;
      if (partial?.(data)) wait = 500;
      else if (polling && !stopped) onData(data, 'poll');
    } catch (e) {
      wait = Math.min(MAX_WAIT, every * 2 ** misses++);
      if (polling && !stopped) onError(e instanceof ApiError ? e : new ApiError(0, 'unreachable'));
    }
    asking = false;
    if (polling && !stopped && !document.hidden) next = window.setTimeout(ask, wait);
  };
  const poll = () => {
    if (polling) return;
    polling = true;
    ask();
  };

  const lost = () => {
    window.clearTimeout(first);
    window.clearTimeout(watch);
    if (stopped) return;
    poll();
    window.clearTimeout(retry);
    if (!document.hidden) retry = window.setTimeout(join, Math.min(MAX_WAIT, 2000 * 2 ** fails++));
  };
  const listen = (url: string) => {
    const mine = new WebSocket(`${url}&topic=${topic}`);
    ws = mine;
    const heard = () => {
      window.clearTimeout(watch);
      watch = window.setTimeout(() => {
        ws = null; // a dead line can take long to confirm it closed, so nobody waits for it
        mine.close();
        lost();
      }, SILENCE);
    };
    heard();
    mine.onmessage = (m) => {
      if (ws !== mine) return;
      heard();
      const { type, data } = JSON.parse(m.data);
      if (type !== topic) return;
      window.clearTimeout(first);
      window.clearTimeout(next);
      polling = false;
      fails = 0;
      misses = 0;
      onData(data, 'socket');
    };
    mine.onclose = () => {
      if (ws !== mine) return;
      ws = null;
      lost();
    };
  };
  const join = async () => {
    window.clearTimeout(retry);
    if (ws || joining || stopped) return;
    joining = true;
    window.clearTimeout(first);
    first = window.setTimeout(poll, FIRST);
    try {
      const { url } = await api<{ url: string }>('stream');
      if (!stopped) listen(url);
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
  };

  const onVisible = () => {
    window.clearTimeout(rest);
    if (document.hidden) {
      rest = window.setTimeout(leave, HIDDEN);
      window.clearTimeout(next);
      window.clearTimeout(retry);
      return;
    }
    ask();
    join();
  };
  document.addEventListener('visibilitychange', onVisible);
  join();

  return {
    /** Now, whichever way. */
    retry: () => {
      fails = 0;
      ask();
      join();
    },
    /** Tells the others watching that there is something new. */
    refresh: () => ws?.readyState === WebSocket.OPEN && ws.send('refresh'),
    stop: () => {
      stopped = true;
      leave();
      [next, retry, rest].forEach((t) => window.clearTimeout(t));
      document.removeEventListener('visibilitychange', onVisible);
    },
  };
};
export type Following = ReturnType<typeof follow>;
