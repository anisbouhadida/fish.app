import { Component, input } from '@angular/core';
import { LoadError } from './load-error';
import type { PageRead } from './page-read';

@Component({
  selector: 'app-page-status',
  imports: [LoadError],
  template: `
    @if (read(); as request) {
      @if (request.phase === 'loading' && !pendingTitle()) {
        <span i18n role="status" class="sr-status">Loading {{ request.subject }}…</span>
      } @else {
        <app-load-error
          animate.leave="recovered"
          [subject]="request.subject"
          [pendingTitle]="pendingTitle()"
          [retrying]="request.phase === 'retrying'"
          (retry)="request.retry?.()"
        />
      }
    }
  `,
})
export class PageStatus {
  readonly read = input.required<PageRead | null>();
  readonly pendingTitle = input<string | null>(null);
}
