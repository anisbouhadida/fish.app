import { inject, Service, signal } from '@angular/core';
import { SupabaseClient } from '../shared/supabase-client';
import type { Database } from '../shared/database.types';
import { checkClassification } from '../shared/holding-category';
import { checkedAmount } from '../shared/money';
import { readPages } from '../shared/read-pages';
import type { Snapshot } from '../shared/review-comparison';

type HistoryRow = Database['public']['Functions']['review_history']['Returns'][number];

@Service()
export class HistoryService {
  private readonly client = inject(SupabaseClient).client;
  readonly revision = signal(0);

  async load(): Promise<Snapshot[]> {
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
        valuation_date: row.valuation_date,
        carried: row.carried,
        is_closure: row.is_closure,
        amount: checkedAmount(row.amount),
        due: row.due === null ? null : checkedAmount(row.due),
        ...checkClassification(row.category, row.currency),
      });
    }
    return [...snapshots.values()];
  }
}
