// The dashboard's real data: what the exchange says about the account, turned into what the panels show.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { bands, DAYS, Part, Period, PortfolioData, WINDOWS } from '../data/portfolio';
import { sectorOf } from '../data/sectors';
import { follow, Following } from './follow';
import { ApiError, Funds, usePrice } from './live';

export interface Day {
  date: string; // in Brasilia
  close: number;
  value: number; // both coins of the pair at the end of the day, in the quote
  base: number; // how much of the base was held then
  average?: number; // what the base held had cost, each
  realized: number; // what the sales made over the average cost
  buy: number;
  sell: number;
  wins: number;
  sells: number;
  fills: number;
  maker: number;
  fees: Record<string, number>;
  hours?: number[]; // `realized` by hour, in the days with sales
}
export interface Account {
  syncing: false;
  testnet: boolean;
  demo: boolean;
  base: string;
  quote: string;
  at: number;
  price: number;
  balance: { base: Funds; quote: Funds };
  openOrders: number;
  assets: { asset: string; amount: number; value: number }[]; // the largest first
  days: Day[];
  market: { date: string; close: number }[]; // the real market's closes, also for a testnet account
  volume24h: number;
  volumeBefore: number;
  lastFillAt: number | null;
}

const POLL = 30000;

/** The account while `on`: told by the stream, or read every half minute, with the price of now in between. */
export const useAccount = (on: boolean) => {
  const [read, setRead] = useState<Account | null>(null);
  const [error, setError] = useState<ApiError | null>(null);
  const line = useRef<Following<Account> | null>(null);

  useEffect(() => {
    if (!on) return;
    const l = follow<Account>({
      path: 'portfolio',
      every: POLL,
      apart: 15000,
      partial: (a) => (a as { syncing: boolean }).syncing, // a long history is read in parts
      onData: (a) => {
        setRead(a);
        setError(null);
      },
      onError: setError,
    });
    line.current = l;
    return l.stop;
  }, [on]);

  const price = usePrice(on && read ? read.base + read.quote : undefined, !!read?.testnet);
  const account = useMemo(() => (read && price ? atPrice(read, price) : read), [read, price]);
  return { account, error, retry: useCallback(() => line.current?.retry(), []) };
};

/** The same balances at another price: today's value and what the coin is worth change, the past does not. */
const atPrice = (a: Account, price: number): Account => {
  const base = a.balance.base.free + a.balance.base.used;
  const quote = a.balance.quote.free + a.balance.quote.used;
  return {
    ...a,
    price,
    assets: a.assets.map((x) => (x.asset === a.base ? { ...x, value: x.amount * price } : x)).sort((x, y) => y.value - x.value),
    days: a.days.map((d, i) => (i === a.days.length - 1 ? { ...d, close: price, value: base * price + quote } : d)),
  };
};

const NAMED = 5;
const sum = (list: number[]) => list.reduce((s, v) => s + v, 0);
const noon = (date: string) => new Date(`${date}T12:00:00`);

export const fromAccount = (a: Account, period: Period): PortfolioData => {
  const wanted = DAYS[period];
  const days = a.days.slice(-wanted - 1);
  const last = days.length - 1;
  const value = days.map((d) => d.value);
  const dailyResult = days.map((d, i) => (i ? d.realized : 0)); // the first point is where the count starts
  let total = 0;
  const result = dailyResult.map((r) => (total += r));

  const everything = sum(a.assets.map((x) => x.value)) || 1;
  const part = (name: string, v: number, of: number): Part => ({ name, value: v, percentage: of ? Math.round((v / of) * 1000) / 10 : 0 });
  const bySector = new Map<string, number>();
  a.assets.forEach((x) => bySector.set(sectorOf(x.asset), (bySector.get(sectorOf(x.asset)) || 0) + x.value));
  const rest = sum(a.assets.slice(NAMED).map((x) => x.value));

  const now = value[last];
  const since = (n: number) => {
    const from = a.days[a.days.length - 1 - n];
    return { portfolio: (now / from.value - 1) * 100, benchmark: (a.price / from.close - 1) * 100 };
  };
  const age = a.days.length - 1;
  const month = a.days.slice(-30);
  const sells = sum(month.map((d) => d.sells));
  const closes = a.market.map((m) => m.close);
  const shown = Math.min(wanted + 1, closes.length);
  const traded = days.slice(1);
  const pair = `${a.base}/${a.quote}`;

  return {
    mock: a.demo,
    currency: a.quote,
    dates: days.map((d) => noon(d.date)),
    value,
    onlyBtc: days.map((d) => (value[0] * d.close) / days[0].close),
    dailyResult,
    result,
    btc: { dates: a.market.slice(-shown).map((m) => noon(m.date)), price: closes.slice(-shown), ...bands(closes, shown) },
    total: now,
    change: (now / value[0] - 1) * 100,
    assetCount: a.assets.length,
    composition: [...a.assets.slice(0, NAMED).map((x) => part(x.asset, x.value, everything)), ...(a.assets.length > NAMED ? [part('Outros', rest, everything)] : [])],
    capital: [
      part('Em posições', a.balance.base.free * a.price, now),
      part('Em ordens abertas', a.balance.base.used * a.price + a.balance.quote.used, now),
      part('Livre', a.balance.quote.free, now),
    ],
    sectors: Array.from(bySector, ([name, v]) => part(name, v, everything)).sort((x, y) => Number(x.name === 'Outros') - Number(y.name === 'Outros') || y.value - x.value),
    volume: [
      { symbol: 'Compras', pair, value: sum(traded.map((d) => d.buy)) },
      { symbol: 'Vendas', pair, value: sum(traded.map((d) => d.sell)) },
    ],
    performance: [...WINDOWS.filter((w) => w.days < age).map((w) => ({ period: w.period, ...since(w.days) })), { period: 'Início', ...since(age) }],
    stats: { volume24h: a.volume24h, volumeBefore: a.volumeBefore, openOrders: a.openOrders, lastFillAt: a.lastFillAt, sells, winRate: sells ? (sum(month.map((d) => d.wins)) / sells) * 100 : null },
    account: { pair, everything, startedAt: noon(a.days[0].date), whole: wanted < a.days.length },
  };
};
