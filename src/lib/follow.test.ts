import { apply, parseEvent } from './events';
import { follow, Following, Via } from './follow';
import type { ApiError, Snapshot } from './live';

const report = (more = {}) => ({ e: 'executionReport', s: 'BTCUSDT', c: 'bot-1', C: '', S: 'BUY', q: '2', p: '100', x: 'NEW', X: 'NEW', i: 5, z: '0', L: '0', l: '0', T: 10, t: -1, m: false, O: 10, Y: '0', ...more });
const fill = report({ x: 'TRADE', X: 'FILLED', z: '2', l: '2', L: '99', Y: '198', t: 7, m: true, T: 11 });
const snap = (more = {}) =>
  ({ base: 'BTC', quote: 'USDT', price: 1, balance: { base: { free: 1, used: 0 }, quote: { free: 1, used: 0 } }, openOrders: [], orders: [], trades: [], ...more } as unknown as Snapshot);
const after = (s: Snapshot, ...events: object[]) => events.reduce((v: Snapshot, e) => apply(v, parseEvent(e)!), s);

describe('events', () => {
  test('a new order, its fill, a cancellation, balances', () => {
    let s = after(snap(), report());
    expect(s.openOrders).toEqual([{ id: 5, clientOrderId: 'bot-1', side: 'buy', price: 100, amount: 2, filled: 0, open: true, time: 10, updated: 10 }]);
    s = after(s, fill);
    expect([s.openOrders.length, s.orders[0].filled]).toEqual([0, 2]);
    expect(s.trades).toEqual([{ id: 7, orderId: 5, side: 'buy', price: 99, amount: 2, cost: 198, maker: true, time: 11 }]);
    s = after(s, report({ i: 6 }), report({ i: 6, x: 'CANCELED', X: 'CANCELED', c: 'request', C: 'bot-1', T: 12 }));
    expect([s.openOrders.length, s.orders[1].open, s.orders[1].clientOrderId]).toEqual([0, false, 'bot-1']);
    s = after(s, { e: 'outboundAccountPosition', B: [{ a: 'USDT', f: '9', l: '8' }, { a: 'BNB', f: '1', l: '0' }] });
    expect(s.balance).toEqual({ base: { free: 1, used: 0 }, quote: { free: 9, used: 8 } });
  });
  test('late, repeated and other pairs change nothing', () => {
    const s = after(snap(), report(), fill, report(), fill);
    expect([s.openOrders.length, s.orders.length, s.trades.length]).toEqual([0, 1, 1]);
    const one = snap();
    expect(after(one, report({ s: 'ETHUSDT' }))).toBe(one);
  });
});

class Socket {
  static OPEN = 1;
  static all: Socket[] = [];
  readyState = 0;
  sent: any[] = [];
  onopen?: () => void;
  onmessage?: (m: { data: string }) => void;
  onclose?: () => void;
  constructor(readonly url: string) {
    Socket.all.push(this);
  }
  send(t: string) {
    this.sent.push(JSON.parse(t));
  }
  close() {
    this.readyState = 3;
  }
  say(m: object) {
    this.onmessage?.({ data: JSON.stringify(m) });
  }
  accept() {
    this.readyState = 1;
    this.onopen?.();
    this.say({ id: 'subscribe', status: 200 });
  }
}

describe('follow', () => {
  let line: Following<Snapshot>;
  let paths: string[];
  let shown: [Snapshot, Via][];
  let errors: ApiError[];
  let answer: (path: string) => [number, object];
  const reads = () => paths.filter((p) => p.startsWith('execution')).length;
  const last = () => shown[shown.length - 1];
  const socket = () => Socket.all[Socket.all.length - 1];
  const pass = async (ms: number) => {
    for (let t = 0; t < ms; t += 50) {
      jest.advanceTimersByTime(50);
      for (let i = 0; i < 8; i++) await Promise.resolve();
    }
  };
  beforeEach(() => {
    jest.useFakeTimers();
    [paths, shown, errors, Socket.all] = [[], [], [], []];
    answer = (p) => [200, p === 'stream' ? { url: 'wss://binance', request: { id: 'subscribe', signed: 1 }, at: Date.now() } : snap()];
    (global as any).WebSocket = Socket;
    (global as any).fetch = async (url: string) => {
      const path = url.slice('/api/live/'.length);
      paths.push(path);
      const [status, body] = answer(path);
      return { ok: status === 200, status, json: async () => body };
    };
    line = follow<Snapshot>({ path: 'execution', every: 5000, apart: 5000, merge: apply, onData: (s, v) => shown.push([s, v]), onError: (e) => errors.push(e) });
  });
  afterEach(() => {
    line.stop();
    jest.useRealTimers();
  });

  test('with the stream up nothing is polled, and an event shows at once', async () => {
    await pass(200);
    expect(reads()).toBe(1); // it did not wait for the stream
    socket().accept();
    expect(socket().sent[0]).toEqual({ id: 'subscribe', signed: 1 });
    await pass(1000);
    expect([reads(), last()[1]]).toEqual([2, 'socket']);
    const beat = setInterval(() => socket().say({ id: 'ping', status: 200 }), 10000);
    await pass(120000);
    expect(reads()).toBe(2);
    socket().say({ event: report() });
    await pass(100);
    expect([last()[0].openOrders.length, reads()]).toEqual([1, 2]);
    answer = () => [200, snap({ price: 2 })];
    await pass(600);
    expect([reads(), last()[0].price]).toEqual([3, 2]);
    expect(paths[paths.length - 1]).toMatch(/^execution\?since=\d+$/);
    for (let i = 0; i < 40; i++) {
      socket().say({ event: report({ i: 10 + i }) });
      await pass(250);
    }
    expect(reads()).toBeLessThanOrEqual(6); // a burst of ten seconds: one reading every five
    clearInterval(beat);
  });

  test('what is heard during a reading is not lost to it', async () => {
    await pass(200);
    socket().accept();
    socket().say({ event: report() }); // the reading that starts now answers without it
    await pass(300);
    socket().say({ event: report({ i: 6 }) });
    await pass(100);
    expect(last()[0].openOrders.map((o) => o.id)).toContain(6);
  });

  test('refused: polling, and back to the stream when it opens', async () => {
    await pass(200);
    socket().readyState = 1;
    socket().say({ id: 'subscribe', status: 400 });
    await pass(1000);
    expect(last()[1]).toBe('poll');
    const before = reads();
    await pass(10000);
    expect(reads() - before).toBeGreaterThanOrEqual(2);
    socket().accept();
    await pass(1000);
    expect(last()[1]).toBe('socket');
    const now = reads();
    await pass(15000);
    expect(reads()).toBe(now);
  });

  test('dropped, silent, or never opened: polling', async () => {
    await pass(200);
    socket().accept();
    await pass(500);
    socket().onclose?.();
    await pass(200);
    expect(last()[1]).toBe('poll');
    await pass(2500);
    socket().accept();
    await pass(500);
    expect(last()[1]).toBe('socket');
    await pass(26000); // nobody answers the pings
    expect(last()[1]).toBe('poll');
    line.stop();
    shown = [];
    line = follow<Snapshot>({ path: 'execution', every: 5000, apart: 5000, merge: apply, onData: (s, v) => shown.push([s, v]), onError: (e) => errors.push(e) });
    await pass(9000);
    expect(last()[1]).toBe('poll');
  });

  test('when the session ends the stream closes with it', async () => {
    await pass(200);
    const mine = socket();
    mine.accept();
    await pass(500);
    answer = () => [401, { error: 'session' }];
    mine.say({ event: report() });
    await pass(6000);
    expect([mine.readyState, errors[errors.length - 1].status]).toEqual([3, 401]);
    const count = shown.length;
    mine.say({ event: report({ i: 9 }) });
    await pass(200);
    expect(shown.length).toBe(count);
  });
});
