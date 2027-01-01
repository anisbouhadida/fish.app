import { displayGoldWeight } from '../shared/gold-weight';
import { Component, computed, input, output } from '@angular/core';
import { DatePipe } from '@angular/common';
import { MatButtonModule } from '@angular/material/button';
import { BalanceHistory } from './balance-history';
import { Holding } from './review-service';
import { holdingDescription } from '../shared/holding-details';
import { debts } from '../shared/holding-category';
import { injectMoney } from '../shared/money-display';
import { amountDue } from '../shared/net-worth';

@Component({
  selector: 'app-holding-row',
  templateUrl: './holding-row.html',
  styleUrl: './holding-row.scss',
  imports: [DatePipe, MatButtonModule, BalanceHistory],
})
export class HoldingRowComponent {
  protected readonly text = {
    closed: $localize`Closed `,
    missing: $localize`Missing`,
    closeLiability: $localize`Close liability`,
    closeAsset: $localize`Close asset`,
  };

  readonly holding = input.required<Holding>();
  readonly reference = input<string>();
  readonly disabled = input(false);
  readonly feedback = input('');
  readonly update = output<'update' | 'correct'>();
  readonly close = output<void>();
  protected readonly description = holdingDescription;
  protected readonly money = injectMoney();
  protected readonly goldWeight = displayGoldWeight;
  protected readonly amountDue = amountDue;
  protected readonly debt = computed(() => this.holding().category in debts);
  protected readonly identity = computed(() =>
    [this.holding().name, this.reference()].filter(Boolean).join(' · '),
  );

  protected actionsForLabel(name: string) {
    return $localize`Actions for ${name}:name:`;
  }
  protected updateBalanceForLabel(name: string) {
    return $localize`Update balance for ${name}:name:`;
  }
}
