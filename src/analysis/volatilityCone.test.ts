import { describe, expect, it } from 'vitest';
import type { Candle } from '../types/market';
import { measureTrackRecord } from './trackRecord';
import { CONE_MULTIPLIERS, buildCone, candleVolatility } from './volatilityCone';

const fromCloses = (closes: number[]): Candle[] =>
  closes.map((close, i) => ({ time: i * 3600, open: close, high: close, low: close, close, volume: 1, closed: true }));

/** Giá nhảy lên/xuống 1% xen kẽ, nên độ biến động đúng bằng 1%. */
const alternating = (n: number) => fromCloses(Array.from({ length: n }, (_, i) => (i % 2 ? 100 * Math.exp(0.01) : 100)));

describe('candleVolatility', () => {
  it('đo đúng độ biến động đã biết', () => {
    expect(candleVolatility(alternating(301))).toBeCloseTo(0.01, 10);
  });

  it('trả về null khi chưa đủ dữ liệu', () => {
    expect(candleVolatility(alternating(30))).toBeNull();
  });
});

describe('buildCone', () => {
  const cone = buildCone(100, 0.01, 24);

  it('bắt đầu tại giá hiện tại và có một điểm mỗi nến', () => {
    expect(cone).toHaveLength(25);
    expect(cone[0].p80).toEqual({ lower: 100, upper: 100 });
  });

  it('nở theo căn bậc hai của thời gian, nón 50% nằm trong nón 80%', () => {
    expect(Math.log(cone[4].p80.upper / 100)).toBeCloseTo(CONE_MULTIPLIERS.p80 * 0.01 * 2, 10);
    expect(cone[24].p50.upper).toBeLessThan(cone[24].p80.upper);
    expect(cone[24].p50.lower).toBeGreaterThan(cone[24].p80.lower);
  });

  it('không bao giờ cho giá âm', () => {
    expect(buildCone(1, 2, 24)[24].p80.lower).toBeGreaterThan(0);
  });
});

describe('measureTrackRecord', () => {
  it('chỉ đếm các mốc đủ quá khứ lẫn tương lai', () => {
    expect(measureTrackRecord(alternating(324), 5, 24).samples).toBe(0);
    expect(measureTrackRecord(alternating(325), 5, 24).samples).toBe(1);
    expect(measureTrackRecord(alternating(349), 5, 24).samples).toBe(2);
  });

  it('tính là ngoài nón khi giá nhảy vọt sau mốc', () => {
    const candles = alternating(325);
    candles[324] = { ...candles[324], close: 200 };
    expect(measureTrackRecord(candles, 5, 24)).toMatchObject({ samples: 1, inside50: 0, inside80: 0 });
  });
});
