import React, { useMemo, useRef } from 'react';
import { Part, PERIOD_LABEL, PortfolioData, Period } from '../data/portfolio';
import { matches, SEARCHABLE } from '../data/searchable';
import { useCountUp } from '../hooks/useCountUp';
import { useReveal } from '../lib/fx';
import { formatCompact, formatCurrency, formatCurrencyDelta, formatCurrencyShort, formatDecimal, formatPercent, formatPercentDelta, formatWhole } from '../lib/format';
import Allocation from './charts/Allocation';
import Donut from './charts/Donut';
import PerformanceColumns from './charts/PerformanceColumns';
import RankBars from './charts/RankBars';
import TimeChart from './charts/TimeChart';
import KpiCard from './KpiCard';
import Panel from './Panel';

interface Props {
  data: PortfolioData;
  period: Period;
  search: string;
}

const full = (d: Date) => d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' });
const short = (d: Date) => d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' });
const monthly = (d: Date) => d.toLocaleDateString('pt-BR', { month: '2-digit', year: '2-digit' });
const usdt = (v: number) => `${formatWhole(v)} USDT`;
const usdtDelta = (v: number) => `${v > 0 ? '+' : ''}${usdt(v)}`;
const slices = (parts: Part[]) => parts.map((p) => ({ name: p.name, share: p.percentage, value: formatCurrency(p.value) }));
const partsTable = (name: string, parts: Part[]) => ({ head: [name, 'Valor', 'Parte'], rows: parts.map((p) => [p.name, formatCurrency(p.value), formatPercent(p.percentage)]) });

const DashboardView: React.FC<Props> = ({ data, period, search }) => {
  const root = useRef<HTMLDivElement>(null);
  useReveal(root);

  const show = (id: string) => {
    const item = SEARCHABLE.find((s) => s.id === id);
    return !item || matches(item, search);
  };

  const profit = data.result[data.result.length - 1];
  const totalShown = useCountUp(data.total, 900);
  const profitShown = useCountUp(profit, 900, 80);
  const year = data.performance.find((p) => p.period === '1Y')!;

  // The days of the period, shared by the three charts over time, and their tables, latest first.
  const days = useMemo(() => {
    const labels = data.dates.map(full);
    const rows = (cells: (i: number) => string[]) => labels.map((l, i) => [l, ...cells(i)]).reverse();
    return {
      labels,
      ticks: data.dates.map(data.dates.length > 120 ? monthly : short),
      growth: { head: ['Data', 'Carteira', 'Só em BTC', 'Diferença'], rows: rows((i) => [formatCurrency(data.value[i]), formatCurrency(data.onlyBtc[i]), formatCurrencyDelta(data.value[i] - data.onlyBtc[i])]) },
      result: { head: ['Data', 'Resultado do dia', 'Acumulado'], rows: rows((i) => [formatCurrencyDelta(data.dailyResult[i]), formatCurrency(data.result[i])]) },
      btc: { head: ['Data', 'BTC/USDT', 'Banda inferior', 'Banda superior'], rows: rows((i) => [data.btc.price, data.btc.lo, data.btc.hi].map((s) => formatWhole(s[i]))) },
    };
  }, [data]);

  return (
    <div ref={root} className="view">
      <div className="strip rv">
        <KpiCard hidden={!show('valor-total')} label="Valor total" value={formatCurrency(totalShown)} trend={data.change >= 0 ? 'up' : 'down'} sub={`${formatPercentDelta(data.change)} em ${PERIOD_LABEL[period]}`} spark={data.value} />
        <KpiCard hidden={!show('lucro-realizado')} label="Lucro realizado" value={formatCurrency(profitShown)} trend={profit >= 0 ? 'up' : 'down'} sub={`Em ${PERIOD_LABEL[period]}`} spark={data.result} />
        <KpiCard hidden={!show('ativos')} label="Ativos" value={String(data.assetCount)} sub={`Em ${data.sectors.length} setores`} />
        <KpiCard hidden={!show('performance')} label="Performance (1 ano)" value={formatPercentDelta(year.portfolio)} trend={year.portfolio >= year.benchmark ? 'up' : 'down'} sub={`BTC ${formatPercentDelta(year.benchmark)}`} />
      </div>

      <div className="grid-main">
        <Panel
          index={1}
          hidden={!show('crescimento')}
          title="Crescimento patrimonial"
          legend={[
            { name: 'Carteira', key: 'main' },
            { name: 'Só em BTC', key: 'ref' },
          ]}
          table={days.growth}
        >
          <div className="chart-box tall reveal-x" key={period}>
            <TimeChart
              title="Crescimento patrimonial"
              labels={days.labels}
              ticks={days.ticks}
              series={[
                { name: 'Carteira', values: data.value, main: true },
                { name: 'Só em BTC', values: data.onlyBtc },
              ]}
              gap="Diferença"
              format={formatCurrency}
              formatDelta={formatCurrencyDelta}
              formatAxis={formatCompact}
            />
          </div>
        </Panel>
        <div className="col">
          <Panel index={2} hidden={!show('setores')} title="Distribuição por setor" table={partsTable('Setor', data.sectors)}>
            <Donut title="Distribuição por setor" center={{ value: String(data.sectors.length), label: 'setores' }} slices={slices(data.sectors)} />
          </Panel>
          <Panel index={3} hidden={!show('composicao')} title="Composição da carteira" table={partsTable('Ativo', data.composition)}>
            <Donut shape="rings" title="Composição da carteira" center={{ value: String(data.assetCount), label: 'ativos' }} slices={slices(data.composition)} />
          </Panel>
        </div>
      </div>

      <div className="grid-main">
        <Panel
          index={1}
          hidden={!show('operacoes')}
          title="Resultado das operações"
          legend={[
            { name: 'Acumulado', key: 'main' },
            { name: 'Ganho do dia', key: 'up' },
            { name: 'Perda do dia', key: 'down' },
          ]}
          table={days.result}
        >
          <div className="chart-box tall reveal-x" key={period}>
            <TimeChart
              title="Resultado das operações"
              labels={days.labels}
              ticks={days.ticks}
              series={[{ name: 'Acumulado', values: data.result, main: true }]}
              columns={{ name: 'Resultado do dia', values: data.dailyResult }}
              format={formatCurrency}
              formatDelta={formatCurrencyDelta}
              formatAxis={formatCompact}
            />
          </div>
        </Panel>
        <div className="col">
          <Panel index={2} hidden={!show('capital')} title="Uso do capital" table={partsTable('Camada', data.capital)}>
            <Allocation total={data.total} layers={data.capital} notes={['Ativos comprados', 'Esperando execução', 'Em USDT, pronto para operar']} />
          </Panel>
          <Panel index={3} hidden={!show('volume')} title={`Volume por ativo em ${PERIOD_LABEL[period]}`}>
            <RankBars rows={data.volume.map((v) => ({ name: v.symbol, note: v.pair, amount: v.value, value: formatCurrencyShort(v.value) }))} />
          </Panel>
        </div>
      </div>

      <div className="strip small rv">
        <KpiCard label="Volume diário" value="R$ 2,8 mi" trend="up" sub="+12,5% vs ontem" />
        <KpiCard label="Posições ativas" value="18" sub="3 abertas hoje" />
        <KpiCard label="Taxa de acerto" value="68,5%" sub="Últimos 30 dias" />
      </div>

      <div className="grid-half">
        <Panel
          index={1}
          hidden={!show('volatilidade')}
          title="Volatilidade do BTC"
          legend={[
            { name: 'BTC/USDT', key: 'main' },
            { name: 'Banda de 20 dias', key: 'band' },
          ]}
          table={days.btc}
        >
          <div className="chart-box reveal-x" key={period}>
            <TimeChart
              title="Volatilidade do BTC"
              labels={days.labels}
              ticks={days.ticks}
              series={[{ name: 'BTC/USDT', values: data.btc.price, main: true }]}
              band={{ name: 'Banda', lo: data.btc.lo, hi: data.btc.hi }}
              format={usdt}
              formatDelta={usdtDelta}
              formatAxis={formatCompact}
            />
          </div>
        </Panel>
        <Panel
          index={2}
          hidden={!show('comparativa')}
          title="Performance comparativa"
          legend={[
            { name: 'Carteira', key: 'box' },
            { name: 'BTC', key: 'mark' },
          ]}
          table={{ head: ['Janela', 'Carteira', 'BTC', 'Diferença (p.p.)'], rows: data.performance.map((p) => [p.period, formatPercent(p.portfolio), formatPercent(p.benchmark), formatDecimal(p.portfolio - p.benchmark)]) }}
        >
          <div className="chart-box">
            <PerformanceColumns data={data.performance} />
          </div>
        </Panel>
      </div>
    </div>
  );
};

export default DashboardView;
