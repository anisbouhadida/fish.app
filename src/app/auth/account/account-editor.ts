import {
  afterNextRender,
  Component,
  computed,
  DestroyRef,
  ElementRef,
  inject,
  input,
  linkedSignal,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { isAuthError } from '@supabase/supabase-js';
import type { Currency } from '../../shared/money';
import { Auth } from '../auth';
import { AccountIcon } from './account-icon';
import { AccountPreferences, currencies, currencyNames, portraits } from './account-preferences';
import { Portrait } from './portrait';

export type Edit = 'name' | 'portrait' | 'password' | 'currencies' | Currency;
const titles = {
  name: $localize`Edit name`,
  portrait: $localize`Choose a portrait`,
  password: $localize`Change password`,
  currencies: $localize`Currencies shown`,
  EUR: $localize`Use EUR for new budgets?`,
  DZD: $localize`Use DZD for new budgets?`,
};

@Component({
  selector: 'app-account-editor',
  imports: [AccountIcon, Portrait, ReactiveFormsModule, MatButtonModule],
  templateUrl: './account-editor.html',
  styleUrl: './account-editor.scss',
})
export class AccountEditor {
  readonly edit = input.required<Edit>();
  readonly done = output<string>();
  private readonly auth = inject(Auth);
  private readonly destroy = inject(DestroyRef);
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');
  protected readonly account = inject(AccountPreferences);
  protected readonly title = computed(() => titles[this.edit()]);
  protected readonly portraits = portraits;
  protected readonly portraitNames = {
    Ink: $localize`Ink`,
    Pearl: $localize`Pearl`,
    Initials: $localize`Initials`,
  };
  protected readonly currencies = currencies;
  protected readonly currencyNames = currencyNames;
  protected readonly saving = signal(false);
  protected readonly error = signal('');
  protected readonly invalidField = signal<string | undefined>(undefined);
  protected readonly portrait = linkedSignal(() => this.account.values().fish_portrait);
  protected readonly name = new FormControl(this.account.name(), { nonNullable: true });
  protected readonly password = new FormGroup({
    current: new FormControl('', { nonNullable: true }),
    next: new FormControl('', { nonNullable: true }),
    confirm: new FormControl('', { nonNullable: true }),
  });
  protected readonly visible = new FormGroup({
    EUR: new FormControl(this.account.visible().includes('EUR'), { nonNullable: true }),
    DZD: new FormControl(this.account.visible().includes('DZD'), { nonNullable: true }),
  });

  constructor() {
    this.visible.controls[this.account.main()].disable();
    afterNextRender(() => {
      const modal = this.dialog().nativeElement;
      modal.showModal();
      this.destroy.onDestroy(() => modal.close());
    });
  }

  protected close() {
    if (!this.saving()) this.finish('');
  }

  private finish(message: string) {
    this.password.reset();
    this.dialog().nativeElement.close();
    this.done.emit(message);
  }

  private reject(message: string, field?: string) {
    this.invalidField.set(field);
    this.error.set(message);
    if (field)
      this.dialog()
        .nativeElement.querySelector<HTMLInputElement>('#' + field)
        ?.focus();
  }

  protected async submit() {
    if (this.saving()) return;
    this.invalidField.set(undefined);
    this.error.set('');
    const edit = this.edit();
    const name = this.name.value.trim();
    const { current, next, confirm } = this.password.getRawValue();
    if (edit === 'name' && !name)
      return this.reject($localize`Enter a display name.`, 'display-name');
    if (edit === 'password') {
      if (!current) return this.reject($localize`Enter your current password.`, 'current');
      if (next.length < 12)
        return this.reject($localize`Use at least 12 characters for the new password.`, 'next');
      if (next === current) return this.reject($localize`Choose a different password.`, 'next');
      if (next !== confirm)
        return this.reject($localize`The new passwords don’t match.`, 'confirm');
    }
    this.saving.set(true);
    try {
      let message: string;
      switch (edit) {
        case 'name':
          await this.account.save({ display_name: name });
          message = $localize`Name updated.`;
          break;
        case 'portrait':
          await this.account.save({ fish_portrait: this.portrait() });
          message = $localize`Portrait updated.`;
          break;
        case 'password':
          await this.auth.changePassword(current, next);
          message = $localize`Password changed.`;
          break;
        case 'currencies':
          await this.account.save({
            fish_currencies: currencies.filter(
              (c) => this.visible.controls[c].value || c === this.account.main(),
            ),
          });
          message = $localize`Currencies updated.`;
          break;
        default:
          await this.account.save({
            fish_main_currency: edit,
            fish_currencies: [...new Set([...this.account.visible(), edit])],
          });
          message = $localize`Main currency updated.`;
      }
      if (!this.destroy.destroyed) this.finish(message);
    } catch (error) {
      if (this.destroy.destroyed) return;
      const code = isAuthError(error) ? error.code : null;
      if (code === 'invalid_credentials' || code === 'current_password_invalid') {
        this.password.controls.current.reset();
        this.reject($localize`Check your current password and try again.`, 'current');
      } else if (code === 'weak_password' || code === 'same_password') {
        this.reject($localize`Choose a stronger password that you haven’t used before.`, 'next');
      } else if (code === 'reauthentication_needed') {
        this.reject($localize`Sign in again before changing your password.`);
      } else {
        this.reject($localize`Couldn’t save changes. Please try again.`);
      }
    } finally {
      this.saving.set(false);
    }
  }
}
