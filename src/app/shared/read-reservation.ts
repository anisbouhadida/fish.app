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
  readonly page = input.required<LoadingPage>();
  readonly startedAt = input<number>();
  protected readonly age = computed(() => {
    const start = this.startedAt();
    return start === undefined ? null : performance.now() - start + 'ms';
  });
}
