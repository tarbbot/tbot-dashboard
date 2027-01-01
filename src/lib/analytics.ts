// What the Analytics and Relatórios pages say, worked out from the account's days and the experiments. All pure.
import { Day } from './account';
import { Experiment, Mark, result } from './live';

export const sum = (list: number[]) => list.reduce((s, v) => s + v, 0);
const addFees = (list: Record<string, number>[]) => {
  const all: Record<string, number> = {};
  list.forEach((fees) => Object.entries(fees).forEach(([asset, v]) => (all[asset] = (all[asset] || 0) + v)));
  return all;
};

export const WEEKDAYS = ['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom'];
const weekday = (date: string) => (new Date(`${date}T12:00:00`).getDay() + 6) % 7;

/** The last `wanted` days. The first one shown is only where the count starts. */
export const analyse = (all: Day[], wanted: number) => {
  const days = all.slice(-wanted - 1);
  const first = days[0];
  const last = days[days.length - 1];
  const counted = days.slice(1);
  const held = days.map((d) => first.value + first.base * (d.close - first.close)); // the same start, without trading

  let peak = first;
  let worst = { percent: 0, from: first.date, to: first.date };
  const fall = days.map((d) => {
    if (d.value > peak.value) peak = d;
    const percent = (d.value / peak.value - 1) * 100;
    if (percent < worst.percent) worst = { percent, from: peak.date, to: d.date };
    return percent;
  });

  const hours = Array.from({ length: 24 }, (_, h) => sum(counted.map((d) => d.hours?.[h] || 0)));
  const week = WEEKDAYS.map((_, w) => {
    const same = counted.filter((d) => weekday(d.date) === w);
    return { days: same.length, average: same.length ? sum(same.map((d) => d.realized)) / same.length : 0 };
  });

  const byResult = counted.slice().sort((a, b) => a.realized - b.realized);
  const fills = sum(counted.map((d) => d.fills));
  const sells = sum(counted.map((d) => d.sells));
  return {
    days,
    held,
    fall,
    worst,
    hours,
    week,
    total: last.value - first.value,
    percent: (last.value / first.value - 1) * 100,
    market: held[held.length - 1] - first.value,
    bot: last.value - held[held.length - 1],
    realized: sum(counted.map((d) => d.realized)),
    volume: sum(counted.map((d) => d.buy + d.sell)),
    fills,
    sells,
    maker: fills ? (sum(counted.map((d) => d.maker)) / fills) * 100 : null,
    winRate: sells ? (sum(counted.map((d) => d.wins)) / sells) * 100 : null,
    fees: addFees(counted.map((d) => d.fees)),
    gains: counted.filter((d) => d.realized > 0).length,
    losses: counted.filter((d) => d.realized < 0).length,
    best: byResult[byResult.length - 1] as Day | undefined,
    lowest: byResult[0] as Day | undefined,
  };
};

export interface Closing {
  key: string; // 2026-12-31, or 2026-12
  from: string;
  to: string;
  open: number;
  close: number;
  change: number;
  percent: number;
  price: number; // of the base, at the end
  move: number; // of the price, in percent
  market: number; // what the price alone would have done to the balance it opened with
  bot: number; // the rest
  realized: number;
  buy: number;
  sell: number;
  fills: number;
  sells: number;
  wins: number;
  fees: Record<string, number>;
}

const closing = (key: string, before: Day, days: Day[]): Closing => {
  const last = days[days.length - 1];
  const market = before.base * (last.close - before.close);
  const of = (k: 'realized' | 'buy' | 'sell' | 'fills' | 'sells' | 'wins') => sum(days.map((d) => d[k]));
  return {
    key,
    from: days[0].date,
    to: last.date,
    open: before.value,
    close: last.value,
    change: last.value - before.value,
    percent: (last.value / before.value - 1) * 100,
    price: last.close,
    move: (last.close / before.close - 1) * 100,
    market,
    bot: last.value - before.value - market,
    realized: of('realized'),
    buy: of('buy'),
    sell: of('sell'),
    fills: of('fills'),
    sells: of('sells'),
    wins: of('wins'),
    fees: addFees(days.map((d) => d.fees)),
  };
};

/** One line per day or month between two dates, both included, the latest first, and all of them together. */
export const closings = (all: Day[], by: 'day' | 'month', from: string, to: string): { rows: Closing[]; whole: Closing | null } => {
  const groups = new Map<string, number[]>();
  // the first day is the balance before the first fill: there is nothing to compare it with
  all.forEach((d, i) => {
    if (!i || d.date < from || d.date > to) return;
    const key = by === 'day' ? d.date : d.date.slice(0, 7);
    groups.set(key, [...(groups.get(key) || []), i]);
  });
  const rows = Array.from(groups, ([key, at]) => closing(key, all[at[0] - 1], at.map((i) => all[i])));
  const at = Array.from(groups.values()).flat();
  return { rows: rows.reverse(), whole: at.length ? closing('total', all[at[0] - 1], at.map((i) => all[i])) : null };
};

/** An experiment with its result: up to now while it runs, up to its end after that. */
export const told = (e: Experiment, now: Mark, at: number) => {
  const end = e.status === 'active' ? now : e.final;
  const t = e.totals;
  const fills = t.buy.fills + t.sell.fills;
  const closed = t.completed + t.cancelled;
  const r = end ? result(e.initial, end) : null; // none when the testnet was wiped before the end
  return {
    ...e,
    until: e.endedAt ?? at,
    result: r,
    botPercent: r && r.start ? (r.bot / r.start) * 100 : null,
    fills,
    maker: fills ? (t.maker / fills) * 100 : null,
    cancelled: closed ? (t.cancelled / closed) * 100 : null,
    volume: t.buy.cost + t.sell.cost,
  };
};
export type Told = ReturnType<typeof told>;

/** How many lines lost money, and in how many of them the price took more than the bot did. */
export const losses = (rows: Closing[]) => {
  const lost = rows.filter((r) => r.change <= -0.005);
  return { lost: lost.length, byPrice: lost.filter((r) => r.market < r.bot).length };
};

export interface PricePoint {
  date: string | null; // null at the start
  price: number; // of the market
  gain: number; // what trading brought, against standing still
  effective: number;
}
/**
 * What each coin of the start would have cost, counting what the bot did: at every moment the base goes back to the
 * amount it started with, at the price of then, and the quote left over or missing is shared among those coins. It
 * falls when the bot gains over standing still and rises when it loses, which a plain average cost does not do.
 * Null when it started without the base.
 */
export const effectivePrice = (start: Mark, days: Day[], end?: Mark): PricePoint[] | null => {
  if (!(start.base > 0)) return null;
  const at = (date: string | null, now: Mark): PricePoint => {
    const gain = now.quote - start.quote + (now.base - start.base) * now.price;
    return { date, price: now.price, gain, effective: start.price - gain / start.base };
  };
  const points = days.map((d) => at(d.date, { base: d.base, quote: d.value - d.base * d.close, price: d.close }));
  if (end && points.length) points[points.length - 1] = at(points[points.length - 1].date, end);
  return [at(null, start), ...points];
};
/** The days of an experiment, in Brasilia, as the account's are. The last one is closed by its end, when it has one. */
export const experimentPrice = (e: Experiment, days: Day[]) => {
  const dateOf = (ms: number) => new Date(ms).toLocaleDateString('sv-SE', { timeZone: 'America/Sao_Paulo' });
  const to = e.endedAt ? dateOf(e.endedAt) : '9999';
  return effectivePrice(e.initial, days.filter((d) => d.date >= dateOf(e.startedAt) && d.date <= to), e.final);
};

/** For a spreadsheet in Portuguese: semicolons between cells and a comma in the numbers. */
export const toCsv = (rows: (string | number)[][]): string => {
  const cell = (v: string | number) => {
    if (typeof v === 'number') return String(Math.round(v * 1e8) / 1e8).replace('.', ',');
    const safe = /^[=+\-@\t\r]/.test(v) ? `'${v}` : v; // text is never run as a formula
    return /[";\n\r]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
  };
  return `\ufeff${rows.map((r) => r.map(cell).join(';')).join('\r\n')}\r\n`;
};
