import { describe, expect, it } from 'vitest';
import type { Candle } from '../types/market';
import { PROJECTION_BARS, analyzeMarketStructure, classifyTrend, detectSwings } from './marketStructure';

/** Dựng nến đi thẳng qua lần lượt các mốc giá, mỗi chặng `bars` nến. */
function zigzag(prices: number[], bars = 8): Candle[] {
  const closes = [prices[0]];
  for (let i = 1; i < prices.length; i++) {
    for (let step = 1; step <= bars; step++) {
      closes.push(prices[i - 1] + ((prices[i] - prices[i - 1]) * step) / bars);
    }
  }
  return closes.map((close, i) => ({
    time: i * 3600,
    open: close,
    high: close + 0.5,
    low: close - 0.5,
    close,
    volume: 1,
    closed: true,
  }));
}

const labels = (candles: Candle[]) => detectSwings(candles).map((swing) => swing.label);

describe('detectSwings', () => {
  it('gắn nhãn HH/HL trong chuỗi tăng', () => {
    expect(labels(zigzag([100, 120, 110, 130, 120, 135]))).toEqual([null, null, 'HH', 'HL']);
  });

  it('gắn nhãn LH/LL trong chuỗi giảm', () => {
    expect(labels(zigzag([140, 120, 130, 110, 120, 105]))).toEqual([null, null, 'LL', 'LH']);
  });

  it('chỉ tạo một điểm khi nhiều nến có cùng đỉnh', () => {
    const candles = zigzag([100, 120, 100]);
    candles[9] = { ...candles[9], high: candles[8].high };
    expect(detectSwings(candles).filter((swing) => swing.kind === 'high')).toHaveLength(1);
  });

  it('không xác nhận đỉnh khi chưa đủ N nến bên phải', () => {
    const candles = zigzag([100, 120, 110]);
    expect(detectSwings(candles.slice(0, 13))).toHaveLength(0);
    expect(detectSwings(candles.slice(0, 14))).toHaveLength(1);
  });
});

describe('analyzeMarketStructure', () => {
  it('trả về null khi không có nến', () => {
    expect(analyzeMarketStructure([])).toBeNull();
  });

  it('xu hướng tăng: một dự phóng hướng lên, đủ một điểm mỗi nến', () => {
    const result = analyzeMarketStructure(zigzag([100, 120, 110, 130, 120, 128]))!;
    expect(result.trend).toBe('up');
    expect(result.resistance).toBe(130.5);
    expect(result.support).toBe(119.5);
    expect(result.projections).toHaveLength(1);
    const [projection] = result.projections;
    expect(projection.direction).toBe('bullish');
    expect(projection.target).toBeGreaterThan(result.price);
    expect(projection.path.map((point) => point.offset)).toEqual(
      Array.from({ length: PROJECTION_BARS + 1 }, (_, i) => i),
    );
  });

  it('dùng độ dốc trung bình khi phía trên không còn kháng cự', () => {
    const result = analyzeMarketStructure(zigzag([100, 120, 110, 130, 120, 140]))!;
    expect(result.resistance).toBeNull();
    expect(result.projections[0]).toMatchObject({ direction: 'bullish', basis: 'slope' });
  });

  it('xu hướng giảm: một dự phóng hướng xuống', () => {
    const result = analyzeMarketStructure(zigzag([140, 120, 130, 110, 120, 112]))!;
    expect(result.trend).toBe('down');
    expect(result.projections).toHaveLength(1);
    expect(result.projections[0].direction).toBe('bearish');
    expect(result.projections[0].target).toBeLessThan(result.price);
  });

  it('đi ngang: vẽ cả hai kịch bản, mục tiêu nằm ngoài vùng giá', () => {
    const result = analyzeMarketStructure(zigzag([110, 120, 100, 120, 100, 110]))!;
    expect(result.trend).toBe('sideways');
    const [bullish, bearish] = result.projections;
    expect(bullish.target).toBeGreaterThan(result.resistance!);
    expect(bearish.target).toBeLessThan(result.support!);
  });

  it('báo cấu trúc bị phá khi giá đóng cửa dưới đáy gần nhất', () => {
    const result = analyzeMarketStructure(zigzag([100, 120, 110, 130, 120, 132, 128, 115]).slice(0, -1))!;
    expect(result.trend).toBe('up');
    expect(result.structureBroken).toBe(true);
  });

  it('nến đang chạy không tạo hay xác nhận đỉnh/đáy', () => {
    const candles = zigzag([100, 120, 110]).slice(0, 14);
    candles[13] = { ...candles[13], closed: false };
    expect(analyzeMarketStructure(candles)!.swings).toHaveLength(0);
  });

  it('ít dữ liệu vẫn chạy và báo chưa đủ cơ sở', () => {
    const result = analyzeMarketStructure(zigzag([100, 101], 1))!;
    expect(result).toMatchObject({ trend: 'sideways', insufficientData: true });
    expect(classifyTrend([])).toBe('sideways');
  });
});
