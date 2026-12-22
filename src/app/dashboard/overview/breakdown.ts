import { DatePipe, DecimalPipe, PercentPipe } from '@angular/common';
import { Component, computed, input } from '@angular/core';
import { holdingReferences } from '../../shared/holding-references';
import { amountDue, type netWorth, type Valuation } from '../../shared/net-worth';
import { displayMoney, type Currency } from '../../shared/money';

@Component({
  selector: 'app-breakdown',
  imports: [DatePipe, DecimalPipe, PercentPipe],
  templateUrl: './breakdown.html',
  styleUrl: './breakdown.scss',
})
export class Breakdown {
  readonly totals = input.required<NonNullable<ReturnType<typeof netWorth>>>();
  readonly currency = input.required<Currency>();
  readonly added = input.required<Valuation[]>();
  protected readonly references = computed(() => {
    const { groups, closed } = this.totals();
    return holdingReferences([...groups.flatMap((group) => group.items), ...closed]);
  });
  protected readonly money = displayMoney;
  protected readonly portion = amountDue;
}
