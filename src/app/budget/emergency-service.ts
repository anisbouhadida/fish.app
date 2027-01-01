import { inject, Service } from '@angular/core';
import type { Database, Json } from '../shared/database.types';
import type { ReservePortion } from '../shared/emergency-fund';
import type { BaselineMethod, ExpenseMonth } from '../shared/expense-baseline';
import { checkedAmount, type Currency } from '../shared/money';
import { readPages } from '../shared/read-pages';
import { SupabaseClient } from '../shared/supabase-client';
import type { MonthlyPlan } from './budget-model';
import { budgetLine } from './budget-service';

type Functions = Database['public']['Functions'];
type HistoryRow = Functions['expense_history']['Returns'][number];
export type FundRequest = Functions['save_emergency_fund']['Args'];
export interface FundSettings {
  version: number;
  plan_version: number;
  method: BaselineMethod;
  target_months: number;
  categories: string[];
  as_of: string;
  holdings: (ReservePortion & {
    name: string;
    valuation_date: string;
    institution: string | null;
    account_type: string | null;
  })[];
  history: ExpenseMonth[];
}
export class FundConflict extends Error {}

function holding(row: Json, currency: Currency): FundSettings['holdings'][number] {
  if (!row || typeof row !== 'object' || Array.isArray(row)) throw new Error('Invalid holding.');
  const {
    holding_id,
    name,
    category,
    balance,
    reserved,
    valuation_date,
    closed_on,
    institution,
    account_type,
  } = row;
  if (
    typeof holding_id !== 'string' ||
    typeof name !== 'string' ||
    (category !== 'bank' && category !== 'cash') ||
    typeof balance !== 'number' ||
    typeof reserved !== 'number' ||
    typeof valuation_date !== 'string' ||
    (closed_on !== null && typeof closed_on !== 'string') ||
    (institution !== null && typeof institution !== 'string') ||
    (account_type !== null && typeof account_type !== 'string')
  )
    throw new Error('Invalid reserve balance.');
  return {
    holding_id,
    name,
    category,
    currency,
    balance: checkedAmount(balance),
    reserved: checkedAmount(reserved),
    valuation_date,
    closed_on,
    institution,
    account_type,
  };
}

@Service()
export class EmergencyService {
  private readonly client = inject(SupabaseClient).client;
  private readonly timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone;

  async load(plan: MonthlyPlan): Promise<FundSettings> {
    const client = this.client;
    if (!client) throw new Error('Supabase is not configured.');
    const [{ data, error }, rows] = await Promise.all([
      client
        .rpc('get_emergency_fund', {
          p_currency: plan.currency,
          p_month: plan.month,
          p_time_zone: this.timeZone,
        })
        .single(),
      readPages<HistoryRow>((from, to) =>
        client.rpc('expense_history', { p_month: plan.month }, { count: 'exact' }).range(from, to),
      ),
    ]);
    if (error) throw error;
    if (!Array.isArray(data.holdings) || (data.method !== 'plan' && data.method !== 'median'))
      throw new Error('Invalid settings.');
    return {
      ...data,
      method: data.method,
      holdings: data.holdings.map((row) => holding(row, plan.currency)),
      history: rows.map(({ month, currency, lines }) => {
        if ((currency !== 'EUR' && currency !== 'DZD') || !Array.isArray(lines))
          throw new Error('Invalid expense history.');
        return { month, currency, lines: lines.map(budgetLine) };
      }),
    };
  }

  async save(request: FundRequest) {
    if (!this.client) throw new Error('Supabase is not configured.');
    const { data, error } = await this.client.rpc('save_emergency_fund', {
      ...request,
      p_time_zone: this.timeZone,
    });
    if (error?.message === 'Invalid reserve portion')
      throw new FundConflict(
        $localize`A balance changed. Reload and check the accessible amounts.`,
      );
    if (
      error &&
      [
        'Emergency settings changed. Reload.',
        'Budget changed. Reload the month.',
        'Invalid expense selection',
        'Emergency request already used',
      ].includes(error.message)
    ) {
      throw new FundConflict(
        $localize`The plan or fund settings changed. Reload before saving again.`,
      );
    }
    if (error || data !== request.p_version + 1) throw error ?? new Error('Save unconfirmed.');
    return data;
  }
}
