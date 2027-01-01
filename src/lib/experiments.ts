import { useEffect, useMemo, useState } from 'react';
import { Account } from './account';
import { told } from './analytics';
import { api, Experiment, Snapshot } from './live';

/** Every experiment, the latest first, with the running one up to date. Null while loading. */
export const useExperiments = (account: Account) => {
  const [list, setList] = useState<Experiment[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [round, setRound] = useState(0);
  const { lastFillAt, openOrders } = account;

  useEffect(() => {
    let stopped = false;
    // reading the execution brings the count of the running one up to now
    api<Snapshot>('execution')
      .then(async (s) => {
        const { experiments } = await api<{ experiments: Experiment[] }>('experiments');
        if (stopped) return;
        setList([s.experiment, ...experiments.filter((e) => e.number < s.experiment.number)]);
        setFailed(false);
      })
      .catch(() => !stopped && setFailed(true));
    return () => {
      stopped = true;
    };
  }, [lastFillAt, openOrders, round]);

  const rows = useMemo(() => {
    const { base, quote } = account.balance;
    const now = { base: base.free + base.used, quote: quote.free + quote.used, price: account.price };
    return list && list.map((e) => told(e, now, account.at));
  }, [list, account]);
  return { rows, failed: failed && !list, retry: () => setRound((n) => n + 1) };
};
