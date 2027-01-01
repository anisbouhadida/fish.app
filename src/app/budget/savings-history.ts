import { Component, computed, inject, LOCALE_ID, input, linkedSignal, signal } from '@angular/core';
import { formatDate } from '@angular/common';
import { type Currency } from '../shared/money';
import { savingsTotals, type SavingsEntry } from '../shared/savings';
import { injectMoney, injectNumberFormatter } from '../shared/money-display';
import { currentMonth } from './budget-model';

export class SavingsWindow {
  readonly period = signal(12);
}

function monthNumber(text: string) {
  const [y, m] = text.split('-').map(Number);
  return y * 12 + m - 1;
}

function keyOf(n: number) {
  return String(Math.floor(n / 12)).padStart(4, '0') + '-' + String((n % 12) + 1).padStart(2, '0');
}

function history(
  data: SavingsEntry[],
  period: number,
  locale: string,
  formatTick: (amount: number) => string,
) {
  const last = monthNumber(
    period === 0 && data.length ? data[data.length - 1].month : currentMonth(),
  );
  const first = period ? last - period + 1 : data.length ? monthNumber(data[0].month) : last;
  const months = last - first + 1;
  const stepSize = months > 34 ? 12 : months > 12 ? 3 : 1;
  const from = Math.floor(first / stepSize) * stepSize;
  const points = Math.floor((last - from) / stepSize) + 1;
  const labels = (n: number, pattern: string) => formatDate(keyOf(n) + '-01', pattern, locale);
  const range = (a: number, b: number) =>
    a === b
      ? labels(a, 'MMM y')
      : labels(a, Math.floor(a / 12) === Math.floor(b / 12) ? 'MMM' : 'MMM y') +
        ' – ' +
        labels(b, 'MMM y');
  const buckets = Array.from({ length: points }, (): SavingsEntry[] => []);
  for (const row of data) {
    const month = monthNumber(row.month);
    if (month >= first && month <= last) buckets[Math.floor((month - from) / stepSize)].push(row);
  }
  const series = Array.from({ length: points }, (_, i) => {
    const n = from + i * stepSize;
    const entries = buckets[i];
    const quarter = $localize`Q${(n % 12) / 3 + 1}:quarter:`;
    const label = stepSize === 1 ? labels(n, 'MMM') : stepSize === 3 ? quarter : labels(n, 'y');
    const year = stepSize === 3 && (i === 0 || n % 12 === 0) ? labels(n, 'y') : '';
    const full =
      stepSize === 1
        ? labels(n, 'MMMM y')
        : range(Math.max(n, first), Math.min(last, n + stepSize - 1));
    return {
      ...savingsTotals(entries),
      date: keyOf(n),
      label,
      year,
      full,
      recorded: entries.length > 0,
    };
  });
  const highest = Math.max(...series.map((r) => Math.max(r.contribution, r.interest)));
  const lowest = Math.max(...series.map((r) => r.withdrawal));
  const extent = Math.max(highest, lowest, 1);
  const power = 10 ** Math.floor(Math.log10(extent / 3));
  const step = Math.max(
    1,
    Math.ceil(
      ([1, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10].find((x) => x * power >= extent / 3) ?? 10) * power,
    ),
  );
  const up = Math.max(1, Math.ceil(highest / step)),
    down = Math.ceil(lowest / step);
  const size = step * (up + down);
  const base = (100 * down) / (up + down);
  const ticks = Array.from({ length: up + down + 1 }, (_, i) => ({
    y: (100 * i) / (up + down),
    zero: i === down,
    text: formatTick(((i - down) * step) / 100),
  }));
  return {
    recorded: series.some((point) => point.recorded),
    base,
    ticks,
    stepSize,
    range: period === 0 && !data.length ? $localize`No activity` : range(first, last),
    series: series.map((r) => ({
      ...r,
      up: (100 * r.contribution) / size,
      down: (100 * r.withdrawal) / size,
      dot: base + (100 * r.interest) / size,
    })),
  };
}

@Component({
  selector: 'app-savings-history',
  templateUrl: './savings-history.html',
  styleUrl: './savings-history.scss',
})
export class SavingsHistory {
  private readonly locale = inject(LOCALE_ID);
  readonly rows = input.required<SavingsEntry[]>();
  protected readonly period = inject(SavingsWindow).period;
  protected readonly periods = [
    { n: 3, label: $localize`3M` },
    { n: 6, label: $localize`6M` },
    { n: 12, label: $localize`1Y` },
    { n: 0, label: $localize`All` },
  ];
  protected selectPeriod(value: number) {
    this.active.set(null);
    this.period.set(value);
  }
  readonly unit = input.required<Currency>();
  protected readonly money = injectMoney();
  private readonly formatTick = injectNumberFormatter({
    notation: 'compact',
    maximumFractionDigits: 2,
  });
  protected readonly chart = computed(() =>
    history(this.rows(), this.period(), this.locale, this.formatTick),
  );
  protected readonly tabIndex = linkedSignal({ source: this.chart, computation: () => 0 });
  protected readonly active = linkedSignal({
    source: this.chart,
    computation: (): number | null => null,
  });
  protected inspect(index: number) {
    this.tabIndex.set(index);
    this.active.set(index);
  }
  protected readonly point = computed(() => this.chart().series[this.active() ?? -1]);
  protected readonly tipPosition = computed(
    () => (((this.active() ?? 0) + 0.5) * 100) / this.chart().series.length,
  );
  protected onKey(e: KeyboardEvent, index: number) {
    if (e.key === 'Escape') {
      this.active.set(null);
      return;
    }
    const last = this.chart().series.length - 1;
    const navigation: Record<string, number> = {
      ArrowRight: Math.min(last, index + 1),
      ArrowLeft: Math.max(0, index - 1),
      Home: 0,
      End: last,
    };
    if (!Object.hasOwn(navigation, e.key)) return;
    const next = navigation[e.key];
    e.preventDefault();
    (e.currentTarget as HTMLElement).parentElement?.querySelectorAll('button')[next]?.focus();
  }
  protected description(r: ReturnType<typeof history>['series'][number]) {
    if (!r.recorded) return $localize`${r.full}:period:, no entries`;
    return [
      r.full,
      this.unit(),
      $localize`Contributions ` + this.money(r.contribution, null),
      $localize`Withdrawals ` + this.money(r.withdrawal, null),
      $localize`Interest ` + this.money(r.interest, null),
    ].join(', ');
  }
}
