import { AccountPreferences } from '../auth/account/account-preferences';
import { currencyChoices } from '../shared/money';
import {
  afterNextRender,
  Component,
  computed,
  ElementRef,
  inject,
  Injector,
  input,
  output,
} from '@angular/core';
import { ReactiveFormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { NgTemplateOutlet } from '@angular/common';
import { assets, debts } from '../shared/holding-category';
import { bankAccountTypes, investmentHoldingTypes } from '../shared/holding-details';
import { HoldingRow } from './holding-form';

@Component({
  selector: 'app-new-holding',
  imports: [ReactiveFormsModule, MatButtonModule, NgTemplateOutlet],
  host: { '(keydown.enter)': 'submitFromKeyboard($event)' },
  templateUrl: './new-holding.html',
  styleUrl: './new-holding.scss',
})
export class NewHolding {
  protected readonly text = {
    newLiability: $localize`New liability`,
    newAsset: $localize`New asset`,
    accountName: $localize`Account name`,
    businessName: $localize`Business name`,
    name: $localize`Name`,
    amountOwed: $localize`Amount owed`,
    totalValue: $localize`Total value`,
    valueOfYourStake: $localize`Value of your stake`,
    balance: $localize`Balance`,
    saving: $localize`Saving…`,
    saveLiability: $localize`Save liability`,
    saveAsset: $localize`Save asset`,
  };

  readonly groupId = input<string>();
  readonly groupSubmitted = input(false);
  readonly row = input.required<HoldingRow>();
  private readonly preferences = inject(AccountPreferences);
  protected readonly currencies = computed(() =>
    currencyChoices(this.preferences.visible(), this.row().form.controls.currency.value),
  );
  readonly debt = input.required<boolean>();
  readonly date = input.required<string>();
  readonly saving = input(false);
  readonly retrying = input(false);
  readonly cancelPending = input(false);
  readonly saveError = input('');
  readonly cancel = output<void>();
  readonly save = output<void>();
  readonly savingsDestination = input(false);
  protected readonly assets = computed(() =>
    Object.entries(assets).filter(
      ([type]) =>
        !this.savingsDestination() || ['bank', 'investment', 'cash', 'gold'].includes(type),
    ),
  );
  protected readonly debts = Object.entries(debts);
  protected readonly bankTypes = Object.entries(bankAccountTypes);
  protected readonly investmentTypes = Object.entries(investmentHoldingTypes);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly injector = inject(Injector);

  protected selectBankType(event: Event) {
    if ((event.target as HTMLSelectElement).value !== 'investment_account') return;
    const form = this.row().form;
    form.patchValue({ category: 'investment', investmentHoldingType: 'account', accountType: '' });
    form.controls.accountType.markAsUntouched();
    afterNextRender(
      () =>
        this.host.nativeElement
          .querySelector<HTMLSelectElement>('select[name=investmentHoldingType]')
          ?.focus(),
      { injector: this.injector },
    );
  }

  protected submitFromKeyboard(event: Event) {
    if (event.target instanceof HTMLInputElement) {
      event.preventDefault();
      if (!this.groupId() && !this.saving() && !this.cancelPending()) this.save.emit();
    }
  }

  protected errorMessage(field: string): string | undefined {
    return this.row().form.errors?.['fields']?.[field];
  }

  protected invalid(field: string) {
    const form = this.row().form;
    return !!this.errorMessage(field) && (this.groupSubmitted() || !!form.get(field)?.touched);
  }
}
