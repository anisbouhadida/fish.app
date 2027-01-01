import { inject, Service, signal } from '@angular/core';
import { SupabaseClient } from '../shared/supabase-client';
import type { Database } from '../shared/database.types';
import { checkClassification } from '../shared/holding-category';
import { checkedGoldWeight } from '../shared/gold-weight';
import { checkedAmount } from '../shared/money';
import { readPages } from '../shared/read-pages';
import type { Snapshot } from '../shared/review-comparison';

type Position = Database['public']['Functions']['holding_positions']['Returns'][number];
type DailyRow = Database['public']['Functions']['ledger_daily_net_worth']['Returns'][number];
type HistoryRow = Database['public']['Functions']['review_history']['Returns'][number];

@Service()
export class HistoryService {
  private readonly client = inject(SupabaseClient).client;
  readonly revision = signal(0);

  async load(): Promise<Snapshot[]> {
    const date = historyDate();
    const [reviews, daily, positions] = await Promise.all([
      this.loadReviews(),
      this.loadDaily(date),
      this.loadPositions(date),
    ]);
    return combineSnapshots(reviews, daily, positions);
  }

  async loadReviews(): Promise<Snapshot[]> {
    const client = this.client;
    if (!client) throw new Error('Supabase is not configured.');
    const rows = await readPages<HistoryRow>((from, to) =>
      client.rpc('review_history', {}, { count: 'exact' }).range(from, to),
    );
    const snapshots = new Map<string, Snapshot>();
    for (const row of rows) {
      let snapshot = snapshots.get(row.review_id);
      if (!snapshot) {
        snapshot = {
          id: row.review_id,
          date: row.review_date,
          savedAt: row.saved_at,
          order: row.save_order,
          items: [],
        };
        snapshots.set(row.review_id, snapshot);
      }
      snapshot.items.push({
        holding_id: row.holding_id,
        name: row.name,
        institution: row.institution,
        account_type: row.account_type,
        bank_account_type: row.bank_account_type,
        investment_holding_type: row.investment_holding_type,
        valuation_date: row.valuation_date,
        carried: row.carried,
        is_closure: row.is_closure,
        amount: checkedAmount(row.amount),
        weight_mg: row.weight_mg == null ? null : checkedGoldWeight(row.weight_mg),
        due: row.due === null ? null : checkedAmount(row.due),
        ...checkClassification(row.category, row.currency),
      });
    }
    return [...snapshots.values()];
  }

  async loadDaily(today: string): Promise<Snapshot[]> {
    const client = this.client;
    if (!client) throw new Error('Supabase is not configured.');
    const snapshots = new Map<string, Snapshot>();
    const daily = await readPages<DailyRow>((from, to) =>
      client.rpc('ledger_daily_net_worth', { p_today: today }, { count: 'exact' }).range(from, to),
    );
    for (const row of daily) {
      const id = 'daily-' + row.currency + '-' + row.position_date;
      let snapshot = snapshots.get(id);
      if (!snapshot) {
        snapshot = {
          id,
          date: row.position_date,
          order: 0,
          savedAt: row.saved_at,
          daily: true,
          items: [],
          lastSave:
            row.resulting_net == null
              ? undefined
              : {
                  previous: row.previous_net,
                  resulting: row.resulting_net,
                  addedHolding: row.added_holding_id ?? undefined,
                  addedHoldings: row.added_holding_ids,
                },
        };
        snapshots.set(id, snapshot);
      }
      snapshot.items.push({
        holding_id: row.holding_id,
        name: row.name,
        institution: row.institution,
        account_type: row.account_type,
        bank_account_type: row.bank_account_type,
        investment_holding_type: row.investment_holding_type,
        valuation_date: row.valuation_date,
        carried: row.valuation_date < row.position_date,
        is_closure: row.is_closure,
        amount: checkedAmount(row.amount),
        weight_mg: row.weight_mg == null ? null : checkedGoldWeight(row.weight_mg),
        due: row.due == null ? null : checkedAmount(row.due),
        ...checkClassification(row.category, row.currency),
      });
    }
    return [...snapshots.values()];
  }

  async loadPositions(today: string): Promise<Snapshot[]> {
    const client = this.client;
    if (!client) throw new Error('Supabase is not configured.');
    const positions = await readPages<Position>((from, to) =>
      client.rpc('holding_positions', { p_date: today }, { count: 'exact' }).range(from, to),
    );
    const current = Object.fromEntries(
      (['EUR', 'DZD'] as const).map((currency) => [
        currency,
        {
          id: 'current-' + currency,
          date: today,
          savedAt: '',
          order: 0,
          current: true,
          items: [],
        } satisfies Snapshot,
      ]),
    ) as Record<string, Snapshot>;
    for (const row of positions) {
      if (row.amount == null) continue;
      const classification = checkClassification(row.category, row.currency);
      const position = current[classification.currency];
      position.items.push({
        holding_id: row.holding_id,
        name: row.name,
        institution: row.institution,
        account_type: row.account_type,
        bank_account_type: row.bank_account_type,
        investment_holding_type: row.investment_holding_type,
        valuation_date: row.valuation_date,
        carried: row.valuation_date < today,
        is_closure: row.is_closure,
        amount: checkedAmount(row.amount),
        weight_mg: row.weight_mg == null ? null : checkedGoldWeight(row.weight_mg),
        due: row.due == null ? null : checkedAmount(row.due),
        ...classification,
      });
      if (row.saved_at > position.savedAt) position.savedAt = row.saved_at;
    }
    return Object.values(current);
  }
}

export function historyDate(): string {
  const now = new Date();
  return [
    now.getFullYear(),
    String(now.getMonth() + 1).padStart(2, '0'),
    String(now.getDate()).padStart(2, '0'),
  ].join('-');
}

// A verified current position uses the same daily valuation as the chart after
// cutover. A saved receipt alone never establishes a current balance.
export function combineSnapshots(reviews: Snapshot[], daily: Snapshot[], positions: Snapshot[]) {
  const current = positions.map((position) => {
    const latest = daily
      .filter((row) => position.id === 'current-' + row.items[0]?.currency)
      .sort((a, b) => b.date.localeCompare(a.date))[0];
    if (!latest) return position;
    return {
      ...position,
      items: latest.items.map((item) => ({
        ...item,
        carried: item.valuation_date < position.date,
      })),
      savedAt: latest.savedAt,
    };
  });
  return [...reviews, ...daily, ...current];
}
