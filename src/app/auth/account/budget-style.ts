import { Component, computed, inject, effect, signal } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { toSignal, takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { AccountPreferences } from './account-preferences';
import { parseAmount, formatAmount } from '../../shared/money';
import { injectMoney } from '../../shared/money-display';
import type { TargetSplit } from '../../shared/budget-targets';

type Mode = 'percent' | 'amount';
const labels = ['Needs', 'Wants', 'Savings'] as const;
function fields() {
  return new FormGroup({
    Needs: new FormControl('', { nonNullable: true }),
    Wants: new FormControl('', { nonNullable: true }),
    Savings: new FormControl('', { nonNullable: true }),
  });
}
@Component({
  selector: 'app-budget-style',
  imports: [ReactiveFormsModule, MatButtonModule],
  templateUrl: './budget-style.html',
  styleUrl: './budget-style.scss',
})
export class BudgetStyle {
  protected readonly text = {
    percent: $localize`percent`,
    targetsSaved: $localize`Targets saved.`,
    unsavedChanges: $localize`Unsaved changes`,
  };

  protected readonly account = inject(AccountPreferences);
  protected readonly money = injectMoney();
  protected readonly labels = labels;
  protected readonly names = {
    Needs: $localize`Needs`,
    Wants: $localize`Wants`,
    Savings: $localize`Savings`,
  };
  protected readonly busy = signal(false);
  protected readonly error = signal('');
  protected readonly saved = signal(false);
  protected readonly style = signal<'split' | Mode>(this.account.values().fish_budget_style);
  protected readonly percents = fields();
  protected readonly amounts = fields();
  protected readonly current = computed(() =>
    this.style() === 'amount' ? this.amounts : this.percents,
  );
  private readonly percentValues = toSignal(this.percents.valueChanges);
  private readonly amountValues = toSignal(this.amounts.valueChanges);
  protected readonly isAmount = computed(() => this.style() === 'amount');
  protected readonly totals = computed(() => {
    this.percentValues();
    this.amountValues();
    const fixed = this.isAmount();
    const values = this.current().getRawValue();
    const numbers = labels.map((key) => {
      const v = values[key].trim();
      if (!v) return null;
      if (!fixed) return /^\d{1,3}$/.test(v) && Number(v) <= 100 ? Number(v) : -1;
      try {
        return parseAmount(v);
      } catch {
        return -1;
      }
    });
    const total = numbers.reduce<number>((sum, n) => sum + Math.max(0, n ?? 0), 0);
    const invalid = numbers.indexOf(-1);
    const missing = numbers.indexOf(null);
    const problem =
      invalid >= 0
        ? fixed
          ? $localize`Use positive amounts or zero, with up to two decimal places.`
          : $localize`Use whole percentages from 0 to 100.`
        : !Number.isSafeInteger(total)
          ? $localize`The total is too large.`
          : missing >= 0
            ? $localize`Enter all three targets. Zero is allowed.`
            : fixed
              ? total === 0
                ? $localize`Enter at least one amount above zero.`
                : ''
              : total === 100
                ? ''
                : total < 100
                  ? $localize`${100 - total}:percent:% left to assign.`
                  : $localize`${total - 100}:percent:% over 100%.`;
    const widths = numbers.map(
      (n) => (Math.max(0, n ?? 0) * 100) / (fixed ? Math.max(1, total) : Math.max(100, total)),
    );
    return {
      numbers,
      invalid,
      missing,
      total,
      widths,
      problem,
      description: fixed
        ? Number.isSafeInteger(total)
          ? this.money(total, this.account.main())
          : '—'
        : total + '%',
    };
  });
  protected readonly pending = computed(() => {
    const p = this.account.values();
    const mode = this.style();
    if (mode === 'split') return false;
    const baseline =
      mode === 'amount' ? p.fish_budget_amounts[this.account.main()] : p.fish_budget_percent;
    return (
      mode !== p.fish_budget_style ||
      !baseline ||
      this.totals().numbers.some((n, i) => n !== baseline[i])
    );
  });
  hasPendingEdits() {
    return this.busy() || this.pending();
  }
  canLeave() {
    return (
      !this.busy() &&
      (!this.pending() || window.confirm($localize`Discard your unsaved budget targets?`))
    );
  }
  constructor() {
    this.restore();
    this.percents.valueChanges.pipe(takeUntilDestroyed()).subscribe(() => this.saved.set(false));
    this.amounts.valueChanges.pipe(takeUntilDestroyed()).subscribe(() => this.saved.set(false));
    let currency = this.account.main();
    effect(() => {
      const next = this.account.main();
      if (currency !== next) {
        currency = next;
        this.restore();
      }
    });
  }
  protected restore() {
    const p = this.account.values();
    this.style.set(p.fish_budget_style);
    labels.forEach((key, i) => {
      this.percents.controls[key].setValue(String(p.fish_budget_percent[i]));
      const amount = p.fish_budget_amounts[this.account.main()]?.[i];
      this.amounts.controls[key].setValue(amount === undefined ? '' : formatAmount(amount));
    });
    this.error.set('');
    this.saved.set(false);
  }
  protected mode(next: Mode) {
    this.style.set(next);
    this.error.set('');
    this.saved.set(false);
  }
  protected async chooseDefault() {
    if (this.style() === 'split' || !this.canLeave()) return;
    this.busy.set(true);
    try {
      await this.account.save({ fish_budget_style: 'split' });
      this.restore();
    } catch {
      this.error.set($localize`Couldn’t save. Please try again.`);
    } finally {
      this.busy.set(false);
    }
  }
  protected async apply() {
    const mode = this.style(),
      t = this.totals();
    if (this.busy() || mode === 'split' || t.problem || !this.pending()) return;
    const triple = t.numbers as TargetSplit;
    const p = this.account.values();
    this.busy.set(true);
    this.error.set('');
    try {
      await this.account.save(
        mode === 'amount'
          ? {
              fish_budget_style: mode,
              fish_budget_amounts: { ...p.fish_budget_amounts, [this.account.main()]: triple },
            }
          : { fish_budget_style: mode, fish_budget_percent: triple },
      );
      this.saved.set(true);
    } catch {
      this.error.set($localize`Couldn’t save. Please try again.`);
    } finally {
      this.busy.set(false);
    }
  }

  protected targetLabel(name: string, unit: string) {
    return $localize`${name}:name: in ${unit}:unit:`;
  }
}
