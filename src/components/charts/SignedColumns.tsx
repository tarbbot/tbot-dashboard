import React, { useState } from 'react';
import { niceTicks } from './scale';

export interface SignedColumn {
  name: string; // on the axis
  title: string; // in the tooltip
  value: number;
  note?: string;
}
interface Props {
  title: string;
  label: string; // what the value is
  data: SignedColumn[];
  every?: number; // names one column in so many
  format: (v: number) => string;
  formatAxis: (v: number) => string;
}

// Gains above the line and losses below it, one column for each slot of a cycle.
const SignedColumns: React.FC<Props> = ({ title, label, data, every = 1, format, formatAxis }) => {
  const [on, setOn] = useState<number | null>(null);
  const top = Math.max(0, ...data.map((d) => d.value)) * 1.1;
  const low = Math.min(0, ...data.map((d) => d.value)) * 1.1;
  if (top === low) return <p className="wait">Nenhuma venda no período.</p>;
  const size = (v: number) => `${(Math.abs(v) / (top - low)) * 100}%`;
  const at = (v: number) => size(v - low);
  const move = (e: React.KeyboardEvent) => {
    const step = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
    if (!step) return;
    e.preventDefault();
    setOn((i) => Math.min(data.length - 1, Math.max(0, i === null ? 0 : i + step)));
  };
  return (
    <div className="cols signed" tabIndex={0} role="group" aria-roledescription="gráfico" aria-label={`${title}. Use as setas para ler cada coluna.`} onKeyDown={move} onBlur={() => setOn(null)}>
      <div className="cols-plot">
        {niceTicks(low, top, 4).map((t) => (
          <div key={t} className={`cols-grid ${t === 0 ? 'zero' : ''}`} style={{ bottom: at(t) }}>
            <span>{formatAxis(t)}</span>
          </div>
        ))}
        <ul onPointerLeave={() => setOn(null)}>
          {data.map((d, i) => (
            <li key={d.name} className={on !== null && on !== i ? 'dim' : ''} onPointerEnter={() => setOn(i)} onPointerDown={() => setOn(i)}>
              <div className={`col-bar ${d.value < 0 ? 'loss' : ''}`} style={{ height: size(d.value), bottom: at(Math.min(0, d.value)) }} />
              {on === i && (
                <div className={`tip ${i >= data.length / 2 ? 'before' : 'after'}`}>
                  <div className="tip-title">{d.title}</div>
                  <div className="tip-row">
                    <span>{label}</span>
                    <b className={d.value < 0 ? 'down' : d.value > 0 ? 'up' : ''}>{format(d.value)}</b>
                  </div>
                  {d.note && <div className="tip-hint">{d.note}</div>}
                </div>
              )}
            </li>
          ))}
        </ul>
      </div>
      <div className="cols-x" aria-hidden="true">
        {data.map((d, i) => (
          <span key={d.name}>{i % every ? '' : d.name}</span>
        ))}
      </div>
      <span className="sr" aria-live="polite">
        {on !== null && `${data[on].title}. ${label}: ${format(data[on].value)}`}
      </span>
    </div>
  );
};

export default SignedColumns;
