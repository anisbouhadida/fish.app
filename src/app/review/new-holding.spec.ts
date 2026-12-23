import { TestBed } from '@angular/core/testing';
import { createHolding, reviewItem } from './holding-form';
import { NewHolding } from './new-holding';

async function setup() {
  const fixture = TestBed.createComponent(NewHolding);
  const row = createHolding('cash', '2026-01-01');
  fixture.componentRef.setInput('row', row);
  fixture.componentRef.setInput('debt', false);
  fixture.componentRef.setInput('date', '2026-01-01');
  await fixture.whenStable();
  const page: HTMLElement = fixture.nativeElement;
  const select = async (name: string, value: string) => {
    const input = page.querySelector<HTMLSelectElement>('select[name=' + name + ']')!;
    input.value = value;
    input.dispatchEvent(new Event('change', { bubbles: true }));
    await fixture.whenStable();
  };
  return { fixture, row, page, select };
}

it('starts with a bank prompt and does not flag an untouched account type when leaving another field', async () => {
  const { fixture, page, select } = await setup();
  await select('category', 'bank');
  const input = page.querySelector<HTMLSelectElement>('[name=accountType]')!;
  expect(input.value).toBe('');
  expect(input.options.length).toBe(7);
  page.querySelector('input[name=name]')!.dispatchEvent(new Event('blur'));
  await fixture.whenStable();
  expect(input.getAttribute('aria-invalid')).toBeNull();
  input.dispatchEvent(new Event('blur'));
  await fixture.whenStable();
  expect(input.getAttribute('aria-invalid')).toBe('true');
  expect(page.querySelector('#new-error-accountType')?.textContent).toContain(
    'Choose an account type.',
  );
  await select('accountType', 'other');
  expect(page.querySelector('input[name=otherAccountType]')).not.toBeNull();
});

it('routes the bank investment option to Investment and keeps all shared values', async () => {
  const { fixture, row, page, select } = await setup();
  await select('category', 'bank');
  row.form.patchValue({
    name: 'Brokerage',
    institution: 'Example',
    amount: '5000',
    currency: 'DZD',
    valuationDate: '2025-12-01',
  });
  await fixture.whenStable();
  await select('accountType', 'investment_account');
  expect(page.querySelector<HTMLSelectElement>('select[name=category]')?.value).toBe('investment');
  expect(page.querySelector<HTMLSelectElement>('select[name=investmentHoldingType]')?.value).toBe(
    'account',
  );
  expect(document.activeElement).toBe(page.querySelector('select[name=investmentHoldingType]'));
  expect(page.textContent).toContain(
    'This account counts toward Investments. Enter its full value once.',
  );
  expect(reviewItem(row)).toEqual({
    name: 'Brokerage',
    institution: 'Example',
    category: 'investment',
    investment_holding_type: 'account',
    currency: 'DZD',
    valuation_date: '2025-12-01',
    amount: 500000,
    due: null,
  });
  await select('investmentHoldingType', 'business');
  expect(page.querySelector('input[name=institution]')).toBeNull();
  expect(page.querySelector('input[name=name]')?.closest('label')?.textContent).toContain(
    'Business name',
  );
  expect(page.querySelector('input[name=amount]')?.closest('label')?.textContent).toContain(
    'Value of your stake',
  );
  expect(reviewItem(row)).not.toHaveProperty('institution');
  await select('category', 'bank');
  expect(page.querySelector<HTMLSelectElement>('select[name=accountType]')?.value).toBe('');
  expect(row.form.controls.name.value).toBe('Brokerage');
});

it('preserves native click activation while suppressing pointer-driven blur before actions', async () => {
  const { fixture, page } = await setup();
  const save = page.querySelector<HTMLButtonElement>('.actions button:last-child')!;
  const name = page.querySelector<HTMLInputElement>('input[name=name]')!;
  const submitted = vi.fn();
  fixture.componentInstance.save.subscribe(submitted);
  name.focus();
  expect(
    save.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true, cancelable: true })),
  ).toBe(false);
  expect(document.activeElement).toBe(name);
  expect(submitted).not.toHaveBeenCalled();
  expect(page.querySelector('#new-error-name')).toBeNull();
  save.click();
  expect(submitted).toHaveBeenCalledOnce();
});
