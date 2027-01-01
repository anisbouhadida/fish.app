import { computed, inject, Service } from '@angular/core';
import type { User } from '@supabase/supabase-js';
import { Auth } from '../auth';
import type { TargetSplit } from '../../shared/budget-targets';
import type { Currency } from '../../shared/money';

export const portraits = ['Ink', 'Pearl', 'Initials'] as const;
export const currencyNames = { EUR: $localize`Euro`, DZD: $localize`Algerian dinar` } as const;
export const currencies = Object.keys(currencyNames) as Currency[];
export const themes = ['Light', 'Dark', 'System'] as const;

export interface Preferences {
  display_name: string;
  fish_portrait: (typeof portraits)[number];
  fish_theme: (typeof themes)[number];
  fish_language: 'en' | 'fr';
  fish_number_format: 'en-GB' | 'fr-FR';
  fish_main_currency: Currency;
  fish_budget_style: 'split' | 'percent' | 'amount';
  fish_budget_percent: TargetSplit;
  fish_budget_amounts: Partial<Record<Currency, TargetSplit>>;
  fish_currencies: Currency[];
}

function triple(value: unknown, percent = false): TargetSplit | undefined {
  if (
    !Array.isArray(value) ||
    value.length !== 3 ||
    !value.every((v) => Number.isSafeInteger(v) && v >= 0)
  )
    return;
  const sum = value[0] + value[1] + value[2];
  if (!Number.isSafeInteger(sum) || sum <= 0 || (percent && sum !== 100)) return;
  return [value[0], value[1], value[2]];
}
// Metadata is editable by the owner. Only use it for presentation and defaults.
export function preferences(user?: User): Preferences {
  const meta: Record<string, unknown> = user?.user_metadata ?? {};
  const name = [meta['display_name'], meta['full_name'], user?.email?.split('@')[0]].find(
    (value): value is string => typeof value === 'string' && !!value.trim(),
  );
  const main = meta['fish_main_currency'] === 'DZD' ? 'DZD' : 'EUR';
  const style = meta['fish_budget_style'];
  const raw = meta['fish_budget_amounts'];
  const amounts = typeof raw === 'object' && raw !== null ? (raw as Record<string, unknown>) : {};
  const shown = meta['fish_currencies'];
  return {
    display_name: name?.trim().slice(0, 50) || $localize`Account`,
    fish_portrait: portraits.find((p) => p === meta['fish_portrait']) ?? 'Ink',
    fish_theme: themes.find((t) => t === meta['fish_theme']) ?? 'Light',
    fish_language: meta['fish_language'] === 'fr' ? 'fr' : 'en',
    fish_number_format: meta['fish_number_format'] === 'fr-FR' ? 'fr-FR' : 'en-GB',
    fish_main_currency: main,
    fish_budget_style: style === 'amount' || style === 'percent' ? style : 'split',
    fish_budget_percent: triple(meta['fish_budget_percent'], true) ?? [50, 30, 20],
    fish_budget_amounts: { EUR: triple(amounts['EUR']), DZD: triple(amounts['DZD']) },
    fish_currencies: [
      main,
      ...currencies.filter((c) => c !== main && (!Array.isArray(shown) || shown.includes(c))),
    ],
  };
}

@Service()
export class AccountPreferences {
  private readonly auth = inject(Auth);
  readonly user = computed(() => this.auth.session()?.user);
  readonly values = computed(() => preferences(this.user()));
  readonly main = computed(() => this.values().fish_main_currency);
  readonly numberFormat = computed(() => this.values().fish_number_format);
  readonly visible = computed(() => this.values().fish_currencies);
  readonly name = computed(() => this.values().display_name);
  private readonly graphemes = new Intl.Segmenter(undefined, { granularity: 'grapheme' });
  readonly initials = computed(() =>
    this.name()
      .split(/\s+/)
      .slice(0, 2)
      .map((word) => this.graphemes.segment(word).containing(0)?.segment)
      .join('')
      .toUpperCase(),
  );

  save(changes: Partial<Preferences>) {
    return this.auth.updateProfile(changes);
  }
}
