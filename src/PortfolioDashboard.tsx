import React, { lazy, Suspense, useEffect, useMemo, useState } from 'react';
import DashboardView from './components/DashboardView';
import ModuleSoon from './components/ModuleSoon';
import Particles from './components/Particles';
import { DashboardSkeleton, ExecutionSkeleton } from './components/Skeleton';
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

// the page in the address (#execution), so it can be reloaded and sent to someone
const fromHash = (): ModuleId => MODULES.find((m) => `#${m.id}` === window.location.hash)?.id || 'dashboard';

const PortfolioDashboard: React.FC = () => {
  const [module, setModule] = useState<ModuleId>(fromHash);
  const [period, setPeriod] = useState<Period>('30D');
  const [search, setSearch] = useState('');
  const [menu, setMenu] = useState(false);

  const { account, error, retry } = useAccount(module === 'dashboard');
  const data = useMemo(() => (account ? fromAccount(account, period) : error ? buildPortfolio(period) : null), [account, !account && error, period]); // eslint-disable-line react-hooks/exhaustive-deps
  const source = !account ? (error ? 'Dados de exemplo' : 'Lendo a conta…') : account.demo ? 'Conta simulada' : account.testnet ? 'Binance testnet' : 'Binance';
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
        <Topbar tools={module === 'dashboard'} source={source} search={search} onSearch={setSearch} period={period} onPeriod={setPeriod} onMenu={() => setMenu(true)} />
        <main id="main" tabIndex={-1} className="content">
          {module === 'execution' ? (
            <Suspense fallback={<ExecutionSkeleton />}>
              <ExecutionView />
            </Suspense>
          ) : (
            <>
              <header className="page-head">
                <p className="eyebrow">{module === 'dashboard' ? `Visão geral · ${PERIOD_LABEL[period]}` : 'Em breve'}</p>
                <h1>{current.label}</h1>
              </header>
              {module === 'dashboard' && error && (
                <p className="notice mock-notice" role="status">
                  <span>
                    <b>{problem(error)[0]}.</b> {account ? 'Os números são da última leitura.' : 'Enquanto isso, o painel mostra dados de exemplo, marcados como "Mockado".'}
                  </span>
                  <button type="button" className="btn" onClick={retry}>
                    Tentar agora
                  </button>
                </p>
              )}
              {module === 'dashboard' && account?.demo && (
                <p className="notice demo mock-notice" role="note">
                  <span>
                    <b>Conta simulada.</b> Saldo e operações são inventados.
                  </span>
                </p>
              )}
              {module !== 'dashboard' ? (
                <ModuleSoon key={module} id={module} />
              ) : data ? (
                <DashboardView key={data.mock ? 'mock' : 'real'} data={data} period={period} search={search} />
              ) : (
                <DashboardSkeleton />
              )}
            </>
          )}
        </main>
      </div>
    </div>
  );
};

export default PortfolioDashboard;
