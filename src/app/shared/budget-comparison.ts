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
    planned,
    actual: reported ? actual : null,
    variance: reported ? actual - planned : null,
    status: reported === 0 ? 'No reports' : reported === rows.length ? 'Complete' : 'Partial',
    over: rows.filter((row) => row.variance !== null && row.variance > 0),
  };
}

export function varianceLabel(variance: number | null, currency: Currency) {
  if (variance === null) return 'Not reported';
  if (variance === 0) return 'On plan';
  return displayMoney(Math.abs(variance), currency) + (variance > 0 ? ' over plan' : ' under plan');
}
