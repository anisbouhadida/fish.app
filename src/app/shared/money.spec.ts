import { describe, expect, it } from 'vitest';
import { formatAmount, parseAmount, sumAmounts } from './money';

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
