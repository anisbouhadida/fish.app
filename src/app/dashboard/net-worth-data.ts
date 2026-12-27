import { computed, inject, Injectable, resource, signal } from '@angular/core';
import { HistoryService } from './history-service';
import { netWorth } from '../shared/net-worth';
import { timeline } from '../shared/review-comparison';
import type { Currency } from '../shared/money';

@Injectable()
export class NetWorthData {
  readonly enabled = signal(true);
  private readonly service = inject(HistoryService);
  readonly history = resource({
    params: () => (this.enabled() ? this.service.revision() : undefined),
    loader: () => this.service.load(),
  });
  private readonly snapshots = computed(() =>
    this.history.hasValue() ? this.history.value() : [],
  );
  readonly currencies = computed(() => {
    const available = new Set(
      this.snapshots().flatMap((snapshot) => snapshot.items.map((item) => item.currency)),
    );
    return (['EUR', 'DZD'] as const).filter((currency) => available.has(currency));
  });
  readonly currencyChoices = ['EUR', 'DZD'] as const;
  readonly requestedCurrency = signal<Currency | null>(null);
  readonly currency = computed(() => this.requestedCurrency() ?? this.currencies()[0] ?? 'EUR');
  private readonly current = computed(
    () =>
      this.snapshots().find(
        (snapshot) => snapshot.current && snapshot.id === 'current-' + this.currency(),
      ) ?? this.snapshots().find((snapshot) => snapshot.current && snapshot.id === 'current'),
  );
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
  readonly points = computed(() => {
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
  readonly chartPoints = computed(() => {
    const byDay = new Map(
      this.points()
        .filter((point) => point.totals)
        .map((point) => [point.snapshot.date, point]),
    );
    return [...byDay.values()];
  });
  readonly previousReceipts = computed(() => {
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
  readonly lastUpdate = computed(() => {
    const point = this.latest();
    const last = point?.snapshot.lastSave;
    if (!last || last.previous === null || last.resulting !== point?.totals?.net) return null;
    return BigInt(last.resulting) - BigInt(last.previous);
  });
  readonly recentFirst = computed(() => {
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
  readonly currentDiffers = computed(() => {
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
  readonly latest = computed(() => {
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
    };
  });
}
