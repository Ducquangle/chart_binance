import type { ConnectionStatus } from '../types/market';

const STATUS: Record<ConnectionStatus, { label: string; hint: string; dot: string }> = {
  connecting: { label: 'Đang kết nối', hint: 'Đang mở luồng dữ liệu', dot: 'bg-accent animate-pulse' },
  live: { label: 'Trực tiếp', hint: 'Đang nhận dữ liệu qua WebSocket', dot: 'bg-up' },
  reconnecting: {
    label: 'Đang nối lại',
    hint: 'Mất WebSocket. Dữ liệu tạm cập nhật qua REST mỗi 10 giây',
    dot: 'bg-accent animate-pulse',
  },
  offline: { label: 'Mất mạng', hint: 'Sẽ tự kết nối lại khi có mạng', dot: 'bg-down' },
};

export function ConnectionBadge({ status }: { status: ConnectionStatus }) {
  const { label, hint, dot } = STATUS[status];
  return (
    <span role="status" title={hint} className="flex items-center gap-1.5 text-xs text-muted">
      <span className={`size-2 rounded-full ${dot}`} />
      {label}
    </span>
  );
}
