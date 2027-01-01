import { Component, computed, input, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormControl, ReactiveFormsModule } from '@angular/forms';

const pageSize = 12;

// Keep the original indices. Filtering must never change which form control
// or saved category a row edits.
export class CategoryPages {
  readonly search = new FormControl('', { nonNullable: true });
  private readonly query = toSignal(this.search.valueChanges, { initialValue: '' });
  private readonly requested = signal(0);
  private readonly matches = computed(() => {
    const labels = this.labels();
    const query = labels.length > pageSize ? this.query().trim().normalize().toLowerCase() : '';
    return labels.flatMap((label, index) =>
      !query || label.normalize().toLowerCase().includes(query) ? [index] : [],
    );
  });
  readonly enabled = computed(() => this.labels().length > pageSize);
  readonly count = computed(() => this.matches().length);
  readonly pages = computed(() =>
    Array.from({ length: Math.ceil(this.count() / pageSize) }, (_, i) => i),
  );
  readonly page = computed(() => Math.min(this.requested(), Math.max(0, this.pages().length - 1)));
  readonly start = computed(() => this.page() * pageSize);
  readonly indices = computed(() => this.matches().slice(this.start(), this.start() + pageSize));

  constructor(private readonly labels: () => readonly string[]) {}

  go(page: number) {
    this.requested.set(page);
  }

  reveal(index: number) {
    this.search.reset();
    this.go(Math.floor(index / pageSize));
  }
}

@Component({
  selector: 'app-category-pages',
  imports: [ReactiveFormsModule],
  template: `
    @let list = pages();
    @if (list.enabled()) {
      <div class="controls" role="group" i18n-aria-label aria-label="Category list">
        <input
          type="search"
          i18n-aria-label
          aria-label="Filter categories"
          i18n-placeholder
          placeholder="Filter categories"
          [formControl]="list.search"
          (input)="list.go(0)"
          (keydown.enter)="$event.preventDefault()"
        />
        <span role="status">
          @if (list.count()) {
            <ng-container i18n
              >{{ list.start() + 1 }}–{{ list.start() + list.indices().length }} of
              {{ list.count() }}</ng-container
            >
          } @else {
            <ng-container i18n>No matching categories</ng-container>
          }
        </span>
        @if (list.pages().length > 1) {
          <div class="paging">
            <button
              type="button"
              [disabled]="!list.page()"
              i18n-aria-label
              aria-label="Previous categories"
              (click)="list.go(list.page() - 1)"
            >
              ←
            </button>
            <select
              #jump
              i18n-aria-label
              aria-label="Category page"
              (change)="list.go(jump.selectedIndex)"
            >
              @for (i of list.pages(); track i) {
                <option i18n [selected]="i === list.page()">Page {{ i + 1 }}</option>
              }
            </select>
            <button
              type="button"
              [disabled]="list.page() + 1 === list.pages().length"
              i18n-aria-label
              aria-label="Next categories"
              (click)="list.go(list.page() + 1)"
            >
              →
            </button>
          </div>
        }
      </div>
    }
  `,
  styles: `
    :host:empty {
      display: none;
    }
    .controls,
    .paging {
      display: flex;
      align-items: center;
      flex-wrap: wrap;
    }
    .controls {
      gap: 8px 14px;
      margin-block: 14px;
      font-variant-numeric: tabular-nums;
    }
    .controls span {
      color: var(--fish-muted);
      font-size: 0.9rem;
    }
    .controls input {
      flex: 1 1 12rem;
      min-width: 0;
      width: 100%;
    }
    .paging {
      gap: 4px;
    }
    .controls :is(input, select, button) {
      min-height: 44px;
      border: 1px solid var(--fish-control-border);
      background: var(--fish-page);
      color: var(--fish-ink);
      padding: 6px 10px;
      font: inherit;
    }
    .paging button {
      min-width: 44px;
      font-size: 1.2rem;
    }
    .paging button:disabled {
      opacity: 0.45;
    }
    .paging button:enabled:hover {
      background: var(--fish-selection);
    }
    .controls :focus-visible {
      outline: 2px solid var(--fish-focus);
      outline-offset: 2px;
    }
  `,
})
export class CategoryPageControls {
  readonly pages = input.required<CategoryPages>();
}
