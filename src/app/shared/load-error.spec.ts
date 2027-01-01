import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { LoadError } from './load-error';

describe('LoadError', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  async function render() {
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
    const fixture = TestBed.createComponent(LoadError);
    fixture.componentRef.setInput('subject', 'your budget');
    await fixture.whenStable();
    return { fixture, page: fixture.nativeElement as HTMLElement };
  }

  it('keeps one focused action and announces progress through a repeated failure', async () => {
    const { fixture, page } = await render();
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    const retry = vi.fn();
    fixture.componentInstance.retry.subscribe(retry);
    const button = page.querySelector('button')!;
    button.focus();
    button.click();
    fixture.componentRef.setInput('retrying', true);
    fixture.detectChanges();
    vi.advanceTimersByTime(160);
    fixture.detectChanges();
    button.click();
    expect(retry).toHaveBeenCalledOnce();
    expect(document.activeElement).toBe(button);
    expect(page.querySelector('[role=status] h1')?.textContent.trim()).toBe(
      'We couldn’t load your budget',
    );
    expect(page.querySelector('span[role=status]')?.textContent).toContain('Trying again…');
    expect(button.getAttribute('aria-disabled')).toBe('true');
    fixture.componentRef.setInput('retrying', false);
    fixture.detectChanges();
    expect(page.querySelector('h1')?.textContent.trim()).toBe('We couldn’t load your budget');
    expect(button.hasAttribute('aria-disabled')).toBe(false);
    expect(document.activeElement).toBe(button);
  });

  it('keeps retry usable if the animation texture cannot load', async () => {
    const { fixture, page } = await render();
    page.querySelector('img')!.dispatchEvent(new Event('error'));
    await fixture.whenStable();
    expect(page.querySelector('canvas')).toBeNull();
    expect(page.querySelector('img')?.getAttribute('src')).toBe('silk-dive.webp');
    expect(page.querySelector('img')?.alt).toBe('');
    const retry = vi.fn();
    fixture.componentInstance.retry.subscribe(retry);
    page.querySelector('button')!.click();
    expect(retry).toHaveBeenCalledOnce();
  });
});
