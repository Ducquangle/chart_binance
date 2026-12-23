/**
 * Phân tích cấu trúc thị trường từ dữ liệu nến. Module thuần TypeScript:
 * không phụ thuộc React, thư viện biểu đồ hay nguồn dữ liệu.
 */
import type { Candle } from '../types/market';

export const DEFAULT_SWING_WINDOW = 5;
/** Số nến dự phóng mặc định. Cố định theo khung giờ để trục thời gian không bị giật khi giá đổi. */
export const PROJECTION_BARS = 24;

const ATR_PERIOD = 14;
/** Mục tiêu gần hơn 1 ATR chỉ là nhiễu; xa hơn 5 ATR là quá sức của 24 nến. */
const MIN_TARGET_ATR = 1;
const MAX_TARGET_ATR = 5;

export type SwingKind = 'high' | 'low';
export type SwingLabel = 'HH' | 'HL' | 'LH' | 'LL';
export type Trend = 'up' | 'down' | 'sideways';

export interface SwingPoint {
  kind: SwingKind;
  index: number;
  time: number;
  price: number;
  /** null với đỉnh/đáy đầu tiên vì chưa có điểm trước để so sánh. */
  label: SwingLabel | null;
}

export interface ProjectionPoint {
  /** Số nến tính từ nến hiện tại (0 = hiện tại). */
  offset: number;
  price: number;
}

export interface Projection {
  direction: 'bullish' | 'bearish';
  target: number;
  /** Mục tiêu lấy từ mốc cản, từ độ dốc trung bình, hay từ biên độ vùng đi ngang. */
  basis: 'level' | 'slope' | 'range';
  /** Đủ một điểm cho mỗi nến từ 0 tới hết tầm dự phóng. */
  path: ProjectionPoint[];
}

export interface MarketAnalysis {
  price: number;
  /** Biên độ dao động trung bình mỗi nến. */
  atr: number;
  swings: SwingPoint[];
  trend: Trend;
  /** Chưa đủ 2 đỉnh và 2 đáy để kết luận. */
  insufficientData: boolean;
  /** Nến đã đóng cửa vượt qua đáy (xu hướng tăng) hoặc đỉnh (xu hướng giảm) gần nhất. */
  structureBroken: boolean;
  resistance: number | null;
  support: number | null;
  projections: Projection[];
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max);
}

/**
 * Nến i là đỉnh nếu high của nó cao nhất trong N nến mỗi bên (đáy thì ngược lại).
 * So sánh chặt ở bên trái và không chặt ở bên phải, nên nhiều nến bằng nhau chỉ tạo một điểm.
 */
export function detectSwings(candles: Candle[], window = DEFAULT_SWING_WINDOW): SwingPoint[] {
  const swings: SwingPoint[] = [];
  let previousHigh: number | null = null;
  let previousLow: number | null = null;

  for (let i = window; i < candles.length - window; i++) {
    const { high, low, time } = candles[i];
    let isHigh = true;
    let isLow = true;
    for (let j = 1; j <= window && (isHigh || isLow); j++) {
      const left = candles[i - j];
      const right = candles[i + j];
      if (left.high >= high || right.high > high) isHigh = false;
      if (left.low <= low || right.low < low) isLow = false;
    }

    if (isHigh) {
      const label = previousHigh === null ? null : high > previousHigh ? 'HH' : 'LH';
      swings.push({ kind: 'high', index: i, time, price: high, label });
      previousHigh = high;
    }
    if (isLow) {
      const label = previousLow === null ? null : low < previousLow ? 'LL' : 'HL';
      swings.push({ kind: 'low', index: i, time, price: low, label });
      previousLow = low;
    }
  }
  return swings;
}

export function classifyTrend(swings: SwingPoint[]): Trend {
  const high = swings.findLast((swing) => swing.kind === 'high')?.label;
  const low = swings.findLast((swing) => swing.kind === 'low')?.label;
  if (high === 'HH' && low === 'HL') return 'up';
  if (high === 'LH' && low === 'LL') return 'down';
  return 'sideways';
}

/** Biên độ dao động trung bình (ATR), dùng làm thước đo khoảng cách theo từng cặp coin. */
export function averageTrueRange(candles: Candle[], period = ATR_PERIOD): number {
  const start = Math.max(1, candles.length - period);
  let sum = 0;
  let count = 0;
  for (let i = start; i < candles.length; i++) {
    const previousClose = candles[i - 1].close;
    sum += Math.max(candles[i].high, previousClose) - Math.min(candles[i].low, previousClose);
    count += 1;
  }
  return count > 0 ? sum / count : 0;
}

/** Trung bình độ dốc (giá/nến) của đường nối 2 đỉnh và đường nối 2 đáy gần nhất. */
function averageSlope(highs: SwingPoint[], lows: SwingPoint[]): number {
  const slope = ([a, b]: SwingPoint[]) => (b.price - a.price) / (b.index - a.index);
  return (slope(highs.slice(-2)) + slope(lows.slice(-2))) / 2;
}

/** Nội suy tuyến tính qua các điểm neo, mỗi nến một điểm. */
function interpolate(anchors: ProjectionPoint[]): ProjectionPoint[] {
  const path = [anchors[0]];
  for (let i = 1; i < anchors.length; i++) {
    const from = anchors[i - 1];
    const to = anchors[i];
    const bars = to.offset - from.offset;
    for (let step = 1; step <= bars; step++) {
      path.push({ offset: from.offset + step, price: from.price + ((to.price - from.price) * step) / bars });
    }
  }
  return path;
}

function projectTrend(
  direction: 'bullish' | 'bearish',
  price: number,
  atr: number,
  bars: number,
  highs: SwingPoint[],
  lows: SwingPoint[],
): Projection {
  const sign = direction === 'bullish' ? 1 : -1;
  const minMove = atr * MIN_TARGET_ATR;
  const maxMove = atr * MAX_TARGET_ATR;

  const levelMoves = (direction === 'bullish' ? highs : lows)
    .map((swing) => (swing.price - price) * sign)
    .filter((move) => move > 0 && move >= minMove && move <= maxMove);

  const basis = levelMoves.length > 0 ? 'level' : 'slope';
  const move =
    basis === 'level'
      ? Math.min(...levelMoves)
      : clamp(averageSlope(highs, lows) * sign * bars, minMove, maxMove);

  const target = Math.max(price + move * sign, price * 0.05);
  return {
    direction,
    target,
    basis,
    path: interpolate([
      { offset: 0, price },
      { offset: bars, price: target },
    ]),
  };
}

/** Kịch bản phá vỡ: chạm biên rồi đi tiếp một đoạn bằng chiều cao vùng giá. */
function projectBreakout(
  direction: 'bullish' | 'bearish',
  price: number,
  atr: number,
  bars: number,
  resistance: number | null,
  support: number | null,
): Projection {
  const sign = direction === 'bullish' ? 1 : -1;
  const trigger = (direction === 'bullish' ? resistance : support) ?? price + atr * sign;
  const rangeHeight = resistance !== null && support !== null ? resistance - support : atr * 2;
  const extension = clamp(rangeHeight, atr * MIN_TARGET_ATR, atr * MAX_TARGET_ATR);
  const target = Math.max(trigger + extension * sign, price * 0.05);
  return {
    direction,
    target,
    basis: 'range',
    path: interpolate([
      { offset: 0, price },
      { offset: bars / 2, price: trigger },
      { offset: bars, price: target },
    ]),
  };
}

/**
 * Đỉnh/đáy chỉ được xác định trên nến đã đóng để marker không xuất hiện rồi biến mất.
 * Mốc cản và dự phóng thì tính theo giá mới nhất, kể cả khi nến còn đang chạy.
 */
export function analyzeMarketStructure(
  candles: Candle[],
  window = DEFAULT_SWING_WINDOW,
  bars = PROJECTION_BARS,
): MarketAnalysis | null {
  const last = candles.at(-1);
  if (!last) return null;

  const price = last.close;
  const closed = last.closed ? candles : candles.slice(0, -1);
  const swings = detectSwings(closed, window);
  const highs = swings.filter((swing) => swing.kind === 'high');
  const lows = swings.filter((swing) => swing.kind === 'low');
  const trend = classifyTrend(swings);
  const atr = averageTrueRange(candles);

  const above = highs.map((swing) => swing.price).filter((level) => level > price);
  const below = lows.map((swing) => swing.price).filter((level) => level < price);
  const resistance = above.length > 0 ? Math.min(...above) : null;
  const support = below.length > 0 ? Math.max(...below) : null;

  const lastClose = closed.at(-1)?.close ?? price;
  const structureBroken =
    (trend === 'up' && lastClose < lows[lows.length - 1].price) ||
    (trend === 'down' && lastClose > highs[highs.length - 1].price);

  const projections =
    trend === 'up'
      ? [projectTrend('bullish', price, atr, bars, highs, lows)]
      : trend === 'down'
        ? [projectTrend('bearish', price, atr, bars, highs, lows)]
        : [
            projectBreakout('bullish', price, atr, bars, resistance, support),
            projectBreakout('bearish', price, atr, bars, resistance, support),
          ];

  return {
    price,
    atr,
    swings,
    trend,
    insufficientData: highs.length < 2 || lows.length < 2,
    structureBroken,
    resistance,
    support,
    projections,
  };
}
