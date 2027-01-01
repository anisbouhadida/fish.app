import {
  Component,
  effect,
  ElementRef,
  input,
  linkedSignal,
  output,
  viewChild,
} from '@angular/core';
import { PageHeading } from './page-heading';
import { delayedRetry } from './page-read';

@Component({
  selector: 'app-data-heading',
  imports: [PageHeading],
  styleUrl: './data-heading.scss',
  template: `
    <header>
      <h1 #title appPageHeading>{{ heading() }}</h1>
      @if (showFailure()) {
        <div class="notice" animate.leave="dismiss">
          <span role="status" aria-atomic="true">
            <ng-container i18n>We couldn’t load everything.</ng-container>
            @if (failure() === 'retrying') {
              <span i18n class="sr-status">Retrying…</span>
            }
          </span>
          <button
            #action
            type="button"
            [attr.aria-disabled]="failure() === 'retrying' || null"
            (click)="failure() === 'error' && retry.emit()"
          >
            <svg
              viewBox="0 0 20 20"
              fill="none"
              stroke="currentColor"
              stroke-width="1.65"
              stroke-linecap="round"
              stroke-linejoin="round"
              aria-hidden="true"
            >
              <path d="M3 8a7.15 7.15 0 1 1 .7 5.5M2.7 3.5V8h4.5" />
            </svg>
            {{ showRetryProgress() ? text.retrying : text.tryAgain }}
          </button>
        </div>
      } @else if (pending()) {
        <span class="notice" role="status">{{ pending() }}</span>
      }
      <ng-content />
    </header>
  `,
})
export class DataHeading {
  protected readonly text = {
    retrying: $localize`Retrying…`,
    tryAgain: $localize`Try again`,
  };

  readonly heading = input.required<string>();
  readonly pending = input<string | null>(null);
  readonly failure = input<'error' | 'retrying' | null>(null);
  readonly retry = output<void>();
  // Preserve a partial retry in place. A full-page retry can reveal the
  // heading while its other requests are still pending, with no failure yet.
  protected readonly showFailure = linkedSignal({
    source: this.failure,
    computation: (state, previous): boolean =>
      state === 'error' || (state === 'retrying' && previous?.value === true),
  });
  protected readonly showRetryProgress = delayedRetry(() => this.failure() === 'retrying');
  private readonly title = viewChild.required<ElementRef<HTMLHeadingElement>>('title');
  private readonly action = viewChild<ElementRef<HTMLButtonElement>>('action');

  constructor() {
    effect(() => {
      if (!this.failure() && this.action()?.nativeElement === document.activeElement) {
        this.title().nativeElement.focus({ preventScroll: true });
      }
    });
  }
}
