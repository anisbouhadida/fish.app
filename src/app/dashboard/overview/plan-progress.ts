import { Component, computed, inject, input } from '@angular/core';
import { AccountPreferences } from '../../auth/account/account-preferences';
import { injectMoney } from '../../shared/money-display';
import { type Currency, planProgress } from '../../shared/money';
import { Unavailable } from '../../shared/unavailable';
import { PendingAmount } from '../../shared/pending-amount';

export type AmountState = 'loading' | 'unavailable' | null;

@Component({
  selector: 'app-plan-progress',
  imports: [Unavailable, PendingAmount],
  templateUrl: './plan-progress.html',
  styleUrl: './plan-progress.scss',
  host: {
    '[class.expense]': "kind() === 'spending'",
    '[class.over]': 'overBudget()',
  },
})
export class PlanProgress {
  protected readonly text = {
    ofPlan: $localize` of plan`,
  };

  readonly kind = input.required<'spending' | 'savings'>();
  readonly currency = input.required<Currency | null>();
  readonly actualState = input<AmountState>(null);
  readonly planState = input<AmountState>(null);
  readonly actual = input.required<number | null>();
  readonly planned = input.required<number | null>();

  protected readonly money = injectMoney();
  protected readonly caption = computed(() =>
    this.kind() === 'spending' ? $localize`Spending budget` : $localize`Savings target`,
  );
  private readonly preferences = inject(AccountPreferences);
  protected readonly progress = computed(() =>
    planProgress(this.actual(), this.planned(), this.preferences.numberFormat()),
  );
  protected readonly overBudget = computed(() => {
    const planned = this.planned();
    const actual = this.actual();
    return this.kind() === 'spending' && planned !== null && actual !== null && actual > planned;
  });
}
