import { Component, input } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { RouterLink } from '@angular/router';
import { PageHeading } from '../shared/page-heading';
import { MonthPicker } from './month-picker';

@Component({
  selector: 'app-monthly-header',
  imports: [MonthPicker, PageHeading, MatButtonModule, RouterLink],
  styleUrl: './monthly-header.scss',
  template: `
    @if (view() === 'actuals') {
      <nav class="view-links page-title" aria-label="Budget navigation">
        <a matButton routerLink="/budget" [queryParams]="{ month: month() }">
          <span aria-hidden="true">←</span> Back to plan
        </a>
      </nav>
    }
    <header [class.budgetHeader]="page() === 'Budget'">
      <h1 appPageHeading>{{ page() === 'Budget' ? 'Monthly budget' : 'Savings' }}</h1>
      @if (page() === 'Savings') {
        <ng-content />
      } @else {
        <app-month-picker [disabled]="saving()" [selected]="month()" label="Budget month" />
      }
    </header>
    @if (page() === 'Savings') {
      <nav class="views" [class.activity]="!view()" [attr.aria-label]="page() + ' view'">
        @for (link of views; track link.view) {
          <a
            matButton
            routerLink="/savings"
            [queryParams]="{ month: month(), view: link.view }"
            queryParamsHandling="merge"
            [attr.aria-current]="view() === link.view ? 'page' : null"
            >{{ link.label }}</a
          >
        }
      </nav>
    }
  `,
})
export class MonthlyHeader {
  readonly page = input.required<'Budget' | 'Savings'>();
  readonly view = input.required<'actuals' | 'emergency' | null>();
  readonly month = input.required<string>();
  readonly saving = input(false);
  protected readonly views = [
    { label: 'Activity', view: null },
    { label: 'Emergency fund', view: 'emergency' },
  ];
}
