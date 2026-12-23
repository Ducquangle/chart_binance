/** Kiểm chứng trên quá khứ của chính cặp coin đang xem: chỉ dùng nến trước mỗi mốc để dự phóng. */
import type { Candle } from '../types/market';
import { analyzeMarketStructure } from './marketStructure';
import { buildTradePlans, simulatePlan } from './tradePlan';
import { VOLATILITY_WINDOW, buildCone, candleVolatility } from './volatilityCone';

export interface TrackRecord {
  samples: number;
  inside50: number;
  inside80: number;
  /** Số lần cấu trúc chỉ rõ một hướng (không tính sideway). */
  directionCalls: number;
  directionHits: number;
  /** Lệnh gợi ý đã khớp, số lệnh có lãi sau phí, và tổng lãi/lỗ tính bằng số lần rủi ro. */
  trades: number;
  tradeWins: number;
  tradeTotalR: number;
}

export function measureTrackRecord(closed: Candle[], swingWindow: number, bars: number): TrackRecord {
  const record: TrackRecord = {
    samples: 0,
    inside50: 0,
    inside80: 0,
    directionCalls: 0,
    directionHits: 0,
    trades: 0,
    tradeWins: 0,
    tradeTotalR: 0,
  };

  // Bước nhảy bằng tầm dự phóng để các lần thử không chồng lên nhau.
  for (let now = VOLATILITY_WINDOW; now + bars < closed.length; now += bars) {
    const past = closed.slice(now - VOLATILITY_WINDOW, now + 1);
    const price = closed[now].close;
    const actual = closed[now + bars].close;
    const volatility = candleVolatility(past);
    if (volatility === null) continue;

    const { p50, p80 } = buildCone(price, volatility, bars)[bars];
    record.samples += 1;
    if (actual >= p50.lower && actual <= p50.upper) record.inside50 += 1;
    if (actual >= p80.lower && actual <= p80.upper) record.inside80 += 1;

    const analysis = analyzeMarketStructure(past, swingWindow, bars);
    if (!analysis) continue;
    const { trend } = analysis;
    if (trend !== 'sideways' && actual !== price) {
      record.directionCalls += 1;
      if ((trend === 'up') === actual > price) record.directionHits += 1;
    }

    // Một lệnh cần tối đa `bars` nến để khớp và `bars` nến để kết thúc.
    if (now + 2 * bars >= closed.length) continue;
    const future = closed.slice(now + 1, now + 1 + 2 * bars);
    for (const plan of buildTradePlans(analysis)) {
      const result = simulatePlan(plan, future, bars);
      if (result === null) continue;
      record.trades += 1;
      if (result > 0) record.tradeWins += 1;
      record.tradeTotalR += result;
    }
  }
  return record;
}
