import type { Interval } from '../types/market';

interface IntervalSpec {
  label: string;
  /** Dự phóng bao nhiêu nến, và khoảng đó dài bao lâu. */
  projectionBars: number;
  horizon: string;
  /** Nến ngày trở lên mở lúc 00:00 UTC nên hiển thị theo ngày UTC, không theo giờ địa phương. */
  intraday: boolean;
  /** Giá thay đổi hàng chục lần qua nhiều năm chỉ đọc được trên thang log. */
  logScale: boolean;
}

export const INTERVAL_SPECS: Record<Interval, IntervalSpec> = {
  '15m': { label: '15m', projectionBars: 24, horizon: '6 giờ', intraday: true, logScale: false },
  '1h': { label: '1h', projectionBars: 24, horizon: '24 giờ', intraday: true, logScale: false },
  '4h': { label: '4h', projectionBars: 24, horizon: '4 ngày', intraday: true, logScale: false },
  '1d': { label: '1d', projectionBars: 24, horizon: '24 ngày', intraday: false, logScale: false },
  '1w': { label: '1 tuần', projectionBars: 24, horizon: '24 tuần', intraday: false, logScale: false },
  '1M': { label: '1 tháng', projectionBars: 12, horizon: '12 tháng', intraday: false, logScale: true },
};

export const INTERVALS = Object.keys(INTERVAL_SPECS) as Interval[];

const FIXED_SECONDS = { '15m': 900, '1h': 3_600, '4h': 14_400, '1d': 86_400, '1w': 604_800 };

/** Thời điểm mở của nến thứ `count` tính từ nến mở lúc `time`. Tháng dài ngắn khác nhau nên tính theo lịch. */
export function advanceTime(time: number, interval: Interval, count: number): number {
  if (interval !== '1M') return time + count * FIXED_SECONDS[interval];
  const date = new Date(time * 1000);
  return Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + count, 1) / 1000;
}
