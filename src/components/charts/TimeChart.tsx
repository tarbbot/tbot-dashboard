import React, { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { niceTicks, paddedExtent, spread } from './scale';

export interface Series {
  name: string;
  values: number[];
  main?: boolean; // the line the chart is about; the others are drawn as context
}

interface Props {
  title: string;
  labels: string[]; // full label of each point, for the tooltip
  ticks: string[]; // short label of each point, for the axis
  series: Series[];
  band?: { name: string; lo: number[]; hi: number[] };
  gap?: string; // name of (first series - second series): shaded between the lines
  lowerIsBetter?: boolean; // a fall is then the good news
  columns?: { name: string; values: number[] }; // gains and losses of each moment, drawn under the plot
  format: (v: number) => string;
  formatDelta: (v: number) => string;
  formatAxis: (v: number) => string;
}

const AXIS_W = 82;
const AXIS_H = 26;
const TOP = 10;
const PANE = 0.24; // share of the height taken by the columns

const useSize = () => {
  const ref = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const read = () => setSize({ w: el.clientWidth, h: el.clientHeight });
    read();
    if (!('ResizeObserver' in window)) return;
    const ro = new ResizeObserver(read);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, size] as const;
};

// Lines over time, read like a trading terminal: values on the right with the last one tagged, a crosshair
// that follows the pointer or the arrow keys, and a drag that measures the change between two moments.
const TimeChart: React.FC<Props> = ({ title, labels, ticks, series, band, gap, lowerIsBetter, columns, format, formatDelta, formatAxis }) => {
  const [box, { w, h }] = useSize();
  const [at, setAt] = useState<number | null>(null);
  const [from, setFrom] = useState<number | null>(null);
  const dragging = useRef(false);
  const id = useId().replace(/:/g, '');

  const n = labels.length;
  const main = series.find((s) => s.main) ?? series[0];
  const ref = series.find((s) => s !== main);
  const diff = gap && ref ? main.values.map((v, i) => v - ref.values[i]) : null;

  const clear = () => {
    dragging.current = false;
    setAt(null);
    setFrom(null);
  };

  // On touch there is no "leave": a tap anywhere else puts the crosshair away.
  const open = at !== null;
  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => {
      if (!box.current?.contains(e.target as Node)) clear();
    };
    document.addEventListener('pointerdown', away);
    return () => document.removeEventListener('pointerdown', away);
  }, [open, box]);

  const plotW = Math.max(1, w - AXIS_W);
  const bottom = Math.max(TOP + 1, h - AXIS_H);
  const paneH = columns ? Math.round((bottom - TOP) * PANE) : 0;
  const plotB = bottom - (paneH ? paneH + 14 : 0);

  const [lo, hi] = paddedExtent([...series.flatMap((s) => s.values), ...(band ? [...band.lo, ...band.hi] : [])]);
  const inset = columns ? 10 : 5; // room for half a column, or half a marker, at both ends
  const x = (i: number) => inset + (i / Math.max(1, n - 1)) * (plotW - 2 * inset);
  const y = (v: number) => plotB - ((v - lo) / (hi - lo)) * (plotB - TOP);
  const line = (vs: number[]) => vs.map((v, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)} ${y(v).toFixed(1)}`).join('');
  const between = (a: number[], b: number[]) =>
    `${line(a)}${b
      .map((v, i) => `L${x(i).toFixed(1)} ${y(v).toFixed(1)}`)
      .reverse()
      .join('')}Z`;

  const last = n - 1;
  const tagY = spread(
    series.map((s) => y(s.values[last])),
    22,
    TOP + 10,
    plotB - 10
  );
  const yTicks = niceTicks(lo, hi, Math.max(3, Math.round((plotB - TOP) / 54)));
  const free = (v: number) => y(v) < plotB - 7 && tagY.every((t) => Math.abs(t - y(v)) > 17);

  const every = Math.max(1, Math.ceil((n - 1) / Math.max(2, Math.floor(plotW / 92))));
  const xTicks = Array.from({ length: n }, (_, i) => i).filter((i) => i % every === 0 && x(i) < plotW - 24);

  const peak = columns ? Math.max(...columns.values.map(Math.abs)) || 1 : 1;
  const zero = bottom - paneH / 2;
  const colW = Math.max(1, Math.min(14, (plotW - 2 * inset) / n - 2));

  const nearest = (clientX: number) => {
    const r = box.current!.getBoundingClientRect();
    const t = (clientX - r.left - inset) / (plotW - 2 * inset);
    return Math.min(last, Math.max(0, Math.round(t * last)));
  };

  const onKey = (e: React.KeyboardEvent) => {
    const step: Record<string, number> = { ArrowLeft: -1, ArrowRight: 1, PageUp: -Math.ceil(n / 10), PageDown: Math.ceil(n / 10), Home: -n, End: n };
    if (e.key === 'Escape') return clear();
    if (!(e.key in step)) return;
    e.preventDefault();
    const now = at ?? last;
    if (e.shiftKey) setFrom((f) => f ?? now);
    else setFrom(null);
    setAt(at === null && Math.abs(step[e.key]) < n ? last : Math.min(last, Math.max(0, now + step[e.key])));
  };

  // What the crosshair, or the measured stretch, says.
  const tip = useRef<HTMLDivElement>(null);
  // on a narrow screen neither side of the cursor may have room for it
  useLayoutEffect(() => {
    const el = tip.current;
    if (el) el.style.transform = `translateX(${Math.max(0, Math.min(el.offsetLeft, w - el.offsetWidth)) - el.offsetLeft}px)`;
  });
  const good = (v: number) => (lowerIsBetter ? v <= 0 : v >= 0);
  const measuring = at !== null && from !== null && from !== at;
  const a = measuring ? Math.min(from!, at!) : at;
  const b = measuring ? Math.max(from!, at!) : at;
  const rows =
    at === null
      ? []
      : measuring
      ? series.map((s) => {
          const d = s.values[b!] - s.values[a!];
          return { name: s.name, main: s === main, text: formatDelta(d), tone: good(d) ? 'up' : 'down' };
        })
      : series.map((s) => ({ name: s.name, main: s === main, text: format(s.values[at]), tone: '' }));
  const heading = at === null ? '' : measuring ? `${labels[a!]} → ${labels[b!]}` : labels[at];
  const spoken = `${heading}. ${rows.map((r) => `${r.name}: ${r.text}`).join('. ')}`;
  const tipLeft = at !== null && x(at) > plotW / 2;

  return (
    <div
      ref={box}
      className="tc"
      tabIndex={0}
      role="group"
      aria-roledescription="gráfico"
      aria-label={`${title}. ${series.map((s) => `${s.name}: de ${format(s.values[0])} a ${format(s.values[last])}`).join('. ')}. Use as setas para ler cada ponto e Shift com as setas para medir um trecho.`}
      onKeyDown={onKey}
      onBlur={clear}
      onPointerDown={(e) => {
        const i = nearest(e.clientX);
        setAt(i);
        setFrom(null);
        if (e.pointerType === 'mouse' && e.button === 0) {
          dragging.current = true;
          setFrom(i);
          box.current?.setPointerCapture(e.pointerId);
        }
      }}
      onPointerMove={(e) => {
        if (from !== null && !dragging.current) return; // a finished measure stays until the next press
        setAt(nearest(e.clientX));
      }}
      onPointerUp={() => {
        dragging.current = false;
        if (from === at) setFrom(null);
      }}
      onPointerCancel={clear}
      onPointerLeave={(e) => {
        if (e.pointerType === 'mouse' && !dragging.current) clear();
      }}
    >
      {w > 0 && h > 0 && (
        <svg width={w} height={h} aria-hidden="true">
          <defs>
            <linearGradient id={`${id}w`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" className="tc-wash" stopOpacity="0.2" />
              <stop offset="1" className="tc-wash" stopOpacity="0" />
            </linearGradient>
          </defs>

          {yTicks.map((v) => (
            <g key={v}>
              <line className="tc-grid" x1="0" x2={plotW} y1={y(v)} y2={y(v)} />
              {free(v) && (
                <text className="tc-tick" x={plotW + 10} y={y(v)} dy="0.35em">
                  {formatAxis(v)}
                </text>
              )}
            </g>
          ))}
          {xTicks.map((i) => (
            <text key={i} className="tc-tick" x={x(i)} y={h - 7} textAnchor={i === 0 ? 'start' : 'middle'}>
              {ticks[i]}
            </text>
          ))}
          <line className="tc-axis" x1={plotW} x2={plotW} y1="0" y2={bottom} />
          <line className="tc-axis" x1="0" x2={w} y1={bottom} y2={bottom} />

          {band && <path className="tc-band" d={between(band.hi, band.lo)} />}
          {diff && ref && <path className="tc-band" d={between(main.values, ref.values)} />}
          {!band && !diff && <path d={`${line(main.values)}L${x(last)} ${plotB}L${x(0)} ${plotB}Z`} fill={`url(#${id}w)`} />}

          {measuring && <rect className="tc-span" x={x(a!)} width={x(b!) - x(a!)} y="0" height={bottom} />}

          {series
            .filter((s) => s !== main)
            .map((s) => (
              <path key={s.name} className="tc-line" d={line(s.values)} />
            ))}
          <path className="tc-line main" d={line(main.values)} />

          {paneH > 0 && columns && (
            <g>
              <line className="tc-axis" x1="0" x2={w} y1={plotB + 7} y2={plotB + 7} />
              <line className="tc-grid" x1="0" x2={plotW} y1={zero} y2={zero} />
              <text className="tc-tick" x={plotW + 10} y={zero} dy="0.35em">
                0
              </text>
              {columns.values.map((d, i) => {
                if (!d) return null;
                const size = Math.max(1, (Math.abs(d) / peak) * (paneH / 2 - 3));
                return <rect key={i} className={d >= 0 ? 'tc-up' : 'tc-down'} opacity={at === null || (i >= a! && i <= b!) ? 1 : 0.4} x={x(i) - colW / 2} width={colW} y={d >= 0 ? zero - size : zero} height={size} />;
              })}
            </g>
          )}

          {at !== null && (
            <g>
              {measuring && <line className="tc-cross" x1={x(from!)} x2={x(from!)} y1="0" y2={bottom} />}
              <line className="tc-cross" x1={x(at)} x2={x(at)} y1="0" y2={bottom} />
              {series.map((s) => (
                <circle key={s.name} className={`tc-dot ${s === main ? 'main' : ''}`} cx={x(at)} cy={y(s.values[at])} r="4.5" />
              ))}
            </g>
          )}

          {at === null && series.map((s) => <circle key={s.name} className={`tc-dot ${s === main ? 'main' : ''}`} cx={x(last)} cy={y(s.values[last])} r="4" />)}
          {series.map((s, i) => (
            <g key={s.name} className={`tc-tag ${s === main ? 'main' : ''}`}>
              <rect x={plotW + 1} y={tagY[i] - 10} width={AXIS_W - 1} height="20" />
              <text x={plotW + 10} y={tagY[i]} dy="0.35em">
                {formatAxis(s.values[last])}
              </text>
            </g>
          ))}
        </svg>
      )}

      {at !== null && (
        <div className="tip" ref={tip} style={tipLeft ? { right: w - x(at) + 14 } : { left: x(at) + 14 }}>
          <div className="tip-title">{heading}</div>
          {rows.map((r) => (
            <div key={r.name} className="tip-row">
              <i className={r.main ? 'key main' : 'key'} />
              <span>{r.name}</span>
              <b className={r.tone}>{r.text}</b>
            </div>
          ))}
          {band && !measuring && (
            <div className="tip-row">
              <i className="key band" />
              <span>{band.name}</span>
              <b>
                {format(band.lo[at])} a {format(band.hi[at])}
              </b>
            </div>
          )}
          {columns && !measuring && (
            <div className="tip-row sum">
              <span>{columns.name}</span>
              <b className={columns.values[at] >= 0 ? 'up' : 'down'}>{formatDelta(columns.values[at])}</b>
            </div>
          )}
          {diff && !measuring && (
            <div className="tip-row sum">
              <span>{gap}</span>
              <b className={good(diff[at]) ? 'up' : 'down'}>{formatDelta(diff[at])}</b>
            </div>
          )}
          {!measuring && <div className="tip-hint">Arraste para medir um trecho</div>}
          {measuring && !columns && (
            <div className="tip-row sum">
              <span>Variação</span>
              <b>{main.values[a!] ? `${(((main.values[b!] - main.values[a!]) / Math.abs(main.values[a!])) * 100).toLocaleString('pt-BR', { maximumFractionDigits: 1, signDisplay: 'exceptZero' })}%` : '–'}</b>
            </div>
          )}
        </div>
      )}
      <span className="sr" aria-live="polite">
        {at !== null && spoken}
      </span>
    </div>
  );
};

export default TimeChart;
