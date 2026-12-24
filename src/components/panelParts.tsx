import type { ReactNode } from 'react';
import type { MarketAnalysis } from '../analysis/marketStructure';
import type { ConePoint, PriceRange } from '../analysis/volatilityCone';
import { INTERVAL_SPECS } from '../config/intervals';
import type { Candle, Interval } from '../types/market';
import { formatPercent, formatPrice } from '../utils/format';

export function Block({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="border-b border-line px-4 py-3">
      <h2 className="mb-1 text-xs text-muted">{title}</h2>
      {children}
    </section>
  );
}

export function PriceBlock({ candles, pricePrecision }: { candles: Candle[]; pricePrecision: number }) {
  const price = candles[candles.length - 1].close;
  const change = price / (candles.at(-2)?.close ?? price) - 1;
  return (
    <Block title="Giá hiện tại">
      <p className="text-2xl font-semibold tabular-nums">{formatPrice(price, pricePrecision)}</p>
      <p className={`text-sm tabular-nums ${change >= 0 ? 'text-up' : 'text-down'}`}>
        {formatPercent(change)} <span className="text-muted">so với nến trước</span>
      </p>
    </Block>
  );
}

export function LevelsBlock({ analysis, pricePrecision }: { analysis: MarketAnalysis; pricePrecision: number }) {
  const { price, resistance, support, swings } = analysis;
  const emptyLevel = (kind: 'high' | 'low', text: string) =>
    swings.some((swing) => swing.kind === kind) ? text : 'Chưa xác nhận được mốc nào';

  const levelRow = (label: string, level: number | null, color: string, empty: string) => (
    <div className="flex items-baseline justify-between gap-3 py-0.5 text-sm">
      <span>{label}</span>
      {level === null ? (
        <span className="text-right text-xs text-muted">{empty}</span>
      ) : (
        <span className="tabular-nums">
          <span className={`font-semibold ${color}`}>{formatPrice(level, pricePrecision)}</span>{' '}
          <span className="text-xs text-muted">{formatPercent(level / price - 1)}</span>
        </span>
      )}
    </div>
  );

  return (
    <Block title="Mốc giá gần nhất">
      {levelRow('Kháng cự', resistance, 'text-down', emptyLevel('high', 'Giá trên mọi đỉnh đã ghi nhận'))}
      {levelRow('Hỗ trợ', support, 'text-up', emptyLevel('low', 'Giá dưới mọi đáy đã ghi nhận'))}
    </Block>
  );
}

interface RangeBlockProps {
  cone: ConePoint[] | null;
  interval: Interval;
  pricePrecision: number;
}

export function RangeBlock({ cone, interval, pricePrecision }: RangeBlockProps) {
  const finalRange = cone?.at(-1);
  const rangeRow = (label: string, swatch: string, range: PriceRange) => (
    <div className="flex items-baseline justify-between gap-3 py-0.5 text-sm">
      <span className="flex items-center gap-2">
        <span className={`size-3 rounded-sm ${swatch}`} />
        {label}
      </span>
      <span className="text-right font-semibold tabular-nums">
        {formatPrice(range.lower, pricePrecision)} – {formatPrice(range.upper, pricePrecision)}
      </span>
    </div>
  );

  return (
    <Block title={`Vùng giá dự kiến sau ${INTERVAL_SPECS[interval].horizon}`}>
      {finalRange ? (
        <>
          {rangeRow('50%', 'bg-cone/60', finalRange.p50)}
          {rangeRow('80%', 'bg-cone/25', finalRange.p80)}
          <p className="mt-1 text-xs text-muted">Tính từ độ biến động gần đây, không đoán hướng tăng hay giảm.</p>
        </>
      ) : (
        <p className="text-sm text-muted">Chưa đủ dữ liệu để ước tính.</p>
      )}
    </Block>
  );
}

export function Disclaimer() {
  return (
    <p className="px-4 py-3 text-xs leading-relaxed text-muted">
      Miễn trừ trách nhiệm: kết quả do thuật toán tự động tạo ra, chỉ mang tính tham khảo kỹ thuật và không phải lời
      khuyên đầu tư.
    </p>
  );
}
