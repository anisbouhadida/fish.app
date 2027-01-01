import { DatePipe, NgTemplateOutlet } from '@angular/common';
import { Component, computed, input } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { RouterLink } from '@angular/router';
import { OverviewLayout } from '../dashboard/overview/overview-layout';
import { PendingActivity } from './pending-activity';
import type { LoadingPage } from './loading-page';

@Component({
  selector: 'app-read-reservation',
  host: { '[style.--read-age]': 'age()' },
  imports: [
    OverviewLayout,
    PendingActivity,
    DatePipe,
    MatButtonModule,
    NgTemplateOutlet,
    RouterLink,
  ],
  templateUrl: './read-reservation.html',
  styleUrls: ['./read-reservation.scss', './worth-reservation.scss', './budget-reservation.scss'],
})
export class ReadReservation {
  protected readonly text = {
    solvency: $localize`Solvency`,
    liquidity: $localize`Liquidity`,
    assets: $localize`Assets`,
    liabilities: $localize`Liabilities`,
    needs: $localize`Needs`,
    wants: $localize`Wants`,
    savings: $localize`Savings`,
    category: $localize`Category`,
    planned: $localize`Planned`,
    actual: $localize`Actual`,
    difference: $localize`Difference`,
    date: $localize`Date`,
    netWorth: $localize`Net worth`,
    change: $localize`Change`,
    holding: $localize`Holding`,
    valuationDate: $localize`Valuation date`,
    type: $localize`Type`,
    amount: $localize`Amount`,
  };

  readonly page = input.required<LoadingPage>();
  readonly startedAt = input<number>();
  protected readonly age = computed(() => {
    const start = this.startedAt();
    return start === undefined ? null : performance.now() - start + 'ms';
  });
}
