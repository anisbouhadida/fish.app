import { BudgetStyle } from './budget-style';
import {
  Component,
  computed,
  DestroyRef,
  effect,
  inject,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Language } from '../../language';
import { AccountIcon } from './account-icon';
import type { Edit } from './account-editor';
import {
  AccountPreferences,
  currencies,
  currencyNames,
  themes,
  type Preferences,
} from './account-preferences';

@Component({
  selector: 'app-settings',
  imports: [BudgetStyle, AccountIcon, ReactiveFormsModule],
  templateUrl: './settings.html',
  styleUrl: './settings.scss',
})
export class Settings {
  readonly targets = viewChild.required(BudgetStyle);
  private readonly destroy = inject(DestroyRef);
  private readonly appLanguage = inject(Language);
  private readonly pending = signal<Partial<Preferences> | null>(null);
  protected readonly saving = computed(() => this.pending() !== null);
  readonly switchingLanguage = computed(() => !!this.pending()?.fish_language);
  protected readonly error = signal(false);
  readonly status = output<string>();
  readonly edit = output<Edit>();
  protected readonly account = inject(AccountPreferences);
  protected readonly currencies = currencies;
  protected readonly currencyNames = currencyNames;
  protected readonly themes = themes;
  protected readonly themeNames = {
    Light: $localize`Light`,
    Dark: $localize`Dark`,
    System: $localize`System`,
  };
  protected readonly main = new FormControl(this.account.main(), { nonNullable: true });
  protected readonly language = new FormControl(this.account.values().fish_language, {
    nonNullable: true,
  });
  protected readonly format = new FormControl(this.account.values().fish_number_format, {
    nonNullable: true,
  });

  constructor() {
    this.main.valueChanges.pipe(takeUntilDestroyed()).subscribe((currency) => {
      this.main.setValue(this.account.main(), { emitEvent: false });
      if (currency !== this.account.main() && this.targets().canLeave()) this.open(currency);
    });
    this.language.valueChanges.pipe(takeUntilDestroyed()).subscribe((fish_language) => {
      if (this.targets().hasPendingEdits()) {
        this.restore();
        this.status.emit($localize`Save or cancel your budget changes before switching languages.`);
        return;
      }
      void this.save({ fish_language });
    });
    this.format.valueChanges
      .pipe(takeUntilDestroyed())
      .subscribe((fish_number_format) => this.save({ fish_number_format }));
    effect(() => this.restore());
  }

  protected open(edit: Edit) {
    this.error.set(false);
    this.edit.emit(edit);
  }

  private restore() {
    const prefs = this.account.values();
    this.main.setValue(prefs.fish_main_currency, { emitEvent: false });
    this.language.setValue(prefs.fish_language, { emitEvent: false });
    this.format.setValue(prefs.fish_number_format, { emitEvent: false });
  }

  protected async save(changes: Partial<Preferences>) {
    if (this.saving()) return;
    this.pending.set(changes);
    this.error.set(false);
    this.status.emit($localize`Saving…`);
    const controls = [this.main, this.language, this.format];
    for (const control of controls) control.disable({ emitEvent: false });
    try {
      await this.account.save(changes);
    } catch {
      if (this.destroy.destroyed) return;
      this.restore();
      this.status.emit('');
      this.error.set(true);
      return;
    } finally {
      for (const control of controls) control.enable({ emitEvent: false });
      this.pending.set(null);
    }
    if (this.destroy.destroyed) return;
    // Clear the leave guard before the intentional reload fires beforeunload.
    if (changes.fish_language) this.appLanguage.apply(changes.fish_language);
    this.status.emit($localize`Preference saved.`);
  }
}
