import { Component } from '@angular/core';
import { PendingAmount } from './pending-amount';

// Reuse the same columns when the destinations become usable before the report.
@Component({
  selector: 'app-pending-activity',
  imports: [PendingAmount],
  template: `
    <div class="total"><app-pending-amount /></div>
    <div class="planned"><app-pending-amount /></div>
    <dl>
      @for (label of [text.contributions, text.withdrawals, text.interest]; track label) {
        <div>
          <dt>{{ label }}</dt>
          <dd><app-pending-amount /></dd>
        </div>
      }
    </dl>
  `,
  styles: `
    :host {
      display: block;
      --pending-width: 7rem;
    }
    .total {
      margin: 1rem 0 0.35rem;
      font-size: 1.125rem;
      --pending-width: 12rem;
    }
    .total,
    dd,
    .planned {
      min-height: 1lh;
      display: flex;
      align-items: center;
    }
    @media (max-width: 43rem) {
      .planned {
        min-height: 2lh;
      }
    }
    dt {
      margin-top: 0.35rem;
      color: var(--fish-muted);
    }
    dl {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(min(100%, 8rem), 1fr));
      gap: 0.75rem;
      margin: 0.75rem 0;
    }
    dd {
      margin: 0.2rem 0 0;
    }
    app-pending-amount {
      max-width: 90%;
      background: #dcdcf1;
    }
  `,
})
export class PendingActivity {
  protected readonly text = {
    contributions: $localize`Contributions`,
    withdrawals: $localize`Withdrawals`,
    interest: $localize`Interest`,
  };
}
