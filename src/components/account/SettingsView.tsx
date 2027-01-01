import React, { useCallback, useEffect, useRef, useState } from 'react';
import { PERIOD_LABEL, PERIODS } from '../../data/portfolio';
import { useReveal } from '../../lib/fx';
import { formatWhole, told } from '../../lib/format';
import { CHECKS } from '../../lib/health';
import { HOMES, Prefs, setPrefs, usePrefs, ZONES } from '../../lib/prefs';
import Panel from '../Panel';
import { MODULES } from '../Sidebar';
import '../../styles/execution.css';
import '../../styles/users.css';

interface Result {
  ok: boolean;
  text: string;
  ms: number;
}

const Connections: React.FC = () => {
  const [results, setResults] = useState<(Result | null)[]>(CHECKS.map(() => null));
  const round = useRef(0);
  const run = useCallback(() => {
    const mine = ++round.current;
    setResults(CHECKS.map(() => null));
    CHECKS.forEach(async (c, i) => {
      const from = performance.now();
      const r = await c.run().then(
        (text) => ({ ok: true, text }),
        (e) => ({ ok: false, text: e instanceof TypeError ? 'Sem resposta' : e.message || 'Sem resposta' })
      );
      if (mine === round.current) setResults((all) => all.map((x, k) => (k === i ? { ...r, ms: performance.now() - from } : x)));
    });
  }, []);
  useEffect(run, [run]);
  return (
    <>
      <div className="live-table health" tabIndex={0} role="region" aria-label="Conexões">
        <table>
          <thead>
            <tr>
              {['Serviço', 'Para que serve', 'Estado', 'Tempo'].map((h) => (
                <th key={h} scope="col">
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {CHECKS.map((c, i) => {
              const r = results[i];
              return (
                <tr key={c.name}>
                  <td>{c.name}</td>
                  <td>{c.what}</td>
                  <td>
                    <span className={`standing ${r ? (r.ok ? 'up' : 'down') : ''}`}>{r ? r.text : 'Verificando…'}</span>
                  </td>
                  <td>{r ? `${formatWhole(r.ms)} ms` : '-'}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <div className="own-tools end">
        <button type="button" className="btn" disabled={results.some((r) => !r)} onClick={run}>
          Verificar de novo
        </button>
      </div>
    </>
  );
};

const SettingsView: React.FC<{ admin: boolean }> = ({ admin }) => {
  const root = useRef<HTMLDivElement>(null);
  useReveal(root, admin);
  const p = usePrefs();
  const choose = (name: keyof Prefs, label: string, options: [string, string][], hint: string) => (
    <label>
      <span>
        {label}
        <small>{hint}</small>
      </span>
      <select value={p[name]} onChange={(e) => setPrefs({ [name]: e.target.value })}>
        {options.map(([v, text]) => (
          <option key={v} value={v}>
            {text}
          </option>
        ))}
      </select>
    </label>
  );
  return (
    <div className="view live" ref={root}>
      <Panel title="Preferências" note="Ficam guardadas neste navegador e valem na hora.">
        <div className="prefs">
          {choose('home', 'Tela inicial', HOMES.map((h) => [h, MODULES.find((m) => m.id === h)!.label]), 'A que abre depois do login')}
          {choose('period', 'Período padrão', PERIODS.map((x) => [x, PERIOD_LABEL[x]]), 'O que já vem escolhido ao abrir o dashboard')}
          {choose('zone', 'Fuso horário', ZONES, `Agora são ${told(Date.now(), { hour: '2-digit', minute: '2-digit' })}. Os dias dos gráficos e relatórios sempre viram à meia-noite de Brasília`)}
        </div>
      </Panel>
      {admin && (
        <Panel index={1} title="Conexões" note="Testadas agora, a partir deste navegador.">
          <Connections />
        </Panel>
      )}
    </div>
  );
};

export default SettingsView;
