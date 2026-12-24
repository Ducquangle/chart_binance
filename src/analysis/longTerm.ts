import type { Candle } from '../types/market';

/** 40 tuần, xấp xỉ đường trung bình 200 ngày. */
export const AVERAGE_WEEKS = 40;
/** Phí Spot mỗi chiều mua hoặc bán. */
const FEE_RATE = 0.001;
/** Cần ít nhất một năm sau khi có trung bình thì mới đem quy tắc xu hướng ra so sánh. */
const MIN_RULE_WEEKS = 52;

export interface AveragePoint {
  time: number;
  value: number;
}

export function movingAverage(candles: Candle[], length: number): AveragePoint[] {
  const points: AveragePoint[] = [];
  let sum = 0;
  candles.forEach(({ time, close }, index) => {
    sum += close;
    if (index >= length) sum -= candles[index - length].close;
    if (index >= length - 1) points.push({ time, value: sum / length });
  });
  return points;
}

/** Lãi/lỗ sau phí khi mua một lần ở tuần `start` rồi bán sau `weeks` tuần. 0.1 = lãi 10%. */
export function lumpReturn(closes: number[], start: number, weeks: number): number {
  return (closes[start + weeks] / closes[start]) * (1 - FEE_RATE) ** 2 - 1;
}

/** Lãi/lỗ sau phí khi mỗi tuần mua một số tiền bằng nhau trong `weeks` tuần rồi bán hết. */
export function regularReturn(closes: number[], start: number, weeks: number): number {
  let units = 0;
  for (let index = start; index < start + weeks; index++) units += (1 - FEE_RATE) / closes[index];
  return (units * closes[start + weeks] * (1 - FEE_RATE)) / weeks - 1;
}

export interface HoldingStats {
  /** Số thời điểm bắt đầu đã thử. Các khoảng giữ chồng lên nhau nên không độc lập. */
  starts: number;
  winRate: number;
  median: number;
  worst: number;
}

/**
 * Thử bắt đầu ở mọi tuần trong quá khứ. Trả về null khi số thời điểm bắt đầu ít hơn chính thời gian giữ,
 * vì lúc đó gần như chỉ có một lần thử độc lập.
 */
export function holdingStats(
  closes: number[],
  weeks: number,
  measure: (closes: number[], start: number, weeks: number) => number,
): HoldingStats | null {
  const starts = closes.length - weeks;
  if (starts < weeks) return null;
  const returns = Array.from({ length: starts }, (_, start) => measure(closes, start, weeks)).sort((a, b) => a - b);
  return {
    starts,
    winRate: returns.filter((value) => value > 0).length / starts,
    median: returns[Math.floor((starts - 1) / 2)],
    worst: returns[0],
  };
}

export interface Growth {
  /** 2 nghĩa là tiền tăng gấp đôi. */
  multiple: number;
  /** Mức sụt sâu nhất từ một đỉnh, 0.5 = mất một nửa. */
  drawdown: number;
}

export interface TrendRule {
  weeks: number;
  rule: Growth;
  hold: Growth;
}

/**
 * Quy tắc: giữ coin khi tuần đóng cửa trên trung bình, đứng ngoài khi đóng dưới.
 * So với mua rồi giữ nguyên trên cùng khoảng thời gian.
 */
export function measureTrendRule(closes: number[], length = AVERAGE_WEEKS): TrendRule | null {
  const weeks = closes.length - length;
  if (weeks < MIN_RULE_WEEKS) return null;

  const track = () => ({ value: 1, peak: 1, drawdown: 0 });
  const grow = (state: ReturnType<typeof track>, factor: number) => {
    state.value *= factor;
    state.peak = Math.max(state.peak, state.value);
    state.drawdown = Math.max(state.drawdown, 1 - state.value / state.peak);
  };
  const rule = track();
  const hold = track();
  let holding = false;
  let sum = closes.slice(0, length - 1).reduce((total, close) => total + close, 0);
  for (let index = length - 1; index < closes.length - 1; index++) {
    sum += closes[index];
    const above = closes[index] > sum / length;
    sum -= closes[index - length + 1];
    const change = closes[index + 1] / closes[index];
    grow(rule, (above === holding ? 1 : 1 - FEE_RATE) * (above ? change : 1));
    grow(hold, change);
    holding = above;
  }
  const summarize = ({ value, drawdown }: ReturnType<typeof track>): Growth => ({ multiple: value, drawdown });
  return { weeks, rule: summarize(rule), hold: summarize(hold) };
}

/** Ít tuần hơn mức này thì tốc độ tăng lịch sử gần như chỉ phản ánh đợt sóng lúc niêm yết. */
export const MIN_FORECAST_WEEKS = 60;
/**
 * Chỉ lấy một nửa tốc độ tăng lịch sử, vì quá khứ hiếm khi lặp lại trọn vẹn. Trong các cách đã thử ở
 * research/long-forecast.ts, đây là cách có sai số thấp ổn định nhất, dù vẫn không hơn "giá đứng yên".
 */
const DRIFT_SHARE = 0.5;

/** Log-return dự đoán cho mỗi tuần, từ giá đóng đầu tiên và giá đóng cách đó `weeks` tuần. */
export function weeklyDrift(first: number, last: number, weeks: number): number {
  return (Math.log(last / first) / weeks) * DRIFT_SHARE;
}

export interface ForecastPoint {
  offset: number;
  price: number;
}

/**
 * Đường dự đoán dài hạn, bắt đầu từ giá hiện tại.
 * `weeksAhead[k]` là khoảng cách tính bằng tuần tới nến thứ k trong tương lai.
 */
export function buildLongForecast(closes: number[], price: number, weeksAhead: number[]): ForecastPoint[] | null {
  if (closes.length <= MIN_FORECAST_WEEKS) return null;
  const drift = weeklyDrift(closes[0], closes[closes.length - 1], closes.length - 1);
  return weeksAhead.map((weeks, offset) => ({ offset, price: price * Math.exp(drift * weeks) }));
}
