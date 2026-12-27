import { DatePipe } from '@angular/common';
import { Component, computed, input, output, type Resource } from '@angular/core';
import { RouterLink } from '@angular/router';
import { plannedSavings, type MonthlyPlan } from '../../budget/budget-model';
import { SilkState } from '../../shared/silk-state';
import { MatButtonModule } from '@angular/material/button';
import type { Currency } from '../../shared/money';
import { savingsTotals, type SavingsEntry } from '../../shared/savings';
import { PlanProgress } from './plan-progress';

// Calculate inside the read so an invalid aggregate uses the same recovery path as a failed request.
export function savingsForOverview(entries: readonly SavingsEntry[], month: string) {
  const net = new Map<Currency, number | null>();
  for (const currency of ['EUR', 'DZD'] as const) {
    const rows = entries.filter(
      (entry) => entry.currency === currency && entry.month.slice(0, 7) === month,
    );
    if (rows.length) net.set(currency, savingsTotals(rows).net);
  }
  return { net, hasActivity: entries.length > 0 };
}

@Component({
  selector: 'app-savings-snapshot',
  imports: [DatePipe, RouterLink, PlanProgress, SilkState, MatButtonModule],
  templateUrl: './savings-snapshot.html',
  styleUrl: './savings-snapshot.scss',
})
export class SavingsSnapshot {
  readonly month = input.required<string>();
  readonly plan = input.required<MonthlyPlan | null>();
  readonly savings = input.required<Resource<ReturnType<typeof savingsForOverview> | undefined>>();
  readonly illustrated = input.required<boolean>();
  readonly retry = output<void>();
  protected readonly rows = computed(() => {
    const plan = this.plan();
    const totals = this.savings().value()?.net;
    const currencies: Currency[] = plan?.currency === 'DZD' ? ['DZD', 'EUR'] : ['EUR', 'DZD'];
    return currencies.flatMap((currency) => {
      const planned = plannedSavings(plan, currency);
      if (!totals?.has(currency) && planned === null) return [];
      return [{ currency, net: totals?.get(currency) ?? null, planned }];
    });
  });
}
