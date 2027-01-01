import { historyDate } from '../dashboard/history-service';
import { inject, Service } from '@angular/core';
import type { Database } from '../shared/database.types';
import type { HoldingDetails } from '../shared/holding-details';
import { checkClassification, type Category } from '../shared/holding-category';
import { checkedAmount, type Currency } from '../shared/money';
import { readPages } from '../shared/read-pages';
import { savingsKinds, type SavingsEntry, type SavingsKind } from '../shared/savings';
import { SupabaseClient } from '../shared/supabase-client';

type Functions = Database['public']['Functions'];
type Activity = Functions['savings_ledger']['Returns'][number];
type DestinationRow = Functions['savings_accounts']['Returns'][number];

export interface Destination extends HoldingDetails {
  holding_id: string;
  name: string;
  amount: number;
  currency: Currency;
  category: Category;
  institution: string | null;
  account_type: string | null;
}
export type SavingsDraft = Pick<
  SavingsEntry,
  'id' | 'month' | 'holding_id' | 'currency' | 'source_id' | 'kind' | 'amount' | 'purpose'
>;

interface Impact {
  month: string;
  before: number | null;
  after: number | null;
}

export interface SavingsImpact {
  id: string;
  version: number;
  balances: (Impact & { holding_id: string; name: string })[];
  budgets: (Impact & { hasPlan: boolean })[];
}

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
      client
        .rpc('savings_accounts', { p_month: month, p_today: historyDate() }, { count: 'exact' })
        .range(from, to),
    );
    return data.map((row) => ({
      ...row,
      amount: checkedAmount(row.amount),
      ...checkClassification(row.category, row.currency),
    }));
  }

  allActivity() {
    return this.readLedger();
  }

  activity(month: string) {
    return this.readLedger(month);
  }

  private async readLedger(month?: string): Promise<SavingsEntry[]> {
    const client = this.client;
    if (!client) throw new Error('Supabase is not configured.');
    const data = await readPages<Activity>((from, to) =>
      client.rpc('savings_ledger', { p_month: month }, { count: 'exact' }).range(from, to),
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

  save(entry: SavingsDraft) {
    return this.change(entry.id, entry.id, 0, entry, false);
  }

  correct(requestId: string, original: SavingsEntry, draft: SavingsDraft | null, preview: boolean) {
    if (!original.version)
      throw new SavingsError($localize`Reload the activity before editing this entry.`);
    return this.change(requestId, original.id, original.version, draft, preview);
  }

  private async change(
    requestId: string,
    id: string,
    version: number,
    draft: SavingsDraft | null,
    preview: boolean,
  ): Promise<SavingsImpact> {
    if (!this.client) throw new Error('Supabase is not configured.');
    const { data, error } = await this.client.rpc('change_savings_entry', {
      p_request_id: requestId,
      p_id: id,
      p_version: version,
      p_today: historyDate(),
      p_preview: preview,
      p_entry: draft
        ? {
            month: draft.month,
            holding_id: draft.holding_id,
            source_id: draft.source_id ?? null,
            currency: draft.currency,
            kind: draft.kind,
            amount: draft.amount,
            purpose: draft.purpose,
          }
        : {},
    });
    switch (error?.message) {
      case 'Invalid savings destination':
        throw new SavingsError($localize`Choose an account open for the selected month.`);
      case 'Choose two different accounts':
        throw new SavingsError($localize`Choose two different accounts.`);
      case 'Insufficient balance':
        throw new SavingsError($localize`The account balance is too low for this change.`);
      case 'Invalid savings entry':
        throw new SavingsError($localize`Check the month, account and amount.`);
      case 'Total exceeds the supported amount':
        throw new SavingsError(
          $localize`This entry exceeds the supported total. Check the amount.`,
        );
      case 'Savings entry changed':
        throw new SavingsError(
          $localize`This entry has changed. Reload the activity before editing it.`,
          true,
        );
      case 'Savings request already used':
      case 'Savings entry already used':
        throw new SavingsError(
          $localize`The earlier change was saved. Check the recorded activity before making another change.`,
          true,
        );
    }
    if (error) throw error;
    const impact = data as unknown as SavingsImpact;
    if (impact?.id !== id || !Array.isArray(impact.balances) || !Array.isArray(impact.budgets))
      throw new Error('Unconfirmed savings change.');
    return impact;
  }
}
