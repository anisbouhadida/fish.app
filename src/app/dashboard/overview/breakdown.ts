import { Component, computed, input } from '@angular/core';
import type { netWorth } from '../../shared/net-worth';
import { displayMoney, type Currency } from '../../shared/money';

@Component({
  selector: 'app-breakdown',
  templateUrl: './breakdown.html',
  styleUrl: './breakdown.scss',
})
export class Breakdown {
  readonly totals = input.required<NonNullable<ReturnType<typeof netWorth>>>();
  readonly currency = input.required<Currency>();
  protected readonly groupSections = computed(() => [
    {
      title: 'Assets',
      emptyMessage: 'No assets recorded.',
      total: this.totals().assets,
      groups: this.totals().groups.filter((group) => !group.debt),
    },
    {
      title: 'Liabilities',
      emptyMessage: 'No outstanding liabilities.',
      total: this.totals().liabilities,
      groups: this.totals().groups.filter((group) => group.debt && group.amount > 0),
    },
  ]);
  protected readonly money = displayMoney;
}
