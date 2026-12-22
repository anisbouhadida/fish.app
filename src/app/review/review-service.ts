import { inject, Injectable } from '@angular/core';
import { SupabaseClient } from '../shared/supabase-client';
import { checkedAmount, Currency } from '../shared/money';
import type { Database } from '../shared/database.types';
import { readPages } from '../shared/read-pages';

import { Category, checkClassification } from '../shared/holding-category';
type Balance = Database['public']['Functions']['review_balances']['Returns'][number];
type HistoryEntry = Database['public']['Functions']['balance_history']['Returns'][number];

// The generated RPC result doesn't express nullable columns.
export type Holding = Omit<
  Balance,
  | 'currency'
  | 'category'
  | 'due'
  | 'institution'
  | 'account_type'
  | 'review_date'
  | 'saved_at'
  | 'entry_id'
  | 'amount'
  | 'valuation_date'
> & {
  amount: number | null;
  entry_id: string | null;
  valuation_date: string | null;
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
  is_closure?: boolean;
  name?: string;
  category?: Category;
  currency?: Currency;
  institution?: string;
  account_type?: string;
  valuation_date?: string;
  amount?: number;
  due?: number | null;
};

export class ReviewValidationError extends Error {
  constructor(
    message: string,
    readonly field?: 'closure',
  ) {
    super(message);
  }
}

function toHolding(row: Balance): Holding {
  if (row.amount !== null) checkedAmount(row.amount);
  if (row.due != null) checkedAmount(row.due);
  return { ...row, ...checkClassification(row.category, row.currency) };
}

// Scope retry state to the open review, so drafts expire on sign-out.
@Injectable()
export class ReviewService {
  private readonly client = inject(SupabaseClient).client;
  private pending?: { payload: string; id: string; draft: string };

  async load(date: string, reviewId?: string): Promise<Holding[]> {
    const client = this.client;
    if (!client) throw new Error('Supabase is not configured.');
    const data = await readPages<Balance>((from, to) =>
      client
        .rpc(
          'review_balances',
          {
            p_date: date,
            p_review_id: reviewId,
          },
          { count: 'exact' },
        )
        .range(from, to),
    );
    return data.map(toHolding);
  }

  async history(holdingId: string) {
    const client = this.client;
    if (!client) throw new Error('Supabase is not configured.');
    const rows = await readPages<HistoryEntry>((from, to) =>
      client
        .rpc('balance_history', { p_holding_id: holdingId }, { count: 'exact' })
        .range(from, to),
    );
    return rows.map((row) => ({
      ...row,
      previous_amount: row.previous_amount === null ? null : checkedAmount(row.previous_amount),
      amount: checkedAmount(row.amount),
    }));
  }

  async save(date: string, items: ReviewItem[], expected: string[] = []): Promise<string> {
    if (!this.client) throw new Error('Supabase is not configured.');
    const payload = JSON.stringify([date, items, expected]);
    if (payload !== this.pending?.payload) {
      this.pending = {
        payload,
        id: crypto.randomUUID(),
        draft: this.pending?.draft ?? crypto.randomUUID(),
      };
    }
    const { data, error } = await this.client.rpc('save_review', {
      p_date: date,
      p_items: items,
      p_expected_entries: expected,
      p_request_id: this.pending.id,
      p_draft_id: this.pending.draft,
    });
    if (error?.message === 'Draft already saved') {
      throw new ReviewValidationError(
        'The earlier save succeeded. Reload the review before applying your changes.',
      );
    }
    if (
      error?.message === 'Carried balance has changed. Reload the review.' ||
      error?.message === 'Checklist changed. Reload the review.'
    ) {
      throw new ReviewValidationError(
        'A balance changed in another review. Reload to see the latest values before saving.',
      );
    }
    if (error?.message === 'Closure conflicts with savings activity') {
      throw new ReviewValidationError(
        'A holding must stay open through its last month of recorded savings. Check the closure date.',
        'closure',
      );
    }
    if (error?.message === 'Invalid closure') {
      throw new ReviewValidationError(
        'Check that each closure follows the latest balance and any repaid debt is zero. A later update or closure may already exist.',
        'closure',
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
