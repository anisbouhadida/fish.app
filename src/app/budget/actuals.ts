import { CategoryPages, CategoryPageControls } from './category-pages';
import { DatePipe } from '@angular/common';
import {
  afterNextRender,
  Component,
  Injector,
  computed,
  DestroyRef,
  ElementRef,
  inject,
  input,
  OnInit,
  signal,
} from '@angular/core';
import { FormArray, FormControl, ReactiveFormsModule } from '@angular/forms';
import { toSignal } from '@angular/core/rxjs-interop';
import { MatButtonModule } from '@angular/material/button';
import { RouterLink } from '@angular/router';
import { SaveFeedback } from './save-feedback';
import { compareBudget, varianceLabel } from '../shared/budget-comparison';
import { injectMoney } from '../shared/money-display';
import { formatAmount, parseAmount } from '../shared/money';
import { FinanceChart } from '../shared/finance-chart';
import { SilkState } from '../shared/silk-state';
import { MonthlyPlan, spendingLines } from './budget-model';
import { BudgetConflict, BudgetService } from './budget-service';

@Component({
  selector: 'app-actuals',
  imports: [
    CategoryPageControls,
    DatePipe,
    SaveFeedback,
    ReactiveFormsModule,
    MatButtonModule,
    FinanceChart,
    SilkState,
    RouterLink,
  ],
  templateUrl: './actuals.html',
  styleUrl: './actuals.scss',
})
export class Actuals implements OnInit {
  protected readonly text = {
    spendingOnThisPage: $localize`Spending on this page`,
    spendingComparison: $localize`Spending comparison`,
    saving: $localize`Saving…`,
    saveActuals: $localize`Save actuals`,
  };

  readonly plan = input.required<MonthlyPlan>();
  protected readonly lines = computed(() => spendingLines(this.plan().lines));
  protected readonly categories = new CategoryPages(() =>
    this.lines().map((line) => line.category),
  );
  protected readonly chartRows = computed(() => {
    const rows = this.result().comparison?.rows ?? this.lines();
    return this.categories.indices().map((index) => rows[index]);
  });
  private readonly injector = inject(Injector);
  private readonly service = inject(BudgetService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private version = 0;
  readonly saving = signal(false);
  protected readonly saved = signal(false);
  protected readonly error = signal('');
  protected readonly fields = new FormArray<FormControl<string>>([]);
  private readonly changes = toSignal(this.fields.valueChanges);
  protected readonly variance = varianceLabel;
  protected readonly money = injectMoney();
  protected readonly result = computed(() => {
    this.changes();
    let index = 0;
    try {
      const lines = this.lines().map((line, i) => {
        index = i;
        return {
          ...line,
          actual: parseAmount(this.fields.at(i).value),
        };
      });
      index = -1;
      return { comparison: compareBudget(lines), message: '', index };
    } catch {
      const message =
        index === -1
          ? $localize`The reported total exceeds the supported amount.`
          : $localize`Check the amount for ${this.lines()[index].category}:category:. Enter zero or a positive amount with up to two decimal places.`;
      return { comparison: null, message, index };
    }
  });

  ngOnInit() {
    this.version = this.plan().version;
    this.fields.push(
      this.lines().map(
        (line) =>
          new FormControl(line.actual === null ? '' : formatAmount(line.actual), {
            nonNullable: true,
          }),
      ),
    );
  }

  dirty() {
    return this.fields.dirty;
  }

  protected async submit() {
    if (this.saving()) return;
    this.error.set('');
    this.saved.set(false);
    const { comparison, index } = this.result();
    if (!comparison) {
      const invalid = Math.max(0, index);
      this.categories.reveal(invalid);
      afterNextRender(
        () => {
          this.host.nativeElement.querySelector<HTMLInputElement>('#actual-' + invalid)?.focus();
        },
        { injector: this.injector },
      );
      return;
    }
    const changes = comparison.rows.flatMap((row, i) =>
      this.fields.at(i).dirty ? [{ id: row.id, actual: row.actual }] : [],
    );
    if (!changes.length) return;
    this.saving.set(true);
    try {
      const version = await this.service.report(this.plan().month, this.version, changes);
      if (this.destroyRef.destroyed) return;
      this.version = version;
      this.fields.markAsPristine();
      this.saved.set(true);
    } catch (error) {
      this.error.set(
        error instanceof BudgetConflict
          ? $localize`This month has changed. Copy your edits and reopen the month before saving again.`
          : $localize`Could not save actuals. Your edits are here. Try again.`,
      );
    } finally {
      this.saving.set(false);
    }
  }

  protected actualForLabel(category: string, currency: string) {
    return $localize`Actual for ${category}:category: in ${currency}:currency:`;
  }
}
