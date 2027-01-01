// The real market, straight from Binance's public data: the same for every account, and without a key.
import { useEffect, useRef, useState } from 'react';
import { Candle } from './live';

export const COINS: [symbol: string, name: string][] = [
  ['BTC', 'Bitcoin'],
  ['ETH', 'Ethereum'],
  ['BNB', 'BNB'],
  ['SOL', 'Solana'],
  ['XRP', 'XRP'],
  ['ADA', 'Cardano'],
  ['DOGE', 'Dogecoin'],
  ['AVAX', 'Avalanche'],
  ['LINK', 'Chainlink'],
  ['LTC', 'Litecoin'],
];
const REST = 'https://data-api.binance.vision/api/v3';
const STREAM = 'wss://data-stream.binance.vision/stream?streams=';
const POLL = 10000;

export interface Ticker {
  last: number;
  change: number; // % in 24h
  high: number;
  low: number;
  volume: number; // in the quote
}

/** The last 24 hours of every coin, by its symbol; null until the first answer. */
export const useTickers = () => {
  const [rows, setRows] = useState<Record<string, Ticker> | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    const now: Record<string, Ticker> = {};
    const coinOf = (pair: string) => pair.slice(0, -4);
    let stopped = false;
    let live = false;
    let dirty = false;
    let fails = 0;
    let retry = 0;
    let asking = 0;
    let ws: WebSocket;
    const ask = async () => {
      window.clearTimeout(asking);
      try {
        if (!document.hidden) {
          const res = await fetch(`${REST}/ticker/24hr?symbols=${encodeURIComponent(JSON.stringify(COINS.map(([c]) => `${c}USDT`)))}`);
          if (!res.ok) throw new Error(String(res.status));
          const list: Record<string, string>[] = await res.json();
          list.forEach((d) => (now[coinOf(d.symbol)] = { last: Number(d.lastPrice), change: Number(d.priceChangePercent), high: Number(d.highPrice), low: Number(d.lowPrice), volume: Number(d.quoteVolume) }));
          dirty = true;
          if (!stopped) setFailed(false);
        }
      } catch {
        if (!stopped && !live) setFailed(true);
      }
      if (!stopped && !live) asking = window.setTimeout(ask, POLL);
    };
    const connect = () => {
      ws = new WebSocket(STREAM + COINS.map(([c]) => `${c.toLowerCase()}usdt@ticker`).join('/'));
      ws.onmessage = (m) => {
        const { data: d } = JSON.parse(m.data);
        live = true;
        fails = 0;
        now[coinOf(d.s)] = { last: Number(d.c), change: Number(d.P), high: Number(d.h), low: Number(d.l), volume: Number(d.q) };
        dirty = true;
      };
      ws.onclose = () => {
        if (stopped) return;
        live = false;
        ask(); // by request, until it is back
        retry = window.setTimeout(connect, Math.min(30000, 1000 * 2 ** fails++));
      };
    };
    ask(); // all of them at once: the stream tells each as it changes
    connect();
    const flush = window.setInterval(() => {
      if (!dirty || document.hidden) return;
      dirty = false;
      setRows({ ...now });
      setFailed(false);
    }, 1000);
    return () => {
      stopped = true;
      window.clearInterval(flush);
      window.clearTimeout(retry);
      window.clearTimeout(asking);
      ws.close();
    };
  }, []);
  return { rows, failed };
};

const DAY = 86400000;
const WINDOW = 30; // days the volatility looks at

/** What a year of days says, at the price of now. Null where there are not enough days. */
export const daily = (days: Candle[], price: number) => {
  const high = Math.max(...days.map((d) => d.high));
  const low = Math.min(...days.map((d) => d.low));
  const ago = (n: number) => days[days.length - 1 - n]?.close;
  const moves = days.slice(-WINDOW - 1).flatMap((d, i, all) => (i ? [Math.log(d.close / all[i - 1].close)] : []));
  const mean = moves.reduce((a, v) => a + v, 0) / moves.length;
  return {
    changes: ([[7, '7 dias'], [30, '30 dias'], [90, '90 dias'], [365, '1 ano']] as [number, string][]).map(([n, name]) => ({ name, percent: ago(n) ? (price / ago(n) - 1) * 100 : null })),
    high,
    low,
    fromHigh: (price / high - 1) * 100,
    volatility: moves.length < WINDOW ? null : Math.sqrt(moves.reduce((a, v) => a + (v - mean) ** 2, 0) / (moves.length - 1)) * Math.sqrt(365) * 100,
  };
};

/** A year of days of one coin; null while loading. */
export const useYear = (coin: string) => {
  const kept = useRef<Record<string, { at: number; days: Candle[] }>>({});
  const [year, setYear] = useState<{ coin: string; days: Candle[] } | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let stopped = false;
    setFailed(false);
    const was = kept.current[coin];
    if (was && Date.now() - was.at < DAY / 24) {
      setYear({ coin, days: was.days });
      return;
    }
    fetch(`${REST}/klines?symbol=${coin}USDT&interval=1d&timeZone=-3&limit=366`)
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
      .then((rows: (string | number)[][]) => {
        const days = rows.map((r) => ({ time: Number(r[0]) / 1000, open: Number(r[1]), high: Number(r[2]), low: Number(r[3]), close: Number(r[4]), volume: Number(r[5]) }));
        kept.current[coin] = { at: Date.now(), days };
        if (!stopped) setYear({ coin, days });
      })
      .catch(() => !stopped && setFailed(true));
    return () => {
      stopped = true;
    };
  }, [coin]);
  return { days: year?.coin === coin ? year.days : null, failed };
};
