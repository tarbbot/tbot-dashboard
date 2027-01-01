import React, { useEffect, useRef, useState } from 'react';
import { moment, span } from '../../lib/format';
import { Action, howEnded, lasted, Person, reason, standing, usage } from '../../lib/users';
import Facts from '../Facts';

/** What is asked before each action, and what the button says. */
const ASK: Record<Exclude<Action, 'create'>, { name: string; text: string; do: string; harsh?: boolean }> = {
  reset: { name: 'Gerar nova senha', text: 'A senha atual deixa de valer e as sessões abertas são encerradas. Você recebe uma senha aleatória para entregar, e no próximo login a pessoa escolhe outra.', do: 'Gerar senha' },
  signout: { name: 'Encerrar sessões', text: 'A pessoa sai do dashboard em até um minuto e precisa entrar de novo. A senha continua a mesma.', do: 'Encerrar' },
  promote: { name: 'Tornar admin', text: 'A pessoa passa a gerenciar usuários, inclusive você, e a abrir novos experimentos.', do: 'Tornar admin' },
  demote: { name: 'Tornar membro', text: 'A pessoa deixa de gerenciar usuários e de abrir novos experimentos. Continua vendo o resto.', do: 'Tornar membro' },
  disable: { name: 'Desativar', text: 'A pessoa sai do dashboard em até um minuto e não consegue entrar até você ativar de novo.', do: 'Desativar', harsh: true },
  enable: { name: 'Ativar', text: 'A pessoa volta a entrar com a senha que já tinha.', do: 'Ativar' },
  remove: { name: 'Remover', text: 'A pessoa perde o acesso e sai da lista. O histórico fica guardado, e dá para restaurar depois.', do: 'Remover', harsh: true },
  restore: { name: 'Restaurar', text: 'A pessoa volta para a lista, com o perfil e a senha de antes.', do: 'Restaurar' },
};

export const NewPassword: React.FC<{ user: string; password: string }> = ({ user, password }) => {
  const [copied, setCopied] = useState(false);
  return (
    <div className="new-pass" role="status">
      <p>
        Senha de <b>{user}</b>. Ela aparece só agora: copie e entregue por um canal seguro. No próximo login, a pessoa define a própria senha.
      </p>
      <div>
        <code>{password}</code>
        <button type="button" className="btn" onClick={() => navigator.clipboard.writeText(password).then(() => setCopied(true), () => undefined)}>
          {copied ? 'Copiada' : 'Copiar'}
        </button>
      </div>
    </div>
  );
};

interface Props {
  person: Person;
  self: boolean;
  now: number;
  act: (action: Action, user: string) => Promise<string | undefined>;
  onClose: () => void;
}

const PersonDialog: React.FC<Props> = ({ person: p, self, now, act, onClose }) => {
  const ref = useRef<HTMLDialogElement>(null);
  const [asking, setAsking] = useState<Exclude<Action, 'create'> | null>(null);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState('');
  const [password, setPassword] = useState('');
  useEffect(() => ref.current?.showModal(), []);

  const confirm = async () => {
    if (!asking) return;
    setBusy(true);
    setFailed('');
    try {
      setPassword((await act(asking, p.user)) || '');
      setAsking(null);
    } catch (e) {
      setFailed(reason(e));
    }
    setBusy(false);
  };

  const month = usage([p], now);
  const choices: Exclude<Action, 'create'>[] = p.removedAt ? ['restore'] : ['reset', 'signout', p.role === 'admin' ? 'demote' : 'promote', p.disabled ? 'enable' : 'disable', 'remove'];
  return (
    <dialog ref={ref} className="ask person" aria-labelledby="person-name" onClose={onClose}>
      <h2 id="person-name">{p.user}</h2>
      {password && <NewPassword user={p.user} password={password} />}
      <div className="person-facts">
        <Facts
          rows={[
            ['Perfil', p.role === 'admin' ? 'Admin' : 'Membro'],
            ['Situação', standing(p)[0]],
            ['Criado', p.createdAt ? `${moment(p.createdAt)}${p.createdBy ? `, por ${p.createdBy}` : ''}` : 'Antes do registro'],
            ['Senha definida', p.passwordAt ? moment(p.passwordAt) : 'Antes do registro'],
            ['Senhas erradas desde o último login', p.fails && p.failedAt ? `${p.fails}, a última em ${moment(p.failedAt)}` : '0'],
            ['Logins registrados', String(p.count)],
            ['Duração média, 30 dias', month.average === null ? '-' : span(month.average)],
            ['Tempo com a tela aberta, 30 dias', month.visits ? span(month.active) : '-'],
          ]}
        />
      </div>

      <h3>Sessões</h3>
      {p.sessions.length ? (
        <div className="live-table visits" tabIndex={0} role="region" aria-label={`Sessões de ${p.user}`}>
          <table>
            <thead>
              <tr>
                {['Login', 'Fim', 'Duração', 'Tela aberta', 'Como terminou', 'Aparelho'].map((h) => (
                  <th key={h} scope="col">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {p.sessions.map((v) => {
                const how = howEnded(v, now);
                return (
                  <tr key={v.start}>
                    <td>{moment(v.start)}</td>
                    <td>{how === 'Em uso' ? '-' : moment(v.end || v.seen)}</td>
                    <td>{span(lasted(v))}</td>
                    <td>{span(v.active)}</td>
                    <td>{how}</td>
                    <td>{v.device || '-'}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : (
        <p className="person-none">{p.entered ? 'Já entrou, mas antes de as sessões começarem a ser registradas.' : 'Nunca entrou.'}</p>
      )}
      {p.sessions.length > 0 && <p className="person-note">Quem fecha a aba sem sair não gera logout: nesse caso, o fim é o último momento de uso.</p>}

      {asking ? (
        <div className="person-ask">
          <p>
            <b>{ASK[asking].name}?</b> {ASK[asking].text}
          </p>
          {failed && (
            <p role="alert" className="down">
              {failed}
            </p>
          )}
          <div className="ask-actions">
            <button type="button" className="btn" disabled={busy} onClick={() => setAsking(null)}>
              Voltar
            </button>
            <button type="button" className={`btn ${ASK[asking].harsh ? 'harsh' : 'main-btn'}`} disabled={busy} onClick={confirm} autoFocus>
              {busy ? 'Aguarde…' : ASK[asking].do}
            </button>
          </div>
        </div>
      ) : (
        <div className="ask-actions">
          {self ? (
            <p className="person-self">Este é o seu acesso. Só outro admin pode mudá-lo.</p>
          ) : (
            choices.map((c) => (
              <button
                key={c}
                type="button"
                className={`btn ${ASK[c].harsh ? 'harsh' : ''}`}
                onClick={() => {
                  setFailed('');
                  setPassword('');
                  setAsking(c);
                }}
              >
                {ASK[c].name}
              </button>
            ))
          )}
          <button type="button" className="btn" onClick={() => ref.current?.close()}>
            Fechar
          </button>
        </div>
      )}
    </dialog>
  );
};

export default PersonDialog;
