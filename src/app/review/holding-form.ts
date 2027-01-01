import { FormControl, FormGroup } from '@angular/forms';
import { Currency, formatAmount, parseAmount } from '../shared/money';
import { Category, debts } from '../shared/holding-category';
import { formatGoldWeight, parseGoldWeight } from '../shared/gold-weight';
import { bankAccountTypes, investmentHoldingTypes } from '../shared/holding-details';
import { Holding, ReviewItem } from './review-service';

export function today(): string {
  const date = new Date();
  return [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, '0'),
    String(date.getDate()).padStart(2, '0'),
  ].join('-');
}

function field<T>(value: T) {
  return new FormControl(value, { nonNullable: true });
}

export function createHolding(category: Category, date: string, source?: Holding) {
  const controls = {
    category: field(category),
    name: field(source?.name ?? ''),
    currency: field<Currency>(source?.currency ?? 'EUR'),
    institution: field(source?.institution ?? ''),
    accountType: field(source?.bank_account_type ?? ''),
    otherAccountType: field(
      source?.bank_account_type === 'other' ? (source.account_type ?? '') : '',
    ),
    investmentHoldingType: field(source?.investment_holding_type ?? ''),
    weightGrams: field(formatGoldWeight(source?.weight_mg)),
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
      const errors: Record<string, string> = {};
      if (!controls.name.value.trim()) errors['name'] = $localize`Enter a name.`;
      if (!source) {
        const bankType = controls.accountType.value;
        const viaBank = value === 'bank' && bankType === 'investment_account';
        const investmentType = viaBank ? 'account' : controls.investmentHoldingType.value;
        if (value === 'bank' && !Object.hasOwn(bankAccountTypes, bankType))
          errors['accountType'] = $localize`Choose an account type.`;
        if (
          value === 'bank' &&
          bankType === 'other' &&
          (!controls.otherAccountType.value.trim() ||
            controls.otherAccountType.value.trim().length > 80)
        )
          errors['otherAccountType'] = $localize`Enter an account type up to 80 characters.`;
        if (value === 'investment' && !Object.hasOwn(investmentHoldingTypes, investmentType))
          errors['investmentHoldingType'] = $localize`Choose how the investment is held.`;
        if (
          (value === 'bank' || (value === 'investment' && investmentType === 'account')) &&
          !controls.institution.value.trim()
        )
          errors['institution'] = $localize`Enter the institution.`;
      }
      const closing = controls.closing.value;
      if (
        closing &&
        (!source?.valuation_date ||
          controls.closedOn.value < source.valuation_date ||
          controls.closedOn.value > date)
      ) {
        errors['closedOn'] = $localize`Choose a closure date between the last valuation and today.`;
      }
      if (!closing && (!controls.valuationDate.value || controls.valuationDate.value > date)) {
        errors['valuationDate'] = $localize`Choose a valuation date on or before today.`;
      }
      const amountField = closing ? 'finalAmount' : 'amount';
      const invalidAmount = $localize`Use zero or a positive amount with up to two decimal places within the supported range.`;
      let amount: number | null = null;
      try {
        amount = parseAmount(controls[amountField].value);
        if (amount === null)
          errors[amountField] = $localize`Enter the amount, including zero if applicable.`;
        else if (closing && Object.hasOwn(debts, value) && amount !== 0)
          errors[amountField] = $localize`A repaid liability must have a final balance of zero.`;
      } catch {
        errors[amountField] = invalidAmount;
      }
      if (!closing && Object.hasOwn(debts, value) && value !== 'current_debt') {
        try {
          const due = parseAmount(controls.due.value);
          if (amount !== null && due !== null && due > amount)
            errors['due'] = $localize`The portion due cannot exceed the outstanding amount.`;
        } catch {
          errors['due'] = invalidAmount;
        }
      }
      if (value === 'gold') {
        try {
          parseGoldWeight(controls.weightGrams.value);
        } catch {
          errors['weightGrams'] =
            $localize`Enter a positive weight with up to three decimal places within the supported range.`;
        }
      }
      const first = Object.keys(errors)[0];
      return first ? { field: first, message: errors[first], fields: errors } : null;
    },
  });
  return { form, source };
}
export type HoldingRow = ReturnType<typeof createHolding>;

// Rebuild validators for a new day or refreshed source without treating typed values as defaults.
export function rebuildHolding(previous: HoldingRow, day: string, source = previous.source) {
  const controls = previous.form.controls;
  const row = createHolding(controls.category.value, day, source);
  row.form.patchValue(previous.form.getRawValue());
  for (const key of Object.keys(controls) as (keyof typeof controls)[]) {
    if (controls[key].dirty) row.form.controls[key].markAsDirty();
    if (controls[key].touched) row.form.controls[key].markAsTouched();
  }
  return row;
}

// Clear stale defaults while a new date loads, even if the user immediately
// returns to a single editor. Only deliberate input survives a date change.
export function applyDatedDefaults(row: HoldingRow, prior?: Holding) {
  let changed = false;
  const defaults = {
    // Correcting a closed holding requires a new value from the user.
    amount: !row.source?.is_closure && prior?.amount != null ? formatAmount(prior.amount) : '',
    due: prior?.due != null ? formatAmount(prior.due) : '',
    weightGrams: formatGoldWeight(prior?.weight_mg),
  };
  for (const key of ['amount', 'due', 'weightGrams'] as const) {
    const control = row.form.controls[key];
    if (control.pristine && control.value !== defaults[key]) {
      control.setValue(defaults[key]);
      changed = true;
    }
  }
  return changed;
}

export function reviewItem(row: HoldingRow): ReviewItem {
  const value = row.form.getRawValue();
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
  const viaBank = value.category === 'bank' && value.accountType === 'investment_account';
  const category = viaBank ? 'investment' : value.category;
  const investmentType = viaBank ? 'account' : value.investmentHoldingType;
  const common = { ...amounts, name: value.name.trim(), currency: value.currency, category };
  if (category === 'gold') return { ...common, weight_mg: parseGoldWeight(value.weightGrams) };
  if (category === 'bank') {
    return {
      ...common,
      institution: value.institution.trim(),
      bank_account_type: value.accountType,
      ...(value.accountType === 'other' ? { account_type: value.otherAccountType.trim() } : {}),
    };
  }
  if (category === 'investment') {
    return {
      ...common,
      investment_holding_type: investmentType,
      ...(investmentType === 'account' ? { institution: value.institution.trim() } : {}),
    };
  }
  return common;
}
