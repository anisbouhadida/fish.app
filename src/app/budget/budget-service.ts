import { inject, Injectable } from '@angular/core';
import { Database, Json } from '../shared/database.types';
import { checkedAmount } from '../shared/money';
import { budgetTargets, TargetSplit } from '../shared/budget-targets';
import { SupabaseClient } from '../shared/supabase-client';
import {
  canStartPlan,
  allocationKinds,
  AllocationKind,
  BudgetLine,
  MonthlyPlan,
} from './budget-model';

type BudgetRow = Database['public']['Functions']['get_budget']['Returns'][number];

function nullableAmount(value: Json | undefined): number | null {
  if (value === null) return null;
  if (typeof value !== 'number') throw new Error('Invalid budget amount.');
  return checkedAmount(value);
}

export function budgetLine(row: Json): BudgetLine {
  if (
    !row ||
    typeof row !== 'object' ||
    Array.isArray(row) ||
    typeof row['id'] !== 'string' ||
    typeof row['category_id'] !== 'string' ||
    typeof row['category'] !== 'string' ||
    typeof row['kind'] !== 'string' ||
    !Object.hasOwn(allocationKinds, row['kind']) ||
    typeof row['planned'] !== 'number'
  ) {
    throw new Error('Invalid allocation.');
  }
  return {
    id: row['id'],
    category_id: row['category_id'],
    category: row['category'],
    kind: row['kind'] as AllocationKind,
    planned: checkedAmount(row['planned']),
    actual: nullableAmount(row['actual']),
  };
}

function toPlan(row: BudgetRow): MonthlyPlan {
  if ((row.currency !== 'EUR' && row.currency !== 'DZD') || !Array.isArray(row.lines))
    throw new Error('Invalid monthly plan.');
  const targets = row.targets as TargetSplit | null;
  budgetTargets(null, targets);
  return {
    ...row,
    currency: row.currency,
    expected_pay: nullableAmount(row.expected_pay),
    received_pay: nullableAmount(row.received_pay),
    annual_tax: nullableAmount(row.annual_tax),
    targets,
    lines: row.lines.map(budgetLine),
  };
}

@Injectable()
export class BudgetService {
  private readonly client = inject(SupabaseClient).client;
  private pending?: { payload: string; request: string };

  async load(month: string): Promise<MonthlyPlan | null> {
    if (!this.client) throw new Error('Supabase is not configured.');
    const { data, error } = await this.client.rpc('get_budget', { p_month: month });
    if (error) throw error;
    return data.length ? toPlan(data[0]) : null;
  }

  async save(plan: MonthlyPlan): Promise<number> {
    if (!this.client) throw new Error('Supabase is not configured.');
    const { month, version, lines, ...header } = plan;
    if (!version && !canStartPlan(month)) throw new Error('Cannot start a plan in a past month.');
    const allocations = lines.map(({ id, category_id, category, kind, planned }) => ({
      id,
      ...(version === 0 && category_id ? { category_id } : {}),
      category,
      kind,
      planned,
    }));
    const payload = JSON.stringify([month, version, header, allocations]);
    if (this.pending?.payload !== payload) this.pending = { payload, request: crypto.randomUUID() };
    return this.saved(
      await this.client.rpc('save_budget', {
        p_month: month,
        p_version: version,
        p_request: this.pending.request,
        p_plan: header,
        p_lines: allocations,
      }),
    );
  }

  async report(
    month: string,
    version: number,
    changes: { id: string; actual: number | null }[],
  ): Promise<number> {
    if (!this.client) throw new Error('Supabase is not configured.');
    const payload = JSON.stringify([month, version, changes]);
    if (this.pending?.payload !== payload) this.pending = { payload, request: crypto.randomUUID() };
    return this.saved(
      await this.client.rpc('save_budget_actuals', {
        p_month: month,
        p_version: version,
        p_request: this.pending.request,
        p_changes: changes,
      }),
    );
  }

  private saved({ data, error }: { data: number | null; error: { message: string } | null }) {
    if (error) {
      if (error.message === 'Budget changed. Reload the month.') throw new BudgetConflict();
      if (error.message === 'Invalid source category') throw new BudgetConflict();
      throw error;
    }
    if (data === null) throw new Error('Missing saved version.');
    this.pending = undefined;
    return data;
  }
}

export class BudgetConflict extends Error {}
