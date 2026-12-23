/**
 * Kiểm tra nón ở khung tuần và tháng, nơi có rất ít dữ liệu độc lập.
 * Chạy: node research/long-horizon.ts
 */
import { CONE_MULTIPLIERS, candleVolatility } from '../src/analysis/volatilityCone.ts';
import type { Candle } from '../src/types/market.ts';

const SYMBOLS = ['BTCUSDT', 'ETHUSDT', 'BNBUSDT', 'SOLUSDT', 'XRPUSDT', 'ADAUSDT', 'DOGEUSDT', 'LINKUSDT', 'LTCUSDT', 'TRXUSDT'];
const CASES = { '1w': [4, 12, 24], '1M': [3, 6, 12] };
const MIN_PAST = 31;

const quantile = (a: number[], q: number) => [...a].sort((x, y) => x - y)[Math.floor(q * a.length)];

for (const [interval, horizons] of Object.entries(CASES)) {
  const all = await Promise.all(SYMBOLS.map(async (symbol) => {
    const r = await fetch(`https://api.binance.com/api/v3/klines?symbol=${symbol}&interval=${interval}&limit=1000`);
    if (!r.ok) throw new Error(`${symbol}: HTTP ${r.status}`);
    return ((await r.json()) as any[]).slice(0, -1).map((k): Candle => ({
      time: k[0] / 1000, open: +k[1], high: +k[2], low: +k[3], close: +k[4], volume: +k[5], closed: true,
    }));
  }));
  console.log(`\n${interval}: số nến ${all.map((c, i) => SYMBOLS[i].replace('USDT', '') + ' ' + c.length).join(', ')}`);
  for (const h of horizons) {
    const z: number[] = [], signed: number[] = [];
    let independent = 0;
    for (const c of all) {
      independent += Math.max(0, Math.floor((c.length - MIN_PAST) / h));
      for (let t = MIN_PAST; t + h < c.length; t++) {
        const move = Math.log(c[t + h].close / c[t].close) / (candleVolatility(c.slice(0, t + 1))! * Math.sqrt(h));
        z.push(Math.abs(move)); signed.push(move);
      }
    }
    const cover = (m: number) => ((100 * z.filter((v) => v <= m).length) / z.length).toFixed(0);
    console.log(
      `sau ${String(h).padStart(2)} nến: phủ 50% → ${cover(CONE_MULTIPLIERS.p50)}%, phủ 80% → ${cover(CONE_MULTIPLIERS.p80)}%` +
      ` | hệ số khớp ${quantile(z, 0.5).toFixed(2)} / ${quantile(z, 0.8).toFixed(2)}` +
      ` | tỷ lệ tăng ${((100 * signed.filter((v) => v > 0).length) / z.length).toFixed(0)}%` +
      ` | ${z.length} mốc chồng nhau, ~${independent} độc lập theo từng coin`,
    );
  }
}
