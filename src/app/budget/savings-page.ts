import { MonthPicker } from './month-picker';
import { SavingsWindow } from './savings-history';
import { type Currency } from '../shared/money';
import { DatePipe } from '@angular/common';
import { AccountPreferences } from '../auth/account/account-preferences';
import {
  Component,
  computed,
  inject,
  resource,
  viewChild,
  ElementRef,
  afterRenderEffect,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { MatButtonModule } from '@angular/material/button';
import { ActivatedRoute, ParamMap, Router, RouterLink } from '@angular/router';
import { resourcePage, type PageRead } from '../shared/page-read';
import { SilkState } from '../shared/silk-state';
import {
  blankPlan,
  canStartPlan,
  currentMonth,
  EmergencyAllocation,
  MonthlyPlan,
  validMonth,
} from './budget-model';
import { BudgetService } from './budget-service';
import { EmergencyFund } from './emergency-fund';
import { MonthlyHeader } from './monthly-header';
import { Savings } from './savings';

function selectedMonth(params: ParamMap) {
  const month = params.get('month');
  return validMonth(month) ? month : currentMonth();
}

function selectedView(params: ParamMap) {
  return params.get('view') === 'emergency' ? 'emergency' : null;
}

@Component({
  imports: [
    MonthPicker,
    DatePipe,
    MonthlyHeader,
    Savings,
    EmergencyFund,
    MatButtonModule,
    RouterLink,
    SilkState,
  ],
  providers: [BudgetService, SavingsWindow],
  host: { '(window:beforeunload)': 'beforeUnload($event)' },
  styleUrl: './savings-page.scss',
  templateUrl: './savings-page.html',
})
export class SavingsPage {
  protected readonly preferences = inject(AccountPreferences);
  private readonly router = inject(Router);
  private readonly budgets = inject(BudgetService);
  private readonly params = toSignal(inject(ActivatedRoute).queryParamMap, { requireSync: true });
  protected readonly month = computed(() => selectedMonth(this.params()));
  protected readonly view = computed(() => selectedView(this.params()));
  private selectedCurrency(params: ParamMap): Currency {
    const requested = params.get('currency');
    return this.preferences.visible().find((c) => c === requested) ?? this.preferences.main();
  }
  protected readonly unit = computed(() => this.selectedCurrency(this.params()));
  readonly navigationCurrency = this.unit;
  protected readonly mismatch = computed(
    () => !!this.snapshot()?.version && this.snapshot()?.currency !== this.unit(),
  );
  protected selectCurrency(currency: Currency) {
    if (currency !== this.unit())
      void this.router.navigate([], { queryParams: { currency }, queryParamsHandling: 'merge' });
  }
  private readonly activity = viewChild(Savings);
  private readonly emergency = viewChild(EmergencyFund);
  protected readonly editor = computed(() => (this.view() ? this.emergency() : this.activity()));

  protected readonly budget = resource({
    params: () => ({ month: this.month() + '-01', view: this.view() }),
    loader: async ({ params }) =>
      (await this.budgets.load(params.month)) ?? blankPlan(params.month, this.preferences.main()),
  });
  protected readonly snapshot = computed(() =>
    this.budget.status() === 'resolved' ? this.budget.value() : null,
  );
  protected readonly canStart = computed(() => canStartPlan(this.month()));
  protected readonly hasSpending = computed(() =>
    this.snapshot()?.lines.some((line) => line.kind !== 'savings'),
  );
  private readonly subject = computed(() =>
    this.view() ? $localize`your emergency fund` : $localize`your savings`,
  );
  private readonly planRead = resourcePage(this.subject, () => this.budget.reload(), this.budget);
  readonly pageRead = computed<PageRead | null>(() => {
    const read = this.planRead();
    if (read || (this.view() && (!this.hasSpending() || this.mismatch()))) return read;
    // Keep the shell pending until the selected editor can report its own read.
    const editor = this.editor();
    return editor ? editor.pageRead() : { subject: this.subject(), phase: 'loading' };
  });

  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private monthPosition: { month: string; top: number } | null = null;

  constructor() {
    afterRenderEffect(() => {
      const month = this.month();
      const pending = this.pageRead();
      if (pending || !this.monthPosition || this.monthPosition.month !== month) return;
      const top = this.monthPosition.top;
      this.monthPosition = null;
      const bar = this.host.nativeElement.querySelector<HTMLElement>('.monthBar');
      if (!bar) return;
      const active = document.activeElement;
      if (active !== document.body && !active?.closest('[inert]') && active?.tagName !== 'H1')
        return;
      window.scrollBy({ top: bar.getBoundingClientRect().top - top, behavior: 'instant' });
      bar.querySelector<HTMLButtonElement>('[aria-pressed=true]')?.focus({ preventScroll: true });
    });
  }
  protected planSavings(plan: MonthlyPlan) {
    void this.router.navigate(['/budget'], {
      queryParams: { month: this.month() },
      info: new EmergencyAllocation(plan.month, plan.currency),
    });
  }

  hasPendingEdits() {
    const editor = this.editor();
    return !!(editor?.saving() || editor?.dirty());
  }

  canLeave(next: ParamMap | null) {
    if (
      next &&
      selectedMonth(next) === this.month() &&
      selectedView(next) === this.view() &&
      this.selectedCurrency(next) === this.unit()
    )
      return true;
    const editor = this.editor();
    if (editor?.saving()) return false;
    if (
      editor?.dirty() &&
      !window.confirm($localize`Discard unsaved changes to ${this.subject()}:subject:?`)
    )
      return false;
    this.monthPosition = null;
    if (next && selectedMonth(next) !== this.month() && selectedView(next) === this.view()) {
      const rect = this.host.nativeElement.querySelector('.monthBar')?.getBoundingClientRect();
      if (rect && rect.bottom > 0 && rect.top < window.innerHeight) {
        this.monthPosition = { month: selectedMonth(next), top: rect.top };
      }
    }
    return true;
  }

  protected beforeUnload(event: BeforeUnloadEvent) {
    const editor = this.editor();
    if (editor?.saving() || editor?.dirty()) {
      event.preventDefault();
      event.returnValue = '';
    }
  }
}
