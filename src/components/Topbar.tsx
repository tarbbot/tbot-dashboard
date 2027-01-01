import React, { useEffect, useMemo, useRef, useState } from 'react';
import { PERIOD_LABEL, PERIODS, Period } from '../data/portfolio';
import { matches, SEARCHABLE } from '../data/searchable';
import { Session } from '../lib/session';
import { useOutsideClose } from '../hooks/useOutsideClose';
import { IconBell, IconChevron, IconLogout, IconMessage, IconSearch, IconSettings, IconUser } from './icons';

interface Props {
  role?: Session['role'];
  searchable: boolean; // the search belongs to the dashboard, the period also to the analytics
  periods: boolean;
  source: string; // where its figures come from
  search: string;
  onSearch: (v: string) => void;
  period: Period;
  onPeriod: (p: Period) => void;
  onMenu: () => void;
  onOpen: (id: 'profile' | 'settings') => void;
}

// The name the login left for the pages to show; the session itself is not readable here.
const readUser = (): string => {
  const v = document.cookie.split('; ').find((c) => c.startsWith('znit_user='));
  try {
    return (v && decodeURIComponent(v.slice('znit_user='.length))) || 'Usuário';
  } catch {
    return 'Usuário';
  }
};

const Topbar: React.FC<Props> = ({ role, searchable, periods, source, search, onSearch, period, onPeriod, onMenu, onOpen }) => {
  const [user] = useState(readUser);
  const [panel, setPanel] = useState<null | 'notif' | 'msg' | 'user'>(null);
  const [sIdx, setSIdx] = useState(0);
  const [focused, setFocused] = useState(false);
  const searchRef = useRef<HTMLDivElement>(null);
  const bellRef = useRef<HTMLDivElement>(null);
  const msgRef = useRef<HTMLDivElement>(null);
  const userRef = useRef<HTMLDivElement>(null);

  const suggestions = useMemo(() => (search.trim() ? SEARCHABLE.filter((s) => matches(s, search)) : []), [search]);
  useEffect(() => setSIdx(0), [search]);

  useOutsideClose(searchRef, focused, () => setFocused(false));
  useOutsideClose(bellRef, panel === 'notif', () => setPanel(null));
  useOutsideClose(msgRef, panel === 'msg', () => setPanel(null));
  useOutsideClose(userRef, panel === 'user', () => setPanel(null));
  const toggle = (p: 'notif' | 'msg' | 'user') => setPanel((cur) => (cur === p ? null : p));

  const go = (id: 'profile' | 'settings') => {
    setPanel(null);
    onOpen(id);
  };

  return (
    <header className="topbar">
      <button type="button" className="icon-btn burger" onClick={onMenu} aria-label="Abrir menu">
        <i />
        <i />
        <i />
      </button>

      {searchable && (
        <div className="search" ref={searchRef} role="search">
          <IconSearch className="search-ico" />
          <input
            type="text"
            name="q"
            autoComplete="off"
            spellCheck={false}
            placeholder="Pesquisar componentes…"
            aria-label="Pesquisar componentes"
            value={search}
            onChange={(e) => onSearch(e.target.value)}
            onFocus={() => setFocused(true)}
            onKeyDown={(e) => {
              if (!suggestions.length) return;
              if (e.key === 'ArrowDown') {
                e.preventDefault();
                setSIdx((i) => (i + 1) % suggestions.length);
              } else if (e.key === 'ArrowUp') {
                e.preventDefault();
                setSIdx((i) => (i - 1 + suggestions.length) % suggestions.length);
              } else if (e.key === 'Enter') {
                onSearch(suggestions[sIdx].name);
                setFocused(false);
              }
            }}
          />
          {search && (
            <button type="button" className="search-clear" onClick={() => onSearch('')} aria-label="Limpar pesquisa">
              ×
            </button>
          )}
          {focused && suggestions.length > 0 && (
            <ul className="nav-pop suggest" role="listbox">
              {suggestions.map((s, i) => (
                <li key={s.id} role="option" aria-selected={i === sIdx}>
                  <button
                    type="button"
                    className={i === sIdx ? 'on' : ''}
                    onMouseEnter={() => setSIdx(i)}
                    onClick={() => {
                      onSearch(s.name);
                      setFocused(false);
                    }}
                  >
                    <b>{s.name}</b>
                    <span>{s.keywords.join(', ')}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
      {periods && (
        <>
          <div className="seg" role="group" aria-label="Período">
            {PERIODS.map((p) => (
              <button key={p} type="button" className={p === period ? 'on' : ''} aria-pressed={p === period} onClick={() => onPeriod(p)}>
                {p}
              </button>
            ))}
          </div>
          <select className="period-select" aria-label="Período" value={period} onChange={(e) => onPeriod(e.target.value as Period)}>
            {PERIODS.map((p) => (
              <option key={p} value={p}>
                {PERIOD_LABEL[p]}
              </option>
            ))}
          </select>

          <span className="demo-chip">{source}</span>
        </>
      )}

      <div className="topbar-actions">
        <div ref={bellRef} className="pop-anchor">
          <button type="button" className="icon-btn" aria-label="Notificações" aria-expanded={panel === 'notif'} onClick={() => toggle('notif')}>
            <IconBell />
          </button>
          {panel === 'notif' && (
            <div className="nav-pop pop empty" role="dialog" aria-label="Notificações">
              <b>Notificações</b>
              <span>Nenhuma notificação por enquanto.</span>
            </div>
          )}
        </div>
        <div ref={msgRef} className="pop-anchor">
          <button type="button" className="icon-btn" aria-label="Mensagens" aria-expanded={panel === 'msg'} onClick={() => toggle('msg')}>
            <IconMessage />
          </button>
          {panel === 'msg' && (
            <div className="nav-pop pop empty" role="dialog" aria-label="Mensagens">
              <b>Mensagens</b>
              <span>Sua caixa de entrada está vazia.</span>
            </div>
          )}
        </div>

        <div ref={userRef} className="pop-anchor">
          <button type="button" className={`user-btn ${panel === 'user' ? 'on' : ''}`} aria-expanded={panel === 'user'} aria-haspopup="menu" onClick={() => toggle('user')}>
            <span className="avatar">
              <IconUser />
            </span>
            <span className="user-txt">
              <b>{user}</b>
              <em>{role === 'admin' ? 'Admin' : role ? 'Membro' : ''}</em>
            </span>
            <IconChevron className="user-chev" />
          </button>
          {panel === 'user' && (
            <div className="nav-pop pop menu" role="menu">
              <div className="pop-id">
                <b>{user}</b>
              </div>
              <button type="button" role="menuitem" onClick={() => go('profile')}>
                <IconUser /> Meu Perfil
              </button>
              <button type="button" role="menuitem" onClick={() => go('settings')}>
                <IconSettings size={18} /> Configurações
              </button>
              <button type="button" role="menuitem" onClick={() => window.location.assign('/logout')}>
                <IconLogout /> Sair
              </button>
            </div>
          )}
        </div>
      </div>
    </header>
  );
};

export default Topbar;
