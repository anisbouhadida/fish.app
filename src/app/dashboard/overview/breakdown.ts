import { Component, computed, input } from '@angular/core';
import type { netWorth } from '../../shared/net-worth';
import { displayMoney, type Currency } from '../../shared/money';

@Component({
  selector: 'app-breakdown',
  templateUrl: './breakdown.html',
  styleUrl: './breakdown.scss',
})
export class Breakdown {
  readonly totals = input.required<ReturnType<typeof netWorth>>();
  readonly unavailable = input(false);
  readonly currency = input.required<Currency>();
  protected readonly groupSections = computed(() => {
    const totals = this.totals();
    return [
      {
        title: 'Assets',
        emptyMessage: 'No assets recorded.',
        total: totals?.assets,
        groups: totals?.groups.filter((group) => !group.debt) ?? [],
      },
      {
        title: 'Liabilities',
        emptyMessage: totals ? 'No outstanding liabilities.' : 'No liabilities recorded.',
        total: totals?.liabilities,
        groups: totals?.groups.filter((group) => group.debt && group.amount > 0) ?? [],
      },
    ];
  });
  protected readonly money = displayMoney;
}
