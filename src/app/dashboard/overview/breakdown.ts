import { displayGoldWeight } from '../../shared/gold-weight';
import { DatePipe, DecimalPipe, PercentPipe } from '@angular/common';
import { Component, computed, input } from '@angular/core';
import { holdingDescription } from '../../shared/holding-details';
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
  protected readonly addedIds = computed(
    () => new Set(this.added().map((item) => item.holding_id)),
  );
  protected readonly money = displayMoney;
  protected readonly goldWeight = displayGoldWeight;
  protected readonly description = holdingDescription;
  protected readonly portion = amountDue;
}
