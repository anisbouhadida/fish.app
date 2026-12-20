import { inject, Injectable } from '@angular/core';
import { SupabaseClient } from '../shared/supabase-client';
import { checkedAmount, Currency } from '../shared/money';
import type { Database } from '../shared/database.types';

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
type Balance = Database['public']['Functions']['review_balances']['Returns'][number];

// The generated RPC result doesn't express nullable columns.
export type Holding = Omit<
  Balance,
  'currency' | 'category' | 'due' | 'institution' | 'account_type' | 'review_date' | 'saved_at'
> & {
  category: Category;
  currency: Currency;
  due: number | null;
  institution: string | null;
  account_type: string | null;
  review_date: string | null;
  saved_at: string | null;
};

export type ReviewItem = {
  holding_id?: string;
  entry_id?: string;
  name?: string;
  category?: Category;
  currency?: Currency;
  institution?: string;
  account_type?: string;
  valuation_date?: string;
  amount?: number;
  due?: number | null;
};

export class ReviewValidationError extends Error {}

function toHolding(row: Balance): Holding {
  checkedAmount(row.amount);
  if (row.due != null) checkedAmount(row.due);
  if (
    !Object.hasOwn(categories, row.category) ||
    (row.currency !== 'EUR' && row.currency !== 'DZD')
  ) {
    throw new Error('Unknown holding category or currency.');
  }
  return { ...row, category: row.category as Category, currency: row.currency };
}

// Scope retry state to the open review, so drafts expire on sign-out.
@Injectable()
export class ReviewService {
  private readonly client = inject(SupabaseClient).client;
  private pending?: { payload: string; id: string };

  async load(date: string, reviewId?: string): Promise<Holding[]> {
    if (!this.client) throw new Error('Supabase is not configured.');
    const { data, error } = await this.client.rpc('review_balances', {
      p_date: date,
      p_review_id: reviewId,
    });
    if (error) throw error;
    return data.map(toHolding);
  }

  async save(date: string, items: ReviewItem[]): Promise<string> {
    if (!this.client) throw new Error('Supabase is not configured.');
    const payload = JSON.stringify([date, items]);
    if (payload !== this.pending?.payload) this.pending = { payload, id: crypto.randomUUID() };
    const { data, error } = await this.client.rpc('save_review', {
      p_date: date,
      p_items: items,
      p_request_id: this.pending.id,
    });
    if (error?.message === 'Carried balance has changed. Reload the review.') {
      throw new ReviewValidationError(
        'A balance changed in another review. Reload to see the latest values before saving.',
      );
    }
    if (error?.message === 'Total exceeds the supported amount') {
      throw new ReviewValidationError(
        'Check amounts for extra digits. Each currency’s assets and debts must each total 90071992547409.91 or less.',
      );
    }
    if (error) throw error;
    this.pending = undefined;
    return data;
  }
}
