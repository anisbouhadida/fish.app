import { resourcePage, type PageRead } from '../../shared/page-read';
import { PendingAmount } from '../../shared/pending-amount';
import { NetWorthData } from '../net-worth-data';
import { DatePipe } from '@angular/common';
import {
  afterNextRender,
  Component,
  computed,
  inject,
  Injector,
  linkedSignal,
  resource,
  signal,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { OverviewLayout } from './overview-layout';
import { BudgetService } from '../../budget/budget-service';
import { SavingsService } from '../../budget/savings-service';
import { SavingsEntryDialog } from '../../budget/savings-entry-dialog';
import { actualSavings, allSavings } from '../../shared/savings';

import {
  currentMonth,
  plannedSavings,
  canStartPlan,
  validMonth,
  spendingLines,
} from '../../budget/budget-model';
import { compareBudget } from '../../shared/budget-comparison';
import { paycheck } from '../../shared/paycheck';
import { MatButtonModule } from '@angular/material/button';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { injectMoney } from '../../shared/money-display';
import { type Currency } from '../../shared/money';

import { DataHeading } from '../../shared/data-heading';
import { Unavailable } from '../../shared/unavailable';

@Component({
  imports: [
    DataHeading,
    PendingAmount,
    Unavailable,
    RouterLink,
    MatButtonModule,
    DatePipe,
    OverviewLayout,
    SavingsEntryDialog,
  ],
  providers: [BudgetService],
  viewProviders: [NetWorthData],
  selector: 'app-overview',
  host: { '(window:beforeunload)': 'beforeUnload($event)' },
  templateUrl: './overview.html',
  styleUrl: './overview.scss',
})
export class Overview {
  protected readonly text = {
    payNotEntered: $localize`Pay not entered`,
    overallocated: $localize`Overallocated`,
    fullyAllocated: $localize`Fully allocated`,
    leftToAllocate: $localize`Left to allocate`,
    plan: $localize`Plan `,
    startPlan: $localize`Start plan`,
    expectedPay: $localize`Expected pay`,
    receivedPay: $localize`Received pay`,
    pay: $localize`Pay`,
    notReported: $localize`Not reported`,
  };

  protected readonly worth = inject(NetWorthData);
  readonly navigationCurrency = this.worth.currency;
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  protected readonly zero = 0n;
  protected readonly money = injectMoney();
  private readonly budgets = inject(BudgetService);
  protected readonly selected = signal(currentMonth());
  protected readonly plannedSavings = plannedSavings;
  protected readonly canStart = computed(() => canStartPlan(this.selected()));
  protected readonly curve = computed(() => {
    const values = this.worth.chartPoints().map((point) => point.totals!.net);
    if (values.length < 2) return null;
    const low = Math.min(...values);
    const range = Math.max(...values) - low;
    return values
      .map((value, index) => {
        const x = (index * 480) / (values.length - 1);
        const y = range ? 61 - ((value - low) * 56) / range : 36;
        return (index ? 'L' : 'M') + x + ' ' + y;
      })
      .join(' ');
  });
  protected progressText(actual: number, planned: number) {
    return $localize`${Math.round((100 * actual) / planned)}:percent:% of plan`;
  }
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
  private readonly savingsService = inject(SavingsService);
  protected readonly savings = resource({
    loader: async () => {
      const entries = await this.savingsService.allActivity();
      // Keep invalid aggregate amounts inside the retryable savings read.
      return { entries, EUR: allSavings(entries, 'EUR'), DZD: allSavings(entries, 'DZD') };
    },
  });
  private readonly injector = inject(Injector);
  private readonly entry = viewChild(SavingsEntryDialog);
  protected readonly recording = signal(false);

  protected recordActivity() {
    this.recording.set(true);
    afterNextRender(() => this.entry()?.open(), { injector: this.injector });
  }

  protected activitySaved(layout: OverviewLayout) {
    this.recording.set(false);
    // A first contribution replaces the button that opened the dialog.
    layout.focusSavings();
    this.refreshBalances();
  }

  protected refreshBalances() {
    this.savings.reload();
    this.worth.history.reload();
  }

  hasPendingEdits() {
    return !!(this.entry()?.saving() || this.entry()?.dirty());
  }

  canLeave() {
    if (this.entry()?.saving()) return false;
    return (
      !this.entry()?.dirty() || window.confirm($localize`Discard unsaved changes to your savings?`)
    );
  }

  protected beforeUnload(event: BeforeUnloadEvent) {
    if (this.hasPendingEdits()) {
      event.preventDefault();
      event.returnValue = '';
    }
  }

  protected readonly all = computed(() =>
    this.savings.hasValue() ? this.savings.value()[this.worth.currency()] : null,
  );
  protected readonly monthlyContributions = computed(() => {
    if (!this.savings.hasValue()) return null;
    const plan = this.budget.hasValue() ? this.budget.value()?.plan : null;
    return actualSavings(
      this.savings.value().entries,
      this.selected(),
      plan?.currency ?? this.worth.currency(),
    );
  });
  private readonly reads = [this.worth.history, this.budget, this.savings] as const;
  private readonly read = resourcePage(
    () => $localize`your overview`,
    () => this.retry(),
    ...this.reads,
  );
  // An empty response alone can't distinguish a first visit from a slow
  // snapshot. Once open, keep the month control mounted through later reads.
  readonly pageRead = linkedSignal({
    source: this.read,
    computation: (read, previous): PageRead | null => {
      if (read || previous?.value === null) return read;
      if (
        this.reads.some((item) => item.isLoading()) &&
        !this.worth.currencies().length &&
        !(this.budget.hasValue() && this.budget.value()) &&
        !(this.savings.hasValue() && this.savings.value().entries.length)
      )
        return { subject: $localize`your overview`, phase: 'loading' };
      return null;
    },
  });
  protected readonly planState = computed(() =>
    this.budget.hasValue() ? null : this.budget.isLoading() ? 'loading' : 'unavailable',
  );
  protected readonly activityState = computed(() =>
    this.savings.hasValue() ? null : this.savings.isLoading() ? 'loading' : 'unavailable',
  );
  protected readonly partialFailure = computed(() => {
    if (this.reads.some((read) => read.status() === 'reloading')) return 'retrying';
    return this.reads.some((read) => read.error()) ? 'error' : null;
  });

  protected retry() {
    if (this.partialFailure() !== 'error') return;
    for (const read of this.reads) {
      if (read.error()) read.reload();
    }
  }

  // Describe the current view only. An empty month cannot prove the account is new.
  protected readonly emptyOverview = computed(
    () =>
      this.worth.history.hasValue() &&
      !this.worth.currencies().length &&
      this.budget.hasValue() &&
      !this.budget.value() &&
      this.savings.hasValue() &&
      !this.savings.value().entries.length,
  );

  constructor() {
    this.route.queryParamMap.pipe(takeUntilDestroyed()).subscribe((params) => {
      this.recording.set(false);
      const currency = params.get('currency');
      this.worth.requestedCurrency.set(currency === 'EUR' || currency === 'DZD' ? currency : null);
      const month = params.get('month');
      this.selected.set(validMonth(month) ? month : currentMonth());
    });
  }

  protected selectCurrency(value: Currency) {
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { currency: value },
      queryParamsHandling: 'merge',
    });
  }
}
