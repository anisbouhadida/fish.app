import { DatePipe, NgComponentOutlet } from '@angular/common';
import { Component, computed, inject, input, linkedSignal, resource, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { NetWorthData } from '../dashboard/net-worth-data';
import { NetWorthIndicators } from './net-worth-indicators';
import { Breakdown } from '../dashboard/overview/breakdown';
import { Unavailable } from '../shared/unavailable';
import { SilkState } from '../shared/silk-state';
import { injectMoney } from '../shared/money-display';
import { displayGoldWeight } from '../shared/gold-weight';
import { holdingReferences } from '../shared/holding-references';
import { holdingDescription } from '../shared/holding-details';
import type { HistoryPoint } from '../shared/review-comparison';
import { positionCount, type Valuation } from '../shared/net-worth';
import { debts } from '../shared/holding-category';

import { loadChart } from './chart-loader';
import { PendingAmount } from '../shared/pending-amount';

@Component({
  selector: 'app-net-worth-details',
  imports: [
    DatePipe,
    RouterLink,
    MatButtonModule,
    Breakdown,
    NgComponentOutlet,
    Unavailable,
    NetWorthIndicators,
    PendingAmount,
    SilkState,
  ],
  templateUrl: './net-worth-details.html',
  styleUrl: './net-worth-details.scss',
})
export class NetWorthDetails {
  protected readonly text = {
    netWorthSummary: $localize`Net worth summary`,
    netWorthOverTime: $localize`Net worth over time`,
    asOf: $localize`As of`,
    reviewed: $localize`Reviewed`,
    loadingChart: $localize`Loading chart…`,
    loadingHistory: $localize`Loading history…`,
    details: $localize`Details`,
    liability: $localize`Liability`,
    asset: $localize`Asset`,
    closed: $localize` · Closed`,
  };

  readonly view = input<'breakdown' | 'history'>('breakdown');
  protected readonly worth = inject(NetWorthData);
  protected readonly money = injectMoney();
  protected readonly goldWeight = displayGoldWeight;
  protected readonly references = holdingReferences;
  protected readonly description = holdingDescription;
  protected readonly debts = debts;
  protected readonly expanded = signal<ReadonlySet<string>>(new Set());
  // Chart points already contain one closing total per date in the selected currency.
  private readonly shortHistory = computed(() => this.worth.chartPoints().length < 3);
  protected readonly snapshot = computed(() => {
    if (!this.shortHistory() || !this.worth.breakdownReady()) return null;
    const current = this.worth.latest();
    if (!current?.totals) return null;
    const points = this.worth.chartPoints();
    const first = points[0];
    const totals = current.totals;
    return {
      date: this.worth.currentDiffers()
        ? current.snapshot.date
        : (points.at(-1)?.snapshot.date ?? current.snapshot.date),
      count: positionCount(totals),
      indicators: totals.assets > 0 && totals.liabilities > 0,
      comparison:
        !current.snapshot.lastSave &&
        !this.worth.currentDiffers() &&
        points.length === 2 &&
        first.totals
          ? { from: first.snapshot.date, net: BigInt(totals.net) - BigInt(first.totals.net) }
          : null,
    };
  });
  protected readonly waitingForSeries = computed(
    () => this.shortHistory() && (this.worth.loadingHistory() || this.worth.positions.isLoading()),
  );
  protected readonly chart = resource({
    params: () =>
      this.view() === 'breakdown' &&
      this.worth.chartPoints().length &&
      !this.snapshot() &&
      !this.waitingForSeries()
        ? true
        : undefined,
    loader: ({ previous }) => loadChart(previous.status === 'error'),
  });
  readonly historyStatus = computed(() => {
    if (!this.chart.hasValue() || !this.worth.loadingHistory()) return null;
    return this.worth.daily.isLoading()
      ? $localize`Loading recent history…`
      : $localize`Loading earlier history…`;
  });
  private readonly renderFailed = linkedSignal({
    source: this.chart.status,
    computation: () => false,
  });
  readonly chartFailure = computed(() => {
    if (this.chart.status() === 'reloading') return 'retrying';
    return this.chart.error() || this.renderFailed() ? 'error' : null;
  });
  protected readonly period = signal(0);
  protected readonly periods = [
    { n: 3, label: $localize`3M` },
    { n: 6, label: $localize`6M` },
    { n: 12, label: $localize`1Y` },
    { n: 0, label: $localize`All` },
  ];
  private readonly selectedPoints = computed(() => {
    const points = this.worth.chartPoints(),
      n = this.period();
    if (!n || !points.length) return points;
    const from = new Date(points.at(-1)!.snapshot.date);
    from.setUTCDate(1);
    from.setUTCMonth(from.getUTCMonth() - n + 1);
    return points.filter((p) => p.snapshot.date >= from.toISOString().slice(0, 10));
  });
  protected readonly chartInputs = computed(() => ({
    currency: this.worth.currency(),
    points: this.selectedPoints(),
    onRenderFailure: () => this.renderFailed.set(true),
  }));
  protected readonly changeHeading = computed(() =>
    this.worth.recentFirst().some((row) => row.suffix)
      ? $localize`Change since prior entry`
      : $localize`Change since prior date`,
  );
  protected readonly recent = computed(() => this.worth.chartPoints().slice(-4).reverse());

  retryChart() {
    if (this.chartFailure() === 'error') this.chart.reload();
  }

  protected isNewHolding(row: HistoryPoint, item: Valuation) {
    const save = row.snapshot.lastSave;
    return !!(
      row.added.includes(item) ||
      (!item.is_closure &&
        save &&
        save.previous !== null &&
        (save.addedHolding === item.holding_id || save.addedHoldings?.includes(item.holding_id)))
    );
  }

  protected toggle(id: string) {
    this.expanded.update((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  protected dailyBalancesInLabel(unit: string) {
    return $localize`Daily balances in ${unit}:unit:`;
  }
  protected detailsForLabel(label: string) {
    return $localize`Details for ${label}:label:`;
  }
}
