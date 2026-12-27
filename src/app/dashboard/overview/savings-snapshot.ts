import { DatePipe } from '@angular/common';
import { Component, inject, input, resource } from '@angular/core';
import { RouterLink } from '@angular/router';
import { plannedSavings, type MonthlyPlan } from '../../budget/budget-model';
import { SavingsService } from '../../budget/savings-service';
import type { Currency } from '../../shared/money';
import { savingsTotals } from '../../shared/savings';
import { PlanProgress } from './plan-progress';

@Component({
  selector: 'app-savings-snapshot',
  imports: [DatePipe, RouterLink, PlanProgress],
  templateUrl: './savings-snapshot.html',
  styleUrl: './savings-snapshot.scss',
})
export class SavingsSnapshot {
  readonly month = input.required<string>();
  readonly plan = input.required<MonthlyPlan | null>();
  private readonly service = inject(SavingsService);
  protected readonly savings = resource({
    params: () => ({ month: this.month(), plan: this.plan() }),
    loader: async ({ params: { month, plan } }) => {
      const entries = await this.service.activity(month + '-01');
      const currencies: Currency[] = plan?.currency === 'DZD' ? ['DZD', 'EUR'] : ['EUR', 'DZD'];
      return currencies.flatMap((currency) => {
        const rows = entries.filter(
          (entry) => entry.currency === currency && entry.month.slice(0, 7) === month,
        );
        const planned = plannedSavings(plan, currency);
        if (!rows.length && planned === null) return [];
        const { net } = savingsTotals(rows);
        return [{ currency, net, planned }];
      });
    },
  });
}
