import { DatePipe } from '@angular/common';
import { Component, computed, inject, resource, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { BudgetService } from '../../budget/budget-service';
import { SavingsReport } from '../../budget/savings-report';
import { currentMonth, previousMonth, validMonth, spendingLines } from '../../budget/budget-model';
import { compareBudget, varianceLabel } from '../../shared/budget-comparison';
import { paycheck } from '../../shared/paycheck';
import { MatButtonModule } from '@angular/material/button';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { FinanceChart } from '../../shared/finance-chart';
import { displayMoney, type Currency } from '../../shared/money';
import { timeline } from '../../shared/review-comparison';
import { HistoryService } from '../history-service';
import { Breakdown } from './breakdown';

import { PageHeading } from '../../shared/page-heading';

@Component({
  imports: [
    PageHeading,
    RouterLink,
    MatButtonModule,
    DatePipe,
    FinanceChart,
    Breakdown,
    ReactiveFormsModule,
    SavingsReport,
  ],
  providers: [BudgetService],
  selector: 'app-overview',
  templateUrl: './overview.html',
  styleUrl: './overview.scss',
})
export class Overview {
  private readonly service = inject(HistoryService);
  protected readonly history = resource({
    params: () => this.service.revision(),
    loader: () => this.service.load(),
  });
  private readonly snapshots = computed(() =>
    this.history.hasValue() ? this.history.value() : [],
  );
  protected readonly currencies = computed(() => {
    const available = new Set(
      this.snapshots().flatMap((snapshot) => snapshot.items.map((item) => item.currency)),
    );
    return (['EUR', 'DZD'] as const).filter((currency) => available.has(currency));
  });
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  protected readonly currencyChoices = ['EUR', 'DZD'] as const;
  private readonly requestedCurrency = signal<Currency | null>(null);
  protected readonly currency = computed(
    () => this.requestedCurrency() ?? this.currencies()[0] ?? 'EUR',
  );
  protected readonly zero = 0n;
  protected readonly points = computed(() => timeline(this.snapshots(), this.currency()));
  protected readonly recentFirst = computed(() => {
    // Number same-day saves in chronological order, even if timestamps coincide.
    let ordinal = 0;
    return this.points()
      .map((point, index, points) => {
        const date = point.snapshot.date;
        ordinal = points[index - 1]?.snapshot.date === date ? ordinal + 1 : 1;
        const repeated = ordinal > 1 || points[index + 1]?.snapshot.date === date;
        return { ...point, suffix: repeated ? ' · Review ' + ordinal : '' };
      })
      .reverse();
  });
  protected readonly latest = computed(() => this.recentFirst().find((point) => point.totals));
  protected readonly money = displayMoney;
  private readonly budgets = inject(BudgetService);
  protected readonly month = new FormControl(currentMonth(), { nonNullable: true });
  protected readonly selected = signal(this.month.value);
  protected readonly lastMonth = previousMonth(currentMonth());
  protected readonly variance = varianceLabel;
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
      return { plan, pay, comparison: compareBudget(spendingLines(plan.lines)) };
    },
  });
  constructor() {
    this.route.queryParamMap.pipe(takeUntilDestroyed()).subscribe((params) => {
      const currency = params.get('currency');
      this.requestedCurrency.set(currency === 'EUR' || currency === 'DZD' ? currency : null);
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
