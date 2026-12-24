/**
 * Đường dự đoán dài hạn nên vẽ theo cách nào? So các cách với mốc "giá đứng yên".
 * Mỗi lần dự đoán chỉ dùng dữ liệu có trước thời điểm đó. Chạy: node research/long-forecast.ts
 */
import { MIN_FORECAST_WEEKS, weeklyDrift } from '../src/analysis/longTerm.ts';
import { loadWeekly, type Series } from './weekly-data.ts';

const MIN_HISTORY = MIN_FORECAST_WEEKS;
const AVERAGE = 40;
type Method = (logs: number[], i: number, h: number, state: boolean[]) => number;

const mean = (values: number[]) => values.reduce((a, b) => a + b, 0) / values.length;
const median = (values: number[]) => [...values].sort((a, b) => a - b)[Math.floor((values.length - 1) / 2)];
const average = (logs: number[], i: number) => Math.log(mean(logs.slice(i + 1 - AVERAGE, i + 1).map(Math.exp)));

function pastReturns(logs: number[], i: number, h: number, accept: (j: number) => boolean): number[] {
  const values: number[] = [];
  for (let j = AVERAGE - 1; j + h <= i; j++) if (accept(j)) values.push(logs[j + h] - logs[j]);
  return values;
}

const METHODS: Record<string, Method> = {
  'Tốc độ tăng trung bình lịch sử': (logs, i, h) => ((logs[i] - logs[0]) / i) * h,
  // Cách app đang dùng.
  'Nửa tốc độ tăng lịch sử': (logs, i, h) => weeklyDrift(Math.exp(logs[0]), Math.exp(logs[i]), i) * h,
  'Đà 26 tuần đi tiếp (1/2)': (logs, i, h) => ((logs[i] - logs[i - 26]) / 26) * h * 0.5,
  'Độ dốc trung bình 40 tuần': (logs, i, h) => ((average(logs, i) - average(logs, i - 10)) / 10) * h,
  'Độ dốc trung bình 40 tuần (1/2)': (logs, i, h) => ((average(logs, i) - average(logs, i - 10)) / 10) * h * 0.5,
  'Về trung bình 40 tuần (1/2 đường)': (logs, i, h) => (average(logs, i) - logs[i]) * 0.5 * Math.min(1, h / 24),
  'Mức giữa các lần trước': (logs, i, h) => {
    const past = pastReturns(logs, i, h, () => true);
    return past.length >= 20 ? median(past) : 0;
  },
  'Mức giữa các lần cùng xu hướng': (logs, i, h, state) => {
    const past = pastReturns(logs, i, h, (j) => state[j] === state[i]);
    return past.length >= 20 ? median(past) : 0;
  },
};

interface Sample { date: number; hit: number | null; error: number; flat: number }

function evaluate(group: Series[], h: number, method: Method): Sample[] {
  const samples: Sample[] = [];
  for (const { close, dead } of group) {
    const logs = close.map(Math.log);
    const state = logs.map((value, i) => i >= AVERAGE - 1 && value > average(logs, i));
    // Đếm lùi từ nến cuối của cả thị trường để mọi coin dùng chung mốc thời gian.
    for (let back = h; back < logs.length - MIN_HISTORY; back += Math.max(h, 4)) {
      const i = logs.length - 1 - back;
      const actual = logs[i + h] - logs[i];
      const guess = method(logs, i, h, state);
      samples.push({
        date: dead ? -1 - samples.length : back,
        hit: Math.abs(guess) < 1e-9 || actual === 0 ? null : Number(guess > 0 === actual > 0),
        error: Math.abs(actual - guess),
        flat: Math.abs(actual),
      });
    }
  }
  return samples;
}

/** Sai số chuẩn theo mốc thời gian, vì các coin lên xuống cùng nhau trong một tuần. */
function clustered(samples: Sample[]): [number, number] {
  const used = samples.filter((s) => s.hit !== null);
  const rate = mean(used.map((s) => s.hit!));
  const sums = new Map<number, number>();
  for (const s of used) sums.set(s.date, (sums.get(s.date) ?? 0) + s.hit! - rate);
  return [rate, Math.sqrt([...sums.values()].reduce((a, b) => a + b * b, 0)) / used.length];
}

const series = (await loadWeekly()).filter((s) => s.close.length > MIN_HISTORY);
const groups: [string, Series[]][] = [
  ['BTC + ETH', series.filter((s) => ['BTC', 'ETH'].includes(s.base))],
  ['Coin khác đang giao dịch', series.filter((s) => !s.dead && !['BTC', 'ETH'].includes(s.base))],
  ['Coin đã ngừng', series.filter((s) => s.dead)],
];
for (const h of [4, 24, 52]) {
  for (const [name, group] of groups) {
    console.log(`\n=== Trước ${h} tuần, ${name} (${group.length} coin)`);
    for (const [label, method] of Object.entries(METHODS)) {
      const samples = evaluate(group, h, method);
      const [rate, se] = clustered(samples);
      const ratio = (part: Sample[]) => (mean(part.map((s) => s.error)) / mean(part.map((s) => s.flat))).toFixed(2);
      const recent = samples.filter((s) => s.date >= 0 && s.date < 156);
      const old = samples.filter((s) => s.date >= 156);
      console.log(
        label.padEnd(36), `n ${String(samples.length).padStart(5)}  đúng hướng ${(rate * 100).toFixed(0)}% ±${(se * 196).toFixed(0)}`.padEnd(38),
        `sai số so với đứng yên: ${ratio(samples)}`, old.length && recent.length ? `(cũ ${ratio(old)}, 3 năm gần đây ${ratio(recent)})` : '',
      );
    }
    const all = evaluate(group, h, () => 1);
    console.log('Tỷ lệ giá thực sự tăng'.padEnd(36), `${(clustered(all)[0] * 100).toFixed(0)}%`);
  }
}
