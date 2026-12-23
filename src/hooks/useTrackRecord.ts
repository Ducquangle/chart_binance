import { useEffect, useMemo, useState } from 'react';
import { measureTrackRecord, type TrackRecord } from '../analysis/trackRecord';
import { fetchHistory } from '../services/binanceRest';
import type { Candle, Interval } from '../types/market';

const HISTORY_PAGES = 3;
/** Ít lần thử hơn mức này thì tỷ lệ phần trăm chỉ là may rủi, hiện ra sẽ gây hiểu nhầm. */
export const MIN_SAMPLES = 20;
const RETRY_DELAY_MS = 60_000;

export type TrackRecordState = TrackRecord | 'loading' | 'unavailable';

/** Tải thêm lịch sử dài rồi đo độ chính xác. Lỗi mạng chỉ làm phần này hiện trễ, không ảnh hưởng biểu đồ. */
export function useTrackRecord(
  symbol: string,
  interval: Interval,
  swingWindow: number,
  bars: number,
  enabled: boolean,
): TrackRecordState {
  const [history, setHistory] = useState<Candle[] | 'loading'>('loading');

  useEffect(() => {
    if (!enabled) return;
    const abort = new AbortController();
    let retryTimer: number | undefined;

    function load() {
      fetchHistory(symbol, interval, HISTORY_PAGES, abort.signal).then(setHistory, () => {
        if (!abort.signal.aborted) retryTimer = window.setTimeout(load, RETRY_DELAY_MS);
      });
    }

    load();
    return () => {
      abort.abort();
      window.clearTimeout(retryTimer);
    };
  }, [symbol, interval, enabled]);

  return useMemo(() => {
    if (history === 'loading') return history;
    const record = measureTrackRecord(history, swingWindow, bars);
    return record.samples >= MIN_SAMPLES ? record : 'unavailable';
  }, [history, swingWindow, bars]);
}
