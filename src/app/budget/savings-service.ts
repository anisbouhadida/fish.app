import { inject, Service } from '@angular/core';
import type { Database } from '../shared/database.types';
import type { HoldingDetails } from '../shared/holding-details';
import { checkClassification, type Category } from '../shared/holding-category';
import { checkedAmount, type Currency } from '../shared/money';
import { readPages } from '../shared/read-pages';
import { savingsKinds, type SavingsEntry, type SavingsKind } from '../shared/savings';
import { SupabaseClient } from '../shared/supabase-client';

type Functions = Database['public']['Functions'];
type Activity = Functions['savings_activity']['Returns'][number];
type DestinationRow = Functions['savings_destinations']['Returns'][number];

export interface Destination extends HoldingDetails {
  holding_id: string;
  name: string;
  currency: Currency;
  category: Category;
  institution: string | null;
  account_type: string | null;
}
export type SavingsDraft = Pick<
  SavingsEntry,
  'id' | 'month' | 'holding_id' | 'currency' | 'kind' | 'amount' | 'purpose'
>;

export class SavingsError extends Error {
  constructor(
    message: string,
    readonly committed = false,
  ) {
    super(message);
  }
}

@Service()
export class SavingsService {
  private readonly client = inject(SupabaseClient).client;

  async destinations(month: string): Promise<Destination[]> {
    const client = this.client;
    if (!client) throw new Error('Supabase is not configured.');
    const data = await readPages<DestinationRow>((from, to) =>
      client.rpc('savings_destinations', { p_month: month }, { count: 'exact' }).range(from, to),
    );
    return data.map((row) => ({ ...row, ...checkClassification(row.category, row.currency) }));
  }

  async activity(month: string): Promise<SavingsEntry[]> {
    const client = this.client;
    if (!client) throw new Error('Supabase is not configured.');
    const data = await readPages<Activity>((from, to) =>
      client.rpc('savings_activity', { p_month: month }, { count: 'exact' }).range(from, to),
    );
    return data.map((row) => {
      if (!Object.hasOwn(savingsKinds, row.kind)) throw new Error('Unknown savings activity.');
      return {
        ...row,
        ...checkClassification(row.category, row.currency),
        kind: row.kind as SavingsKind,
        amount: checkedAmount(row.amount),
      };
    });
  }

  async save(entry: SavingsDraft) {
    if (!this.client) throw new Error('Supabase is not configured.');
    const { data, error } = await this.client.rpc('save_savings_entry', {
      p_id: entry.id,
      p_month: entry.month,
      p_holding_id: entry.holding_id,
      p_currency: entry.currency,
      p_kind: entry.kind,
      p_amount: entry.amount,
      p_purpose: entry.purpose ?? undefined,
    });
    if (error?.message === 'Invalid savings destination')
      throw new SavingsError('Choose a destination open at the end of this month.');
    if (error?.message === 'Total exceeds the supported amount')
      throw new SavingsError('This entry exceeds the supported yearly total. Check the amount.');
    if (error?.message === 'Savings entry already used')
      throw new SavingsError(
        'The earlier entry was saved. Check the recorded activity before starting another entry.',
        true,
      );
    if (error || data !== entry.id) throw error ?? new Error('Unconfirmed entry.');
  }
}
