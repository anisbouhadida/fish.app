import { emergencyFund, type ReservePortion } from './emergency-fund';

const shared: ReservePortion = {
  holding_id: 'bank',
  currency: 'EUR',
  category: 'bank',
  balance: 400000,
  reserved: 250000,
  closed_on: null,
};

it('uses the designated portion of a shared account and defaults to six months', () => {
  const other = { ...shared, currency: 'DZD' as const, holding_id: 'other' };
  expect(emergencyFund('EUR', 100000, [shared, other])).toMatchObject({
    target: 600000,
    reserve: 250000,
    monthsCovered: 2.5,
    gap: 350000,
    stale: [],
  });
  expect(emergencyFund('EUR', 100000, [shared], 2)).toMatchObject({ target: 200000, gap: 0 });
});

it('excludes unsupported designations completely until corrected', () => {
  const cash = {
    ...shared,
    holding_id: 'wallet',
    category: 'cash' as const,
    balance: 30000,
    reserved: 20000,
  };
  for (const row of [
    { ...shared, balance: 240000 },
    { ...shared, closed_on: '2026-01-20' },
    { ...shared, balance: null },
    { ...shared, category: 'gold' as const },
  ]) {
    expect(emergencyFund('EUR', 100000, [row, cash])).toMatchObject({
      reserve: 20000,
      monthsCovered: 0.2,
      gap: 580000,
      stale: ['bank'],
    });
  }
});

it('explains absent and zero baselines without showing misleading coverage', () => {
  for (const baseline of [null, 0]) {
    const result = emergencyFund('EUR', baseline, [shared]);
    expect(result).toMatchObject({ reserve: 250000, monthsCovered: null, target: null, gap: null });
    expect(result.reason).toBeTruthy();
  }
});

it('rejects duplicates, invalid targets and unsafe totals', () => {
  expect(() => emergencyFund('EUR', 100, [shared, shared])).toThrow();
  for (const target of [0, -1, 1.5, 2147483648]) {
    expect(() => emergencyFund('EUR', 100, [], target)).toThrow();
  }
  expect(() => emergencyFund('EUR', Number.MAX_SAFE_INTEGER, [], 2)).toThrow();
  const max = { ...shared, reserved: Number.MAX_SAFE_INTEGER, balance: Number.MAX_SAFE_INTEGER };
  expect(() => emergencyFund('EUR', 100, [max, { ...shared, holding_id: 'second' }])).toThrow();
});
