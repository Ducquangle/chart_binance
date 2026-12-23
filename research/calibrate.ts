/**
 * Hiệu chỉnh độ rộng nón: tìm hệ số trên nửa dữ liệu cũ, kiểm tra độ phủ trên nửa mới.
 * Chạy: node research/calibrate.ts
 */
import { VOLATILITY_WINDOW, candleVolatility } from '../src/analysis/volatilityCone.ts';
import type { Candle } from '../src/types/market.ts';

const SYMBOLS = ['BTCUSDT', 'ETHUSDT', 'SOLUSDT', 'BNBUSDT', 'XRPUSDT', 'ADAUSDT', 'DOGEUSDT', 'LINKUSDT'];
const INTERVALS = ['15m', '1h', '4h', '1d'];
const HORIZONS = [1, 6, 12, 24];
const PAGES = 6;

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

interface Sample { symbol: string; interval: string; h: number; late: boolean; z: number }
const samples: Sample[] = [];
const jobs = SYMBOLS.flatMap((s) => INTERVALS.map((i) => [s, i] as const));
await Promise.all(jobs.map(async ([symbol, interval]) => {
  const c = await download(symbol, interval);
  const middle = c[Math.floor((c.length + VOLATILITY_WINDOW) / 2)].time;
  for (let t = VOLATILITY_WINDOW; t + 24 < c.length; t += 24) {
    const vol = candleVolatility(c.slice(t - VOLATILITY_WINDOW, t + 1))!;
    for (const h of HORIZONS)
      samples.push({ symbol, interval, h, late: c[t].time >= middle, z: Math.abs(Math.log(c[t + h].close / c[t].close)) / (vol * Math.sqrt(h)) });
  }
}));

const quantile = (a: number[], q: number) => [...a].sort((x, y) => x - y)[Math.floor(q * a.length)];
const early = samples.filter((s) => !s.late).map((s) => s.z);
const fitted = { p50: quantile(early, 0.5), p80: quantile(early, 0.8) };
console.log(`${samples.length / HORIZONS.length} mốc. Hệ số từ nửa cũ: 50% = ${fitted.p50.toFixed(3)}, 80% = ${fitted.p80.toFixed(3)}`);

const late = samples.filter((s) => s.late);
const cover = (set: Sample[], m: number) => ((100 * set.filter((s) => s.z <= m).length) / set.length).toFixed(1).padStart(5);
console.log('\nĐộ phủ trên nửa mới (%) | chuẩn 50 | chuẩn 80 | hiệu chỉnh 50 | hiệu chỉnh 80');
const row = (name: string, set: Sample[]) =>
  console.log(name.padEnd(10), cover(set, 0.6745), cover(set, 1.2816), cover(set, fitted.p50), cover(set, fitted.p80));
row('Tất cả', late);
for (const h of HORIZONS) row(`${h} nến`, late.filter((s) => s.h === h));
for (const i of INTERVALS) row(i, late.filter((s) => s.interval === i));
for (const s of SYMBOLS) row(s, late.filter((x) => x.symbol === s));
