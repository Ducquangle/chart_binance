import { useMemo } from 'react';
import { AVERAGE_WEEKS, buildLongForecast, movingAverage } from '../analysis/longTerm';
import { analyzeMarketStructure } from '../analysis/marketStructure';
import { buildCone, candleVolatility } from '../analysis/volatilityCone';
import { INTERVAL_SPECS, advanceTime } from '../config/intervals';
import type { Mode } from '../config/modes';
import { useKlines } from '../hooks/useKlines';
import { useTrackRecord } from '../hooks/useTrackRecord';
import { useWeeklyHistory } from '../hooks/useWeeklyHistory';
import type { Interval } from '../types/market';
import { AnalysisPanel } from './AnalysisPanel';
import { ConnectionBadge } from './ConnectionBadge';
import { LongTermPanel } from './LongTermPanel';
import { PriceChart } from './PriceChart';

const WEEK_SECONDS = 604_800;

interface MarketViewProps {
  mode: Mode;
  symbol: string;
  interval: Interval;
  swingWindow: number;
}

export function MarketView({ mode, symbol, interval, swingWindow }: MarketViewProps) {
  const longTerm = mode === 'long';
  const { projectionBars } = INTERVAL_SPECS[interval];
  const { candles, pricePrecision, status, error } = useKlines(symbol, interval);
  const analysis = useMemo(
    () => analyzeMarketStructure(candles, swingWindow, projectionBars),
    [candles, swingWindow, projectionBars],
  );

  const cone = useMemo(() => {
    const last = candles.at(-1);
    const volatility = candleVolatility(candles.filter((candle) => candle.closed));
    return last && volatility !== null ? buildCone(last.close, volatility, projectionBars) : null;
  }, [candles, projectionBars]);
  const trackRecord = useTrackRecord(symbol, interval, swingWindow, projectionBars, !longTerm && candles.length > 0);
  const weeks = useWeeklyHistory(symbol, longTerm && candles.length > 0);
  // Chỉ tính trên tuần đã đóng, để mốc không nhảy theo giá đang chạy.
  const closedWeeks = useMemo(() => weeks?.filter((candle) => candle.closed) ?? [], [weeks]);
  const average = useMemo(() => movingAverage(closedWeeks, AVERAGE_WEEKS), [closedWeeks]);
  const longForecast = useMemo(() => {
    const last = candles.at(-1);
    if (!last) return null;
    const weeksAhead = Array.from(
      { length: projectionBars + 1 },
      (_, offset) => (advanceTime(last.time, interval, offset) - last.time) / WEEK_SECONDS,
    );
    return buildLongForecast(
      closedWeeks.map((candle) => candle.close),
      last.close,
      weeksAhead,
    );
  }, [candles, closedWeeks, interval, projectionBars]);

  if (!analysis) {
    return (
      <main className="flex flex-1 items-center justify-center p-8 text-center">
        {error ? (
          <div role="alert" className="max-w-md space-y-2">
            <p className="text-lg font-semibold">Không tải được {symbol}</p>
            <p className="text-sm text-muted">{error.message}</p>
            <p className="text-sm text-muted">
              {error.kind === 'invalid-symbol'
                ? 'Hãy nhập đủ cả hai đồng, ví dụ ADAUSDT hoặc ETHBTC.'
                : 'Ứng dụng đang tự động thử lại.'}
            </p>
          </div>
        ) : (
          <p className="animate-pulse text-sm text-muted">Đang tải {symbol}…</p>
        )}
      </main>
    );
  }

  return (
    <main className="flex min-h-0 flex-1 flex-col lg:flex-row">
      <section className="relative h-[65dvh] min-w-0 lg:h-auto lg:flex-1" aria-label="Biểu đồ giá">
        <PriceChart
          candles={candles}
          analysis={analysis}
          cone={cone}
          interval={interval}
          pricePrecision={pricePrecision}
          average={average}
          showForecast={!longTerm}
          longForecast={longForecast}
        />
      </section>
      <aside className="border-t border-line bg-panel lg:w-80 lg:overflow-y-auto lg:border-t-0 lg:border-l">
        <div className="flex items-center justify-between border-b border-line px-4 py-3">
          <h1 className="font-semibold">
            {symbol} <span className="text-sm font-normal text-muted">{INTERVAL_SPECS[interval].label}</span>
          </h1>
          <ConnectionBadge status={status} />
        </div>
        {longTerm ? (
          <LongTermPanel
            symbol={symbol}
            analysis={analysis}
            cone={cone}
            candles={candles}
            weeks={weeks}
            average={average}
            forecast={longForecast}
            interval={interval}
            pricePrecision={pricePrecision}
          />
        ) : (
          <AnalysisPanel
            analysis={analysis}
            cone={cone}
            trackRecord={trackRecord}
            candles={candles}
            interval={interval}
            pricePrecision={pricePrecision}
          />
        )}
      </aside>
    </main>
  );
}
