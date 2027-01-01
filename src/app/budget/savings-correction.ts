import {
  Component,
  ElementRef,
  computed,
  input,
  output,
  signal,
  viewChild,
  afterNextRender,
  inject,
  Injector,
  resource,
  DestroyRef,
} from '@angular/core';
import { DatePipe } from '@angular/common';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { toSignal } from '@angular/core/rxjs-interop';
import { MatButtonModule } from '@angular/material/button';
import { SavingsEntry, SavingsKind, savingsKinds, savingsLabels } from '../shared/savings';
import { parseAmount, formatAmount } from '../shared/money';
import { injectMoney } from '../shared/money-display';
import {
  type Destination,
  type SavingsDraft,
  SavingsService,
  SavingsError,
} from './savings-service';
import { currentMonth, validMonth } from './budget-model';

@Component({
  selector: 'app-savings-correction',
  imports: [DatePipe, ReactiveFormsModule, MatButtonModule],
  templateUrl: './savings-correction.html',
  styles: [
    `
      .savingsDialog.correction form .choiceGroup.legacy {
        grid-template-columns: 1.2fr 1.1fr 0.8fr;
      }
      .savingsDialog.correction .entryImpact .checking {
        color: var(--fish-muted);
      }
      @media (max-width: 400px) {
        .savingsDialog.correction form .choiceGroup.legacy {
          grid-template-columns: 1fr;
        }
      }
    `,
  ],
})
export class SavingsCorrection {
  protected readonly text = {
    deleteEntry: $localize`Delete entry?`,
    editEntry: $localize`Edit entry`,
    to: $localize`To`,
    destination: $localize`Destination`,
    chooseAnotherAccount: $localize`Choose another account`,
    chooseADestination: $localize`Choose a destination`,
    noteOptional: $localize`Note (optional)`,
    purposeOptional: $localize`Purpose (optional)`,
    notReported: $localize`Not reported`,
  };

  private readonly ledger = inject(SavingsService);
  private readonly destroyRef = inject(DestroyRef);
  private requestId = '';
  readonly saving = signal(false);
  dirty() {
    return !!this.original() && this.form.dirty;
  }
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');
  private readonly injector = inject(Injector);
  readonly changed = output<'updated' | 'deleted'>();
  protected readonly money = injectMoney();
  protected readonly kinds = savingsKinds;
  protected readonly choices = Object.entries(savingsKinds);
  protected readonly original = signal<SavingsEntry | null>(null);
  protected readonly deleting = signal(false);
  protected readonly message = signal('');
  protected readonly today = currentMonth();
  protected readonly form = new FormGroup({
    amount: new FormControl('', { nonNullable: true }),
    kind: new FormControl<SavingsKind>('contribution', { nonNullable: true }),
    source: new FormControl('', { nonNullable: true }),
    destination: new FormControl('', { nonNullable: true }),
    purpose: new FormControl('', { nonNullable: true }),
    month: new FormControl('', { nonNullable: true }),
  });
  private readonly values = toSignal(this.form.valueChanges);
  protected readonly transfer = computed(() => this.values()?.kind === 'transfer');
  protected sourceChanged() {
    if (this.form.controls.source.value === this.form.controls.destination.value)
      this.form.controls.destination.setValue('');
  }
  protected readonly destinations = resource({
    params: () => {
      const month = this.values()?.month;
      return this.original() && month && validMonth(month) ? month + '-01' : undefined;
    },
    loader: ({ params }) => this.ledger.destinations(params),
  });
  readonly entries = input<readonly SavingsEntry[]>([]);
  private readonly rows = computed(() => {
    const old = this.original();
    if (!old || !this.destinations.hasValue()) return [];
    const rows: (SavingsEntry | Destination)[] = this.destinations
      .value()
      .filter((h) => h.currency === old.currency);
    if (
      old.month.slice(0, 7) === this.values()?.month &&
      !rows.some((h) => h.holding_id === old.holding_id)
    )
      rows.push(old);
    return rows;
  });
  protected readonly accounts = computed(() => savingsLabels(this.rows(), this.entries()));
  protected readonly options = computed(() => {
    const rows = this.rows();
    const { labels } = this.accounts();
    return rows.map((h) => ({ id: h.holding_id, label: labels.get(h.holding_id) }));
  });
  private readonly change = computed(() => {
    const old = this.original();
    if (!old) return;
    if (this.deleting()) return { old, draft: null };
    this.values();
    const value = this.form.getRawValue();
    if (!validMonth(value.month)) return { error: $localize`Choose a valid month.` };
    if (!this.destinations.hasValue()) return;
    const available = (id: string) => this.options().some((option) => option.id === id);
    if (value.kind === 'transfer' && !available(value.source))
      return { error: $localize`Choose the account to transfer from.` };
    if (!available(value.destination)) return { error: $localize`Choose a destination.` };
    if (value.kind === 'transfer' && value.source === value.destination)
      return { error: $localize`Choose two different accounts.` };
    let amount;
    try {
      amount = parseAmount(value.amount);
    } catch {
      return { error: $localize`Enter a positive amount with up to two decimal places.` };
    }
    if (!amount) return { error: $localize`Enter an amount greater than zero.` };
    const draft: SavingsDraft = {
      id: old.id,
      month: value.month + '-01',
      currency: old.currency,
      holding_id: value.destination,
      source_id: value.kind === 'transfer' ? value.source : null,
      amount,
      kind: value.kind,
      purpose: value.purpose.trim() || null,
    };
    if (
      old.month === draft.month &&
      old.kind === draft.kind &&
      (old.source_id ?? null) === draft.source_id &&
      old.amount === draft.amount &&
      old.purpose === draft.purpose &&
      old.holding_id === draft.holding_id
    )
      return;
    return { old, draft };
  });
  protected readonly preview = resource({
    params: () => {
      const change = this.change();
      return change?.old ? change : undefined;
    },
    loader: async ({ params, abortSignal }) => {
      if (params.draft) await new Promise<void>((resolve) => setTimeout(resolve, 200));
      abortSignal.throwIfAborted();
      return this.ledger.correct(this.requestId, params.old, params.draft, true);
    },
  });
  protected readonly validation = computed(() => {
    const error = this.preview.error();
    if (error instanceof SavingsError) return error.message;
    return this.change()?.error;
  });

  open(entry: SavingsEntry) {
    this.requestId = crypto.randomUUID();
    this.original.set(entry);
    this.deleting.set(false);
    this.message.set('');
    this.form.reset({
      source: entry.source_id ?? '',
      amount: formatAmount(entry.amount),
      kind: entry.kind,
      destination: entry.holding_id,
      purpose: entry.purpose ?? '',
      month: entry.month.slice(0, 7),
    });
    this.focus(true);
  }
  private focus(open = false) {
    afterNextRender(
      () => {
        const dialog = this.dialog().nativeElement;
        if (open) dialog.showModal();
        dialog.scrollTop = 0;
        dialog
          .querySelector<HTMLElement>(this.deleting() ? '.keepEntry' : '[name=correctAmount]')
          ?.focus({ preventScroll: true });
      },
      { injector: this.injector },
    );
  }
  protected deletion(value: boolean) {
    this.message.set('');
    this.deleting.set(value);
    this.focus();
  }
  protected cancel(event?: Event) {
    event?.preventDefault();
    if (this.saving()) return;
    if (this.deleting()) this.deletion(false);
    else this.close();
  }
  protected close() {
    this.dialog().nativeElement.close();
    this.original.set(null);
  }
  protected async submit() {
    const state = this.change();
    if (!state?.old || this.saving() || !this.preview.hasValue() || this.preview.isLoading())
      return;
    this.saving.set(true);
    this.message.set('');
    try {
      await this.ledger.correct(this.requestId, state.old, state.draft, false);
      if (this.destroyRef.destroyed) return;
      this.close();
      this.changed.emit(state.draft ? 'updated' : 'deleted');
    } catch (error) {
      this.message.set(
        error instanceof SavingsError
          ? error.message
          : $localize`Could not confirm the change. Retry to check or complete it.`,
      );
    } finally {
      this.saving.set(false);
    }
  }
}
