import { computed, inject } from '@angular/core';
import { AccountPreferences } from '../auth/account/account-preferences';
import { displayMoney, type Currency } from './money';

// Keep formatting reactive and scoped to the signed-in account. Ledger maths and
// ungrouped editing values never depend on the chosen display format.
export function injectMoney() {
  const preferences = inject(AccountPreferences);
  return (amount: number | bigint, currency: Currency | null, signed = false) =>
    displayMoney(amount, currency, signed, preferences.numberFormat());
}

// Ratios and abbreviated chart labels follow the same preference as amounts.
export function injectNumberFormatter(options: Intl.NumberFormatOptions) {
  const preferences = inject(AccountPreferences);
  const formatter = computed(() => new Intl.NumberFormat(preferences.numberFormat(), options));
  return (value: number) => formatter().format(value);
}
