import React from 'react';
import { moment, span } from '../../lib/format';
import { howEnded, lasted, Visit } from '../../lib/users';

/** The sessions of one person, the newest first. */
const Visits: React.FC<{ user: string; visits: (Visit & { here?: boolean })[]; now: number }> = ({ user, visits, now }) => (
  <div className="live-table visits" tabIndex={0} role="region" aria-label={`Sessões de ${user}`}>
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
        {visits.map((v) => {
          const how = v.here ? 'Em uso' : howEnded(v, now);
          return (
            <tr key={v.start}>
              <td>{moment(v.start)}</td>
              <td>{how === 'Em uso' ? '-' : moment(v.end || v.seen)}</td>
              <td>{span(lasted(v))}</td>
              <td>{span(v.active)}</td>
              <td>{how}</td>
              <td>
                {v.device || '-'}
                {v.here && <span className="up"> (este)</span>}
              </td>
            </tr>
          );
        })}
      </tbody>
    </table>
  </div>
);

export default Visits;
