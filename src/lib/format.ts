const nf = (o: Intl.NumberFormatOptions) => new Intl.NumberFormat('pt-BR', o);
const brl = nf({ style: 'currency', currency: 'BRL', maximumFractionDigits: 0 });
const one = nf({ minimumFractionDigits: 1, maximumFractionDigits: 1 });
const whole = nf({ maximumFractionDigits: 0 });
const compact = nf({ notation: 'compact', maximumFractionDigits: 1 });

const signed = (value: number, text: string) => (value > 0 ? `+${text}` : text);

export const formatCurrency = (value: number): string => brl.format(value);
export const formatCurrencyDelta = (value: number): string => signed(value, brl.format(value));
export const formatDecimal = (value: number): string => one.format(value);
export const formatWhole = (value: number): string => whole.format(value);
export const formatCompact = (value: number): string => compact.format(value);
export const formatCurrencyShort = (value: number): string => `R$ ${compact.format(value)}`;
export const formatPercent = (value: number): string => `${one.format(value)}%`;
export const formatPercentDelta = (value: number): string => signed(value, `${one.format(value)}%`);
