import React, { lazy, Suspense, useEffect, useMemo, useState } from 'react';
import AnalyticsView from './components/analytics/AnalyticsView';
import DashboardView from './components/DashboardView';
import ModuleSoon from './components/ModuleSoon';
import Particles from './components/Particles';
import { AnalyticsSkeleton, DashboardSkeleton, ExecutionSkeleton, ReportsSkeleton } from './components/Skeleton';
import ReportsView from './components/reports/ReportsView';
import Sidebar, { ModuleId, MODULES } from './components/Sidebar';
import Topbar from './components/Topbar';
import { buildPortfolio, PERIOD_LABEL, Period } from './data/portfolio';
import { fromAccount, useAccount } from './lib/account';
import { problem } from './lib/live';
import './styles/theme.css';
import './styles/dashboard.css';
import './styles/charts.css';

// its chart library loads only when the page is opened
const ExecutionView = lazy(() => import('./components/execution/ExecutionView'));

// the pages told from the account's days
const FROM_ACCOUNT: ModuleId[] = ['dashboard', 'analytics', 'reports'];

// the page in the address (#execution), so it can be reloaded and sent to someone
const fromHash = (): ModuleId => MODULES.find((m) => `#${m.id}` === window.location.hash)?.id || 'dashboard';

const EYEBROW: Partial<Record<ModuleId, (period: string) => string>> = {
  dashboard: (period) => `Visão geral · ${period}`,
  analytics: (period) => `Desempenho do robô · ${period}`,
  reports: () => 'Fechamentos da conta',
};

const PortfolioDashboard: React.FC = () => {
  const [module, setModule] = useState<ModuleId>(fromHash);
  const [period, setPeriod] = useState<Period>('30D');
  const [search, setSearch] = useState('');
  const [menu, setMenu] = useState(false);

  const { account, error, retry } = useAccount(FROM_ACCOUNT.includes(module));
  const data = useMemo(() => (account ? fromAccount(account, period) : error ? buildPortfolio(period) : null), [account, !account && error, period]); // eslint-disable-line react-hooks/exhaustive-deps
  const source = !account ? (error ? (module === 'dashboard' ? 'Dados de exemplo' : 'Sem conexão') : 'Lendo a conta…') : account.demo ? 'Conta simulada' : account.testnet ? 'Binance testnet' : 'Binance';
  const current = MODULES.find((m) => m.id === module)!;

  useEffect(() => {
    const go = () => setModule(fromHash());
    window.addEventListener('hashchange', go);
    return () => window.removeEventListener('hashchange', go);
  }, []);
  const open = (id: ModuleId) => {
    window.location.hash = id;
    window.scrollTo(0, 0);
  };

  // Lock page scroll behind the mobile drawer.
  useEffect(() => {
    document.body.style.overflow = menu ? 'hidden' : '';
    return () => {
      document.body.style.overflow = '';
    };
  }, [menu]);

  return (
    <div className="app">
      <a href="#main" className="skip-link">
        Pular para o conteúdo
      </a>
      <Particles />
      <Sidebar source={source} active={module} onSelect={open} open={menu} onClose={() => setMenu(false)} />

      <div className="main">
        <Topbar searchable={module === 'dashboard'} periods={module === 'dashboard' || module === 'analytics'} source={source} search={search} onSearch={setSearch} period={period} onPeriod={setPeriod} onMenu={() => setMenu(true)} />
        <main id="main" tabIndex={-1} className="content">
          {module === 'execution' ? (
            <Suspense fallback={<ExecutionSkeleton />}>
              <ExecutionView />
            </Suspense>
          ) : (
            <>
              <header className="page-head">
                <p className="eyebrow">{EYEBROW[module]?.(PERIOD_LABEL[period]) || 'Em breve'}</p>
                <h1>{current.label}</h1>
              </header>
              {FROM_ACCOUNT.includes(module) && error && (account || module === 'dashboard') && (
                <p className="notice mock-notice" role="status">
                  <span>
                    <b>{problem(error)[0]}.</b> {account ? 'Os números são da última leitura.' : 'Enquanto isso, o painel mostra dados de exemplo, marcados como "Mockado".'}
                  </span>
                  <button type="button" className="btn" onClick={retry}>
                    Tentar agora
                  </button>
                </p>
              )}
              {FROM_ACCOUNT.includes(module) && account?.demo && (
                <p className="notice demo mock-notice" role="note">
                  <span>
                    <b>Conta simulada.</b> Saldo e operações são inventados.
                  </span>
                </p>
              )}
              {!FROM_ACCOUNT.includes(module) ? (
                <ModuleSoon key={module} id={module} />
              ) : module === 'dashboard' ? (
                data ? (
                  <DashboardView key={data.mock ? 'mock' : 'real'} data={data} period={period} search={search} />
                ) : (
                  <DashboardSkeleton />
                )
              ) : account ? (
                module === 'analytics' ? (
                  <AnalyticsView account={account} period={period} />
                ) : (
                  <ReportsView account={account} source={source} />
                )
              ) : error ? (
                <div className="soon live-empty" role="status">
                  <h2>{problem(error)[0]}</h2>
                  <p>{problem(error)[1]}</p>
                  <button type="button" className="btn" onClick={retry}>
                    Tentar agora
                  </button>
                </div>
              ) : module === 'analytics' ? (
                <AnalyticsSkeleton />
              ) : (
                <ReportsSkeleton />
              )}
            </>
          )}
        </main>
      </div>
    </div>
  );
};

export default PortfolioDashboard;
