import React from 'react';
import ZMark from './ZMark';
import { IconAnalytics, IconBots, IconClose, IconDashboard, IconLive, IconMarkets, IconPortfolio, IconReports, IconSettings, IconUser, IconUsers } from './icons';

export type ModuleId = 'dashboard' | 'execution' | 'bots' | 'portfolio' | 'analytics' | 'markets' | 'reports' | 'users' | 'profile' | 'settings';

export const MODULES: { id: ModuleId; label: string; Icon: React.FC<{ size?: number }>; admin?: boolean; aside?: boolean }[] = [
  { id: 'dashboard', label: 'Dashboard', Icon: IconDashboard },
  { id: 'execution', label: 'Execução', Icon: IconLive },
  { id: 'bots', label: 'Bots', Icon: IconBots },
  { id: 'portfolio', label: 'Portfolio', Icon: IconPortfolio },
  { id: 'analytics', label: 'Analytics', Icon: IconAnalytics },
  { id: 'markets', label: 'Mercados', Icon: IconMarkets },
  { id: 'reports', label: 'Relatórios', Icon: IconReports },
  { id: 'users', label: 'Usuários', Icon: IconUsers, admin: true },
  // opened from the menu of the person, at the top
  { id: 'profile', label: 'Meu Perfil', Icon: IconUser, aside: true },
  { id: 'settings', label: 'Configurações', Icon: IconSettings, aside: true },
];

interface Props {
  active: ModuleId;
  source: string | null; // where the page's figures come from, when it has any of the account
  admin: boolean; // also shows what only administrators can open
  onSelect: (id: ModuleId) => void;
  open: boolean;
  onClose: () => void;
}

const Sidebar: React.FC<Props> = ({ active, source, admin, onSelect, open, onClose }) => (
  <>
    {open && <div className="scrim" onClick={onClose} aria-hidden="true" />}
    <aside className={`sidebar ${open ? 'open' : ''}`} aria-label="Navegação principal">
      <div className="brand">
        <div className="brand-mark">
          <ZMark />
        </div>
        <div className="brand-text">
          <span className="brand-name">
            Znit<i>.io</i>
          </span>
          <span className="brand-tag">Dashboard</span>
        </div>
        <button type="button" className="icon-btn sidebar-close" onClick={onClose} aria-label="Fechar menu">
          <IconClose />
        </button>
      </div>

      <nav className="nav">
        {MODULES.filter((m) => !m.aside && (admin || !m.admin)).map(({ id, label, Icon }) => (
          <button
            key={id}
            type="button"
            className={`nav-item ${active === id ? 'on' : ''}`}
            aria-current={active === id ? 'page' : undefined}
            aria-label={label}
            title={label}
            onClick={() => {
              onSelect(id);
              onClose();
            }}
          >
            <Icon />
            <span>{label}</span>
          </button>
        ))}
      </nav>

      {source && (
        <div className="side-foot">
          <span className="dot" aria-hidden="true" />
          <span>{source}</span>
        </div>
      )}
    </aside>
  </>
);

export default Sidebar;
