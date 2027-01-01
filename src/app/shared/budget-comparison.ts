import { checkedAmount, displayMoney, type Currency } from './money';

export interface ComparisonLine {
  id: string;
  category: string;
  planned: number;
  actual: number | null;
}

export function compareBudget<T extends ComparisonLine>(lines: readonly T[]) {
  let planned = 0;
  let actual = 0;
  let reported = 0;
  const rows = lines.map((line) => {
    checkedAmount(line.planned);
    if (line.actual === null) return { ...line, variance: null };
    planned = checkedAmount(planned + line.planned);
    actual = checkedAmount(actual + checkedAmount(line.actual));
    reported++;
    return { ...line, variance: line.actual - line.planned };
  });
  return {
    rows,
    reported,
    coverage:
      rows.length === 1
        ? reported
          ? $localize`1 category entered`
          : $localize`1 category left to enter`
        : $localize`${reported}:reported: of ${rows.length}:total: categories entered`,
    planned,
    actual: reported ? actual : null,
    variance: reported ? actual - planned : null,
    status: reported === 0 ? 'No reports' : reported === rows.length ? 'Complete' : 'Partial',
    over: rows.filter((row) => row.variance !== null && row.variance > 0),
  };
}

export function varianceLabel(
  variance: number | null,
  currency: Currency,
  money: (amount: number, currency: Currency) => string = displayMoney,
) {
  if (variance === null) return $localize`Not reported`;
  if (variance === 0) return $localize`On plan`;
  const amount = money(Math.abs(variance), currency);
  return variance > 0
    ? $localize`${amount}:amount: over plan`
    : $localize`${amount}:amount: under plan`;
}
