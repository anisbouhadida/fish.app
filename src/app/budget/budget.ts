import { CategoryPages, CategoryPageControls } from './category-pages';
import { SavingsService } from './savings-service';
import { actualSavings } from '../shared/savings';
import { AccountPreferences } from '../auth/account/account-preferences';
import { DatePipe, formatDate, NgTemplateOutlet } from '@angular/common';
import {
  afterNextRender,
  afterRenderEffect,
  Component,
  computed,
  DestroyRef,
  ElementRef,
  inject,
  LOCALE_ID,
  Injector,
  resource,
  signal,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { ReactiveFormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { ActivatedRoute, ParamMap, Router, RouterLink } from '@angular/router';
import { SaveFeedback } from './save-feedback';
import { budgetTargets, targetGroups } from '../shared/budget-targets';
import { injectMoney, injectNumberFormatter } from '../shared/money-display';
import { pageRead } from '../shared/page-read';
import { paycheck } from '../shared/paycheck';
import { SilkState } from '../shared/silk-state';
import { Allocations } from './allocations';
import { Actuals } from './actuals';
import { MonthlyHeader } from './monthly-header';

import { budgetForm, lineForm, PlanInputError, readPlan } from './budget-form';
import {
  allocationKinds,
  AllocationKind,
  blankPlan,
  canStartPlan,
  copyPlan,
  currentMonth,
  EmergencyAllocation,
  MonthlyPlan,
  previousMonth,
  validMonth,
} from './budget-model';
import { BudgetConflict, BudgetService } from './budget-service';

@Component({
  imports: [
    CategoryPageControls,
    DatePipe,
    RouterLink,
    SaveFeedback,
    SilkState,
    MonthlyHeader,
    ReactiveFormsModule,
    MatButtonModule,
    Allocations,
    Actuals,
    NgTemplateOutlet,
  ],
  providers: [BudgetService],
  host: { '(window:beforeunload)': 'beforeUnload($event)' },
  templateUrl: './budget.html',
  styleUrls: [
    './budget.scss',
    './empty-budget.scss',
    './plan-editor.scss',
    './plan-sheet.scss',
    './allocation-meter.scss',
  ],
})
export class Budget {
  protected readonly text = {
    leftToAllocate: $localize`Left to allocate`,
    returnToActuals: $localize`Return to actuals`,
    returnToEmergencyFund: $localize`Return to emergency fund`,
    category: $localize`category`,
    categories: $localize`categories`,
    expectedPay: $localize`Expected pay`,
    receivedPay: $localize`Received pay`,
    notReported: $localize`Not reported`,
    editPlan: $localize`Edit plan`,
    createAPlan: $localize`Create a plan`,
    enterYourTakeHomePay: $localize`Enter your take-home pay. An estimate is fine before payday.`,
    month: $localize` / month`,
    optional: $localize`Optional`,
    saving: $localize`Saving…`,
    savePlan: $localize`Save plan`,
  };

  private readonly locale = inject(LOCALE_ID);
  private readonly preferences = inject(AccountPreferences);
  private readonly service = inject(BudgetService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private request = 0;
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly summary = viewChild<ElementRef<HTMLElement>>('summary');
  private readonly allocations = viewChild(Allocations);
  protected readonly actuals = viewChild(Actuals);
  private readonly injector = inject(Injector);
  protected readonly selected = signal(currentMonth() + '-01');
  protected readonly view = signal<'actuals' | null>(null);
  protected readonly snapshot = signal<MonthlyPlan | null>(null);
  private readonly savings = inject(SavingsService);
  protected readonly contributed = resource({
    params: () => {
      const plan = this.snapshot();
      return plan?.version && !this.view()
        ? { month: plan.month, currency: plan.currency }
        : undefined;
    },
    loader: async ({ params }) =>
      actualSavings(await this.savings.activity(params.month), params.month, params.currency),
  });
  protected readonly hasExpenses = computed(
    () => !!this.snapshot()?.lines.some((line) => line.kind !== 'savings'),
  );
  protected readonly copyMessage = signal('');
  protected readonly copied = signal(false);
  protected readonly expenseSource = signal<'actuals' | 'emergency' | null>(null);
  protected readonly returnView = computed(() =>
    this.expenseSource() === 'actuals' && !this.hasExpenses() ? null : this.expenseSource(),
  );
  protected readonly previous = signal<MonthlyPlan | null | undefined>(null);
  protected readonly canCopy = computed(
    () => this.previous() === undefined || !!this.previous()?.lines.length,
  );
  protected readonly previousTotal = computed(
    () => this.previous()?.lines.reduce((total, line) => total + BigInt(line.planned), 0n) ?? 0n,
  );
  protected readonly submitted = signal(false);
  protected readonly version = signal(0);
  protected readonly pastWithoutPlan = computed(
    () => !this.version() && !canStartPlan(this.selected()),
  );
  protected readonly loading = signal(true);
  protected readonly saving = signal(false);
  protected readonly loadError = signal(false);
  readonly pageRead = computed(() =>
    pageRead(
      this.view() === 'actuals' ? $localize`your actuals` : $localize`your budget`,
      this.loading(),
      this.loadError(),
      () => void this.load(true),
    ),
  );
  protected readonly saveError = signal('');
  protected readonly saved = signal(false);
  protected readonly form = budgetForm(blankPlan(this.selected(), this.preferences.main()));
  private readonly changes = toSignal(this.form.valueChanges);
  private readonly visibleHeight = signal(window.visualViewport?.height ?? window.innerHeight);
  protected readonly shortViewport = computed(() => this.visibleHeight() <= 576);
  protected readonly money = injectMoney();
  protected readonly zero = 0n;
  protected readonly labels = [
    $localize`Needs`,
    $localize`Wants`,
    $localize`Savings and extra debt`,
  ];
  protected readonly calculation = computed(() => {
    this.changes();
    try {
      const prefs = this.preferences.values();
      const plan = readPlan(
        this.form,
        this.selected(),
        this.version(),
        prefs.fish_budget_style === 'split'
          ? [50, 30, 20]
          : prefs.fish_budget_style === 'percent'
            ? prefs.fish_budget_percent
            : null,
      );
      const pay = paycheck(
        plan.expected_pay,
        plan.received_pay,
        plan.annual_tax,
        plan.lines.map((line) => line.planned),
      );
      const targets =
        prefs.fish_budget_style === 'amount'
          ? (prefs.fish_budget_amounts[plan.currency] ?? null)
          : budgetTargets(pay.available, plan.targets);
      const groups = targetGroups.map((group, index) => {
        const planned = plan.lines
          .filter((line) => allocationKinds[line.kind].group === group)
          .reduce((sum, line) => sum + line.planned, 0);
        const target = targets?.[index] ?? null;
        return {
          label: this.labels[index],
          planned,
          target,
        };
      });
      return { plan, pay, groups, error: '' };
    } catch (error) {
      return {
        plan: null,
        pay: null,
        groups: [],
        field: error instanceof PlanInputError ? error.field : '',
        error: error instanceof Error ? error.message : $localize`Check the plan inputs.`,
      };
    }
  });

  protected readonly categories = new CategoryPages(
    () => this.calculation().plan?.lines.map((line) => line.category) ?? [],
  );
  protected readonly editing = signal(false);

  protected readonly emptyDraft = computed(() => {
    const { plan } = this.calculation();
    return (
      !!plan &&
      !plan.version &&
      !plan.lines.length &&
      plan.expected_pay === null &&
      plan.received_pay === null &&
      plan.annual_tax === null
    );
  });
  protected readonly sheet = viewChild<ElementRef<HTMLDialogElement>>('sheet');
  protected dismiss(event: Event) {
    event.preventDefault();
    if (!this.saving()) this.exitEdit();
  }

  protected readonly balanceLabel = computed(() => {
    const pay = this.calculation().pay;
    if (!pay) return $localize`Plan total unavailable`;
    if (pay.remaining === null) return $localize`Left to allocate`;
    if (pay.remaining < 0n) return $localize`Overallocated`;
    return pay.remaining === 0n ? $localize`Fully allocated` : $localize`Left to allocate`;
  });
  protected readonly scale = computed(() => {
    const pay = this.calculation().pay;
    const total = this.calculation().groups.reduce((sum, g) => sum + (g.target ?? 0), 0);
    return Math.max(1, pay?.available ?? 0, pay?.planned ?? 0, this.editing() ? total : 0);
  });
  protected readonly marks = targetGroups;
  protected readonly guide = computed(() => {
    const { groups } = this.calculation();
    if (!groups.length || groups.some((group) => group.target === null)) return null;
    // The bar is stacked. Each marker belongs at the end of a cumulative target.
    const boundaries = new Set<number>();
    let total = 0;
    for (const group of groups) {
      total += group.target ?? 0;
      boundaries.add(total);
    }
    const stops = Array.from(boundaries, (value) => (value * 100) / this.scale());
    return { total, stops };
  });
  protected readonly fixedStyle = computed(
    () => this.preferences.values().fish_budget_style === 'amount',
  );
  private readonly formatShare = injectNumberFormatter({ maximumFractionDigits: 1 });
  protected share(value: number, whole: number) {
    return this.formatShare(whole ? Math.round((value * 1000) / whole) / 10 : 0);
  }
  protected groupName(i: number) {
    return i === 2 && !this.calculation().plan?.lines.some((line) => line.kind === 'extra_debt')
      ? $localize`Savings`
      : this.labels[i];
  }
  protected kindLabel(kind: AllocationKind) {
    return this.groupName(targetGroups.indexOf(allocationKinds[kind].group));
  }
  protected readonly pointerEntry = signal(false);
  protected editPlan(event: MouseEvent) {
    if (this.saving()) return;
    if (!this.copied()) this.copyMessage.set('');
    this.pointerEntry.set(event.detail > 0);
    this.editing.set(true);
    this.saved.set(false);
  }
  protected exitEdit(reset = true) {
    const original = this.snapshot();
    if (!original) return;
    const trigger = this.copied() ? '.copy-plan' : '.create-plan';
    if (reset) {
      if (this.form.dirty && !window.confirm($localize`Discard your unsaved budget edits?`)) return;
      this.populate(original);
      this.copied.set(false);
      this.copyMessage.set('');
      this.expenseSource.set(null);
      this.saved.set(false);
      this.saveError.set('');
    }
    this.editing.set(false);
    this.pointerEntry.set(false);
    afterNextRender(
      () =>
        this.host.nativeElement
          .querySelector<HTMLElement>(
            !this.version()
              ? trigger
              : this.saved() && this.returnView()
                ? '.returnView'
                : '.budgetActions button',
          )
          ?.focus(),
      { injector: this.injector },
    );
  }
  constructor() {
    afterRenderEffect(() => {
      const el = this.sheet()?.nativeElement;
      if (el && !el.open) {
        el.showModal();
        el.querySelector<HTMLElement>('#sheet-heading')?.focus({ preventScroll: true });
      }
    });
    const viewport = window.visualViewport ?? window;
    const updateViewport = () =>
      this.visibleHeight.set(window.visualViewport?.height ?? window.innerHeight);
    viewport.addEventListener('resize', updateViewport);
    this.destroyRef.onDestroy(() => viewport.removeEventListener('resize', updateViewport));
    // Editing or resizing the keyboard can move the summary over the
    // focused field without triggering another focus event.
    afterRenderEffect(() => {
      this.changes();
      this.submitted();
      this.keepFieldVisible();
    });
    this.form.valueChanges.pipe(takeUntilDestroyed()).subscribe(() => this.saved.set(false));
    this.route.queryParamMap.pipe(takeUntilDestroyed()).subscribe((params) => {
      const { month, view, unchanged } = this.destination(params);
      if (this.request && unchanged) return;
      this.selected.set(month + '-01');
      this.view.set(view);
      void this.load();
    });
  }

  protected keepFieldVisible() {
    const summary = this.summary()?.nativeElement;
    const height = this.visibleHeight();
    const active = document.activeElement;
    if (!summary || !(active instanceof HTMLElement) || !active.closest('.editor')) return;
    const field = active.getBoundingClientRect();
    if (!field.height) return;
    const bar = summary.getBoundingClientRect();
    const top = window.visualViewport?.offsetTop ?? 0;
    const bottom = field.right > bar.left ? Math.min(bar.top, top + height) : top + height;
    // The 3px outline sits 2px outside the control.
    if (field.top < top + 5 || field.bottom > bottom - 5) {
      active.scrollIntoView({ block: 'center' });
    }
  }

  private destination(params: ParamMap) {
    const raw = params.get('month');
    const month = validMonth(raw) ? raw : currentMonth();
    const view = params.get('view') === 'actuals' ? 'actuals' : null;
    return {
      month,
      view,
      unchanged: month + '-01' === this.selected() && view === this.view(),
    } as const;
  }

  hasPendingEdits() {
    if (this.loading() || this.loadError()) return false;
    const editor = this.actuals();
    return !!(
      this.saving() ||
      editor?.saving() ||
      (this.view() === 'actuals' ? editor?.dirty() : this.form.dirty)
    );
  }

  canLeave(next: ParamMap | null = null) {
    if (next && this.destination(next).unchanged) return true;
    if (this.loading() || this.loadError()) return true;
    const editor = this.actuals();
    if (this.saving() || editor?.saving()) return false;
    const dirty = this.view() === 'actuals' ? editor?.dirty() : this.form.dirty;
    return !dirty || window.confirm($localize`Discard your unsaved budget edits?`);
  }

  protected beforeUnload(event: BeforeUnloadEvent) {
    const editor = this.actuals();
    const dirty =
      !this.loading() &&
      !this.loadError() &&
      (this.view() === 'actuals' ? editor?.dirty() : this.form.dirty);
    if (this.saving() || editor?.saving() || dirty) {
      event.preventDefault();
      event.returnValue = '';
    }
  }

  private focusSavings() {
    const lines = this.form.controls.lines;
    let index = lines.controls.findIndex(
      (row) =>
        row.controls.kind.value === 'savings' &&
        ['emergency fund', 'épargne de précaution'].includes(
          row.controls.category.value.trim().toLowerCase(),
        ),
    );
    if (index < 0) {
      const line = lineForm();
      line.patchValue({ category: $localize`Emergency fund`, kind: 'savings' });
      index = lines.length;
      lines.push(line);
      lines.markAsDirty();
    }
    afterNextRender(() => this.allocations()?.focusAmount(index), { injector: this.injector });
  }

  private populate(plan: MonthlyPlan) {
    const next = budgetForm(plan);
    this.form.setControl('lines', next.controls.lines);
    this.form.reset(next.getRawValue());
    for (const row of this.form.controls.lines.controls) {
      if (row.controls.actual.value !== null) row.controls.kind.disable();
    }
    this.form.controls.currency.disable();
    this.version.set(plan.version);
    this.submitted.set(false);
  }

  protected async copyPrevious(event: MouseEvent) {
    if (this.version() || this.form.dirty || this.saving()) return;
    const destination = this.selected();
    const prior = previousMonth(destination);
    const monthLabel = formatDate(prior + '-01', 'MMMM y', this.locale);
    this.copyMessage.set('');
    this.saving.set(true);
    try {
      const source = this.previous() ?? (await this.service.load(prior + '-01'));
      if (this.destroyRef.destroyed || destination !== this.selected()) return;
      this.previous.set(source);
      if (!source?.lines.length) {
        this.copyMessage.set(
          $localize`No allocations found for ${monthLabel}:month:. Start with a blank plan.`,
        );
        return;
      }
      const next = copyPlan(source, destination);
      const currency = this.form.controls.currency.value;
      const changed = currency !== source.currency;
      this.populate({
        ...next,
        currency,
        // Copied identities can only be reused within their original currency.
        lines: changed ? next.lines.map((line) => ({ ...line, category_id: null })) : next.lines,
      });
      if (changed) {
        for (const row of this.form.controls.lines.controls) row.controls.planned.reset('');
      }
      this.form.markAsDirty();
      this.copied.set(true);
      this.copyMessage.set(
        changed
          ? $localize`Copied categories from ${monthLabel}:month:. Enter new amounts in ${currency}:currency:.`
          : $localize`Last month’s categories and planned amounts are ready to edit.`,
      );
    } catch {
      this.copyMessage.set(
        $localize`Could not load ${monthLabel}:month:. Try again or start with a blank plan.`,
      );
    } finally {
      this.saving.set(false);
      if (!this.destroyRef.destroyed && destination === this.selected()) {
        if (this.copied()) this.editPlan(event);
        else
          afterNextRender(
            () => {
              this.host.nativeElement
                .querySelector<HTMLElement>(this.canCopy() ? '.copy-plan' : '.create-plan')
                ?.focus();
            },
            { injector: this.injector },
          );
      }
    }
  }

  protected async load(retrying = false) {
    const request = ++this.request;
    // Only explicit actions start allocations. Back and reload leave the plan untouched.
    const source = this.router.currentNavigation()?.extras.info;
    this.loading.set(true);
    this.snapshot.set(null);
    this.categories.reveal(0);
    this.pointerEntry.set(false);
    this.previous.set(null);
    this.expenseSource.set(null);
    this.copied.set(false);
    this.copyMessage.set('');
    this.loadError.set(retrying);
    this.saveError.set('');
    this.saved.set(false);
    // Restore focus to the heading if navigation removed the active control.
    afterNextRender(
      () => {
        if (request > 1 && request === this.request && document.activeElement === document.body) {
          this.host.nativeElement.querySelector<HTMLElement>('app-monthly-header h1')?.focus();
        }
      },
      { injector: this.injector },
    );
    try {
      const plan =
        (await this.service.load(this.selected())) ??
        blankPlan(this.selected(), this.preferences.main());
      if (this.destroyRef.destroyed || request !== this.request) return;
      this.editing.set(
        source === 'edit-budget' ||
          source instanceof EmergencyAllocation ||
          source === 'expense-from-actuals' ||
          source === 'expense-from-emergency',
      );
      this.populate(plan);
      this.loadError.set(false);
      this.snapshot.set(plan);
      if (this.pastWithoutPlan()) return;
      if (
        source instanceof EmergencyAllocation &&
        !this.view() &&
        source.month === plan.month &&
        source.currency === plan.currency
      )
        this.focusSavings();
      else if (
        !this.view() &&
        (source === 'expense-from-actuals' || source === 'expense-from-emergency') &&
        !this.hasExpenses()
      ) {
        this.expenseSource.set(source === 'expense-from-actuals' ? 'actuals' : 'emergency');
        afterNextRender(
          () => {
            if (this.request === request) this.allocations()?.add();
          },
          { injector: this.injector },
        );
      }
      if (!this.view() && !plan.version && plan.month !== '0001-01-01') {
        // An optional lookup must not block editing or fail the current month's read.
        void this.service
          .load(previousMonth(plan.month) + '-01')
          .catch(() => undefined)
          .then((previous) => {
            if (!this.destroyRef.destroyed && request === this.request) this.previous.set(previous);
          });
      }
    } catch {
      if (request === this.request) this.loadError.set(true);
    } finally {
      if (request === this.request) this.loading.set(false);
    }
  }

  protected async save() {
    if (
      this.loading() ||
      this.saving() ||
      this.loadError() ||
      this.pastWithoutPlan() ||
      this.emptyDraft()
    )
      return;
    this.saveError.set('');
    this.saved.set(false);
    const result = this.calculation();
    if (!result.plan) {
      this.form.markAllAsTouched();
      this.submitted.set(true);
      this.allocations()?.revealField(result.field ?? '');
      afterNextRender(
        () => {
          const field = this.host.nativeElement.querySelector<HTMLElement>(
            result.field ? '#' + result.field : '#plan-error',
          );
          for (let parent = field?.parentElement; parent; parent = parent.parentElement) {
            if (parent instanceof HTMLDetailsElement) parent.open = true;
          }
          field?.focus();
        },
        { injector: this.injector },
      );
      return;
    }
    this.saving.set(true);
    try {
      const version = await this.service.save(result.plan);
      if (this.destroyRef.destroyed) return;
      this.version.set(version);
      this.snapshot.set({ ...result.plan, version });
      this.copied.set(false);

      this.form.markAsPristine();
      this.saved.set(true);
      this.exitEdit(false);
    } catch (error) {
      if (this.destroyRef.destroyed) return;
      this.saveError.set(
        error instanceof BudgetConflict
          ? $localize`A newer plan exists for this month. Your edits are still here. Reopen the month before saving again.`
          : $localize`Could not save the plan. Your edits are still here. Check your connection and try again.`,
      );
    } finally {
      if (!this.destroyRef.destroyed) this.saving.set(false);
    }
  }
}
