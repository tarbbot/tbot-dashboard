import React from 'react';
import '../styles/execution.css';
import Panel from './Panel';

// The page's shape while its data is on the way, so nothing jumps when it arrives.

export const Bone: React.FC<{ w?: string; h?: number; className?: string }> = ({ w = '100%', h = 12, className = '' }) => <span className={`bone ${className}`} style={{ width: w, height: h }} />;

const WIDTHS = ['62%', '78%', '54%', '70%', '84%', '58%'];
const Lines: React.FC<{ n: number }> = ({ n }) => (
  <div className="bone-lines">
    {Array.from({ length: n }, (_, i) => (
      <p key={i}>
        <Bone w={WIDTHS[i % WIDTHS.length]} />
        <Bone w="56px" />
      </p>
    ))}
  </div>
);

const Cards: React.FC<{ n: number; small?: boolean }> = ({ n, small }) => (
  <div className={`strip ${small ? 'small' : ''}`}>
    {Array.from({ length: n }, (_, i) => (
      <div className="kpi" key={i}>
        <Bone w="46%" />
        <Bone className="bone-value" w="72%" h={small ? 24 : 32} />
        <Bone w="58%" />
      </div>
    ))}
  </div>
);

const Chart: React.FC<{ tall?: boolean; bars?: boolean }> = ({ tall, bars }) => (
  <div className={`chart-box ${tall ? 'tall' : ''} bone-chart`}>
    {bars ? (
      <div className="bone-bars">
        {[30, 48, 40, 66, 58, 82].map((h) => (
          <span key={h} className="bone" style={{ height: `${h}%` }} />
        ))}
      </div>
    ) : (
      <svg viewBox="0 0 100 60" preserveAspectRatio="none" aria-hidden="true">
        <path d="M0 44 12 38 22 42 34 27 46 33 58 20 70 25 82 12 100 17V60H0Z" />
      </svg>
    )}
  </div>
);

const Round: React.FC = () => (
  <div className="donut">
    <div className="donut-box">
      <span className="bone bone-ring" />
    </div>
    <Lines n={6} />
  </div>
);

/** The rows of a table still to come. */
export const RowsSkeleton: React.FC<{ rows?: number; cols: number }> = ({ rows = 6, cols }) => (
  <div className="bone-rows" aria-hidden="true">
    {Array.from({ length: rows }, (_, r) => (
      <p key={r}>
        {Array.from({ length: cols }, (_c, c) => (
          <Bone key={c} w={WIDTHS[(r + c) % WIDTHS.length]} h={10} />
        ))}
      </p>
    ))}
  </div>
);

export const BookSkeleton: React.FC = () => (
  <div role="status">
    <span className="sr">Carregando o livro de ofertas</span>
    <RowsSkeleton rows={20} cols={3} />
  </div>
);

const Loading: React.FC<{ className?: string; children: React.ReactNode }> = ({ className = '', children }) => (
  <div className={`view skeleton ${className}`} aria-busy="true">
    <p className="sr" role="status">
      Lendo a conta na Binance
    </p>
    <div className="skeleton-body" aria-hidden="true" ref={(el) => el?.setAttribute('inert', '')}>
      {children}
    </div>
  </div>
);

export const DashboardSkeleton: React.FC = () => (
  <Loading>
    <Cards n={4} />
    <div className="grid-main">
      <Panel title="Crescimento patrimonial">
        <Chart tall />
      </Panel>
      <div className="col">
        <Panel title="Distribuição por setor">
          <Round />
        </Panel>
        <Panel title="Composição da carteira">
          <Round />
        </Panel>
      </div>
    </div>
    <div className="grid-main">
      <Panel title="Resultado das operações">
        <Chart tall />
      </Panel>
      <div className="col">
        <Panel title="Uso do capital">
          <Lines n={6} />
        </Panel>
        <Panel title="Volume por ativo">
          <Lines n={3} />
        </Panel>
      </div>
    </div>
    <Cards n={3} small />
    <div className="grid-half">
      <Panel title="Volatilidade do BTC">
        <Chart />
      </Panel>
      <Panel title="Performance comparativa">
        <Chart bars />
      </Panel>
    </div>
  </Loading>
);

export const AnalyticsSkeleton: React.FC = () => (
  <Loading>
    <Cards n={4} />
    <div className="grid-main">
      <Panel title="Com o robô e sem operar">
        <Chart tall />
      </Panel>
      <Panel title="Como o robô operou">
        <Lines n={9} />
      </Panel>
    </div>
    <Panel title="Queda desde o pico">
      <Chart />
    </Panel>
    <div className="grid-half">
      <Panel title="Lucro realizado por hora">
        <Chart bars />
      </Panel>
      <Panel title="Lucro realizado por dia da semana">
        <Chart bars />
      </Panel>
    </div>
  </Loading>
);

export const PortfolioSkeleton: React.FC = () => (
  <Loading>
    <Cards n={4} />
    <div className="grid-main">
      <Panel title="BTC e USDT ao longo do tempo">
        <Chart tall />
      </Panel>
      <Panel title="Posição">
        <Lines n={9} />
      </Panel>
    </div>
    <Panel title="Preço e custo médio">
      <Chart />
    </Panel>
    <Panel title="Todas as moedas">
      <RowsSkeleton rows={10} cols={6} />
    </Panel>
  </Loading>
);

export const ReportsSkeleton: React.FC<{ title?: string }> = ({ title = 'Fechamento por dia' }) => (
  <Loading>
    <Bone w="min(100%, 520px)" h={42} />
    <Cards n={4} />
    <Panel title={title}>
      <RowsSkeleton rows={14} cols={8} />
    </Panel>
  </Loading>
);

export const ExecutionSkeleton: React.FC = () => (
  <>
    <header className="page-head">
      <p className="eyebrow">Binance</p>
      <h1>Execução</h1>
    </header>
    <Loading className="live">
      <div className="ticker">
        <Bone w="min(100%, 520px)" h={20} />
      </div>
      <Cards n={4} />
      <div className="grid-main">
        <Panel title="Preço e ordens">
          <div className="live-chart">
            <Chart tall />
          </div>
        </Panel>
        <Panel title="Livro de ofertas">
          <RowsSkeleton rows={16} cols={3} />
        </Panel>
      </div>
      <div className="grid-three">
        <Panel title="Saldos">
          <Lines n={5} />
        </Panel>
        <Panel title="Resumo das ordens">
          <Lines n={5} />
        </Panel>
        <Panel title="Neste experimento">
          <Lines n={5} />
        </Panel>
      </div>
      <Panel title="Ordens abertas">
        <RowsSkeleton cols={6} />
      </Panel>
    </Loading>
  </>
);
