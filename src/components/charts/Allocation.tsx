import React, { useState } from 'react';
import { Part } from '../../data/portfolio';

const pct = (v: number) => `${v.toLocaleString('pt-BR', { maximumFractionDigits: 1 })}%`;

// One whole split in its layers, from the most committed (lightest) to the free one (darkest).
const Allocation: React.FC<{ total: number; layers: Part[]; notes?: string[]; format: (v: number) => string }> = ({ total, layers, notes, format }) => {
  const [on, setOn] = useState<number | null>(null);
  const cls = (i: number) => (on !== null && on !== i ? 'dim' : '');
  const hover = (i: number) => ({ onPointerEnter: () => setOn(i), onPointerLeave: () => setOn(null) });
  return (
    <div className="alloc">
      <div className="alloc-total">
        <b>{format(on === null ? total : layers[on].value)}</b>
        <span>{on === null ? 'Capital total' : layers[on].name}</span>
      </div>
      <div className="alloc-bar" role="img" aria-label={layers.map((l) => `${l.name}: ${pct(l.percentage)}, ${format(l.value)}`).join('. ')}>
        {layers.map((l, i) => (
          <div key={l.name} className={`l${i + 1} ${cls(i)}`} style={{ flexGrow: l.percentage }} {...hover(i)}>
            {l.percentage >= 16 && pct(l.percentage)}
          </div>
        ))}
      </div>
      <ul>
        {layers.map((l, i) => (
          <li key={l.name} className={cls(i)} {...hover(i)}>
            <i className={`l${i + 1}`} />
            <span>
              {l.name}
              {notes?.[i] && <small>{notes[i]}</small>}
            </span>
            <em>{format(l.value)}</em>
            <b>{pct(l.percentage)}</b>
          </li>
        ))}
      </ul>
    </div>
  );
};

export default Allocation;
