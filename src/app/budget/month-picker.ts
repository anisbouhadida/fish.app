import { Component, computed, input, signal, inject } from '@angular/core';
import { DatePipe } from '@angular/common';
import { Router } from '@angular/router';
import { currentMonth, previousMonth, validMonth } from './budget-model';

@Component({
  selector: 'app-month-picker',
  templateUrl: './month-picker.html',
  imports: [DatePipe],
  styles: [
    `
      :host {
        display: block;
        min-width: 0;
      }
      .monthBar {
        border: 1px solid #70707e;
      }
      .monthBar button {
        background: transparent;
        color: #464752;
        border: 0;
      }
      .monthBar button[aria-pressed='true'] {
        background: #dcddf3;
        color: #16181a;
        box-shadow: inset 0 -3px #16181a;
      }
      .monthBar button[aria-pressed='false']:hover {
        background: #ededf9;
      }
      .axis {
        display: flex;
        justify-content: space-between;
        align-items: center;
        gap: 8px;
      }
      h3 {
        margin: 0;
      }
      @media (max-width: 760px) {
        :host {
          width: 100%;
        }
      }
    `,
  ],
})
export class MonthPicker {
  protected readonly text = {
    thisMonth: $localize`This month, `,
    chooseAnotherMonth: $localize`, choose another month`,
    chooseAnotherMonthLabel: $localize`Choose another month`,
  };

  readonly selected = input.required<string>();
  readonly disabled = input(false);
  readonly label = input.required<string>();
  private readonly router = inject(Router);
  protected readonly todayMonth = currentMonth();
  protected readonly recent = [
    this.todayMonth,
    previousMonth(this.todayMonth),
    previousMonth(previousMonth(this.todayMonth)),
  ];
  protected readonly custom = computed(() => !this.recent.includes(this.selected()));
  protected readonly year = signal(Number(this.todayMonth.slice(0, 4)));
  protected readonly months = computed(() =>
    Array.from(
      { length: 12 },
      (_, i) => this.year().toString().padStart(4, '0') + '-' + String(i + 1).padStart(2, '0'),
    ),
  );

  protected openPicker(picker: HTMLDialogElement) {
    this.year.set(Number(this.selected().slice(0, 4)));
    picker.showModal();
    requestAnimationFrame(() =>
      picker.querySelector<HTMLButtonElement>('[aria-pressed=true]')?.focus(),
    );
  }
  protected selectMonth(value: string) {
    if (validMonth(value))
      void this.router.navigate([], {
        queryParams: { month: value },
        queryParamsHandling: 'merge',
      });
  }
}
