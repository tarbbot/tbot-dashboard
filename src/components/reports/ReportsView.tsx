import React, { useRef, useState } from 'react';
import { Account } from '../../lib/account';
import { Closing, closings, losses, Told, toCsv } from '../../lib/analytics';
import { useExperiments } from '../../lib/experiments';
import { feesText, formatWhole, moment, num, pct, signed, told as inZone, tone } from '../../lib/format';
import { useReveal } from '../../lib/fx';
import { Mocked } from '../MockTag';
import CauseLanes from '../charts/CauseLanes';
import KpiCard from '../KpiCard';
import Panel from '../Panel';
import { RowsSkeleton } from '../Skeleton';
import '../../styles/reports.css';

type By = 'day' | 'month' | 'experiment';
const BY: [By, string][] = [
  ['day', 'Dia'],
  ['month', 'Mês'],
  ['experiment', 'Experimento'],
];

/** One column, on the screen and in the file. */
interface Column<T> {
  head: string;
  raw: (r: T) => string | number | null;
  text?: (v: number) => string;
  toned?: boolean;
  show?: (r: T) => string; // when the screen says it in another way
}

const full = (date: string) => date.split('-').reverse().join('/');
const monthName = (key: string) => new Date(`${key}-15T12:00:00`).toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' });
const stamp = (ms: number) => inZone(ms, undefined, 'sv-SE'); // 2026-12-31 18:00:00, which spreadsheets read as a date

const closingColumns = (by: By, today: string, base: string): Column<Closing>[] => [
  {
    head: by === 'day' ? 'Data' : 'Mês',
    raw: (r) => r.key,
    show: (r) => (r.key === 'total' ? 'Total' : `${by === 'day' ? full(r.key) : monthName(r.key)}${r.to === today ? (by === 'day' ? ' (hoje)' : ' (até hoje)') : ''}`),
  },
  { head: 'Patrimônio final', raw: (r) => r.close, text: num },
  { head: 'Variação', raw: (r) => r.change, text: signed, toned: true },
  { head: 'Variação %', raw: (r) => r.percent, text: pct, toned: true },
  { head: `Preço do ${base}`, raw: (r) => r.price, text: num },
  { head: `${base} %`, raw: (r) => r.move, text: pct, toned: true },
  { head: `Efeito do ${base}`, raw: (r) => r.market, text: signed, toned: true },
  { head: 'Efeito do robô', raw: (r) => r.bot, text: signed, toned: true },
  { head: 'Lucro realizado', raw: (r) => r.realized, text: signed, toned: true },
  { head: 'Compras', raw: (r) => r.buy, text: num },
  { head: 'Vendas', raw: (r) => r.sell, text: num },
  { head: 'Execuções', raw: (r) => r.fills, text: formatWhole },
  { head: 'Ordens de venda', raw: (r) => r.sells, text: formatWhole },
  { head: 'Com lucro', raw: (r) => r.wins, text: formatWhole },
  { head: 'Taxas', raw: (r) => feesText(r.fees) || null },
];

const endPrice = (r: Told, now: number) => (r.status === 'active' ? now : r.final ? r.final.price : null);
const experimentColumns = (base: string, now: number): Column<Told>[] => [
  { head: 'Experimento', raw: (r) => r.number },
  { head: 'Início', raw: (r) => stamp(r.startedAt), show: (r) => moment(r.startedAt) },
  { head: 'Fim', raw: (r) => (r.endedAt ? stamp(r.endedAt) : 'Em andamento'), show: (r) => (r.endedAt ? moment(r.endedAt) : 'Em andamento') },
  { head: 'Patrimônio inicial', raw: (r) => r.initial.base * r.initial.price + r.initial.quote, text: num },
  { head: 'Patrimônio final', raw: (r) => r.result && r.result.value, text: num },
  { head: 'Resultado', raw: (r) => r.result && r.result.total, text: signed, toned: true },
  { head: 'Resultado %', raw: (r) => r.result && r.result.percent, text: pct, toned: true },
  { head: `${base} no início`, raw: (r) => r.initial.price, text: num },
  { head: `${base} no fim`, raw: (r) => endPrice(r, now), text: num },
  {
    head: `${base} %`,
    raw: (r) => {
      const end = endPrice(r, now);
      return end === null ? null : (end / r.initial.price - 1) * 100;
    },
    text: pct,
    toned: true,
  },
  { head: `Efeito do ${base}`, raw: (r) => r.result && r.result.market, text: signed, toned: true },
  { head: 'Efeito do robô', raw: (r) => r.result && r.result.bot, text: signed, toned: true },
  { head: 'Compras', raw: (r) => r.totals.buy.cost, text: num },
  { head: 'Vendas', raw: (r) => r.totals.sell.cost, text: num },
  { head: 'Execuções', raw: (r) => r.fills, text: formatWhole },
  { head: 'Ordens criadas', raw: (r) => r.totals.created, text: formatWhole },
  { head: 'Canceladas', raw: (r) => r.totals.cancelled, text: formatWhole },
  { head: 'Taxas', raw: (r) => feesText(r.totals.fees) || null },
];

function Statement<T>({ label, columns, rows, whole }: { label: string; columns: Column<T>[]; rows: T[]; whole?: T | null }) {
  const cells = (r: T) =>
    columns.map((c) => {
      const v = c.raw(r);
      const text = c.show ? c.show(r) : v === null ? '-' : typeof v === 'number' && c.text ? c.text(v) : v;
      return <td key={c.head}>{c.toned && typeof v === 'number' ? <span className={tone(v)}>{text}</span> : text}</td>;
    });
  return (
    <div className="live-table statement" tabIndex={0} role="region" aria-label={label}>
      <table>
        <thead>
          <tr>
            {columns.map((c) => (
              <th key={c.head} scope="col">
                {c.head}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={i}>{cells(r)}</tr>
          ))}
        </tbody>
        {whole && rows.length > 1 && (
          <tfoot>
            <tr>{cells(whole)}</tr>
          </tfoot>
        )}
      </table>
    </div>
  );
}

const download = (name: string, text: string) => {
  const url = URL.createObjectURL(new Blob([text], { type: 'text/csv;charset=utf-8' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
};

const ReportsView: React.FC<{ account: Account; source: string }> = ({ account, source }) => {
  const [by, setBy] = useState<By>('day');
  const [picked, setPicked] = useState({ from: '', to: '' });
  const experiments = useExperiments(account);
  const root = useRef<HTMLDivElement>(null);

  const { days, base, quote } = account;
  const first = days[Math.min(1, days.length - 1)].date;
  const today = days[days.length - 1].date;
  const from = picked.from || first;
  const to = picked.to || today;
  const byExperiment = by === 'experiment';

  const { rows, whole } = closings(days, by === 'month' ? 'month' : 'day', from, to);
  useReveal(root, !byExperiment && !!whole); // the chart comes and goes
  const columns = closingColumns(by, today, base);
  const ofExperiments = experimentColumns(base, account.price);
  const { lost, byPrice } = losses(rows);
  const unit = by === 'day' ? 'dias' : 'meses';
  const value = (v: number) => <span className={tone(v)}>{signed(v)}</span>;
  const list = experiments.rows;
  const empty = byExperiment ? !list?.length : !rows.length;

  const save = () => {
    const table = <T,>(cols: Column<T>[], lines: T[]) => toCsv([cols.map((c) => c.head), ...lines.map((r) => cols.map((c) => c.raw(r) ?? ''))]);
    const pair = `${base}${quote}`.toLowerCase();
    if (byExperiment) download(`znit-${pair}-experimentos-${today}.csv`, table(ofExperiments, list || []));
    else download(`znit-${pair}-por-${by === 'day' ? 'dia' : 'mes'}-${whole!.from}-a-${whole!.to}.csv`, table(columns, rows));
  };

  const title = `Fechamento por ${BY.find(([id]) => id === by)![1].toLowerCase()}`;
  return (
    <Mocked.Provider value={account.demo}>
      <div className="view live report" ref={root}>
        <p className="print-only">
          {source}, {base}/{quote}. {byExperiment || !whole ? '' : `De ${full(whole.from)} a ${full(whole.to)}. `}Gerado em {inZone(account.at)}.
        </p>
        <div className="report-tools">
          <div className="seg" role="group" aria-label="Fechamento por">
            {BY.map(([id, name]) => (
              <button key={id} type="button" className={id === by ? 'on' : ''} aria-pressed={id === by} onClick={() => setBy(id)}>
                {name}
              </button>
            ))}
          </div>
          {!byExperiment && (
            <>
              <label>
                De
                <input type="date" value={from} min={first} max={today} onChange={(e) => setPicked({ ...picked, from: e.target.value })} />
              </label>
              <label>
                Até
                <input type="date" value={to} min={first} max={today} onChange={(e) => setPicked({ ...picked, to: e.target.value })} />
              </label>
            </>
          )}
          <div className="report-actions">
            <button type="button" className="btn" disabled={empty} onClick={save}>
              Baixar CSV
            </button>
            <button type="button" className="btn" disabled={empty} onClick={() => window.print()}>
              Imprimir ou salvar PDF
            </button>
          </div>
        </div>

        {!byExperiment && whole && (
          <div className="strip">
            <KpiCard label={`Patrimônio final (${quote})`} value={num(whole.close)} sub={`Começou com ${num(whole.open)}`} />
            <KpiCard label="Variação" value={signed(whole.change)} trend={tone(whole.change)} sub={pct(whole.percent)} />
            <KpiCard label="Lucro realizado" value={signed(whole.realized)} trend={tone(whole.realized)} sub={`${formatWhole(whole.wins)} de ${formatWhole(whole.sells)} vendas com lucro`} />
            <KpiCard label="Volume negociado" value={num(whole.buy + whole.sell)} sub={`${formatWhole(whole.fills)} execuções`} />
          </div>
        )}

        {!byExperiment && whole && (
          <Panel
            title="O que mudou o patrimônio"
            note={`Efeito do ${base}: o que a mudança de preço faria com o saldo parado. Efeito do robô: o resto. Cada coluna parte do saldo do fechamento anterior, e o período inteiro parte do saldo do início dele; por isso o total não é a soma das colunas. Cada faixa tem a sua escala.`}
          >
            <p className="cause-says">
              O {base} foi a {num(whole.price)} ({pct(whole.move)}). Da variação de {value(whole.change)} {quote}, {value(whole.market)} vieram do preço do {base} e {value(whole.bot)} do robô.{' '}
              {lost > 0 && rows.length > 1 && `O patrimônio caiu em ${lost} de ${rows.length} ${unit}, e o preço do ${base} pesou mais que o robô em ${byPrice} de ${lost} ${lost === 1 ? 'queda' : 'quedas'}.`}
            </p>
            <CauseLanes
              title="O que mudou o patrimônio"
              base={base}
              quote={quote}
              data={rows.slice().reverse().map((r) => ({ ...r, name: by === 'day' ? full(r.key).slice(0, 5) : `${r.key.slice(5)}/${r.key.slice(2, 4)}`, title: by === 'day' ? full(r.key) : monthName(r.key) }))}
            />
          </Panel>
        )}

        <Panel
          index={1}
          title={title}
          note={
            byExperiment
              ? `Valores em ${quote}. Efeito do ${base}: o que a mudança de preço faria com o saldo inicial parado. Efeito do robô: o resto.`
              : `Valores em ${quote}, só do par ${base}/${quote}, com o dia virando à meia-noite de Brasília. A variação inclui a mudança de preço do ${base}; o lucro realizado é o das vendas sobre o custo médio. Depósitos e saques não aparecem separados.`
          }
        >
          {!byExperiment ? (
            rows.length ? (
              <Statement label={title} columns={columns} rows={rows} whole={whole} />
            ) : (
              <p className="wait">Nenhum dia entre essas datas.</p>
            )
          ) : experiments.failed ? (
            <p className="wait" role="status">
              <button type="button" className="btn" onClick={experiments.retry}>
                Não carregou. Tentar de novo
              </button>
            </p>
          ) : list ? (
            <Statement label={title} columns={ofExperiments} rows={list} />
          ) : (
            <RowsSkeleton rows={2} cols={8} />
          )}
        </Panel>
      </div>
    </Mocked.Provider>
  );
};

export default ReportsView;
