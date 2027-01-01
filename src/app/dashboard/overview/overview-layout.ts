import { DatePipe } from '@angular/common';
import { Component, ElementRef, input, viewChild } from '@angular/core';
import { RouterLink } from '@angular/router';
import { MonthPicker } from '../../budget/month-picker';
import type { Currency } from '../../shared/money';
import { PendingAmount } from '../../shared/pending-amount';

@Component({
  selector: 'app-overview-layout',
  imports: [DatePipe, MonthPicker, PendingAmount, RouterLink],
  host: { class: 'answers' },
  templateUrl: './overview-layout.html',
  styles: `
    :host {
      display: block;
    }
    section {
      overflow-wrap: anywhere;
    }
    app-month-picker {
      overflow-wrap: normal;
    }
    .pair > section:has(.empty-action) {
      display: flex;
      flex-direction: column;
    }
    .pair .axis {
      min-height: 40px;
    }
    .pair > section:has(.empty-action) .axis {
      margin-bottom: 10px;
    }
  `,
})
export class OverviewLayout {
  readonly month = input.required<string>();
  readonly linkCurrency = input<Currency>();
  readonly budgetPending = input(true);
  private readonly savingsHeading = viewChild.required<ElementRef<HTMLElement>>('savingsHeading');

  focusSavings() {
    this.savingsHeading().nativeElement.focus({ preventScroll: true });
  }
}
