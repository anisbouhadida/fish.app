import { FormControl, FormGroup } from '@angular/forms';
import { Currency, formatAmount, parseAmount } from '../shared/money';
import { Category, debts, Holding, ReviewItem } from './review-service';

function field<T>(value: T) {
  return new FormControl(value, { nonNullable: true });
}

export function createHolding(category: Category, date: string, source?: Holding) {
  const controls = {
    category: field(category),
    name: field(source?.name ?? ''),
    currency: field<Currency>(source?.currency ?? 'EUR'),
    institution: field(source?.institution ?? ''),
    accountType: field(source?.account_type ?? ''),
    amount: field(source ? formatAmount(source.amount) : ''),
    due: field(source?.due != null ? formatAmount(source.due) : ''),
    valuationDate: field(date),
  };
  const form = new FormGroup(controls, {
    validators: () => {
      const value = controls.category.value;
      if (!controls.name.value.trim()) return { message: 'Enter a name.' };
      if (
        value === 'bank' &&
        (!controls.institution.value.trim() || !controls.accountType.value.trim())
      ) {
        return { message: 'Enter the institution and account type.' };
      }
      if (!controls.valuationDate.value || controls.valuationDate.value > date) {
        return { message: 'Choose a valuation date on or before the review.' };
      }
      try {
        const amount = parseAmount(controls.amount.value);
        if (amount === null) return { message: 'Enter the amount, including zero if applicable.' };
        if (Object.hasOwn(debts, value) && (parseAmount(controls.due.value) ?? 0) > amount) {
          return { message: 'The portion due cannot exceed the outstanding amount.' };
        }
      } catch {
        return {
          message:
            'Use zero or a positive amount with up to two decimal places within the supported range.',
        };
      }
      return null;
    },
  });
  return { form, source };
}
export type HoldingRow = ReturnType<typeof createHolding>;

export function isCarried(row: HoldingRow) {
  return !!row.source && row.form.pristine;
}

export function reviewItem(row: HoldingRow): ReviewItem {
  const { source, form } = row;
  if (source && isCarried(row)) return { holding_id: source.holding_id, entry_id: source.entry_id };
  const value = form.getRawValue();
  const amounts = {
    valuation_date: value.valuationDate,
    amount: parseAmount(value.amount) ?? undefined,
    due: Object.hasOwn(debts, value.category) ? parseAmount(value.due) : null,
  };
  if (source) return { ...amounts, holding_id: source.holding_id };
  return {
    ...amounts,
    name: value.name.trim(),
    currency: value.currency,
    category: value.category,
    ...(value.category === 'bank'
      ? { institution: value.institution.trim(), account_type: value.accountType.trim() }
      : {}),
  };
}
