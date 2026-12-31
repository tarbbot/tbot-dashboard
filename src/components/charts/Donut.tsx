import React, { useState } from 'react';

export interface Slice {
  name: string;
  share: number; // percent of the whole
  value: string;
}

interface Props {
  title: string;
  slices: Slice[];
  center: { value: string; label: string }; // what the middle says until a part is pointed at
  shape?: 'pie' | 'rings'; // one circle split in parts, or a circle per part
}

const GAP = 2.5; // px of surface between two slices

// Parts of one whole, a colour for each. Pointing at a slice or at its name lights both and fills the middle.
const Donut: React.FC<Props> = ({ title, slices, center, shape = 'pie' }) => {
  const [on, setOn] = useState<number | null>(null);
  const total = slices.reduce((t, s) => t + s.share, 0) || 1;
  const state = (i: number) => (on === null ? '' : on === i ? 'on' : 'dim');
  const point = (i: number) => ({ onPointerEnter: () => setOn(i), onPointerLeave: () => setOn(null) });
  const shown = on === null ? null : slices[on];
  const pct = (v: number) => `${v.toLocaleString('pt-BR', { maximumFractionDigits: 1 })}%`;

  let start = 0;
  return (
    <div className={`donut ${shape}`}>
      <div className="donut-box">
        <svg viewBox="0 0 200 200" role="img" aria-label={`${title}. ${slices.map((s) => `${s.name}: ${pct(s.share)}, ${s.value}`).join('. ')}`}>
          <g transform="rotate(-90 100 100)">
            {slices.map((s, i) => {
              const pie = shape === 'pie';
              const r = pie ? 78 : 95 - i * 11;
              const around = 2 * Math.PI * r;
              const part = (s.share / total) * around;
              const from = pie ? start : 0;
              start += part;
              const len = Math.max(1, pie ? part - GAP : part);
              return (
                <g key={s.name} className={`slice c${i + 1} ${state(i)}`} {...point(i)}>
                  {!pie && <circle className="slice-track" cx="100" cy="100" r={r} />}
                  <circle
                    className="slice-fill"
                    cx="100"
                    cy="100"
                    r={r}
                    strokeDasharray={`${len} ${around}`}
                    strokeDashoffset={-from}
                    style={{ ['--len' as string]: len, ['--around' as string]: around, animationDelay: `${i * 70}ms` }}
                  />
                </g>
              );
            })}
          </g>
        </svg>
        <div className="donut-mid" aria-hidden="true">
          <b>{shown ? pct(shown.share) : center.value}</b>
          <span>{shown ? shown.name : center.label}</span>
          {shown && shape === 'pie' && <em>{shown.value}</em>}
        </div>
      </div>
      <ul>
        {slices.map((s, i) => (
          <li key={s.name} className={state(i)} {...point(i)}>
            <i className={`c${i + 1}`} />
            <span>{s.name}</span>
            <b>{pct(s.share)}</b>
            <em>{s.value}</em>
          </li>
        ))}
      </ul>
    </div>
  );
};

export default Donut;
