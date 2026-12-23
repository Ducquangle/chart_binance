import type { Candle, Interval } from '../types/market';

/**
 * Các host cùng phục vụ một API. Nếu host đầu bị chặn (CORS, DNS, giới hạn khu vực)
 * thì thử host kế tiếp. `data-api.binance.vision` là host chỉ dành cho dữ liệu công khai.
 */
const REST_HOSTS = [
  'https://api.binance.com',
  'https://api-gcp.binance.com',
  'https://data-api.binance.vision',
];

const REQUEST_TIMEOUT_MS = 8_000;
const INVALID_SYMBOL_CODE = -1121;

export type BinanceErrorKind = 'invalid-symbol' | 'rate-limit' | 'network';

export class BinanceError extends Error {
  readonly kind: BinanceErrorKind;

  constructor(kind: BinanceErrorKind, message: string) {
    super(message);
    this.name = 'BinanceError';
    this.kind = kind;
  }
}

export interface KlineSnapshot {
  candles: Candle[];
  /** Số chữ số thập phân thực sự được dùng trong giá của cặp coin. */
  pricePrecision: number;
}

/** [openTime, open, high, low, close, volume, closeTime, ...] */
type RawKline = [number, string, string, string, string, string, number, ...unknown[]];

export function countDecimals(value: string): number {
  return (value.split('.')[1] ?? '').replace(/0+$/, '').length;
}

export function parseKlines(rows: RawKline[]): KlineSnapshot {
  let pricePrecision = 2;
  const candles = rows.map((row, index): Candle => {
    for (const price of row.slice(1, 5) as string[]) {
      pricePrecision = Math.max(pricePrecision, countDecimals(price));
    }
    return {
      time: row[0] / 1000,
      open: Number(row[1]),
      high: Number(row[2]),
      low: Number(row[3]),
      close: Number(row[4]),
      volume: Number(row[5]),
      // Nến cuối cùng Binance trả về là nến đang chạy.
      closed: index < rows.length - 1,
    };
  });
  return { candles, pricePrecision };
}

async function requestHost(url: string, signal: AbortSignal): Promise<unknown> {
  const response = await fetch(url, {
    signal: AbortSignal.any([signal, AbortSignal.timeout(REQUEST_TIMEOUT_MS)]),
  });

  if (response.ok) return response.json();

  if (response.status === 429 || response.status === 418) {
    throw new BinanceError('rate-limit', 'Binance đang giới hạn tần suất truy cập. Ứng dụng sẽ thử lại sau 1 phút.');
  }
  const body = (await response.json().catch(() => null)) as { code?: number } | null;
  if (body?.code === INVALID_SYMBOL_CODE) {
    throw new BinanceError('invalid-symbol', 'Cặp coin không tồn tại trên Binance Spot.');
  }
  throw new BinanceError('network', `Binance trả về lỗi HTTP ${response.status}.`);
}

/** Gọi API công khai, lần lượt thử từng host. */
export async function requestJson(path: string, signal: AbortSignal): Promise<unknown> {
  for (const host of REST_HOSTS) {
    try {
      return await requestHost(`${host}${path}`, signal);
    } catch (error) {
      if (signal.aborted) throw error;
      // Đổi host không giải quyết được hai lỗi này.
      if (error instanceof BinanceError && error.kind !== 'network') throw error;
      // Lỗi CORS và mất mạng đều hiện ra dưới dạng TypeError: thử host kế tiếp.
    }
  }
  throw new BinanceError(
    'network',
    'Không kết nối được tới Binance. Hãy kiểm tra mạng, VPN hoặc tiện ích chặn quảng cáo.',
  );
}

export async function fetchKlines(
  symbol: string,
  interval: Interval,
  limit: number,
  signal: AbortSignal,
  endTime?: number,
): Promise<KlineSnapshot> {
  const query = new URLSearchParams({ symbol, interval, limit: String(limit) });
  if (endTime !== undefined) query.set('endTime', String(endTime));
  return parseKlines((await requestJson(`/api/v3/klines?${query}`, signal)) as RawKline[]);
}

const MAX_LIMIT = 1000;

/** Tải nhiều trang lịch sử, chỉ gồm nến đã đóng, sắp từ cũ tới mới. */
export async function fetchHistory(
  symbol: string,
  interval: Interval,
  pages: number,
  signal: AbortSignal,
): Promise<Candle[]> {
  let history: Candle[] = [];
  let endTime: number | undefined;
  for (let page = 0; page < pages; page++) {
    const { candles } = await fetchKlines(symbol, interval, MAX_LIMIT, signal, endTime);
    history = [...candles, ...history];
    if (candles.length < MAX_LIMIT) break;
    endTime = candles[0].time * 1000 - 1;
  }
  // Bỏ nến cuối vì còn đang chạy; mọi nến trước nó đều đã đóng.
  return history.slice(0, -1).map((candle) => ({ ...candle, closed: true }));
}
