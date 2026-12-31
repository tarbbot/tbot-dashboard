import React, { useState } from 'react';

export interface PanelTable {
  head: string[];
  rows: (string | number)[][];
}
export interface LegendItem {
  name: string;
  key: 'main' | 'ref' | 'band' | 'box' | 'mark' | 'up' | 'down';
}

interface Props {
  title: string;
  legend?: LegendItem[];
  table?: PanelTable; // the same data as the chart, to read as text
  hidden?: boolean;
  index?: number;
  className?: string;
  children: React.ReactNode;
}

// The one container every chart uses: a flat block with a header strip, the legend and a table view.
const Panel: React.FC<Props> = ({ title, legend, table, hidden, index = 0, className = '', children }) => {
  const [asTable, setAsTable] = useState(false);
  return (
    <section className={`panel rv ${hidden ? 'is-hidden' : ''} ${className}`} style={{ ['--i' as string]: index }} aria-label={title}>
      <header className="panel-head">
        <h2>{title}</h2>
        {legend && !asTable && (
          <ul className="legend">
            {legend.map((l) => (
              <li key={l.name}>
                <i className={`key ${l.key}`} />
                {l.name}
              </li>
            ))}
          </ul>
        )}
        {table && (
          <button type="button" className="panel-toggle" aria-pressed={asTable} aria-label={`Ver ${title} em tabela`} onClick={() => setAsTable((v) => !v)}>
            Tabela
          </button>
        )}
      </header>
      <div className="panel-body">
        {/* the chart keeps its place under the table, so switching never moves the page */}
        <div className={asTable ? 'panel-under' : 'panel-chart'}>{children}</div>
        {table && asTable && (
          <div className="table-box" tabIndex={0} role="region" aria-label={`Tabela: ${title}`}>
            <table>
              <thead>
                <tr>
                  {table.head.map((c) => (
                    <th key={c} scope="col">
                      {c}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {table.rows.map((r, i) => (
                  <tr key={i}>
                    {r.map((c, k) => (
                      <td key={k}>{c}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </section>
  );
};

export default Panel;
