import { Day } from './account';
import { analyse, closings, effectivePrice, experimentPrice, losses, told, toCsv } from './analytics';
import { Experiment } from './live';

const day = (date: string, more: Partial<Day>): Day => ({ date, close: 100, value: 1000, base: 5, realized: 0, buy: 0, sell: 0, wins: 0, sells: 0, fills: 0, maker: 0, fees: {}, ...more });
const hours = (at: Record<number, number>) => Array.from({ length: 24 }, (_, h) => at[h] || 0);
// starts with 5 BTC at 100 and 500 USDT
const days = [
  day('2026-12-30', {}),
  day('2026-12-31', { close: 110, value: 1060, realized: 10, sell: 200, sells: 2, wins: 1, fills: 3, maker: 3, fees: { BTC: 0.1 }, hours: hours({ 9: 15, 10: -5 }) }),
  day('2027-01-01', { close: 90, value: 954, realized: -4, buy: 50, sell: 30, sells: 1, fills: 2, maker: 1, fees: { BTC: 0.2, USDT: 1 }, hours: hours({ 9: -4 }) }),
  day('2027-01-02', { close: 90, value: 960 }),
];

test('splits the change between the price and the bot', () => {
  const a = analyse(days, 30);
  expect(a.held).toEqual([1000, 1050, 950, 950]);
  expect([a.total, a.market, a.bot]).toEqual([-40, -50, 10]);
  expect(a.market + a.bot).toBeCloseTo(a.total);
});

test('the largest fall goes from the peak to the lowest point after it', () => {
  const { worst, fall } = analyse(days, 30);
  expect(worst).toMatchObject({ from: '2026-12-31', to: '2027-01-01' });
  expect(worst.percent).toBeCloseTo(-10);
  expect(fall[1]).toBe(0);
});

test('the day the count starts from is not counted', () => {
  const a = analyse(days, 2); // starts at 31/12
  expect(a.realized).toBe(-4);
  expect(a.hours[9]).toBe(-4);
  expect([a.fills, a.maker, a.winRate]).toEqual([2, 50, 0]);
});

test('hours and weekdays add up to what was realized', () => {
  const a = analyse(days, 30);
  expect(a.hours.reduce((s, v) => s + v, 0)).toBe(a.realized);
  expect(a.week[3]).toEqual({ days: 1, average: 10 }); // a Thursday
  expect(a.week[6]).toEqual({ days: 0, average: 0 });
  expect(a.fees.BTC).toBeCloseTo(0.3);
});

test('closings join: each opens where the one before closed, and they add up to the total', () => {
  for (const by of ['day', 'month'] as const) {
    const { rows, whole } = closings(days, by, '2026-12-30', '2027-01-02');
    expect(rows.map((r) => r.key)).toEqual(by === 'day' ? ['2027-01-02', '2027-01-01', '2026-12-31'] : ['2027-01', '2026-12']);
    rows.slice(1).forEach((r, i) => expect(r.close).toBe(rows[i].open));
    expect(rows.reduce((s, r) => s + r.change, 0)).toBeCloseTo(whole!.change);
    expect(rows.reduce((s, r) => s + r.realized, 0)).toBe(whole!.realized);
  }
  expect(closings(days, 'day', '2027-01-01', '2027-01-01').whole).toMatchObject({ open: 1060, close: 954 });
  expect(closings(days, 'day', '2027-01-02', '2027-01-01')).toEqual({ rows: [], whole: null });
});

test('an experiment is told up to now, up to its end, or without a result after a wipe', () => {
  const side = { fills: 1, qty: 1, cost: 100 };
  const e: Experiment = { number: 1, status: 'active', startedAt: 0, startedBy: '', initial: { base: 1, quote: 100, price: 100 }, totals: { created: 4, cancelled: 3, completed: 1, buy: side, sell: side, maker: 1, taker: 1, fees: {}, lastFillAt: null } };
  const now = { base: 1, quote: 110, price: 120 };
  const live = told(e, now, 50);
  expect(live.result).toMatchObject({ total: 30, market: 20, bot: 10 });
  expect([live.until, live.botPercent, live.maker, live.cancelled]).toEqual([50, 5, 50, 75]);
  expect(told({ ...e, status: 'discarded', endedAt: 20, final: e.initial }, now, 50)).toMatchObject({ until: 20, result: { total: 0 } });
  expect(told({ ...e, status: 'discarded', endedAt: 20 }, now, 50).result).toBeNull();
});

test('the file opens in a spreadsheet in Portuguese and runs no formula', () => {
  expect(toCsv([['Data', 'Valor'], ['2026-12-31', -1234.5], ['=1+1', 'a;"b"']])).toBe('\ufeffData;Valor\r\n2026-12-31;-1234,5\r\n\'=1+1;"a;""b"""\r\n');
});

test('the effective price falls only with what trading gains, whatever the market does', () => {
  const start = { base: 2, quote: 100, price: 100 };
  // stood still while the price fell; sold one at 110 and bought it back at 90; holds one less at 120
  const p = effectivePrice(start, [day('2027-01-01', { base: 2, close: 50, value: 200 }), day('2027-01-02', { base: 2, close: 90, value: 300 }), day('2027-01-03', { base: 1, close: 120, value: 330 })])!;
  expect(p.map((x) => x.gain)).toEqual([0, 0, 20, -10]);
  expect(p.map((x) => x.effective)).toEqual([100, 100, 90, 105]);
  // the same as the result's effect of the bot
  expect(p[3].gain).toBe(analyse([day('2027-01-02', { base: 2, close: 100, value: 300 }), day('2027-01-03', { base: 1, close: 120, value: 330 })], 30).bot);
  expect(effectivePrice({ ...start, base: 0 }, days)).toBeNull();
});

test('an experiment is counted from its day in Brasilia to its end', () => {
  const e = { startedAt: Date.UTC(2027, 0, 1, 1), initial: { base: 5, quote: 500, price: 100 } } as Experiment; // still the 31st
  expect(experimentPrice(e, days)!.map((x) => x.date)).toEqual([null, '2026-12-31', '2027-01-01', '2027-01-02']);
  const over = experimentPrice({ ...e, endedAt: Date.UTC(2027, 0, 1, 15), final: { base: 5, quote: 510, price: 95 } }, days)!;
  expect(over.map((x) => x.date)).toEqual([null, '2026-12-31', '2027-01-01']);
  expect(over[2]).toMatchObject({ price: 95, gain: 10, effective: 98 });
});

test('a closing says how much came from the price and how much from the bot', () => {
  const list = [
    day('2027-01-01', { base: 2, close: 100, value: 300 }),
    day('2027-01-02', { base: 1, close: 90, value: 285 }), // the price took 20 and the bot made 5
    day('2027-01-03', { base: 1, close: 91, value: 280 }), // the price gave 1 and the bot lost 6
  ];
  const { rows, whole } = closings(list, 'day', '2027-01-01', '2027-01-03');
  expect(rows.map((r) => [r.price, r.market, r.bot])).toEqual([[91, 1, -6], [90, -20, 5]]);
  rows.forEach((r) => expect(r.market + r.bot).toBeCloseTo(r.change));
  expect(whole).toMatchObject({ market: -18, bot: -2, change: -20 }); // from the start, as in Analytics
  expect(whole!.bot).toBe(analyse(list, 30).bot);
  expect(losses(rows)).toEqual({ lost: 2, byPrice: 1 });
});
