import { expenseBaseline, type ExpenseMonth } from './expense-baseline';

const rent = {
  category_id: 'a',
  category: 'Rent',
  kind: 'essentials',
  planned: 80000,
  actual: null,
};
const food = { ...rent, category_id: 'b', category: 'Food', planned: 20000 };
const plan: ExpenseMonth = {
  month: '2026-05-01',
  currency: 'EUR',
  lines: [rent, food, { ...rent, category_id: 'c', kind: 'savings' }],
};
const actual = (month: string, amount: number | null): ExpenseMonth => ({
  ...plan,
  month,
  lines: [
    { ...rent, category: 'Old rent', actual: amount },
    { ...food, actual: 0 },
  ],
});
const selected = ['a', 'b'];
const first = actual('2026-01-01', 80000);
const second = actual('2026-02-01', 100001);
const third = actual('2026-03-01', 90002);

it('uses selected planned expenses without requiring actuals', () => {
  expect(expenseBaseline(plan, selected, 'plan', []).amount).toBe(100000);
  for (const ids of [[], ['a', 'a'], ['a', 'missing'], ['c']]) {
    expect(expenseBaseline(plan, ids, 'plan', []).amount).toBeNull();
  }
});
it('takes the median of complete earlier monthly totals across copied and renamed categories', () => {
  const result = expenseBaseline(plan, selected, 'median', [
    third,
    first,
    second,
    actual('2026-04-01', null),
    { ...actual('2025-12-01', 100), currency: 'DZD' },
    { ...actual('2025-11-01', 500), lines: [{ ...rent, actual: 500 }] },
    actual(plan.month, 300),
    actual('2026-06-01', 500),
  ]);
  expect(result.amount).toBe(90002);
  expect(result.included[0]).toMatchObject({
    items: [
      { category: 'Old rent', amount: 90002 },
      { category: 'Food', amount: 0 },
    ],
  });
  expect(result.excluded[0]).toMatchObject({ missing: ['Old rent'] });
  expect(result.excluded[2]).toMatchObject({ missing: ['Food'] });
  expect(result.included.map((row) => row.amount).sort((a, b) => a - b)).toEqual([
    80000, 90002, 100001,
  ]);
  expect(result.excluded.map((row) => row.reason)).toEqual([
    'Missing actual',
    'Different currency',
    'Missing expense',
  ]);
});
it('rounds a half minor unit up without precision loss and keeps zero distinct from missing', () => {
  const median = (rows: ExpenseMonth[]) => expenseBaseline(plan, selected, 'median', rows).amount;
  expect(median([first, second])).toBe(90001);
  expect(
    median([
      actual(first.month, Number.MAX_SAFE_INTEGER - 2),
      actual(second.month, Number.MAX_SAFE_INTEGER),
    ]),
  ).toBe(Number.MAX_SAFE_INTEGER - 1);
  expect(median([actual(first.month, 0)])).toBe(0);
  expect(median([actual(first.month, null)])).toBeNull();
  expect(
    expenseBaseline({ ...plan, lines: [rent] }, selected, 'median', [first]).amount,
  ).toBeNull();
});
it('uses the median of sums rather than summing category medians', () => {
  const rows = [first, second, third].map(({ month }, i) => ({
    ...plan,
    month,
    lines: [
      { ...rent, actual: [0, 100, 0][i] },
      { ...food, actual: [0, 0, 100][i] },
    ],
  }));
  expect(expenseBaseline(plan, selected, 'median', rows).amount).toBe(100);
});
