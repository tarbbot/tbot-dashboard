// What each person prefers, kept in their browser.
import { useSyncExternalStore } from 'react';
import { PERIODS, Period } from '../data/portfolio';

export const HOMES = ['dashboard', 'execution', 'bots', 'portfolio', 'analytics', 'markets', 'reports'] as const;
export const ZONES: [id: string, name: string][] = [
  ['', 'O do aparelho'],
  ['America/Sao_Paulo', 'Brasília'],
  ['America/Manaus', 'Manaus'],
  ['America/Rio_Branco', 'Rio Branco'],
  ['America/Noronha', 'Fernando de Noronha'],
  ['UTC', 'UTC, o da Binance'],
];
export interface Prefs {
  home: (typeof HOMES)[number];
  period: Period;
  zone: string; // empty: the one of the device
}

const KEY = 'znit.prefs';
const USUAL: Prefs = { home: 'dashboard', period: '30D', zone: '' };

/** Only values that still exist: what is kept may be from another version. */
export const clean = (v: Partial<Prefs> | null): Prefs => ({
  home: HOMES.find((h) => h === v?.home) || USUAL.home,
  period: PERIODS.find((p) => p === v?.period) || USUAL.period,
  zone: ZONES.find(([z]) => z === v?.zone)?.[0] || USUAL.zone,
});
const read = (): Prefs => {
  try {
    return clean(JSON.parse(localStorage.getItem(KEY) || 'null'));
  } catch {
    return USUAL;
  }
};

let now = read();
const heard = new Set<() => void>();
export const prefs = () => now;
export const setPrefs = (change: Partial<Prefs>) => {
  now = clean({ ...now, ...change });
  try {
    localStorage.setItem(KEY, JSON.stringify(now));
  } catch {
    // no room, or not allowed: it lasts until the page is closed
  }
  heard.forEach((f) => f());
};
export const usePrefs = () =>
  useSyncExternalStore(
    (f) => {
      heard.add(f);
      return () => heard.delete(f);
    },
    prefs
  );
