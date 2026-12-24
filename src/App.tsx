import { useState } from 'react';
import { DEFAULT_SWING_WINDOW } from './analysis/marketStructure';
import { MarketView } from './components/MarketView';
import { Toolbar } from './components/Toolbar';
import { MODE_SPECS, type Mode } from './config/modes';
import type { Interval } from './types/market';

export function App() {
  const [symbol, setSymbol] = useState('BTCUSDT');
  const [mode, setMode] = useState<Mode>('short');
  // Nhớ khung thời gian riêng cho từng chế độ.
  const [intervals, setIntervals] = useState<Record<Mode, Interval>>({
    short: MODE_SPECS.short.defaultInterval,
    long: MODE_SPECS.long.defaultInterval,
  });
  const interval = intervals[mode];
  const [swingWindow, setSwingWindow] = useState(DEFAULT_SWING_WINDOW);

  return (
    <div className="flex min-h-dvh flex-col lg:h-dvh">
      <Toolbar
        mode={mode}
        symbol={symbol}
        interval={interval}
        swingWindow={swingWindow}
        onSymbolChange={setSymbol}
        onModeChange={setMode}
        onIntervalChange={(next) => setIntervals({ ...intervals, [mode]: next })}
        onSwingWindowChange={setSwingWindow}
      />
      {/* key: đổi chế độ, cặp hoặc khung giờ thì tạo lại toàn bộ dữ liệu, socket và biểu đồ. */}
      <MarketView
        key={`${mode}-${symbol}-${interval}`}
        mode={mode}
        symbol={symbol}
        interval={interval}
        swingWindow={swingWindow}
      />
    </div>
  );
}
