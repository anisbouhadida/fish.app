import { Dialog } from '@angular/cdk/dialog';
import { DatePipe, NgTemplateOutlet } from '@angular/common';
import {
  afterNextRender,
  Component,
  computed,
  DestroyRef,
  ElementRef,
  effect,
  untracked,
  inject,
  Injector,
  input,
  output,
  resource,
  signal,
  TemplateRef,
  viewChild,
  ViewContainerRef,
} from '@angular/core';
import { ReactiveFormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { injectMoney } from '../shared/money-display';
import { parseAmount, type Currency } from '../shared/money';
import { netWorth, type Valuation } from '../shared/net-worth';
import { debts } from '../shared/holding-category';
import { holdingDescription } from '../shared/holding-details';
import { holdingReferences } from '../shared/holding-references';
import { parseGoldWeight } from '../shared/gold-weight';
import {
  BalanceGroupService,
  GroupRejected,
  type GroupAction,
  type GroupIntent,
  type GroupReceipt,
  type GroupRow,
} from './balance-group-service';
import {
  applyDatedDefaults,
  createHolding,
  rebuildHolding,
  reviewItem,
  today,
  type HoldingRow,
} from './holding-form';
import { NewHolding } from './new-holding';
import { ReviewService, type Holding } from './review-service';

export interface Member {
  id: string;
  row: HoldingRow;
  debt: boolean;
  action: GroupAction;
  reference?: string;
  confirm?: boolean;
}

@Component({
  selector: 'app-related-balances',
  imports: [DatePipe, NgTemplateOutlet, MatButtonModule, NewHolding, ReactiveFormsModule],
  templateUrl: './related-balances.html',
  styleUrl: './related-balances.scss',
})
export class RelatedBalances {
  protected readonly text = {
    noBalance: $localize`No balance`,
    closed: $localize`Closed `,
    closedLabel: $localize`Closed · `,
    noEarlierBalance: $localize`No earlier balance`,
    finalBalance: $localize`Final balance`,
    newAmountOwed: $localize`New amount owed`,
    newBalance: $localize`New balance`,
    balanceChange: $localize`balance change`,
    balanceChanges: $localize`balance changes`,
    checking: $localize`Checking…`,
    retrySave: $localize`Retry save`,
    saveTogether: $localize`Save together`,
  };

  readonly original = input.required<HoldingRow>();
  readonly positions = input.required<Holding[]>();
  readonly currency = input.required<Currency>();
  readonly refreshed = output<{ positions: Holding[]; date: string }>();
  readonly active = output<boolean>();
  readonly busy = output<boolean>();
  readonly single = output<Member>();
  readonly done = output<{ receipt?: GroupReceipt; positions?: Holding[]; date?: string }>();
  protected readonly money = injectMoney();
  protected readonly description = holdingDescription;
  protected readonly members = signal<Member[]>([]);
  protected readonly date = signal('');
  private dateChosen = false;
  protected readonly currentDay = signal(today());
  protected readonly query = signal('');
  protected readonly note = signal('');
  protected readonly confirmedClosures = signal(false);
  protected readonly revision = signal(0);
  protected readonly loading = signal(false);
  protected readonly pending = signal<{ id: string; intent: GroupIntent } | null>(null);
  protected readonly cancelling = signal(false);
  protected readonly error = signal('');
  protected readonly errorRow = signal('');
  protected readonly conflict = signal(false);
  protected readonly submitted = signal(false);
  private readonly service = inject(ReviewService);
  private readonly groups = inject(BalanceGroupService);
  private readonly dialog = inject(Dialog);
  private readonly view = inject(ViewContainerRef);
  private readonly injector = inject(Injector);
  private readonly destroy = inject(DestroyRef);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly picker = viewChild.required<TemplateRef<unknown>>('picker');
  private readonly references = computed(() => holdingReferences(this.positions()));

  protected readonly choices = computed(() => {
    const selected = new Set(this.members().map((m) => m.row.source?.holding_id));
    if (!this.members().length) selected.add(this.original().source?.holding_id);
    const search = this.query().trim().toLowerCase();
    return this.positions().filter(
      (item) =>
        item.currency === this.currency() &&
        !selected.has(item.holding_id) &&
        (
          item.name +
          ' ' +
          this.description(item) +
          ' ' +
          (this.references().get(item.holding_id) ?? '')
        )
          .toLowerCase()
          .includes(search),
    );
  });

  private readonly editing = computed(() => this.members().length > 0);
  protected readonly snapshot = resource({
    params: () =>
      this.editing() && this.date() && this.date() <= this.currentDay()
        ? { date: this.date(), day: this.currentDay(), currency: this.currency() }
        : undefined,
    loader: async ({ params }) => {
      const current = this.service.load(params.day);
      const [latest, dated, reserves] = await Promise.all([
        current,
        params.day === params.date ? current : this.service.load(params.date),
        this.groups.reserves(params.day, params.currency),
      ]);
      return { latest, dated, reserves };
    },
  });

  protected readonly history = resource({
    params: () =>
      this.members()
        .filter((m) => m.action === 'reference' && m.row.source)
        .map((m) => m.row.source!.holding_id)
        .join(',') || undefined,
    loader: async ({ params }) =>
      new Map(
        await Promise.all(
          params.split(',').map(async (id) => [id, await this.groups.history(id)] as const),
        ),
      ),
  });

  protected readonly rows = computed(() => {
    this.revision();
    const snapshot = this.snapshot.hasValue() ? this.snapshot.value() : undefined;
    if (!snapshot || this.snapshot.isLoading() || this.conflict()) return null;
    return this.members().map((member) => this.buildRow(member, snapshot));
  });

  protected readonly preview = computed(() => {
    const snapshot = this.snapshot.hasValue() ? this.snapshot.value() : undefined;
    const rows = this.rows();
    if (!snapshot || !rows || !this.writeCount() || rows.some((row) => row === null)) return null;
    const positions = (values: Holding[], current: boolean) => {
      const before = values.filter((v): v is Holding & Valuation => v.amount !== null);
      const after: Valuation[] = [...before];
      this.members().forEach((member, index) => {
        const row = rows[index]!;
        if (row.action === 'reference' || (current && !this.affectsCurrent(member))) return;
        const item = row.item;
        const id = item.holding_id ?? member.id;
        const prior = after.findIndex((v) => v.holding_id === id);
        if (prior >= 0) after.splice(prior, 1);
        after.push({
          holding_id: id,
          category: member.row.source?.category ?? item.category!,
          currency: this.currency(),
          name: member.row.source?.name ?? item.name!,
          valuation_date: this.date(),
          amount: item.amount!,
          due: item.due ?? null,
          is_closure: row.action === 'close',
        });
      });
      return {
        before: netWorth(before, this.currency())?.net ?? null,
        after: netWorth(after, this.currency())?.net ?? null,
      };
    };
    try {
      return { dated: positions(snapshot.dated, false), current: positions(snapshot.latest, true) };
    } catch {
      return null;
    }
  });

  protected readonly writeCount = computed(
    () => this.members().filter((m) => m.action !== 'reference').length,
  );
  protected readonly closures = computed(() => this.members().filter((m) => m.action === 'close'));

  constructor() {
    effect(() => {
      if (!this.snapshot.hasValue() || this.snapshot.isLoading()) return;
      const { latest } = this.snapshot.value();
      this.refreshed.emit({ positions: latest, date: this.currentDay() });
      untracked(() => {
        for (const member of this.members()) {
          const source = this.latest(member);
          if (source && source.entry_id !== member.row.source?.entry_id) {
            this.replace(member, {
              row: rebuildHolding(member.row, this.currentDay(), source),
              confirm: false,
            });
          }
        }
      });
    });
    effect(() => {
      const members = this.members();
      const ready = this.snapshot.hasValue() && !this.snapshot.isLoading();
      for (const member of members) {
        if (
          member.row.source &&
          applyDatedDefaults(member.row, ready ? this.dated(member) : undefined)
        )
          this.revision.update((n) => n + 1);
      }
    });
  }

  open(event: MouseEvent) {
    const trigger = event.currentTarget as HTMLElement;
    this.query.set('');
    const ref = this.dialog.open<Holding | 'asset' | 'debt'>(this.picker(), {
      ariaLabel: $localize`Include another balance`,
      ariaModal: true,
      restoreFocus: trigger,
      width: '38rem',
      maxWidth: 'calc(100% - 2rem)',
      viewContainerRef: this.view,
    });
    const unregister = this.destroy.onDestroy(() => ref.close());
    ref.closed.subscribe((choice) => {
      unregister();
      if (choice) this.include(choice);
    });
  }

  private include(choice: Holding | 'asset' | 'debt') {
    const first = !this.members().length;
    if (first) {
      const row = rebuildHolding(this.original(), today());
      const value = row.form.getRawValue();
      this.currentDay.set(today());
      this.date.set(value.closing ? value.closedOn : value.valuationDate);
      this.dateChosen = row.form.controls[value.closing ? 'closedOn' : 'valuationDate'].dirty;
      this.error.set('');
      this.errorRow.set('');
      this.conflict.set(false);
      this.submitted.set(false);
      this.members.set([
        {
          id: crypto.randomUUID(),
          row,
          debt: Object.hasOwn(debts, value.category),
          action: value.closing ? 'close' : row.source ? 'update' : 'create',
        },
      ]);
    }
    const source = typeof choice === 'object' ? choice : undefined;
    const debt = source ? Object.hasOwn(debts, source.category) : choice === 'debt';
    const row = createHolding(
      source?.category ?? (debt ? 'long_term_debt' : 'cash'),
      this.currentDay(),
      source,
    );
    const member: Member = {
      id: crypto.randomUUID(),
      row,
      debt,
      action: source
        ? source.is_closure && this.date() >= source.valuation_date!
          ? 'reference'
          : 'update'
        : 'create',
    };
    this.members.update((rows) => [...rows, member]);
    this.sync();
    if (first) this.active.emit(true);
    this.focus(first ? '.group-heading' : '#member-' + member.id + ' select');
  }

  protected referenceLabel(item: Holding) {
    return this.references().get(item.holding_id);
  }
  protected selectedReference(member: Member) {
    return this.entries(member).find((entry) => entry.entry_id === member.reference);
  }
  protected finalValue(member: Member) {
    const item = this.values(member);
    return item ? this.money(item.amount!, this.currency()) : null;
  }
  protected identity(member: Member) {
    const source = member.row.source;
    if (!source) return member.debt ? $localize`New liability` : $localize`New asset`;
    return [source.name, this.references().get(source.holding_id)].filter(Boolean).join(' · ');
  }

  protected dates(value: string) {
    this.date.set(value);
    this.dateChosen = true;
    this.members.update((rows) => rows.map((r) => ({ ...r, confirm: false })));
    this.sync();
  }

  protected change(member: Member, action: string) {
    if (action !== 'update' && action !== 'close' && action !== 'reference') return;
    if (action === 'close' && member.debt && !member.row.form.controls.finalAmount.value)
      member.row.form.controls.finalAmount.setValue('0');
    this.replace(member, { action, confirm: false });
    this.sync();
    this.resumeIfSingle();
  }

  protected replace(member: Member, changes: Partial<Member>) {
    this.members.update((rows) =>
      rows.map((row) => (row.id === member.id ? { ...row, ...changes } : row)),
    );
  }

  protected changed(member: Member) {
    if (member.confirm) this.replace(member, { confirm: false });
    this.confirmedClosures.set(false);
    this.revision.update((n) => n + 1);
  }

  private sync() {
    for (const member of this.members()) {
      if (this.dateChosen) {
        member.row.form.controls.valuationDate.markAsDirty();
        member.row.form.controls.closedOn.markAsDirty();
      }
      member.row.form.patchValue({
        closing: member.action === 'close',
        currency: this.currency(),
        valuationDate: this.date(),
        closedOn: this.date(),
      });
    }
    this.confirmedClosures.set(false);
    this.revision.update((n) => n + 1);
  }

  protected exclude(member: Member) {
    const remaining = this.members().filter((row) => row.id !== member.id);
    this.members.set(remaining);
    this.confirmedClosures.set(false);
    if (!remaining.length) this.done.emit({});
    else if (!this.resumeIfSingle()) this.focus('.include-related');
  }

  private resumeIfSingle() {
    const remaining = this.members();
    if (remaining.length === 1 && remaining[0].action !== 'reference') {
      if (remaining[0].row.source && (this.snapshot.isLoading() || !this.snapshot.hasValue())) {
        applyDatedDefaults(remaining[0].row);
      }
      this.members.set([]);
      this.active.emit(false);
      this.single.emit(remaining[0]);
    }
    return !this.members().length;
  }

  protected dated(member: Member) {
    return (this.snapshot.hasValue() ? this.snapshot.value() : undefined)?.dated.find(
      (row) => row.holding_id === member.row.source?.holding_id,
    );
  }

  protected latest(member: Member) {
    return (this.snapshot.hasValue() ? this.snapshot.value() : undefined)?.latest.find(
      (row) => row.holding_id === member.row.source?.holding_id,
    );
  }

  protected affectsCurrent(member: Member) {
    const latest = this.latest(member);
    return !latest?.valuation_date || latest.valuation_date <= this.date();
  }

  protected entries(member: Member) {
    return (
      (this.history.hasValue() ? this.history.value() : undefined)?.get(
        member.row.source!.holding_id,
      ) ?? []
    ).filter(
      (item) =>
        !item.superseded &&
        item.effective_date >= this.date() &&
        item.effective_date <= this.currentDay(),
    );
  }

  protected requiresConfirmation(member: Member) {
    this.revision();
    const item = this.values(member);
    const prior = this.dated(member);
    return (
      !!item &&
      ((member.action === 'update' && prior?.amount === item.amount && prior?.due === item.due) ||
        (member.row.source?.category === 'gold' &&
          (item.weight_mg ?? null) !== (prior?.weight_mg ?? null)))
    );
  }

  protected reserve(member: Member) {
    this.revision();
    const id = member.row.source?.holding_id;
    const reserved =
      id && (this.snapshot.hasValue() ? this.snapshot.value() : undefined)?.reserves.get(id);
    const item = this.values(member);
    return reserved &&
      item &&
      this.affectsCurrent(member) &&
      (member.action === 'close' || item.amount! < reserved)
      ? reserved
      : undefined;
  }

  protected invalid(member: Member, field: string) {
    return this.submitted() ? member.row.form.errors?.['fields']?.[field] : undefined;
  }

  private values(member: Member) {
    if (member.action === 'reference' || member.row.form.invalid) return null;
    if (!member.row.source) return reviewItem(member.row);
    const value = member.row.form.getRawValue();
    const closing = member.action === 'close';
    const amount = parseAmount(closing ? value.finalAmount : value.amount)!;
    return {
      amount,
      due: closing
        ? member.debt
          ? 0
          : null
        : value.category === 'current_debt'
          ? amount
          : member.debt
            ? parseAmount(value.due)
            : null,
      weight_mg: value.category === 'gold' ? parseGoldWeight(value.weightGrams) : null,
    };
  }

  private buildRow(
    member: Member,
    snapshot: NonNullable<ReturnType<typeof this.snapshot.value>>,
  ): GroupRow | null {
    const source = member.row.source;
    if (!source) {
      const item = this.values(member);
      return item ? { client_id: member.id, action: 'create', item } : null;
    }
    const current = snapshot.latest.find((row) => row.holding_id === source.holding_id);
    const dated = snapshot.dated.find((row) => row.holding_id === source.holding_id);
    if (!current) return null;
    const versions = {
      holding_id: source.holding_id,
      expected_entry_id: current.entry_id,
      expected_date_entry_id: dated?.entry_id ?? null,
    };
    if (member.action === 'reference') {
      if (!this.entries(member).some((entry) => entry.entry_id === member.reference)) return null;
      return {
        client_id: member.id,
        action: member.action,
        item: versions,
        reference_entry_id: member.reference,
      };
    }
    if (
      dated?.is_closure ||
      (member.action === 'close' && (current.is_closure || !this.affectsCurrent(member)))
    )
      return null;
    const value = this.values(member);
    if (!value) return null;
    return {
      client_id: member.id,
      action: member.action,
      item: {
        ...versions,
        amount: value.amount,
        due: value.due,
        ...(source.category === 'gold'
          ? { weight_mg: value.weight_mg, confirmed_weight: !!member.confirm }
          : {}),
        confirmed_unchanged: !!member.confirm,
      },
      confirmed_close: this.confirmedClosures(),
      reserve_excluded: this.reserve(member),
    };
  }

  protected refresh() {
    const day = today();
    if (day !== this.currentDay()) {
      this.currentDay.set(day);
      this.members.update((members) =>
        members.map((member) => ({
          ...member,
          row: rebuildHolding(member.row, day),
        })),
      );
    }
    this.conflict.set(false);
    this.error.set('');
    this.errorRow.set('');
    this.confirmedClosures.set(false);
    this.members.update((rows) => rows.map((row) => ({ ...row, confirm: false })));
    this.snapshot.reload();
    this.history.reload();
  }

  protected async save() {
    if (this.loading() || this.cancelling()) return;
    if (!this.pending()) {
      if (this.currentDay() !== today()) {
        this.refresh();
        this.error.set($localize`The day changed. Review the updated balances before saving.`);
        return;
      }
      this.submitted.set(true);
      for (const member of this.members()) member.row.form.markAllAsTouched();
      const preview = this.preview();
      const rows = this.rows();
      if (
        !preview ||
        !rows ||
        rows.length < 2 ||
        rows.some((row) => row === null) ||
        !this.writeCount() ||
        (this.closures().length > 0 && !this.confirmedClosures()) ||
        this.members().some((m) => this.requiresConfirmation(m) && !m.confirm)
      ) {
        this.error.set($localize`Check every balance and confirm the changes before saving.`);
        this.focus('[aria-invalid=true], .review-confirmation:not(:checked), .group-error');
        return;
      }
      this.pending.set({
        id: crypto.randomUUID(),
        intent: {
          effective_date: this.date(),
          preview_date: this.currentDay(),
          currency: this.currency(),
          note: this.note(),
          current_before: preview.current.before,
          dated_before: preview.dated.before,
          rows: rows.filter((row) => row !== null),
        },
      });
    }
    const request = this.pending()!;
    this.setBusy(true);
    this.error.set('');
    let committed = false;
    try {
      const receipt = await this.groups.save(request.id, request.intent, today());
      committed = true;
      await this.finish(receipt);
    } catch (error) {
      if (this.destroy.destroyed) return;
      if (!committed && error instanceof GroupRejected) {
        this.pending.set(null);
        this.errorRow.set(error.row ?? '');
        this.error.set(groupErrorMessage(error.message));
        this.conflict.set(true);
      } else
        this.error.set($localize`Could not confirm the save. Retry or cancel to check the result.`);
      this.focus('.group-error');
    } finally {
      this.setBusy(false);
    }
  }

  protected async cancel() {
    if (this.loading()) return;
    const request = this.pending();
    if (!request) {
      this.done.emit({});
      return;
    }
    this.cancelling.set(true);
    this.setBusy(true);
    try {
      await this.finish((await this.groups.cancel(request.id, request.intent)) ?? undefined);
    } catch {
      this.error.set($localize`Could not confirm cancellation. Try Cancel again.`);
      this.focus('.group-error');
    } finally {
      this.setBusy(false);
    }
  }

  private async finish(receipt?: GroupReceipt) {
    if (this.destroy.destroyed) return;
    const date = today();
    const positions = await this.service.load(date);
    if (!this.destroy.destroyed) {
      this.pending.set(null);
      this.done.emit({ receipt, positions, date });
    }
  }

  private setBusy(value: boolean) {
    if (this.destroy.destroyed) return;
    this.loading.set(value);
    this.busy.emit(value || !!this.pending());
  }

  protected delta(before: number, after: number) {
    return BigInt(after) - BigInt(before);
  }

  private focus(selector: string) {
    afterNextRender(() => this.host.nativeElement.querySelector<HTMLElement>(selector)?.focus(), {
      injector: this.injector,
    });
  }

  protected excludeLabel(name: string) {
    return $localize`Exclude ${name}:name:`;
  }
  protected actionForLabel(name: string) {
    return $localize`Action for ${name}:name:`;
  }
  protected savedEntryForLabel(name: string) {
    return $localize`Saved entry for ${name}:name:`;
  }
}

// Match server identifiers in English and show the user a localized recovery action.
function groupErrorMessage(reason: string) {
  switch (reason) {
    case 'Closure conflicts with savings activity':
      return $localize`A holding must stay open through its last month of recorded savings. Check the closure date.`;
    case 'Invalid closure':
    case 'Confirm closure':
      return $localize`Check the closure date and final balance. A later valuation or closure may already exist.`;
    case 'Confirm unchanged balance':
      return $localize`Confirm the unchanged balance before saving.`;
    case 'Invalid gold weight':
      return $localize`Enter a positive weight in grams with up to three decimal places.`;
    case 'Confirm gold weight value':
      return $localize`Confirm the total value for the changed gold weight.`;
    case 'Total exceeds the supported amount':
      return $localize`The total exceeds the supported amount.`;
    case 'Reserve designation changed':
      return $localize`The emergency reserve changed. Check the amounts before saving again.`;
    case 'Balance group changed':
    case 'Holding balance changed':
    case 'Saved balance changed':
      return $localize`A balance changed. Refresh and check the amounts before saving again.`;
    default:
      return $localize`Check the balances before saving again.`;
  }
}
