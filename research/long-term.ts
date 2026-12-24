/**
 * Người mua giữ dài hạn trên Spot nên dựa vào đâu? Đo trên nến tuần của mọi cặp USDT mà Binance còn
 * lưu dữ liệu, kể cả cặp đã ngừng giao dịch, để không chỉ nhìn vào các coin sống sót.
 * Chạy: node research/long-term.ts
 */
import { AVERAGE_WEEKS, lumpReturn, measureTrendRule, movingAverage, regularReturn } from '../src/analysis/longTerm.ts';
import { isCoin } from '../src/config/coins.ts';
import type { Candle } from '../src/types/market.ts';

const HOST = 'https://data-api.binance.vision/api/v3';

interface Series {
  base: string;
  dead: boolean;
  close: number[];
}

async function getJson(path: string): Promise<any> {
  for (let attempt = 0; ; attempt++) {
    try {
      const response = await fetch(HOST + path, { signal: AbortSignal.timeout(15_000) });
      if (response.ok) return await response.json();
      if (response.status === 429 || response.status === 418) throw new Error('rate limit');
      return [];
    } catch (error) {
      if (attempt === 3) throw error;
      await new Promise((resolve) => setTimeout(resolve, 2000 * (attempt + 1)));
    }
  }
}

async function load(): Promise<Series[]> {
  const [all, trading] = await Promise.all([
    getJson('/ticker/24hr?type=MINI'),
    getJson('/ticker/24hr?type=MINI&symbolStatus=TRADING'),
  ]);
  const alive = new Set(trading.map((item: any) => item.symbol));
  const symbols: string[] = all
    .map((item: any) => item.symbol)
    .filter((s: string) => s.endsWith('USDT') && isCoin(s.slice(0, -4)) && !/(UP|DOWN|BULL|BEAR)USDT$/.test(s));
  const series: Series[] = [];
  const queue = [...symbols];
  await Promise.all(
    Array.from({ length: 10 }, async () => {
      for (let symbol = queue.pop(); symbol; symbol = queue.pop()) {
        const rows = await getJson(`/klines?symbol=${encodeURIComponent(symbol)}&interval=1w&limit=1000`);
        series.push({
          base: symbol.slice(0, -4),
          dead: !alive.has(symbol),
          close: rows.slice(0, alive.has(symbol) ? -1 : undefined).map((row: any) => Number(row[4])),
        });
      }
    }),
  );
  return series;
}

const quantile = (values: number[], q: number) => [...values].sort((a, b) => a - b)[Math.floor((values.length - 1) * q)];
const pct = (value: number) => `${(value * 100).toFixed(0)}%`.padStart(6);
function row(label: string, returns: number[], coins: number) {
  if (!returns.length) return console.log(label.padEnd(44), 'không có mẫu');
  const win = returns.filter((r) => r > 0).length / returns.length;
  console.log(
    label.padEnd(44), `mẫu ${String(returns.length).padStart(6)}  coin ${String(coins).padStart(4)}  có lãi ${pct(win)}`,
    ` xấu(10%) ${pct(quantile(returns, 0.1))}  giữa ${pct(quantile(returns, 0.5))}  tốt(90%) ${pct(quantile(returns, 0.9))}`,
  );
}

/** Cặp ngừng giao dịch coi như kẹt ở giá cuối cùng còn khớp được. */
const padded = new Map<Series, number[]>();
function closes(s: Series): number[] {
  if (!padded.has(s)) padded.set(s, s.dead ? [...s.close, ...Array(208).fill(s.close.at(-1))] : s.close);
  return padded.get(s)!;
}

function collect(group: Series[], weeks: number, measure: typeof lumpReturn, accept = (_s: Series, _i: number) => true) {
  const returns: number[] = [];
  let coins = 0;
  for (const s of group) {
    const before = returns.length;
    const all = closes(s);
    for (let i = 0; i < Math.min(s.close.length, all.length - weeks); i++) {
      if (accept(s, i)) returns.push(measure(all, i, weeks));
    }
    if (returns.length > before) coins++;
  }
  return [returns, coins] as const;
}

const averages = new Map<Series, Map<number, number>>();
function average(s: Series, i: number): number | undefined {
  if (!averages.has(s)) {
    const points = movingAverage(s.close.map((close, time) => ({ time, close }) as Candle), AVERAGE_WEEKS);
    averages.set(s, new Map(points.map(({ time, value }) => [time, value])));
  }
  return averages.get(s)!.get(i);
}

const series = (await load()).filter((s) => s.close.length > 0);
const others = series.filter((s) => !['BTC', 'ETH'].includes(s.base));
console.log(`${series.length} coin, trong đó ${series.filter((s) => s.dead).length} đã ngừng giao dịch`);
const groups: [string, Series[]][] = [
  ['BTC', series.filter((s) => s.base === 'BTC')],
  ['ETH', series.filter((s) => s.base === 'ETH')],
  ['Coin khác', others],
];
for (const [name, group] of groups) {
  console.log(`\n=== ${name}`);
  for (const h of [52, 104, 208]) {
    row(`Mua một lần, giữ ${h} tuần`, ...collect(group, h, lumpReturn));
    row(`Mua đều mỗi tuần trong ${h} tuần`, ...collect(group, h, regularReturn));
  }
  const above = (s: Series, i: number) => s.close[i] > average(s, i)!;
  const known = (s: Series, i: number) => average(s, i) !== undefined;
  row('Giữ 52 tuần, mua lúc TRÊN trung bình', ...collect(group, 52, lumpReturn, (s, i) => known(s, i) && above(s, i)));
  row('Giữ 52 tuần, mua lúc DƯỚI trung bình', ...collect(group, 52, lumpReturn, (s, i) => known(s, i) && !above(s, i)));
  // Nhiều độ dài khác nhau để biết kết quả có phụ thuộc vào đúng con số 40 hay không.
  for (const length of [20, 30, 40, 50, 60]) {
    const runs = group.map((s) => measureTrendRule(s.close, length)).filter((r) => r !== null);
    const mid = (pick: (r: (typeof runs)[number]) => number) => quantile(runs.map(pick), 0.5);
    console.log(
      `Trung bình ${length} tuần (${runs.length} coin): giữ nguyên x${mid((r) => r.hold.multiple).toFixed(2)} sụt ${pct(mid((r) => r.hold.drawdown))}`,
      `| theo quy tắc x${mid((r) => r.rule.multiple).toFixed(2)} sụt ${pct(mid((r) => r.rule.drawdown))}`,
      `| quy tắc lời hơn ở ${pct(runs.filter((r) => r.rule.multiple > r.hold.multiple).length / runs.length)} số coin`,
      `| tự nó có lãi ở ${pct(runs.filter((r) => r.rule.multiple > 1).length / runs.length)}`,
    );
  }
}
const ended = others.filter((s) => s.close.length >= 52).map((s) => s.close.at(-1)! / Math.max(...s.close) - 1);
console.log(`\nCoin khác hiện thấp hơn đỉnh (giá đóng tuần): giữa ${pct(quantile(ended, 0.5))}; ${pct(ended.filter((r) => r < -0.9).length / ended.length)} số coin đã mất trên 90%`);
