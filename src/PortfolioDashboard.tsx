import React, { lazy, Suspense, useEffect, useMemo, useState } from 'react';
import ProfileView from './components/account/ProfileView';
import SettingsView from './components/account/SettingsView';
import AnalyticsView from './components/analytics/AnalyticsView';
import BotsView from './components/bots/BotsView';
import DashboardView from './components/DashboardView';
import Particles from './components/Particles';
import { AnalyticsSkeleton, DashboardSkeleton, ExecutionSkeleton, PortfolioSkeleton, ReportsSkeleton } from './components/Skeleton';
import PortfolioView from './components/portfolio/PortfolioView';
import ReportsView from './components/reports/ReportsView';
import Sidebar, { ModuleId, MODULES } from './components/Sidebar';
import Topbar from './components/Topbar';
import { buildPortfolio, PERIOD_LABEL, Period } from './data/portfolio';
import { fromAccount, useAccount } from './lib/account';
import { problem } from './lib/live';
import { prefs } from './lib/prefs';
import { useSession } from './lib/session';
import './styles/theme.css';
import './styles/dashboard.css';
import './styles/charts.css';

// their chart library loads only when one of them is opened
const MarketsView = lazy(() => import('./components/markets/MarketsView'));
const ExecutionView = lazy(() => import('./components/execution/ExecutionView'));

// for administrators, so others do not load it
const UsersView = lazy(() => import('./components/users/UsersView'));

// the pages told from the account's days
const FROM_ACCOUNT: ModuleId[] = ['dashboard', 'portfolio', 'analytics', 'reports'];
// and those with a period to choose
const WITH_PERIOD: ModuleId[] = ['dashboard', 'portfolio', 'analytics'];

// the page in the address (#execution), so it can be reloaded and sent to someone
const fromHash = (): ModuleId => MODULES.find((m) => `#${m.id}` === window.location.hash)?.id || prefs().home;

const EYEBROW: Partial<Record<ModuleId, (period: string) => string>> = {
  dashboard: (period) => `Visão geral · ${period}`,
  analytics: (period) => `Desempenho do robô · ${period}`,
  reports: () => 'Fechamentos da conta',
  portfolio: (period) => `O que a conta tem · ${period}`,
  bots: () => 'Robôs rodando na AWS',
  markets: () => 'Mercado real da Binance',
  profile: () => 'Seu acesso',
  settings: () => 'Como o dashboard aparece para você',
  users: () => 'Acesso ao dashboard',
};

const PortfolioDashboard: React.FC = () => {
  const [asked, setModule] = useState<ModuleId>(fromHash);
  const session = useSession();
  const admin = session?.role === 'admin';
  // someone who is not an administrator and has the address of their page sees the dashboard
  const module = asked === 'users' && session && !admin ? 'dashboard' : asked;
  const [period, setPeriod] = useState<Period>(() => prefs().period);
  const [search, setSearch] = useState('');
  const [menu, setMenu] = useState(false);

  const { account, error, retry } = useAccount(FROM_ACCOUNT.includes(module) || module === 'markets');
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
      <Sidebar admin={admin} source={FROM_ACCOUNT.includes(module) ? source : null} active={module} onSelect={open} open={menu} onClose={() => setMenu(false)} />

      <div className="main">
        <Topbar role={session?.role} searchable={module === 'dashboard'} periods={WITH_PERIOD.includes(module)} source={source} search={search} onSearch={setSearch} period={period} onPeriod={setPeriod} onMenu={() => setMenu(true)} onOpen={open} />
        <main id="main" tabIndex={-1} className="content">
          {module === 'execution' ? (
            <Suspense fallback={<ExecutionSkeleton />}>
              <ExecutionView admin={admin} />
            </Suspense>
          ) : (
            <>
              <header className="page-head">
                <p className="eyebrow">{EYEBROW[module]?.(PERIOD_LABEL[period])}</p>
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
              {module === 'users' ? (
                session ? (
                  <Suspense fallback={<ReportsSkeleton title="Usuários" />}>
                    <UsersView me={session.user} />
                  </Suspense>
                ) : (
                  <ReportsSkeleton title="Usuários" />
                )
              ) : module === 'bots' ? (
                <BotsView />
              ) : module === 'markets' ? (
                <Suspense fallback={<PortfolioSkeleton />}>
                  <MarketsView account={account} />
                </Suspense>
              ) : module === 'profile' ? (
                <ProfileView />
              ) : module === 'settings' ? (
                <SettingsView admin={admin} />
              ) : module === 'dashboard' ? (
                data ? (
                  <DashboardView key={data.mock ? 'mock' : 'real'} data={data} period={period} search={search} />
                ) : (
                  <DashboardSkeleton />
                )
              ) : account ? (
                module === 'analytics' ? (
                  <AnalyticsView account={account} period={period} />
                ) : module === 'portfolio' ? (
                  <PortfolioView account={account} period={period} />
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
              ) : module === 'portfolio' ? (
                <PortfolioSkeleton />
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
