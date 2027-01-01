import { TestBed } from '@angular/core/testing';
import { SilkState } from './silk-state';

it('introduces the next action without a decorative image', async () => {
  const fixture = TestBed.createComponent(SilkState);
  fixture.componentRef.setInput('heading', 'Start with one balance');
  await fixture.whenStable();
  const page: HTMLElement = fixture.nativeElement;
  expect(page.querySelector('h2')?.textContent).toBe('Start with one balance');
  expect(page.querySelector('img')).toBeNull();
});
