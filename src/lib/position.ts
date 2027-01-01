// What the account holds and what it cost.
import { Account } from './account';

/** The position in the base. Null figures when the API does not tell the average cost yet, or nothing is held. */
export const position = (a: Account) => {
  const last = a.days[a.days.length - 1];
  const amount = a.balance.base.free + a.balance.base.used;
  const cash = a.balance.quote.free + a.balance.quote.used;
  const average = amount > 0 && last.average ? last.average : null;
  const realized = a.days.reduce((s, d) => s + d.realized, 0);
  return {
    amount,
    cash,
    worth: amount * a.price,
    average,
    realized,
    open: average === null ? null : amount * (a.price - average),
    openPercent: average === null ? null : (a.price / average - 1) * 100,
    // the price at which selling everything would leave no gain nor loss since the start
    even: average === null ? null : average - realized / amount,
  };
};
