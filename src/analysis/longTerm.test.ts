import { describe, expect, it } from 'vitest';
import type { Candle } from '../types/market';
import { buildLongForecast, holdingStats, lumpReturn, measureTrendRule, movingAverage, regularReturn } from './longTerm';

const WEEK = 604_800;
const candles = (closes: number[]): Candle[] =>
  closes.map((close, index) => ({ time: index * WEEK, open: close, high: close, low: close, close, volume: 1, closed: true }));

describe('movingAverage', () => {
  it('tính trung bình trượt và chỉ bắt đầu khi đủ nến', () => {
    expect(movingAverage(candles([1, 2, 3, 6]), 3)).toEqual([
      { time: 2 * WEEK, value: 2 },
      { time: 3 * WEEK, value: 11 / 3 },
    ]);
    expect(movingAverage(candles([1, 2]), 3)).toEqual([]);
  });
});

describe('lãi/lỗ khi giữ', () => {
  it('mua một lần trừ phí hai chiều', () => {
    expect(lumpReturn([100, 150, 200], 0, 2)).toBeCloseTo(2 * 0.999 ** 2 - 1);
  });

  it('mua đều được giá vốn trung bình điều hòa', () => {
    // Mua ở 100 và 50, bán ở 100: (1/100 + 1/50) * 100 / 2 = 1.5 lần.
    expect(regularReturn([100, 50, 100], 0, 2)).toBeCloseTo(1.5 * 0.999 ** 2 - 1);
  });

  it('thống kê trên mọi tuần bắt đầu', () => {
    const stats = holdingStats([100, 200, 100, 200, 50], 1, lumpReturn);
    expect(stats).toMatchObject({ starts: 4, winRate: 0.5 });
    expect(stats!.worst).toBeCloseTo(0.25 * 0.999 ** 2 - 1);
  });

  it('không kết luận khi lịch sử ngắn hơn hai lần thời gian giữ', () => {
    expect(holdingStats(Array(103).fill(1), 52, lumpReturn)).toBeNull();
    expect(holdingStats(Array(104).fill(1), 52, lumpReturn)).not.toBeNull();
  });
});

describe('measureTrendRule', () => {
  it('đứng ngoài khi giá giảm liên tục', () => {
    const result = measureTrendRule(Array.from({ length: 120 }, (_, index) => 1000 * 0.97 ** index))!;
    expect(result.weeks).toBe(80);
    expect(result.rule).toEqual({ multiple: 1, drawdown: 0 });
    expect(result.hold.multiple).toBeCloseTo(0.97 ** 80);
  });

  it('giữ suốt khi giá tăng liên tục, chỉ mất một lần phí', () => {
    const result = measureTrendRule(Array.from({ length: 120 }, (_, index) => 1.02 ** index))!;
    expect(result.rule.multiple).toBeCloseTo(result.hold.multiple * 0.999);
  });

  it('chỉ dùng giá đã biết: cú sập ở tuần cuối vẫn phải chịu', () => {
    const closes = Array.from({ length: 120 }, (_, index) => 1.02 ** index);
    closes[119] = closes[118] / 2;
    expect(measureTrendRule(closes)!.rule.drawdown).toBeCloseTo(0.5);
  });

  it('trả về null khi quá ít lịch sử', () => {
    expect(measureTrendRule(Array(91).fill(1))).toBeNull();
  });
});

describe('buildLongForecast', () => {
  it('bắt đầu ở giá hiện tại và đi tiếp với một nửa tốc độ lịch sử', () => {
    const closes = Array.from({ length: 101 }, (_, index) => 1.02 ** index);
    const path = buildLongForecast(closes, 50, [0, 1, 24])!;
    expect(path[0]).toEqual({ offset: 0, price: 50 });
    expect(path[2].offset).toBe(2);
    expect(path[2].price).toBeCloseTo(50 * 1.02 ** 12);
  });

  it('đi xuống khi coin giảm trong lịch sử', () => {
    const closes = Array.from({ length: 101 }, (_, index) => 0.98 ** index);
    expect(buildLongForecast(closes, 50, [0, 10])![1].price).toBeLessThan(50);
  });

  it('không dự đoán khi lịch sử quá ngắn', () => {
    expect(buildLongForecast(Array(60).fill(1), 1, [0, 1])).toBeNull();
  });
});
