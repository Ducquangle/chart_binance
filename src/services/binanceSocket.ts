import type { Candle, ConnectionStatus, Interval } from '../types/market';

const SOCKET_HOSTS = [
  'wss://stream.binance.com:9443',
  'wss://stream.binance.com:443',
  'wss://data-stream.binance.vision',
];

const BASE_DELAY_MS = 1_000;
const MAX_DELAY_MS = 30_000;
/** Kết nối có thể "chết ngầm" mà không phát sự kiện close, nên im lặng quá lâu thì nối lại. */
const SILENCE_TIMEOUT_MS = 60_000;

interface KlineMessage {
  e: 'kline';
  k: { t: number; o: string; h: string; l: string; c: string; v: string; x: boolean };
}

interface KlineSubscription {
  symbol: string;
  interval: Interval;
  onCandle: (candle: Candle) => void;
  onStatus: (status: ConnectionStatus) => void;
}

function parseMessage(data: unknown): Candle | null {
  try {
    const message = JSON.parse(String(data)) as Partial<KlineMessage>;
    if (message.e !== 'kline' || !message.k) return null;
    const { t, o, h, l, c, v, x } = message.k;
    return {
      time: t / 1000,
      open: Number(o),
      high: Number(h),
      low: Number(l),
      close: Number(c),
      volume: Number(v),
      closed: x,
    };
  } catch {
    return null;
  }
}

/** Mở luồng kline, tự nối lại khi rớt mạng. Trả về hàm huỷ đăng ký. */
export function subscribeKlines({ symbol, interval, onCandle, onStatus }: KlineSubscription): () => void {
  const path = `/ws/${encodeURIComponent(symbol.toLowerCase())}@kline_${interval}`;
  let socket: WebSocket | null = null;
  let failures = 0;
  let reconnectTimer: number | undefined;
  let silenceTimer: number | undefined;

  function closeSocket() {
    window.clearTimeout(reconnectTimer);
    window.clearTimeout(silenceTimer);
    if (!socket) return;
    socket.onopen = socket.onmessage = socket.onclose = null;
    socket.close();
    socket = null;
  }

  function handleDrop() {
    closeSocket();
    if (!navigator.onLine) {
      // Sự kiện "online" sẽ kích hoạt kết nối lại.
      onStatus('offline');
      return;
    }
    onStatus('reconnecting');
    const delay = Math.min(BASE_DELAY_MS * 2 ** failures, MAX_DELAY_MS);
    failures += 1;
    // Jitter để nhiều tab không cùng nối lại một lúc.
    reconnectTimer = window.setTimeout(connect, delay * (0.75 + Math.random() * 0.5));
  }

  function watchSilence() {
    window.clearTimeout(silenceTimer);
    silenceTimer = window.setTimeout(handleDrop, SILENCE_TIMEOUT_MS);
  }

  function connect() {
    closeSocket();
    socket = new WebSocket(SOCKET_HOSTS[failures % SOCKET_HOSTS.length] + path);
    watchSilence();
    socket.onopen = () => onStatus('live');
    socket.onmessage = (event) => {
      failures = 0;
      watchSilence();
      const candle = parseMessage(event.data);
      if (candle) onCandle(candle);
    };
    socket.onclose = handleDrop;
  }

  function handleOnline() {
    failures = 0;
    onStatus('reconnecting');
    connect();
  }

  window.addEventListener('online', handleOnline);
  window.addEventListener('offline', handleDrop);
  connect();

  return () => {
    window.removeEventListener('online', handleOnline);
    window.removeEventListener('offline', handleDrop);
    closeSocket();
  };
}
