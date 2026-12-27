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
import { SilkState } from '../shared/silk-state';
import { parseAmount } from '../shared/money';
import { destinationLabels, savingsKinds, type SavingsKind } from '../shared/savings';
import type { MonthlyPlan } from './budget-model';
import { SavingsReport } from './savings-report';
import { SavingsError, SavingsService } from './savings-service';

@Component({
  selector: 'app-savings',
  imports: [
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
  readonly plan = input.required<MonthlyPlan>();
  private readonly service = inject(SavingsService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly report = viewChild.required(SavingsReport);
  private entryId = crypto.randomUUID();
  readonly saving = signal(false);
  protected readonly error = signal('');
  protected readonly saved = signal(false);
  protected readonly committed = signal(false);
  private readonly injector = inject(Injector);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  protected readonly invalid = signal<'amount' | 'destination' | null>(null);
  protected readonly kinds = Object.entries(savingsKinds);
  protected readonly destinations = resource({
    params: () => this.plan().month,
    loader: ({ params }) => this.service.destinations(params),
  });
  protected readonly monthEnd = computed(() => {
    const date = new Date(this.plan().month);
    date.setUTCMonth(date.getUTCMonth() + 1, 0);
    return date;
  });
  protected readonly form = new FormGroup({
    destination: new FormControl('', { nonNullable: true }),
    kind: new FormControl<SavingsKind>('contribution', { nonNullable: true }),
    amount: new FormControl('', { nonNullable: true }),
    purpose: new FormControl('', { nonNullable: true }),
  });
  private readonly chosen = toSignal(this.form.controls.destination.valueChanges);
  protected readonly options = computed(() =>
    this.destinations.hasValue() ? this.destinations.value() : [],
  );
  protected readonly labels = computed(() => destinationLabels(this.options()));
  protected readonly currency = computed(
    () => this.options().find((item) => item.holding_id === this.chosen())?.currency,
  );

  protected edit() {
    this.saved.set(false);
    if (this.invalid()) {
      this.invalid.set(null);
      this.error.set('');
    }
  }

  private reject(field: 'destination' | 'amount', message: string) {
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
    return !this.committed() && this.form.dirty;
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
    const destination = this.destinations
      .value()
      .find((item) => item.holding_id === value.destination);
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

    this.saving.set(true);
    try {
      await this.service.save({
        id: this.entryId,
        month: this.plan().month,
        holding_id: destination.holding_id,
        currency: destination.currency,
        kind: value.kind,
        amount,
        purpose: value.purpose.trim() || null,
      });
      if (this.destroyRef.destroyed) return;
      this.resetEntry();
      this.saved.set(true);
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
      this.saving.set(false);
    }
  }
}
