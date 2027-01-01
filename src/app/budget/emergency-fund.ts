import { pageRead } from '../shared/page-read';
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
  OnInit,
  output,
  signal,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormArray, FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { SaveFeedback } from './save-feedback';
import { MatButtonModule } from '@angular/material/button';
import { RouterLink } from '@angular/router';
import { emergencyFund } from '../shared/emergency-fund';
import { expenseBaseline, type BaselineMethod } from '../shared/expense-baseline';
import { injectMoney, injectNumberFormatter } from '../shared/money-display';
import { formatAmount, parseAmount } from '../shared/money';
import { destinationLabels } from '../shared/savings';
import { MonthlyPlan, spendingLines } from './budget-model';
import { EmergencyService, FundConflict, type FundSettings } from './emergency-service';

function coverageLabel(
  fund: ReturnType<typeof emergencyFund>,
  months: number,
  formatMonths: (value: number) => string,
) {
  if (fund.monthsCovered === null || fund.target === null) return '';
  const covered = formatMonths(fund.monthsCovered);
  const target = formatMonths(months);
  const unit = months === 1 ? $localize`month` : $localize`months`;
  // Rounding a ratio must never imply that the exact monetary target has been met.
  if (covered === target && fund.reserve !== fund.target) {
    const qualifier = fund.reserve < fund.target ? $localize`Just under` : $localize`Just over`;
    return $localize`${qualifier}:qualifier: ${target}:target: ${unit}:unit: covered`;
  }
  if (fund.reserve > fund.target) return $localize`${covered}:covered: months covered`;
  if (fund.reserve > 0 && covered === '0')
    return $localize`Less than ${formatMonths(0.01)}:limit: months covered`;
  return $localize`${covered}:covered: of ${target}:target: ${unit}:unit: covered`;
}

@Component({
  imports: [SaveFeedback, DatePipe, ReactiveFormsModule, MatButtonModule, RouterLink],
  selector: 'app-emergency-fund',
  styleUrl: './emergency-fund.scss',
  templateUrl: './emergency-fund.html',
})
export class EmergencyFund implements OnInit {
  protected readonly text = {
    unavailable: $localize`Unavailable`,
    portion: $localize`portion`,
    portions: $localize`portions`,
    expenseIs: $localize`expense is`,
    expensesAre: $localize`expenses are`,
    clearThisClosedHolding: $localize`Clear this closed holding.`,
    amountExceedsTheBalance: $localize`Amount exceeds the balance.`,
    saving: $localize`Saving…`,
    saveFundSettings: $localize`Save fund settings`,
  };

  readonly plan = input.required<MonthlyPlan>();
  readonly allocate = output<void>();
  readonly reloadPlan = output<void>();
  readonly saving = signal(false);
  private readonly formatMonths = injectNumberFormatter({ maximumFractionDigits: 2 });
  private readonly service = inject(EmergencyService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly injector = inject(Injector);
  private pending?: { payload: string; id: string };
  protected readonly settings = signal<FundSettings | null>(null);
  private readonly loadError = signal(false);
  private readonly loading = signal(true);
  readonly pageRead = computed(() =>
    pageRead(
      $localize`your emergency fund`,
      this.loading(),
      this.loadError(),
      () => void this.load(),
    ),
  );
  protected readonly saved = signal(false);
  protected readonly error = signal('');
  protected readonly conflict = signal(false);
  private readonly submitted = signal(false);
  protected readonly invalid = computed(() =>
    this.submitted() ? (this.preview()?.field ?? '') : '',
  );
  protected readonly money = injectMoney();
  protected readonly expenses = computed(() => spendingLines(this.plan().lines));
  protected readonly labels = computed(() => destinationLabels(this.settings()?.holdings ?? []));
  protected readonly missing = computed(() => {
    const present = new Set(this.expenses().map((line) => line.category_id));
    return this.settings()?.categories.filter((id) => !present.has(id)).length ?? 0;
  });
  protected readonly form = new FormGroup({
    months: new FormControl<number | null>(6),
    method: new FormControl<BaselineMethod>('plan', { nonNullable: true }),
    removeMissing: new FormControl(false, { nonNullable: true }),
    expenses: new FormArray<FormControl<boolean>>([]),
    amounts: new FormArray<FormControl<string>>([]),
  });
  private readonly changes = toSignal(this.form.valueChanges);
  protected readonly preview = computed(() => {
    this.changes();
    const settings = this.settings();
    if (!settings) return null;
    const value = this.form.getRawValue();
    const months = value.months ?? 0;
    if (!Number.isInteger(months) || months < 1 || months > 2147483647) {
      return {
        field: 'months',
        message: $localize`Enter a positive whole number of months up to 2,147,483,647.`,
      };
    }
    const unresolved = this.missing() > 0 && !value.removeMissing;
    const selected = this.expenses().flatMap((row, i) =>
      value.expenses[i] && row.category_id ? [row.category_id] : [],
    );
    let field = '';
    try {
      const baseline = expenseBaseline(
        this.plan(),
        unresolved ? settings.categories : selected,
        value.method,
        settings.history,
      );
      const holdings = settings.holdings.map((row, i) => {
        field = 'portion-' + i;
        return { ...row, reserved: parseAmount(value.amounts[i]) ?? 0 };
      });
      field = '';
      const fund = emergencyFund(this.plan().currency, baseline.amount, holdings, months);
      const stale = holdings.findIndex((row) => fund.stale.includes(row.holding_id));
      const calculation = { baseline, fund, selected, holdings, months };
      if (stale >= 0)
        return {
          calculation,
          field: 'portion-' + stale,
          message: $localize`Reduce or clear the excluded portion before saving.`,
        };
      if (unresolved)
        return {
          calculation,
          field: 'remove-missing',
          message: $localize`Review missing expenses before replacing the selection.`,
        };
      if (!selected.length)
        return {
          calculation,
          field: 'expense-0',
          message: $localize`Choose at least one expense.`,
        };
      return { calculation, field: '', message: '' };
    } catch {
      return {
        field: field || 'months',
        message: field
          ? $localize`Enter a non-negative amount with up to two decimal places.`
          : $localize`The target or total exceeds the supported amount.`,
      };
    }
  });

  protected readonly answer = computed(() => {
    const calculation = this.preview()?.calculation;
    if (!calculation || calculation.fund.gap === null) {
      return { gap: '', coverage: '', status: $localize`Coverage and gap are unavailable.` };
    }
    const { fund, months } = calculation;
    const gap =
      calculation.fund.gap === 0
        ? $localize`Target reached`
        : $localize`${this.money(calculation.fund.gap, this.plan().currency)}:gap: still needed`;
    const coverage = coverageLabel(fund, months, this.formatMonths);
    return { gap, coverage, status: `${gap}. ${coverage}.` };
  });

  ngOnInit() {
    void this.load();
  }

  dirty() {
    return this.form.dirty;
  }

  protected async load() {
    this.loading.set(true);
    this.settings.set(null);
    try {
      const data = await this.service.load(this.plan());
      if (this.destroyRef.destroyed) return;
      if (data.plan_version !== this.plan().version) {
        this.reloadPlan.emit();
        return;
      }
      this.form.setControl(
        'expenses',
        new FormArray(
          this.expenses().map(
            (line) =>
              new FormControl(data.categories.includes(line.category_id!), { nonNullable: true }),
          ),
        ),
      );
      this.form.setControl(
        'amounts',
        new FormArray(
          data.holdings.map(
            (row) =>
              new FormControl(row.reserved ? formatAmount(row.reserved) : '', {
                nonNullable: true,
              }),
          ),
        ),
      );
      this.form.reset({
        ...this.form.getRawValue(),
        months: data.target_months,
        method: data.method,
        removeMissing: false,
      });
      this.settings.set(data);
      this.loadError.set(false);
    } catch {
      this.loadError.set(true);
    } finally {
      this.loading.set(false);
    }
  }

  protected edit() {
    this.saved.set(false);
    if (!this.conflict()) this.error.set('');
  }

  protected reload() {
    if (
      !this.dirty() ||
      window.confirm($localize`Discard unsaved emergency fund edits and reload?`)
    )
      this.reloadPlan.emit();
  }

  protected async submit() {
    const data = this.settings(),
      result = this.preview();
    if (!data || !result || this.saving() || this.conflict()) return;
    this.edit();
    if (result.message || !result.calculation) {
      this.submitted.set(true);
      afterNextRender(
        () => this.host.nativeElement.querySelector<HTMLElement>('#' + result.field)?.focus(),
        { injector: this.injector },
      );
      return;
    }
    const { months, selected, holdings } = result.calculation;
    const plan = this.plan();
    const args = {
      p_month: plan.month,
      p_currency: plan.currency,
      p_plan_version: plan.version,
      p_version: data.version,
      p_target_months: months,
      p_method: this.form.controls.method.value,
      p_categories: selected,
      p_portions: holdings
        .filter((row) => row.reserved > 0)
        .map((row) => ({ holding_id: row.holding_id, amount: row.reserved })),
    };
    const payload = JSON.stringify(args);
    if (payload !== this.pending?.payload) this.pending = { payload, id: crypto.randomUUID() };
    this.submitted.set(false);
    this.saving.set(true);
    try {
      await this.service.save({ ...args, p_request: this.pending.id });
      if (this.destroyRef.destroyed) return;
      this.pending = undefined;
      this.saved.set(true);
      this.form.markAsPristine();
      await this.load();
    } catch (error) {
      this.conflict.set(error instanceof FundConflict);
      this.error.set(
        error instanceof FundConflict
          ? error.message
          : $localize`Could not confirm the save. Retry with the same settings.`,
      );
    } finally {
      this.saving.set(false);
    }
  }

  protected reservedLabel(unit: string, name: string | undefined) {
    return $localize`Reserved (${unit}:unit:) for ${name}:name:`;
  }
}
