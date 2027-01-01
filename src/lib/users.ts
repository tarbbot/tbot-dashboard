// The people who can open the dashboard, as an administrator sees them (/api/users).
import { useCallback, useEffect, useState } from 'react';
import { ApiError } from './live';

export interface Visit {
  start: number;
  seen: number; // the last sign of use
  active: number; // ms with the page in view
  end?: number; // only when it was ended
  how?: 'logout' | 'revoked';
  device?: string | null;
}
export interface Person {
  user: string;
  role: 'admin' | 'member';
  disabled: boolean;
  removedAt: number | null;
  pending: boolean; // the password is the one we gave, to be changed at the next sign-in
  entered: boolean; // has signed in at least once, even before visits were recorded
  createdAt: number | null;
  createdBy: string | null;
  passwordAt: number | null;
  fails: number; // wrong passwords since the last sign-in
  failedAt: number | null;
  count: number;
  sessions: Visit[]; // newest first
}
export type Action = 'create' | 'reset' | 'disable' | 'enable' | 'remove' | 'restore' | 'promote' | 'demote' | 'signout';
export interface People {
  now: number; // the server's clock
  people: Person[];
  log: { at: number; by: string; action: Action; user: string }[];
}

const DAY = 86400000;
const AWAY = 150000; // the page calls every minute: past this, nobody is looking

/** From the sign-in to the sign-out. Who closes the tab leaves no sign-out, so then it goes to the last sign of use. */
export const lasted = (v: Visit) => (v.end || v.seen) - v.start;
export const online = (v: Visit, now: number) => !v.end && now - v.seen < AWAY;
export const inUse = (p: Person, now: number) => p.sessions.some((v) => online(v, now));
export const lastSeen = (p: Person) => (p.sessions.length ? Math.max(...p.sessions.map((v) => v.end || v.seen)) : null);
export const howEnded = (v: Visit, now: number) => (v.end ? (v.how === 'revoked' ? 'Encerrada por admin' : 'Saiu') : online(v, now) ? 'Em uso' : 'Fechou sem sair');

/** How many visits in the last days and how long they took on average; one still going on counts only as a visit. */
export const usage = (people: Person[], now: number, days = 30) => {
  const recent = people.flatMap((p) => p.sessions).filter((v) => v.start > now - days * DAY);
  const over = recent.filter((v) => !online(v, now));
  return {
    visits: recent.length,
    average: over.length ? over.reduce((a, v) => a + lasted(v), 0) / over.length : null,
    active: recent.reduce((a, v) => a + v.active, 0),
  };
};

export const standing = (p: Person): [string, 'up' | 'down' | 'late' | 'off'] =>
  p.removedAt ? ['Removido', 'off'] : p.disabled ? ['Desativado', 'down'] : p.pending ? ['Aguardando nova senha', 'late'] : ['Ativo', 'up'];

const call = async <T,>(body?: unknown): Promise<T> => {
  const res = await fetch('/api/users', body ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : undefined);
  const data = await res.json().catch(() => null);
  if (!res.ok || !data) throw new ApiError(res.status, data?.error || 'unreachable');
  return data;
};

const REASONS: Record<string, string> = {
  session: 'Sua sessão terminou. Entre de novo em znit.io.',
  admin: 'Seu perfil não é mais de admin.',
  exists: 'Essa pessoa já tem acesso.',
  removed: 'Essa pessoa foi removida. Restaure o acesso em "Mostrar removidos".',
  name: 'Escreva um e-mail válido.',
  self: 'Você não pode fazer isso com o seu próprio acesso.',
};
export const reason = (e: unknown) => (e instanceof ApiError && REASONS[e.code]) || 'Não deu certo agora. Tente de novo.';

export const usePeople = () => {
  const [data, setData] = useState<People | null>(null);
  const [error, setError] = useState<unknown>(null);
  const load = useCallback(
    () =>
      call<People>().then(
        (d) => {
          setData(d);
          setError(null);
        },
        setError
      ),
    []
  );
  useEffect(() => {
    load();
    const again = window.setInterval(() => !document.hidden && load(), 60000);
    return () => window.clearInterval(again);
  }, [load]);
  /** Gives the new password, when the action makes one. */
  const act = async (action: Action, user: string, role?: Person['role']) => {
    const { password } = await call<{ password?: string }>({ action, user, role });
    await load();
    return password;
  };
  return { data, error, load, act };
};
