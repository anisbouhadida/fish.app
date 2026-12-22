import {
  afterNextRender,
  Component,
  ElementRef,
  inject,
  Injector,
  input,
  output,
  viewChild,
} from '@angular/core';
import { ReactiveFormsModule } from '@angular/forms';
import { DatePipe, NgTemplateOutlet } from '@angular/common';
import { MatButtonModule } from '@angular/material/button';
import { HoldingRow, isCarried } from './holding-form';
import { assets, debts, categories } from '../shared/holding-category';
import { formatAmount } from '../shared/money';
import { BalanceHistory } from './balance-history';

@Component({
  selector: 'app-holding-row',
  templateUrl: './holding-row.html',
  styleUrl: './holding-row.scss',
  imports: [DatePipe, ReactiveFormsModule, MatButtonModule, BalanceHistory, NgTemplateOutlet],
})
export class HoldingRowComponent {
  readonly row = input.required<HoldingRow>();
  readonly debt = input.required<boolean>();
  readonly date = input.required<string>();
  readonly index = input.required<number>();
  readonly ambiguous = input(false);
  readonly reference = input<string>();
  readonly remove = output<void>();
  readonly edited = output<void>();
  readonly summaryRequested = output<void>();
  readonly closureConflict = input('');
  readonly closureChanged = output<void>();
  protected readonly assetOptions = Object.entries(assets);
  protected readonly debtOptions = Object.entries(debts);
  protected readonly categories = categories;
  protected readonly format = formatAmount;
  protected readonly carried = isCarried;
  private readonly injector = inject(Injector);
  private readonly details = viewChild<ElementRef<HTMLDetailsElement>>('details');
  private readonly amountField = viewChild<ElementRef<HTMLInputElement>>('amountField');
  private wasPristine = false;
  private readonly nextField = viewChild<ElementRef<HTMLInputElement>>('nextField');

  protected confirmAmount() {
    this.row().form.controls.valuationDate.markAsDirty();
    this.edited.emit();
    afterNextRender(() => this.amountField()?.nativeElement.focus(), { injector: this.injector });
  }

  private focusField() {
    afterNextRender(() => this.nextField()?.nativeElement.focus(), { injector: this.injector });
  }

  protected toggleClosure() {
    const form = this.row().form;
    const controls = form.controls;
    if (controls.closing.value) {
      controls.finalAmount.reset();
      controls.closedOn.reset();
      if (this.wasPristine) form.markAsPristine();
    } else {
      this.wasPristine = form.pristine;
      const details = this.details()?.nativeElement;
      if (details) details.open = true;
    }
    controls.closing.setValue(!controls.closing.value);
    this.closureChanged.emit();
    this.edited.emit();
    if (controls.closing.value) this.focusField();
  }
}
