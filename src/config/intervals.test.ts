import { expect, it } from 'vitest';
import { advanceTime } from './intervals';

const utc = (year: number, month: number, day = 1) => Date.UTC(year, month - 1, day) / 1000;

it('advanceTime đi theo lịch với khung tháng, theo số giây cố định với khung khác', () => {
  expect(advanceTime(utc(2025, 12), '1M', 2)).toBe(utc(2026, 2));
  expect(advanceTime(utc(2025, 1, 6), '1w', 1)).toBe(utc(2025, 1, 13));
  expect(advanceTime(utc(2025, 1), '1h', 24)).toBe(utc(2025, 1, 2));
});
