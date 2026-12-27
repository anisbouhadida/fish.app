import { Component, computed, input } from '@angular/core';
import { type Currency, displayMoney, planProgress } from '../../shared/money';

@Component({
  selector: 'app-plan-progress',
  templateUrl: './plan-progress.html',
  styleUrl: './plan-progress.scss',
  host: {
    '[class.expense]': "kind() === 'spending'",
    '[class.over]': 'overBudget()',
  },
})
export class PlanProgress {
  readonly kind = input.required<'spending' | 'savings'>();
  readonly currency = input.required<Currency>();
  readonly actual = input.required<number | null>();
  readonly planned = input.required<number | null>();

  protected readonly money = displayMoney;
  protected readonly caption = computed(() =>
    this.kind() === 'spending' ? 'Spending budget' : 'Savings target',
  );
  protected readonly progress = computed(() => planProgress(this.actual(), this.planned()));
  protected readonly overBudget = computed(() => {
    const planned = this.planned();
    const actual = this.actual();
    return this.kind() === 'spending' && planned !== null && actual !== null && actual > planned;
  });
}
