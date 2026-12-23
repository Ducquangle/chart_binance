import type { MarketAnalysis } from '../analysis/marketStructure';
import { buildTradePlans, explainNoPlan, type NoPlanReason } from '../analysis/tradePlan';
import { MIN_SAMPLES, type TrackRecordState } from '../hooks/useTrackRecord';
import { formatPercent, formatPrice } from '../utils/format';

/** Số tiền ví dụ để diễn giải lãi/lỗ trung bình cho dễ hiểu. */
const EXAMPLE_RISK = 100;

const NO_PLAN: Record<NoPlanReason, string> = {
  'insufficient-data': 'Chưa đủ đỉnh và đáy để xác định mốc vào.',
  'structure-broken': 'Giá vừa phá vỡ cấu trúc nên các mốc cũ không còn đáng dựa vào.',
  'missing-level': 'Chưa có mốc hỗ trợ hoặc kháng cự phù hợp để đặt giá vào.',
  'poor-reward': 'Lãi dự kiến nhỏ hơn rủi ro sau khi trừ phí.',
};

interface TradePlanCardProps {
  analysis: MarketAnalysis;
  record: TrackRecordState;
  pricePrecision: number;
}

function History({ record }: { record: TrackRecordState }) {
  if (record === 'loading') return <p className="text-xs text-muted">Đang thử lại trên quá khứ…</p>;
  if (record === 'unavailable' || record.trades < MIN_SAMPLES) {
    return <p className="text-xs text-muted">Cặp và khung này có quá ít lệnh trong quá khứ để đánh giá.</p>;
  }
  const { trades, tradeWins, tradeTotalR } = record;
  const average = Math.round((tradeTotalR / trades) * EXAMPLE_RISK);
  return (
    <p className="text-xs text-muted">
      Quá khứ cặp này: {trades} lệnh khớp, {Math.round((tradeWins / trades) * 100)}% có lãi. Nếu mỗi lệnh chịu rủi ro{' '}
      {EXAMPLE_RISK} USDT thì trung bình{' '}
      <span className={`font-semibold ${average < 0 ? 'text-down' : 'text-ink'}`}>
        {average < 0 ? `lỗ ${-average}` : `lãi ${average}`} USDT mỗi lệnh
      </span>{' '}
      sau phí.
    </p>
  );
}

export function TradePlanCard({ analysis, record, pricePrecision }: TradePlanCardProps) {
  const plans = buildTradePlans(analysis);
  const row = (label: string, value: number, reference: number, color = '') => (
    <div className="flex items-baseline justify-between gap-3">
      <dt>{label}</dt>
      <dd className="tabular-nums">
        <span className={`font-semibold ${color}`}>{formatPrice(value, pricePrecision)}</span>{' '}
        <span className="text-xs text-muted">{formatPercent(value / reference - 1)}</span>
      </dd>
    </div>
  );

  return (
    <div className="space-y-2">
      {plans.length === 0 && (
        <p className="text-sm">
          Chưa có điểm vào đáng cân nhắc. <span className="text-muted">{NO_PLAN[explainNoPlan(analysis)]}</span>
        </p>
      )}
      {plans.map((plan) => {
        const buy = plan.side === 'buy';
        return (
          <dl key={plan.side} className="rounded border border-line bg-canvas px-3 py-2 text-sm">
            <p className={`mb-1 font-semibold ${buy ? 'text-up' : 'text-down'}`}>
              {buy ? 'Chờ mua ở hỗ trợ' : 'Chờ bán ở kháng cự'}
            </p>
            {row('Giá vào', plan.entry, analysis.price)}
            {row('Cắt lỗ', plan.stop, plan.entry, 'text-down')}
            {row('Chốt lời', plan.target, plan.entry, 'text-up')}
            <div className="flex justify-between gap-3">
              <dt>Lãi / rủi ro sau phí</dt>
              <dd className="font-semibold tabular-nums">{plan.rewardRisk.toFixed(1)}</dd>
            </div>
          </dl>
        );
      })}
      <History record={record} />
      <p className="rounded border border-accent/40 bg-accent/10 px-2 py-1.5 text-xs text-accent">
        Thử trên 8 coin lớn, quy tắc này lỗ trung bình sau phí. Chỉ dùng để tham khảo mốc giá, đừng vào lệnh chỉ vì ô
        này.
      </p>
    </div>
  );
}
