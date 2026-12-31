// Round axis steps (1, 2, 2.5 or 5 times a power of ten) that fall inside [lo, hi].
export const niceTicks = (lo: number, hi: number, count: number): number[] => {
  const raw = (hi - lo) / Math.max(1, count);
  if (!(raw > 0)) return [lo];
  const pow = Math.pow(10, Math.floor(Math.log10(raw)));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * pow).find((s) => s >= raw)!;
  const out: number[] = [];
  for (let i = Math.ceil(lo / step); i * step <= hi; i++) out.push(i * step || 0) /* never -0 */;
  return out;
};

// [min, max] of the values with some air above and below.
export const paddedExtent = (values: number[], pad = 0.06): [number, number] => {
  const lo = Math.min(...values);
  const hi = Math.max(...values);
  const air = (hi - lo || Math.abs(hi) || 1) * pad;
  return [lo - air, hi + air];
};

// Moves labels apart so that none sits closer than `gap` to the next, keeping them inside [top, bottom].
export const spread = (ys: number[], gap: number, top: number, bottom: number): number[] => {
  const order = ys.map((y, i) => ({ y, i })).sort((a, b) => a.y - b.y);
  order.forEach((o, k) => {
    o.y = Math.max(o.y, k ? order[k - 1].y + gap : top);
  });
  for (let k = order.length - 1; k >= 0; k--) {
    order[k].y = Math.min(order[k].y, k === order.length - 1 ? bottom : order[k + 1].y - gap);
  }
  const out = [...ys];
  order.forEach((o) => (out[o.i] = o.y));
  return out;
};
