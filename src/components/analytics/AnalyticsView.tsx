import React, { useMemo, useRef, useState } from 'react';
import { DAYS, Period } from '../../data/portfolio';
import { Account } from '../../lib/account';
import { analyse, effectivePrice, experimentPrice, WEEKDAYS } from '../../lib/analytics';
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

type List = ReturnType<typeof useExperiments>;

/** Whether the bot is gaining, told as the price of the coins it started with. */
const EffectivePrice: React.FC<{ account: Account; list: List }> = ({ account, list }) => {
  const { days, base, quote } = account;
  const [chosen, setChosen] = useState<number | null>(null); // an experiment; 0 is the whole history
  const number = chosen ?? list.rows?.[0]?.number ?? 0;
  const e = list.rows?.find((x) => x.number === number);
  const first = days[0];
  const waiting = !list.rows && !list.failed && chosen === null;
  const points = waiting
    ? null
    : e
    ? experimentPrice(e, days)
    : effectivePrice({ base: first.base, quote: first.value - first.base * first.close, price: first.close }, days.slice(1));
  const start = e ? moment(e.startedAt) : short(first.date);
  const labels = points?.map((p) => (p.date ? full(p.date) : `Início, ${start}`)) || [];
  const now = points?.[points.length - 1];
  const initial = points?.[0].effective || 0;
  const change = now ? (now.effective / initial - 1) * 100 : 0;
  const flat = Math.abs(now?.gain || 0) < 0.005;
  const exact = (v: number) => `${num(v)} ${quote}`;
  return (
    <Panel
      index={1}
      title="Preço efetivo"
      legend={[
        { name: 'Preço efetivo', key: 'main' },
        { name: 'Preço inicial', key: 'ref' },
      ]}
      note={`Por quanto teria saído cada ${base} do início, contando o que o robô ganhou ou perdeu: o saldo volta à quantidade inicial de ${base} pelo preço do dia, e a sobra em ${quote} é dividida por ela. Mede o robô, não a conta: se o ${base} cair, o patrimônio pode cair mesmo com o preço efetivo melhorando. Não segue o filtro de período.`}
      table={points ? { head: ['Data', `Preço do ${base}`, 'Ganho do robô', 'Preço efetivo', 'Diferença do inicial'], rows: points.map((p, i) => [labels[i], num(p.price), signed(p.gain), num(p.effective), signed(p.effective - initial)]).reverse() } : undefined}
    >
      <div className="effective">
        <div className="effective-head">
          <select aria-label="Contar desde" value={number} onChange={(ev) => setChosen(Number(ev.target.value))}>
            {list.rows?.map((x) => (
              <option key={x.number} value={x.number}>
                Experimento {x.number}
              </option>
            ))}
            <option value={0}>Desde {short(first.date)}, tudo</option>
          </select>
          {now && (
            <p>
              De {num(initial)} para <b>{num(now.effective)}</b> ({pct(change)}).{' '}
              {flat ? 'O robô não ganhou nem perdeu.' : <span className={now.gain > 0 ? 'up' : 'down'}>{`O robô ${now.gain > 0 ? 'ganhou' : 'perdeu'} ${num(Math.abs(now.gain))} ${quote}.`}</span>}
            </p>
          )}
        </div>
        {points && points.length > 1 ? (
          <div className="chart-box reveal-x" key={number}>
            <TimeChart
              title="Preço efetivo"
              labels={labels}
              ticks={points.map((p) => (p.date ? short(p.date) : 'Início'))}
              series={[
                { name: 'Preço efetivo', values: points.map((p) => p.effective), main: true },
                { name: 'Preço inicial', values: points.map(() => initial) },
              ]}
              gap="Diferença"
              lowerIsBetter
              format={exact}
              formatDelta={(v) => `${signed(v)} ${quote}`}
              formatAxis={(v) => num(v, 0)}
            />
          </div>
        ) : (
          <p className="wait">{waiting ? 'Lendo os experimentos…' : points ? 'Não há dias guardados deste experimento.' : `Começou sem ${base}, então não há preço inicial para comparar.`}</p>
        )}
      </div>
    </Panel>
  );
};

const Experiments: React.FC<{ list: List }> = ({ list: { rows, failed, retry } }) => {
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
  const experiments = useExperiments(account);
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

        <EffectivePrice account={account} list={experiments} />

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
          <Experiments list={experiments} />
        </Panel>
      </div>
    </Mocked.Provider>
  );
};

export default AnalyticsView;
