import React, { useEffect, useRef, useState } from 'react';
import { moment, span } from '../../lib/format';
import { useReveal } from '../../lib/fx';
import { Action, inUse, lastSeen, Person, reason, standing, usage, usePeople } from '../../lib/users';
import KpiCard from '../KpiCard';
import Panel from '../Panel';
import { ReportsSkeleton } from '../Skeleton';
import PersonDialog, { NewPassword } from './PersonDialog';
import '../../styles/execution.css';
import '../../styles/users.css';

const DID: Record<Action, string> = {
  create: 'Criou o acesso',
  reset: 'Gerou nova senha',
  disable: 'Desativou',
  enable: 'Ativou',
  remove: 'Removeu',
  restore: 'Restaurou',
  promote: 'Tornou admin',
  demote: 'Tornou membro',
  signout: 'Encerrou as sessões',
};

const Invite: React.FC<{ act: (action: Action, user: string, role?: Person['role']) => Promise<string | undefined>; onClose: () => void }> = ({ act, onClose }) => {
  const ref = useRef<HTMLDialogElement>(null);
  const [user, setUser] = useState('');
  const [role, setRole] = useState<Person['role']>('member');
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState('');
  const [made, setMade] = useState<{ user: string; password: string } | null>(null);
  useEffect(() => ref.current?.showModal(), []);
  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setFailed('');
    const name = user.trim().toLowerCase();
    try {
      setMade({ user: name, password: (await act('create', name, role)) || '' });
    } catch (err) {
      setFailed(reason(err));
    }
    setBusy(false);
  };
  return (
    <dialog ref={ref} className="ask" aria-labelledby="invite-title" onClose={onClose}>
      <h2 id="invite-title">{made ? 'Acesso criado' : 'Novo usuário'}</h2>
      {made ? (
        <>
          <NewPassword {...made} />
          <div className="ask-actions">
            <button type="button" className="btn" onClick={() => ref.current?.close()}>
              Fechar
            </button>
          </div>
        </>
      ) : (
        <form onSubmit={save} className="invite">
          <label>
            E-mail
            <input type="email" name="email" autoComplete="off" required maxLength={100} value={user} onChange={(e) => setUser(e.target.value)} />
          </label>
          <label>
            Perfil
            <select value={role} onChange={(e) => setRole(e.target.value as Person['role'])}>
              <option value="member">Membro: vê o dashboard e gerencia bots</option>
              <option value="admin">Admin: também gerencia usuários e experimentos</option>
            </select>
          </label>
          {failed && (
            <p role="alert" className="down">
              {failed}
            </p>
          )}
          <div className="ask-actions">
            <button type="button" className="btn" onClick={() => ref.current?.close()}>
              Voltar
            </button>
            <button type="submit" className="btn main-btn" disabled={busy}>
              {busy ? 'Criando…' : 'Criar acesso'}
            </button>
          </div>
        </form>
      )}
    </dialog>
  );
};

const UsersView: React.FC<{ me: string }> = ({ me }) => {
  const { data, error, load, act } = usePeople();
  const [chosen, setChosen] = useState<string | null>(null);
  const [inviting, setInviting] = useState(false);
  const [removed, setRemoved] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  useReveal(root, !!data);

  if (!data && !error) return <ReportsSkeleton title="Usuários" />;
  if (!data)
    return (
      <div className="soon live-empty" role="status">
        <h2>A lista não carregou</h2>
        <p>{reason(error)}</p>
        <button type="button" className="btn" onClick={load}>
          Tentar agora
        </button>
      </div>
    );

  const { now, people, log } = data;
  const kept = people.filter((p) => !p.removedAt);
  const gone = people.length - kept.length;
  const active = kept.filter((p) => !p.disabled);
  const here = active.filter((p) => inUse(p, now));
  const never = kept.filter((p) => !p.entered);
  const month = usage(people, now);
  const person = people.find((p) => p.user === chosen);
  const rows = removed ? people : kept;

  return (
    <div className="view live" ref={root}>
      {Boolean(error) && (
        <p className="notice" role="status">
          A lista não atualizou. Os dados são da última leitura.
        </p>
      )}
      <div className="strip">
        <KpiCard label="Com acesso" value={String(active.length)} sub={`${active.filter((p) => p.role === 'admin').length} admin, ${kept.length - active.length} desativados`} />
        <KpiCard label="Em uso agora" value={String(here.length)} sub={here.map((p) => p.user.split('@')[0]).join(', ') || 'Ninguém'} />
        <KpiCard label="Nunca entraram" value={String(never.length)} sub={never.map((p) => p.user.split('@')[0]).join(', ') || 'Todos já entraram'} />
        <KpiCard label="Duração média da sessão" value={month.average === null ? '-' : span(month.average)} sub={`${month.visits} ${month.visits === 1 ? 'sessão' : 'sessões'} em 30 dias`} />
      </div>

      <div className="users-tools">
        {gone > 0 && (
          <label>
            <input type="checkbox" checked={removed} onChange={(e) => setRemoved(e.target.checked)} />
            Mostrar removidos ({gone})
          </label>
        )}
        <button type="button" className="btn main-btn" onClick={() => setInviting(true)}>
          Novo usuário
        </button>
      </div>

      <Panel title="Usuários" note="Duração média: do login ao logout, nos últimos 30 dias. Quem fecha a aba sem sair conta até o último momento de uso.">
        <div className="live-table users" tabIndex={0} role="region" aria-label="Usuários">
          <table>
            <thead>
              <tr>
                {['Usuário', 'Perfil', 'Situação', 'Último login', 'Último uso', 'Sessões', 'Duração média'].map((h) => (
                  <th key={h} scope="col">
                    {h}
                  </th>
                ))}
                <th scope="col">
                  <span className="sr">Ações</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {rows.map((p) => {
                const [text, look] = standing(p);
                const use = usage([p], now);
                const seen = lastSeen(p);
                return (
                  <tr key={p.user} className={p.removedAt ? 'gone' : ''}>
                    <td>
                      <button type="button" className="who" onClick={() => setChosen(p.user)}>
                        {p.user}
                      </button>
                      {p.user === me && <em> (você)</em>}
                    </td>
                    <td>{p.role === 'admin' ? <span className="via">Admin</span> : 'Membro'}</td>
                    <td>
                      <span className={`standing ${look}`}>{text}</span>
                    </td>
                    <td>{p.sessions.length ? moment(p.sessions[0].start) : p.entered ? 'Sem registro' : 'Nunca entrou'}</td>
                    <td>{inUse(p, now) ? <span className="up">Em uso agora</span> : seen ? moment(seen) : '-'}</td>
                    <td>{use.visits}</td>
                    <td>{use.average === null ? '-' : span(use.average)}</td>
                    <td>
                      <button type="button" className="btn small" aria-label={`Gerenciar ${p.user}`} onClick={() => setChosen(p.user)}>
                        Gerenciar
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Panel>

      <Panel title="Ações dos admins" index={1}>
        {log.length ? (
          <div className="live-table log" tabIndex={0} role="region" aria-label="Ações dos admins">
            <table>
              <thead>
                <tr>
                  {['Quando', 'Quem fez', 'O que fez', 'Usuário'].map((h) => (
                    <th key={h} scope="col">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {log.map((l, i) => (
                  <tr key={i}>
                    <td>{moment(l.at)}</td>
                    <td>{l.by}</td>
                    <td>{DID[l.action] || l.action}</td>
                    <td>{l.user}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="wait">Nenhuma ação ainda.</p>
        )}
      </Panel>

      {person && <PersonDialog key={person.user} person={person} self={person.user === me} now={now} act={act} onClose={() => setChosen(null)} />}
      {inviting && <Invite act={act} onClose={() => setInviting(false)} />}
    </div>
  );
};

export default UsersView;
