import { TestBed } from '@angular/core/testing';
import { FormArray } from '@angular/forms';
import { Allocations } from './allocations';
import { LineForm, lineForm } from './budget-form';

it('adds, edits and removes an allocation while restoring keyboard focus', async () => {
  const fixture = TestBed.createComponent(Allocations);
  const lines = new FormArray<LineForm>([]);
  fixture.componentRef.setInput('lines', lines);
  fixture.componentRef.setInput('currency', 'EUR');
  await fixture.whenStable();
  const page: HTMLElement = fixture.nativeElement;
  const add = page.querySelector<HTMLButtonElement>('.add-allocation')!;
  expect(page.querySelector('h2')?.textContent).toBe('Allocations');
  expect(add.textContent).toContain('Add allocation');
  add.click();
  await fixture.whenStable();
  expect(page.querySelector('.add-allocation')).toBe(add);
  const category = page.querySelector<HTMLInputElement>('[formcontrolname=category]')!;
  expect(document.activeElement).toBe(category);
  category.value = 'Groceries';
  category.dispatchEvent(new Event('input'));
  expect(lines.at(0).controls.category.value).toBe('Groceries');
  page.querySelector<HTMLButtonElement>('[aria-label="Remove allocation 1"]')!.click();
  await fixture.whenStable();
  expect(lines.length).toBe(0);
  expect(page.querySelector('h2')?.textContent).toBe('Allocations');
  expect(add.textContent).toContain('Add allocation');
  expect(document.activeElement).toBe(add);
});

it('keeps amounts visible, reveals details on request and preserves a reported zero when the plan changes', async () => {
  const fixture = TestBed.createComponent(Allocations);
  const line = lineForm({
    id: 'row',
    category_id: 'c',
    category: 'Travel',
    kind: 'discretionary',
    planned: 10000,
    actual: 0,
  });
  line.controls.kind.disable();
  fixture.componentRef.setInput('lines', new FormArray([line]));
  fixture.componentRef.setInput('currency', 'DZD');
  await fixture.whenStable();
  const page: HTMLElement = fixture.nativeElement;
  const toggle = page.querySelector<HTMLButtonElement>('.details-toggle')!;
  const amount = page.querySelector<HTMLInputElement>('#planned-0')!;
  expect(amount.readOnly).toBe(false);
  amount.value = '250';
  amount.dispatchEvent(new Event('input'));
  await fixture.whenStable();
  expect(line.getRawValue()).toMatchObject({ planned: '250', actual: 0 });
  expect(toggle.getAttribute('aria-expanded')).toBe('false');
  toggle.click();
  await fixture.whenStable();
  expect(toggle.getAttribute('aria-expanded')).toBe('true');
  expect(page.querySelector<HTMLInputElement>('#category-0')!.readOnly).toBe(true);
  expect(page.querySelector<HTMLSelectElement>('select')!.disabled).toBe(true);
  expect(page.querySelector('[aria-label="Remove allocation 1"]')).toBeNull();
  toggle.click();
  await fixture.whenStable();
  expect(page.querySelector('#planned-0')).toBe(amount);
});

it('reveals new and invalid allocations on the right page without losing earlier amounts', async () => {
  const fixture = TestBed.createComponent(Allocations);
  const lines = new FormArray(
    Array.from({ length: 24 }, (_, i) =>
      lineForm({
        category: 'Rent ' + i,
        category_id: String(i),
        id: String(i),
        kind: 'essentials',
        planned: 20000,
        actual: null,
      }),
    ),
  );
  fixture.componentRef.setInput('lines', lines);
  fixture.componentRef.setInput('currency', 'EUR');
  await fixture.whenStable();
  const page: HTMLElement = fixture.nativeElement;
  const filter = page.querySelector<HTMLInputElement>('[type=search]')!;
  filter.value = 'Rent 23';
  filter.dispatchEvent(new Event('input'));
  await fixture.whenStable();
  expect(page.querySelectorAll('.allocation')).toHaveLength(1);
  const last = page.querySelector<HTMLInputElement>('#planned-23')!;
  last.value = '60';
  last.dispatchEvent(new Event('input'));
  page.querySelector<HTMLButtonElement>('.add-allocation')!.click();
  await fixture.whenStable();
  expect(document.activeElement).toBe(page.querySelector('#category-24'));
  expect(lines.at(23).controls.planned.value).toBe('60');
  page.querySelector<HTMLButtonElement>('[aria-label="Remove allocation 25"]')!.click();
  await fixture.whenStable();
  expect(page.querySelector<HTMLInputElement>('#planned-23')?.value).toBe('60');
  fixture.componentInstance.revealField('category-1');
  await fixture.whenStable();
  expect(page.querySelector('#category-1')?.closest('[hidden]')).toBeNull();
  expect(page.querySelector('#category-1')).toBeTruthy();
});
