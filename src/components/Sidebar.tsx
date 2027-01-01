import React from 'react';
import ZMark from './ZMark';
import { IconAnalytics, IconClose, IconDashboard, IconLive, IconMarkets, IconPortfolio, IconReports, IconSettings, IconUsers } from './icons';

export type ModuleId = 'dashboard' | 'execution' | 'portfolio' | 'analytics' | 'markets' | 'reports' | 'users' | 'settings';

export const MODULES: { id: ModuleId; label: string; Icon: React.FC<{ size?: number }>; admin?: boolean }[] = [
  { id: 'dashboard', label: 'Dashboard', Icon: IconDashboard },
  { id: 'execution', label: 'Execução', Icon: IconLive },
  { id: 'portfolio', label: 'Portfolio', Icon: IconPortfolio },
  { id: 'analytics', label: 'Analytics', Icon: IconAnalytics },
  { id: 'markets', label: 'Mercados', Icon: IconMarkets },
  { id: 'reports', label: 'Relatórios', Icon: IconReports },
  { id: 'users', label: 'Usuários', Icon: IconUsers, admin: true },
  { id: 'settings', label: 'Config', Icon: IconSettings },
];

interface Props {
  active: ModuleId;
  source: string; // where the dashboard's figures come from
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
        {MODULES.filter((m) => admin || !m.admin).map(({ id, label, Icon }) => (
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

      {(active === 'dashboard' || active === 'analytics' || active === 'reports') && (
        <div className="side-foot">
          <span className="dot" aria-hidden="true" />
          <span>{source}</span>
        </div>
      )}
    </aside>
  </>
);

export default Sidebar;
