import { NetWorthData } from '../net-worth-data';
import { DatePipe } from '@angular/common';
import { Component, inject, resource, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { BudgetService } from '../../budget/budget-service';
import { SavingsSnapshot } from './savings-snapshot';
import { PlanProgress } from './plan-progress';
import { currentMonth, previousMonth, validMonth, spendingLines } from '../../budget/budget-model';
import { compareBudget } from '../../shared/budget-comparison';
import { paycheck } from '../../shared/paycheck';
import { MatButtonModule } from '@angular/material/button';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { displayMoney, type Currency } from '../../shared/money';

import { PageHeading } from '../../shared/page-heading';

@Component({
  imports: [
    PageHeading,
    RouterLink,
    MatButtonModule,
    DatePipe,
    PlanProgress,
    ReactiveFormsModule,
    SavingsSnapshot,
  ],
  providers: [BudgetService],
  viewProviders: [NetWorthData],
  selector: 'app-overview',
  templateUrl: './overview.html',
  styleUrl: './overview.scss',
})
export class Overview {
  protected readonly worth = inject(NetWorthData);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  protected readonly zero = 0n;
  protected readonly money = displayMoney;
  private readonly budgets = inject(BudgetService);
  protected readonly month = new FormControl(currentMonth(), { nonNullable: true });
  protected readonly selected = signal(this.month.value);
  protected readonly lastMonth = previousMonth(currentMonth());
  protected readonly budget = resource({
    params: () => this.selected(),
    loader: async ({ params }) => {
      const plan = await this.budgets.load(params + '-01');
      if (!plan) return null;
      const pay = paycheck(
        plan.expected_pay,
        plan.received_pay,
        plan.annual_tax,
        plan.lines.map((line) => line.planned),
      );
      const expenses = spendingLines(plan.lines);
      const comparison = compareBudget(expenses);
      // The comparison includes only reported lines. A partial month has no progress bar.
      const spendingBudget =
        expenses.length && comparison.status !== 'Partial'
          ? expenses.reduce((sum, line) => sum + line.planned, 0)
          : null;
      return { plan, pay, comparison, spendingBudget };
    },
  });
  constructor() {
    this.route.queryParamMap.pipe(takeUntilDestroyed()).subscribe((params) => {
      const currency = params.get('currency');
      this.worth.requestedCurrency.set(currency === 'EUR' || currency === 'DZD' ? currency : null);
      const month = params.get('month');
      this.selected.set(validMonth(month) ? month : currentMonth());
      this.month.setValue(this.selected());
    });
  }

  protected selectCurrency(value: Currency) {
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { currency: value },
      queryParamsHandling: 'merge',
    });
  }

  protected selectMonth(value: string) {
    this.month.setValue(this.selected());
    if (validMonth(value))
      void this.router.navigate([], {
        relativeTo: this.route,
        queryParams: { month: value },
        queryParamsHandling: 'merge',
      });
  }
}
