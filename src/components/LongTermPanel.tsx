import { useMemo } from 'react';
import {
  AVERAGE_WEEKS,
  MIN_FORECAST_WEEKS,
  holdingStats,
  lumpReturn,
  measureTrendRule,
  regularReturn,
  type AveragePoint,
  type ForecastPoint,
  type Growth,
  type HoldingStats,
} from '../analysis/longTerm';
import type { MarketAnalysis } from '../analysis/marketStructure';
import type { ConePoint } from '../analysis/volatilityCone';
import { INTERVAL_SPECS } from '../config/intervals';
import type { Candle, Interval } from '../types/market';
import { formatPercent, formatPrice } from '../utils/format';
import { Block, Disclaimer, LevelsBlock, PriceBlock, RangeBlock } from './panelParts';

const HOLDING_PERIODS = [
  { weeks: 52, label: '1 năm' },
  { weeks: 104, label: '2 năm' },
  { weeks: 208, label: '4 năm' },
];
/** Hai coin được đo riêng trong research/long-term.ts; cảnh báo chung cho altcoin không áp dụng cho chúng. */
const MAJOR_PAIR = /^(BTC|ETH)(USD|EUR|TRY|BRL)/;

const wholePercent = (ratio: number) => `${ratio > 0 ? '+' : ''}${Math.round(ratio * 100)}%`;

interface LongTermPanelProps {
  symbol: string;
  analysis: MarketAnalysis;
  cone: ConePoint[] | null;
  candles: Candle[];
  /** null khi chưa tải xong. */
  weeks: Candle[] | null;
  average: AveragePoint[];
  /** null khi lịch sử quá ngắn. */
  forecast: ForecastPoint[] | null;
  interval: Interval;
  pricePrecision: number;
}

function ForecastBlock({ forecast, price, interval, pricePrecision }: {
  forecast: ForecastPoint[] | null;
  price: number;
  interval: Interval;
  pricePrecision: number;
}) {
  const target = forecast?.at(-1)?.price;
  return (
    <Block title={`Dự đoán dài hạn: giá sau ${INTERVAL_SPECS[interval].horizon}`}>
      {target === undefined ? (
        <p className="text-sm text-muted">Cặp này cần hơn {MIN_FORECAST_WEEKS} tuần giao dịch mới vẽ được đường dự đoán.</p>
      ) : (
        <>
          <p className="flex items-baseline gap-2 text-lg font-semibold tabular-nums text-forecast">
            <span aria-hidden="true" className="w-5 self-center border-t-3 border-dashed border-forecast" />
            {formatPrice(target, pricePrecision)}
            <span className="text-sm font-normal text-muted">{formatPercent(target / price - 1)}</span>
          </p>
          <p className="text-sm text-muted">Đi tiếp với một nửa tốc độ tăng/giảm trung bình từ khi lên Binance.</p>
          <p className="mt-2 rounded border border-accent/40 bg-accent/10 px-2 py-1.5 text-xs text-accent">
            Thử trên hơn 500 coin, đường này không chính xác hơn việc đoán giá đứng yên. Đừng mua hay bán chỉ vì nó; vùng
            giá màu xanh đáng tin hơn.
          </p>
        </>
      )}
    </Block>
  );
}

function PeakBlock({ weeks, price, pricePrecision }: { weeks: Candle[]; price: number; pricePrecision: number }) {
  const peak = weeks.reduce((best, candle) => (candle.high > best.high ? candle : best));
  const top = Math.max(peak.high, price);
  const peakMonth = new Date(peak.time * 1000).toLocaleDateString('vi-VN', {
    month: 'numeric',
    year: 'numeric',
    timeZone: 'UTC',
  });
  return (
    <Block title="So với đỉnh cao nhất trên Binance">
      <p className="text-lg font-semibold tabular-nums">{price >= top ? 'Đang ở đỉnh' : formatPercent(price / top - 1)}</p>
      <p className="text-sm text-muted">
        Đỉnh {formatPrice(top, pricePrecision)} (tuần của tháng {peakMonth}).
        {price < top && ` Giá phải tăng ${wholePercent(top / price - 1)} mới về lại đỉnh.`}
      </p>
    </Block>
  );
}

function TrendBlock({ weeks, average, price, pricePrecision }: {
  weeks: Candle[];
  average: AveragePoint[];
  price: number;
  pricePrecision: number;
}) {
  const closed = useMemo(() => weeks.filter((candle) => candle.closed).map((candle) => candle.close), [weeks]);
  const record = useMemo(() => measureTrendRule(closed), [closed]);
  const title = 'Xu hướng dài hạn';
  const latest = average.at(-1);
  if (!latest) {
    return (
      <Block title={title}>
        <p className="text-sm text-muted">Cặp này chưa đủ {AVERAGE_WEEKS} tuần giao dịch để tính.</p>
      </Block>
    );
  }

  const above = closed[closed.length - 1] > latest.value;
  const crossing = price > latest.value !== above;
  const growthRow = (label: string, { multiple, drawdown }: Growth) => (
    <tr>
      <th className="py-0.5 text-left font-normal">{label}</th>
      <td className="text-right font-semibold">×{multiple.toFixed(multiple < 10 ? 2 : 1)}</td>
      <td className="text-right text-down">−{Math.round(drawdown * 100)}%</td>
    </tr>
  );
  return (
    <Block title={title}>
      <p className={`text-lg font-semibold ${above ? 'text-up' : 'text-down'}`}>
        {above ? '▲ Trên' : '▼ Dưới'} trung bình {AVERAGE_WEEKS} tuần
      </p>
      <p className="text-sm text-muted">
        Mốc {formatPrice(latest.value, pricePrecision)} (khoảng 200 ngày), tính theo tuần đóng cửa gần nhất.
      </p>
      {crossing && (
        <p className="mt-2 rounded border border-accent/40 bg-accent/10 px-2 py-1.5 text-sm text-accent">
          Giá đang {above ? 'xuống dưới' : 'vượt lên trên'} mốc này, nhưng tuần chưa đóng cửa nên chưa tính.
        </p>
      )}
      <p className="mt-2 text-sm">
        Quy tắc tham khảo: giữ khi tuần đóng cửa trên mốc, bán ra đứng ngoài khi đóng dưới. Hiện tại quy tắc{' '}
        <span className="font-semibold">{above ? 'đang giữ' : 'đang đứng ngoài'}</span>.
      </p>
      {record ? (
        <>
          <table className="mt-2 w-full text-sm tabular-nums">
            <thead className="text-xs text-muted">
              <tr>
                <th className="text-left font-normal">{Math.floor(record.weeks / 52)} năm qua, sau phí</th>
                <th className="text-right font-normal">Vốn thành</th>
                <th className="text-right font-normal">Sụt sâu nhất</th>
              </tr>
            </thead>
            <tbody>
              {growthRow('Theo quy tắc', record.rule)}
              {growthRow('Mua rồi giữ nguyên', record.hold)}
            </tbody>
          </table>
          <p className="mt-1 text-xs text-muted">
            Thử trên hơn 400 coin, quy tắc thường giúp vốn sụt ít hơn, nhưng không bảo đảm có lãi và có lúc kém hơn giữ
            nguyên.
          </p>
        </>
      ) : (
        <p className="mt-1 text-xs text-muted">Lịch sử cặp này quá ngắn để thử lại quy tắc.</p>
      )}
    </Block>
  );
}

function HoldingBlock({ weeks }: { weeks: Candle[] }) {
  const rows = useMemo(() => {
    const closes = weeks.filter((candle) => candle.closed).map((candle) => candle.close);
    return HOLDING_PERIODS.map((period) => ({
      ...period,
      lump: holdingStats(closes, period.weeks, lumpReturn),
      regular: holdingStats(closes, period.weeks, regularReturn),
    }));
  }, [weeks]);
  const cell = (stats: HoldingStats | null) =>
    stats ? (
      <td className="py-1 text-right">
        <span className={`font-semibold ${stats.winRate >= 0.5 ? 'text-up' : 'text-down'}`}>
          {Math.round(stats.winRate * 100)}% có lãi
        </span>
        <span className="block text-xs text-muted">mức giữa {wholePercent(stats.median)}</span>
        <span className="block text-xs text-muted">tệ nhất {wholePercent(stats.worst)}</span>
      </td>
    ) : (
      <td className="py-1 text-right text-xs text-muted">chưa đủ dữ liệu</td>
    );

  return (
    <Block title="Nếu trước đây mua rồi giữ cặp này">
      <table className="w-full text-sm tabular-nums">
        <thead className="text-xs text-muted">
          <tr>
            <th className="text-left font-normal">Giữ</th>
            <th className="text-right font-normal">Mua một lần</th>
            <th className="text-right font-normal">Mua đều mỗi tuần</th>
          </tr>
        </thead>
        <tbody>
          {rows.map(({ label, lump, regular }) => (
            <tr key={label} className="border-t border-line align-top">
              <th className="py-1 text-left font-normal whitespace-nowrap">{label}</th>
              {cell(lump)}
              {cell(regular)}
            </tr>
          ))}
        </tbody>
      </table>
      <p className="mt-1 text-xs text-muted">
        Thử bắt đầu ở mọi tuần trong quá khứ, đã trừ phí. Các lần thử chồng lên nhau và chỉ trải qua vài chu kỳ, nên đừng
        coi là xác suất cho tương lai.
      </p>
    </Block>
  );
}

function RiskNote({ symbol }: { symbol: string }) {
  return (
    <Block title="Rủi ro khi giữ dài hạn">
      <p className="rounded border border-accent/40 bg-accent/10 px-2 py-1.5 text-sm text-accent">
        {MAJOR_PAIR.test(symbol)
          ? 'BTC và ETH từng mất hơn 75% giá trị rồi mới hồi phục. Chỉ dùng số tiền bạn không cần đến trong nhiều năm.'
          : 'Phần lớn coin ngoài BTC và ETH không hồi phục: trong 566 coin từng có trên Binance, giữ 1 năm chỉ 28% số lần có lãi, mức giữa là lỗ 44%. Coin đang nằm trong top hôm nay là coin còn sống sót, nên quá khứ của nó trông đẹp hơn thực tế.'}
      </p>
    </Block>
  );
}

export function LongTermPanel(props: LongTermPanelProps) {
  const { symbol, analysis, cone, candles, weeks, average, forecast, interval, pricePrecision } = props;
  const { price } = analysis;
  return (
    <div>
      <PriceBlock candles={candles} pricePrecision={pricePrecision} />
      {weeks ? (
        <>
          <ForecastBlock forecast={forecast} price={price} interval={interval} pricePrecision={pricePrecision} />
          <TrendBlock weeks={weeks} average={average} price={price} pricePrecision={pricePrecision} />
          <HoldingBlock weeks={weeks} />
          <RiskNote symbol={symbol} />
          <PeakBlock weeks={weeks} price={price} pricePrecision={pricePrecision} />
        </>
      ) : (
        <Block title="Phân tích dài hạn">
          <p className="animate-pulse text-sm text-muted">Đang tải toàn bộ lịch sử nến tuần…</p>
        </Block>
      )}
      <LevelsBlock analysis={analysis} pricePrecision={pricePrecision} />
      <RangeBlock cone={cone} interval={interval} pricePrecision={pricePrecision} />
      <Disclaimer />
    </div>
  );
}
