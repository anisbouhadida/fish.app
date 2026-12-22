import { FormArray, FormControl, FormGroup, Validators } from '@angular/forms';
import { allocationKinds, AllocationKind, BudgetLine, MonthlyPlan } from './budget-model';
import { checkedAmount, Currency, formatAmount, parseAmount } from '../shared/money';
import { budgetTargets, TargetSplit } from '../shared/budget-targets';
import { paycheck } from '../shared/paycheck';

function text(value: string) {
  return new FormControl(value, { nonNullable: true });
}
function amountText(value: number | null) {
  return text(value === null ? '' : formatAmount(value));
}
export function lineForm(line?: BudgetLine) {
  return new FormGroup({
    id: text(line?.id ?? crypto.randomUUID()),
    categoryId: new FormControl<string | null>(line?.category_id ?? null),
    category: new FormControl(line?.category ?? '', {
      nonNullable: true,
      validators: Validators.required,
    }),
    kind: new FormControl<AllocationKind>(line?.kind ?? 'essentials', { nonNullable: true }),
    planned: amountText(line?.planned ?? null),
    actual: new FormControl<number | null>(line?.actual ?? null),
  });
}
export type LineForm = ReturnType<typeof lineForm>;

export function budgetForm(plan: MonthlyPlan) {
  return new FormGroup({
    currency: new FormControl<Currency>(plan.currency, { nonNullable: true }),
    expected: amountText(plan.expected_pay),
    received: amountText(plan.received_pay),
    annualTax: amountText(plan.annual_tax),
    targetsEnabled: new FormControl(plan.targets !== null, { nonNullable: true }),
    needs: new FormControl<number | null>(plan.targets?.[0] ?? 50),
    wants: new FormControl<number | null>(plan.targets?.[1] ?? 30),
    savings: new FormControl<number | null>(plan.targets?.[2] ?? 20),
    lines: new FormArray(plan.lines.map((line) => lineForm(line))),
  });
}
export type BudgetForm = ReturnType<typeof budgetForm>;

export class PlanInputError extends Error {
  constructor(
    readonly field: string,
    message: string,
  ) {
    super(message);
  }
}

function readAmount(value: string, field: string, label: string) {
  try {
    return parseAmount(value);
  } catch {
    throw new PlanInputError(
      field,
      label +
        ' must be zero or positive with at most two decimal places and within the supported range.',
    );
  }
}

export function readPlan(form: BudgetForm, month: string, version: number): MonthlyPlan {
  const value = form.getRawValue();
  const expected_pay = readAmount(value.expected, 'expected', 'Expected pay');
  const received_pay = readAmount(value.received, 'received', 'Received pay');
  const annual_tax = readAmount(value.annualTax, 'annualTax', 'Annual tax reserve');
  const targets = value.targetsEnabled ? [value.needs, value.wants, value.savings] : null;
  const split = targets as TargetSplit | null;
  try {
    budgetTargets(null, split);
  } catch {
    const invalid =
      targets?.findIndex((n) => n === null || !Number.isInteger(n) || n < 0 || n > 100) ?? -1;
    throw new PlanInputError(
      ['needs', 'wants', 'savings'][invalid] ?? 'targets',
      'Enter whole target percentages totaling 100%.',
    );
  }
  const lines = value.lines.map((line, index) => {
    const label = 'Allocation ' + (index + 1);
    if (!line.category.trim())
      throw new PlanInputError('category-' + index, label + ' needs a category name.');
    const amount = readAmount(line.planned, 'planned-' + index, label + ' planned amount');
    if (amount === null)
      throw new PlanInputError(
        'planned-' + index,
        label + ' needs a planned amount, including zero.',
      );
    if (!Object.hasOwn(allocationKinds, line.kind))
      throw new Error('Choose a valid allocation type.');
    return {
      id: line.id,
      category_id: line.categoryId,
      category: line.category.trim(),
      kind: line.kind,
      planned: checkedAmount(amount),
      actual: line.actual,
    };
  });
  paycheck(
    expected_pay,
    received_pay,
    annual_tax,
    lines.map((line) => line.planned),
  );
  return {
    month,
    version,
    currency: value.currency,
    expected_pay,
    received_pay,
    annual_tax,
    targets: split,
    lines,
  };
}
