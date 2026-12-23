import { useEffect, useState } from 'react';
import { BinanceError, fetchKlines } from '../services/binanceRest';
import { subscribeKlines } from '../services/binanceSocket';
import type { Candle, ConnectionStatus, Interval } from '../types/market';

const HISTORY_LIMIT = 300;
const POLL_INTERVAL_MS = 10_000;
const RATE_LIMIT_PAUSE_MS = 60_000;

export interface KlinesState {
  candles: Candle[];
  pricePrecision: number;
  status: ConnectionStatus;
  /** Chỉ có giá trị khi chưa tải được dữ liệu nào để hiển thị. */
  error: BinanceError | null;
}

/**
 * Tải lịch sử qua REST rồi nối tiếp bằng WebSocket. Khi WebSocket rớt, REST được gọi
 * định kỳ để biểu đồ vẫn cập nhật cho tới lúc nối lại được.
 *
 * Component dùng hook này nên có `key` theo symbol + interval để state được tạo mới khi đổi cặp.
 */
export function useKlines(symbol: string, interval: Interval): KlinesState {
  const [candles, setCandles] = useState<Candle[]>([]);
  const [pricePrecision, setPricePrecision] = useState(2);
  const [status, setStatus] = useState<ConnectionStatus>('connecting');
  const [error, setError] = useState<BinanceError | null>(null);

  useEffect(() => {
    const abort = new AbortController();
    let current: Candle[] = [];
    let live = false;
    let loading = false;
    let resumeAt = 0;
    let unsubscribe: (() => void) | undefined;

    function commit(next: Candle[]) {
      current = next;
      setCandles(next);
    }

    async function load() {
      if (loading || Date.now() < resumeAt) return;
      loading = true;
      try {
        const snapshot = await fetchKlines(symbol, interval, HISTORY_LIMIT, abort.signal);
        if (abort.signal.aborted) return;
        commit(snapshot.candles);
        setPricePrecision(snapshot.pricePrecision);
        setError(null);
        unsubscribe ??= subscribeKlines({ symbol, interval, onCandle: applyCandle, onStatus: applyStatus });
      } catch (cause) {
        if (abort.signal.aborted) return;
        const failure = cause instanceof BinanceError ? cause : new BinanceError('network', String(cause));
        if (failure.kind === 'rate-limit') resumeAt = Date.now() + RATE_LIMIT_PAUSE_MS;
        if (failure.kind === 'invalid-symbol') resumeAt = Infinity;
        // Đã có dữ liệu trên màn hình thì giữ nguyên, chỉ báo qua trạng thái kết nối.
        if (current.length === 0) setError(failure);
      } finally {
        loading = false;
      }
    }

    function applyCandle(candle: Candle) {
      const last = current.at(-1);
      if (!last || candle.time < last.time) return;
      if (candle.time === last.time) {
        commit([...current.slice(0, -1), candle]);
      } else if (last.closed) {
        commit([...current, candle]);
      } else {
        // Chưa thấy nến trước đóng mà đã sang nến mới: bị hụt dữ liệu, tải lại để lấp.
        void load();
      }
    }

    function applyStatus(next: ConnectionStatus) {
      live = next === 'live';
      setStatus(next);
    }

    void load();
    const poll = window.setInterval(() => {
      if (!live) void load();
    }, POLL_INTERVAL_MS);

    return () => {
      abort.abort();
      window.clearInterval(poll);
      unsubscribe?.();
    };
  }, [symbol, interval]);

  return { candles, pricePrecision, status, error };
}
