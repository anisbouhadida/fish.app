import { inject } from '@angular/core';
import { AccountPreferences } from '../auth/account/account-preferences';
import { displayMoney, type Currency } from './money';

// Keep formatting reactive and scoped to the signed-in account. Ledger maths and
// ungrouped editing values never depend on the chosen display format.
export function injectMoney() {
  const preferences = inject(AccountPreferences);
  return (amount: number | bigint, currency: Currency | null, signed = false) =>
    displayMoney(amount, currency, signed, preferences.values().fish_number_format);
}
