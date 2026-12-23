import { categories, type Category } from './holding-category';

export const bankAccountTypes = {
  checking: 'Checking account (current account)',
  savings: 'Savings account',
  regulated_savings: 'Regulated savings account',
  money_market_deposit: 'Money market deposit account',
  investment_account: 'Investment account',
  other: 'Other bank account',
} as const;

export const investmentHoldingTypes = {
  account: 'Investment account',
  business: 'Direct stake in a business',
  other: 'Other direct investment',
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
  if (item.category === 'bank' && item.bank_account_type && item.account_type) {
    return item.bank_account_type === 'other' ? bankAccountTypes.other : item.account_type;
  }
  return categories[item.category];
}

export function holdingDescription(item: HoldingDetails & { category: Category }): string {
  return joinHoldingLabels(holdingType(item), item.account_type, item.institution);
}

export function holdingLabel(
  item: HoldingDetails & { category: Category; name: string },
  reference?: string,
): string {
  return joinHoldingLabels(
    item.name,
    reference,
    holdingType(item),
    item.account_type,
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
