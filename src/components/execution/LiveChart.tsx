// The playground's price chart (landing-page, components/playground/Chart.tsx) for a live account: candles, the
// experiment shaded from where it started, the bot's fills as arrows and its open orders as lines.
import React, { forwardRef, useEffect, useImperativeHandle, useRef } from 'react';
import {
  AreaSeries,
  CandlestickSeries,
  ColorType,
  HistogramSeries,
  createChart,
  createSeriesMarkers,
  LineStyle,
  type IChartApi,
  type IPriceLine,
  type ISeriesApi,
  type ISeriesMarkersPluginApi,
  type Time,
  type UTCTimestamp,
} from 'lightweight-charts';
import { told } from '../../lib/format';
import type { Candle, Order, Side, Trade } from '../../lib/live';

const C = { line: '#1d2227', grid: '#111418', mute: '#7c858d', acc: '#36e0ee', up: '#3ddc97', down: '#f0616d' };
const LINES = 6; // per side, the ones closest to the price

// the chart draws in UTC; shifted, its axis reads the time zone the person chose
const local = (t: number) => (Date.parse(`${told(t * 1000, undefined, 'sv-SE').replace(' ', 'T')}Z`) / 1000) as UTCTimestamp;
const volume = (c: Candle) => ({ time: local(c.time), value: c.volume, color: c.close >= c.open ? 'rgba(61,220,151,0.28)' : 'rgba(240,97,109,0.28)' });
const bar = (c: Candle) => ({ time: local(c.time), open: c.open, high: c.high, low: c.low, close: c.close });

export interface ChartHandle {
  setCandles: (c: Candle[]) => void;
  update: (c: Candle) => void;
}
interface Props {
  startedAt?: number; // of the experiment to shade; without it, only the market
  orders: Order[];
  trades: Trade[];
  label: string;
}
interface Parts {
  chart: IChartApi;
  candles: ISeriesApi<'Candlestick'>;
  vol: ISeriesApi<'Histogram'>;
  zone: ISeriesApi<'Area'>;
  marks: ISeriesMarkersPluginApi<Time>;
  lines: Map<string, IPriceLine>;
  times: number[];
}

const LiveChart = forwardRef<ChartHandle, Props>(({ startedAt, orders, trades, label }, ref) => {
  const host = useRef<HTMLDivElement>(null);
  const parts = useRef<Parts | null>(null);
  const live = useRef({ startedAt, trades });
  live.current = { startedAt, trades };

  // the start and the fills sit on candles, so they are placed again when the candles change
  const place = () => {
    const p = parts.current;
    if (!p || !p.times.length) return;
    const { startedAt: start = Infinity, trades: all } = live.current;
    const candleOf = (ms: number) => {
      let i = p.times.length - 1;
      while (i >= 0 && p.times[i] > ms / 1000) i--;
      return p.times[i];
    };
    const from = start === Infinity ? Infinity : candleOf(start) ?? p.times[0];
    p.zone.setData(p.times.filter((t) => t >= from).map((t) => ({ time: local(t), value: 1 })));
    // one arrow for each side of a candle, however many fills it had
    const seen = new Map<string, { time: number; side: Side }>();
    all.forEach((t) => {
      const time = t.time >= start ? candleOf(t.time) : undefined;
      if (time !== undefined) seen.set(`${time}${t.side}`, { time, side: t.side });
    });
    p.marks.setMarkers(
      Array.from(seen.values())
        .sort((a, b) => a.time - b.time)
        .map(({ time, side }) => ({
          time: local(time),
          position: side === 'buy' ? ('belowBar' as const) : ('aboveBar' as const),
          shape: side === 'buy' ? ('arrowUp' as const) : ('arrowDown' as const),
          color: side === 'buy' ? C.up : C.down,
          size: 0.9,
        }))
    );
  };

  useEffect(() => {
    const chart = createChart(host.current!, {
      autoSize: true,
      layout: { background: { type: ColorType.Solid, color: 'transparent' }, textColor: C.mute, fontFamily: "'JetBrains Mono', ui-monospace, Menlo, monospace", fontSize: 11 },
      grid: { vertLines: { color: C.grid }, horzLines: { color: C.grid } },
      crosshair: { mode: 0, vertLine: { color: '#3a424a', labelBackgroundColor: C.line }, horzLine: { color: '#3a424a', labelBackgroundColor: C.line } },
      localization: { locale: 'pt-BR', priceFormatter: (v: number) => v.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) },
      rightPriceScale: { borderColor: C.line, scaleMargins: { top: 0.1, bottom: 0.2 } },
      timeScale: { borderColor: C.line, timeVisible: true, secondsVisible: false, barSpacing: 7, rightOffset: 4 },
      // the wheel scrolls the page; zooming takes a pinch or ctrl, and the axis can be dragged
      handleScroll: { vertTouchDrag: false, mouseWheel: false },
      handleScale: { mouseWheel: false },
    });
    const zone = chart.addSeries(AreaSeries, {
      priceScaleId: 'zone',
      lineColor: 'transparent',
      topColor: 'rgba(54,224,238,0.07)',
      bottomColor: 'rgba(54,224,238,0.07)',
      lastValueVisible: false,
      priceLineVisible: false,
      crosshairMarkerVisible: false,
      autoscaleInfoProvider: () => ({ priceRange: { minValue: 0, maxValue: 1 } }),
    });
    chart.priceScale('zone').applyOptions({ visible: false, scaleMargins: { top: 0, bottom: 0 } });
    const vol = chart.addSeries(HistogramSeries, { priceScaleId: 'vol', lastValueVisible: false, priceLineVisible: false });
    chart.priceScale('vol').applyOptions({ visible: false, scaleMargins: { top: 0.84, bottom: 0 } });
    const candles = chart.addSeries(CandlestickSeries, {
      upColor: C.up,
      downColor: C.down,
      borderUpColor: C.up,
      borderDownColor: C.down,
      wickUpColor: C.up,
      wickDownColor: C.down,
      priceLineColor: C.acc,
      priceLineStyle: LineStyle.Dashed,
    });
    parts.current = { chart, candles, vol, zone, marks: createSeriesMarkers(candles, []), lines: new Map(), times: [] };
    return () => {
      parts.current = null;
      chart.remove();
    };
  }, []);

  useImperativeHandle(ref, () => ({
    setCandles: (cs) => {
      const p = parts.current;
      if (!p) return;
      p.candles.setData(cs.map(bar));
      p.vol.setData(cs.map(volume));
      p.times = cs.map((c) => c.time);
      place();
      p.chart.timeScale().setVisibleLogicalRange({ from: cs.length - Math.min(cs.length, Math.max(40, Math.floor(host.current!.clientWidth / 8))), to: cs.length + 4 });
    },
    update: (c) => {
      const p = parts.current;
      if (!p || c.time < (p.times[p.times.length - 1] || 0)) return;
      p.candles.update(bar(c));
      p.vol.update(volume(c));
      if (p.times[p.times.length - 1] !== c.time) {
        p.times.push(c.time);
        place();
      }
    },
  }));

  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(place, [startedAt, trades]);

  useEffect(() => {
    const p = parts.current;
    if (!p) return;
    const want = new Map<string, { price: number; side: Side; best: boolean }>();
    (['buy', 'sell'] as const).forEach((side) =>
      orders
        .filter((o) => o.side === side)
        .sort((a, b) => (side === 'buy' ? b.price - a.price : a.price - b.price))
        .slice(0, LINES)
        .forEach((o, i) => want.set(`${side}${o.price}${i === 0}`, { price: o.price, side, best: i === 0 }))
    );
    p.lines.forEach((line, k) => {
      if (want.has(k)) return;
      p.candles.removePriceLine(line);
      p.lines.delete(k);
    });
    want.forEach(({ price, side, best }, k) => {
      if (p.lines.has(k)) return;
      const color = side === 'buy' ? C.up : C.down;
      p.lines.set(k, p.candles.createPriceLine({ price, color: best ? color : `${color}66`, lineWidth: 1, lineStyle: best ? LineStyle.Solid : LineStyle.Dotted, axisLabelVisible: best, title: '' }));
    });
  }, [orders]);

  return <div ref={host} className="live-chart" role="img" aria-label={label} />;
});

export default LiveChart;
