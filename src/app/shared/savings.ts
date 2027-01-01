import { holdingReferences, type NamedHolding } from './holding-references';
import { checkedAmount, type Currency } from './money';
import { holdingLabel, type HoldingDetails } from './holding-details';
import { type Category } from './holding-category';

export const savingsKinds = {
  contribution: $localize`Contribution`,
  withdrawal: $localize`Withdrawal`,
  interest: $localize`Interest`,
  transfer: $localize`Transfer`,
};
export type SavingsKind = keyof typeof savingsKinds;

export interface SavingsEntry extends HoldingDetails {
  id: string;
  month: string;
  holding_id: string;
  version?: number;
  affects_balance?: boolean;
  source_id?: string | null;
  source_name?: string | null;
  name: string;
  category: Category;
  currency: Currency;
  kind: SavingsKind;
  amount: number;
  purpose: string | null;
  saved_at: string;
}

export function actualSavings(entries: readonly SavingsEntry[], month: string, currency: Currency) {
  const contributions = entries.filter(
    (row) =>
      row.kind === 'contribution' &&
      row.currency === currency &&
      row.month.slice(0, 7) === month.slice(0, 7),
  );
  return reportedContribution(contributions, savingsTotals(contributions));
}

function reportedContribution(
  rows: readonly SavingsEntry[],
  totals: ReturnType<typeof savingsTotals>,
) {
  return rows.some((row) => row.kind === 'contribution') ? totals.contribution : null;
}

export function savingsTotals(rows: readonly SavingsEntry[]) {
  const amounts = { contribution: 0, withdrawal: 0, interest: 0 };
  for (const { kind, amount } of rows) {
    if (kind === 'transfer') continue;
    amounts[kind] = checkedAmount(amounts[kind] + checkedAmount(amount));
  }
  const reported = rows.some((row) => row.kind === 'contribution' || row.kind === 'withdrawal');
  return { ...amounts, net: reported ? amounts.contribution - amounts.withdrawal : null };
}

type Account = NamedHolding & HoldingDetails;

// Movement rows omit account type, and a closed transfer source might never
// appear as a destination. Resolve both sides before abbreviating any names.
export function savingsLabels(accounts: readonly Account[], entries: readonly SavingsEntry[] = []) {
  const holdings = [...entries, ...accounts];
  const rows = entries.flatMap(({ source_id, source_name, currency }) =>
    source_id
      ? [{ holding_id: source_id, name: source_name ?? $localize`Source account`, currency }]
      : [],
  );
  for (const { holding_id, name, currency } of holdings) rows.push({ holding_id, name, currency });
  const references = holdingReferences(rows);
  const names = new Map<string, string>();
  for (const { holding_id, name } of rows) {
    const reference = references.get(holding_id);
    names.set(holding_id, reference ? name + ' · ' + reference : name);
  }
  const labels = new Map(names);
  for (const item of holdings) {
    labels.set(item.holding_id, holdingLabel(item, references.get(item.holding_id)));
  }
  function movement(entry: SavingsEntry) {
    const to = names.get(entry.holding_id) ?? entry.name;
    return entry.kind === 'transfer' && entry.source_id
      ? (names.get(entry.source_id) ?? entry.source_name ?? $localize`Source account`) + ' → ' + to
      : to;
  }
  return { names, labels, movement };
}

export function destinationLabels(rows: readonly Account[]) {
  return savingsLabels(rows).labels;
}

function groupEntries(
  rows: SavingsEntry[],
  key: 'holding_id' | 'purpose',
  labels: Map<string, string>,
) {
  const groups = new Map<string | null, SavingsEntry[]>();
  const moved = new Map<string, bigint>();
  function move(id: string, amount: bigint) {
    if (!groups.has(id)) groups.set(id, []);
    moved.set(id, (moved.get(id) ?? 0n) + amount);
  }
  for (const row of rows) {
    if (row.kind === 'transfer') {
      if (key === 'holding_id' && row.source_id) {
        move(row.source_id, -BigInt(row.amount));
        move(row.holding_id, BigInt(row.amount));
      }
      continue;
    }
    const id = row[key];
    const group = groups.get(id);
    if (group) group.push(row);
    else groups.set(id, [row]);
  }
  return Array.from(groups, ([id, entries]) => {
    const label = key === 'holding_id' ? labels.get(id!)! : (id ?? $localize`Unassigned`);
    const total = savingsTotals(entries);
    const transfer = moved.get(id ?? '') ?? 0n;
    // Net transfers and contributions can exceed the safe range when combined.
    const adjusted = BigInt(total.net ?? 0) + transfer;
    const net =
      transfer === 0n
        ? total.net
        : Number.isSafeInteger(Number(adjusted))
          ? Number(adjusted)
          : adjusted;
    return { id, label, total: { ...total, net }, transfer };
  });
}

export function allSavings(
  entries: readonly SavingsEntry[],
  currency: Currency,
  destinations: readonly Account[] = [],
) {
  const activity = entries
    .filter((r) => r.currency === currency)
    .sort((a, b) => a.month.localeCompare(b.month));
  const rows = activity.filter((r) => r.kind !== 'transfer');
  const totals = savingsTotals(rows);
  const { names } = savingsLabels(destinations, activity);
  const sources = groupEntries(activity, 'holding_id', names)
    .flatMap(({ id, label, total }) => (total.net === null ? [] : [{ id, label, net: total.net }]))
    .sort((a, b) => (a.net > b.net ? -1 : a.net < b.net ? 1 : 0));
  const positive = sources.reduce((sum, r) => sum + Math.max(0, Number(r.net)), 0);
  const ranked = sources.map((r) => ({
    ...r,
    width: positive > 0 ? (Math.max(0, Number(r.net)) * 100) / positive : 0,
  }));
  return {
    ...totals,
    contributed: reportedContribution(rows, totals),
    rows,
    start: rows[0]?.month,
    sources: ranked,
  };
}

function period(rows: SavingsEntry[], labels: Map<string, string>) {
  const total = savingsTotals(rows);
  return {
    rows,
    total,
    contributed: reportedContribution(rows, total),
    destinations: groupEntries(rows, 'holding_id', labels),
    purposes: groupEntries(rows, 'purpose', labels),
  };
}

export function savingsSummary(
  entries: SavingsEntry[],
  month: string,
  currency: Currency,
  destinations: readonly Account[] = [],
) {
  const year = entries.filter(
    (row) => row.currency === currency && row.month.slice(0, 4) === month.slice(0, 4),
  );
  const { labels, movement } = savingsLabels(destinations, entries);
  return {
    currency,
    labels,
    movement,
    month: period(
      year.filter((row) => row.month.slice(0, 7) === month.slice(0, 7)),
      labels,
    ),
    year: period(year, labels),
  };
}
