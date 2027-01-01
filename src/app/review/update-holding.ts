import { DatePipe, NgTemplateOutlet } from '@angular/common';
import {
  afterNextRender,
  Component,
  computed,
  ElementRef,
  effect,
  untracked,
  inject,
  Injector,
  input,
  output,
  resource,
  signal,
} from '@angular/core';
import { ReactiveFormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { displayGoldWeight, parseGoldWeight } from '../shared/gold-weight';
import { debts } from '../shared/holding-category';
import { injectMoney } from '../shared/money-display';
import { parseAmount } from '../shared/money';
import { netWorth, Valuation } from '../shared/net-worth';
import { applyDatedDefaults, HoldingRow, today } from './holding-form';
import { Holding, ReviewItem, ReviewService } from './review-service';

@Component({
  selector: 'app-update-holding',
  templateUrl: './update-holding.html',
  styleUrls: ['./new-holding.scss', './update-holding.scss'],
  imports: [DatePipe, NgTemplateOutlet, ReactiveFormsModule, MatButtonModule],
})
export class UpdateHolding {
  protected readonly text = {
    close: $localize`Close `,
    closed: $localize`Closed · `,
    finalTotalValue: $localize`Final total value`,
    finalBalance: $localize`Final balance`,
    newAmountOwed: $localize`New amount owed`,
    newTotalValue: $localize`New total value`,
    newValueOfYourStake: $localize`New value of your stake`,
    newBalance: $localize`New balance`,
    closureDate: $localize`Closure date`,
    valuationDate: $localize`Valuation date`,
    noEarlierBalance: $localize`No earlier balance`,
    confirmTheTotalValueFor: $localize`Confirm the total value for this weight and date.`,
    confirmThisUnchangedBalanceFor: $localize`Confirm this unchanged balance for the selected date.`,
    saving: $localize`Saving…`,
    closeLiability: $localize`Close liability`,
    closeAsset: $localize`Close asset`,
    saveChanges: $localize`Save changes`,
  };

  readonly row = input.required<HoldingRow>();
  readonly reference = input<string>();
  readonly date = input.required<string>();
  readonly positions = input.required<Holding[]>();
  readonly saving = input(false);
  readonly saveError = input('');
  readonly cancelPending = input(false);
  readonly conflict = input(false);
  readonly retrying = input(false);
  readonly refreshDate = output<void>();
  readonly save = output<ReviewItem>();
  readonly retry = output<void>();
  readonly cancel = output<void>();
  readonly reconcile = output<void>();
  private readonly service = inject(ReviewService);
  private readonly injector = inject(Injector);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly revision = signal(0);
  private readonly confirmedRow = signal<HoldingRow | null>(null);
  protected readonly attempted = signal(false);
  protected readonly source = computed(() => this.row().source!);
  protected readonly recorded = computed(() => {
    const source = this.source();
    if (!this.conflict()) return source;
    return this.positions().find((item) => item.holding_id === source.holding_id) ?? source;
  });
  protected readonly gold = computed(() => this.source().category === 'gold');
  protected readonly goldWeight = displayGoldWeight;
  protected readonly debt = computed(() => this.source().category in debts);
  protected readonly closing = computed(() => this.row().form.controls.closing.value);
  protected readonly currency = computed(() => this.source().currency);
  protected readonly maxDate = computed(() => {
    const source = this.source();
    if (!source.is_closure || !source.valuation_date) return this.date();
    const previous = new Date(source.valuation_date + 'T00:00:00Z');
    previous.setUTCDate(previous.getUTCDate() - 1);
    return previous.toISOString().slice(0, 10);
  });
  protected readonly selectedDate = computed(() => {
    this.revision();
    const f = this.row().form.controls;
    return this.closing() ? f.closedOn.value : f.valuationDate.value;
  });
  protected readonly historical = resource({
    params: () => {
      const date = this.selectedDate();
      return date && date < this.date() ? { date, row: this.row() } : undefined;
    },
    loader: ({ params }) => this.service.load(params.date),
  });
  private readonly dated = computed(() =>
    this.selectedDate() === this.date()
      ? this.positions()
      : !this.historical.isLoading() && this.historical.hasValue()
        ? this.historical.value()
        : null,
  );
  protected readonly prior = computed(() =>
    this.dated()?.find((item) => item.holding_id === this.source().holding_id),
  );
  protected readonly datedReady = computed(() => this.dated() !== null);
  protected readonly amount = computed(() => {
    this.revision();
    const f = this.row().form.controls;
    try {
      return parseAmount(this.closing() ? f.finalAmount.value : f.amount.value);
    } catch {
      return null;
    }
  });
  protected readonly due = computed(() => {
    this.revision();
    if (!this.debt()) return null;
    if (this.closing()) return 0;
    if (this.source().category === 'current_debt') return this.amount();
    try {
      return parseAmount(this.row().form.controls.due.value);
    } catch {
      return null;
    }
  });
  protected readonly unchanged = computed(
    () =>
      !this.closing() &&
      this.prior()?.amount != null &&
      this.amount() === this.prior()?.amount &&
      this.due() === this.prior()?.due,
  );
  protected readonly weight = computed(() => {
    this.revision();
    try {
      return parseGoldWeight(this.row().form.controls.weightGrams.value);
    } catch {
      return null;
    }
  });
  protected readonly weightChanged = computed(
    () => this.gold() && this.datedReady() && this.weight() !== (this.prior()?.weight_mg ?? null),
  );
  protected readonly confirmationRequired = computed(
    () => !this.conflict() && (this.unchanged() || this.weightChanged()),
  );
  protected readonly confirmed = computed(() => this.confirmedRow() === this.row());
  protected readonly preview = computed(() => {
    if (this.conflict()) return null;
    this.revision();
    const date = this.selectedDate();
    const dated = this.dated();
    const amount = this.amount();
    if (!date || date > this.maxDate() || !dated || amount === null || this.row().form.invalid)
      return null;
    const items = dated.filter((item): item is Holding & Valuation => item.amount !== null);
    const replacement: Valuation = {
      ...this.source(),
      valuation_date: date,
      amount,
      due: this.due(),
      is_closure: this.closing(),
      weight_mg: this.gold() ? this.weight() : null,
    };
    const updated = [
      ...items.filter((item) => item.holding_id !== replacement.holding_id),
      replacement,
    ];
    try {
      const before = netWorth(items, this.currency())?.net ?? null;
      const after = netWorth(updated, this.currency())!.net;
      return {
        before,
        after,
        change: before === null ? null : BigInt(after) - BigInt(before),
        exceeds: false,
      };
    } catch {
      return { before: 0, after: 0, change: 0n, exceeds: true };
    }
  });
  protected readonly money = injectMoney();

  constructor() {
    effect(() => {
      const row = this.row();
      const prior = this.datedReady() ? this.prior() : undefined;
      untracked(() => {
        if (applyDatedDefaults(row, prior)) this.changed();
      });
    });
  }

  protected changed() {
    this.revision.update((v) => v + 1);
    this.confirmedRow.set(null);
  }

  protected confirm(event: Event) {
    this.confirmedRow.set((event.target as HTMLInputElement).checked ? this.row() : null);
  }

  protected invalid(field: string) {
    const form = this.row().form;
    return !!this.message(field) && (this.attempted() || !!form.get(field)?.touched);
  }

  protected message(field: string) {
    if (
      field === 'valuationDate' &&
      this.source().is_closure &&
      this.selectedDate() > this.maxDate()
    )
      return $localize`Choose a date before closure.`;
    return this.row().form.errors?.['fields']?.[field];
  }

  protected submit(event: Event) {
    event.preventDefault();
    if (this.saving() || this.cancelPending() || this.conflict()) return;
    if (this.retrying()) {
      this.retry.emit();
      return;
    }
    if (this.date() !== today()) {
      this.refreshDate.emit();
      return;
    }
    this.attempted.set(true);
    this.row().form.markAllAsTouched();
    if (
      !this.preview() ||
      this.preview()?.exceeds ||
      this.row().form.invalid ||
      (this.confirmationRequired() && !this.confirmed())
    ) {
      afterNextRender(
        () =>
          this.host.nativeElement
            .querySelector<HTMLElement>('[aria-invalid="true"], .confirmation input')
            ?.focus(),
        { injector: this.injector },
      );
      return;
    }
    this.save.emit({
      holding_id: this.source().holding_id,
      expected_entry_id: this.source().entry_id ?? null,
      expected_date_entry_id: this.prior()?.entry_id ?? null,
      valuation_date: this.selectedDate(),
      amount: this.amount()!,
      due: this.due(),
      is_closure: this.closing(),
      confirmed_unchanged: this.confirmed(),
      ...(this.gold() ? { weight_mg: this.weight(), confirmed_weight: this.confirmed() } : {}),
    });
  }
}
