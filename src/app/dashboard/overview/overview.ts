import { displayGoldWeight } from '../../shared/gold-weight';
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
import { netWorth, positionCount } from '../../shared/net-worth';
import { holdingDescription } from '../../shared/holding-details';
import { holdingReferences } from '../../shared/holding-references';
import { debts } from '../../shared/holding-category';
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
  private readonly current = computed(
    () =>
      this.snapshots().find(
        (snapshot) => snapshot.current && snapshot.id === 'current-' + this.currency(),
      ) ?? this.snapshots().find((snapshot) => snapshot.current && snapshot.id === 'current'),
  );
  protected readonly references = holdingReferences;
  protected readonly description = holdingDescription;
  protected readonly positionCount = positionCount;
  protected readonly debts = debts;
  private readonly dailyStart = computed(
    () =>
      this.snapshots()
        .filter(
          (snapshot) =>
            snapshot.daily && snapshot.items.some((item) => item.currency === this.currency()),
        )
        .map((snapshot) => snapshot.date)
        .sort()[0],
  );
  protected readonly points = computed(() => {
    const start = this.dailyStart();
    return timeline(
      this.snapshots()
        .filter(
          (snapshot) =>
            !snapshot.current && (!this.current() || snapshot.date <= this.current()!.date),
        )
        .filter((snapshot) =>
          snapshot.daily
            ? snapshot.items.some((item) => item.currency === this.currency())
            : !start || snapshot.date < start,
        ),
      this.currency(),
    );
  });
  protected readonly chartPoints = computed(() => {
    const byDay = new Map(
      this.points()
        .filter((point) => point.totals)
        .map((point) => [point.snapshot.date, point]),
    );
    return [...byDay.values()];
  });
  protected readonly previousReceipts = computed(() => {
    const visible = new Set(this.points().map((point) => point.snapshot.id));
    const receipts = this.snapshots()
      .filter(
        (s) => !s.daily && !s.current && s.items.some((item) => item.currency === this.currency()),
      )
      .sort((a, b) => a.date.localeCompare(b.date) || a.order - b.order);
    let ordinal = 0;
    return receipts
      .map((snapshot, index) => {
        ordinal = receipts[index - 1]?.date === snapshot.date ? ordinal + 1 : 1;
        const repeated = ordinal > 1 || receipts[index + 1]?.date === snapshot.date;
        return { snapshot, suffix: repeated ? ' · Review ' + ordinal : '' };
      })
      .filter((row) => !visible.has(row.snapshot.id))
      .reverse();
  });
  protected readonly lastUpdate = computed(() => {
    const point = this.latest();
    const last = point?.snapshot.lastSave;
    if (!last || last.previous === null || last.resulting !== point?.totals?.net) return null;
    return BigInt(last.resulting) - BigInt(last.previous);
  });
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
  protected readonly currentDiffers = computed(() => {
    const point = this.recentFirst().find((row) => row.totals);
    const current = this.current();
    if (!point || !current) return false;
    const actual = netWorth(current.items, this.currency());
    return (
      !!actual &&
      (actual.net !== point.totals?.net ||
        actual.assets !== point.totals?.assets ||
        actual.liabilities !== point.totals?.liabilities)
    );
  });
  protected readonly latest = computed(() => {
    const plotted = this.recentFirst().find((point) => point.totals);
    const current = this.current();
    if (!current) return plotted;
    const totals = netWorth(current.items, this.currency());
    if (!totals) return undefined;
    const comparable = !!plotted && !this.currentDiffers();
    return {
      snapshot: {
        ...current,
        daily: true,
        lastSave: comparable ? plotted?.snapshot.lastSave : undefined,
      },
      totals,
      change: comparable ? (plotted?.change ?? null) : null,
      added:
        comparable &&
        plotted?.snapshot.lastSave?.addedHolding &&
        plotted.snapshot.lastSave.previous !== null
          ? current.items.filter(
              (item) =>
                item.holding_id === plotted.snapshot.lastSave!.addedHolding && !item.is_closure,
            )
          : comparable
            ? (plotted?.added ?? [])
            : [],
    };
  });
  protected readonly money = displayMoney;
  protected readonly goldWeight = displayGoldWeight;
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
