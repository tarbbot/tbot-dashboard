// What the panels show, and the demo data used when the exchange cannot be read (lib/account.ts has the real one):
// one crypto portfolio and one year of its days. Every panel reads from here, so their figures agree:
// sectors are the sum of their assets, and the growth, the comparison and the year's performance share one history.
export type Period = '7D' | '15D' | '30D' | '90D' | '180D' | '1Y';
export const PERIODS: Period[] = ['7D', '15D', '30D', '90D', '180D', '1Y'];
export const PERIOD_LABEL: Record<Period, string> = {
  '7D': '7 dias',
  '15D': '15 dias',
  '30D': '30 dias',
  '90D': '90 dias',
  '180D': '180 dias',
  '1Y': '1 ano',
};
export const DAYS: Record<Period, number> = { '7D': 7, '15D': 15, '30D': 30, '90D': 90, '180D': 180, '1Y': 365 };

export interface Part { name: string; value: number; percentage: number }
export interface Volume { symbol: string; pair: string; value: number }
export interface PerformancePoint { period: string; portfolio: number; benchmark: number }

export interface PortfolioData {
  mock: boolean;
  currency: string; // BRL, USDT
  dates: Date[];
  value: number[]; // the portfolio, day by day
  onlyBtc: number[]; // the same money, had it all been in BTC since the first day of the period
  dailyResult: number[]; // what the operations of each day made or lost
  result: number[]; // the same, added up since the first day
  btc: { dates: Date[]; price: number[]; lo: number[]; hi: number[] }; // price in USDT and its 20-day band
  total: number;
  change: number; // percent over the period
  assetCount: number;
  composition: Part[];
  capital: Part[]; // where the money is now: held, waiting in orders, or free
  sectors: Part[];
  volume: Volume[];
  performance: PerformancePoint[]; // the last one is the longest
  stats?: { volume24h: number; volumeBefore: number; openOrders: number; lastFillAt: number | null; sells: number; winRate: number | null };
  account?: {
    pair: string;
    everything: number; // every coin in the account, also those the bot does not trade
    startedAt: Date;
    whole: boolean; // the account is older than the period
  };
}

const TOTAL = 458460; // R$
const DAILY_VOLUME = 2800000; // R$
const BTC_PRICE = 51300; // USDT

// share: percent of the portfolio. flow: percent of the volume traded.
const ASSETS = [
  { symbol: 'BTC', sector: 'Layer 1', pair: 'BTC/USDT', share: 30, flow: 31 },
  { symbol: 'ETH', sector: 'Layer 1', pair: 'ETH/USDT', share: 18, flow: 22 },
  { symbol: 'USDT', sector: 'Stablecoins', pair: 'USDT/BRL', share: 16, flow: 12 },
  { symbol: 'SOL', sector: 'Layer 1', pair: 'SOL/USDT', share: 10, flow: 15 },
  { symbol: 'ONDO', sector: 'RWA', pair: 'ONDO/USDT', share: 9, flow: 5 },
  { symbol: 'AAVE', sector: 'DeFi', pair: 'AAVE/USDT', share: 7, flow: 6 },
  { symbol: 'LINK', sector: 'Infraestrutura', pair: 'LINK/USDT', share: 6, flow: 6 },
  { symbol: 'IMX', sector: 'NFT e jogos', pair: 'IMX/USDT', share: 4, flow: 3 },
];
const NAMED = 5; // assets named in the composition; the rest go together as "Outros"

export const WINDOWS = [
  { period: '1D', days: 1 },
  { period: '1W', days: 7 },
  { period: '1M', days: 30 },
  { period: '3M', days: 90 },
  { period: '6M', days: 180 },
  { period: '1Y', days: 365 },
];
const BAND_DAYS = 20;

// Deterministic, so a reload never reshuffles the charts.
const random = (seed: number) => () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const bell = (next: () => number) => next() + next() + next() + next() - 2; // about normal, deviation 0.58

// One year of days, plus the ones the first band needs. The last entry is today.
const history = (() => {
  const next = random(6351);
  const btc = [1];
  const value = [1];
  const result = [0];
  for (let i = 1; i < 366 + BAND_DAYS; i++) {
    const b = 0.0009 + bell(next) * 0.034;
    btc.push(btc[i - 1] * (1 + b));
    value.push(value[i - 1] * (1 + 0.0006 + b * 0.55 + bell(next) * 0.011));
    result.push(Math.round(250 + bell(next) * 880));
  }
  const end = btc.length - 1;
  return { btc: btc.map((v) => (v / btc[end]) * BTC_PRICE), value: value.map((v) => (v / value[end]) * TOTAL), result };
})();

const dayBefore = (days: number) => {
  const d = new Date();
  d.setHours(12, 0, 0, 0);
  d.setDate(d.getDate() - days);
  return d;
};
const growth = (a: number[], days: number) => (a[a.length - 1] / a[a.length - 1 - days] - 1) * 100;

/** Twice the deviation of the last 20 days around their mean, for the last `count` days. */
export const bands = (closes: number[], count: number) => {
  const out = { lo: [] as number[], hi: [] as number[] };
  for (let i = closes.length - count; i < closes.length; i++) {
    const w = closes.slice(Math.max(0, i - BAND_DAYS + 1), i + 1);
    const mean = w.reduce((s, v) => s + v, 0) / w.length;
    const dev = Math.sqrt(w.reduce((s, v) => s + (v - mean) ** 2, 0) / w.length);
    out.lo.push(mean - 2 * dev);
    out.hi.push(mean + 2 * dev);
  }
  return out;
};

export function buildPortfolio(period: Period): PortfolioData {
  const days = DAYS[period];
  const first = history.value.length - 1 - days;
  const value = history.value.slice(first);
  const price = history.btc.slice(first);
  const dailyResult = [0, ...history.result.slice(first + 1)]; // the first point is where the count starts
  let sum = 0;
  const result = dailyResult.map((r) => (sum += r));

  const dates = value.map((_, i) => dayBefore(days - i));
  const part = (name: string, percentage: number): Part => ({ name, percentage, value: (TOTAL * percentage) / 100 });
  const share = (list: typeof ASSETS) => list.reduce((s, a) => s + a.share, 0);
  const sectors = Array.from(new Set(ASSETS.map((a) => a.sector)))
    .map((name) => part(name, share(ASSETS.filter((a) => a.sector === name))))
    .sort((a, b) => b.value - a.value);

  return {
    mock: true,
    currency: 'BRL',
    dates,
    value,
    onlyBtc: price.map((p) => (value[0] * p) / price[0]),
    dailyResult,
    result,
    btc: { dates, price, ...bands(history.btc, price.length) },
    total: TOTAL,
    change: growth(history.value, days),
    assetCount: ASSETS.length,
    composition: [...ASSETS.slice(0, NAMED).map((a) => part(a.symbol, a.share)), part('Outros', share(ASSETS.slice(NAMED)))],
    // free is what sits in stablecoins, so it matches the sectors
    capital: [part('Em posições', 62), part('Em ordens abertas', 22), part('Livre', share(ASSETS.filter((a) => a.sector === 'Stablecoins')))],
    sectors,
    volume: ASSETS.map((a) => ({ symbol: a.symbol, pair: a.pair, value: (DAILY_VOLUME * days * a.flow) / 100 })),
    performance: WINDOWS.map((w) => ({ period: w.period, portfolio: growth(history.value, w.days), benchmark: growth(history.btc, w.days) })),
  };
}
