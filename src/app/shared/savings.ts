import { checkedAmount, type Currency } from './money';
import { type Category, categories } from './holding-category';

export const savingsKinds = {
  contribution: 'Contribution',
  withdrawal: 'Withdrawal',
  interest: 'Interest',
};
export type SavingsKind = keyof typeof savingsKinds;

export interface SavingsEntry {
  id: string;
  month: string;
  holding_id: string;
  name: string;
  category: Category;
  currency: Currency;
  kind: SavingsKind;
  amount: number;
  purpose: string | null;
  saved_at: string;
}

function totals(rows: SavingsEntry[]) {
  const amounts = { contribution: 0, withdrawal: 0, interest: 0 };
  for (const { kind, amount } of rows) {
    amounts[kind] = checkedAmount(amounts[kind] + checkedAmount(amount));
  }
  const reported = rows.some((row) => row.kind !== 'interest');
  return { ...amounts, net: reported ? amounts.contribution - amounts.withdrawal : null };
}

type Holding = Pick<SavingsEntry, 'holding_id' | 'name' | 'category' | 'currency'>;

export function destinationLabels(rows: Holding[]) {
  // The picker includes all eligible holdings, the report only those with activity.
  // Use the same reference in both even if a namesake has no entries yet.
  const labels = new Map<string, string>();
  for (const { holding_id, name, category } of rows) {
    if (labels.has(holding_id)) continue;
    const type = categories[category];
    const label = name === type ? name : name + ' · ' + type;
    labels.set(holding_id, label + ' · ' + holding_id.slice(0, 8));
  }
  return labels;
}

function groupEntries(
  rows: SavingsEntry[],
  key: 'holding_id' | 'purpose',
  labels: Map<string, string>,
) {
  const groups = new Map<string | null, SavingsEntry[]>();
  for (const row of rows) {
    const id = row[key];
    const group = groups.get(id);
    if (group) group.push(row);
    else groups.set(id, [row]);
  }
  return Array.from(groups, ([id, entries]) => {
    const first = entries[0];
    const label = key === 'holding_id' ? labels.get(first.holding_id)! : (id ?? 'Unassigned');
    return { id, label, total: totals(entries) };
  });
}

function period(rows: SavingsEntry[], labels: Map<string, string>) {
  return {
    rows,
    total: totals(rows),
    destinations: groupEntries(rows, 'holding_id', labels),
    purposes: groupEntries(rows, 'purpose', labels),
  };
}

export function savingsSummary(entries: SavingsEntry[], month: string, currency: Currency) {
  const year = entries.filter(
    (row) => row.currency === currency && row.month.slice(0, 4) === month.slice(0, 4),
  );
  const labels = destinationLabels(year);
  return {
    currency,
    labels,
    month: period(
      year.filter((row) => row.month.slice(0, 7) === month.slice(0, 7)),
      labels,
    ),
    year: period(year, labels),
  };
}
