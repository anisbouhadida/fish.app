import { DeferBlockBehavior, DeferBlockState, TestBed } from '@angular/core/testing';
import { Actuals } from './actuals';
import { blankPlan } from './budget-model';
import { BudgetService } from './budget-service';

it('distinguishes duplicate category labels and leaves savings out of spending', async () => {
  TestBed.configureTestingModule({ providers: [{ provide: BudgetService, useValue: {} }] });
  const fixture = TestBed.createComponent(Actuals);
  const line = {
    id: 'a',
    category: 'Loan',
    category_id: 'loan',
    kind: 'required_debt' as const,
    planned: 30000,
    actual: null,
  };
  fixture.componentRef.setInput('plan', {
    ...blankPlan('2026-01-01'),
    lines: [
      line,
      { ...line, id: 'b', kind: 'savings', category: 'Reserve' },
      { ...line, id: 'c', kind: 'extra_debt' },
    ],
  });
  await fixture.whenStable();
  const page: HTMLElement = fixture.nativeElement;
  expect(page.textContent).toContain('0 of 2 reported');
  expect(page.textContent).toContain('2 left to report');
  const names = Array.from(page.querySelectorAll('input'), (input) =>
    input.getAttribute('aria-label'),
  );
  expect(names[0]).toContain('1 · Loan · Required debt payment');
  expect(names[1]).toContain('3 · Loan · Extra debt repayment');
});

it('submits only changed reports, retains edits on failure and allows an explicit clear', async () => {
  const report = vi
    .fn()
    .mockRejectedValueOnce(new Error('offline'))
    .mockResolvedValueOnce(2)
    .mockResolvedValueOnce(3);
  TestBed.configureTestingModule({
    deferBlockBehavior: DeferBlockBehavior.Manual,
    providers: [{ provide: BudgetService, useValue: { report } }],
  });
  const fixture = TestBed.createComponent(Actuals);
  const plan = blankPlan('2026-01-01');
  const line = {
    id: 'a',
    category: 'Groceries',
    category_id: 'food',
    kind: 'essentials' as const,
    planned: 30000,
    actual: null,
  };
  plan.version = 1;
  plan.lines = [
    line,
    { ...line, id: 'b', category: 'Bus' },
    { ...line, id: 'c', kind: 'savings', category: 'Deposit' },
  ];
  fixture.componentRef.setInput('plan', plan);
  await fixture.whenStable();
  const page: HTMLElement = fixture.nativeElement;
  expect(page.querySelectorAll('input')).toHaveLength(2);
  const amount = page.querySelector<HTMLInputElement>('#actual-0')!;
  const submit = page.querySelector<HTMLButtonElement>('button')!;
  const enter = async (value: string) => {
    amount.value = value;
    amount.dispatchEvent(new Event('input', { bubbles: true }));
    await fixture.whenStable();
  };
  await enter('1.234');
  submit.click();
  await fixture.whenStable();
  expect(document.activeElement).toBe(amount);
  expect(amount.getAttribute('aria-invalid')).toBe('true');
  expect(page.querySelector('#' + amount.getAttribute('aria-describedby'))?.textContent).toContain(
    'Groceries',
  );
  expect(report).not.toHaveBeenCalled();
  await enter('330');
  expect(amount.getAttribute('aria-invalid')).toBe('false');
  expect(page.textContent).toContain('EUR 30.00 over plan');
  expect(page.textContent).toContain('Partial');
  expect(page.querySelector('.status')?.textContent).toContain('Unsaved changes');
  const [chart] = await fixture.getDeferBlocks();
  await chart.render(DeferBlockState.Error);
  expect(page.textContent).toContain('See the comparison table above.');
  amount.blur();
  submit.click();
  await fixture.whenStable();
  expect(amount.value).toBe('330');
  expect(page.querySelector('[role=alert]')).toBeTruthy();
  expect(document.activeElement).toBe(page.querySelector('[role=alert]'));
  submit.click();
  await fixture.whenStable();
  expect(report).toHaveBeenLastCalledWith(plan.month, 1, [{ id: 'a', actual: 33000 }]);
  expect(submit.disabled).toBe(true);
  expect(page.querySelector('.status')?.textContent).not.toContain('Unsaved changes');
  expect(document.activeElement).toBe(page.querySelector('.save-status'));
  await enter('');
  submit.click();
  await fixture.whenStable();
  expect(report).toHaveBeenLastCalledWith(plan.month, 2, [{ id: 'a', actual: null }]);
  expect(page.textContent).toContain('No reports');
});
