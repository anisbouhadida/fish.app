import { displayGoldWeight } from '../shared/gold-weight';
import { Dialog, type DialogRef } from '@angular/cdk/dialog';
import { DatePipe, NgTemplateOutlet } from '@angular/common';
import {
  Component,
  DestroyRef,
  inject,
  input,
  output,
  resource,
  signal,
  TemplateRef,
  ViewContainerRef,
} from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { holdingDescription } from '../shared/holding-details';
import { injectMoney } from '../shared/money-display';
import { HistoryService } from '../dashboard/history-service';
import { BalanceGroupService } from './balance-group-service';
import { Holding, ReviewService } from './review-service';

@Component({
  selector: 'app-balance-history',
  imports: [DatePipe, MatButtonModule, NgTemplateOutlet],
  template: `
    @if (inDialog()) {
      <button
        #trigger
        class="history-action"
        type="button"
        aria-haspopup="dialog"
        [attr.aria-label]="'History for ' + identity()"
        (click)="showHistory(trigger, panel)"
      >
        History
      </button>
    } @else {
      <button
        #trigger
        matButton
        type="button"
        [attr.aria-expanded]="open()"
        [attr.aria-label]="'Balance history for ' + identity()"
        (click)="open.set(!open())"
      >
        Balance history
      </button>
      @if (open()) {
        <ng-container
          [ngTemplateOutlet]="entriesView"
          [ngTemplateOutletContext]="{ $implicit: trigger }"
        />
      }
    }
    <ng-template #panel>
      <section class="history-panel">
        <header>
          <h2 [id]="titleId()">{{ identity() }} · History</h2>
          <button matButton type="button" aria-label="Dismiss history" (click)="dialogRef?.close()">
            ×
          </button>
        </header>
        <ng-container [ngTemplateOutlet]="entriesView" />
        @if (canCorrect()) {
          <button matButton type="button" class="correct" (click)="correctEarlier()">
            Correct earlier balance
          </button>
          <p>The holding stays closed. Choose a date before closure.</p>
        }
      </section>
    </ng-template>
    <ng-template #groupPanel let-ref="dialogRef">
      <section class="history-panel">
        <header>
          <h2>Related balances</h2>
          <button
            matButton
            type="button"
            aria-label="Dismiss related balances"
            (click)="ref.close()"
          >
            ×
          </button>
        </header>
        @if (group.isLoading()) {
          <p role="status">Loading related balances…</p>
        } @else if (group.error()) {
          <p role="alert">Could not load related balances.</p>
          <button matButton type="button" (click)="group.reload()">Retry</button>
        } @else if (group.hasValue()) {
          @let result = group.value();
          <p>Effective {{ result.effective_date | date: 'd MMM y' }} · {{ result.currency }}</p>
          <p>Saved {{ result.saved_at | date: 'd MMM y, HH:mm:ss' }}</p>
          @if (result.note) {
            <p>{{ result.note }}</p>
          }
          <ol>
            @for (row of result.rows; track row.entry_id) {
              <li>
                <strong>{{ row.name }}</strong>
                <span>{{
                  row.action === 'reference'
                    ? 'Already updated'
                    : row.action === 'close'
                      ? 'Closed'
                      : row.action === 'create'
                        ? 'Added'
                        : 'Updated'
                }}</span>
                @if (row.amount !== undefined) {
                  <span>{{ money(row.amount, result.currency) }}</span>
                }
                <small
                  >{{ row.effective_date | date: 'd MMM y'
                  }}{{ row.superseded ? ' · Superseded on this date' : '' }}</small
                >
              </li>
            }
          </ol>
          <p>
            Net worth after saving · {{ result.effective_date | date: 'd MMM y' }} ·
            {{ money(result.dated_after, result.currency) }}
          </p>
          @if (result.effective_date !== result.preview_date) {
            <p>
              Net worth after saving · {{ result.preview_date | date: 'd MMM y' }} ·
              {{ money(result.current_after, result.currency) }}
            </p>
          }
        }
      </section>
    </ng-template>
    <ng-template #entriesView let-trigger>
      @if (entries.isLoading()) {
        <p role="status">Loading balance history…</p>
      } @else if (entries.error()) {
        <p role="alert">Could not load balance history.</p>
        <button
          matButton
          type="button"
          (click)="trigger ? trigger.focus() : focusHistoryHeading(); entries.reload()"
        >
          Retry
        </button>
      } @else if (entries.hasValue()) {
        @let unit = holding().currency;
        @if (inDialog() || holding().category === 'bank' || holding().category === 'investment') {
          <p>{{ description(holding()) }}</p>
        }
        <ol
          [attr.aria-label]="
            'All balance updates for ' + holding().name + (reference() ? ' · ' + reference() : '')
          "
        >
          @for (entry of entries.value(); track entry.entry_id || $index) {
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
              @if (holding().category === 'gold') {
                <span>Weight {{ goldWeight(entry.weight_mg) }}</span>
              }
              <small
                >Saved {{ entry.saved_at | date: 'd MMM y, HH:mm:ss'
                }}{{ entry.superseded ? ' · Superseded on this date' : '' }}</small
              >
              @for (id of entry.group_ids; track id; let index = $index) {
                <button
                  matButton
                  type="button"
                  aria-haspopup="dialog"
                  (click)="showGroup(id, groupPanel, $event)"
                >
                  Related balances{{ entry.group_ids.length > 1 ? ' ' + (index + 1) : '' }}
                </button>
              }
            </li>
          }
        </ol>
        @if (!entries.value().length) {
          <p>No balance history recorded.</p>
        }
      }
    </ng-template>
  `,
  styles: `
    :host {
      display: block;
      flex-basis: 100%;
      min-width: 0;
    }
    .history-action {
      min-height: var(--control-height);
      min-width: var(--control-height);
      padding: 0;
      background: transparent;
      border: 0;
      color: var(--fish-muted);
      font: inherit;
      text-decoration: underline;
      text-underline-offset: 0.2em;
      cursor: pointer;
    }
    .history-action:hover {
      color: var(--fish-focus);
    }
    .history-panel {
      padding: var(--space-4);
      max-height: calc(100dvh - 2rem);
      overflow: auto;
      background: var(--fish-field);
      border: 1px solid var(--fish-ink);
      overflow-wrap: anywhere;
    }
    header {
      display: flex;
      justify-content: space-between;
      gap: var(--space-2);
      align-items: start;
    }
    h2 {
      margin: var(--space-2) 0;
    }
    header button {
      font-size: 1.5rem;
      flex: none;
    }
    .history-panel li {
      background: transparent;
      border-top: 1px solid var(--fish-divider);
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
  readonly inDialog = input(false);
  readonly canCorrect = input(false);
  readonly correct = output<void>();
  private readonly dialog = inject(Dialog);
  private readonly view = inject(ViewContainerRef);
  protected dialogRef?: DialogRef;
  protected identity() {
    return [this.holding().name, this.reference()].filter(Boolean).join(' · ');
  }
  protected titleId() {
    return 'holding-history-title-' + this.holding().holding_id;
  }
  constructor() {
    inject(DestroyRef).onDestroy(() => {
      this.groupDialog?.close();
      this.dialogRef?.close();
    });
  }
  protected showHistory(trigger: HTMLButtonElement, template: TemplateRef<unknown>) {
    this.open.set(true);
    this.dialogRef = this.dialog.open(template, {
      ariaLabelledBy: this.titleId(),
      ariaModal: true,
      width: '42rem',
      maxWidth: 'calc(100% - 32px)',
      viewContainerRef: this.view,
      restoreFocus: trigger,
    });
    this.dialogRef.closed.subscribe(() => {
      this.open.set(false);
      this.dialogRef = undefined;
    });
  }
  protected correctEarlier() {
    this.dialogRef?.close();
    this.correct.emit();
  }
  protected focusHistoryHeading() {
    this.dialogRef?.overlayRef.overlayElement.querySelector<HTMLElement>('header button')?.focus();
  }
  private readonly groupService = inject(BalanceGroupService);
  private groupDialog?: DialogRef;
  private readonly groupId = signal<string | undefined>(undefined);
  protected readonly group = resource({
    params: () => this.groupId(),
    loader: ({ params }) => this.groupService.get(params),
  });
  protected showGroup(id: string, template: TemplateRef<unknown>, event: MouseEvent) {
    this.groupId.set(id);
    this.groupDialog = this.dialog.open(template, {
      ariaLabel: 'Related balances',
      ariaModal: true,
      width: '42rem',
      maxWidth: 'calc(100% - 32px)',
      viewContainerRef: this.view,
      restoreFocus: event.currentTarget as HTMLElement,
    });
    this.groupDialog.closed.subscribe(() => {
      this.groupId.set(undefined);
      this.groupDialog = undefined;
    });
  }
  private readonly service = inject(ReviewService);
  private readonly history = inject(HistoryService);
  protected readonly money = injectMoney();
  protected readonly goldWeight = displayGoldWeight;
  protected readonly description = holdingDescription;
  protected readonly open = signal(false);
  protected readonly entries = resource({
    params: () =>
      this.open()
        ? { id: this.holding().holding_id, revision: this.history.revision() }
        : undefined,
    loader: ({ params }) => this.service.history(params.id),
  });
}
