import { displayGoldWeight } from '../shared/gold-weight';
import { Component, computed, input, output } from '@angular/core';
import { DatePipe } from '@angular/common';
import { MatButtonModule } from '@angular/material/button';
import { BalanceHistory } from './balance-history';
import { Holding } from './review-service';
import { holdingDescription, investmentHoldingTypes } from '../shared/holding-details';
import { debts } from '../shared/holding-category';
import { displayMoney } from '../shared/money';
import { amountDue } from '../shared/net-worth';

@Component({
  selector: 'app-holding-row',
  templateUrl: './holding-row.html',
  styleUrl: './holding-row.scss',
  imports: [DatePipe, MatButtonModule, BalanceHistory],
})
export class HoldingRowComponent {
  readonly holding = input.required<Holding>();
  readonly reference = input<string>();
  readonly disabled = input(false);
  readonly update = output<'amount-button' | 'update' | 'correct'>();
  readonly close = output<void>();
  protected readonly description = holdingDescription;
  protected readonly holdingType = computed(() => {
    const type = this.holding().investment_holding_type;
    return type && Object.hasOwn(investmentHoldingTypes, type)
      ? investmentHoldingTypes[type as keyof typeof investmentHoldingTypes]
      : 'Not recorded';
  });
  protected readonly money = displayMoney;
  protected readonly goldWeight = displayGoldWeight;
  protected readonly amountDue = amountDue;
  protected readonly debt = computed(() => this.holding().category in debts);
  protected readonly identity = computed(() =>
    [this.holding().name, this.reference()].filter(Boolean).join(' · '),
  );
}
