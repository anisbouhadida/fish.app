import { FormControl, FormGroup } from '@angular/forms';
import { Currency, formatAmount, parseAmount } from '../shared/money';
import { Category, debts } from '../shared/holding-category';
import { Holding, ReviewItem } from './review-service';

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
    amount: field(source?.amount != null ? formatAmount(source.amount) : ''),
    due: field(source?.due != null ? formatAmount(source.due) : ''),
    valuationDate: field(date),
    closing: field(false),
    finalAmount: field(''),
    closedOn: field(date),
  };
  const form = new FormGroup(controls, {
    validators: () => {
      const value = controls.category.value;
      if (!controls.name.value.trim()) return { field: 'name', message: 'Enter a name.' };
      if (value === 'bank' && !controls.institution.value.trim())
        return { field: 'institution', message: 'Enter the institution.' };
      if (value === 'bank' && !controls.accountType.value.trim())
        return { field: 'accountType', message: 'Enter the account type.' };
      const closing = controls.closing.value;
      if (
        closing &&
        (!source?.valuation_date ||
          controls.closedOn.value < source.valuation_date ||
          controls.closedOn.value > date)
      ) {
        return {
          field: 'closedOn',
          message: 'Choose a closure date between the last valuation and this review.',
        };
      }
      if (!closing && (!controls.valuationDate.value || controls.valuationDate.value > date)) {
        return {
          field: 'valuationDate',
          message: 'Choose a valuation date on or before the review.',
        };
      }
      let amountField = closing ? 'finalAmount' : 'amount';
      try {
        const amount = parseAmount(closing ? controls.finalAmount.value : controls.amount.value);
        if (amount === null)
          return { field: amountField, message: 'Enter the amount, including zero if applicable.' };
        if (closing) {
          return Object.hasOwn(debts, value) && amount !== 0
            ? {
                field: 'finalAmount',
                message: 'A repaid liability must have a final balance of zero.',
              }
            : null;
        }
        amountField = 'due';
        if (
          Object.hasOwn(debts, value) &&
          value !== 'current_debt' &&
          (parseAmount(controls.due.value) ?? 0) > amount
        ) {
          return { field: 'due', message: 'The portion due cannot exceed the outstanding amount.' };
        }
      } catch {
        return {
          field: amountField,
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
  return row.source?.amount != null && !row.form.controls.closing.value && row.form.pristine;
}

export function reviewItem(row: HoldingRow): ReviewItem {
  const { source, form } = row;
  if (source?.entry_id && isCarried(row))
    return { holding_id: source.holding_id, entry_id: source.entry_id };
  const value = form.getRawValue();
  if (source && value.closing) {
    return {
      holding_id: source.holding_id,
      is_closure: true,
      valuation_date: value.closedOn,
      amount: parseAmount(value.finalAmount) ?? undefined,
      due: Object.hasOwn(debts, value.category) ? 0 : null,
    };
  }
  const amounts = {
    valuation_date: value.valuationDate,
    amount: parseAmount(value.amount) ?? undefined,
    due:
      value.category === 'current_debt'
        ? parseAmount(value.amount)
        : Object.hasOwn(debts, value.category)
          ? parseAmount(value.due)
          : null,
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
