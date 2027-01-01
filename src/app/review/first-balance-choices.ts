import { Component, output } from '@angular/core';
import { assets, type Category } from '../shared/holding-category';
import { SilkState } from '../shared/silk-state';

@Component({
  selector: 'app-first-balance-choices',
  imports: [SilkState],
  styleUrl: './first-balance-choices.scss',
  template: `
    <app-silk-state>
      <strong>Choose an asset or debt below.</strong> Save its value to see your net worth.
    </app-silk-state>
    @for (group of groups; track group.heading) {
      <section>
        <h2>{{ group.heading }}</h2>
        <div class="choices" [class.assets]="group.assets">
          @for (type of group.types; track type) {
            <button type="button" [id]="'pick-' + type" (click)="choose.emit(type)">
              <span class="sr-status">Add </span>{{ labels[type] }}
              <span aria-hidden="true">+</span>
            </button>
          }
        </div>
      </section>
    }
  `,
})
export class FirstBalanceChoices {
  readonly choose = output<Category>();

  protected readonly labels = {
    ...assets,
    credit: 'Credit card balance',
    long_term_debt: 'Loan or mortgage',
    current_debt: 'Other short-term debt',
  } satisfies Record<Category, string>;

  protected readonly groups = [
    {
      heading: 'What you own',
      assets: true,
      types: ['bank', 'cash', 'investment', 'gold', 'property', 'other'],
    },
    {
      heading: 'What you owe',
      assets: false,
      types: ['credit', 'long_term_debt', 'current_debt'],
    },
  ] as const;
}
