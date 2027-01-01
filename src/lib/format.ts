import { prefs } from './prefs';

const nf = (o: Intl.NumberFormatOptions) => new Intl.NumberFormat('pt-BR', o);
const brl = nf({ style: 'currency', currency: 'BRL', maximumFractionDigits: 0 });
const one = nf({ minimumFractionDigits: 1, maximumFractionDigits: 1 });
const whole = nf({ maximumFractionDigits: 0 });
const compact = nf({ notation: 'compact', maximumFractionDigits: 1 });

const plus = (value: number, text: string) => (value > 0 ? `+${text}` : text);

export const formatDecimal = (value: number): string => one.format(value);
export const formatWhole = (value: number): string => whole.format(value);
export const formatCompact = (value: number): string => compact.format(value);
/** Amounts in the currency of the data: reais, or the coin the account counts in. */
export const moneyIn = (currency: string) => {
  const real = currency === 'BRL';
  const text = (v: number) => (real ? brl.format(v) : `${whole.format(v)} ${currency}`);
  return { full: text, delta: (v: number) => plus(Math.round(v), text(v)), short: (v: number) => (real ? `R$ ${compact.format(v)}` : `${compact.format(v)} ${currency}`) };
};
export const formatPercent = (value: number): string => `${one.format(value)}%`;
export const formatPercentDelta = (value: number): string => plus(value, `${one.format(value)}%`);

// Exact figures, for the pages that are read like a terminal or a statement.
export const num = (v: number, d = 2) => v.toLocaleString('pt-BR', { minimumFractionDigits: d, maximumFractionDigits: d });
export const signed = (v: number, d = 2) => `${v > 0 ? '+' : ''}${num(v, d)}`.replace(/^-(0(,0+)?)$/, '$1');
export const pct = (v: number, d = 2) => `${signed(v, d)}%`;
export const tone = (v: number) => (Math.abs(v) < 0.005 ? 'flat' : v > 0 ? 'up' : 'down');
/** A moment in words, in the time zone the person chose. */
export const told = (ms: number, o?: Intl.DateTimeFormatOptions, locale = 'pt-BR') => new Date(ms).toLocaleString(locale, { ...o, timeZone: prefs().zone || undefined });
export const moment = (ms: number) => told(ms, { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
export const span = (ms: number) => {
  const s = Math.max(0, Math.round(ms / 1000));
  if (s < 60) return `${s}s`;
  if (s < 3600) return `${Math.floor(s / 60)}min`;
  if (s < 86400) return `${Math.floor(s / 3600)}h ${Math.floor((s % 3600) / 60)}min`;
  return `${Math.floor(s / 86400)}d ${Math.floor((s % 86400) / 3600)}h`;
};
/** Fees by the asset they were paid in; empty when there were none. */
export const feesText = (fees: Record<string, number>) => Object.entries(fees).map(([asset, v]) => `${num(v, v < 1 ? 6 : 2)} ${asset}`).join(', ');
