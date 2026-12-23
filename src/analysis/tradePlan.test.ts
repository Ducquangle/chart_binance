import { describe, expect, it } from 'vitest';
import type { Candle } from '../types/market';
import type { MarketAnalysis } from './marketStructure';
import { buildTradePlans, explainNoPlan, simulatePlan, type TradePlan } from './tradePlan';

const analysis = (over: Partial<MarketAnalysis>): MarketAnalysis => ({
  price: 105, atr: 1, swings: [], trend: 'up', insufficientData: false, structureBroken: false,
  resistance: 110, support: 100, projections: [{ direction: 'bullish', target: 110, basis: 'level', path: [] }], ...over,
});
const candle = (low: number, high: number, close = (low + high) / 2): Candle => ({
  time: 0, open: close, high, low, close, volume: 1, closed: true,
});

describe('buildTradePlans', () => {
  it('xu hướng tăng: mua ở hỗ trợ, cắt lỗ bên dưới, lãi/rủi ro đã trừ phí', () => {
    const [plan, ...rest] = buildTradePlans(analysis({}));
    expect(rest).toEqual([]);
    expect(plan).toMatchObject({ side: 'buy', entry: 100, stop: 98, target: 110 });
    expect(plan.rewardRisk).toBeCloseTo((10 - 0.21) / (2 + 0.198), 10);
  });

  it('xu hướng giảm: bán ở kháng cự, cắt lỗ bên trên', () => {
    const projections = [{ direction: 'bearish' as const, target: 100, basis: 'level' as const, path: [] }];
    expect(buildTradePlans(analysis({ trend: 'down', projections }))).toMatchObject([
      { side: 'sell', entry: 110, stop: 112, target: 100 },
    ]);
  });

  it('sideway: một lệnh ở mỗi đầu vùng giá', () => {
    expect(buildTradePlans(analysis({ trend: 'sideways' })).map((plan) => plan.side)).toEqual(['buy', 'sell']);
  });

  it('không gợi ý khi cấu trúc bị phá, thiếu mốc, thiếu dữ liệu hoặc lãi không đáng rủi ro', () => {
    const cases = [
      [{ structureBroken: true }, 'structure-broken'],
      [{ support: null }, 'missing-level'],
      [{ insufficientData: true }, 'insufficient-data'],
      [{ atr: 6 }, 'poor-reward'],
    ] as const;
    for (const [over, reason] of cases) {
      expect(buildTradePlans(analysis(over))).toEqual([]);
      expect(explainNoPlan(analysis(over))).toBe(reason);
    }
  });
});

describe('simulatePlan', () => {
  const buy: TradePlan = { side: 'buy', entry: 100, stop: 98, target: 104, rewardRisk: 2 };
  const sell: TradePlan = { side: 'sell', entry: 100, stop: 102, target: 96, rewardRisk: 2 };

  it('không khớp thì không tính', () => {
    expect(simulatePlan(buy, [candle(101, 103), candle(101, 105)], 2)).toBeNull();
  });

  it('chốt lời và cắt lỗ đều trừ phí hai chiều', () => {
    expect(simulatePlan(buy, [candle(99.5, 101), candle(100, 105)], 2)).toBeCloseTo((4 - 0.204) / 2, 10);
    expect(simulatePlan(buy, [candle(99.5, 101), candle(97, 101)], 2)).toBeCloseTo((-2 - 0.198) / 2, 10);
    expect(simulatePlan(sell, [candle(99, 100.5), candle(95, 100)], 2)).toBeCloseTo((4 - 0.196) / 2, 10);
  });

  it('một nến chạm cả hai mốc thì tính là cắt lỗ', () => {
    expect(simulatePlan(buy, [candle(99.5, 101), candle(97, 105)], 2)).toBeLessThan(0);
  });

  it('hết thời gian giữ thì đóng theo giá đóng cửa', () => {
    expect(simulatePlan(buy, [candle(99.5, 101), candle(100, 102, 101), candle(100, 102, 102)], 2)).toBeCloseTo(
      (2 - 0.202) / 2, 10,
    );
  });
});
