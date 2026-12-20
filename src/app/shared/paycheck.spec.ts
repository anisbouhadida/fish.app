import { paycheck } from './paycheck';

describe('paycheck', () => {
  it('deducts the tax reserve once and reconciles allocations', () => {
    expect(paycheck(220000, null, 240000, [185000])).toEqual({
      pay: 220000,
      reserve: 20000,
      available: 200000,
      planned: 185000,
      remaining: 15000n,
    });
  });
  it('uses received zero, distinguishes unknown pay, and rounds half up', () => {
    expect(paycheck(500, 0, 6, [2]).remaining).toBe(-3n);
    expect(paycheck(null, null, 5, []).remaining).toBeNull();
    expect(paycheck(1, null, 6, []).remaining).toBe(0n);
    expect(paycheck(100, 90, null, [90]).remaining).toBe(0n);
  });
  it('rejects unsafe totals', () => {
    expect(() => paycheck(1, null, null, [Number.MAX_SAFE_INTEGER, 1])).toThrow();
  });
});
