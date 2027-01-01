import { TestBed } from '@angular/core/testing';
import { Auth } from '../auth/auth';
import { netWorth, type Valuation } from '../shared/net-worth';
import { NetWorthIndicators } from './net-worth-indicators';

const base = {
  currency: 'EUR',
  valuation_date: '2026-12-23',
} as const;

function position(
  category: Valuation['category'],
  amount: number,
  due: number | null = null,
): Valuation {
  return { ...base, holding_id: category, name: category, category, amount, due };
}

describe('NetWorthIndicators', () => {
  it('uses the selected number format in both explanations with an English interface', async () => {
    const user = { user_metadata: { fish_number_format: 'fr-FR' } };
    TestBed.overrideProvider(Auth, { useValue: { session: () => ({ user }) } });
    const fixture = TestBed.createComponent(NetWorthIndicators);
    const items = [position('cash', 150000), position('current_debt', 10000)];
    fixture.componentRef.setInput('totals', netWorth(items, 'EUR'));
    fixture.componentRef.setInput('currency', 'EUR');
    await fixture.whenStable();
    const page = fixture.nativeElement as HTMLElement;
    for (const [metric, amount] of [
      ['solvency', '93,33'],
      ['liquidity', '15,00'],
    ]) {
      page.querySelector<HTMLButtonElement>('#' + metric + '-indicator')!.click();
      await fixture.whenStable();
      const panel = document.querySelector<HTMLElement>('#' + metric + '-explanation')!;
      expect(panel.querySelector('.meaning')?.textContent).toContain('EUR ' + amount);
      panel.querySelector('button')!.click();
      await fixture.whenStable();
    }
  });

  it.each([
    {
      items: [position('cash', 10000), position('long_term_debt', 30000, null)],
      solvency: 'Your debts exceed your assets by EUR 200.00.',
      liquidity: 'Enter the amount due within the next 12 months',
      labels: ['-200%', 'Unavailable'],
    },
    {
      items: [position('current_debt', 30000)],
      solvency: 'There are no assets to divide by.',
      liquidity: 'EUR 0.00 in cash and bank accounts',
      labels: ['Unavailable', '0×'],
    },
    {
      items: [position('cash', 10000)],
      solvency: 'EUR 100.00 left for every EUR 100',
      liquidity: 'You have no recorded debt due in the next 12 months',
      labels: ['100%', 'Unavailable'],
    },
    {
      items: [position('cash', 10000), position('current_debt', 10000)],
      solvency: 'Your debts equal your assets.',
      liquidity: 'EUR 1.00 in cash and bank accounts',
      labels: ['0%', '1×'],
    },
  ])(
    'explains solvency and liquidity for $labels',
    async ({ items, solvency, liquidity, labels }) => {
      const fixture = TestBed.createComponent(NetWorthIndicators);
      fixture.componentRef.setInput('totals', netWorth(items, 'EUR'));
      fixture.componentRef.setInput('currency', 'EUR');
      await fixture.whenStable();
      const page = fixture.nativeElement as HTMLElement;
      for (const [index, [metric, explanation]] of [
        ['solvency', solvency],
        ['liquidity', liquidity],
      ].entries()) {
        const button = page.querySelector<HTMLButtonElement>('#' + metric + '-indicator')!;
        expect(button.parentElement?.querySelector('.value')?.textContent?.trim()).toBe(
          labels[index],
        );
        button.click();
        await fixture.whenStable();
        expect(button.getAttribute('aria-expanded')).toBe('true');
        const panel = document.querySelector<HTMLElement>('#' + metric + '-explanation')!;
        expect(panel.getAttribute('aria-labelledby')).toBe(metric + '-title');
        expect(panel.querySelector('h2')?.textContent?.toLowerCase()).toBe(metric);
        expect(
          panel.querySelector('.meaning')?.textContent?.replace(/\s+/g, ' ')?.trim(),
        ).toContain(explanation);
        expect(document.querySelectorAll('[role="dialog"]')).toHaveLength(1);
        panel.querySelector('button')!.click();
        await fixture.whenStable();
        expect(button.getAttribute('aria-expanded')).toBe('false');
        expect(document.querySelector('[role="dialog"]')).toBeNull();
      }
    },
  );
});
