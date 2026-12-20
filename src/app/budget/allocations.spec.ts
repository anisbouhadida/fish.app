import { TestBed } from '@angular/core/testing';
import { FormArray } from '@angular/forms';
import { Allocations } from './allocations';
import { LineForm } from './budget-form';

it('adds, edits and removes an allocation while restoring keyboard focus', async () => {
  const fixture = TestBed.createComponent(Allocations);
  const lines = new FormArray<LineForm>([]);
  fixture.componentRef.setInput('lines', lines);
  await fixture.whenStable();
  const page: HTMLElement = fixture.nativeElement;
  const add = page.querySelector<HTMLButtonElement>('.add-allocation')!;
  add.click();
  await fixture.whenStable();
  const category = page.querySelector<HTMLInputElement>('[formcontrolname=category]')!;
  expect(document.activeElement).toBe(category);
  category.value = 'Groceries';
  category.dispatchEvent(new Event('input'));
  expect(lines.at(0).controls.category.value).toBe('Groceries');
  page.querySelector<HTMLButtonElement>('[aria-label="Remove allocation 1"]')!.click();
  await fixture.whenStable();
  expect(lines.length).toBe(0);
  expect(document.activeElement).toBe(add);
});
