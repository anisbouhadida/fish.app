import { inject, Injectable } from '@angular/core';
import { SupabaseClient } from '../shared/supabase-client';
import { checkedGoldWeight } from '../shared/gold-weight';
import { checkedAmount, Currency } from '../shared/money';
import type { Database, Json } from '../shared/database.types';
import { readPages } from '../shared/read-pages';

import { Category, checkClassification } from '../shared/holding-category';
type Balance = Database['public']['Functions']['review_balances']['Returns'][number];
type HistoryEntry = Database['public']['Functions']['ledger_balance_history']['Returns'][number];

// The generated RPC result doesn't express nullable columns.
export type Holding = Omit<
  Balance,
  | 'currency'
  | 'category'
  | 'due'
  | 'weight_mg'
  | 'bank_account_type'
  | 'investment_holding_type'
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
  weight_mg?: number | null;
  institution: string | null;
  account_type: string | null;
  bank_account_type?: string | null;
  investment_holding_type?: string | null;
  review_date: string | null;
  saved_at: string | null;
};

export type ReviewItem = {
  holding_id?: string;
  expected_entry_id?: string | null;
  expected_date_entry_id?: string | null;
  confirmed_unchanged?: boolean;
  is_closure?: boolean;
  name?: string;
  category?: Category;
  currency?: Currency;
  institution?: string;
  account_type?: string;
  bank_account_type?: string;
  investment_holding_type?: string;
  valuation_date?: string;
  amount?: number;
  due?: number | null;
  weight_mg?: number | null;
  confirmed_weight?: boolean;
};

export class ReviewValidationError extends Error {
  constructor(
    message: string,
    readonly field?: 'closure' | 'stale' | 'request',
  ) {
    super(message);
  }
}

function toHolding(row: Balance): Holding {
  if (row.amount !== null) checkedAmount(row.amount);
  if (row.due != null) checkedAmount(row.due);
  return {
    ...row,
    ...checkClassification(row.category, row.currency),
    weight_mg: row.weight_mg == null ? null : checkedGoldWeight(row.weight_mg),
  };
}

interface HoldingSaveOutcome {
  holding_id: string;
  entry_id: string;
  previous_net: number | null;
  resulting_net: number;
  affects_current: boolean;
}

function saveOutcome(data: Json): HoldingSaveOutcome {
  if (
    !data ||
    typeof data !== 'object' ||
    Array.isArray(data) ||
    typeof data['holding_id'] !== 'string' ||
    typeof data['entry_id'] !== 'string' ||
    (data['previous_net'] !== null &&
      (typeof data['previous_net'] !== 'number' || !Number.isSafeInteger(data['previous_net']))) ||
    typeof data['resulting_net'] !== 'number' ||
    !Number.isSafeInteger(data['resulting_net']) ||
    typeof data['affects_current'] !== 'boolean'
  )
    throw new Error('Invalid holding save response.');
  return {
    holding_id: data['holding_id'],
    entry_id: data['entry_id'],
    previous_net: data['previous_net'],
    resulting_net: data['resulting_net'],
    affects_current: data['affects_current'],
  };
}

// Review owns request IDs and draft state. This service handles owner-scoped RPCs.
@Injectable()
export class ReviewService {
  private readonly client = inject(SupabaseClient).client;

  async load(date: string, reviewId?: string): Promise<Holding[]> {
    const client = this.client;
    if (!client) throw new Error('Supabase is not configured.');
    const data = await readPages<Balance>((from, to) =>
      (reviewId
        ? client.rpc('review_balances', { p_date: date, p_review_id: reviewId }, { count: 'exact' })
        : client.rpc('holding_positions', { p_date: date }, { count: 'exact' })
      ).range(from, to),
    );
    return data.map(toHolding);
  }

  async history(holdingId: string) {
    const client = this.client;
    if (!client) throw new Error('Supabase is not configured.');
    const rows = await readPages<HistoryEntry>((from, to) =>
      client
        .rpc('ledger_balance_history', { p_holding_id: holdingId }, { count: 'exact' })
        .range(from, to),
    );
    return rows.map((row) => ({
      ...row,
      previous_amount: row.previous_amount === null ? null : checkedAmount(row.previous_amount),
      amount: checkedAmount(row.amount),
      weight_mg: row.weight_mg == null ? null : checkedGoldWeight(row.weight_mg),
    }));
  }

  async saveHolding(
    date: string,
    item: ReviewItem,
    requestId: string,
  ): Promise<HoldingSaveOutcome> {
    if (!this.client) throw new Error('Supabase is not configured.');
    const { data, error } = await this.client.rpc('save_holding', {
      p_today: date,
      p_item: item,
      p_request_id: requestId,
    });
    if (error?.message === 'Invalid gold weight') {
      throw new ReviewValidationError(
        $localize`Enter a positive weight in grams with up to three decimal places.`,
      );
    }
    if (error?.message === 'Confirm gold weight value') {
      throw new ReviewValidationError(
        $localize`Confirm the total value for the changed gold weight.`,
      );
    }
    if (error?.message === 'Invalid bank account details') {
      throw new ReviewValidationError(
        $localize`Choose an account type and enter the required bank details.`,
      );
    }
    if (error?.message === 'Invalid investment holding details') {
      throw new ReviewValidationError(
        $localize`Choose how the investment is held and enter the required details.`,
      );
    }
    if (
      error?.message === 'Invalid holding details' ||
      error?.message === 'Holding details cannot be changed'
    ) {
      throw new ReviewValidationError($localize`Check the holding details and try again.`);
    }
    if (error?.message === 'Holding balance changed') {
      throw new ReviewValidationError(
        $localize`This holding changed. Check the latest balance before saving again.`,
        'stale',
      );
    }
    if (error?.message === 'Closure conflicts with savings activity') {
      throw new ReviewValidationError(
        $localize`A holding must stay open through its last month of recorded savings. Check the closure date.`,
        'closure',
      );
    }
    if (error?.message === 'Invalid closure') {
      throw new ReviewValidationError(
        $localize`Check the closure date and final balance. A later valuation or closure may already exist.`,
        'closure',
      );
    }
    if (error?.message === 'Confirm unchanged balance') {
      throw new ReviewValidationError($localize`Confirm the unchanged balance before saving.`);
    }
    if (error?.message === 'Total exceeds the supported amount') {
      throw new ReviewValidationError($localize`The total exceeds the supported amount.`);
    }
    if (error?.message === 'Request ID already used for a different holding') {
      throw new ReviewValidationError(
        $localize`The earlier save succeeded. Choose Cancel to refresh the saved balance.`,
        'request',
      );
    }
    if (error?.message === 'Holding save cancelled') {
      throw new ReviewValidationError(
        $localize`This request was cancelled. Choose Cancel to close the editor.`,
        'request',
      );
    }
    if (
      error?.message === 'Invalid holding' ||
      error?.message === 'Invalid holding valuation' ||
      (error?.code && /^(22|23)[0-9A-Z]{3}$/.test(error.code))
    ) {
      throw new ReviewValidationError(
        $localize`Check the holding details and valuation, then save again.`,
      );
    }
    if (error) throw error;
    return saveOutcome(data);
  }

  async cancelHolding(requestId: string): Promise<HoldingSaveOutcome | null> {
    if (!this.client) throw new Error('Supabase is not configured.');
    const { data, error } = await this.client.rpc('cancel_holding_save', {
      p_request_id: requestId,
    });
    if (error) throw error;
    return data === null ? null : saveOutcome(data);
  }
}
