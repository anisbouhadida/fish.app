import { AccountHeading } from '../auth/account/account-heading';
import { Component, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MonthlyHeader } from '../budget/monthly-header';
import { DataHeading } from './data-heading';
import type { LoadingPage } from './loading-page';

@Component({
  selector: 'app-loading-heading',
  imports: [AccountHeading, DataHeading, MonthlyHeader, MatButtonModule, RouterLink],
  styleUrl: './loading-heading.scss',
  template: `
    @let target = page();
    @if (target.kind === 'profile' || target.kind === 'settings') {
      <app-account-heading [view]="target.kind" />
    } @else if (
      target.kind === 'plan' ||
      target.kind === 'actuals' ||
      target.kind === 'savings' ||
      target.kind === 'emergency'
    ) {
      <app-monthly-header
        [page]="target.kind === 'savings' || target.kind === 'emergency' ? 'Savings' : 'Budget'"
        [month]="target.month"
        [view]="target.kind === 'actuals' || target.kind === 'emergency' ? target.kind : null"
      >
        @if (target.kind === 'savings' || target.kind === 'emergency') {
          <div class="saveunits" role="group" i18n-aria-label aria-label="Savings currency">
            @for (choice of target.choices; track choice) {
              <button
                type="button"
                [attr.aria-pressed]="choice === target.currency"
                routerLink="/savings"
                [queryParams]="{
                  currency: choice,
                  month: target.month,
                  view: target.kind === 'emergency' ? 'emergency' : null,
                }"
              >
                {{ choice }}
              </button>
            }
          </div>
        }
      </app-monthly-header>
    } @else {
      @if (target.kind === 'balances' || target.kind === 'history') {
        <nav class="view-links" i18n-aria-label aria-label="Net worth navigation">
          <a matButton routerLink="/review" [queryParams]="{ currency: target.currency }"
            ><span aria-hidden="true">←</span> <ng-container i18n>Net worth</ng-container></a
          >
        </nav>
      }
      <app-data-heading
        class="page-title"
        [class.compact]="
          target.kind === 'balances' || target.kind === 'history' || target.kind === 'receipt'
        "
        [heading]="target.title"
      >
        @if (target.kind === 'receipt') {
          <a
            i18n
            matButton="outlined"
            routerLink="/review"
            [queryParams]="{ view: 'history', currency: target.currency }"
            >Back to history</a
          >
        } @else {
          <div class="currency" role="group" i18n-aria-label aria-label="Currency">
            @for (choice of target.choices; track choice) {
              <a
                [routerLink]="target.kind === 'overview' ? '/' : '/review'"
                [queryParams]="
                  target.kind === 'overview'
                    ? { month: target.month, currency: choice }
                    : { currency: choice, view: target.kind === 'worth' ? null : target.kind }
                "
                [attr.aria-current]="target.currency === choice ? 'true' : null"
                >{{ choice }}</a
              >
            }
          </div>
        }
      </app-data-heading>
    }
  `,
})
export class LoadingHeading {
  readonly page = input.required<LoadingPage>();
}
