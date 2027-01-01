import { describe, expect, it } from 'vitest';
import { formatAmount, parseAmount, planProgress, sumAmounts } from './money';

describe('minor units', () => {
  it('preserves blank, zero and exact decimals', () => {
    expect(parseAmount(' ')).toBeNull();
    expect(parseAmount('0')).toBe(0);
    expect(parseAmount('0,01')).toBe(1);
    expect(parseAmount('1234.56')).toBe(123456);
    for (const amount of [0, 1, 123456, Number.MAX_SAFE_INTEGER]) {
      expect(parseAmount(formatAmount(amount))).toBe(amount);
    }
  });

  it('rejects invalid or unsafe values', () => {
    for (const input of ['1.005', '-1', '1e3', 'NaN', '90071992547409.92']) {
      expect(() => parseAmount(input)).toThrow();
    }
    expect(() => formatAmount(1.01)).toThrow();
    expect(() =>
      sumAmounts([
        { currency: 'EUR', amount: Number.MAX_SAFE_INTEGER },
        { currency: 'EUR', amount: 1 },
      ]),
    ).toThrow();
    expect(() =>
      sumAmounts([
        { currency: 'EUR', amount: 1 },
        { currency: 'DZD', amount: 1 },
      ]),
    ).toThrow();
  });
});

it('shows progress only for reported non-negative amounts and a positive target', () => {
  expect(planProgress(null, 50000)).toBeNull();
  expect(planProgress(-100, 50000)).toBeNull();
  expect(planProgress(100, null)).toBeNull();
  expect(planProgress(100, 0)).toBeNull();
  expect(planProgress(0, 50000)).toEqual({ value: 0, max: 50000, label: '0%' });
});

it('caps only the progress bar and reserves 100% for an exact match', () => {
  expect(planProgress(1, 50000)?.label).toBe('<1%');
  expect(planProgress(49999, 50000)?.label).toBe('<100%');
  expect(planProgress(50000, 50000)?.label).toBe('100%');
  expect(planProgress(50001, 50000)?.label).toBe('>100%');
  expect(planProgress(60000, 50000)).toEqual({ value: 50000, max: 50000, label: '120%' });
  expect(planProgress(150000, 10000, 'fr-FR')?.label).toBe('1\u202f500%');
});
