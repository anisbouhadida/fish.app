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

// Group by stable identifiers. The displayed labels can change with the locale.
const groupLabels: Record<Exclude<Category, 'cash'>, string> = {
  bank: $localize`Liquid assets`,
  investment: $localize`Investments`,
  gold: $localize`Gold`,
  property: $localize`Property`,
  other: $localize`Other assets`,
  current_debt: $localize`Current liabilities`,
  credit: $localize`Open credit`,
  long_term_debt: $localize`Long-term debts`,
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
  const groups = Object.entries(groupLabels).flatMap(([category, label]) => {
    const members = rows.filter(
      (row) => (row.category === 'cash' ? 'bank' : row.category) === category,
    );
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
  const owned = assets === 1 ? $localize`1 asset` : $localize`${assets}:count: assets`;
  const owed = debts === 1 ? $localize`1 liability` : $localize`${debts}:count: liabilities`;
  if (!assets || !debts) return assets ? owned : debts ? owed : '';
  return $localize`${owned}:assets: and ${owed}:liabilities:`;
}
