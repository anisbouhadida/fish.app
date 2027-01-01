import { compareBudget } from './budget-comparison';

const lines = [
  { id: 'food', category: 'Groceries', planned: 30000, actual: 33000 },
  { id: 'bus', category: 'Travel', planned: 5000, actual: null },
];

it('uses singular coverage for one expense and counts a reported zero', () => {
  expect(compareBudget([lines[1]]).coverage).toBe('1 category left to enter');
  expect(compareBudget([{ ...lines[1], actual: 0 }]).coverage).toBe('1 category entered');
});

it('compares only reported rows, preserving gaps and overages', () => {
  const result = compareBudget(lines);
  expect(result).toMatchObject({
    status: 'Partial',
    reported: 1,
    planned: 30000,
    actual: 33000,
    variance: 3000,
  });
  expect(result.rows.map((row) => row.variance)).toEqual([3000, null]);
  expect(result.over.map((row) => row.id)).toEqual(['food']);
});

it('includes zero and keeps individual overages when the total is under plan', () => {
  const result = compareBudget([lines[0], { ...lines[1], actual: 0 }]);
  expect(result).toMatchObject({
    status: 'Complete',
    reported: 2,
    planned: 35000,
    actual: 33000,
    variance: -2000,
  });
  expect(result.rows[1].variance).toBe(-5000);
  expect(result.over).toHaveLength(1);
});

it('shows no variance without reports and handles exact and unsafe totals', () => {
  expect(compareBudget([lines[1]])).toMatchObject({
    status: 'No reports',
    variance: null,
    actual: null,
  });
  expect(compareBudget([]).variance).toBeNull();
  expect(compareBudget([{ ...lines[0], actual: 30000 }]).variance).toBe(0);
  expect(() =>
    compareBudget([lines[0], { ...lines[1], actual: Number.MAX_SAFE_INTEGER }]),
  ).toThrow();
});
