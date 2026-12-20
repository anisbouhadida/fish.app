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
import { MatButtonModule } from '@angular/material/button';
import { HoldingRow, isCarried } from './holding-form';
import { assets, debts, categories } from '../shared/holding-category';
import { formatAmount } from '../shared/money';
import { BalanceHistory } from './balance-history';

@Component({
  selector: 'app-holding-row',
  templateUrl: './holding-row.html',
  styleUrl: './holding-row.scss',
  imports: [ReactiveFormsModule, MatButtonModule, BalanceHistory],
})
export class HoldingRowComponent {
  readonly row = input.required<HoldingRow>();
  readonly debt = input.required<boolean>();
  readonly date = input.required<string>();
  readonly index = input.required<number>();
  readonly remove = output<void>();
  protected readonly assetOptions = Object.entries(assets);
  protected readonly debtOptions = Object.entries(debts);
  protected readonly categories = categories;
  protected readonly format = formatAmount;
  protected readonly carried = isCarried;
  private readonly injector = inject(Injector);
  private readonly nextField = viewChild<ElementRef<HTMLInputElement>>('nextField');

  protected confirmAmount() {
    this.row().form.controls.valuationDate.markAsDirty();
    this.focusField();
  }

  private focusField() {
    afterNextRender(() => this.nextField()?.nativeElement.focus(), { injector: this.injector });
  }

  protected toggleClosure() {
    const controls = this.row().form.controls;
    if (controls.closing.value) {
      controls.finalAmount.reset();
      controls.closedOn.reset();
    }
    controls.closing.setValue(!controls.closing.value);
    if (controls.closing.value) this.focusField();
  }
}
