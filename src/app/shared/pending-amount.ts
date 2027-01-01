import { Component } from '@angular/core';

// The enclosing section announces the request once, regardless of row count.
@Component({
  selector: 'app-pending-amount',
  template: '',
  host: { 'aria-hidden': 'true' },
  styles: `
    :host {
      display: inline-block;
      vertical-align: middle;
      width: var(--pending-width, 4.3em);
      max-width: 100%;
      height: 0.64em;
      background: var(--fish-selection);
    }
    @media (forced-colors: active) {
      :host {
        border: 1px dotted CanvasText;
        box-sizing: border-box;
      }
    }
  `,
})
export class PendingAmount {}
