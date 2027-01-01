import React, { useRef, useState } from 'react';
import { useReveal } from '../../lib/fx';
import { moment } from '../../lib/format';
import { reason, useMe } from '../../lib/users';
import Facts from '../Facts';
import Panel from '../Panel';
import { ReportsSkeleton } from '../Skeleton';
import Visits from '../users/Visits';
import '../../styles/execution.css';
import '../../styles/users.css';

const MIN = 12; // the server has the last word

const PasswordForm: React.FC<{ user: string; save: (password: string, next: string) => Promise<void> }> = ({ user, save }) => {
  const [form, setForm] = useState({ now: '', next: '', again: '' });
  const [busy, setBusy] = useState(false);
  const [said, setSaid] = useState<{ bad: boolean; text: string } | null>(null);
  const field = (name: keyof typeof form, label: string, auto: string) => (
    <label>
      {label}
      <input type="password" name={name} autoComplete={auto} required maxLength={200} value={form[name]} onChange={(e) => setForm({ ...form, [name]: e.target.value })} />
    </label>
  );
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (form.next !== form.again) return setSaid({ bad: true, text: 'As duas senhas novas são diferentes.' });
    if (form.next.length < MIN) return setSaid({ bad: true, text: `A nova senha precisa ter ${MIN} caracteres ou mais.` });
    setBusy(true);
    setSaid(null);
    try {
      await save(form.now, form.next);
      setForm({ now: '', next: '', again: '' });
      setSaid({ bad: false, text: 'Senha trocada. Os outros aparelhos saíram da sua conta.' });
    } catch (err) {
      setSaid({ bad: true, text: reason(err) });
    }
    setBusy(false);
  };
  return (
    <form onSubmit={submit} className="invite own">
      {/* tells the browser's password manager whose password it is */}
      <input type="text" name="username" autoComplete="username" value={user} readOnly hidden />
      {field('now', 'Senha atual', 'current-password')}
      {field('next', `Nova senha, com ${MIN} caracteres ou mais`, 'new-password')}
      {field('again', 'Repita a nova senha', 'new-password')}
      {said && (
        <p role={said.bad ? 'alert' : 'status'} className={said.bad ? 'down' : 'up'}>
          {said.text}
        </p>
      )}
      <button type="submit" className="btn main-btn" disabled={busy}>
        {busy ? 'Trocando…' : 'Trocar senha'}
      </button>
    </form>
  );
};

const ProfileView: React.FC = () => {
  const { me, error, load, act } = useMe();
  const root = useRef<HTMLDivElement>(null);
  useReveal(root, !!me);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState('');

  if (!me && !error) return <ReportsSkeleton title="Sessões" />;
  if (!me)
    return (
      <div className="soon live-empty" role="status">
        <h2>Seu perfil não carregou</h2>
        <p>{reason(error)}</p>
        <button type="button" className="btn" onClick={load}>
          Tentar agora
        </button>
      </div>
    );

  const others = me.sessions.filter((v) => !v.here && !v.end && me.now - v.start < 8 * 3600000).length; // a session lasts 8 hours
  const leave = async () => {
    setBusy(true);
    setFailed('');
    await act({ action: 'signout' }).catch((e) => setFailed(reason(e)));
    setBusy(false);
  };
  return (
    <div className="view live" ref={root}>
      <div className="grid-half">
        <Panel index={0} title="Seus dados">
          <Facts
            rows={[
              ['E-mail', me.user],
              ['Perfil', me.role === 'admin' ? 'Admin' : 'Membro'],
              ['Pode', me.role === 'admin' ? 'Ver tudo, gerenciar usuários e experimentos' : 'Ver os dados e relatórios'],
              ['Acesso criado', me.createdAt ? moment(me.createdAt) : 'Antes do registro'],
              ['Senha definida', me.passwordAt ? moment(me.passwordAt) : 'Antes do registro'],
            ]}
          />
        </Panel>
        <Panel index={1} title="Trocar senha">
          <PasswordForm user={me.user} save={(password, newPassword) => act({ action: 'password', password, newPassword })} />
        </Panel>
      </div>
      <Panel index={2} title="Suas sessões" note="Se não reconhecer alguma, saia dos outros aparelhos e troque a senha. Quem fecha a aba sem sair conta até o último momento de uso.">
        <div className="own-tools">
          <p>{others ? `${others} ${others === 1 ? 'outra sessão ainda vale' : 'outras sessões ainda valem'}.` : 'Nenhuma outra sessão aberta.'}</p>
          {failed && (
            <p role="alert" className="down">
              {failed}
            </p>
          )}
          <button type="button" className="btn" disabled={busy || !others} onClick={leave}>
            Sair dos outros aparelhos
          </button>
        </div>
        <Visits user={me.user} visits={me.sessions} now={me.now} />
      </Panel>
    </div>
  );
};

export default ProfileView;
