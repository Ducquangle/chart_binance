import { describe, expect, it } from 'vitest';
import { rankCoins, type RawTicker } from './topCoins';

function ticker(symbol: string, quoteVolume: number, openPrice = '100.00000000', lastPrice = '110.00000000'): RawTicker {
  return { symbol, openPrice, lastPrice, quoteVolume: String(quoteVolume) };
}

const bases = (tickers: RawTicker[], count?: number) => rankCoins(tickers, count).map((coin) => coin.base);

describe('rankCoins', () => {
  it('xếp theo giá trị giao dịch và cắt đúng số lượng', () => {
    const tickers = [ticker('SOLUSDT', 9), ticker('BTCUSDT', 100), ticker('ETHUSDT', 50)];
    expect(bases(tickers)).toEqual(['BTC', 'ETH', 'SOL']);
    expect(bases(tickers, 2)).toEqual(['BTC', 'ETH']);
  });

  it('bỏ cặp không phải USDT, stablecoin, tiền pháp định và cổ phiếu token hóa', () => {
    const excluded = ['ETHBTC', 'USDCUSDT', 'FDUSDUSDT', 'USD1USDT', 'UUSDT', 'EURUSDT', 'NVDABUSDT', 'SOXLBUSDT'];
    expect(bases([...excluded, 'BTCUSDT'].map((symbol) => ticker(symbol, 1)))).toEqual(['BTC']);
  });

  it('giữ các coin thật có tên kết thúc bằng B', () => {
    expect(bases([ticker('BNBUSDT', 3), ticker('ARBUSDT', 2), ticker('SHIBUSDT', 1)])).toEqual(['BNB', 'ARB', 'SHIB']);
  });

  it('tính thay đổi 24 giờ và số chữ số thập phân của giá', () => {
    const [coin] = rankCoins([ticker('PEPEUSDT', 1, '0.00000400', '0.00000380')]);
    expect(coin.change).toBeCloseTo(-0.05);
    expect(coin.pricePrecision).toBe(7);
  });

  it('bỏ cặp chưa có giá mở cửa để không chia cho 0', () => {
    expect(bases([ticker('NEWUSDT', 1, '0.00000000')])).toEqual([]);
  });
});
