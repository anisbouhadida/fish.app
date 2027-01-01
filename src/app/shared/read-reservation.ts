import { DatePipe, NgTemplateOutlet } from '@angular/common';
import { Component, computed, inject, input } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { Router, RouterLink } from '@angular/router';
import { validMonth } from '../budget/budget-model';
import { PendingActivity } from './pending-activity';
import type { LoadingPage } from './loading-page';

@Component({
  selector: 'app-read-reservation',
  host: { '[style.--read-age]': 'age()' },
  imports: [PendingActivity, DatePipe, MatButtonModule, NgTemplateOutlet, RouterLink],
  templateUrl: './read-reservation.html',
  styleUrls: [
    './read-reservation.scss',
    './overview-reservation.scss',
    './worth-reservation.scss',
    './budget-reservation.scss',
  ],
})
export class ReadReservation {
  readonly page = input.required<LoadingPage>();
  readonly startedAt = input<number>();
  protected readonly age = computed(() => {
    const start = this.startedAt();
    return start === undefined ? null : performance.now() - start + 'ms';
  });
  private readonly router = inject(Router);

  protected selectMonth(value: string) {
    if (validMonth(value)) {
      void this.router.navigate(['/'], {
        queryParams: { month: value, currency: this.page().currency },
      });
    }
  }
}
