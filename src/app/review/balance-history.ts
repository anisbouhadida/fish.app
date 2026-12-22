import { DatePipe } from '@angular/common';
import { Component, inject, input, resource, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { displayMoney } from '../shared/money';
import { Holding, ReviewService } from './review-service';

@Component({
  selector: 'app-balance-history',
  imports: [DatePipe, MatButtonModule],
  template: `
    <button
      #toggle
      matButton
      type="button"
      [attr.aria-expanded]="open()"
      [attr.aria-label]="
        'Balance history for ' + holding().name + (reference() ? ' · ' + reference() : '')
      "
      (click)="open.set(!open())"
    >
      Balance history
    </button>
    @if (open()) {
      @if (entries.isLoading()) {
        <p role="status">Loading balance history…</p>
      } @else if (entries.error()) {
        <p role="alert">Could not load balance history.</p>
        <button matButton type="button" (click)="toggle.focus(); entries.reload()">Retry</button>
      } @else if (entries.hasValue()) {
        @let unit = holding().currency;
        <ol
          [attr.aria-label]="
            'All balance updates for ' + holding().name + (reference() ? ' · ' + reference() : '')
          "
        >
          @for (entry of entries.value(); track $index) {
            <li>
              <strong
                >{{ entry.is_closure ? 'Closed' : 'Effective' }}
                {{ entry.effective_date | date: 'd MMM y' }}</strong
              >
              <span
                >Previous
                {{
                  entry.previous_amount === null ? '—' : money(entry.previous_amount, unit)
                }}</span
              >
              <span>New {{ money(entry.amount, unit) }}</span>
              <small>Saved {{ entry.saved_at | date: 'd MMM y, HH:mm:ss' }}</small>
            </li>
          }
        </ol>
      }
    }
  `,
  styles: `
    :host {
      display: block;
      flex-basis: 100%;
      min-width: 0;
    }
    ol {
      padding: 0;
      margin: 0;
      list-style: none;
    }
    li {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(min(100%, 10rem), 1fr));
      gap: 0.45rem;
      padding: 0.8rem;
      align-items: baseline;
      background: var(--mat-sys-surface-container-low);
      margin-top: 0.35rem;
      font-variant-numeric: tabular-nums;
      overflow-wrap: anywhere;
    }
    small {
      color: var(--mat-sys-on-surface-variant);
    }
    [role='alert'] {
      color: var(--mat-sys-error);
    }
  `,
})
export class BalanceHistory {
  readonly holding = input.required<Holding>();
  readonly reference = input<string>();
  private readonly service = inject(ReviewService);
  protected readonly money = displayMoney;
  protected readonly open = signal(false);
  protected readonly entries = resource({
    params: () => (this.open() ? this.holding().holding_id : undefined),
    loader: ({ params }) => this.service.history(params),
  });
}
