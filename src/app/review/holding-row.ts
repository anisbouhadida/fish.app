import { Component, input, output } from '@angular/core';
import { ReactiveFormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { HoldingRow, isCarried } from './holding-form';
import { assets, debts, categories } from './review-service';
import { formatAmount } from '../shared/money';

@Component({
  selector: 'app-holding-row',
  templateUrl: './holding-row.html',
  styleUrl: './holding-row.scss',
  imports: [ReactiveFormsModule, MatButtonModule],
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
}
