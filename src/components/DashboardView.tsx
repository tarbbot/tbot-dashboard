import React, { useMemo, useRef } from 'react';
import { HistoryPoint, PortfolioData, Period } from '../data/portfolio';
import { matches, SEARCHABLE } from '../data/searchable';
import { useCountUp } from '../hooks/useCountUp';
import { useReveal } from '../lib/fx';
import { formatCompact, formatCurrency, formatCurrencyDelta, formatDecimal, formatPercent, formatPercentDelta, formatWhole } from '../lib/format';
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

const tail = (a: { value: number }[], n = 28) => a.slice(-n).map((x) => x.value);
const full = (d: Date) => d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' });
const short = (d: Date) => d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' });
const monthly = (d: Date) => d.toLocaleDateString('pt-BR', { month: '2-digit', year: '2-digit' });

const DashboardView: React.FC<Props> = ({ data, period, search }) => {
  const root = useRef<HTMLDivElement>(null);
  useReveal(root);

  const show = (id: string) => {
    const item = SEARCHABLE.find((s) => s.id === id);
    return !item || matches(item, search);
  };

  const total = useCountUp(data.totalCurrent, 900);
  const profit = useCountUp(data.totalProfit, 900, 80);
  const year = data.performance.find((p) => p.period === '1Y')!;

  // Everything the two daily charts need, in the shape they read.
  const daily = useMemo(() => {
    const pair = (points: HistoryPoint[], main: string, ref: string, gap: string) => ({
      labels: points.map((p) => full(p.date)),
      ticks: points.map((p) => (points.length > 120 ? monthly(p.date) : short(p.date))),
      series: [
        { name: main, values: points.map((p) => p.value), main: true },
        { name: ref, values: points.map((p) => p.benchmark) },
      ],
      table: {
        head: ['Data', main, ref, gap],
        rows: points.map((p) => [full(p.date), formatCurrency(p.value), formatCurrency(p.benchmark), formatCurrencyDelta(p.value - p.benchmark)]).reverse(),
      },
    });
    return {
      growth: pair(data.historical, 'Portfólio', 'Benchmark', 'Diferença'),
      trading: pair(data.trading, 'Trading', 'Referência', 'Diferença'),
    };
  }, [data]);

  const vol = data.volatility;

  return (
    <div ref={root} className="view">
      <div className="strip rv">
        <KpiCard hidden={!show('valor-total')} label="Valor total" value={formatCurrency(total)} trend={data.totalProfit >= 0 ? 'up' : 'down'} sub={formatPercentDelta(data.totalProfitPercent)} spark={tail(data.historical)} />
        <KpiCard hidden={!show('lucro-realizado')} label="Lucro realizado" value={formatCurrency(profit)} trend={data.totalProfit >= 0 ? 'up' : 'down'} sub={`Retorno ${formatPercent(data.totalProfitPercent)}`} spark={tail(data.trading)} />
        <KpiCard hidden={!show('ativos')} label="Ativos" value={String(data.assets.length)} sub={`Em ${data.sectors.length} setores`} />
        <KpiCard hidden={!show('performance')} label="Performance (1 ano)" value={formatPercentDelta(year.portfolio)} trend={year.portfolio >= year.benchmark ? 'up' : 'down'} sub={`Benchmark ${formatPercentDelta(year.benchmark)}`} />
      </div>

      <div className="grid-main">
        <Panel
          index={1}
          hidden={!show('crescimento')}
          title="Crescimento patrimonial"
          legend={[
            { name: 'Portfólio', key: 'main' },
            { name: 'Benchmark', key: 'ref' },
          ]}
          table={daily.growth.table}
        >
          <div className="chart-box tall reveal-x" key={period}>
            <TimeChart title="Crescimento patrimonial" labels={daily.growth.labels} ticks={daily.growth.ticks} series={daily.growth.series} gap="Diferença" format={formatCurrency} formatDelta={formatCurrencyDelta} formatAxis={formatCompact} />
          </div>
        </Panel>
        <div className="col">
          <Panel index={2} hidden={!show('setores')} title="Distribuição por setor" table={{ head: ['Setor', 'Valor', 'Parte'], rows: data.sectors.map((x) => [x.sector, formatCurrency(x.value), formatPercent(x.percentage)]) }}>
            <Donut
              title="Distribuição por setor"
              center={{ value: String(data.sectors.length), label: 'setores' }}
              slices={data.sectors.map((x) => ({ name: x.sector, share: x.percentage, value: formatCurrency(x.value) }))}
            />
          </Panel>
          <Panel index={3} hidden={!show('circulos')} title="Composição em camadas" table={{ head: ['Camada', 'Valor', 'Parte'], rows: data.layers.map((l) => [l.name, formatCurrency(l.value), `${l.percentage}%`]) }}>
            <Donut
              shape="rings"
              title="Composição em camadas"
              center={{ value: formatCompact(data.totalCurrent), label: 'R$ total' }}
              slices={data.layers.map((l) => ({ name: l.name, share: l.percentage, value: formatCurrency(l.value) }))}
            />
          </Panel>
        </div>
      </div>

      <div className="grid-main">
        <Panel
          index={1}
          title="Operações intraday"
          legend={[
            { name: 'Trading', key: 'main' },
            { name: 'Referência', key: 'ref' },
          ]}
          table={daily.trading.table}
        >
          <div className="chart-box tall reveal-x" key={period}>
            <TimeChart title="Operações intraday" labels={daily.trading.labels} ticks={daily.trading.ticks} series={daily.trading.series} gap="Diferença" gapPane format={formatCurrency} formatDelta={formatCurrencyDelta} formatAxis={formatCompact} />
          </div>
        </Panel>
        <Panel index={2} hidden={!show('volume')} title="Volume por ativo">
          <RankBars rows={data.assets.map((a) => ({ name: a.symbol, note: a.name, amount: a.quantity, value: `${formatWhole(a.quantity)} un.` }))} />
        </Panel>
      </div>

      <div className="strip small rv">
        <KpiCard label="Volume diário" value="R$ 2,8 mi" trend="up" sub="+12,5% vs ontem" />
        <KpiCard label="Posições ativas" value="18" sub="3 abertas hoje" />
        <KpiCard label="Taxa de acerto" value="68,5%" sub="Últimos 30 dias" />
      </div>

      <div className="grid-half">
        <Panel
          index={1}
          title="Análise de volatilidade"
          legend={[
            { name: 'Volatilidade', key: 'main' },
            { name: 'Banda ±8', key: 'band' },
          ]}
          table={{ head: ['Período', 'Volatilidade', 'Mínimo da banda', 'Máximo da banda'], rows: vol.map((v) => [v.time, formatDecimal(v.value), formatDecimal(v.lowerBand), formatDecimal(v.upperBand)]) }}
        >
          <div className="chart-box reveal-x" key={period}>
            <TimeChart
              title="Análise de volatilidade"
              labels={vol.map((v) => `Período ${v.time}`)}
              ticks={vol.map((v) => String(v.time))}
              series={[{ name: 'Volatilidade', values: vol.map((v) => v.value), main: true }]}
              band={{ name: 'Banda ±8', lo: vol.map((v) => v.lowerBand), hi: vol.map((v) => v.upperBand) }}
              format={formatDecimal}
              formatDelta={(v) => `${v > 0 ? '+' : ''}${formatDecimal(v)}`}
              formatAxis={formatWhole}
            />
          </div>
        </Panel>
        <Panel
          index={2}
          hidden={!show('comparativa')}
          title="Performance comparativa"
          legend={[
            { name: 'Portfólio', key: 'box' },
            { name: 'Benchmark', key: 'mark' },
          ]}
          table={{ head: ['Janela', 'Portfólio', 'Benchmark', 'Diferença (p.p.)'], rows: data.performance.map((p) => [p.period, formatPercent(p.portfolio), formatPercent(p.benchmark), formatDecimal(p.portfolio - p.benchmark)]) }}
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
