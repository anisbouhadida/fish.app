import { DatePipe } from '@angular/common';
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
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { displayMoney, formatAmount } from '../shared/money';
import { amountDue, netWorth, Valuation } from '../shared/net-worth';
import { HistoryService } from '../dashboard/history-service';
import { createHolding, HoldingRow, isCarried, reviewItem } from './holding-form';
import { HoldingRowComponent } from './holding-row';
import { BalanceHistory } from './balance-history';
import { holdingReferences } from '../shared/holding-references';
import { categories, debts } from '../shared/holding-category';
import { Holding, ReviewService, ReviewValidationError } from './review-service';

function today(): string {
  const date = new Date();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}-${month}-${day}`;
}

import { PageHeading } from '../shared/page-heading';

@Component({
  imports: [
    PageHeading,
    DatePipe,
    BalanceHistory,
    HoldingRowComponent,
    MatButtonModule,
    ReactiveFormsModule,
    RouterLink,
  ],
  providers: [ReviewService],
  host: { '(window:beforeunload)': 'beforeUnload($event)' },
  styleUrl: './review.scss',
  templateUrl: './review.html',
})
export class Review {
  private readonly service = inject(ReviewService);
  private readonly history = inject(HistoryService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly router = inject(Router);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly injector = inject(Injector);
  private request = 0;
  private committed = false;
  protected readonly date = new FormControl(today(), { nonNullable: true });
  protected readonly reviewDate = signal(this.date.value);
  protected readonly rows = signal<HoldingRow[]>([]);
  protected readonly unvalued = signal<Holding[]>([]);
  protected readonly saved = signal<Holding[]>([]);
  protected readonly loading = signal(true);
  protected readonly saving = signal(false);
  protected readonly loadError = signal('');
  protected readonly saveError = signal('');
  protected readonly submitted = signal(false);
  protected readonly closureErrors = signal<{ row: HoldingRow; target: string; label: string }[]>(
    [],
  );
  protected readonly categories = categories;
  protected readonly debts = debts;
  protected readonly amountDue = amountDue;
  protected readonly format = formatAmount;
  protected readonly money = displayMoney;
  protected readonly receipt = computed(() => {
    const items = this.saved().filter((item): item is Holding & Valuation => item.amount !== null);
    return (['EUR', 'DZD'] as const).flatMap((currency) => {
      const totals = netWorth(items, currency);
      return totals ? [{ currency, totals }] : [];
    });
  });
  protected readonly progressRevision = signal(0);
  protected readonly incrementProgress = (value: number) => value + 1;
  protected readonly progress = computed(() => {
    this.progressRevision();
    const rows = this.rows();
    const carried = rows.filter(isCarried).length;
    const closing = rows.filter((row) => row.form.controls.closing.value).length;
    return { carried, closing, updated: rows.length - carried - closing };
  });
  protected readonly sections = computed(() => {
    const rows = this.rows();
    return [
      {
        title: 'Assets',
        action: 'Add asset',
        debt: false,
        empty: 'Add cash, accounts, investments, gold or property.',
        rows: rows.filter((row) => !Object.hasOwn(debts, row.form.controls.category.value)),
      },
      {
        title: 'Liabilities',
        action: 'Add liability',
        debt: true,
        empty: 'Add credit balances, loans or other amounts you owe.',
        rows: rows.filter((row) => Object.hasOwn(debts, row.form.controls.category.value)),
      },
    ];
  });
  protected readonly references = computed(() =>
    holdingReferences([
      ...this.unvalued(),
      ...this.rows().flatMap((row) => (row.source ? [row.source] : [])),
      ...this.saved(),
    ]),
  );
  protected readonly duplicateNames = computed(() => {
    this.progressRevision();
    const names = this.rows().map((row) => row.form.controls.name.value.trim());
    const seen = new Set<string>();
    const duplicates = new Set<string>();
    for (const name of names) {
      if (name && seen.has(name)) duplicates.add(name);
      seen.add(name);
    }
    return duplicates;
  });
  protected readonly reviewId = signal<string | undefined>(undefined);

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

  private hasEdits() {
    return !this.committed && this.rows().some((row) => !isCarried(row));
  }

  canLeave(message = 'Discard your unsaved review edits?') {
    if (this.committed) return true;
    return !this.saving() && (!this.hasEdits() || window.confirm(message));
  }

  protected beforeUnload(event: BeforeUnloadEvent) {
    if (!this.committed && (this.saving() || this.hasEdits())) {
      event.preventDefault();
      event.returnValue = '';
    }
  }

  protected async load() {
    const request = ++this.request;
    this.loading.set(true);
    this.loadError.set('');
    this.clearSaveError();
    this.submitted.set(false);
    this.saved.set([]);
    this.rows.set([]);
    this.unvalued.set([]);
    this.committed = false;
    const date = this.reviewDate();
    try {
      const items = await this.service.load(date, this.reviewId());
      if (this.destroyRef.destroyed || request !== this.request) return;
      if (this.reviewId()) {
        if (!items.length) throw new Error('Review not found.');
        this.saved.set(items);
      } else {
        this.unvalued.set(items.filter((item) => item.amount === null));
        this.rows.set(
          items
            .filter((item) => item.amount !== null)
            .map((item) => createHolding(item.category, date, item)),
        );
      }
    } catch {
      if (request === this.request)
        this.loadError.set('Could not load this review. Check the date or try again.');
    } finally {
      if (request === this.request) this.loading.set(false);
    }
  }

  protected changeDate() {
    const date = this.date.value;
    if (!date || date === this.reviewDate()) {
      this.date.setValue(this.reviewDate());
      return;
    }
    if (!this.canLeave('Changing the review date will discard your edits. Continue?')) {
      this.date.setValue(this.reviewDate());
      return;
    }
    this.reviewDate.set(date);
    void this.load();
  }

  protected add(debt: boolean, source?: Holding) {
    const row = createHolding(
      source?.category ?? (debt ? 'long_term_debt' : 'cash'),
      this.reviewDate(),
      source,
    );
    if (source) this.unvalued.update((items) => items.filter((item) => item !== source));
    this.rows.update((rows) => [...rows, row]);
    this.focusAfterRender(
      `#${debt ? 'debt' : 'asset'} app-holding-row:last-of-type input[name=amount]`,
    );
  }

  protected remove(row: HoldingRow, debt: boolean) {
    if (this.closureErrors().length) this.clearSaveError();
    const source = row.source;
    if (source) this.unvalued.update((items) => [...items, source]);
    this.rows.update((rows) => rows.filter((item) => item !== row));
    this.focusAfterRender(`#${debt ? 'debt' : 'asset'} .add`);
  }

  protected async submit() {
    const rows = this.rows();
    if (this.saving() || this.loading() || this.committed || !rows.length) return;
    this.clearSaveError();
    if (rows.some((row) => row.form.invalid)) {
      for (const row of rows) row.form.markAllAsTouched();
      this.submitted.set(true);
      this.focusAfterRender(
        this.reviewErrors().length > 1 ? '#review-errors' : 'app-holding-row [aria-invalid="true"]',
      );
      return;
    }
    this.saving.set(true);
    const request = this.request;
    try {
      const expected = rows.flatMap((row) => (row.source?.entry_id ? [row.source.entry_id] : []));
      const id = await this.service.save(this.reviewDate(), rows.map(reviewItem), expected);
      // Overview may already be visible if navigation beat the save response.
      this.history.revision.update((value) => value + 1);
      if (this.destroyRef.destroyed || request !== this.request) return;
      this.committed = true;
      await this.router.navigate(['/review'], { queryParams: { saved: id } });
    } catch (error) {
      if (this.destroyRef.destroyed || request !== this.request) return;
      // The RPC identifies the conflict type, but does not name a holding.
      if (error instanceof ReviewValidationError && error.field === 'closure') {
        this.closureErrors.set(this.closureDates());
      }
      this.saveError.set(
        error instanceof ReviewValidationError
          ? error.message
          : 'Could not save this review. Your edits are here. Check your connection and try again.',
      );
      const errors = this.closureErrors();
      this.focusAfterRender(errors.length === 1 ? '#' + errors[0].target : '#review-save-error');
    } finally {
      this.saving.set(false);
    }
  }

  private closureDates() {
    return this.sections().flatMap(({ debt, rows }) =>
      rows.flatMap((row, index) => {
        const { closing, name, currency } = row.form.controls;
        if (!closing.value) return [];
        const position = (debt ? 'Liability ' : 'Asset ') + (index + 1);
        const label = [name.value, currency.value, position].join(' · ');
        const target = (debt ? 'debt' : 'asset') + '-error-' + index + '-closure';
        return [{ row, target, label }];
      }),
    );
  }

  protected clearSaveError() {
    this.closureErrors.set([]);
    this.saveError.set('');
  }

  protected include(item: Holding) {
    this.add(Object.hasOwn(debts, item.category), item);
  }

  protected reviewErrors() {
    return this.sections().flatMap((section) =>
      section.rows.flatMap((row, index) => {
        if (!row.form.touched || !row.form.invalid || !row.form.errors?.['field']) return [];
        const prefix = section.debt ? 'debt' : 'asset';
        return [
          {
            target: prefix + '-error-' + index + '-field',
            label:
              row.form.controls.name.value.trim() ||
              (section.debt ? 'Liability ' : 'Asset ') + (index + 1),
            message: String(row.form.errors['message']),
          },
        ];
      }),
    );
  }

  protected focusError(event: MouseEvent, target: string) {
    event.preventDefault();
    this.focusTarget('#' + target);
  }

  private focusTarget(selector: string) {
    const target = this.host.nativeElement.querySelector<HTMLElement>(selector);
    const details = target?.closest('details');
    if (details) details.open = true;
    target?.focus();
  }

  private focusAfterRender(selector: string) {
    afterNextRender(() => this.focusTarget(selector), {
      injector: this.injector,
    });
  }
}
