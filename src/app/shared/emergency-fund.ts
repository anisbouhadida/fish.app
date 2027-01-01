import type { Category } from './holding-category';
import { checkedAmount, type Currency } from './money';

export interface ReservePortion {
  holding_id: string;
  currency: Currency;
  category: Category;
  balance: number | null;
  closed_on: string | null;
  reserved: number;
}

export function emergencyFund(
  currency: Currency,
  baseline: number | null,
  portions: readonly ReservePortion[],
  targetMonths = 6,
) {
  if (!Number.isInteger(targetMonths) || targetMonths < 1 || targetMonths > 2147483647) {
    throw new RangeError($localize`Enter a positive whole number of months up to 2,147,483,647.`);
  }
  let reserve = 0;
  const stale: string[] = [];
  const seen = new Set<string>();
  for (const row of portions) {
    if (row.currency !== currency || row.reserved === 0) continue;
    if (seen.has(row.holding_id)) throw new Error($localize`Count each holding only once.`);
    seen.add(row.holding_id);
    checkedAmount(row.reserved);
    if (
      (row.category !== 'bank' && row.category !== 'cash') ||
      row.closed_on !== null ||
      row.balance === null ||
      row.reserved > checkedAmount(row.balance)
    ) {
      stale.push(row.holding_id);
      continue;
    }
    reserve = checkedAmount(reserve + row.reserved);
  }
  if (baseline === null || baseline === 0) {
    const reason =
      baseline === null
        ? $localize`Monthly expenses are unavailable.`
        : $localize`Monthly expenses are zero.`;
    return { reserve, stale, target: null, monthsCovered: null, gap: null, reason };
  }
  const target = checkedAmount(checkedAmount(baseline) * targetMonths);
  return {
    reserve,
    stale,
    target,
    monthsCovered: reserve / baseline,
    gap: Math.max(0, target - reserve),
    reason: null,
  };
}
