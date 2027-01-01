export const assets = {
  bank: $localize`Bank account`,
  cash: $localize`Cash`,
  investment: $localize`Investment`,
  gold: $localize`Gold`,
  property: $localize`Property`,
  other: $localize`Other asset`,
};
export const debts = {
  current_debt: $localize`Current liability`,
  credit: $localize`Open credit`,
  long_term_debt: $localize`Long-term debt`,
};
export const categories = { ...assets, ...debts };
export type Category = keyof typeof categories;

export function checkClassification(category: string, currency: string) {
  if (!Object.hasOwn(categories, category) || (currency !== 'EUR' && currency !== 'DZD')) {
    throw new Error('Unknown holding category or currency.');
  }
  return { category: category as Category, currency: currency as 'EUR' | 'DZD' };
}
