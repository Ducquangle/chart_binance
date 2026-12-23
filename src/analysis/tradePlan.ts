/**
 * Gợi ý điểm vào lệnh theo mốc hỗ trợ/kháng cự, và phép thử lại gợi ý đó trên quá khứ.
 * Xu hướng tăng: chờ mua ở hỗ trợ. Xu hướng giảm: chờ bán ở kháng cự. Sideway: cả hai đầu vùng giá.
 */
import type { Candle } from '../types/market';
import type { MarketAnalysis } from './marketStructure';

/** Khoảng cách từ giá vào tới cắt lỗ. Đặt sát hơn thì phí chiếm phần quá lớn của mỗi lệnh. */
export const STOP_BUFFER_ATR = 2;
/** Sau phí, lãi tiềm năng phải ít nhất bằng ngần này lần rủi ro thì mới gợi ý. */
export const MIN_REWARD_RISK = 1;
/** Phí giao dịch Binance Spot mức thường, mỗi chiều. */
export const FEE_RATE = 0.001;

export interface TradePlan {
  side: 'buy' | 'sell';
  entry: number;
  stop: number;
  target: number;
  /** Lãi tiềm năng chia cho rủi ro, đã tính phí hai chiều. */
  rewardRisk: number;
}

function createPlan(side: 'buy' | 'sell', entry: number, target: number, buffer: number): TradePlan {
  const sign = side === 'buy' ? 1 : -1;
  const stop = entry - buffer * sign;
  const reward = (target - entry) * sign - (entry + target) * FEE_RATE;
  const risk = buffer + (entry + stop) * FEE_RATE;
  return { side, entry, stop, target, rewardRisk: reward / risk };
}

export function buildTradePlans(
  { trend, structureBroken, insufficientData, support, resistance, projections, atr }: MarketAnalysis,
  stopBufferAtr = STOP_BUFFER_ATR,
  minRewardRisk = MIN_REWARD_RISK,
): TradePlan[] {
  const buffer = atr * stopBufferAtr;
  if (structureBroken || insufficientData || buffer <= 0) return [];

  const plans: TradePlan[] = [];
  if (trend === 'up' && support !== null) plans.push(createPlan('buy', support, projections[0].target, buffer));
  if (trend === 'down' && resistance !== null) plans.push(createPlan('sell', resistance, projections[0].target, buffer));
  if (trend === 'sideways' && support !== null && resistance !== null) {
    plans.push(createPlan('buy', support, resistance, buffer), createPlan('sell', resistance, support, buffer));
  }
  return plans.filter((plan) => plan.rewardRisk >= minRewardRisk && plan.stop > 0);
}

export type NoPlanReason = 'insufficient-data' | 'structure-broken' | 'missing-level' | 'poor-reward';

/** Vì sao `buildTradePlans` không trả về gợi ý nào. */
export function explainNoPlan(analysis: MarketAnalysis): NoPlanReason {
  if (analysis.insufficientData) return 'insufficient-data';
  if (analysis.structureBroken) return 'structure-broken';
  const { trend, support, resistance } = analysis;
  if ((trend !== 'down' && support === null) || (trend !== 'up' && resistance === null)) return 'missing-level';
  return 'poor-reward';
}

/**
 * Kết quả của lệnh chờ, tính bằng số lần rủi ro (R) sau phí; null nếu không khớp trong `bars` nến.
 * Khớp rồi thì giữ tối đa `bars` nến nữa. Khi một nến chạm cả hai mốc thì tính là dính cắt lỗ,
 * và nến khớp lệnh không được tính chốt lời, vì không biết giá chạm mốc nào trước.
 */
export function simulatePlan(plan: TradePlan, future: Candle[], bars: number): number | null {
  const buy = plan.side === 'buy';
  const filled = future.slice(0, bars).findIndex((c) => (buy ? c.low <= plan.entry : c.high >= plan.entry));
  if (filled < 0) return null;

  const held = future.slice(filled, filled + bars + 1);
  let exit = held[held.length - 1].close;
  for (const [i, candle] of held.entries()) {
    if (buy ? candle.low <= plan.stop : candle.high >= plan.stop) {
      exit = plan.stop;
      break;
    }
    if (i > 0 && (buy ? candle.high >= plan.target : candle.low <= plan.target)) {
      exit = plan.target;
      break;
    }
  }
  const profit = (exit - plan.entry) * (buy ? 1 : -1) - (exit + plan.entry) * FEE_RATE;
  return profit / Math.abs(plan.entry - plan.stop);
}
