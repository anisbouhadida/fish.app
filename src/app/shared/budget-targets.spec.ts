import { budgetTargets } from './budget-targets';

describe('budget targets', () => {
  it('allocates the worked example and distributes leftover cents deterministically', () => {
    expect(budgetTargets(200000, [50, 30, 20])).toEqual([100000, 60000, 40000]);
    expect(budgetTargets(7, [50, 30, 20])).toEqual([4, 2, 1]);
    expect(budgetTargets(1, [50, 50, 0])).toEqual([1, 0, 0]);
    expect(budgetTargets(Number.MAX_SAFE_INTEGER, [50, 30, 20])!.reduce((a, b) => a + b, 0)).toBe(
      Number.MAX_SAFE_INTEGER,
    );
  });
  it('allows disabled targets and rejects invalid splits', () => {
    expect(budgetTargets(100, null)).toBeNull();
    expect(budgetTargets(null, [50, 30, 20])).toBeNull();
    expect(budgetTargets(-1, [50, 30, 20])).toBeNull();
    expect(() => budgetTargets(100, [50, 30, 19])).toThrow();
    expect(() => budgetTargets(100, [55.5, 30, 14.5])).toThrow();
  });
});
