import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { routes } from '../app.routes';
import { Auth } from '../auth/auth';
import { HistoryService } from '../dashboard/history-service';
import { Review } from './review';
import { ReviewService, ReviewValidationError } from './review-service';

describe('Review route', () => {
  const session = signal<object | null>(null);
  const load = vi.fn();
  const save = vi.fn();
  beforeEach(() => {
    session.set(null);
    load.mockReset().mockResolvedValue([]);
    save.mockReset();
    TestBed.configureTestingModule({
      providers: [
        provideRouter(routes),
        { provide: Auth, useValue: { session, ready: Promise.resolve(), configured: true } },
      ],
    }).overrideComponent(Review, {
      set: { providers: [{ provide: ReviewService, useValue: { load, save } }] },
    });
  });
  it('protects a deep link', async () => {
    await RouterTestingHarness.create('/review');
    expect(TestBed.inject(Router).url).toBe('/sign-in');
    expect(document.title).toBe('Sign in · Fish.app');
    expect(load).not.toHaveBeenCalled();
  });

  it('keeps the saved heading and does not steal focus when the snapshot arrives', async () => {
    session.set({ user: { id: 'a' } });
    let finish!: (items: unknown[]) => void;
    load.mockReturnValueOnce(new Promise<unknown[]>((resolve) => (finish = resolve)));
    const harness = await RouterTestingHarness.create('/review?saved=one');
    const page = harness.routeNativeElement!;
    const heading = page.querySelector('h1');
    expect(document.title).toBe('Saved review · Fish.app');
    expect(heading?.textContent).toContain('Saved review');
    expect(page.querySelector('input[type=date]')).toBeNull();
    const nav = page.querySelector<HTMLAnchorElement>('nav a')!;
    nav.focus();
    finish([{ name: 'Wallet', category: 'cash', currency: 'EUR', amount: 100 }]);
    await harness.fixture.whenStable();
    expect(page.querySelector('h1')).toBe(heading);
    expect(page.textContent).toContain('Wallet');
    expect(document.activeElement).toBe(nav);
  });

  it('keeps focus on Review across retry and repeated failure', async () => {
    session.set({ user: { id: 'a' } });
    load.mockRejectedValueOnce(new Error()).mockRejectedValueOnce(new Error());
    const harness = await RouterTestingHarness.create('/review');
    await harness.fixture.whenStable();
    const page = harness.routeNativeElement!;
    for (let attempt = 0; attempt < 2; attempt++) {
      const retry = page.querySelector<HTMLButtonElement>('main button')!;
      retry.focus();
      retry.click();
      await harness.fixture.whenStable();
      expect(document.activeElement).toBe(page.querySelector('h1'));
    }
    expect(page.textContent).toContain('Add asset');
  });

  it('announces errors for an untouched row on submit', async () => {
    session.set({ user: { email: 'demo@example.test' } });
    const harness = await RouterTestingHarness.create('/review');
    await harness.fixture.whenStable();
    const page = harness.routeNativeElement!;
    page.querySelector<HTMLButtonElement>('#asset button')!.click();
    await harness.fixture.whenStable();
    page.querySelector<HTMLButtonElement>('button[type=submit]')!.click();
    await harness.fixture.whenStable();
    expect(page.querySelector('[role=alert]')?.textContent).toContain('Enter a name');
    const name = page.querySelector<HTMLInputElement>('[formcontrolname=name]')!;
    expect(document.activeElement).toBe(name);
    expect(name.getAttribute('aria-invalid')).toBe('true');
    expect(document.getElementById(name.getAttribute('aria-describedby')!)?.textContent).toContain(
      'Enter a name',
    );
  });

  it('protects edited reviews on route, saved-link, date and browser unload changes', async () => {
    session.set({ user: { id: 'a' } });
    vi.spyOn(TestBed.inject(HistoryService), 'load').mockResolvedValue([]);
    load.mockResolvedValue([
      { category: 'cash', amount: 100, currency: 'EUR', name: 'Wallet', entry_id: 'e' },
    ]);
    const harness = await RouterTestingHarness.create('/review');
    await harness.fixture.whenStable();
    const page = harness.routeNativeElement!;
    const amount = page.querySelector<HTMLInputElement>('[formcontrolname=amount]')!;
    amount.value = '125';
    amount.dispatchEvent(new Event('input'));
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false);
    try {
      const unload = new Event('beforeunload', { cancelable: true });
      expect(window.dispatchEvent(unload)).toBe(false);
      await harness.navigateByUrl('/');
      await harness.navigateByUrl('/review?saved=old');
      expect(TestBed.inject(Router).url).toBe('/review');
      expect(amount.value).toBe('125');
      expect(load).toHaveBeenCalledTimes(1);
      expect(confirm).toHaveBeenCalledTimes(2);
      const date = page.querySelector<HTMLInputElement>('input[type=date]')!;
      const original = date.value;
      date.value = '2025-01-01';
      date.dispatchEvent(new Event('input'));
      date.dispatchEvent(new Event('change'));
      expect(date.value).toBe(original);
      confirm.mockReturnValue(true);
      await harness.navigateByUrl('/');
      expect(TestBed.inject(Router).url).toBe('/');
      expect(window.dispatchEvent(new Event('beforeunload', { cancelable: true }))).toBe(true);
    } finally {
      confirm.mockRestore();
    }
  });
  it('keeps backdated namesakes identifiable before and after including one', async () => {
    session.set({ user: { id: 'a' } });
    const account = {
      category: 'bank',
      name: 'Joint',
      account_type: 'Savings',
      currency: 'EUR',
      amount: null,
    };
    load.mockResolvedValue(
      ['North', 'South'].map((institution) => ({
        ...account,
        institution,
        holding_id: institution + '-account',
      })),
    );
    const harness = await RouterTestingHarness.create('/review');
    await harness.fixture.whenStable();
    const page = harness.routeNativeElement!;
    const choices = page.querySelectorAll<HTMLButtonElement>('.include');
    expect(choices[0].textContent).toContain('North');
    expect(choices[1].textContent).toContain('South');
    choices[1].click();
    await harness.fixture.whenStable();
    expect(page.querySelector('.primary-row')?.textContent).toContain('South');
    expect(page.querySelector('.include')?.textContent).toContain('North');
    expect(document.activeElement).toBe(page.querySelector('input[name=amount]'));
  });

  it('starts each new row at the required amount before the Details fields', async () => {
    session.set({ user: { id: 'a' } });
    const harness = await RouterTestingHarness.create('/review');
    await harness.fixture.whenStable();
    for (const section of ['asset', 'debt', 'asset']) {
      const group = harness.routeNativeElement!.querySelector('#' + section)!;
      group.querySelector<HTMLButtonElement>('.add')!.click();
      await harness.fixture.whenStable();
      const row = group.querySelector('app-holding-row:last-of-type')!;
      expect(document.activeElement).toBe(row.querySelector('input[name=amount]'));
      expect(row.querySelector('details')!.open).toBe(true);
    }
  });

  it('links multiple invalid rows from a focused error summary', async () => {
    session.set({ user: { id: 'a' } });
    const harness = await RouterTestingHarness.create('/review');
    await harness.fixture.whenStable();
    const page = harness.routeNativeElement!;
    page.querySelector<HTMLButtonElement>('#asset button')!.click();
    await harness.fixture.whenStable();
    page.querySelector<HTMLButtonElement>('#debt button')!.click();
    await harness.fixture.whenStable();
    page.querySelector<HTMLButtonElement>('button[type=submit]')!.click();
    await harness.fixture.whenStable();
    const summary = page.querySelector('#review-errors')!;
    expect(document.activeElement).toBe(summary);
    const link = summary.querySelectorAll<HTMLAnchorElement>('a')[1];
    link.click();
    expect(document.activeElement).toBe(page.querySelector(link.getAttribute('href')!));
  });

  it('ignores a slow response for the previous review date', async () => {
    session.set({ user: { email: 'demo@example.test' } });
    let finishPrevious!: (rows: unknown[]) => void;
    load.mockReturnValueOnce(new Promise<unknown[]>((resolve) => (finishPrevious = resolve)));
    const harness = await RouterTestingHarness.create('/review');
    const page = harness.routeNativeElement!;
    const date = page.querySelector<HTMLInputElement>('input[type=date]')!;
    date.value = '2025-01-01';
    date.dispatchEvent(new Event('input'));
    date.dispatchEvent(new Event('change'));
    await harness.fixture.whenStable();
    finishPrevious([{ name: 'Later account', amount: 100, category: 'cash' }]);
    await harness.fixture.whenStable();
    expect(load).toHaveBeenLastCalledWith('2025-01-01', undefined);
    expect(page.textContent).not.toContain('Later account');
  });
  it('updates the carried count on confirmation and reveals hidden valuation errors', async () => {
    session.set({ user: { id: 'a' } });
    load.mockResolvedValue([
      {
        category: 'cash',
        amount: 100,
        currency: 'EUR',
        name: 'Wallet',
        entry_id: 'e',
        valuation_date: '2025-01-01',
      },
    ]);
    const harness = await RouterTestingHarness.create('/review');
    await harness.fixture.whenStable();
    const page = harness.routeNativeElement!;
    expect(page.querySelector('.progress')?.textContent).toContain('1 carried');
    page.querySelector<HTMLButtonElement>('.confirm')!.click();
    await harness.fixture.whenStable();
    expect(page.querySelector('.progress')?.textContent).toContain('1 updated');
    const date = page.querySelector<HTMLInputElement>('input[name=valuationDate]')!;
    date.value = '2999-01-01';
    date.dispatchEvent(new Event('input', { bubbles: true }));
    await harness.fixture.whenStable();
    const details = date.closest('details')!;
    expect(details.open).toBe(false);
    page.querySelector<HTMLButtonElement>('button[type=submit]')!.click();
    await harness.fixture.whenStable();
    expect(details.open).toBe(true);
    expect(document.activeElement).toBe(date);
    expect(save).not.toHaveBeenCalled();
  });

  it('allows a confirmed save to open its snapshot without discarding the draft', async () => {
    session.set({ user: { id: 'a' } });
    const row = { category: 'cash', amount: 100, currency: 'EUR', name: 'Wallet', entry_id: 'e' };
    load.mockResolvedValue([row]);
    save.mockResolvedValue('saved-id');
    const harness = await RouterTestingHarness.create('/review');
    await harness.fixture.whenStable();
    const page = harness.routeNativeElement!;
    const amount = page.querySelector<HTMLInputElement>('[formcontrolname=amount]')!;
    amount.value = '125';
    amount.dispatchEvent(new Event('input'));
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false);
    try {
      page.querySelector<HTMLButtonElement>('button[type=submit]')!.click();
      await harness.fixture.whenStable();
      expect(TestBed.inject(Router).url).toBe('/review?saved=saved-id');
      expect(confirm).not.toHaveBeenCalled();
      expect(window.dispatchEvent(new Event('beforeunload', { cancelable: true }))).toBe(true);
    } finally {
      confirm.mockRestore();
    }
  });
  it('clears the checklist on session loss', async () => {
    session.set({ user: { email: 'demo@example.test' } });
    const harness = await RouterTestingHarness.create('/review');
    await harness.fixture.whenStable();
    expect(harness.routeNativeElement?.textContent).toContain('Add asset');
    session.set(null);
    await harness.fixture.whenStable();
    expect(harness.routeNativeElement?.textContent).not.toContain('Add asset');
    expect(TestBed.inject(Router).url).toBe('/sign-in');
  });

  it('discards the old draft when another tab switches owners', async () => {
    session.set({ user: { id: 'a' } });
    const harness = await RouterTestingHarness.create('/review');
    await harness.fixture.whenStable();
    harness.routeNativeElement!.querySelector<HTMLButtonElement>('#asset button')!.click();
    await harness.fixture.whenStable();
    session.set({ user: { id: 'b' } });
    await harness.fixture.whenStable();
    expect(harness.routeNativeElement?.querySelector('app-holding-row')).toBeNull();
    expect(load).toHaveBeenCalledTimes(2);
  });

  it('blocks navigation during a save and still clears private state on session loss', async () => {
    const history = vi.spyOn(TestBed.inject(HistoryService), 'load').mockResolvedValue([]);
    session.set({ user: { id: 'a' } });
    load.mockResolvedValue([
      { category: 'cash', amount: 100, currency: 'EUR', name: 'Wallet', entry_id: 'e' },
    ]);
    let finish!: (id: string) => void;
    save.mockReturnValueOnce(new Promise<string>((resolve) => (finish = resolve)));
    const harness = await RouterTestingHarness.create('/review');
    await harness.fixture.whenStable();
    harness.routeNativeElement!.querySelector<HTMLButtonElement>('button[type=submit]')!.click();
    expect(save).toHaveBeenCalledOnce();
    expect(save).toHaveBeenCalledWith(expect.any(String), expect.any(Array), ['e']);
    await harness.navigateByUrl('/');
    await harness.fixture.whenStable();
    expect(TestBed.inject(Router).url).toBe('/review');
    expect(history).not.toHaveBeenCalled();
    session.set(null);
    await harness.fixture.whenStable();
    expect(TestBed.inject(Router).url).toBe('/sign-in');
    finish('saved');
    await Promise.resolve();
    await harness.fixture.whenStable();
    expect(TestBed.inject(Router).url).toBe('/sign-in');
  });

  it('points to the rejected closure date and retains the balance for correction', async () => {
    session.set({ user: { id: 'a' } });
    load.mockResolvedValue([
      {
        category: 'cash',
        currency: 'EUR',
        name: 'Wallet',
        amount: 500,
        entry_id: 'e',
        holding_id: 'h',
        valuation_date: '2025-02-01',
      },
    ]);
    const harness = await RouterTestingHarness.create('/review');
    await harness.fixture.whenStable();
    const page = harness.routeNativeElement!;
    Array.from(page.querySelectorAll('button'))
      .find((b) => b.textContent.includes('Close asset'))!
      .click();
    await harness.fixture.whenStable();
    const balance = page.querySelector<HTMLInputElement>('[formcontrolname=finalAmount]')!;
    balance.value = '0';
    balance.dispatchEvent(new Event('input'));
    save.mockRejectedValueOnce(new ReviewValidationError('Check the closure date.', 'closure'));
    page.querySelector<HTMLButtonElement>('button[type=submit]')!.click();
    await harness.fixture.whenStable();
    const field = page.querySelector<HTMLInputElement>('[formcontrolname=closedOn]')!;
    expect(document.activeElement).toBe(field);
    expect(field.getAttribute('aria-invalid')).toBe('true');
    expect(document.getElementById(field.getAttribute('aria-describedby')!)?.textContent).toContain(
      'Check the closure date',
    );
    expect(balance.value).toBe('0');
    field.value = '2025-06-01';
    field.dispatchEvent(new Event('input', { bubbles: true }));
    await harness.fixture.whenStable();
    expect(field.getAttribute('aria-invalid')).not.toBe('true');
  });

  it('lists every possible closure when the server does not identify the conflicting holding', async () => {
    session.set({ user: { id: 'a' } });
    load.mockResolvedValue(
      ['A', 'B'].map((id) => ({
        category: 'cash',
        currency: 'EUR',
        name: 'Wallet',
        amount: 500,
        entry_id: id,
        holding_id: id,
        valuation_date: '2025-02-01',
      })),
    );
    const harness = await RouterTestingHarness.create('/review');
    await harness.fixture.whenStable();
    const page = harness.routeNativeElement!;
    for (const row of page.querySelectorAll('app-holding-row')) {
      Array.from(row.querySelectorAll('button'))
        .find((b) => b.textContent.includes('Close asset'))!
        .click();
      await harness.fixture.whenStable();
      const balance = row.querySelector<HTMLInputElement>('[formcontrolname=finalAmount]')!;
      balance.value = '0';
      balance.dispatchEvent(new Event('input'));
    }
    save.mockRejectedValueOnce(new ReviewValidationError('Check the closure date.', 'closure'));
    page.querySelector<HTMLButtonElement>('button[type=submit]')!.click();
    await harness.fixture.whenStable();
    const summary = page.querySelector('#review-save-error')!;
    expect(document.activeElement).toBe(summary);
    const links = summary.querySelectorAll('a');
    expect(links).toHaveLength(2);
    expect(links[0].textContent).not.toBe(links[1].textContent);
    links[1].click();
    expect(document.activeElement).toBe(page.querySelectorAll('[formcontrolname=closedOn]')[1]);
  });
});
