import { categories, type Category } from './holding-category';

export const bankAccountTypes = {
  checking: $localize`Checking account (current account)`,
  savings: $localize`Savings account`,
  regulated_savings: $localize`Regulated savings account`,
  money_market_deposit: $localize`Money market deposit account`,
  investment_account: $localize`Investment account`,
  other: $localize`Other bank account`,
} as const;

export const investmentHoldingTypes = {
  account: $localize`Investment account`,
  business: $localize`Direct stake in a business`,
  other: $localize`Other direct investment`,
} as const;

export interface HoldingDetails {
  institution?: string | null;
  account_type?: string | null;
  bank_account_type?: string | null;
  investment_holding_type?: string | null;
}

function holdingType(item: HoldingDetails & { category: Category }): string {
  const investment = item.investment_holding_type;
  if (
    item.category === 'investment' &&
    investment &&
    Object.hasOwn(investmentHoldingTypes, investment)
  ) {
    return investmentHoldingTypes[investment as keyof typeof investmentHoldingTypes];
  }
  if (item.category === 'bank' && item.bank_account_type) {
    if (Object.hasOwn(bankAccountTypes, item.bank_account_type)) {
      return bankAccountTypes[item.bank_account_type as keyof typeof bankAccountTypes];
    }
    return item.account_type ?? categories.bank;
  }
  return categories[item.category];
}

// Preserve free text. The database also returns the English display name
// alongside a structured account type, which we already render above.
function customType(item: HoldingDetails) {
  const type = item.bank_account_type;
  return type && type !== 'other' && Object.hasOwn(bankAccountTypes, type)
    ? null
    : item.account_type;
}

export function holdingDescription(item: HoldingDetails & { category: Category }): string {
  return joinHoldingLabels(holdingType(item), customType(item), item.institution);
}

export function holdingLabel(
  item: HoldingDetails & { category: Category; name: string },
  reference?: string,
): string {
  return joinHoldingLabels(
    item.name,
    reference,
    holdingType(item),
    customType(item),
    item.institution,
  );
}

export function joinHoldingLabels(...parts: (string | null | undefined)[]): string {
  const seen = new Set<string>();
  return parts
    .filter((part): part is string => {
      if (!part?.trim()) return false;
      const key = part.normalize().trim().toLowerCase();
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .join(' · ');
}
