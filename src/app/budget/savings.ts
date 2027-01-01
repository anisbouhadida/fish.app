import { injectMoney } from '../shared/money-display';
import { AccountPreferences } from '../auth/account/account-preferences';
import { PendingAmount } from '../shared/pending-amount';
import { resourcePage } from '../shared/page-read';
import { DatePipe } from '@angular/common';
import {
  afterNextRender,
  Injector,
  Component,
  computed,
  DestroyRef,
  ElementRef,
  inject,
  input,
  resource,
  signal,
  viewChild,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { RouterLink } from '@angular/router';
import { SaveFeedback } from './save-feedback';
import { SavingsDestinationRequest } from '../shared/savings-destination-request';
import { SilkState } from '../shared/silk-state';
import { parseAmount, type Currency } from '../shared/money';
import { savingsLabels, savingsKinds, type SavingsKind } from '../shared/savings';
import { currentMonth, type MonthlyPlan } from './budget-model';
import { SavingsReport } from './savings-report';
import { SavingsError, SavingsService } from './savings-service';

@Component({
  selector: 'app-savings',
  imports: [
    PendingAmount,
    DatePipe,
    SaveFeedback,
    ReactiveFormsModule,
    MatButtonModule,
    RouterLink,
    SavingsReport,
    SilkState,
  ],
  templateUrl: './savings.html',
  styleUrl: './savings.scss',
})
export class Savings {
  private readonly preferences = inject(AccountPreferences);
  readonly unit = input.required<Currency>();
  readonly plan = input.required<MonthlyPlan>();
  private readonly service = inject(SavingsService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly report = viewChild.required(SavingsReport);
  private entryId = crypto.randomUUID();
  private readonly recording = signal(false);
  readonly saving = computed(() => this.recording() || !!this.report().editor()?.saving());
  protected readonly error = signal('');
  protected readonly saved = signal(false);
  protected readonly committed = signal(false);
  private readonly injector = inject(Injector);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  protected readonly invalid = signal<'amount' | 'destination' | 'source' | null>(null);
  protected readonly kinds = Object.entries(savingsKinds);
  protected readonly destinations = resource({
    params: () => this.plan().month,
    loader: ({ params }) => this.service.destinations(params),
  });
  private readonly reads = resourcePage(
    () => 'your savings',
    () => this.retry(),
    this.destinations,
    {
      error: () => this.report().readState() === 'error',
      isLoading: () => this.report().readState() === 'loading',
    },
  );
  // Preserve local save feedback even when a post-save refresh fails.
  readonly pageRead = computed(() => (this.error() || this.saved() ? null : this.reads()));

  protected retry() {
    this.destinations.reload();
    this.report().retryActivity();
  }

  protected readonly monthEnd = computed(() => {
    const date = new Date(this.plan().month);
    date.setUTCMonth(date.getUTCMonth() + 1, 0);
    return date;
  });
  protected readonly destinationRequest = computed(
    () => new SavingsDestinationRequest(this.monthEnd().toISOString().slice(0, 10)),
  );
  protected readonly form = new FormGroup({
    source: new FormControl('', { nonNullable: true }),
    destination: new FormControl('', { nonNullable: true }),
    kind: new FormControl<SavingsKind>('contribution', { nonNullable: true }),
    amount: new FormControl('', { nonNullable: true }),
    purpose: new FormControl('', { nonNullable: true }),
  });
  private readonly fromId = toSignal(this.form.controls.source.valueChanges);
  protected readonly transfer = computed(() => this.activityKind() === 'transfer');
  protected readonly source = computed(() =>
    this.options().find((r) => r.holding_id === this.fromId()),
  );
  protected sourceChanged() {
    if (this.form.controls.source.value === this.form.controls.destination.value)
      this.form.controls.destination.setValue('');
  }
  private readonly chosen = toSignal(this.form.controls.destination.valueChanges);
  protected readonly options = computed(() =>
    this.destinations.hasValue()
      ? this.destinations
          .value()
          .filter(
            (item) =>
              item.currency === this.unit() && this.preferences.visible().includes(item.currency),
          )
      : [],
  );
  protected readonly accounts = computed(() => savingsLabels(this.options()));
  protected readonly thisMonth = currentMonth();
  protected readonly money = injectMoney();
  protected readonly activityKind = toSignal(this.form.controls.kind.valueChanges, {
    initialValue: this.form.controls.kind.value,
  });
  private readonly entered = toSignal(this.form.controls.amount.valueChanges);
  protected readonly amount = computed(() => {
    try {
      return parseAmount(this.entered() ?? '') ?? 0;
    } catch {
      return 0;
    }
  });
  protected readonly destination = computed(() =>
    this.options().find((row) => row.holding_id === this.chosen()),
  );
  protected readonly effectAmount = computed(() =>
    this.activityKind() === 'withdrawal' ? -this.amount() : this.amount(),
  );
  protected readonly hasBudget = computed(
    () => !!this.plan().version && this.unit() === this.plan().currency,
  );

  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('entryDialog');
  protected openEntry() {
    this.saved.set(false);
    this.dialog().nativeElement.showModal();
  }
  protected cancelEntry(event?: Event) {
    event?.preventDefault();
    if (this.saving()) return;
    this.invalid.set(null);
    this.resetEntry();
    this.dialog().nativeElement.close();
  }

  protected edit() {
    this.saved.set(false);
    if (this.invalid()) {
      this.invalid.set(null);
      this.error.set('');
    }
  }

  private reject(field: 'destination' | 'amount' | 'source', message: string) {
    this.invalid.set(field);
    this.error.set(message);
    afterNextRender(
      () =>
        this.host.nativeElement
          .querySelector<HTMLElement>('[formcontrolname="' + field + '"]')
          ?.focus(),
      { injector: this.injector },
    );
  }

  dirty() {
    return (!this.committed() && this.form.dirty) || !!this.report().editor()?.dirty();
  }

  protected startEntry() {
    this.resetEntry();
    afterNextRender(
      () => this.host.nativeElement.querySelector<HTMLSelectElement>('[name=destination]')?.focus(),
      { injector: this.injector },
    );
  }

  private resetEntry() {
    this.entryId = crypto.randomUUID();
    this.form.reset();
    this.error.set('');
    this.committed.set(false);
  }

  protected async submit() {
    if (this.saving() || this.committed() || !this.destinations.hasValue()) return;
    this.invalid.set(null);
    this.error.set('');
    this.saved.set(false);
    const value = this.form.getRawValue();
    const source = value.kind === 'transfer' ? this.source() : undefined;
    if (value.kind === 'transfer' && !source)
      return this.reject('source', 'Choose the account to transfer from.');
    if (source && source.holding_id === value.destination)
      return this.reject('destination', 'Choose a different receiving account.');
    const destination = this.options().find((item) => item.holding_id === value.destination);
    if (!destination) {
      return this.reject('destination', 'Choose where the savings are held.');
    }
    let amount;
    try {
      amount = parseAmount(value.amount);
    } catch {
      return this.reject(
        'amount',
        'Enter a positive amount up to 90,071,992,547,409.91 with up to two decimal places.',
      );
    }
    if (!amount) {
      return this.reject('amount', 'Enter an amount greater than zero.');
    }

    if (source && amount > source.amount) {
      return this.reject(
        'amount',
        'You can transfer up to ' +
          this.money(source.amount, this.unit()) +
          ' from ' +
          this.accounts().names.get(source.holding_id) +
          '.',
      );
    }
    if (value.kind === 'withdrawal' && amount > destination.amount) {
      return this.reject(
        'amount',
        'You can withdraw up to ' + this.money(destination.amount, this.unit()) + '.',
      );
    }
    if (value.kind !== 'withdrawal' && !Number.isSafeInteger(destination.amount + amount)) {
      return this.reject('amount', 'This amount would exceed the supported balance.');
    }
    this.recording.set(true);
    try {
      await this.service.save({
        id: this.entryId,
        month: this.plan().month,
        holding_id: destination.holding_id,
        source_id: source?.holding_id,
        currency: destination.currency,
        kind: value.kind,
        amount,
        purpose: value.purpose.trim() || null,
      });
      if (this.destroyRef.destroyed) return;
      this.resetEntry();
      this.saved.set(true);
      this.dialog().nativeElement.close();
      this.destinations.reload();
      this.report().confirmEntry();
      this.report().reload();
    } catch (error) {
      if (this.destroyRef.destroyed) return;
      if (error instanceof SavingsError) {
        this.error.set(error.message);
        this.report().reload();
        this.destinations.reload();
        this.committed.set(error.committed);
      } else {
        this.error.set(
          'Could not confirm the save. Your entry is here. Retry to check or complete it.',
        );
      }
    } finally {
      this.recording.set(false);
    }
  }
}
