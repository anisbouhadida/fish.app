import { displayGoldWeight } from '../shared/gold-weight';
import { DatePipe, NgTemplateOutlet } from '@angular/common';
import {
  afterNextRender,
  Component,
  computed,
  DestroyRef,
  ElementRef,
  inject,
  Injector,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MatButtonModule } from '@angular/material/button';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { displayMoney, formatAmount } from '../shared/money';
import { amountDue, netWorth, positionCount, Valuation } from '../shared/net-worth';
import { HistoryService } from '../dashboard/history-service';
import { createHolding, HoldingRow, reviewItem, today } from './holding-form';
import { NewHolding } from './new-holding';
import { UpdateHolding } from './update-holding';
import { HoldingRowComponent } from './holding-row';
import { BalanceHistory } from './balance-history';
import { holdingReferences } from '../shared/holding-references';
import { holdingDescription } from '../shared/holding-details';
import { debts } from '../shared/holding-category';
import { Holding, ReviewItem, ReviewService, ReviewValidationError } from './review-service';
import { PageHeading } from '../shared/page-heading';

function totals(items: Holding[]) {
  const valued = items.filter((item): item is Holding & Valuation => item.amount !== null);
  return (['EUR', 'DZD'] as const).flatMap((currency) => {
    const result = netWorth(valued, currency);
    return result ? [{ currency, totals: result }] : [];
  });
}

interface Draft {
  row: HoldingRow;
  debt: boolean;
  id: string;
  trigger?: 'amount-button' | 'update' | 'correct' | 'close';
}

@Component({
  imports: [
    PageHeading,
    DatePipe,
    NgTemplateOutlet,
    BalanceHistory,
    HoldingRowComponent,
    NewHolding,
    UpdateHolding,
    MatButtonModule,
    RouterLink,
  ],
  providers: [ReviewService],
  host: {
    '(window:beforeunload)': 'beforeUnload($event)',
    '(window:focus)': 'resume()',
    '(document:visibilitychange)': 'resume()',
  },
  styleUrl: './review.scss',
  templateUrl: './review.html',
})
export class Review {
  private readonly service = inject(ReviewService);
  private readonly history = inject(HistoryService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly injector = inject(Injector);
  private request = 0;
  protected readonly pendingSave = signal<ReviewItem | null>(null);
  protected readonly reviewDate = signal(today());
  protected readonly positions = signal<Holding[]>([]);
  protected readonly saved = signal<Holding[]>([]);
  protected readonly draft = signal<Draft | null>(null);
  protected readonly status = signal('');
  protected readonly saveError = signal('');
  protected readonly conflict = signal(false);
  protected readonly cancelPending = signal(false);
  protected readonly saving = signal(false);
  protected readonly loading = signal(true);
  protected readonly loadError = signal('');
  protected readonly reviewId = signal<string | undefined>(undefined);
  protected readonly description = holdingDescription;
  protected readonly debts = debts;
  protected readonly format = formatAmount;
  protected readonly money = displayMoney;
  protected readonly goldWeight = displayGoldWeight;
  protected readonly amountDue = amountDue;
  protected readonly positionCount = positionCount;
  protected readonly receipt = computed(() => totals(this.saved()));
  protected readonly currentTotals = computed(() => totals(this.positions()));
  protected readonly active = computed(() =>
    this.positions().filter(
      (item) =>
        !item.is_closure ||
        (item.holding_id === this.draft()?.row.source?.holding_id &&
          !this.draft()?.row.source?.is_closure),
    ),
  );
  protected readonly closed = computed(() =>
    this.positions().filter(
      (item) =>
        item.is_closure &&
        (item.holding_id !== this.draft()?.row.source?.holding_id ||
          !!this.draft()?.row.source?.is_closure),
    ),
  );
  protected readonly sections = computed(() => [
    {
      title: 'Assets',
      action: 'Add asset',
      debt: false,
      empty: 'Add cash, accounts, investments, gold or property.',
      rows: this.active().filter((item) => !(item.category in debts)),
    },
    {
      title: 'Liabilities',
      action: 'Add liability',
      debt: true,
      empty: 'Add credit balances, loans or other amounts you owe.',
      rows: this.active().filter((item) => item.category in debts),
    },
  ]);
  protected readonly references = computed(() =>
    holdingReferences([...this.positions(), ...this.saved()]),
  );

  constructor() {
    inject(ActivatedRoute)
      .queryParamMap.pipe(takeUntilDestroyed())
      .subscribe((params) => {
        const id = params.get('saved') ?? undefined;
        if (this.request && id === this.reviewId()) return;
        if (this.request) this.focusAfterRender('h1');
        this.reviewId.set(id);
        void this.load();
      });
  }

  canLeave() {
    return (
      !this.saving() && (!this.draft() || window.confirm('Discard your unsaved holding edits?'))
    );
  }

  protected beforeUnload(event: BeforeUnloadEvent) {
    if (this.saving() || this.draft()) {
      event.preventDefault();
      event.returnValue = '';
    }
  }

  protected async load() {
    const request = ++this.request;
    this.loading.set(true);
    this.loadError.set('');
    this.saved.set([]);
    this.positions.set([]);
    this.clearDraft();
    this.status.set('');
    this.reviewDate.set(today());
    try {
      const items = await this.service.load(this.reviewDate(), this.reviewId());
      if (!this.isCurrent(request)) return;
      if (this.reviewId()) {
        if (!items.length) throw new Error('Review not found.');
        this.saved.set(items);
      } else this.positions.set(items);
    } catch {
      if (this.isCurrent(request)) this.loadError.set('Could not load your balances. Try again.');
    } finally {
      if (this.isCurrent(request)) this.loading.set(false);
    }
  }

  protected resume() {
    if (
      !document.hidden &&
      !this.loading() &&
      !this.saving() &&
      !this.reviewId() &&
      this.reviewDate() !== today() &&
      !this.pendingSave()
    ) {
      void this.refreshDay();
    }
  }

  // Refresh positions as a unit before opening or saving across a calendar boundary.
  protected async refreshDay() {
    const date = today();
    if (date === this.reviewDate()) return true;
    const draft = this.draft();
    if (!draft) {
      await this.load();
      return !this.loadError() && !this.loading() && !this.destroyRef.destroyed;
    }
    const request = this.request;
    this.saving.set(true);
    try {
      const items = await this.service.load(date);
      if (!this.isCurrent(request)) return false;
      const previousDate = this.reviewDate();
      this.reviewDate.set(date);
      this.positions.set(items);
      const source = draft.row.source;
      const current = items.find((item) => item.holding_id === source?.holding_id);
      if (source && (!current || current.entry_id !== source.entry_id)) {
        this.draft.set({ ...draft, row: this.rebuildRow(draft, source, previousDate) });
        this.conflict.set(true);
        this.saveError.set(
          'The day changed and this balance has a newer entry. Refresh and review your edit.',
        );
        this.focusAfterRender('app-update-holding .reconcile');
        return false;
      }
      this.draft.set({ ...draft, row: this.rebuildRow(draft, current, previousDate) });
      this.saveError.set('The day changed. Check the valuation date and save again.');
      this.focusAfterRender(
        draft.row.source
          ? 'app-update-holding input[name=valuationDate], app-update-holding input[name=closedOn]'
          : 'app-new-holding input[name=valuationDate]',
      );
      return false;
    } catch {
      if (this.isCurrent(request))
        this.saveError.set('Could not refresh today’s balances. Try again.');
      return false;
    } finally {
      if (this.isCurrent(request)) this.saving.set(false);
    }
  }

  private rebuildRow(draft: Draft, source: Holding | undefined, previousDate: string) {
    const old = draft.row.form;
    const row = createHolding(old.controls.category.value, this.reviewDate(), source);
    row.form.patchValue(old.getRawValue());
    for (const name of ['valuationDate', 'closedOn'] as const) {
      const control = old.controls[name];
      if (control.pristine && control.value === previousDate && !source?.is_closure)
        row.form.controls[name].setValue(this.reviewDate());
      if (control.dirty) row.form.controls[name].markAsDirty();
    }
    if (old.controls.weightGrams.dirty) row.form.controls.weightGrams.markAsDirty();
    return row;
  }

  protected async add(debt: boolean) {
    if (this.draft() || this.loading() || this.saving()) return;
    if (this.reviewDate() !== today() && !(await this.refreshDay())) return;
    this.open(createHolding(debt ? 'long_term_debt' : 'cash', this.reviewDate()), debt);
    this.focusAfterRender('app-new-holding select[name=category]');
  }

  protected async edit(item: Holding, closing = false, trigger: Draft['trigger'] = 'update') {
    if (this.draft() || this.loading() || this.saving()) return;
    if (this.reviewDate() !== today()) {
      if (!(await this.refreshDay())) return;
      const current = this.positions().find((row) => row.holding_id === item.holding_id);
      if (!current) return;
      item = current;
    }
    if (item.is_closure && closing) return;
    const row = createHolding(item.category, this.reviewDate(), item);
    row.form.controls.closing.setValue(closing);
    if (item.is_closure && item.valuation_date) {
      const prior = new Date(item.valuation_date + 'T00:00:00Z');
      prior.setUTCDate(prior.getUTCDate() - 1);
      row.form.patchValue({
        valuationDate: prior.toISOString().slice(0, 10),
        amount: '',
        due: '',
        weightGrams: '',
      });
    }
    if (closing && item.category in debts) row.form.controls.finalAmount.setValue('0');
    this.open(row, item.category in debts, trigger);
    this.focusAfterRender(
      'app-update-holding input[name=' + (closing ? 'finalAmount' : 'amount') + ']',
      !closing,
    );
  }

  private open(row: HoldingRow, debt: boolean, trigger?: Draft['trigger']) {
    this.status.set('');
    this.saveError.set('');
    this.conflict.set(false);
    this.cancelPending.set(false);
    this.pendingSave.set(null);
    this.draft.set({ row, debt, id: crypto.randomUUID(), trigger });
  }

  private clearDraft() {
    this.draft.set(null);
    this.saveError.set('');
    this.conflict.set(false);
    this.cancelPending.set(false);
    this.pendingSave.set(null);
  }

  private isCurrent(request: number) {
    return !this.destroyRef.destroyed && request === this.request;
  }

  protected async cancel() {
    const draft = this.draft();
    if (!draft || this.saving()) return;
    if (this.pendingSave()) {
      const request = this.request;
      this.cancelPending.set(true);
      this.saving.set(true);
      try {
        const outcome = await this.service.cancelHolding(draft.id);
        this.history.revision.update((v) => v + 1);
        if (!this.isCurrent(request)) return;
        const date = today();
        const items = await this.service.load(date);
        if (!this.isCurrent(request)) return;
        this.reviewDate.set(date);
        this.positions.set(items);
        if (outcome)
          this.status.set(
            this.holdingName(outcome.holding_id, 'This holding') + ' was already saved.',
          );
      } catch {
        if (this.isCurrent(request)) {
          this.saveError.set(
            'Could not confirm cancellation. Check your connection and choose Cancel again.',
          );
          this.focusAfterRender(
            'app-new-holding .actions button:first-child, app-update-holding .actions button:first-child',
          );
        }
        return;
      } finally {
        if (this.isCurrent(request)) this.saving.set(false);
      }
    }
    this.clearDraft();
    if (this.reviewDate() !== today()) await this.refreshDay();
    this.restoreFocus(draft);
  }

  protected async saveNew() {
    const draft = this.draft();
    if (!draft || draft.row.source || this.saving() || this.cancelPending()) return;
    if (!this.pendingSave() && this.reviewDate() !== today()) {
      await this.refreshDay();
      return;
    }
    if (this.pendingSave()) {
      this.retrySave();
      return;
    }
    if (draft.row.form.invalid) {
      draft.row.form.markAllAsTouched();
      this.focusAfterRender('app-new-holding [aria-invalid="true"]');
      return;
    }
    void this.saveDraft(reviewItem(draft.row));
  }

  protected retrySave() {
    const item = this.pendingSave();
    if (item) void this.saveDraft(item);
  }

  protected async saveDraft(item: ReviewItem) {
    const draft = this.draft();
    if (!draft || this.saving() || this.cancelPending() || this.conflict()) return;
    if (!this.pendingSave() && this.reviewDate() !== today()) {
      await this.refreshDay();
      return;
    }
    const request = this.request;
    this.saving.set(true);
    this.pendingSave.set(item);
    this.saveError.set('');
    let writeConfirmed = false;
    try {
      const outcome = await this.service.saveHolding(today(), item, draft.id);
      writeConfirmed = true;
      this.history.revision.update((v) => v + 1);
      if (!this.isCurrent(request)) return;
      const date = today();
      const items = await this.service.load(date);
      if (!this.isCurrent(request)) return;
      this.reviewDate.set(date);
      this.positions.set(items);
      const name = this.holdingName(outcome.holding_id, draft.row.form.controls.name.value);
      this.clearDraft();
      this.status.set(
        item.is_closure
          ? name + ' closed.'
          : outcome.affects_current === false
            ? 'Earlier balance saved for ' + name + '.'
            : name + ' saved.',
      );
      this.restoreFocus(draft);
    } catch (error) {
      if (!this.isCurrent(request)) return;
      // A validation rejection rolls back the transaction. An ambiguous response
      // or failed read after a successful write must retain the submitted intent.
      if (!writeConfirmed && error instanceof ReviewValidationError && error.field !== 'request') {
        this.pendingSave.set(null);
        this.draft.set({ ...draft, id: crypto.randomUUID() });
      }
      this.saveError.set(
        !writeConfirmed && error instanceof ReviewValidationError
          ? error.message
          : 'Could not confirm the save. Retry to check the result, or cancel to refresh before editing.',
      );
      if (!writeConfirmed && error instanceof ReviewValidationError && error.field === 'stale') {
        this.conflict.set(true);
        try {
          const refreshed = await this.service.load(today());
          if (this.isCurrent(request)) this.positions.set(refreshed);
        } catch {
          if (this.isCurrent(request))
            this.saveError.set(
              'This holding changed. Reconnect and refresh the balance before saving again.',
            );
        }
      }
      this.focusAfterRender(
        this.conflict()
          ? 'app-update-holding .reconcile'
          : 'app-new-holding .actions button:last-child, app-update-holding .actions button:last-child',
      );
    } finally {
      if (this.isCurrent(request)) {
        this.saving.set(false);
        if (
          this.draft() &&
          !this.pendingSave() &&
          !this.conflict() &&
          this.reviewDate() !== today()
        )
          await this.refreshDay();
      }
    }
  }

  protected async rebase() {
    const draft = this.draft();
    if (!draft?.row.source || !this.conflict() || this.saving()) return;
    const request = this.request;
    this.saving.set(true);
    try {
      const date = today();
      const items = await this.service.load(date);
      if (!this.isCurrent(request)) return;
      const previousDate = this.reviewDate();
      this.reviewDate.set(date);
      this.positions.set(items);
      const current = items.find((i) => i.holding_id === draft.row.source?.holding_id);
      if (!current || (current.is_closure && !draft.row.source.is_closure)) {
        this.saveError.set('This holding is closed or unavailable. Cancel to leave your edit.');
        return;
      }
      const row = this.rebuildRow(draft, current, previousDate);
      this.draft.set({ ...draft, row, id: crypto.randomUUID() });
      this.pendingSave.set(null);
      this.conflict.set(false);
      this.saveError.set('');
      this.focusAfterRender(
        'app-update-holding input[name=' +
          (row.form.controls.closing.value ? 'finalAmount' : 'amount') +
          ']',
      );
    } catch {
      if (this.isCurrent(request)) this.saveError.set('Could not refresh the balance. Try again.');
    } finally {
      if (this.isCurrent(request)) this.saving.set(false);
    }
  }

  private holdingName(id: string, fallback: string) {
    const name = this.positions().find((item) => item.holding_id === id)?.name ?? fallback;
    const reference = this.references().get(id);
    return reference ? name + ' · ' + reference : name;
  }

  private restoreFocus(draft: Draft) {
    const id = draft.row.source?.holding_id;
    const fallback = '#' + (draft.debt ? 'debt' : 'asset') + ' .add';
    afterNextRender(
      () => {
        const host = this.host.nativeElement;
        const row = host.querySelector('[id="holding-' + id + '"]');
        const candidates = [draft.trigger, 'update', 'correct'].filter(Boolean);
        for (const action of candidates) {
          const target = row?.querySelector<HTMLButtonElement>('.' + action);
          if (target && !target.disabled && !target.closest('details:not([open])')) {
            target.focus();
            return;
          }
        }
        host.querySelector<HTMLElement>(fallback)?.focus();
      },
      { injector: this.injector },
    );
  }

  private focusAfterRender(selector: string, select = false) {
    afterNextRender(
      () => {
        const target = this.host.nativeElement.querySelector<HTMLElement>(selector);
        target?.focus();
        if (select && target instanceof HTMLInputElement) target.select();
      },
      { injector: this.injector },
    );
  }
}
