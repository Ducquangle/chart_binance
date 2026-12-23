/** Tên khung nến theo quy ước của Binance ('1M' là tháng). */
export type Interval = '15m' | '1h' | '4h' | '1d' | '1w' | '1M';

export interface Candle {
  /** Thời điểm mở nến, UTC, tính bằng giây. */
  time: number;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
  /** false khi nến còn đang chạy (hoặc chưa được xác nhận là đã đóng). */
  closed: boolean;
}

export type ConnectionStatus = 'connecting' | 'live' | 'reconnecting' | 'offline';
