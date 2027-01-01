import React, { useState } from 'react';
import { formatCompact, num, pct, signed, tone } from '../../lib/format';
import { niceTicks } from './scale';

export interface Cause {
  name: string; // on the axis
  title: string; // in the tooltip
  price: number; // of the base, at the end
  move: number; // of the price, in percent
  market: number;
  bot: number;
  change: number; // both together
}
interface Props {
  title: string;
  base: string;
  quote: string;
  data: Cause[]; // the oldest first
}

// The price, what it did to the balance and what the bot did, one under the other by date. Each has a scale of its
// own: a fall of the price moves the balance many times more than a day of trading, and would flatten the bot's lane.
const CauseLanes: React.FC<Props> = ({ title, base, quote, data }) => {
  const [on, setOn] = useState<number | null>(null);
  const every = Math.ceil(data.length / 7);
  const shown = on !== null ? data[on] : undefined; // the dates may have changed since
  const move = (e: React.KeyboardEvent) => {
    const step = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
    if (!step) return;
    e.preventDefault();
    setOn((i) => Math.min(data.length - 1, Math.max(0, i === null ? 0 : i + step)));
  };
  const point = (e: React.PointerEvent<HTMLElement>) => {
    const box = e.currentTarget.getBoundingClientRect();
    setOn(Math.min(data.length - 1, Math.max(0, Math.floor(((e.clientX - box.left) / box.width) * data.length))));
  };

  const prices = data.map((d) => d.price);
  const room = (Math.max(...prices) - Math.min(...prices) || prices[0] * 0.01) * 0.12;
  const lane = (name: string, low: number, top: number, axis: (v: number) => string, draw: (at: (v: number) => number) => React.ReactNode) => {
    const at = (v: number) => ((v - low) / (top - low)) * 100;
    return (
      <div className="lane">
        <h3>{name}</h3>
        <div className="cols-plot">
          {niceTicks(low, top, 3).map((t) => (
            <div key={t} className={`cols-grid ${t === 0 ? 'zero' : ''}`} style={{ bottom: `${at(t)}%` }}>
              <span>{axis(t)}</span>
            </div>
          ))}
          {draw(at)}
        </div>
      </div>
    );
  };
  const effect = (name: string, key: 'market' | 'bot') => {
    const all = data.map((d) => d[key]);
    const top = Math.max(0, ...all) * 1.1;
    const low = Math.min(0, ...all) * 1.1;
    return lane(name, low, top === low ? 1 : top, formatCompact, (at) => (
      <ul>
        {data.map((d, i) => (
          <li key={d.title} className={shown && on !== i ? 'dim' : ''}>
            <div className={`col-bar ${d[key] < 0 ? 'loss' : ''}`} style={{ height: `${Math.abs(at(d[key]) - at(0))}%`, bottom: `${at(Math.min(0, d[key]))}%` }} />
          </li>
        ))}
      </ul>
    ));
  };
  const x = (i: number) => ((i + 0.5) / data.length) * 100;

  return (
    <div className="lanes cols signed" tabIndex={0} role="group" aria-roledescription="gráfico" aria-label={`${title}. Use as setas para ler cada coluna.`} onKeyDown={move} onBlur={() => setOn(null)}>
      {lane(`Preço do ${base}`, Math.min(...prices) - room, Math.max(...prices) + room, (v) => num(v, 0), (at) => (
        <>
          <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
            <polyline points={data.map((d, i) => `${x(i)},${100 - at(d.price)}`).join(' ')} />
          </svg>
          {(shown || data.length === 1) && <i className="lane-dot" style={{ left: `${x(shown ? on! : 0)}%`, bottom: `${at((shown || data[0]).price)}%` }} />}
        </>
      ))}
      {effect(`Efeito do preço do ${base}, em ${quote}`, 'market')}
      {effect(`Efeito do robô, em ${quote}`, 'bot')}
      <div className="cols-x" aria-hidden="true">
        {data.map((d, i) => (
          <span key={d.title}>{i % every ? '' : d.name}</span>
        ))}
      </div>
      <div className="lanes-hit" onPointerMove={point} onPointerDown={point} onPointerLeave={() => setOn(null)}>
        {shown && (
          <>
            <span className="lanes-line" style={{ left: `${x(on!)}%` }} />
            <div className="tip" style={x(on!) > 50 ? { left: 0 } : { right: 0 }}>
              <div className="tip-title">{shown.title}</div>
              <div className="tip-row">
                <span>Preço do {base}</span>
                <b>
                  {num(shown.price)} ({pct(shown.move)})
                </b>
              </div>
              <div className="tip-row">
                <span>Efeito do {base}</span>
                <b className={tone(shown.market)}>{signed(shown.market)}</b>
              </div>
              <div className="tip-row">
                <span>Efeito do robô</span>
                <b className={tone(shown.bot)}>{signed(shown.bot)}</b>
              </div>
              <div className="tip-row sum">
                <span>Variação</span>
                <b className={tone(shown.change)}>{signed(shown.change)}</b>
              </div>
            </div>
          </>
        )}
      </div>
      <span className="sr" aria-live="polite">
        {shown && `${shown.title}. ${base} a ${num(shown.price)}, ${pct(shown.move)}. Efeito do preço: ${signed(shown.market)}. Efeito do robô: ${signed(shown.bot)}. Variação: ${signed(shown.change)}`}
      </span>
    </div>
  );
};

export default CauseLanes;
