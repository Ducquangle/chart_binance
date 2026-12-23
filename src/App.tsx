import { useState } from 'react';
import { DEFAULT_SWING_WINDOW } from './analysis/marketStructure';
import { MarketView } from './components/MarketView';
import { Toolbar } from './components/Toolbar';
import type { Interval } from './types/market';

export function App() {
  const [symbol, setSymbol] = useState('BTCUSDT');
  const [interval, setInterval] = useState<Interval>('1h');
  const [swingWindow, setSwingWindow] = useState(DEFAULT_SWING_WINDOW);

  return (
    <div className="flex min-h-dvh flex-col lg:h-dvh">
      <Toolbar
        symbol={symbol}
        interval={interval}
        swingWindow={swingWindow}
        onSymbolChange={setSymbol}
        onIntervalChange={setInterval}
        onSwingWindowChange={setSwingWindow}
      />
      {/* key: đổi cặp hoặc khung giờ thì tạo lại toàn bộ dữ liệu, socket và biểu đồ. */}
      <MarketView key={`${symbol}-${interval}`} symbol={symbol} interval={interval} swingWindow={swingWindow} />
    </div>
  );
}
