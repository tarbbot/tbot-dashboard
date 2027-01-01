import { Account, Day } from './account';
import { clean } from './prefs';
import { position } from './position';
import { daily } from './market';

const day = (more: Partial<Day>) => ({ date: '2027-01-01', realized: 0, ...more } as Day);
const account = (more: Partial<Account>) => ({ price: 120, balance: { base: { free: 1, used: 1 }, quote: { free: 50, used: 10 } }, days: [day({ realized: 30, average: 90 }), day({ realized: -10, average: 100 })], ...more } as Account);

test('the gain not taken yet, and the price that undoes what was made', () => {
  const p = position(account({}));
  expect(p).toMatchObject({ amount: 2, cash: 60, worth: 240, average: 100, realized: 20, open: 40, even: 90 });
  expect(p.openPercent).toBeCloseTo(20);
  // at that price, what is held lost exactly what the sales had made
  expect(p.amount * (p.even! - p.average!) + p.realized).toBeCloseTo(0);
});

test('without the coin, or without its cost, there is nothing to say', () => {
  expect(position(account({ balance: { base: { free: 0, used: 0 }, quote: { free: 5, used: 0 } } }))).toMatchObject({ average: null, open: null, even: null });
  expect(position(account({ days: [day({})] })).average).toBeNull();
});

test('the market over a year: changes, extremes and how much it swings', () => {
  const closes = [...Array(40).fill(100), 110, 99];
  const m = daily(closes.map((close, i) => ({ time: i * 86400, open: close, high: close + 1, low: close - 1, close, volume: 1 })), 99);
  expect(m.changes.find((c) => c.name === '7 dias')!.percent).toBeCloseTo(-1);
  expect(m.changes.find((c) => c.name === '90 dias')!.percent).toBeNull();
  expect([m.high, m.low]).toEqual([111, 98]);
  expect(m.fromHigh).toBeCloseTo((99 / 111 - 1) * 100);
  expect(m.volatility).toBeGreaterThan(40);
  expect(daily(closes.slice(0, 5).map((close, i) => ({ time: i, open: close, high: close, low: close, close, volume: 1 })), 100).volatility).toBeNull();
});

test('preferences from another version fall back to the usual', () => {
  expect(clean({ home: 'settings' as never, period: '2Y' as never, zone: 'Mars' })).toEqual({ home: 'dashboard', period: '30D', zone: '' });
  expect(clean(null).home).toBe('dashboard');
  expect(clean({ home: 'markets', zone: 'UTC' })).toMatchObject({ home: 'markets', zone: 'UTC' });
});
