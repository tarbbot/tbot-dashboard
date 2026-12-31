// The execution page's data. The account comes from our API (/api/live, behind the login); price, order book and
// candles come straight from Binance's public streams, which need no key.
import { useCallback, useEffect, useRef, useState } from 'react';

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

const api = async <T,>(path: string, body?: unknown): Promise<T> => {
  const res = await fetch(`/api/live/${path}`, body ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : undefined);
  const data = await res.json().catch(() => null);
  if (!res.ok || !data) throw new ApiError(res.status, data?.error || 'unreachable', data?.message);
  return data;
};

const POLL = 5000;
const MAX_WAIT = 60000;

export const useExecution = () => {
  const [snap, setSnap] = useState<Snapshot | null>(null);
  const [past, setPast] = useState<Experiment[]>([]);
  const [error, setError] = useState<ApiError | null>(null);
  const newest = useRef(0);
  const again = useRef<() => void>(() => undefined);

  const accept = useCallback((s: Snapshot) => {
    // an answer from before a discard can still arrive after it
    if (s.experiment.number < newest.current) return;
    newest.current = s.experiment.number;
    setSnap(s);
    setError(null);
  }, []);

  useEffect(() => {
    let timer = 0;
    let fails = 0;
    let busy = false;
    let stopped = false;
    const run = async () => {
      if (busy || stopped) return;
      busy = true;
      window.clearTimeout(timer);
      try {
        const s = await api<Snapshot>('execution');
        if (!stopped) accept(s);
        fails = 0;
      } catch (e) {
        fails++;
        if (!stopped) setError(e instanceof ApiError ? e : new ApiError(0, 'unreachable'));
      }
      busy = false;
      // nobody is looking at a hidden tab: it catches up when it comes back
      if (!stopped && !document.hidden) timer = window.setTimeout(run, Math.min(MAX_WAIT, POLL * 2 ** Math.max(0, fails - 1)));
    };
    const onShow = () => !document.hidden && run();
    again.current = run;
    document.addEventListener('visibilitychange', onShow);
    run();
    return () => {
      stopped = true;
      window.clearTimeout(timer);
      document.removeEventListener('visibilitychange', onShow);
    };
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
        accept(await api<Snapshot>('experiments', { discard: n }));
      } catch (e) {
        if (e instanceof ApiError && e.status === 409) again.current();
        throw e;
      }
    },
    [accept]
  );

  return { snap, past, error, discard, retry: () => again.current() };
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
    const next: Market = { live: false, last: 0, change: 0, high: 0, low: 0, volume: 0, bids: [], asks: [] };
    let stopped = false;
    let dirty = false;
    let loaded = false;
    let fails = 0;
    let retry = 0;
    let ws: WebSocket;

    const candles = async () => {
      const res = await fetch(`${rest}/api/v3/klines?symbol=${symbol}&interval=${frame}&limit=${CANDLES}`);
      if (!res.ok) throw new Error(String(res.status));
      const rows: (string | number)[][] = await res.json();
      if (stopped) return;
      handlers.current.onCandles(rows.map((r) => ({ time: Number(r[0]) / 1000, open: Number(r[1]), high: Number(r[2]), low: Number(r[3]), close: Number(r[4]), volume: Number(r[5]) })));
      loaded = true;
    };
    // the stream only speaks when something trades, which on the testnet can take a while
    const today = async () => {
      const res = await fetch(`${rest}/api/v3/ticker/24hr?symbol=${symbol}`);
      const d = await res.json();
      if (!res.ok || next.last) return;
      Object.assign(next, { last: Number(d.lastPrice), change: Number(d.priceChangePercent), high: Number(d.highPrice), low: Number(d.lowPrice), volume: Number(d.volume) });
      dirty = true;
    };
    today().catch(() => undefined);
    const connect = () => {
      // again after each reconnection, to fill what was missed; without them the chart still draws from here on
      loaded = false;
      candles().catch(() => (loaded = true));
      ws = new WebSocket(`${stream}/stream?streams=${s}@ticker/${s}@depth20/${s}@kline_${frame}`);
      ws.onmessage = (m) => {
        const { stream: name, data } = JSON.parse(m.data);
        fails = 0;
        next.live = true;
        if (name.endsWith('@ticker')) Object.assign(next, { last: Number(data.c), change: Number(data.P), high: Number(data.h), low: Number(data.l), volume: Number(data.v) });
        else if (name.endsWith('@depth20')) Object.assign(next, { bids: levels(data.bids), asks: levels(data.asks) });
        else if (loaded) handlers.current.onCandle({ time: data.k.t / 1000, open: Number(data.k.o), high: Number(data.k.h), low: Number(data.k.l), close: Number(data.k.c), volume: Number(data.k.v) });
        dirty = true;
      };
      ws.onclose = () => {
        if (stopped) return;
        next.live = false;
        dirty = true;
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
      ws.close();
    };
  }, [symbol, testnet, frame]);

  return market;
};
