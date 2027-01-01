import { howEnded, inUse, lasted, lastSeen, Person, standing, usage, Visit } from './users';

const MIN = 60000;
const NOW = 1800000000000;
const visit = (v: Partial<Visit>): Visit => ({ start: NOW - 60 * MIN, seen: NOW - 30 * MIN, active: 0, ...v });
const person = (p: Partial<Person>): Person => ({ user: 'a@znit.io', role: 'member', disabled: false, removedAt: null, pending: false, entered: true, createdAt: null, createdBy: null, passwordAt: null, fails: 0, failedAt: null, count: 0, sessions: [], ...p });

const left = visit({ end: NOW - 20 * MIN, how: 'logout', active: 5 * MIN });
const closed = visit({ active: 10 * MIN });
const open = visit({ seen: NOW - MIN });

test('a visit goes to the sign-out, or to the last sign of use', () => {
  expect([left, closed].map((v) => lasted(v) / MIN)).toEqual([40, 30]);
  expect([left, { ...left, how: 'revoked' as const }, closed, open].map((v) => howEnded(v, NOW))).toEqual(['Saiu', 'Encerrada por admin', 'Fechou sem sair', 'Em uso']);
});

test('the average leaves out who is still in, and what is old', () => {
  const old = visit({ start: NOW - 40 * 86400000, seen: NOW - 39 * 86400000 });
  expect(usage([person({ sessions: [open, left] }), person({ sessions: [closed, old] })], NOW)).toEqual({ visits: 3, average: 35 * MIN, active: 15 * MIN });
  expect(usage([person({ sessions: [open] })], NOW).average).toBeNull();
});

test('who never came has no last time', () => {
  expect([lastSeen(person({})), inUse(person({}), NOW)]).toEqual([null, false]);
  expect([lastSeen(person({ sessions: [open, left] })), inUse(person({ sessions: [left, open] }), NOW)]).toEqual([NOW - MIN, true]);
});

test('removed says more than deactivated, and both more than a password to change', () => {
  expect([{ removedAt: 1, disabled: true }, { disabled: true, pending: true }, { pending: true }, {}].map((p) => standing(person(p))[0])).toEqual(['Removido', 'Desativado', 'Aguardando nova senha', 'Ativo']);
});
