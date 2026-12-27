import type { Currency } from './money';
import { netWorth, Valuation } from './net-worth';

export interface Snapshot {
  id: string;
  date: string;
  order: number;
  savedAt: string;
  items: Valuation[];
  daily?: boolean;
  current?: boolean;
  lastSave?: {
    previous: number | null;
    resulting: number;
    addedHolding?: string;
    addedHoldings?: string[];
  };
}

export function timeline(history: Snapshot[], currency: Currency) {
  const ordered = [...history].sort((a, b) => a.date.localeCompare(b.date) || a.order - b.order);
  let previous:
    { snapshot: Snapshot; totals: NonNullable<ReturnType<typeof netWorth>> } | undefined;
  return ordered.map((snapshot) => {
    const totals = netWorth(snapshot.items, currency);
    // A change between two safe signed totals can exceed Number.MAX_SAFE_INTEGER.
    const change =
      previous && totals
        ? {
            from: previous.snapshot.date,
            net: BigInt(totals.net) - BigInt(previous.totals.net),
            assets: BigInt(totals.assets) - BigInt(previous.totals.assets),
            liabilities: BigInt(totals.liabilities) - BigInt(previous.totals.liabilities),
          }
        : null;
    const known = new Set(previous?.snapshot.items.map((item) => item.holding_id));
    const added = change
      ? snapshot.items.filter(
          (item) => item.currency === currency && !item.is_closure && !known.has(item.holding_id),
        )
      : [];
    if (totals) previous = { snapshot, totals };
    return { snapshot, totals, change, added };
  });
}

export type HistoryPoint = ReturnType<typeof timeline>[number];
