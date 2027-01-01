import { checkedAmount } from './money';

export const targetGroups = ['needs', 'wants', 'savings'] as const;
export type TargetGroup = (typeof targetGroups)[number];
export type TargetSplit = [number, number, number];

export function budgetTargets(
  available: number | null,
  split: TargetSplit | null,
): number[] | null {
  if (split === null) return null;
  if (
    split.length !== 3 ||
    split.some((n) => !Number.isInteger(n) || n < 0 || n > 100) ||
    split.reduce((a, b) => a + b, 0) !== 100
  ) {
    throw new Error($localize`Targets must be whole percentages totaling 100%.`);
  }
  if (available === null || available < 0) return null;
  const shares = split.map((percent, index) => {
    const raw = BigInt(checkedAmount(available)) * BigInt(percent);
    return { index, amount: Number(raw / 100n), fraction: Number(raw % 100n) };
  });
  const amounts = shares.map((share) => share.amount);
  const remainder = available - amounts.reduce((a, b) => a + b, 0);
  shares.sort((a, b) => b.fraction - a.fraction || a.index - b.index);
  for (const share of shares.slice(0, remainder)) amounts[share.index]++;
  return amounts;
}
