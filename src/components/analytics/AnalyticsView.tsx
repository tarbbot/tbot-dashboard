import React, { useMemo, useRef } from 'react';
import { DAYS, Period } from '../../data/portfolio';
import { Account } from '../../lib/account';
import { analyse, WEEKDAYS } from '../../lib/analytics';
import { useExperiments } from '../../lib/experiments';
import { feesText, formatCompact, formatPercent, formatWhole, moment, moneyIn, num, pct, signed, span, tone } from '../../lib/format';
import { useReveal } from '../../lib/fx';
import SignedColumns from '../charts/SignedColumns';
import TimeChart from '../charts/TimeChart';
import Facts from '../Facts';
import KpiCard from '../KpiCard';
import { Mocked } from '../MockTag';
import Panel from '../Panel';
import { RowsSkeleton } from '../Skeleton';

const full = (date: string) => date.split('-').reverse().join('/');
const short = (date: string) => full(date).slice(0, 5);
const hour = (h: number) => `${String(h).padStart(2, '0')}h`;
const WEEKDAY_NAMES = ['Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado', 'Domingo'];
const FEW_DAYS = 28; // under four of each weekday, one odd day decides the average

const Experiments: React.FC<{ account: Account }> = ({ account }) => {
  const { rows, failed, retry } = useExperiments(account);
  const value = (v: number | null | undefined, text: (v: number) => string) => (v === null || v === undefined ? '-' : <span className={tone(v)}>{text(v)}</span>);
  const share = (v: number | null) => (v === null ? '-' : formatPercent(v));
  if (failed)
    return (
      <p className="wait" role="status">
        <button type="button" className="btn" onClick={retry}>
          Não carregou. Tentar de novo
        </button>
      </p>
    );
  if (!rows) return <RowsSkeleton rows={2} cols={8} />;
  return (
    <div className="live-table" tabIndex={0} role="region" aria-label="Experimentos lado a lado">
      <table>
        <thead>
          <tr>
            {['Experimento', 'Início', 'Duração', 'Resultado', 'Resultado %', 'Mercado', 'Robô', 'Robô %', 'Execuções', 'Volume', 'Maker', 'Ordens canceladas', 'Taxas'].map((h) => (
              <th key={h} scope="col">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((e) => (
            <tr key={e.number}>
              <td>
                {e.number}
                {e.status === 'active' && ', em andamento'}
              </td>
              <td>{moment(e.startedAt)}</td>
              <td>{span(e.until - e.startedAt)}</td>
              <td>{value(e.result?.total, signed)}</td>
              <td>{value(e.result?.percent, pct)}</td>
              <td>{value(e.result?.market, signed)}</td>
              <td>{value(e.result?.bot, signed)}</td>
              <td>{value(e.botPercent, pct)}</td>
              <td>{formatWhole(e.fills)}</td>
              <td>{num(e.volume)}</td>
              <td>{share(e.maker)}</td>
              <td>{share(e.cancelled)}</td>
              <td>{feesText(e.totals.fees) || '-'}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
};

const AnalyticsView: React.FC<{ account: Account; period: Period }> = ({ account, period }) => {
  const root = useRef<HTMLDivElement>(null);
  useReveal(root);
  const a = useMemo(() => analyse(account.days, DAYS[period]), [account.days, period]);
  const money = useMemo(() => moneyIn(account.quote), [account.quote]);
  const labels = a.days.map((d) => full(d.date));
  const ticks = a.days.map((d) => short(d.date));
  const counted = a.days.length - 1;
  const since = `Desde ${short(a.days[0].date)}`;
  const exact = (v: number) => `${signed(v)} ${account.quote}`;
  const best = (d?: { date: string; realized: number }) => (d ? `${signed(d.realized)} em ${short(d.date)}` : '-');

  return (
    <Mocked.Provider value={account.demo}>
      <div className="view live" ref={root}>
        <div className="strip rv">
          <KpiCard label={`Resultado (${account.quote})`} value={signed(a.total)} trend={tone(a.total)} sub={`${pct(a.percent)}, ${since.toLowerCase()}`} />
          <KpiCard label="Efeito do mercado" value={signed(a.market)} trend={tone(a.market)} sub="Só pela variação do preço" />
          <KpiCard label="Efeito do robô" value={signed(a.bot)} trend={tone(a.bot)} sub="Comparado a não operar" />
          <KpiCard label="Maior queda" value={pct(a.worst.percent)} sub={a.worst.percent ? `De ${short(a.worst.from)} a ${short(a.worst.to)}` : 'Nenhuma no período'} />
        </div>

        <div className="grid-main">
          <Panel
            index={1}
            title="Com o robô e sem operar"
            legend={[
              { name: 'Com o robô', key: 'main' },
              { name: 'Sem operar', key: 'ref' },
            ]}
            note={`Sem operar: o mesmo saldo de ${short(a.days[0].date)}, parado, ao preço de cada dia.`}
            table={{ head: ['Data', 'Com o robô', 'Sem operar', 'Diferença'], rows: a.days.map((d, i) => [labels[i], num(d.value), num(a.held[i]), signed(d.value - a.held[i])]).reverse() }}
          >
            <div className="chart-box tall reveal-x" key={period}>
              <TimeChart
                title="Com o robô e sem operar"
                labels={labels}
                ticks={ticks}
                series={[
                  { name: 'Com o robô', values: a.days.map((d) => d.value), main: true },
                  { name: 'Sem operar', values: a.held },
                ]}
                gap="Efeito do robô"
                format={money.full}
                formatDelta={money.delta}
                formatAxis={formatCompact}
              />
            </div>
          </Panel>
          <Panel index={2} title="Como o robô operou">
            <Facts
              rows={[
                ['Lucro realizado', <span className={tone(a.realized)}>{signed(a.realized)}</span>],
                ['Volume negociado', num(a.volume)],
                ['Execuções', formatWhole(a.fills)],
                ['Ordens de venda', formatWhole(a.sells)],
                ['Vendas com lucro', a.winRate === null ? '-' : formatPercent(a.winRate)],
                ['Execuções maker', a.maker === null ? '-' : formatPercent(a.maker)],
                ['Taxas', feesText(a.fees) || '-'],
                ['Dias com lucro / prejuízo', `${a.gains} / ${a.losses}`],
                ['Melhor dia', best(a.best)],
                ['Pior dia', best(a.lowest)],
              ]}
            />
          </Panel>
        </div>

        <Panel
          index={1}
          title="Queda desde o pico"
          note="Quanto o patrimônio está abaixo do maior valor já alcançado no período. Zero é um novo pico."
          table={{ head: ['Data', 'Patrimônio', 'Queda'], rows: a.days.map((d, i) => [labels[i], num(d.value), pct(a.fall[i])]).reverse() }}
        >
          <div className="chart-box reveal-x" key={period}>
            <TimeChart title="Queda desde o pico" labels={labels} ticks={ticks} series={[{ name: 'Queda', values: a.fall, main: true }]} format={pct} formatDelta={(v) => `${signed(v)} p.p.`} formatAxis={(v) => `${num(v, 1)}%`} />
          </div>
        </Panel>

        <div className="grid-half">
          <Panel
            index={1}
            title="Lucro realizado por hora"
            note="Soma do período, no horário de Brasília."
            table={{ head: ['Hora', 'Lucro realizado'], rows: a.hours.map((v, h) => [hour(h), signed(v)]) }}
          >
            <div className="chart-box">
              <SignedColumns title="Lucro realizado por hora" label="Lucro realizado" every={3} data={a.hours.map((value, h) => ({ name: hour(h), title: `Das ${hour(h)} às ${hour((h + 1) % 24)}`, value }))} format={exact} formatAxis={formatCompact} />
            </div>
          </Panel>
          <Panel
            index={2}
            title="Lucro realizado por dia da semana"
            note={counted < FEW_DAYS ? `Média por dia. São só ${counted} dias, então um dia fora do comum pesa muito.` : 'Média por dia.'}
            table={{ head: ['Dia', 'Dias contados', 'Média'], rows: a.week.map((w, i) => [WEEKDAY_NAMES[i], w.days, w.days ? signed(w.average) : '-']) }}
          >
            <div className="chart-box">
              <SignedColumns
                title="Lucro realizado por dia da semana"
                label="Média"
                data={a.week.map((w, i) => ({ name: WEEKDAYS[i], title: WEEKDAY_NAMES[i], value: w.average, note: `${w.days} ${w.days === 1 ? 'dia contado' : 'dias contados'}` }))}
                format={exact}
                formatAxis={formatCompact}
              />
            </div>
          </Panel>
        </div>

        <Panel index={1} title="Experimentos lado a lado" note={`Valores em ${account.quote}, de cada experimento inteiro, sem o filtro de período. Robô %: o efeito do robô sobre o patrimônio inicial.`}>
          <Experiments account={account} />
        </Panel>
      </div>
    </Mocked.Provider>
  );
};

export default AnalyticsView;
