/** Nến tuần của mọi cặp USDT mà Binance còn lưu, kể cả cặp đã ngừng giao dịch. */
import { isCoin } from '../src/config/coins.ts';

const HOST = 'https://data-api.binance.vision/api/v3';

export interface Series {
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

export async function loadWeekly(): Promise<Series[]> {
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
