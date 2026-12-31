import React, { useState } from 'react';
import { PerformancePoint } from '../../data/portfolio';
import { formatDecimal, formatPercent } from '../../lib/format';
import { niceTicks } from './scale';

// One column per window: how much the portfolio made, with the benchmark as the mark it had to pass.
const PerformanceColumns: React.FC<{ data: PerformancePoint[] }> = ({ data }) => {
  const [on, setOn] = useState<number | null>(null);
  const top = Math.max(...data.flatMap((d) => [d.portfolio, d.benchmark])) * 1.14;
  const pct = (v: number) => `${(v / top) * 100}%`;

  return (
    <div className="cols">
      <div className="cols-plot">
        {niceTicks(0, top, 4).map((t) => (
          <div key={t} className="cols-grid" style={{ bottom: pct(t) }}>
            <span>{t}%</span>
          </div>
        ))}
        <ul>
          {data.map((d, i) => (
            <li
              key={d.period}
              tabIndex={0}
              className={on !== null && on !== i ? 'dim' : ''}
              aria-label={`${d.period}: portfólio ${formatPercent(d.portfolio)}, benchmark ${formatPercent(d.benchmark)}`}
              onPointerEnter={() => setOn(i)}
              onPointerLeave={() => setOn(null)}
              onFocus={() => setOn(i)}
              onBlur={() => setOn(null)}
            >
              <div className="col-bar" style={{ height: pct(d.portfolio) }} />
              <b style={{ bottom: pct(Math.max(d.portfolio, d.benchmark)) }}>{formatDecimal(d.portfolio)}</b>
              <i style={{ bottom: pct(d.benchmark) }} />
              {on === i && (
                <div className={`tip ${i >= data.length / 2 ? 'before' : 'after'}`}>
                  <div className="tip-title">{d.period}</div>
                  <div className="tip-row">
                    <i className="key box" />
                    <span>Portfólio</span>
                    <b>{formatPercent(d.portfolio)}</b>
                  </div>
                  <div className="tip-row">
                    <i className="key mark" />
                    <span>Benchmark</span>
                    <b>{formatPercent(d.benchmark)}</b>
                  </div>
                  <div className="tip-row sum">
                    <span>Diferença</span>
                    <b className={d.portfolio >= d.benchmark ? 'up' : 'down'}>
                      {d.portfolio > d.benchmark ? '+' : ''}
                      {formatDecimal(d.portfolio - d.benchmark)} p.p.
                    </b>
                  </div>
                </div>
              )}
            </li>
          ))}
        </ul>
      </div>
      <div className="cols-x" aria-hidden="true">
        {data.map((d) => (
          <span key={d.period}>{d.period}</span>
        ))}
      </div>
    </div>
  );
};

export default PerformanceColumns;
