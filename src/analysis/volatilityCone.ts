/**
 * Nón xác suất: vùng giá có khả năng nằm trong đó sau k nến, suy từ độ biến động gần đây.
 * Tâm nón là giá hiện tại vì backtest không cho thấy cách đoán hướng nào tốt hơn "giá đứng yên".
 */
import type { Candle } from '../types/market';

export const VOLATILITY_WINDOW = 300;
const MIN_RETURNS = 30;

/**
 * Số lần độ lệch chuẩn ứng với mỗi mức xác suất, đo bằng research/calibrate.ts.
 * Nhỏ hơn hệ số của phân phối chuẩn (0.67 và 1.28) vì giá crypto thường đi ít hơn
 * mức đó và thỉnh thoảng mới nhảy rất mạnh.
 */
export const CONE_MULTIPLIERS = { p50: 0.5, p80: 1.11 };

export interface PriceRange {
  lower: number;
  upper: number;
}

export interface ConePoint {
  /** Số nến tính từ nến hiện tại (0 = hiện tại). */
  offset: number;
  p50: PriceRange;
  p80: PriceRange;
}

/** Độ lệch chuẩn log-return mỗi nến; null khi chưa đủ dữ liệu. */
export function candleVolatility(closed: Candle[]): number | null {
  const recent = closed.slice(-(VOLATILITY_WINDOW + 1));
  if (recent.length <= MIN_RETURNS) return null;
  let sum = 0;
  for (let i = 1; i < recent.length; i++) sum += Math.log(recent[i].close / recent[i - 1].close) ** 2;
  return Math.sqrt(sum / (recent.length - 1));
}

/** Biên độ nở theo căn bậc hai của thời gian, tính trên thang log nên giá không bao giờ âm. */
export function buildCone(price: number, volatility: number, bars: number): ConePoint[] {
  return Array.from({ length: bars + 1 }, (_, offset) => {
    const range = (multiplier: number): PriceRange => {
      const move = multiplier * volatility * Math.sqrt(offset);
      return { lower: price * Math.exp(-move), upper: price * Math.exp(move) };
    };
    return { offset, p50: range(CONE_MULTIPLIERS.p50), p80: range(CONE_MULTIPLIERS.p80) };
  });
}
