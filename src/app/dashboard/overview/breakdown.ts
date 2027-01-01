import { Component, computed, input } from '@angular/core';
import type { netWorth } from '../../shared/net-worth';
import { injectMoney } from '../../shared/money-display';
import { type Currency } from '../../shared/money';
import { Unavailable } from '../../shared/unavailable';
import { PendingAmount } from '../../shared/pending-amount';

@Component({
  imports: [Unavailable, PendingAmount],
  selector: 'app-breakdown',
  templateUrl: './breakdown.html',
  styleUrl: './breakdown.scss',
})
export class Breakdown {
  readonly totals = input.required<ReturnType<typeof netWorth>>();
  readonly reference = input<ReturnType<typeof netWorth>>(null);
  readonly unavailable = input(false);
  readonly loading = input(false);
  readonly currency = input.required<Currency>();
  protected readonly groupSections = computed(() => {
    const totals = this.totals();
    // Only reuse the category names, never the amounts, from a dated snapshot.
    const groups = (totals ?? this.reference())?.groups ?? [];
    return [
      {
        title: $localize`Assets`,
        emptyMessage: $localize`No assets recorded.`,
        total: totals?.assets,
        groups: groups.filter((group) => !group.debt),
      },
      {
        title: $localize`Liabilities`,
        emptyMessage: totals
          ? $localize`No outstanding liabilities.`
          : $localize`No liabilities recorded.`,
        total: totals?.liabilities,
        groups: groups.filter((group) => group.debt && group.amount > 0),
      },
    ];
  });
  protected readonly money = injectMoney();
}
