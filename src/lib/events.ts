// What Binance says in the account's own stream (user data stream), and what each event changes on the screen.
import type { Funds, Order, Snapshot, Trade } from './live';

/** `changed` says only that something happened: read it again. */
export type AccountEvent = { type: 'order'; symbol: string; order: Order; trade?: Trade } | { type: 'balance'; of: Record<string, Funds> } | { type: 'changed' };

const CLOSED = ['FILLED', 'CANCELED', 'REJECTED', 'EXPIRED', 'EXPIRED_IN_MATCH'];

export const parseEvent = (e: any): AccountEvent | null => {
  if (e.e === 'executionReport') {
    const side = e.S === 'BUY' ? 'buy' : 'sell';
    return {
      type: 'order',
      symbol: e.s,
      // on a cancellation `c` names the request, and `C` the order
      order: { id: e.i, clientOrderId: e.C || e.c, side, price: Number(e.p), amount: Number(e.q), filled: Number(e.z), open: !CLOSED.includes(e.X), time: e.O, updated: e.T },
      ...(e.x === 'TRADE' && { trade: { id: e.t, orderId: e.i, side, price: Number(e.L), amount: Number(e.l), cost: Number(e.Y), maker: e.m, time: e.T } }),
    };
  }
  if (e.e === 'outboundAccountPosition') {
    const of: Record<string, Funds> = {};
    e.B.forEach((b: any) => (of[b.a] = { free: Number(b.f), used: Number(b.l) }));
    return { type: 'balance', of };
  }
  // a deposit or a withdrawal
  return e.e === 'balanceUpdate' ? { type: 'changed' } : null;
};

const RECENT = 100;
const put = <T extends { id: number }>(rows: T[], row: T): T[] => [...rows.filter((r) => r.id !== row.id), row].sort((a, b) => a.id - b.id).slice(-RECENT);

/** The snapshot after one event. An event older than what it already shows changes nothing, so it can be applied again. */
export const apply = (s: Snapshot, e: AccountEvent): Snapshot => {
  if (e.type === 'changed') return s;
  if (e.type === 'balance') return { ...s, at: Date.now(), balance: { base: e.of[s.base] || s.balance.base, quote: e.of[s.quote] || s.balance.quote } };
  if (e.symbol !== s.base + s.quote) return s;
  const { order, trade } = e;
  const next = { ...s, at: Date.now(), trades: trade ? put(s.trades, trade) : s.trades };
  const known = s.orders.find((o) => o.id === order.id) || s.openOrders.find((o) => o.id === order.id);
  if (known && (known.updated > order.updated || known.filled > order.filled || (!known.open && order.open))) return next;
  const others = s.openOrders.filter((o) => o.id !== order.id);
  return { ...next, orders: put(s.orders, order), openOrders: order.open ? [...others, order] : others };
};
