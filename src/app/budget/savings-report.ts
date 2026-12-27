import { Component, computed, inject, input, resource, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { MatButtonModule } from '@angular/material/button';
import { RouterLink } from '@angular/router';
import { SilkState } from '../shared/silk-state';
import { displayMoney } from '../shared/money';
import { savingsKinds, savingsSummary } from '../shared/savings';
import { SavingsService, type Destination } from './savings-service';
import { plannedSavings, type MonthlyPlan } from './budget-model';
import { BudgetService } from './budget-service';

@Component({
  selector: 'app-savings-report',
  imports: [RouterLink, DatePipe, SilkState, MatButtonModule],
  templateUrl: './savings-report.html',
  styleUrl: './savings-report.scss',
})
export class SavingsReport {
  readonly month = input.required<string>();
  readonly plan = input.required<MonthlyPlan | null>();
  readonly detailed = input(false);
  readonly illustrated = input(true);
  readonly destinations = input<readonly Destination[]>([]);
  private readonly service = inject(SavingsService);
  private readonly budgets = inject(BudgetService);
  protected readonly money = displayMoney;
  protected readonly kinds = savingsKinds;
  private readonly revision = signal(0);
  protected readonly activity = resource({
    params: () => ({ month: this.month(), revision: this.revision() }),
    loader: async ({ params }) => {
      const [entries, plan] = await Promise.all([
        this.service.activity(params.month),
        params.revision && this.detailed() ? this.budgets.load(params.month) : this.plan(),
      ]);
      return { entries, plan };
    },
  });

  readonly readState = computed<'loading' | 'error' | null>(() => {
    if (this.activity.isLoading()) return 'loading';
    return this.activity.error() ? 'error' : null;
  });

  protected readonly reports = computed(() => {
    if (!this.activity.hasValue()) return [];
    const { entries, plan } = this.activity.value();
    return (['EUR', 'DZD'] as const).flatMap((currency) => {
      const summary = savingsSummary(entries, this.month(), currency, this.destinations());
      const planned = plannedSavings(plan, currency);
      const net = summary.month.total.net;
      if (planned === null && !(this.detailed() ? summary.year : summary.month).rows.length)
        return [];
      const difference = net === null || planned === null ? null : BigInt(net) - BigInt(planned);
      return [
        {
          ...summary,
          planned,
          difference,
          periods: [
            { label: this.month(), ...summary.month },
            { label: this.month().slice(0, 4), ...summary.year },
          ],
        },
      ];
    });
  });

  reload() {
    this.revision.update((value) => value + 1);
  }
}
