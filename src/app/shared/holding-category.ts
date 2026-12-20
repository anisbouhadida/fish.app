export const assets = {
  bank: 'Bank account',
  cash: 'Cash',
  investment: 'Investment',
  gold: 'Gold',
  property: 'Property',
  other: 'Other asset',
};
export const debts = {
  current_debt: 'Current liability',
  credit: 'Open credit',
  long_term_debt: 'Long-term debt',
};
export const categories = { ...assets, ...debts };
export type Category = keyof typeof categories;

export function checkClassification(category: string, currency: string) {
  if (!Object.hasOwn(categories, category) || (currency !== 'EUR' && currency !== 'DZD')) {
    throw new Error('Unknown holding category or currency.');
  }
  return { category: category as Category, currency: currency as 'EUR' | 'DZD' };
}
