import { Component, computed, input, viewChild } from '@angular/core';
import type { Currency } from '../shared/money';
import { resourcePage } from '../shared/page-read';
import type { MonthlyPlan } from './budget-model';
import { SavingsEntryDialog } from './savings-entry-dialog';
import { SavingsReport } from './savings-report';

@Component({
  selector: 'app-savings',
  imports: [SavingsReport, SavingsEntryDialog],
  templateUrl: './savings.html',
})
export class Savings {
  readonly unit = input.required<Currency>();
  readonly plan = input.required<MonthlyPlan>();
  protected readonly report = viewChild.required(SavingsReport);
  private readonly entry = viewChild.required(SavingsEntryDialog);
  readonly saving = computed(() => this.entry().saving() || !!this.report().editor()?.saving());

  private readonly reads = resourcePage(
    () => $localize`your savings`,
    () => this.retry(),
    {
      error: () => this.entry().destinations.error(),
      isLoading: () => this.entry().destinations.isLoading(),
    },
    {
      error: () => this.report().readState() === 'error',
      isLoading: () => this.report().readState() === 'loading',
    },
  );
  // Preserve local save feedback even when a post-save refresh fails.
  readonly pageRead = computed(() => (this.entry().hasFeedback() ? null : this.reads()));

  protected retry() {
    this.entry().destinations.reload();
    this.report().retryActivity();
  }

  protected confirmEntry() {
    this.entry().destinations.reload();
    this.report().confirmEntry();
    this.report().reload();
  }

  dirty() {
    return this.entry().dirty() || !!this.report().editor()?.dirty();
  }
}
