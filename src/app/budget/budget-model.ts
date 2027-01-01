import { TargetGroup, TargetSplit } from '../shared/budget-targets';
import { sumAmounts, type Currency } from '../shared/money';

export const allocationKinds = {
  essentials: { label: $localize`Living expenses and essentials`, group: 'needs' },
  required_debt: { label: $localize`Required debt payment`, group: 'needs' },
  taxes: { label: $localize`Separate taxes`, group: 'needs' },
  discretionary: { label: $localize`Discretionary spending`, group: 'wants' },
  occasional: { label: $localize`Occasional purchases`, group: 'wants' },
  asset_purchase: { label: $localize`Asset purchases`, group: 'wants' },
  savings: { label: $localize`Savings and investments`, group: 'savings' },
  extra_debt: { label: $localize`Extra debt repayment`, group: 'savings' },
} as const satisfies Record<string, { label: string; group: TargetGroup }>;

export type AllocationKind = keyof typeof allocationKinds;

export class EmergencyAllocation {
  constructor(
    readonly month: string,
    readonly currency: Currency,
  ) {}
}

export function currentMonth() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
}

export function canStartPlan(month: string) {
  const key = month.slice(0, 7);
  return validMonth(key) && key >= currentMonth();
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

export function duplicateCategories(names: string[]) {
  const seen = new Set<string>();
  const duplicates = new Set<string>();
  for (const name of names) {
    if (seen.has(name)) duplicates.add(name);
    seen.add(name);
  }
  return duplicates;
}

// Savings can span multiple plan lines and destinations. Compare their combined
// allocation separately so spending totals only include reported expenses.
export function spendingLines(lines: BudgetLine[]) {
  const duplicates = duplicateCategories(lines.map((line) => line.category));
  return lines.flatMap((line, index) => {
    if (line.kind === 'savings') return [];
    const category = !duplicates.has(line.category)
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

export function plannedSavings(plan: MonthlyPlan | null, currency: Currency) {
  if (plan?.currency !== currency) return null;
  const lines = plan.lines.filter((line) => line.kind === 'savings');
  return lines.length
    ? sumAmounts(lines.map((line) => ({ currency, amount: line.planned })))
    : null;
}

export function blankPlan(month: string, currency: Currency = 'EUR'): MonthlyPlan {
  return {
    month,
    version: 0,
    currency,
    expected_pay: null,
    received_pay: null,
    annual_tax: null,
    targets: [50, 30, 20],
    lines: [],
  };
}
