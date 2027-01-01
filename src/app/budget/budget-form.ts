import { FormArray, FormControl, FormGroup, Validators } from '@angular/forms';
import { allocationKinds, AllocationKind, BudgetLine, MonthlyPlan } from './budget-model';
import { checkedAmount, Currency, formatAmount, parseAmount } from '../shared/money';
import { type TargetSplit } from '../shared/budget-targets';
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
      $localize`${label}:field: must be zero or positive with at most two decimal places and within the supported range.`,
    );
  }
}

export function readPlan(
  form: BudgetForm,
  month: string,
  version: number,
  split: TargetSplit | null,
): MonthlyPlan {
  const value = form.getRawValue();
  const expected_pay = readAmount(value.expected, 'expected', $localize`Expected pay`);
  const received_pay = readAmount(value.received, 'received', $localize`Received pay`);
  const annual_tax = readAmount(value.annualTax, 'annualTax', $localize`Annual tax reserve`);
  const lines = value.lines.map((line, index) => {
    const label = $localize`Allocation ${index + 1}:number:`;
    if (!line.category.trim())
      throw new PlanInputError(
        'category-' + index,
        $localize`${label}:allocation: needs a category name.`,
      );
    const amount = readAmount(
      line.planned,
      'planned-' + index,
      $localize`${label}:allocation: planned amount`,
    );
    if (amount === null)
      throw new PlanInputError(
        'planned-' + index,
        $localize`${label}:allocation: needs a planned amount, including zero.`,
      );
    if (!Object.hasOwn(allocationKinds, line.kind))
      throw new Error($localize`Choose a valid allocation type.`);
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
