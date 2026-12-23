import { useEffect, useState } from 'react';
import { BinanceError } from '../services/binanceRest';
import { fetchTopCoins, type TopCoin } from '../services/topCoins';

const REFRESH_MS = 30_000;
const RETRY_MS = 10_000;
const RATE_LIMIT_RETRY_MS = 60_000;

interface TopCoinsState {
  coins: TopCoin[];
  failed: boolean;
}

/** Chỉ tải và làm mới khi danh sách đang mở. Lần tải gần nhất được giữ lại để mở lại là thấy ngay. */
export function useTopCoins(enabled: boolean): TopCoinsState {
  const [state, setState] = useState<TopCoinsState>({ coins: [], failed: false });

  useEffect(() => {
    if (!enabled) return;
    const abort = new AbortController();
    let timer: number | undefined;

    async function load() {
      let delay = REFRESH_MS;
      try {
        const coins = await fetchTopCoins(abort.signal);
        if (abort.signal.aborted) return;
        setState({ coins, failed: false });
      } catch (error) {
        if (abort.signal.aborted) return;
        setState((previous) => ({ ...previous, failed: true }));
        delay = error instanceof BinanceError && error.kind === 'rate-limit' ? RATE_LIMIT_RETRY_MS : RETRY_MS;
      }
      timer = window.setTimeout(load, delay);
    }

    void load();
    return () => {
      abort.abort();
      window.clearTimeout(timer);
    };
  }, [enabled]);

  return state;
}
