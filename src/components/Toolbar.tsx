import { useState, type FormEvent } from 'react';
import { INTERVALS, INTERVAL_SPECS } from '../config/intervals';
import type { Interval } from '../types/market';
import { TopCoinPicker } from './TopCoinPicker';

const POPULAR_SYMBOLS = ['BTCUSDT', 'ETHUSDT', 'SOLUSDT', 'BNBUSDT'];
const SWING_WINDOWS = [3, 5, 8, 10];

interface ToolbarProps {
  symbol: string;
  interval: Interval;
  swingWindow: number;
  onSymbolChange: (symbol: string) => void;
  onIntervalChange: (interval: Interval) => void;
  onSwingWindowChange: (swingWindow: number) => void;
}

/** Chấp nhận cả "btc/usdt", "BTC-USDT" lẫn "btc usdt". */
function normalizeSymbol(input: string): string {
  return input.toUpperCase().replace(/[^\p{L}\p{N}]/gu, '');
}

function toggleClass(active: boolean): string {
  return `cursor-pointer rounded px-2.5 py-1.5 text-sm font-medium transition-colors ${
    active ? 'bg-line text-accent' : 'text-muted hover:text-ink'
  }`;
}

export function Toolbar({
  symbol,
  interval,
  swingWindow,
  onSymbolChange,
  onIntervalChange,
  onSwingWindowChange,
}: ToolbarProps) {
  const [draft, setDraft] = useState('');

  function submit(event: FormEvent) {
    event.preventDefault();
    const next = normalizeSymbol(draft);
    if (!next) return;
    onSymbolChange(next);
    setDraft('');
  }

  return (
    <header className="relative flex flex-wrap items-center gap-x-5 gap-y-2 border-b border-line bg-panel px-4 py-2">
      <div className="flex flex-wrap" role="group" aria-label="Cặp coin">
        {POPULAR_SYMBOLS.map((item) => (
          <button
            key={item}
            type="button"
            aria-pressed={item === symbol}
            className={toggleClass(item === symbol)}
            onClick={() => onSymbolChange(item)}
          >
            {item.replace('USDT', '')}
            <span className="text-xs opacity-60">/USDT</span>
          </button>
        ))}
      </div>

      <TopCoinPicker symbol={symbol} onSelect={onSymbolChange} />

      <form onSubmit={submit} className="flex">
        <input
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          placeholder="Cặp khác, ví dụ ADAUSDT"
          aria-label="Nhập cặp coin"
          autoCapitalize="characters"
          autoComplete="off"
          spellCheck={false}
          className="w-52 rounded-l border border-line bg-canvas px-3 py-1.5 text-sm uppercase outline-none placeholder:normal-case placeholder:text-muted focus:border-accent"
        />
        <button
          type="submit"
          className="cursor-pointer rounded-r bg-accent px-3 text-sm font-semibold text-canvas hover:brightness-110"
        >
          Xem
        </button>
      </form>

      <div className="flex" role="group" aria-label="Khung thời gian">
        {INTERVALS.map((item) => (
          <button
            key={item}
            type="button"
            aria-pressed={item === interval}
            className={toggleClass(item === interval)}
            onClick={() => onIntervalChange(item)}
          >
            {INTERVAL_SPECS[item].label}
          </button>
        ))}
      </div>

      <label
        className="flex items-center gap-2 text-sm text-muted"
        title="Số nến mỗi bên dùng để xác nhận đỉnh/đáy. N lớn hơn thì ít điểm hơn nhưng đáng tin hơn."
      >
        Độ nhạy swing N
        <select
          value={swingWindow}
          onChange={(event) => onSwingWindowChange(Number(event.target.value))}
          className="cursor-pointer rounded border border-line bg-canvas px-2 py-1 text-ink outline-none focus:border-accent"
        >
          {SWING_WINDOWS.map((item) => (
            <option key={item} value={item}>
              {item}
            </option>
          ))}
        </select>
      </label>
    </header>
  );
}
