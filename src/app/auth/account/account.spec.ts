import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { RouterTestingHarness } from '@angular/router/testing';
import { provideRouter, Router } from '@angular/router';
import { routes } from '../../app.routes';
import { Language } from '../../language';
import { Auth } from '../auth';
import { AccountPreferences, type Preferences } from './account-preferences';
import { currencyChoices, displayMoney } from '../../shared/money';

describe('Account', () => {
  const owner = {
    id: 'owner',
    email: 'sample@example.test',
    email_confirmed_at: '2026-02-02T12:00:00Z',
    created_at: '2026-02-02T12:00:00Z',
    user_metadata: { display_name: 'Sam Waters' } as Record<string, unknown>,
  };
  const session = signal<{ user: typeof owner } | null>(null);
  const updateProfile = vi.fn(async (changes: Partial<Preferences>) => {
    const user = session()!.user;
    session.set({ user: { ...user, user_metadata: { ...user.user_metadata, ...changes } } });
  });
  beforeEach(() => {
    session.set({ user: owner });
    updateProfile.mockClear();
    TestBed.configureTestingModule({
      providers: [
        provideRouter(routes),
        {
          provide: Auth,
          useValue: { ready: Promise.resolve(), session, updateProfile, configured: true },
        },
      ],
    });
  });

  it.each(['/profile', '/settings'])('requires a session to visit %s', async (path) => {
    session.set(null);
    await RouterTestingHarness.create(path);
    expect(TestBed.inject(Router).url).toBe('/sign-in');
  });

  it('opens the account disclosure and returns keyboard focus to its trigger', async () => {
    const harness = await RouterTestingHarness.create('/profile');
    const shell = harness.routeNativeElement!;
    const trigger = shell.querySelector<HTMLButtonElement>('.trigger')!;
    trigger.click();
    await harness.fixture.whenStable();
    expect(trigger.getAttribute('aria-expanded')).toBe('true');
    const settings = shell.querySelector<HTMLAnchorElement>('#account-links a[href="/settings"]')!;
    settings.focus();
    settings.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    await harness.fixture.whenStable();
    expect(document.activeElement).toBe(trigger);
    expect(trigger.getAttribute('aria-expanded')).toBe('false');
    expect(shell.querySelector('app-profile')?.textContent).toContain('Sam Waters');
    expect(shell.querySelector('app-profile')?.textContent).toContain('Verified');
    expect(shell.querySelector('main')?.textContent).not.toMatch(/currenc/i);
  });

  it('defaults to English and applies French after saving without changing the theme', async () => {
    const reload = vi.spyOn(TestBed.inject(Language), 'apply').mockImplementation(() => {});
    const harness = await RouterTestingHarness.create('/settings');
    const shell = harness.routeNativeElement!;
    const scheme = document.documentElement.style.colorScheme;
    shell
      .querySelectorAll<HTMLButtonElement>('[aria-labelledby=theme] button[aria-pressed]')[1]
      .click();
    await harness.fixture.whenStable();
    const select = shell.querySelector<HTMLSelectElement>('#language')!;
    expect(select.value).toBe('en');
    select.value = 'fr';
    select.dispatchEvent(new Event('change'));
    await harness.fixture.whenStable();
    expect(updateProfile).toHaveBeenCalledWith({ fish_theme: 'Dark' });
    expect(updateProfile).toHaveBeenCalledWith({ fish_language: 'fr' });
    expect(select.value).toBe('fr');
    expect(
      shell.querySelector('[aria-labelledby=theme] [aria-pressed=true]')?.textContent,
    ).toContain('Dark');
    expect(document.documentElement.style.colorScheme).toBe(scheme);
    expect(reload).toHaveBeenLastCalledWith('fr');
    expect(updateProfile).not.toHaveBeenCalledWith(
      expect.objectContaining({ fish_number_format: expect.anything() }),
    );
  });

  it('keeps Settings open until a slow language save can reload the page', async () => {
    const apply = vi.spyOn(TestBed.inject(Language), 'apply').mockImplementation(() => {});
    const harness = await RouterTestingHarness.create('/settings');
    const router = TestBed.inject(Router);
    const shell = harness.routeNativeElement!;
    const language = shell.querySelector<HTMLSelectElement>('#language')!;
    let finish!: () => void;
    updateProfile.mockReturnValueOnce(new Promise<void>((resolve) => (finish = resolve)));
    language.value = 'fr';
    language.dispatchEvent(new Event('change'));
    await harness.fixture.whenStable();
    expect(await router.navigateByUrl('/profile')).toBe(false);
    expect(router.url).toBe('/settings');
    expect(shell.querySelector<HTMLElement>('app-budget-style')?.inert).toBe(true);
    const unload = new Event('beforeunload', { cancelable: true });
    window.dispatchEvent(unload);
    expect(unload.defaultPrevented).toBe(true);
    expect(apply).not.toHaveBeenCalledWith('fr');
    finish();
    await harness.fixture.whenStable();
    expect(apply).toHaveBeenLastCalledWith('fr');
    expect(await router.navigateByUrl('/profile')).toBe(true);
  });

  it('applies the language on sign-in without reloading on updates from another tab', async () => {
    const apply = vi.spyOn(TestBed.inject(Language), 'apply').mockImplementation(() => {});
    session.set({ user: { ...owner, user_metadata: { fish_language: 'fr' } } });
    const harness = await RouterTestingHarness.create('/profile');
    await harness.fixture.whenStable();
    expect(apply).toHaveBeenCalledWith('fr');
    session.set({ user: owner });
    await harness.fixture.whenStable();
    expect(apply).not.toHaveBeenCalledWith('en');
  });

  it('keeps English selected when saving French fails', async () => {
    const apply = vi.spyOn(TestBed.inject(Language), 'apply').mockImplementation(() => {});
    const harness = await RouterTestingHarness.create('/settings');
    const shell = harness.routeNativeElement!;
    const select = shell.querySelector<HTMLSelectElement>('#language')!;
    updateProfile.mockRejectedValueOnce(new Error('offline'));
    select.value = 'fr';
    select.dispatchEvent(new Event('change'));
    await harness.fixture.whenStable();
    expect(select.value).toBe('en');
    expect(select.disabled).toBe(false);
    expect(shell.querySelector('main [role=alert]')?.textContent).toContain('Couldn’t save');
    expect(apply).not.toHaveBeenCalledWith('fr');
    expect(await TestBed.inject(Router).navigateByUrl('/profile')).toBe(true);
  });

  it('keeps unsaved budget targets in place when a language switch would reload the page', async () => {
    const harness = await RouterTestingHarness.create('/settings');
    const shell = harness.routeNativeElement!;
    shell.querySelector<HTMLButtonElement>('.styleSwitch button:last-child')!.click();
    await harness.fixture.whenStable();
    const field = shell.querySelector<HTMLInputElement>('.targetsGrid input')!;
    field.value = '55';
    field.dispatchEvent(new Event('input'));
    const select = shell.querySelector<HTMLSelectElement>('#language')!;
    select.value = 'fr';
    select.dispatchEvent(new Event('change'));
    await harness.fixture.whenStable();
    expect(select.value).toBe('en');
    expect(field.value).toBe('55');
    expect(updateProfile).not.toHaveBeenCalled();
    expect(shell.textContent).toContain('before switching languages');
  });

  it('restores the confirmed preference and reports a failed save', async () => {
    updateProfile.mockRejectedValueOnce(new Error('offline'));
    const harness = await RouterTestingHarness.create('/settings');
    const shell = harness.routeNativeElement!;
    const select = shell.querySelector<HTMLSelectElement>('#number-format')!;
    select.value = 'fr-FR';
    select.dispatchEvent(new Event('change'));
    await harness.fixture.whenStable();
    expect(shell.querySelector('main [role=alert]')?.textContent).toContain('Couldn’t save');
    expect(select.value).toBe('en-GB');
    expect(select.disabled).toBe(false);
  });

  it('protects draft targets on currency change, exit, sign out and reload until discarded', async () => {
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false);
    try {
      const harness = await RouterTestingHarness.create('/settings');
      const shell = harness.routeNativeElement!;
      shell.querySelector<HTMLButtonElement>('.styleSwitch button:last-child')!.click();
      await harness.fixture.whenStable();
      const fields = shell.querySelectorAll<HTMLInputElement>('.targetsGrid input');
      ['60', '20', '20'].forEach((value, i) => {
        fields[i].value = value;
        fields[i].dispatchEvent(new Event('input'));
      });
      const main = shell.querySelector<HTMLSelectElement>('#main-currency')!;
      main.value = 'DZD';
      main.dispatchEvent(new Event('change'));
      await harness.fixture.whenStable();
      expect(main.value).toBe('EUR');
      expect(shell.querySelector('dialog[open]')).toBeNull();
      const unload = new Event('beforeunload', { cancelable: true });
      window.dispatchEvent(unload);
      expect(unload.defaultPrevented).toBe(true);
      shell.querySelector<HTMLButtonElement>('header .trigger')!.click();
      await harness.fixture.whenStable();
      shell.querySelector<HTMLButtonElement>('header .logout')!.click();
      const router = TestBed.inject(Router);
      expect(await router.navigateByUrl('/profile')).toBe(false);
      expect(router.url).toBe('/settings');
      expect(confirm).toHaveBeenCalledTimes(3);
      expect(shell.querySelector<HTMLInputElement>('.targetsGrid input')?.value).toBe('60');
      confirm.mockReturnValue(true);
      expect(await router.navigateByUrl('/profile')).toBe(true);
      expect(updateProfile).not.toHaveBeenCalled();
    } finally {
      confirm.mockRestore();
    }
  });

  it('validates custom percentages and persists monthly targets in the main currency only', async () => {
    const harness = await RouterTestingHarness.create('/settings');
    const settings = harness.routeNativeElement!.querySelector('app-budget-style')!;
    const click = async (selector: string) => {
      settings.querySelector<HTMLButtonElement>(selector)!.click();
      await harness.fixture.whenStable();
    };
    const enter = async (...values: string[]) => {
      const inputs = settings.querySelectorAll('input');
      values.forEach((value, i) => {
        const input = inputs[i];
        input.value = value;
        input.dispatchEvent(new Event('input', { bubbles: true }));
      });
      await harness.fixture.whenStable();
    };
    expect(settings.querySelector('select')).toBeNull();
    await click('.styleSwitch button:last-child');
    await enter('51', '30', '20');
    const save = settings.querySelector<HTMLButtonElement>('button[type=submit]')!;
    expect(save.disabled).toBe(true);
    expect(settings.querySelectorAll('input[aria-invalid=true]')).toHaveLength(3);
    expect(settings.querySelector('#validity')?.textContent).toContain('over 100%');
    await enter('51', '30', '-1');
    expect(settings.querySelectorAll('input[aria-invalid=true]')).toHaveLength(1);
    expect(save.disabled).toBe(true);
    await enter('51', '30', '19');
    await click('button[type=submit]');
    expect(updateProfile).toHaveBeenCalledWith({
      fish_budget_style: 'percent',
      fish_budget_percent: [51, 30, 19],
    });
    await click('.unitRow button:last-child');
    await enter('1500.55', '500', '0');
    updateProfile.mockRejectedValueOnce(new Error('offline'));
    await click('button[type=submit]');
    expect(settings.querySelector('[role=alert]')).toBeTruthy();
    expect(settings.querySelector('input')!.value).toBe('1500.55');
    await click('button[type=submit]');
    expect(updateProfile).toHaveBeenLastCalledWith({
      fish_budget_style: 'amount',
      fish_budget_amounts: { EUR: [150055, 50000, 0] },
    });
    expect(settings.querySelector('#validity')?.textContent).toContain('Targets saved');
    await click('.styleSwitch button:first-child');
    expect(updateProfile).toHaveBeenLastCalledWith({ fish_budget_style: 'split' });
    expect(settings.querySelector('form')).toBeNull();
  });

  it('keeps complete graphemes in portrait initials', () => {
    const account = TestBed.inject(AccountPreferences);
    for (const first of ['👩🏽‍💻', '🇩🇿', 'e\u0301']) {
      session.set({ user: { ...owner, user_metadata: { display_name: first + ' Priya' } } });
      expect(account.initials()).toBe(first.toUpperCase() + 'P');
    }
  });

  it('normalizes untrusted metadata and discards it when the owner changes', () => {
    const prefs = TestBed.inject(AccountPreferences);
    session.set({
      user: {
        ...owner,
        user_metadata: {
          fish_main_currency: 'DZD',
          fish_currencies: ['GBP', 'DZD', 'DZD'],
          fish_portrait: '../other',
          fish_theme: 'unknown',
          fish_language: 'de',
          fish_budget_style: 'other',
          fish_budget_percent: [80, 20, 30],
          fish_budget_amounts: { EUR: [-5, 100, 100], DZD: [1, 2, 3] },
          display_name: 23,
        },
      },
    });
    expect(prefs.name()).toBe('sample');
    expect(prefs.values().fish_language).toBe('en');
    expect(prefs.values().fish_budget_style).toBe('split');
    expect(prefs.values().fish_budget_percent).toEqual([50, 30, 20]);
    expect(prefs.values().fish_budget_amounts).toEqual({ DZD: [1, 2, 3] });
    expect(prefs.values().fish_portrait).toBe('Ink');
    expect(prefs.visible()).toEqual(['DZD']);
    expect(currencyChoices(prefs.visible(), 'EUR')).toEqual(['DZD', 'EUR']);
    session.set({ user: { ...owner, id: 'second', user_metadata: {} } });
    expect(prefs.visible()).toEqual(['EUR', 'DZD']);
    session.set(null);
    expect(prefs.name()).toBe('Account');
  });

  it('formats integer cents accurately with both separators', () => {
    expect(displayMoney(1234567, 'EUR', false, 'fr-FR')).toBe('EUR 12\u202f345,67');
    expect(displayMoney(-9007199254740993n, null, false, 'fr-FR')).toBe(
      '−90\u202f071\u202f992\u202f547\u202f409,93',
    );
    expect(displayMoney(1234567, 'EUR', true)).toBe('+EUR 12,345.67');
  });
});
