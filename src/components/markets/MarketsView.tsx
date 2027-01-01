import React, { useMemo, useRef, useState } from 'react';
import { Account } from '../../lib/account';
import { useReveal } from '../../lib/fx';
import { formatCompact, formatPercent, moneyIn, num, pct, tone } from '../../lib/format';
import { useMarket } from '../../lib/live';
import { COINS, daily, useTickers, useYear } from '../../lib/market';
import TimeChart from '../charts/TimeChart';
import LiveChart, { ChartHandle } from '../execution/LiveChart';
import Facts from '../Facts';
import KpiCard from '../KpiCard';
import Panel from '../Panel';
import { Bone, RowsSkeleton } from '../Skeleton';
import '../../styles/execution.css';
import '../../styles/users.css';

const FRAMES = ['5m', '15m', '1h', '4h', '1d'];
const NONE: never[] = [];
const price = (v: number) => num(v, v < 1 ? 5 : v < 100 ? 3 : 2);
const full = (date: string) => date.split('-').reverse().join('/');

/** The testnet has its own prices, and the account is worth what they say. */
const Apart: React.FC<{ account: Account }> = ({ account: a }) => {
  const money = useMemo(() => moneyIn(a.quote), [a.quote]);
  const real = new Map(a.market.map((m) => [m.date, m.close]));
  // today's is still moving, and each was read at its own moment
  const days = a.days.slice(0, -1).filter((d) => real.has(d.date));
  if (days.length < 2) return null;
  const gaps = days.map((d) => (d.close / real.get(d.date)! - 1) * 100);
  const worst = gaps.reduce((w, g, i) => (Math.abs(g) > Math.abs(gaps[w]) ? i : w), 0);
  const labels = days.map((d) => full(d.date));
  return (
    <Panel
      index={1}
      title={`${a.base} na testnet e no mercado real`}
      legend={[
        { name: 'Testnet', key: 'main' },
        { name: 'Mercado real', key: 'ref' },
      ]}
      note={`Preço no fim de cada dia, desde que a conta opera. A maior diferença foi de ${pct(gaps[worst])}, em ${labels[worst]}. O patrimônio do robô segue o preço da testnet, então quedas e altas que só existem nela não aconteceriam numa conta real.`}
      table={{ head: ['Data', 'Testnet', 'Mercado real', 'Diferença'], rows: days.map((d, i) => [labels[i], num(d.close), num(real.get(d.date)!), pct(gaps[i])]).reverse() }}
    >
      <div className="chart-box reveal-x">
        <TimeChart
          title={`${a.base} na testnet e no mercado real`}
          labels={labels}
          ticks={labels.map((l) => l.slice(0, 5))}
          series={[
            { name: 'Testnet', values: days.map((d) => d.close), main: true },
            { name: 'Mercado real', values: days.map((d) => real.get(d.date)!) },
          ]}
          gap="Diferença"
          format={money.full}
          formatDelta={money.delta}
          formatAxis={formatCompact}
        />
      </div>
    </Panel>
  );
};

const MarketsView: React.FC<{ account: Account | null }> = ({ account }) => {
  const root = useRef<HTMLDivElement>(null);
  const chart = useRef<ChartHandle>(null);
  const [coin, setCoin] = useState('BTC');
  const [frame, setFrame] = useState('1h');
  const { rows, failed } = useTickers();
  const year = useYear(coin);
  const market = useMarket(
    `${coin}USDT`,
    false,
    frame,
    (c) => chart.current?.setCandles(c),
    (c) => chart.current?.update(c)
  );
  const apart = !!account?.testnet && !account.demo;
  useReveal(root, apart);

  const t = rows?.[coin];
  const name = COINS.find(([c]) => c === coin)![1];
  const y = year.days && t && daily(year.days, t.last);
  const [bid, ask] = [market?.bids[0], market?.asks[0]];
  const spread = bid && ask ? ask[0] - bid[0] : null;
  const depth = (side?: [number, number][]) => (side?.length ? num(side.reduce((s, [p, q]) => s + p * q, 0), 0) : '-');
  const wait = <Bone w="72px" />;
  const changed = (v: number | null | undefined) => (v === null || v === undefined ? '-' : <span className={tone(v)}>{pct(v)}</span>);

  return (
    <div className="view live" ref={root}>
      {failed && (
        <p className="notice" role="status">
          A Binance não respondeu. {rows ? 'Os preços são da última leitura.' : ''} A página tenta de novo sozinha.
        </p>
      )}
      <div className="strip rv">
        <KpiCard label={`${name}, em USDT`} value={t ? price(t.last) : '…'} trend={t ? tone(t.change) : 'flat'} sub={t ? `${pct(t.change)} em 24 h` : 'Lendo o mercado'} />
        <KpiCard label="Máxima e mínima em 24 h" value={t ? price(t.high) : '…'} sub={t ? `Mínima: ${price(t.low)}` : '-'} />
        <KpiCard label="Volume em 24 h" value={t ? formatCompact(t.volume) : '…'} sub="Em USDT" />
        <KpiCard label="Volatilidade em 30 dias" value={y && y.volatility !== null ? formatPercent(y.volatility) : year.failed ? '-' : '…'} sub="Ao ano, pelos fechamentos" />
      </div>

      <div className="grid-main">
        <Panel index={1} title={`${coin}/USDT`}>
          <div className="market-chart">
            <div className="seg" role="group" aria-label="Tamanho do candle">
              {FRAMES.map((f) => (
                <button key={f} type="button" className={f === frame ? 'on' : ''} aria-pressed={f === frame} onClick={() => setFrame(f)}>
                  {f}
                </button>
              ))}
            </div>
            <LiveChart ref={chart} orders={NONE} trades={NONE} label={`Candles de ${frame} de ${name} no mercado real`} />
          </div>
        </Panel>
        <Panel index={2} title={`${name} em números`} note="Ofertas: as 20 melhores de cada lado do livro. Spread: a diferença entre a menor venda e a maior compra.">
          <Facts
            rows={[
              ...(y ? y.changes.map((c): [string, React.ReactNode] => [`Variação em ${c.name}`, changed(c.percent)]) : ['7 dias', '30 dias', '90 dias', '1 ano'].map((n): [string, React.ReactNode] => [`Variação em ${n}`, year.failed ? '-' : wait])),
              ['Máxima em 1 ano', y ? price(y.high) : year.failed ? '-' : wait],
              ['Distância da máxima', y ? pct(y.fromHigh) : year.failed ? '-' : wait],
              ['Mínima em 1 ano', y ? price(y.low) : year.failed ? '-' : wait],
              ['Spread', spread === null ? wait : `${price(spread)} (${spread / ask![0] < 1e-6 ? 'menos de 0,0001' : num((spread / ask![0]) * 100, 4)}%)`],
              ['Ofertas de compra (USDT)', depth(market?.bids)],
              ['Ofertas de venda (USDT)', depth(market?.asks)],
            ]}
          />
        </Panel>
      </div>

      <Panel index={1} title="Moedas" note="Últimas 24 horas no mercado real da Binance, em USDT. Escolha uma para ver acima.">
        {rows ? (
          <div className="live-table users coins-now" tabIndex={0} role="region" aria-label="Moedas">
            <table>
              <thead>
                <tr>
                  {['Moeda', 'Preço', '24 h', 'Máxima', 'Mínima', 'Volume'].map((h) => (
                    <th key={h} scope="col">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {COINS.map(([c, n]) => {
                  const r = rows[c];
                  return (
                    <tr key={c} className={c === coin ? 'on' : ''}>
                      <td>
                        <button type="button" className="who" aria-pressed={c === coin} onClick={() => setCoin(c)}>
                          {c} <em>{n}</em>
                        </button>
                      </td>
                      {r ? (
                        <>
                          <td>{price(r.last)}</td>
                          <td>{changed(r.change)}</td>
                          <td>{price(r.high)}</td>
                          <td>{price(r.low)}</td>
                          <td>{formatCompact(r.volume)}</td>
                        </>
                      ) : (
                        <td colSpan={5}>-</td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <RowsSkeleton rows={10} cols={6} />
        )}
      </Panel>

      {apart && <Apart account={account!} />}
    </div>
  );
};

export default MarketsView;
