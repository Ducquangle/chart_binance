import { isCoin } from '../config/coins';
import { countDecimals, requestJson } from './binanceRest';

const QUOTE = 'USDT';
const TOP_COUNT = 50;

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
