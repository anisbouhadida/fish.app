import {
  afterNextRender,
  Component,
  computed,
  DestroyRef,
  ElementRef,
  inject,
  Injector,
  signal,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { ActivatedRoute, Router } from '@angular/router';
import { budgetTargets, targetGroups } from '../shared/budget-targets';
import { displayMoney } from '../shared/money';
import { paycheck } from '../shared/paycheck';
import { Allocations } from './allocations';
import { Actuals } from './actuals';
import { Savings } from './savings';
import { SavingsReport } from './savings-report';
import { budgetForm, lineForm, PlanInputError, readPlan } from './budget-form';
import { EmergencyFund } from './emergency-fund';
import {
  allocationKinds,
  blankPlan,
  copyPlan,
  currentMonth,
  MonthlyPlan,
  previousMonth,
  validMonth,
} from './budget-model';
import { BudgetConflict, BudgetService } from './budget-service';

type BudgetView = 'plan' | 'actuals' | 'savings' | 'emergency';

import { PageHeading } from '../shared/page-heading';

@Component({
  imports: [
    PageHeading,
    ReactiveFormsModule,
    MatButtonModule,
    Allocations,
    Actuals,
    Savings,
    SavingsReport,
    EmergencyFund,
  ],
  providers: [BudgetService],
  templateUrl: './budget.html',
  styleUrl: './budget.scss',
})
export class Budget {
  private readonly service = inject(BudgetService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private request = 0;
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly actuals = viewChild(Actuals);
  private readonly savings = viewChild(Savings);
  private readonly emergency = viewChild(EmergencyFund);
  private readonly injector = inject(Injector);
  private allocationSource: MonthlyPlan | null = null;
  protected readonly month = new FormControl(currentMonth(), { nonNullable: true });
  protected readonly selected = signal(this.month.value + '-01');
  protected readonly view = signal<BudgetView>('plan');
  protected readonly snapshot = signal<MonthlyPlan | null>(null);
  protected readonly hasSpending = computed(() =>
    this.snapshot()?.lines.some((line) => line.kind !== 'savings'),
  );
  protected readonly copyMessage = signal('');
  protected readonly copied = signal(false);
  protected readonly submitted = signal(false);
  protected readonly version = signal(0);
  protected readonly loading = signal(true);
  protected readonly saving = signal(false);
  protected readonly loadError = signal(false);
  protected readonly saveError = signal('');
  protected readonly saved = signal(false);
  protected readonly form = budgetForm(blankPlan(this.selected()));
  private readonly changes = toSignal(this.form.valueChanges);
  protected readonly money = displayMoney;
  protected readonly labels = ['Needs', 'Wants', 'Savings and extra debt'];
  protected readonly calculation = computed(() => {
    this.changes();
    try {
      const plan = readPlan(this.form, this.selected(), this.version());
      const pay = paycheck(
        plan.expected_pay,
        plan.received_pay,
        plan.annual_tax,
        plan.lines.map((line) => line.planned),
      );
      const targets = budgetTargets(pay.available, plan.targets);
      const groups = targetGroups.map((group, index) => {
        const planned = plan.lines
          .filter((line) => allocationKinds[line.kind].group === group)
          .reduce((sum, line) => sum + line.planned, 0);
        const target = targets?.[index] ?? null;
        return {
          label: this.labels[index],
          planned,
          target,
          difference: target === null ? null : planned - target,
        };
      });
      return { plan, pay, groups, error: '' };
    } catch (error) {
      return {
        plan: null,
        pay: null,
        groups: [],
        field: error instanceof PlanInputError ? error.field : '',
        error: error instanceof Error ? error.message : 'Check the plan inputs.',
      };
    }
  });

  constructor() {
    this.form.valueChanges.pipe(takeUntilDestroyed()).subscribe(() => this.saved.set(false));
    this.route.queryParamMap.pipe(takeUntilDestroyed()).subscribe((params) => {
      const raw = params.get('month');
      const month = validMonth(raw) ? raw : currentMonth();
      const requested = params.get('view');
      const view =
        requested === 'actuals' || requested === 'savings' || requested === 'emergency'
          ? requested
          : 'plan';
      if (this.request && month + '-01' === this.selected() && view === this.view()) return;
      if (this.request && !this.canLeave()) {
        this.navigate(this.selected().slice(0, 7), this.view());
        return;
      }
      this.month.setValue(month);
      this.selected.set(month + '-01');
      this.view.set(view);
      void this.load();
    });
  }

  canLeave() {
    const editor = this.savings() ?? this.actuals() ?? this.emergency();
    if (this.saving() || editor?.saving()) return false;
    const dirty = this.view() === 'plan' ? this.form.dirty : editor?.dirty();
    return !dirty || window.confirm('Discard your unsaved budget edits?');
  }

  protected navigate(month: string, view: BudgetView) {
    const selected = this.selected().slice(0, 7);
    this.month.setValue(selected);
    if (!validMonth(month)) return;
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { month, view: view === 'plan' ? null : view },
      replaceUrl: true,
    });
  }

  protected planSavings() {
    this.allocationSource = this.snapshot();
    this.navigate(this.month.value, 'plan');
  }

  private focusSavings() {
    const lines = this.form.controls.lines;
    let index = lines.controls.findIndex(
      (row) =>
        row.controls.kind.value === 'savings' &&
        row.controls.category.value.trim().toLowerCase() === 'emergency fund',
    );
    if (index < 0) {
      const line = lineForm();
      line.patchValue({ category: 'Emergency fund', kind: 'savings' });
      index = lines.length;
      lines.push(line);
      lines.markAsDirty();
    }
    afterNextRender(
      () => this.host.nativeElement.querySelector<HTMLInputElement>('#planned-' + index)?.focus(),
      { injector: this.injector },
    );
  }

  private populate(plan: MonthlyPlan) {
    const next = budgetForm(plan);
    this.form.setControl('lines', next.controls.lines);
    this.form.reset(next.getRawValue());
    for (const row of this.form.controls.lines.controls) {
      if (row.controls.actual.value !== null) row.controls.kind.disable();
    }
    const currency = this.form.controls.currency;
    if (this.copied() || plan.lines.some((line) => line.actual !== null)) currency.disable();
    else currency.enable();
    this.version.set(plan.version);
    this.submitted.set(false);
  }

  protected async copyPrevious() {
    if (this.version() || this.form.dirty || this.saving()) return;
    const destination = this.selected();
    const prior = previousMonth(destination);
    this.copyMessage.set('');
    this.saving.set(true);
    try {
      const source = await this.service.load(prior + '-01');
      if (this.destroyRef.destroyed) return;
      if (!source?.lines.length) {
        this.copyMessage.set('No allocations found for ' + prior + '. Start with a blank plan.');
        return;
      }
      this.copied.set(true);
      this.populate(copyPlan(source, destination));
      this.form.markAsDirty();
      this.copyMessage.set(
        'Copied allocations and currency from ' + prior + '. Enter this month’s pay and reserve.',
      );
    } catch {
      this.copyMessage.set('Could not load ' + prior + '. Try again or start with a blank plan.');
    } finally {
      this.saving.set(false);
    }
  }

  protected async load() {
    const request = ++this.request;
    const source = this.allocationSource;
    this.allocationSource = null;
    this.loading.set(true);
    this.snapshot.set(null);
    this.copied.set(false);
    this.copyMessage.set('');
    this.loadError.set(false);
    this.saveError.set('');
    this.saved.set(false);
    try {
      const plan = (await this.service.load(this.selected())) ?? blankPlan(this.selected());
      if (this.destroyRef.destroyed || request !== this.request) return;
      this.populate(plan);
      this.snapshot.set(plan);
      if (
        source &&
        this.view() === 'plan' &&
        source.month === plan.month &&
        source.currency === plan.currency
      )
        this.focusSavings();
    } catch {
      if (request === this.request) this.loadError.set(true);
    } finally {
      if (request === this.request) this.loading.set(false);
    }
  }

  protected async save() {
    if (this.loading() || this.saving() || this.loadError()) return;
    this.saveError.set('');
    this.saved.set(false);
    const result = this.calculation();
    if (!result.plan) {
      this.form.markAllAsTouched();
      this.submitted.set(true);
      if (result.field)
        this.host.nativeElement.querySelector<HTMLElement>('#' + result.field)?.focus();
      return;
    }
    this.saving.set(true);
    try {
      const version = await this.service.save(result.plan);
      if (this.destroyRef.destroyed) return;
      this.version.set(version);
      this.copied.set(false);
      if (!result.plan.lines.some((line) => line.actual !== null))
        this.form.controls.currency.enable();
      this.form.markAsPristine();
      this.saved.set(true);
    } catch (error) {
      if (this.destroyRef.destroyed) return;
      this.saveError.set(
        error instanceof BudgetConflict
          ? 'A newer plan exists for this month. Your edits are still here. Reopen the month before saving again.'
          : 'Could not save the plan. Your edits are still here. Check your connection and try again.',
      );
    } finally {
      if (!this.destroyRef.destroyed) this.saving.set(false);
    }
  }
}
