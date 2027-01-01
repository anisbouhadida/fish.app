import { SavingsCorrection } from './savings-correction';
import { MonthPicker } from './month-picker';
import type { Currency } from '../shared/money';
import { SavingsHistory } from './savings-history';
import { AccountPreferences } from '../auth/account/account-preferences';
import {
  Component,
  computed,
  inject,
  input,
  resource,
  signal,
  output,
  DestroyRef,
  viewChild,
  afterRenderEffect,
  ElementRef,
} from '@angular/core';
import { DatePipe } from '@angular/common';
import { MatButtonModule } from '@angular/material/button';
import { RouterLink } from '@angular/router';
import { PendingActivity } from '../shared/pending-activity';
import { injectMoney } from '../shared/money-display';
import { allSavings, savingsKinds, savingsSummary } from '../shared/savings';
import { SavingsService, type Destination } from './savings-service';
import { plannedSavings, type MonthlyPlan } from './budget-model';
import { BudgetService } from './budget-service';

@Component({
  selector: 'app-savings-report',
  imports: [
    SavingsCorrection,
    MonthPicker,
    RouterLink,
    DatePipe,
    PendingActivity,
    MatButtonModule,
    SavingsHistory,
  ],
  templateUrl: './savings-report.html',
  styleUrl: './savings-report.scss',
})
export class SavingsReport {
  protected readonly text = {
    entrySaved: $localize`✓ Entry saved`,
    recordActivity: $localize`Record activity`,
    entrySavedLabel: $localize`Entry saved`,
    edit: $localize`Edit `,
    destination: $localize`Destination`,
    purpose: $localize`Purpose`,
    transferredIn: $localize`transferred in`,
    transferredOut: $localize`transferred out`,
  };

  readonly currency = input.required<Currency>();
  readonly editor = viewChild(SavingsCorrection);
  protected readonly totals = computed(() =>
    this.activity.hasValue()
      ? allSavings(this.activity.value().entries, this.currency(), this.destinations())
      : null,
  );

  readonly entryChanged = output<void>();
  protected readonly feedback = signal('');
  protected corrected(action: 'updated' | 'deleted') {
    clearTimeout(this.timer);
    this.confirmation.set(null);
    this.feedback.set(action === 'deleted' ? $localize`Entry deleted` : $localize`Entry updated`);
    this.timer = setTimeout(() => this.feedback.set(''), 2800);
    this.restoreFocus = true;
    this.entryChanged.emit();
    this.reload();
  }
  readonly requestEntry = output<void>();
  private source: 'month' | 'hero' = 'hero';
  private timer?: ReturnType<typeof setTimeout>;
  protected readonly confirmation = signal<'hero' | 'month' | null>(null);
  protected readonly annual = signal(false);
  protected readonly modeNames = {
    Destinations: $localize`Destinations`,
    Purposes: $localize`Purposes`,
    Entries: $localize`Entries`,
  };
  protected readonly modes = ['Destinations', 'Purposes', 'Entries'] as const;
  protected readonly detail = signal<'Destinations' | 'Purposes' | 'Entries'>('Destinations');
  protected readonly zero = 0n;

  private restoreFocus = false;
  constructor() {
    const host = inject<ElementRef<HTMLElement>>(ElementRef);
    afterRenderEffect(() => {
      if (this.activity.isLoading() || !this.restoreFocus) return;
      this.restoreFocus = false;
      // Editing can move an entry to another month, removing the dialog opener.
      if (document.activeElement !== document.body) return;
      const target =
        host.nativeElement.querySelector<HTMLElement>('.fullReport[open] .dismiss') ??
        host.nativeElement.querySelector<HTMLElement>('.quickRecord') ??
        host.nativeElement.querySelector<HTMLElement>('.savingsMonthHeading h2');
      target?.focus({ preventScroll: true });
    });
    inject(DestroyRef).onDestroy(() => clearTimeout(this.timer));
  }

  protected record(source: 'month' | 'hero') {
    clearTimeout(this.timer);
    this.confirmation.set(null);
    this.feedback.set('');
    this.source = source;
    this.requestEntry.emit();
  }

  confirmEntry() {
    this.confirmation.set(this.source);
    this.timer = setTimeout(() => this.confirmation.set(null), 2800);
  }

  protected openReport(
    dialog: HTMLDialogElement,
    mode: 'Entries' | 'Destinations' = 'Destinations',
  ) {
    this.annual.set(false);
    this.detail.set(mode);
    dialog.showModal();
    dialog.scrollTop = 0;
  }

  private readonly preferences = inject(AccountPreferences);
  readonly month = input.required<string>();
  readonly plan = input.required<MonthlyPlan | null>();
  readonly destinations = input<readonly Destination[]>([]);
  private readonly service = inject(SavingsService);
  private readonly budgets = inject(BudgetService);
  protected readonly money = injectMoney();
  protected readonly kinds = savingsKinds;
  private refreshPlan = false;
  protected readonly activity = resource({
    params: () => ({ month: this.month() }),
    loader: async ({ params }) => {
      const [entries, plan] = await Promise.all([
        this.service.allActivity(),
        this.refreshPlan ? this.budgets.load(params.month) : this.plan(),
      ]);
      return { entries, plan };
    },
  });

  readonly readState = computed<'loading' | 'error' | null>(() => {
    if (this.activity.isLoading() && !this.activity.hasValue()) return 'loading';
    return this.activity.error() ? 'error' : null;
  });

  protected readonly hidden = computed(() => {
    if (!this.activity.hasValue()) return false;
    const { entries, plan } = this.activity.value();
    const visible = this.preferences.visible();
    return (
      entries.some((e) => !visible.includes(e.currency)) ||
      (!!plan && !visible.includes(plan.currency) && plannedSavings(plan, plan.currency) !== null)
    );
  });

  protected readonly report = computed(() => {
    if (!this.activity.hasValue()) return null;
    const { entries, plan } = this.activity.value();
    const currency = this.currency();
    const summary = savingsSummary(entries, this.month(), currency, this.destinations());
    const planned = plannedSavings(plan, currency);
    const { contributed } = summary.month;
    const difference =
      planned === null || contributed === null ? null : BigInt(contributed) - BigInt(planned);
    return { ...summary, planned, difference };
  });

  retryActivity() {
    this.activity.reload();
  }

  reload() {
    this.refreshPlan = true;
    this.activity.reload();
  }
}
