import type { HoldingDetails } from './holding-details';
import { Category, debts } from './holding-category';
import { checkedAmount, Currency, sumAmounts } from './money';

export interface Valuation extends HoldingDetails {
  holding_id: string;
  category: Category;
  name: string;
  currency: Currency;
  valuation_date: string;
  amount: number;
  due: number | null;
  weight_mg?: number | null;
  is_closure?: boolean;
  carried?: boolean;
}

const groupLabels: Record<Category, string> = {
  bank: 'Liquid assets',
  cash: 'Liquid assets',
  investment: 'Investments',
  gold: 'Gold',
  property: 'Property',
  other: 'Other assets',
  current_debt: 'Current liabilities',
  credit: 'Open credit',
  long_term_debt: 'Long-term debts',
};

export function amountDue(item: Pick<Valuation, 'category' | 'due'> & { amount: number | null }) {
  if (item.category === 'current_debt') return item.due ?? item.amount;
  if (item.amount === 0) return 0;
  return item.due;
}

export function netWorth(items: Valuation[], currency: Currency) {
  const snapshot = items.filter((item) => item.currency === currency);
  if (!snapshot.length) return null;
  const rows = snapshot.filter((item) => !item.is_closure);
  const assets = sumAmounts(rows.filter((row) => !Object.hasOwn(debts, row.category)));
  const liabilities = rows.filter((row) => Object.hasOwn(debts, row.category));
  const owed = sumAmounts(liabilities);
  const net = assets - owed;
  const liquid = sumAmounts(
    rows.filter((row) => row.category === 'bank' || row.category === 'cash'),
  );
  let due: number | null = 0;
  for (const liability of liabilities) {
    const portion = amountDue(liability);
    if (portion === null) {
      due = null;
      break;
    }
    if (checkedAmount(portion) > liability.amount) throw new RangeError('Invalid debt portion');
    due += portion;
  }
  const groups = Array.from(new Set(Object.values(groupLabels))).flatMap((label) => {
    const members = rows.filter((row) => groupLabels[row.category] === label);
    if (!members.length) return [];
    return [
      {
        label,
        items: members,
        amount: sumAmounts(members),
        debt: Object.hasOwn(debts, members[0].category),
      },
    ];
  });
  return {
    closed: snapshot.filter((item) => item.is_closure),
    assets,
    liabilities: owed,
    net,
    liquid,
    due,
    groups,
    solvency: assets > 0 ? net / assets : null,
    liquidity: due !== null && due > 0 ? liquid / due : null,
  };
}

export function positionCount(totals: NonNullable<ReturnType<typeof netWorth>>) {
  const assets = totals.groups
    .filter((group) => !group.debt)
    .reduce((count, group) => count + group.items.length, 0);
  const debts = totals.groups
    .filter((group) => group.debt)
    .reduce((count, group) => count + group.items.length, 0);
  return [
    assets ? assets + (assets === 1 ? ' asset' : ' assets') : '',
    debts ? debts + (debts === 1 ? ' liability' : ' liabilities') : '',
  ]
    .filter(Boolean)
    .join(' and ');
}
