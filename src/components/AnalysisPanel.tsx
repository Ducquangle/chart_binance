import type { MarketAnalysis, Projection, Trend } from '../analysis/marketStructure';
import type { ConePoint } from '../analysis/volatilityCone';
import { INTERVAL_SPECS } from '../config/intervals';
import { MIN_SAMPLES, type TrackRecordState } from '../hooks/useTrackRecord';
import type { Candle, Interval } from '../types/market';
import { formatPercent, formatPrice } from '../utils/format';
import { Block, Disclaimer, LevelsBlock, PriceBlock, RangeBlock } from './panelParts';
import { TradePlanCard } from './TradePlanCard';

const TREND: Record<Trend, { label: string; structure: string; color: string }> = {
  up: { label: '▲ Tăng', structure: 'Đỉnh cao dần, đáy cao dần (HH – HL)', color: 'text-up' },
  down: { label: '▼ Giảm', structure: 'Đỉnh thấp dần, đáy thấp dần (LH – LL)', color: 'text-down' },
  sideways: { label: '◆ Sideway', structure: 'Đỉnh và đáy chưa cùng hướng', color: 'text-accent' },
};

const FORECAST: Record<Trend, string> = {
  up: '▲ Nghiêng về tăng',
  down: '▼ Nghiêng về giảm',
  sideways: '◆ Chưa rõ hướng, chờ giá phá vỡ',
};

const BASIS: Record<Projection['basis'], string> = {
  level: 'theo mốc cản trước đó',
  slope: 'theo độ dốc trung bình',
  range: 'theo biên độ vùng giá',
};

interface AnalysisPanelProps {
  analysis: MarketAnalysis;
  cone: ConePoint[] | null;
  trackRecord: TrackRecordState;
  candles: Candle[];
  interval: Interval;
  pricePrecision: number;
}

function TrackRecordBlock({ record }: { record: TrackRecordState }) {
  if (record === 'loading') return <p className="text-sm text-muted">Đang đo trên dữ liệu quá khứ…</p>;
  if (record === 'unavailable') {
    return <p className="text-sm text-muted">
        Cặp và khung này có quá ít dữ liệu quá khứ để đo đáng tin (cần ít nhất {MIN_SAMPLES} lần thử).
      </p>;
  }
  const row = (label: string, hits: number, total: number) => (
    <div className="flex items-baseline justify-between gap-3 py-0.5 text-sm">
      <span>{label}</span>
      <span className="tabular-nums">
        <span className="font-semibold">{total > 0 ? `${Math.round((hits / total) * 100)}%` : '–'}</span>{' '}
        <span className="text-xs text-muted">
          ({hits}/{total})
        </span>
      </span>
    </div>
  );
  return (
    <>
      {row('Giá nằm trong nón 80%', record.inside80, record.samples)}
      {row('Giá nằm trong nón 50%', record.inside50, record.samples)}
      <p className="mt-1 text-xs text-muted">
        Nón tốt khi tỷ lệ gần đúng 80% và 50%.
      </p>
    </>
  );
}

/** Đặt ngay dưới dự đoán để người xem biết nên tin tới đâu. */
function DirectionRecord({ record }: { record: TrackRecordState }) {
  if (record === 'loading') return null;
  if (record === 'unavailable' || record.directionCalls === 0) {
    return <p className="mt-2 text-xs text-muted">Quá ít dữ liệu để đo dự đoán hướng đúng bao nhiêu lần.</p>;
  }
  const { directionHits: hits, directionCalls: calls } = record;
  return (
    <p className="mt-2 text-xs text-muted">
      Trước đây trên cặp này, dự đoán đúng hướng{' '}
      <span className="font-semibold text-ink">
        {hits}/{calls} lần ({Math.round((hits / calls) * 100)}%)
      </span>
      . Quanh 50% là ngang tung đồng xu.
    </p>
  );
}

export function AnalysisPanel({
  analysis,
  cone,
  trackRecord,
  candles,
  interval,
  pricePrecision,
}: AnalysisPanelProps) {
  const { price, trend, projections, swings, structureBroken, insufficientData } = analysis;
  const recentSwings = swings.filter((swing) => swing.label).slice(-6);
  const money = (value: number) => formatPrice(value, pricePrecision);

  return (
    <div>
      <PriceBlock candles={candles} pricePrecision={pricePrecision} />

      <Block title="Xu hướng hiện tại">
        <p className={`text-lg font-semibold ${TREND[trend].color}`}>{TREND[trend].label}</p>
        <p className="text-sm text-muted">
          {insufficientData ? 'Chưa đủ 2 đỉnh và 2 đáy để kết luận' : TREND[trend].structure}
        </p>
        {structureBroken && (
          <p className="mt-2 rounded border border-accent/40 bg-accent/10 px-2 py-1.5 text-sm text-accent">
            Giá đã đóng cửa {trend === 'up' ? 'dưới đáy' : 'trên đỉnh'} gần nhất. Cấu trúc{' '}
            {trend === 'up' ? 'tăng' : 'giảm'} có thể đã bị phá vỡ.
          </p>
        )}
      </Block>

      <Block title={`Dự đoán hướng đi trong ${INTERVAL_SPECS[interval].horizon} tới`}>
        <p className={`text-lg font-semibold ${TREND[trend].color}`}>{FORECAST[trend]}</p>
        <ul className="mt-1 space-y-1">
          {projections.map((projection) => {
            const bullish = projection.direction === 'bullish';
            const name = trend === 'sideways' ? (bullish ? 'Nếu phá lên' : 'Nếu phá xuống') : 'Mục tiêu';
            return (
              <li key={projection.direction} className="text-sm">
                <div className="flex items-baseline justify-between gap-3">
                  <span>{name}</span>
                  <span className="tabular-nums">
                    <span className={`font-semibold ${bullish ? 'text-up' : 'text-down'}`}>
                      {money(projection.target)}
                    </span>{' '}
                    <span className="text-xs text-muted">{formatPercent(projection.target / price - 1)}</span>
                  </span>
                </div>
                <p className="text-xs text-muted">Ước tính {BASIS[projection.basis]}</p>
              </li>
            );
          })}
        </ul>
        <DirectionRecord record={trackRecord} />
      </Block>

      <Block title="Gợi ý giá vào lệnh (tham khảo)">
        <TradePlanCard analysis={analysis} record={trackRecord} pricePrecision={pricePrecision} />
      </Block>

      <LevelsBlock analysis={analysis} pricePrecision={pricePrecision} />

      <RangeBlock cone={cone} interval={interval} pricePrecision={pricePrecision} />

      <Block title="Độ chính xác của vùng giá trên cặp này">
        <TrackRecordBlock record={trackRecord} />
      </Block>

      {recentSwings.length > 0 && (
        <Block title="Đỉnh/đáy gần đây (cũ → mới)">
          <ol className="grid grid-cols-2 gap-x-4 text-sm tabular-nums">
            {recentSwings.map((swing) => (
              <li key={`${swing.kind}-${swing.time}`} className="flex justify-between py-0.5">
                <span className={swing.label === 'HH' || swing.label === 'HL' ? 'text-up' : 'text-down'}>
                  {swing.label}
                </span>
                {money(swing.price)}
              </li>
            ))}
          </ol>
        </Block>
      )}

      <Disclaimer />
    </div>
  );
}
