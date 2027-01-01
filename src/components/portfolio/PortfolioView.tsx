import React, { useMemo, useRef, useState } from 'react';
import { DAYS, Period } from '../../data/portfolio';
import { sectorOf } from '../../data/sectors';
import { Account } from '../../lib/account';
import { useReveal } from '../../lib/fx';
import { formatCompact, formatPercent, formatWhole, moneyIn, num, pct, signed, tone } from '../../lib/format';
import { position } from '../../lib/position';
import TimeChart from '../charts/TimeChart';
import Facts from '../Facts';
import KpiCard from '../KpiCard';
import { Mocked } from '../MockTag';
import Panel from '../Panel';
import '../../styles/execution.css';
import '../../styles/reports.css';

const FEW = 15;
const full = (date: string) => date.split('-').reverse().join('/');
const short = (date: string) => full(date).slice(0, 5);
const coins = (v: number) => v.toLocaleString('pt-BR', { maximumFractionDigits: v < 1 ? 8 : 4 });
const unit = (v: number) => num(v, v < 1 ? 6 : 2);

const Coins: React.FC<{ account: Account }> = ({ account: a }) => {
  const [find, setFind] = useState('');
  const [all, setAll] = useState(false);
  const total = a.assets.reduce((s, x) => s + x.value, 0) || 1;
  const found = a.assets.filter((x) => `${x.asset} ${sectorOf(x.asset)}`.toLowerCase().includes(find.trim().toLowerCase()));
  const shown = all ? found : found.slice(0, FEW);
  return (
    <>
      <div className="report-tools">
        <label>
          Buscar
          <input type="search" placeholder="Moeda ou setor" value={find} onChange={(e) => setFind(e.target.value)} />
        </label>
      </div>
      {shown.length ? (
        <div className="live-table statement coins" tabIndex={0} role="region" aria-label="Todas as moedas">
          <table>
            <thead>
              <tr>
                {['Moeda', 'Setor', 'Quantidade', `Preço (${a.quote})`, `Valor (${a.quote})`, 'Parte'].map((h) => (
                  <th key={h} scope="col">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {shown.map((x) => (
                <tr key={x.asset}>
                  <td>{x.asset}</td>
                  <td>{sectorOf(x.asset)}</td>
                  <td>{coins(x.amount)}</td>
                  <td>{x.value && x.amount ? unit(x.value / x.amount) : 'Sem preço'}</td>
                  <td>{x.value ? num(x.value) : '-'}</td>
                  <td>{formatPercent((x.value / total) * 100)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <p className="wait">Nenhuma moeda com esse nome.</p>
      )}
      {found.length > FEW && (
        <p className="table-end">
          <button type="button" className="btn" onClick={() => setAll(!all)}>
            {all ? 'Mostrar só as maiores' : `Mostrar todas (${formatWhole(found.length)})`}
          </button>
        </p>
      )}
    </>
  );
};

const PortfolioView: React.FC<{ account: Account; period: Period }> = ({ account: a, period }) => {
  const root = useRef<HTMLDivElement>(null);
  useReveal(root);
  const money = useMemo(() => moneyIn(a.quote), [a.quote]);
  const p = position(a);
  const { base, quote } = a;
  const days = a.days.slice(-DAYS[period] - 1);
  const labels = days.map((d) => full(d.date));
  const ticks = days.map((d) => short(d.date));
  const inBase = days.map((d) => d.base * d.close);
  const inQuote = days.map((d, i) => d.value - inBase[i]);
  const known = days.every((d) => d.average);
  const total = p.worth + p.cash;
  const everything = a.assets.reduce((s, x) => s + x.value, 0);
  const share = (v: number) => formatPercent((v / (total || 1)) * 100);
  const colored = (v: number | null, text: (n: number) => string) => (v === null ? '-' : <span className={tone(v)}>{text(v)}</span>);

  return (
    <Mocked.Provider value={a.demo}>
      <div className="view live" ref={root}>
        <div className="strip rv">
          <KpiCard label={`Patrimônio em ${base} e ${quote}`} value={num(total)} sub={`Com as outras moedas: ${money.full(everything)}`} />
          <KpiCard label={`Custo médio do ${base}`} value={p.average === null ? '-' : num(p.average)} sub={`Preço agora: ${num(a.price)}`} />
          <KpiCard label="Lucro não realizado" value={p.open === null ? '-' : signed(p.open)} trend={p.open === null ? 'flat' : tone(p.open)} sub={p.openPercent === null ? `Sem ${base} na conta` : `${pct(p.openPercent)} sobre o custo`} />
          <KpiCard label="Preço de equilíbrio" value={p.even === null ? '-' : p.even > 0 ? num(p.even) : 'Abaixo de 0'} sub={p.even === null ? '-' : p.even > 0 ? `${pct((p.even / a.price - 1) * 100)} do preço de agora` : 'O lucro já pagou a posição'} />
        </div>

        <div className="grid-main">
          <Panel
            index={1}
            title={`${base} e ${quote} ao longo do tempo`}
            legend={[
              { name: `Em ${base}`, key: 'main' },
              { name: `Em ${quote}`, key: 'ref' },
            ]}
            note={`Quanto do patrimônio estava em cada moeda no fim de cada dia, em ${quote}.`}
            table={{ head: ['Data', `Em ${base}`, `Em ${quote}`, `Parte em ${base}`], rows: days.map((d, i) => [labels[i], num(inBase[i]), num(inQuote[i]), formatPercent((inBase[i] / (d.value || 1)) * 100)]).reverse() }}
          >
            <div className="chart-box tall reveal-x" key={period}>
              <TimeChart
                title={`${base} e ${quote} ao longo do tempo`}
                labels={labels}
                ticks={ticks}
                series={[
                  { name: `Em ${base}`, values: inBase, main: true },
                  { name: `Em ${quote}`, values: inQuote },
                ]}
                format={money.full}
                formatDelta={money.delta}
                formatAxis={formatCompact}
              />
            </div>
          </Panel>
          <Panel index={2} title={`Posição em ${base}/${quote}`}>
            <Facts
              rows={[
                [`${base} livre`, coins(a.balance.base.free)],
                [`${base} em ordens de venda`, coins(a.balance.base.used)],
                [`Valor em ${base}`, `${num(p.worth)} (${share(p.worth)})`],
                [`${quote} livre`, num(a.balance.quote.free)],
                [`${quote} em ordens de compra`, num(a.balance.quote.used)],
                [`Total em ${quote}`, `${num(p.cash)} (${share(p.cash)})`],
                ['Ordens abertas', formatWhole(a.openOrders)],
                ['Lucro não realizado', colored(p.open, signed)],
                [`Lucro realizado desde ${short(a.days[0].date)}`, colored(p.realized, signed)],
                ['Soma dos dois', colored(p.open === null ? null : p.open + p.realized, signed)],
              ]}
            />
          </Panel>
        </div>

        <Panel
          index={1}
          title="Preço e custo médio"
          legend={[
            { name: `Preço do ${base}`, key: 'main' },
            { name: 'Custo médio', key: 'ref' },
          ]}
          note={`Acima do custo médio, o ${base} guardado está com lucro. O que já estava na conta em ${short(a.days[0].date)} entra pelo preço daquele dia. Preço de equilíbrio: aquele em que vender tudo daria zero a zero, contando o lucro já realizado.`}
          table={known ? { head: ['Data', 'Preço', 'Custo médio', 'Diferença'], rows: days.map((d, i) => [labels[i], num(d.close), num(d.average!), signed(d.close - d.average!)]).reverse() } : undefined}
        >
          {known ? (
            <div className="chart-box reveal-x" key={period}>
              <TimeChart
                title="Preço e custo médio"
                labels={labels}
                ticks={ticks}
                series={[
                  { name: 'Preço', values: days.map((d) => d.close), main: true },
                  { name: 'Custo médio', values: days.map((d) => d.average!) },
                ]}
                gap="Diferença"
                format={money.full}
                formatDelta={money.delta}
                formatAxis={formatCompact}
              />
            </div>
          ) : (
            <p className="wait">A API ainda não informa o custo médio.</p>
          )}
        </Panel>

        <Panel index={1} title={`Todas as moedas (${formatWhole(a.assets.length)})`} note={a.testnet ? `A testnet entrega saldo de centenas de moedas a cada conta. O robô opera só ${base}/${quote}.` : `O robô opera só ${base}/${quote}.`}>
          <Coins account={a} />
        </Panel>
      </div>
    </Mocked.Provider>
  );
};

export default PortfolioView;
