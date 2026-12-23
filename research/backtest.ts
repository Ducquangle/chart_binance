/**
 * So sánh các cách dự phóng trên dữ liệu Binance thật, kiểu walk-forward:
 * tại mỗi mốc chỉ dùng nến quá khứ, rồi đối chiếu với 24 nến tiếp theo.
 * Chạy: node research/backtest.ts
 */
import { analyzeMarketStructure } from '../src/analysis/marketStructure.ts';
import type { Candle } from '../src/types/market.ts';

const SYMBOLS = ['BTCUSDT', 'ETHUSDT', 'SOLUSDT', 'BNBUSDT'];
const INTERVALS = ['15m', '1h', '4h', '1d'];
const PAGES = 8;
const H = 24;
const HISTORY = 1000;
const Z80 = 1.2816;
const ALPHA = 0.2;

const mean = (a: number[]) => a.reduce((s, x) => s + x, 0) / a.length;
const quantile = (a: number[], q: number) => {
  const s = [...a].sort((x, y) => x - y);
  return s[Math.min(s.length - 1, Math.ceil(q * (s.length + 1)) - 1)];
};

async function download(symbol: string, interval: string): Promise<Candle[]> {
  let rows: any[] = [];
  let end = '';
  for (let i = 0; i < PAGES; i++) {
    const r = await fetch(`https://api.binance.com/api/v3/klines?symbol=${symbol}&interval=${interval}&limit=1000${end}`);
    if (!r.ok) throw new Error(`${symbol} ${interval}: HTTP ${r.status}`);
    const page = (await r.json()) as any[];
    rows = [...page, ...rows];
    if (page.length < 1000) break;
    end = `&endTime=${page[0][0] - 1}`;
  }
  return rows.slice(0, -1).map((k) => ({
    time: k[0] / 1000, open: +k[1], high: +k[2], low: +k[3], close: +k[4], volume: +k[5], closed: true,
  }));
}

// ---------- Dự báo điểm: trả về log-return dự báo sau H nến ----------
function regression(y: number[]) {
  const n = y.length, mx = (n - 1) / 2, my = mean(y);
  let a = 0, b = 0;
  y.forEach((v, i) => { a += (i - mx) * (v - my); b += (i - mx) ** 2; });
  return { slope: a / b, at: (i: number) => my + (a / b) * (i - mx) };
}
function dampedHolt(y: number[], alpha = 0.3, beta = 0.05, phi = 0.95) {
  let l = y[0], t = 0;
  for (const v of y.slice(1)) { const p = l; l = alpha * v + (1 - alpha) * (l + phi * t); t = beta * (l - p) + (1 - beta) * phi * t; }
  let s = 0; for (let i = 1; i <= H; i++) s += phi ** i;
  return l + t * s;
}
function analogs(y: number[], m = 30, k = 20) {
  const n = y.length, shape = (e: number) => {
    const w = y.slice(e - m + 1, e + 1).map((v) => v - y[e]);
    const sd = Math.sqrt(mean(w.map((v) => v * v))) || 1; return w.map((v) => v / sd);
  };
  const now = shape(n - 1), found: [number, number][] = [];
  for (let e = m; e < n - H; e++) {
    const s = shape(e); let d = 0; for (let i = 0; i < m; i++) d += (s[i] - now[i]) ** 2;
    found.push([d, y[e + H] - y[e]]);
  }
  return mean(found.sort((a, b) => a[0] - b[0]).slice(0, k).map((x) => x[1]));
}

// ---------- Độ biến động: phương sai mỗi nến tại từng thời điểm ----------
function ewma(v: number[], lambda: number) {
  const out: number[] = []; let s = mean(v.slice(0, 30));
  for (const x of v) { s = lambda * s + (1 - lambda) * x; out.push(s); }
  return out;
}

interface Origin { cluster: string; actual: number; point: Record<string, number>; band: Record<string, number> }
const origins: Origin[] = [];
const touch = { n: 0, target: 0, mirror: 0 };

function evaluate(interval: string, c: Candle[]) {
  for (let t = HISTORY; t + H < c.length; t += H) {
    const past = c.slice(t - HISTORY + 1, t + 1);
    const y = past.map((k) => Math.log(k.close));
    const now = y[y.length - 1];
    const future = c.slice(t + 1, t + 1 + H);
    const actual = Math.log(future[H - 1].close) - now;

    const app = analyzeMarketStructure(past.slice(-300), 5)!;
    let appMove = 0;
    if (app.projections.length === 1) {
      const { target } = app.projections[0];
      appMove = Math.log(target / app.price);
      const up = target > app.price, mirror = app.price * Math.exp(-appMove);
      const hi = Math.max(...future.map((k) => k.high)), lo = Math.min(...future.map((k) => k.low));
      touch.n++;
      if (up ? hi >= target : lo <= target) touch.target++;
      if (up ? lo <= mirror : hi >= mirror) touch.mirror++;
    }
    const reg = regression(y.slice(-100));
    const point = {
      'Ứng dụng hiện tại (HH/HL)': appMove,
      'Độ lệch trung bình (drift)': ((y[y.length - 1] - y[0]) / (y.length - 1)) * H,
      'Hồi quy tuyến tính 100 nến': reg.at(99 + H) - now,
      'Holt damped trend': dampedHolt(y.slice(-300)) - now,
      'Quán tính (24 nến trước)': 0.1 * (now - y[y.length - 1 - H]),
      'Mẫu hình tương tự (kNN)': analogs(y),
    };

    const r2 = y.slice(1).map((v, i) => (v - y[i]) ** 2);
    const range2 = past.slice(1).map((k, i) => {
      const hi = Math.max(k.high, past[i].close), lo = Math.min(k.low, past[i].close);
      return Math.log(hi / lo) ** 2 / (4 * Math.LN2);
    });
    const conformal = (v: number[], from: number) => {
      const scores: number[] = [];
      for (let e = Math.max(30, from); e < v.length - H; e++)
        scores.push(Math.abs(y[e + 1 + H] - y[e + 1]) / Math.sqrt(v[e] * H));
      return quantile(scores, 1 - ALPHA) * Math.sqrt(v[v.length - 1] * H);
    };
    const mix = (v: number[]) => {
      const fast = ewma(v, 0.94), slow = ewma(v, 0.99), long = mean(v);
      return v.map((_, i) => 0.3 * fast[i] + 0.4 * slow[i] + 0.3 * long);
    };
    const root = Math.sqrt(H);
    const band = {
      'Độ lệch chuẩn 300 nến': Z80 * Math.sqrt(mean(r2.slice(-300))) * root,
      'EWMA 0.94': Z80 * Math.sqrt(ewma(r2, 0.94).at(-1)!) * root,
      'EWMA + conformal 300 nến': conformal(ewma(r2, 0.94), r2.length - 300),
      'EWMA + conformal 1000 nến': conformal(ewma(r2, 0.94), 0),
      'Biên độ High-Low EWMA + conformal 1000': conformal(ewma(range2, 0.94), 0),
      'High-Low nhiều khung + conformal 1000': conformal(mix(range2), 0),
    };
    origins.push({ cluster: `${interval}@${c[t].time}`, actual, point, band });
  }
}

/** Sai số chuẩn gộp theo thời điểm, vì các coin biến động cùng nhau. */
function clustered(values: { cluster: string; v: number }[]) {
  const m = mean(values.map((x) => x.v)), sums = new Map<string, number>();
  for (const x of values) sums.set(x.cluster, (sums.get(x.cluster) ?? 0) + x.v - m);
  return { m, ci: (1.96 * Math.sqrt([...sums.values()].reduce((s, x) => s + x * x, 0))) / values.length };
}
const pct = (x: number) => (x * 100).toFixed(1) + '%';

function report(title: string, set: Origin[]) {
  console.log(`\n### ${title} (${set.length} mốc)`);
  const scale = (o: Origin) => o.band['Độ lệch chuẩn 300 nến'];
  const naive = mean(set.map((o) => Math.abs(o.actual) / scale(o)));
  console.log('Dự báo điểm | sai số so với "giá đứng yên" (>1 là tệ hơn) | đúng hướng ±CI95 | số lần chỉ hướng');
  for (const name of Object.keys(set[0].point)) {
    const err = mean(set.map((o) => Math.abs(o.actual - o.point[name]) / scale(o))) / naive;
    const calls = set.filter((o) => o.point[name] !== 0 && o.actual !== 0);
    const d = clustered(calls.map((o) => ({ cluster: o.cluster, v: +(o.point[name] > 0 === o.actual > 0) })));
    console.log(`${name} | ${err.toFixed(3)} | ${pct(d.m)} ±${pct(d.ci)} | ${calls.length}`);
  }
  console.log('Dải 80% | độ phủ thực tế ±CI95 | điểm interval score (thấp hơn là tốt hơn, chuẩn = 1)');
  const score = (o: Origin, w: number) => (2 * w + (2 / ALPHA) * Math.max(0, Math.abs(o.actual) - w)) / scale(o);
  const base = mean(set.map((o) => score(o, scale(o))));
  for (const name of Object.keys(set[0].band)) {
    const cov = clustered(set.map((o) => ({ cluster: o.cluster, v: +(Math.abs(o.actual) <= o.band[name]) })));
    console.log(`${name} | ${pct(cov.m)} ±${pct(cov.ci)} | ${(mean(set.map((o) => score(o, o.band[name]))) / base).toFixed(3)}`);
  }
}

const started = Date.now();
const jobs = SYMBOLS.flatMap((s) => INTERVALS.map((i) => [s, i] as const));
const data = await Promise.all(jobs.map(([s, i]) => download(s, i)));
jobs.forEach(([s, i], n) => {
  const c = data[n];
  evaluate(i, c);
  if (s === 'BTCUSDT') console.log(i, c.length, 'nến từ', new Date(c[0].time * 1000).toISOString().slice(0, 10));
});
report('Tổng hợp', origins);
for (const i of INTERVALS) report(i, origins.filter((o) => o.cluster.startsWith(i + '@')));
console.log(`\nỨng dụng hiện tại khi có xu hướng (${touch.n} lần): chạm mục tiêu ${pct(touch.target / touch.n)}, chạm mốc đối xứng ngược hướng ${pct(touch.mirror / touch.n)}`);
console.log(`Thời gian: ${((Date.now() - started) / 1000).toFixed(0)}s`);
