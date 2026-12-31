import React from 'react';

export interface RankRow {
  name: string;
  note?: string;
  amount: number;
  value: string;
}

// Largest first, one colour: the length is the data, and every value is written beside it.
const RankBars: React.FC<{ rows: RankRow[] }> = ({ rows }) => {
  const sorted = [...rows].sort((a, b) => b.amount - a.amount);
  const max = sorted[0]?.amount || 1;
  return (
    <ul className="rank">
      {sorted.map((r, i) => (
        <li key={r.name}>
          <span className="rank-name">{r.name}</span>
          <span className="rank-note">{r.note}</span>
          <b>{r.value}</b>
          <div className="rank-track">
            <div style={{ width: `${(r.amount / max) * 100}%`, animationDelay: `${i * 60}ms` }} />
          </div>
        </li>
      ))}
    </ul>
  );
};

export default RankBars;
