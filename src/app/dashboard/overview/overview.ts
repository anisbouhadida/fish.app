import { DatePipe } from '@angular/common';
import { Component, computed, inject, linkedSignal, resource, signal } from '@angular/core';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { BudgetService } from '../../budget/budget-service';
import { SavingsReport } from '../../budget/savings-report';
import { currentMonth, previousMonth, validMonth, spendingLines } from '../../budget/budget-model';
import { compareBudget, varianceLabel } from '../../shared/budget-comparison';
import { paycheck } from '../../shared/paycheck';
import { MatButtonModule } from '@angular/material/button';
import { RouterLink } from '@angular/router';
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
  protected readonly currency = linkedSignal<Currency>(() => this.currencies()[0] ?? 'EUR');
  protected readonly points = computed(() => timeline(this.snapshots(), this.currency()));
  protected readonly recentFirst = computed(() => [...this.points()].reverse());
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
  protected selectMonth(value: string) {
    if (validMonth(value)) this.selected.set(value);
    this.month.setValue(this.selected());
  }
}
