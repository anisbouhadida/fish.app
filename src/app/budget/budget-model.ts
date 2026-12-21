import { TargetGroup, TargetSplit } from '../shared/budget-targets';
import { Currency } from '../shared/money';

export const allocationKinds = {
  essentials: { label: 'Living expenses and essentials', group: 'needs' },
  required_debt: { label: 'Required debt payment', group: 'needs' },
  taxes: { label: 'Separate taxes', group: 'needs' },
  discretionary: { label: 'Discretionary spending', group: 'wants' },
  occasional: { label: 'Occasional purchases', group: 'wants' },
  asset_purchase: { label: 'Asset purchases', group: 'wants' },
  savings: { label: 'Savings and investments', group: 'savings' },
  extra_debt: { label: 'Extra debt repayment', group: 'savings' },
} as const satisfies Record<string, { label: string; group: TargetGroup }>;

export type AllocationKind = keyof typeof allocationKinds;

export function currentMonth() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
}

export function validMonth(value: string | null): value is string {
  return value !== null && /^(?!0000)\d{4}-(0[1-9]|1[0-2])$/.test(value);
}

export function previousMonth(month: string) {
  const [year, number] = month.split('-').map(Number);
  if (number === 1) return String(year - 1).padStart(4, '0') + '-12';
  return String(year).padStart(4, '0') + '-' + String(number - 1).padStart(2, '0');
}

export function copyPlan(source: MonthlyPlan, month: string): MonthlyPlan {
  return {
    ...blankPlan(month),
    currency: source.currency,
    lines: source.lines.map((line) => ({ ...line, id: crypto.randomUUID(), actual: null })),
  };
}
export interface BudgetLine {
  id: string;
  category_id: string | null;
  category: string;
  kind: AllocationKind;
  planned: number;
  actual: number | null;
}

// Savings can span multiple plan lines and destinations. Compare their combined
// allocation separately so spending totals only include reported expenses.
export function spendingLines(lines: BudgetLine[]) {
  const counts = new Map<string, number>();
  for (const line of lines) counts.set(line.category, (counts.get(line.category) ?? 0) + 1);
  return lines.flatMap((line, index) => {
    if (line.kind === 'savings') return [];
    const category =
      counts.get(line.category) === 1
        ? line.category
        : [index + 1, line.category, allocationKinds[line.kind].label].join(' · ');
    return [{ ...line, category }];
  });
}
export interface MonthlyPlan {
  month: string;
  version: number;
  currency: Currency;
  expected_pay: number | null;
  received_pay: number | null;
  annual_tax: number | null;
  targets: TargetSplit | null;
  lines: BudgetLine[];
}

export function blankPlan(month: string): MonthlyPlan {
  return {
    month,
    version: 0,
    currency: 'EUR',
    expected_pay: null,
    received_pay: null,
    annual_tax: null,
    targets: [50, 30, 20],
    lines: [],
  };
}
