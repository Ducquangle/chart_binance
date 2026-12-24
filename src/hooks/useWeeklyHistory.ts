import { useEffect, useState } from 'react';
import { fetchKlines } from '../services/binanceRest';
import type { Candle } from '../types/market';

/** Giới hạn mỗi lần gọi của Binance, tương đương 19 năm nến tuần nên luôn lấy đủ lịch sử. */
const ALL_WEEKS = 1000;
const RETRY_DELAY_MS = 15_000;
const REFRESH_MS = 3_600_000;

/** Toàn bộ nến tuần của cặp coin, hoặc null khi chưa tải được. */
export function useWeeklyHistory(symbol: string, enabled: boolean): Candle[] | null {
  const [weeks, setWeeks] = useState<Candle[] | null>(null);

  useEffect(() => {
    if (!enabled) return;
    const abort = new AbortController();
    let timer: number | undefined;

    async function load() {
      let delay = REFRESH_MS;
      try {
        const { candles } = await fetchKlines(symbol, '1w', ALL_WEEKS, abort.signal);
        if (!abort.signal.aborted) setWeeks(candles);
      } catch {
        delay = RETRY_DELAY_MS;
      }
      if (!abort.signal.aborted) timer = window.setTimeout(load, delay);
    }

    void load();
    return () => {
      abort.abort();
      window.clearTimeout(timer);
    };
  }, [symbol, enabled]);

  return weeks;
}
