import {
  afterNextRender,
  Component,
  computed,
  ElementRef,
  inject,
  Injector,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { formatAmount } from '../shared/money';
import { createHolding, HoldingRow, reviewItem } from './holding-form';
import { HoldingRowComponent } from './holding-row';
import { categories, debts, Holding, ReviewService, ReviewValidationError } from './review-service';

function today(): string {
  const date = new Date();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}-${month}-${day}`;
}

@Component({
  imports: [HoldingRowComponent, MatButtonModule, ReactiveFormsModule, RouterLink],
  providers: [ReviewService],
  styleUrl: './review.scss',
  templateUrl: './review.html',
})
export class Review {
  private readonly service = inject(ReviewService);
  private readonly router = inject(Router);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly injector = inject(Injector);
  private request = 0;
  protected readonly date = new FormControl(today(), { nonNullable: true });
  protected readonly reviewDate = signal(this.date.value);
  protected readonly rows = signal<HoldingRow[]>([]);
  protected readonly saved = signal<Holding[]>([]);
  protected readonly loading = signal(true);
  protected readonly saving = signal(false);
  protected readonly loadError = signal('');
  protected readonly saveError = signal('');
  protected readonly categories = categories;
  protected readonly format = formatAmount;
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
  private reviewId?: string;

  constructor() {
    inject(ActivatedRoute)
      .queryParamMap.pipe(takeUntilDestroyed())
      .subscribe((params) => {
        this.reviewId = params.get('saved') ?? undefined;
        void this.load();
      });
  }

  protected async load() {
    const request = ++this.request;
    this.loading.set(true);
    this.loadError.set('');
    this.saveError.set('');
    this.saved.set([]);
    this.rows.set([]);
    const date = this.reviewDate();
    try {
      const items = await this.service.load(date, this.reviewId);
      if (request !== this.request) return;
      if (this.reviewId) {
        if (!items.length) throw new Error('Review not found.');
        this.saved.set(items);
        this.focusAfterRender('h2');
      } else {
        this.rows.set(items.map((item) => createHolding(item.category, date, item)));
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
    const edited = this.rows().some((row) => !row.source || row.form.dirty);
    if (edited && !window.confirm('Changing the review date will discard your edits. Continue?')) {
      this.date.setValue(this.reviewDate());
      return;
    }
    this.reviewDate.set(date);
    void this.load();
  }

  protected add(debt: boolean) {
    const row = createHolding(debt ? 'long_term_debt' : 'cash', this.reviewDate());
    this.rows.update((rows) => [...rows, row]);
    this.focusAfterRender(`#${debt ? 'debt' : 'asset'} app-holding-row:last-of-type select`);
  }

  protected remove(row: HoldingRow, debt: boolean) {
    this.rows.update((rows) => rows.filter((item) => item !== row));
    this.focusAfterRender(`#${debt ? 'debt' : 'asset'} .add`);
  }

  protected async submit() {
    const rows = this.rows();
    if (this.saving() || this.loading() || !rows.length) return;
    this.saveError.set('');
    if (rows.some((row) => row.form.invalid)) {
      for (const row of rows) row.form.markAllAsTouched();
      this.focusAfterRender('app-holding-row fieldset.ng-invalid');
      return;
    }
    this.saving.set(true);
    try {
      const id = await this.service.save(this.reviewDate(), rows.map(reviewItem));
      await this.router.navigate(['/review'], { queryParams: { saved: id } });
    } catch (error) {
      this.saveError.set(
        error instanceof ReviewValidationError
          ? error.message
          : 'Could not save this review. Your edits are here. Check your connection and try again.',
      );
    } finally {
      this.saving.set(false);
    }
  }

  private focusAfterRender(selector: string) {
    afterNextRender(() => this.host.nativeElement.querySelector<HTMLElement>(selector)?.focus(), {
      injector: this.injector,
    });
  }
}
