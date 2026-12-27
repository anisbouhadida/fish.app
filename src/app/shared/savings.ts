import { holdingReferences, type NamedHolding } from './holding-references';
import { checkedAmount, type Currency } from './money';
import { holdingLabel, type HoldingDetails } from './holding-details';
import { type Category } from './holding-category';

export const savingsKinds = {
  contribution: 'Contribution',
  withdrawal: 'Withdrawal',
  interest: 'Interest',
};
export type SavingsKind = keyof typeof savingsKinds;

export interface SavingsEntry extends HoldingDetails {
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

export function savingsTotals(rows: readonly SavingsEntry[]) {
  const amounts = { contribution: 0, withdrawal: 0, interest: 0 };
  for (const { kind, amount } of rows) {
    amounts[kind] = checkedAmount(amounts[kind] + checkedAmount(amount));
  }
  const reported = rows.some((row) => row.kind !== 'interest');
  return { ...amounts, net: reported ? amounts.contribution - amounts.withdrawal : null };
}

export function destinationLabels(rows: readonly (NamedHolding & HoldingDetails)[]) {
  const references = holdingReferences(rows);
  const labels = new Map<string, string>();
  for (const item of rows) {
    labels.set(item.holding_id, holdingLabel(item, references.get(item.holding_id)));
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
    return { id, label, total: savingsTotals(entries) };
  });
}

function period(rows: SavingsEntry[], labels: Map<string, string>) {
  return {
    rows,
    total: savingsTotals(rows),
    destinations: groupEntries(rows, 'holding_id', labels),
    purposes: groupEntries(rows, 'purpose', labels),
  };
}

export function savingsSummary(
  entries: SavingsEntry[],
  month: string,
  currency: Currency,
  destinations: readonly (NamedHolding & HoldingDetails)[] = [],
) {
  const year = entries.filter(
    (row) => row.currency === currency && row.month.slice(0, 4) === month.slice(0, 4),
  );
  const labels = destinationLabels([...year, ...destinations]);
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
