import { prepareChart } from './chart-loader';
import { pageRead, resourcePage, type PageRead } from '../shared/page-read';
import { displayGoldWeight } from '../shared/gold-weight';
import { DatePipe, NgTemplateOutlet } from '@angular/common';
import {
  afterNextRender,
  type AnimationCallbackEvent,
  Component,
  computed,
  DestroyRef,
  effect,
  ElementRef,
  inject,
  Injector,
  signal,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MatButtonModule } from '@angular/material/button';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { injectMoney } from '../shared/money-display';
import { type Currency } from '../shared/money';
import { amountDue, netWorth, Valuation } from '../shared/net-worth';
import { HistoryService } from '../dashboard/history-service';
import { createHolding, HoldingRow, rebuildHolding, reviewItem, today } from './holding-form';
import { FirstBalanceChoices } from './first-balance-choices';
import { NewHolding } from './new-holding';
import { UpdateHolding } from './update-holding';
import { HoldingRowComponent } from './holding-row';
import { BalanceHistory } from './balance-history';
import { holdingReferences } from '../shared/holding-references';
import { holdingDescription } from '../shared/holding-details';
import { debts, type Category } from '../shared/holding-category';
import { Holding, ReviewItem, ReviewService, ReviewValidationError } from './review-service';
import { NetWorthData } from '../dashboard/net-worth-data';
import { NetWorthDetails } from './net-worth-details';
import { RelatedBalances, type Member } from './related-balances';
import type { GroupReceipt } from './balance-group-service';
import { PageHeading } from '../shared/page-heading';
import { DataHeading } from '../shared/data-heading';
import { SavingsDestinationRequest } from '../shared/savings-destination-request';
import { SilkState } from '../shared/silk-state';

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
  firstCategory?: Category;
  savingsMonth?: string;
  trigger?: 'update' | 'correct' | 'close';
}

@Component({
  imports: [
    DataHeading,
    PageHeading,
    SilkState,
    FirstBalanceChoices,
    NetWorthDetails,
    DatePipe,
    NgTemplateOutlet,
    BalanceHistory,
    HoldingRowComponent,
    NewHolding,
    RelatedBalances,
    UpdateHolding,
    MatButtonModule,
    RouterLink,
  ],
  providers: [ReviewService],
  viewProviders: [NetWorthData],
  host: {
    '(window:beforeunload)': 'beforeUnload($event)',
    '(window:focus)': 'resume()',
    '(document:visibilitychange)': 'resume()',
  },
  styleUrl: './review.scss',
  templateUrl: './review.html',
})
export class Review {
  protected readonly text = {
    closedOn: $localize`Closed on`,
    valuationDate: $localize`Valuation date`,
    finalBalance: $localize`Final balance`,
    balance: $localize`Balance`,
    savedReview: $localize`Saved review`,
    balances: $localize`Balances`,
    history: $localize`History`,
    item: $localize`item`,
    items: $localize`items`,
    carriedFrom: $localize`Carried from`,
    valued: $localize`Valued`,
    missing: $localize`Missing`,
    whatYouOwe: $localize`What you owe`,
    whatYouOwn: $localize`What you own`,
    aCreditCardBalanceLoan: $localize`A credit card balance, loan or mortgage.`,
    aBankAccountCashInvestments: $localize`A bank account, cash, investments or property.`,
    liability: $localize`Liability`,
    asset: $localize`Asset`,
    holding: $localize`Holding`,
  };

  private readonly service = inject(ReviewService);
  private readonly history = inject(HistoryService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly injector = inject(Injector);
  private request = 0;
  private initialized = false;
  protected readonly pendingSave = signal<ReviewItem | null>(null);
  protected readonly reviewDate = signal(today());
  protected readonly positions = signal<Holding[]>([]);
  protected readonly saved = signal<Holding[]>([]);
  protected readonly draft = signal<Draft | null>(null);
  protected readonly status = signal('');
  protected readonly savedRow = signal<{
    id: string;
    message: string;
    first?: boolean;
    savingsMonth?: string;
  } | null>(null);
  protected readonly saveError = signal('');
  protected readonly conflict = signal(false);
  protected readonly cancelPending = signal(false);
  protected readonly saving = signal(false);
  protected readonly relatedOpen = signal(false);
  protected readonly relatedBusy = signal(false);
  protected readonly related = viewChild(RelatedBalances);
  protected groupCurrency(draft: Draft) {
    return draft.row.source?.currency ?? draft.row.form.controls.currency.value;
  }

  protected resumeSingle(member: Member) {
    const initiating = this.draft();
    this.open(
      member.row,
      member.debt,
      member.row.source === initiating?.row.source
        ? initiating?.trigger
        : member.action === 'close'
          ? 'close'
          : 'update',
    );
    this.focusAfterRender(
      member.row.source
        ? 'app-update-holding input[name=amount], app-update-holding input[name=finalAmount]'
        : '#asset app-new-holding select, #debt app-new-holding select',
    );
  }

  protected async finishRelated(event: {
    receipt?: GroupReceipt;
    positions?: Holding[];
    date?: string;
  }) {
    const draft = this.draft();
    if (!draft) return;
    if (event.positions && event.date) {
      this.positions.set(event.positions);
      this.reviewDate.set(event.date);
    }
    this.clearDraft();
    if (!event.receipt) {
      this.restoreFocus(draft);
      return;
    }
    this.history.revision.update((value) => value + 1);
    if (event.receipt.currency !== this.currency()) {
      await this.router.navigate(['/review'], {
        queryParams: { view: 'balances', currency: event.receipt.currency },
      });
      if (this.destroyRef.destroyed) return;
    }
    const rows = event.receipt.rows;
    const focus =
      rows.find((row) => row.holding_id === draft.row.source?.holding_id) ??
      rows.find((row) => row.action !== 'reference')!;
    const count = rows.filter((row) => row.action !== 'reference').length;
    const message =
      count === 1
        ? $localize`One balance saved`
        : $localize`${count}:count: balances saved together`;
    this.status.set(message + '.');
    if (
      focus.action !== 'close' &&
      this.positions().some((item) => item.holding_id === focus.holding_id && !item.is_closure)
    )
      this.savedRow.set({ id: focus.holding_id, message });
    this.restoreFocus(draft, focus.holding_id, focus.action === 'close');
  }
  protected readonly loading = signal(true);
  private readonly loadError = signal(false);
  protected readonly reviewId = signal<string | undefined>(undefined);
  protected readonly description = holdingDescription;
  protected readonly debts = debts;
  protected readonly money = injectMoney();
  protected readonly goldWeight = displayGoldWeight;
  protected readonly amountDue = amountDue;
  protected readonly worth = inject(NetWorthData);
  private readonly router = inject(Router);
  protected readonly view = signal<'balances' | 'breakdown' | 'history'>('breakdown');
  protected readonly subject = computed(() => {
    if (this.reviewId()) return $localize`your saved review`;
    if (this.view() === 'history') return $localize`your net worth history`;
    return this.view() === 'balances' ? $localize`your balances` : $localize`your net worth`;
  });

  private readonly historyRead = resourcePage(
    this.subject,
    () => this.worth.history.reload(),
    this.worth.history,
  );
  private readonly firstSave = signal<{ currency: Currency; message: string } | null>(null);
  protected readonly saveConfirmation = computed(() => {
    const saved = this.firstSave();
    return saved &&
      this.currency() === saved.currency &&
      this.worth.breakdownReady() &&
      this.worth.latest()?.totals
      ? saved.message
      : null;
  });
  protected readonly firstWorth = computed(
    () => this.worth.breakdownReady() && !this.worth.currencies().length,
  );
  protected readonly details = viewChild(NetWorthDetails);
  private readonly breakdownRead = resourcePage(
    this.subject,
    () => this.retryNetWorth(),
    ...this.worth.reads,
  );
  readonly pageRead = computed<PageRead | null>(() => {
    if (this.worth.separate()) {
      // An empty first response isn't enough to reveal a dashboard of dashes.
      if (
        !this.worth.currencies().length &&
        this.worth.reads.some((read) => read.status() === 'loading')
      ) {
        return { subject: this.subject(), phase: 'loading' };
      }
      return this.breakdownRead();
    }
    if (this.worth.enabled()) return this.historyRead();
    return pageRead(this.subject(), this.loading(), this.loadError(), () => void this.load(true));
  });
  protected readonly partialFailure = computed(() => {
    const chart = this.details()?.chartFailure();
    if (chart === 'retrying' || this.worth.reads.some((read) => read.status() === 'reloading'))
      return 'retrying';
    return chart === 'error' || this.worth.reads.some((read) => read.error()) ? 'error' : null;
  });

  protected retryNetWorth() {
    if (this.partialFailure() !== 'error') return;
    for (const read of this.worth.reads) {
      if (read.error()) read.reload();
    }
    this.details()?.retryChart();
  }

  protected readonly currency = computed(() =>
    this.view() === 'balances'
      ? (this.draft()?.row.source?.currency ??
        this.worth.requestedCurrency() ??
        this.worth.defaultCurrency(this.currentTotals().map((row) => row.currency)))
      : this.worth.currency(),
  );
  readonly navigationCurrency = this.currency;
  protected readonly receipt = computed(() => totals(this.saved()));
  protected readonly currentTotals = computed(() => totals(this.positions()));
  // Keep a draft in its original section if another tab closes the holding.
  private inArchive(item: Holding) {
    const source = this.draft()?.row.source;
    return source && source.holding_id === item.holding_id ? source.is_closure : item.is_closure;
  }
  protected readonly active = computed(() =>
    this.positions().filter((item) => !this.inArchive(item)),
  );
  protected readonly closed = computed(() =>
    this.positions()
      .filter((item) => item.currency === this.currency() && this.inArchive(item))
      .sort((left, right) => (right.valuation_date ?? '').localeCompare(left.valuation_date ?? '')),
  );
  protected readonly sections = computed(() => [
    {
      title: $localize`Assets`,
      action: $localize`Add asset`,
      debt: false,
      empty: $localize`Add cash, accounts, investments, gold or property.`,
      rows: this.active().filter(
        (item) => item.currency === this.currency() && !(item.category in debts),
      ),
    },
    {
      title: $localize`Liabilities`,
      action: $localize`Add liability`,
      debt: true,
      empty: $localize`Add credit balances, loans or other amounts you owe.`,
      rows: this.active().filter(
        (item) => item.currency === this.currency() && item.category in debts,
      ),
    },
  ]);
  protected readonly references = computed(() =>
    holdingReferences([...this.positions(), ...this.saved()]),
  );

  constructor() {
    effect((onCleanup) => {
      if (!this.saveConfirmation()) return;
      const timer = setTimeout(() => this.firstSave.set(null), 3000);
      onCleanup(() => clearTimeout(timer));
    });
    inject(ActivatedRoute)
      .queryParamMap.pipe(takeUntilDestroyed())
      .subscribe((params) => {
        const id = params.get('saved') ?? undefined;
        const requestedView = params.get('view');
        const view =
          !id && (requestedView === 'balances' || requestedView === 'history')
            ? requestedView
            : 'breakdown';
        const choice = params.get('currency');
        const currency = choice === 'EUR' || choice === 'DZD' ? choice : null;
        const changed = id !== this.reviewId() || view !== this.view();
        const currencyChanged = currency !== this.worth.requestedCurrency();
        this.reviewId.set(id);
        this.view.set(view);
        this.worth.requestedCurrency.set(currency);
        this.worth.enabled.set(!id && view !== 'balances');
        this.worth.separate.set(!id && view === 'breakdown');
        if (!id && view === 'breakdown' && (changed || !this.initialized)) prepareChart();
        if (changed || currencyChanged) {
          if (changed || currency !== this.firstSave()?.currency) this.firstSave.set(null);
          this.clearDraft();
          this.savedRow.set(null);
          this.status.set('');
        }
        if (this.initialized && changed) this.focusAfterRender('h1');
        this.initialized = true;
        if (id || view === 'balances') {
          if (!this.request || changed) void this.load();
        } else if (changed) {
          // Ignore late ledger responses after switching to Net worth.
          this.request++;
        }
      });
  }

  hasPendingEdits() {
    return this.saving() || this.relatedBusy() || !!this.draft();
  }

  canLeave() {
    return (
      !this.saving() &&
      !this.relatedBusy() &&
      (!this.draft() || window.confirm($localize`Discard your unsaved holding edits?`))
    );
  }

  protected beforeUnload(event: BeforeUnloadEvent) {
    if (this.saving() || this.draft()) {
      event.preventDefault();
      event.returnValue = '';
    }
  }

  protected async load(retrying = false) {
    const source = this.router.currentNavigation()?.extras.info;
    const request = ++this.request;
    this.loading.set(true);
    this.loadError.set(retrying);
    this.saved.set([]);
    this.positions.set([]);
    this.clearDraft();
    this.savedRow.set(null);
    this.status.set('');
    this.reviewDate.set(today());
    try {
      const items = await this.service.load(this.reviewDate(), this.reviewId());
      if (!this.isCurrent(request)) return;
      if (this.reviewId()) {
        if (!items.length) throw new Error('Review not found.');
        this.saved.set(items);
      } else this.positions.set(items);
      this.loadError.set(false);
    } catch {
      if (this.isCurrent(request)) this.loadError.set(true);
    } finally {
      if (this.isCurrent(request)) this.loading.set(false);
    }
    if (
      this.isCurrent(request) &&
      !this.loadError() &&
      this.view() === 'balances' &&
      source instanceof SavingsDestinationRequest
    ) {
      await this.add('cash', source);
    }
  }

  protected resume() {
    if (
      !document.hidden &&
      !this.loading() &&
      !this.saving() &&
      !this.reviewId() &&
      this.view() === 'balances' &&
      this.reviewDate() !== today() &&
      !this.pendingSave() &&
      !this.relatedOpen()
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
    // A picker already open at midnight can replace the draft during this read.
    const stillEditing = () =>
      this.isCurrent(request) && this.draft() === draft && !this.relatedOpen();
    this.saving.set(true);
    try {
      const items = await this.service.load(date);
      if (!stillEditing()) return false;
      const previousDate = this.reviewDate();
      this.reviewDate.set(date);
      this.positions.set(items);
      const source = draft.row.source;
      const current = items.find((item) => item.holding_id === source?.holding_id);
      if (source && (!current || current.entry_id !== source.entry_id)) {
        this.draft.set({ ...draft, row: this.rebuildRow(draft, source, previousDate) });
        this.conflict.set(true);
        this.saveError.set(
          $localize`The day changed and this balance has a newer entry. Refresh and review your edit.`,
        );
        this.focusAfterRender('app-update-holding .reconcile');
        return false;
      }
      this.draft.set({ ...draft, row: this.rebuildRow(draft, current, previousDate) });
      this.saveError.set($localize`The day changed. Check the valuation date and save again.`);
      this.focusAfterRender(
        draft.row.source
          ? 'app-update-holding input[name=valuationDate], app-update-holding input[name=closedOn]'
          : 'app-new-holding input[name=valuationDate]',
      );
      return false;
    } catch {
      if (stillEditing())
        this.saveError.set($localize`Could not refresh today’s balances. Try again.`);
      return false;
    } finally {
      if (this.isCurrent(request)) this.saving.set(false);
    }
  }

  private rebuildRow(draft: Draft, source: Holding | undefined, previousDate: string) {
    const old = draft.row.form;
    const row = rebuildHolding(draft.row, this.reviewDate(), source);
    for (const name of ['valuationDate', 'closedOn'] as const) {
      const control = old.controls[name];
      if (control.pristine && control.value === previousDate && !source?.is_closure)
        row.form.controls[name].setValue(this.reviewDate());
    }
    return row;
  }

  protected async add(category: Category, destination?: SavingsDestinationRequest) {
    if (this.draft() || this.saving()) return;
    const first = this.firstWorth();
    if (first) this.reviewDate.set(today());
    else if (this.loading() || (this.reviewDate() !== today() && !(await this.refreshDay())))
      return;
    const row = createHolding(category, this.reviewDate());
    row.form.controls.currency.setValue(this.currency());
    if (destination && destination.monthEnd < this.reviewDate()) {
      row.form.controls.valuationDate.setValue(destination.monthEnd);
    }
    this.open(row, category in debts, undefined, destination?.monthEnd.slice(0, 7));
    this.focusAfterRender(
      first ? 'app-new-holding input[name=name]' : 'app-new-holding select[name=category]',
    );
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

  private open(row: HoldingRow, debt: boolean, trigger?: Draft['trigger'], savingsMonth?: string) {
    this.savedRow.set(null);
    this.status.set('');
    this.saveError.set('');
    this.conflict.set(false);
    this.cancelPending.set(false);
    this.pendingSave.set(null);
    const firstCategory = this.firstWorth() ? row.form.controls.category.value : undefined;
    this.draft.set({ row, debt, id: crypto.randomUUID(), trigger, savingsMonth, firstCategory });
  }

  private clearDraft() {
    this.relatedOpen.set(false);
    this.relatedBusy.set(false);
    this.draft.set(null);
    this.saveError.set('');
    this.conflict.set(false);
    this.cancelPending.set(false);
    this.pendingSave.set(null);
  }

  private isCurrent(request: number) {
    return !this.destroyRef.destroyed && request === this.request;
  }

  protected dismissFirstEditor({ target, animationComplete }: AnimationCallbackEvent) {
    if (
      !this.firstSave() ||
      !(target instanceof HTMLElement) ||
      !window.matchMedia?.('(prefers-reduced-motion: no-preference)').matches
    ) {
      animationComplete();
      return;
    }
    // Let the snapshot take its place immediately, even on a fast response.
    target.inert = true;
    target.style.position = 'absolute';
    target.style.insetInline = '0';
    const fade = target.animate([{ opacity: 1 }, { opacity: 0 }], {
      duration: 125,
      easing: getComputedStyle(target).getPropertyValue('--fish-ease-out').trim(),
      fill: 'forwards',
    });
    void fade.finished.then(animationComplete, animationComplete);
  }

  private showFirstBalance(draft: Draft) {
    const currency = draft.row.form.controls.currency.value;
    const name = draft.row.form.controls.name.value.trim();
    this.firstSave.set({
      currency,
      message: name.length <= 18 ? $localize`${name}:name: saved.` : $localize`Balance saved.`,
    });
    this.clearDraft();
    this.saving.set(false);
    if (currency !== this.currency()) {
      void this.router.navigate(['/review'], { queryParams: { currency }, replaceUrl: true });
    }
    this.history.revision.update((value) => value + 1);
    this.focusAfterRender('h1');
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
        if (this.isCurrent(request) && this.firstWorth()) {
          if (outcome) this.showFirstBalance(draft);
          else {
            this.clearDraft();
            this.restoreFocus(draft);
          }
          return;
        }
        this.history.revision.update((v) => v + 1);
        if (!this.isCurrent(request)) return;
        const date = today();
        const items = await this.service.load(date);
        if (!this.isCurrent(request)) return;
        this.reviewDate.set(date);
        this.positions.set(items);
        if (outcome)
          this.status.set(
            $localize`${this.holdingName(outcome.holding_id, $localize`This holding`)}:name: was already saved.`,
          );
      } catch {
        if (this.isCurrent(request)) {
          this.saveError.set(
            $localize`Could not confirm cancellation. Check your connection and choose Cancel again.`,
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
      const first = !draft.row.source && !this.positions().length;
      const outcome = await this.service.saveHolding(today(), item, draft.id);
      writeConfirmed = true;
      if (this.isCurrent(request) && this.firstWorth()) {
        this.showFirstBalance(draft);
        return;
      }
      this.history.revision.update((v) => v + 1);
      if (!this.isCurrent(request)) return;
      const date = today();
      const items = await this.service.load(date);
      if (!this.isCurrent(request)) return;
      this.reviewDate.set(date);
      this.positions.set(items);
      const name = this.holdingName(outcome.holding_id, draft.row.form.controls.name.value);
      this.clearDraft();
      const savedCurrency = items.find(
        (entry) => entry.holding_id === outcome.holding_id,
      )?.currency;
      if (savedCurrency && savedCurrency !== this.currency()) {
        this.saving.set(false);
        await this.router.navigate(['/review'], {
          queryParams: { view: 'balances', currency: savedCurrency },
        });
      }
      this.status.set(
        item.is_closure
          ? $localize`${name}:name: moved to Closed holdings.`
          : outcome.affects_current === false
            ? $localize`Earlier balance saved for ${name}:name:.`
            : $localize`${name}:name: saved.`,
      );
      if (!item.is_closure) {
        this.savedRow.set({
          id: outcome.holding_id,
          savingsMonth: draft.savingsMonth,
          first:
            first &&
            items.length === 1 &&
            savedCurrency === this.currency() &&
            outcome.affects_current !== false,
          message:
            outcome.affects_current === false ? $localize`Earlier balance saved` : $localize`Saved`,
        });
      }
      this.restoreFocus(draft, outcome.holding_id, item.is_closure);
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
          : $localize`Could not confirm the save. Retry to check the result, or cancel to refresh before editing.`,
      );
      if (!writeConfirmed && error instanceof ReviewValidationError && error.field === 'stale') {
        this.conflict.set(true);
        try {
          const refreshed = await this.service.load(today());
          if (this.isCurrent(request)) this.positions.set(refreshed);
        } catch {
          if (this.isCurrent(request))
            this.saveError.set(
              $localize`This holding changed. Reconnect and refresh the balance before saving again.`,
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
        this.saveError.set(
          $localize`This holding is closed or unavailable. Cancel to leave your edit.`,
        );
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
      if (this.isCurrent(request))
        this.saveError.set($localize`Could not refresh the balance. Try again.`);
    } finally {
      if (this.isCurrent(request)) this.saving.set(false);
    }
  }

  private holdingName(id: string, fallback: string) {
    const name = this.positions().find((item) => item.holding_id === id)?.name ?? fallback;
    const reference = this.references().get(id);
    return reference ? name + ' · ' + reference : name;
  }

  private restoreFocus(draft: Draft, id = draft.row.source?.holding_id, closed = false) {
    if (draft.firstCategory) {
      this.focusAfterRender('#pick-' + draft.firstCategory);
      return;
    }
    const fallback = '#' + (draft.debt ? 'debt' : 'asset') + ' .add';
    afterNextRender(
      () => {
        const host = this.host.nativeElement;
        const row = host.querySelector('[id="holding-' + id + '"]');
        const archive = host.querySelector<HTMLElement>('.archive summary');
        if (closed && archive) {
          archive.focus();
          return;
        }
        const candidates = [
          draft.trigger === 'correct' ? 'history-action' : draft.trigger,
          'update',
          'history-action',
        ].filter(Boolean);
        for (const action of candidates) {
          const target = row?.querySelector<HTMLButtonElement>('.' + action);
          if (target && !target.disabled && !target.closest('[hidden], details:not([open])')) {
            target.focus();
            return;
          }
        }
        (row?.closest('.archive') ? archive : host.querySelector<HTMLElement>(fallback))?.focus();
      },
      { injector: this.injector },
    );
  }

  private focusAfterRender(selector: string, select = false) {
    afterNextRender(
      () => {
        const target = this.host.nativeElement.querySelector<HTMLElement>(selector);
        const archive = target?.closest<HTMLDetailsElement>('details.archive');
        if (archive && target?.closest('app-update-holding')) archive.open = true;
        target?.focus();
        if (select && target instanceof HTMLInputElement) target.select();
      },
      { injector: this.injector },
    );
  }
}
