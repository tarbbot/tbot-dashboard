// The execution page's data. The account comes from our API (/api/live, behind the login) and Binance's
// stream of it (see follow.ts);
// price, order book and candles come straight from Binance's public streams, which need no key.
import { useCallback, useEffect, useRef, useState } from 'react';
import { apply } from './events';
import { follow, Following, Via } from './follow';

export type Side = 'buy' | 'sell';
export interface Order {
  id: number;
  clientOrderId: string;
  side: Side;
  price: number;
  amount: number;
  filled: number;
  open: boolean;
  time: number;
  updated: number;
}
export interface Trade {
  id: number;
  orderId: number;
  side: Side;
  price: number;
  amount: number;
  cost: number;
  maker: boolean;
  time: number;
}
export interface Funds {
  free: number;
  used: number;
}
export interface Mark {
  base: number;
  quote: number;
  price: number;
}
interface SideTotals {
  fills: number;
  qty: number;
  cost: number;
}
export interface Experiment {
  number: number;
  status: 'active' | 'discarded';
  startedAt: number;
  startedBy: string;
  initial: Mark;
  totals: {
    created: number;
    cancelled: number;
    completed: number;
    buy: SideTotals;
    sell: SideTotals;
    maker: number;
    taker: number;
    fees: Record<string, number>;
    lastFillAt: number | null;
  };
  endedAt?: number;
  endedBy?: string;
  final?: Mark;
}
export interface Snapshot {
  testnet: boolean;
  demo: boolean;
  base: string;
  quote: string;
  at: number;
  price: number;
  balance: { base: Funds; quote: Funds };
  openOrders: Order[];
  orders: Order[];
  trades: Trade[];
  experiment: Experiment;
  syncing: boolean;
  reset: boolean;
}

/** What the balances are worth, and how much of the change came from the price and how much from the bot. */
export const result = (initial: Mark, now: Mark) => {
  const start = initial.base * initial.price + initial.quote;
  const value = now.base * now.price + now.quote;
  const held = initial.base * now.price + initial.quote; // the same start, without trading
  return { start, value, total: value - start, percent: start ? ((value - start) / start) * 100 : 0, market: held - start, bot: value - held };
};

export class ApiError extends Error {
  constructor(readonly status: number, readonly code: string, detail?: string) {
    super(detail || code);
  }
}

/** What went wrong, said to who is looking: a title and what to do. */
export const problem = (e: ApiError): [string, string] => {
  if (e.status === 401) return ['Sua sessão terminou', 'Entre de novo em znit.io para continuar acompanhando.'];
  if (e.code === 'not-configured') return ['A execução ainda não está conectada', 'Falta configurar o endereço e a chave da API de execução no servidor.'];
  if (e.code === 'exchange') return ['A Binance recusou a consulta', e.message];
  if (e.status === 429) return ['A Binance pediu para esperar', 'Foram consultas demais em pouco tempo. A página tenta de novo sozinha.'];
  return ['Sem resposta do servidor', 'A página tenta de novo sozinha.'];
};

export const api = async <T,>(path: string, body?: unknown): Promise<T> => {
  const res = await fetch(`/api/live/${path}`, body ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : undefined);
  const data = await res.json().catch(() => null);
  if (!res.ok || !data) throw new ApiError(res.status, data?.error || 'unreachable', data?.message);
  return data;
};

const POLL = 5000;

export const useExecution = () => {
  const [snap, setSnap] = useState<Snapshot | null>(null);
  const [via, setVia] = useState<Via>('socket');
  const [past, setPast] = useState<Experiment[]>([]);
  const [error, setError] = useState<ApiError | null>(null);
  const newest = useRef(0);
  const line = useRef<Following<Snapshot> | null>(null);

  const accept = useCallback((s: Snapshot) => {
    // an answer from before a discard can still arrive after it
    if (s.experiment.number < newest.current) return;
    newest.current = s.experiment.number;
    setSnap(s);
    setError(null);
  }, []);

  useEffect(() => {
    const l = follow<Snapshot>({
      path: 'execution',
      every: POLL,
      apart: POLL,
      merge: apply,
      onData: (s, how) => {
        accept(s);
        setVia(how);
      },
      onError: setError,
    });
    line.current = l;
    return l.stop;
  }, [accept]);

  const number = snap?.experiment.number;
  useEffect(() => {
    if (!number) return;
    let stopped = false;
    api<{ experiments: Experiment[] }>('experiments')
      .then((r) => !stopped && setPast(r.experiments.filter((e) => e.number < number)))
      .catch(() => undefined); // the list is secondary: the page works without it
    return () => {
      stopped = true;
    };
  }, [number]);

  const discard = useCallback(
    async (n: number) => {
      try {
        const s = await api<Snapshot>('experiments', { discard: n });
        line.current?.set(s);
        accept(s);
      } catch (e) {
        if (e instanceof ApiError && e.status === 409) line.current?.retry();
        throw e;
      }
    },
    [accept]
  );

  return { snap, via, past, error, discard, retry: () => line.current?.retry() };
};

interface Row {
  id: number;
  time: number;
}
export interface History<T> {
  rows: T[]; // newest first
  from: number; // everything since this moment is in `rows`
  done: boolean;
  loading: boolean;
  failed: boolean;
  more: () => void;
}

/** The list the snapshots bring, kept as it slides, plus the older pages asked for with `more`. */
export const useHistory = <T extends Row>(kind: 'orders' | 'trades', recent: T[] | undefined): History<T> => {
  const kept = useRef(new Map<number, T>());
  const newest = useRef(0);
  const cursor = useRef<number | null | undefined>(undefined);
  const busy = useRef(false);
  const round = useRef(0);
  const [view, setView] = useState<{ rows: T[]; from: number; done: boolean }>({ rows: [], from: Date.now(), done: false });
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);

  const show = useCallback(() => {
    const rows = Array.from(kept.current.values()).sort((a, b) => b.time - a.time || b.id - a.id);
    setView({ rows, from: cursor.current || 0, done: cursor.current === null });
  }, []);

  useEffect(() => {
    if (!recent) return;
    const last = recent.length ? recent[recent.length - 1].id : 0;
    // too long away (or the testnet was wiped): what is kept no longer joins what came, so start over
    const joins = kept.current.size === 0 || (last >= newest.current && recent[0].id <= newest.current);
    if (!joins) {
      kept.current.clear();
      cursor.current = undefined;
      round.current++;
    }
    newest.current = last;
    recent.forEach((r) => kept.current.set(r.id, r));
    // one millisecond later, so others of that same instant are asked for too; repeated ones fall on the same id
    if (cursor.current === undefined) cursor.current = recent.length ? Math.min(...recent.map((r) => r.time)) + 1 : Date.now();
    show();
  }, [recent, show]);

  const more = useCallback(async () => {
    if (busy.current || !cursor.current) return;
    busy.current = true;
    setLoading(true);
    setFailed(false);
    const started = round.current;
    try {
      const page = await api<{ rows: T[]; next: number | null }>(`history?kind=${kind}&before=${cursor.current}`);
      if (started === round.current) {
        page.rows.forEach((r) => !kept.current.has(r.id) && kept.current.set(r.id, r));
        cursor.current = page.next;
        show();
      }
    } catch {
      setFailed(true);
    }
    busy.current = false;
    setLoading(false);
  }, [kind, show]);

  return { ...view, loading, failed, more };
};

/** A candle; time in seconds. */
export interface Candle {
  time: number;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}
export type Level = [price: number, amount: number];
export interface Market {
  live: boolean;
  via: Via;
  last: number;
  change: number; // % in 24h
  high: number;
  low: number;
  volume: number;
  bids: Level[];
  asks: Level[];
}

const M = 60;
const FRAMES: [id: string, seconds: number][] = [['1m', M], ['5m', 5 * M], ['15m', 15 * M], ['1h', 60 * M], ['4h', 240 * M], ['1d', 1440 * M]];
/** The candle that fits the whole experiment in the chart. */
export const frameFor = (startedAt: number): string => {
  const age = (Date.now() - startedAt) / 1000;
  return (FRAMES.find(([, s]) => age / s < 400) || FRAMES[FRAMES.length - 1])[0];
};
const CANDLES = 500;
const levels = (rows: string[][]): Level[] => rows.map((r) => [Number(r[0]), Number(r[1])]);

/** Live market for one symbol. Candles go to `onCandles` (all) and `onCandle` (the last one), not through state. */
export const useMarket = (
  symbol: string | undefined,
  testnet: boolean,
  frame: string,
  onCandles: (c: Candle[]) => void,
  onCandle: (c: Candle) => void
): Market | null => {
  const [market, setMarket] = useState<Market | null>(null);
  const handlers = useRef({ onCandles, onCandle });
  handlers.current = { onCandles, onCandle };

  useEffect(() => {
    if (!symbol) return;
    const rest = testnet ? 'https://testnet.binance.vision' : 'https://data-api.binance.vision';
    const stream = testnet ? 'wss://stream.testnet.binance.vision' : 'wss://data-stream.binance.vision';
    const s = symbol.toLowerCase();
    const next: Market = { live: false, via: 'socket', last: 0, change: 0, high: 0, low: 0, volume: 0, bids: [], asks: [] };
    let stopped = false;
    let dirty = false;
    let loaded = false;
    let fails = 0;
    let retry = 0;
    let ws: WebSocket;

    const fetchCandles = async (limit: number): Promise<Candle[]> => {
      const res = await fetch(`${rest}/api/v3/klines?symbol=${symbol}&interval=${frame}&limit=${limit}`);
      if (!res.ok) throw new Error(String(res.status));
      const rows: (string | number)[][] = await res.json();
      return rows.map((r) => ({ time: Number(r[0]) / 1000, open: Number(r[1]), high: Number(r[2]), low: Number(r[3]), close: Number(r[4]), volume: Number(r[5]) }));
    };
    const candles = async () => {
      const all = await fetchCandles(CANDLES);
      if (stopped) return;
      handlers.current.onCandles(all);
      loaded = true;
    };
    const ticker = async () => {
      const res = await fetch(`${rest}/api/v3/ticker/24hr?symbol=${symbol}`);
      if (!res.ok) throw new Error(String(res.status));
      const d = await res.json();
      return { last: Number(d.lastPrice), change: Number(d.priceChangePercent), high: Number(d.highPrice), low: Number(d.lowPrice), volume: Number(d.volume) };
    };
    // the stream only speaks when something trades, which on the testnet can take a while
    ticker().then(
      (t) => {
        if (next.last) return;
        Object.assign(next, t);
        dirty = true;
      },
      () => undefined
    );
    // the same data by request, while the stream is out
    let asking = 0;
    const ask = async () => {
      window.clearTimeout(asking);
      try {
        if (!document.hidden) {
          const [t, book] = await Promise.all([ticker(), fetch(`${rest}/api/v3/depth?symbol=${symbol}&limit=20`).then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))]);
          // all of them only once: drawing the chart again would undo where it was scrolled to
          if (loaded) (await fetchCandles(2)).forEach((c) => !stopped && handlers.current.onCandle(c));
          else await candles();
          if (stopped || (next.live && next.via === 'socket')) return;
          Object.assign(next, t, { bids: levels(book.bids), asks: levels(book.asks), live: true, via: 'poll' });
          dirty = true;
        }
      } catch {
        if (next.via === 'poll') next.live = false;
        dirty = true;
      }
      if (!stopped && !(next.live && next.via === 'socket')) asking = window.setTimeout(ask, POLL);
    };
    const connect = () => {
      // again after each reconnection, to fill what was missed; without them the chart still draws from here on
      loaded = false;
      candles().catch(() => (loaded = true));
      ws = new WebSocket(`${stream}/stream?streams=${s}@ticker/${s}@depth20/${s}@kline_${frame}`);
      ws.onmessage = (m) => {
        const { stream: name, data } = JSON.parse(m.data);
        fails = 0;
        next.live = true;
        next.via = 'socket';
        window.clearTimeout(asking);
        if (name.endsWith('@ticker')) Object.assign(next, { last: Number(data.c), change: Number(data.P), high: Number(data.h), low: Number(data.l), volume: Number(data.v) });
        else if (name.endsWith('@depth20')) Object.assign(next, { bids: levels(data.bids), asks: levels(data.asks) });
        else if (loaded) handlers.current.onCandle({ time: data.k.t / 1000, open: Number(data.k.o), high: Number(data.k.h), low: Number(data.k.l), close: Number(data.k.c), volume: Number(data.k.v) });
        dirty = true;
      };
      ws.onclose = () => {
        if (stopped) return;
        if (next.via === 'socket') {
          next.live = false;
          dirty = true;
          ask();
        }
        retry = window.setTimeout(connect, Math.min(30000, 1000 * 2 ** fails++));
      };
    };
    connect();
    const flush = window.setInterval(() => {
      if (!dirty || document.hidden) return;
      dirty = false;
      setMarket({ ...next });
    }, 250);
    return () => {
      stopped = true;
      window.clearInterval(flush);
      window.clearTimeout(retry);
      window.clearTimeout(asking);
      ws.close();
    };
  }, [symbol, testnet, frame]);

  return market;
};

/** The last price of a symbol as it changes, at most once every two seconds; null while there is none. */
export const usePrice = (symbol: string | undefined, testnet: boolean): number | null => {
  const [price, setPrice] = useState<number | null>(null);
  useEffect(() => {
    if (!symbol) return;
    let stopped = false;
    let last = 0;
    let fails = 0;
    let retry = 0;
    let ws: WebSocket;
    const connect = () => {
      ws = new WebSocket(`${testnet ? 'wss://stream.testnet.binance.vision' : 'wss://data-stream.binance.vision'}/ws/${symbol.toLowerCase()}@miniTicker`);
      ws.onmessage = (m) => {
        last = Number(JSON.parse(m.data).c);
        fails = 0;
      };
      ws.onclose = () => {
        last = 0;
        if (!stopped) retry = window.setTimeout(connect, Math.min(30000, 1000 * 2 ** fails++));
      };
    };
    connect();
    // without the stream it is null, and the price of the last reading is used
    const flush = window.setInterval(() => !document.hidden && setPrice(last || null), 2000);
    return () => {
      stopped = true;
      window.clearInterval(flush);
      window.clearTimeout(retry);
      ws.close();
    };
  }, [symbol, testnet]);
  return price;
};
