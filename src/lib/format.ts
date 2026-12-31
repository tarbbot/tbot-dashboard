const nf = (o: Intl.NumberFormatOptions) => new Intl.NumberFormat('pt-BR', o);
const brl = nf({ style: 'currency', currency: 'BRL', maximumFractionDigits: 0 });
const one = nf({ minimumFractionDigits: 1, maximumFractionDigits: 1 });
const whole = nf({ maximumFractionDigits: 0 });
const compact = nf({ notation: 'compact', maximumFractionDigits: 1 });

const signed = (value: number, text: string) => (value > 0 ? `+${text}` : text);

export const formatDecimal = (value: number): string => one.format(value);
export const formatWhole = (value: number): string => whole.format(value);
export const formatCompact = (value: number): string => compact.format(value);
/** Amounts in the currency of the data: reais, or the coin the account counts in. */
export const moneyIn = (currency: string) => {
  const real = currency === 'BRL';
  const text = (v: number) => (real ? brl.format(v) : `${whole.format(v)} ${currency}`);
  return { full: text, delta: (v: number) => signed(Math.round(v), text(v)), short: (v: number) => (real ? `R$ ${compact.format(v)}` : `${compact.format(v)} ${currency}`) };
};
export const formatPercent = (value: number): string => `${one.format(value)}%`;
export const formatPercentDelta = (value: number): string => signed(value, `${one.format(value)}%`);
