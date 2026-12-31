import React, { lazy, Suspense, useEffect, useMemo, useState } from 'react';
import DashboardView from './components/DashboardView';
import ModuleSoon from './components/ModuleSoon';
import Particles from './components/Particles';
import Sidebar, { ModuleId, MODULES } from './components/Sidebar';
import Topbar from './components/Topbar';
import { buildPortfolio, PERIOD_LABEL, Period } from './data/portfolio';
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

  const data = useMemo(() => buildPortfolio(period), [period]);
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
      <Sidebar active={module} onSelect={open} open={menu} onClose={() => setMenu(false)} />

      <div className="main">
        <Topbar demo={module !== 'execution'} search={search} onSearch={setSearch} period={period} onPeriod={setPeriod} onMenu={() => setMenu(true)} />
        <main id="main" tabIndex={-1} className="content">
          {module === 'execution' ? (
            <Suspense fallback={null}>
              <ExecutionView />
            </Suspense>
          ) : (
            <>
              <header className="page-head">
                <p className="eyebrow">{module === 'dashboard' ? `Visão geral · ${PERIOD_LABEL[period]}` : 'Em breve'}</p>
                <h1>{current.label}</h1>
              </header>
              {module === 'dashboard' ? <DashboardView key="dashboard" data={data} period={period} search={search} /> : <ModuleSoon key={module} id={module} />}
            </>
          )}
        </main>
      </div>
    </div>
  );
};

export default PortfolioDashboard;
