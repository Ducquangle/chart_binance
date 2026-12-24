import type { Interval } from '../types/market';
import { INTERVALS } from './intervals';

/** 'short': giao dịch ngắn hạn, cả hai chiều. 'long': mua rồi giữ trên Spot, không bán khống. */
export type Mode = 'short' | 'long';

interface ModeSpec {
  label: string;
  intervals: Interval[];
  defaultInterval: Interval;
}

export const MODE_SPECS: Record<Mode, ModeSpec> = {
  short: { label: 'Ngắn hạn', intervals: INTERVALS, defaultInterval: '1h' },
  long: { label: 'Spot dài hạn', intervals: ['1d', '1w', '1M'], defaultInterval: '1w' },
};

export const MODES = Object.keys(MODE_SPECS) as Mode[];
