import { countDecimals, requestJson } from './binanceRest';

const QUOTE = 'USDT';
const TOP_COUNT = 50;

/** Tiền pháp định và stablecoin mà tên không chứa "USD". */
const FIAT_LIKE = new Set(['U', 'DAI', 'EUR', 'EURI', 'AEUR']);

/**
 * Binance đặt tên cổ phiếu token hóa là mã cổ phiếu + "B" (NVDAB, TSLAB) và API không có trường
 * nào ghi loại tài sản. Vì vậy mọi mã đuôi "B" đều bị loại, trừ các coin thật dưới đây.
 */
const COINS_ENDING_IN_B = new Set(['BNB', 'ARB', 'SHIB', 'TRB', 'CKB', 'DGB', 'BB', 'YB']);

export interface TopCoin {
  symbol: string;
  base: string;
  price: number;
  pricePrecision: number;
  /** Thay đổi giá trong 24 giờ, 0.01 = 1%. */
  change: number;
  /** Giá trị giao dịch 24 giờ, tính bằng USDT. */
  volume: number;
}

export interface RawTicker {
  symbol: string;
  openPrice: string;
  lastPrice: string;
  quoteVolume: string;
}

function isCoin(base: string): boolean {
  if (base.includes('USD') || FIAT_LIKE.has(base)) return false;
  return !base.endsWith('B') || COINS_ENDING_IN_B.has(base);
}

/** Các coin giao dịch với USDT nhiều nhất trong 24 giờ, nhiều nhất đứng đầu. */
export function rankCoins(tickers: RawTicker[], count = TOP_COUNT): TopCoin[] {
  return tickers
    .filter(({ symbol, openPrice }) => {
      return symbol.endsWith(QUOTE) && Number(openPrice) > 0 && isCoin(symbol.slice(0, -QUOTE.length));
    })
    .map((ticker) => ({
      symbol: ticker.symbol,
      base: ticker.symbol.slice(0, -QUOTE.length),
      price: Number(ticker.lastPrice),
      pricePrecision: Math.max(2, countDecimals(ticker.lastPrice)),
      change: Number(ticker.lastPrice) / Number(ticker.openPrice) - 1,
      volume: Number(ticker.quoteVolume),
    }))
    .sort((a, b) => b.volume - a.volume)
    .slice(0, count);
}

export async function fetchTopCoins(signal: AbortSignal): Promise<TopCoin[]> {
  const tickers = await requestJson('/api/v3/ticker/24hr?type=MINI&symbolStatus=TRADING', signal);
  return rankCoins(tickers as RawTicker[]);
}
