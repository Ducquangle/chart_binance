/**
 * Thử gợi ý vào lệnh trên quá khứ, có tính phí.
 * Chạy: node research/trade-plan.ts
 */
import { analyzeMarketStructure } from '../src/analysis/marketStructure.ts';
import { buildTradePlans, simulatePlan } from '../src/analysis/tradePlan.ts';
import type { Candle } from '../src/types/market.ts';

const SYMBOLS = ['BTCUSDT', 'ETHUSDT', 'SOLUSDT', 'BNBUSDT', 'XRPUSDT', 'ADAUSDT', 'DOGEUSDT', 'LINKUSDT'];
const INTERVALS = ['15m', '1h', '4h', '1d'];
const VARIANTS = [[1, 1], [2, 1], [3, 1]];
const PAGES = 6;
const BARS = 24;
const HISTORY = 300;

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

interface Trade { variant: string; interval: string; trend: string; side: string; cluster: string; r: number | null; gross: number }
const trades: Trade[] = [];
await Promise.all(SYMBOLS.flatMap((s) => INTERVALS.map(async (interval) => {
  const c = await download(s, interval);
  for (let t = HISTORY; t + 2 * BARS < c.length; t += BARS) {
    const analysis = analyzeMarketStructure(c.slice(t - HISTORY + 1, t + 1), 5, BARS)!;
    const future = c.slice(t + 1, t + 1 + 2 * BARS);
    for (const [buffer, rr] of VARIANTS)
      for (const plan of buildTradePlans(analysis, buffer, rr)) {
        const r = simulatePlan(plan, future, BARS);
        const fee = (2 * plan.entry * 0.001) / Math.abs(plan.entry - plan.stop);
        trades.push({ variant: `SL ${buffer} ATR, lãi/rủi ro ≥ ${rr}`, interval, trend: analysis.trend, side: plan.side, cluster: `${interval}@${c[t].time}`, r, gross: (r ?? 0) + fee });
      }
  }
})));

function line(name: string, set: Trade[]) {
  const done = set.filter((x) => x.r !== null) as (Trade & { r: number })[];
  if (done.length === 0) return;
  const m = done.reduce((s, x) => s + x.r, 0) / done.length;
  const sums = new Map<string, number>();
  for (const x of done) sums.set(x.cluster, (sums.get(x.cluster) ?? 0) + x.r - m);
  const ci = (1.96 * Math.sqrt([...sums.values()].reduce((s, x) => s + x * x, 0))) / done.length;
  const wins = done.filter((x) => x.r > 0).length / done.length;
  const gross = done.reduce((s, x) => s + x.gross, 0) / done.length;
  console.log(`${name} | khớp ${done.length}/${set.length} | thắng ${(wins * 100).toFixed(0)}% | sau phí ${m.toFixed(3)}R ±${ci.toFixed(3)} | trước phí ~${gross.toFixed(3)}R`);
}
for (const v of new Set(trades.map((x) => x.variant))) line(v, trades.filter((x) => x.variant === v));
const chosen = trades.filter((x) => x.variant === 'SL 2 ATR, lãi/rủi ro ≥ 1');
console.log('\nChi tiết: SL 2 ATR, lãi/rủi ro ≥ 1');
for (const i of INTERVALS) line(i, chosen.filter((x) => x.interval === i));
for (const t of ['up', 'down', 'sideways']) for (const side of ['buy', 'sell']) line(`${t}/${side}`, chosen.filter((x) => x.trend === t && x.side === side));
