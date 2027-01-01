import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import type { PageRead } from './page-read';
import { PageStatus } from './page-status';

describe('PageStatus', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'performance'] });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  function render() {
    const fixture = TestBed.createComponent(PageStatus);
    const page = fixture.nativeElement as HTMLElement;
    function show(read: PageRead | null) {
      fixture.componentRef.setInput('read', read);
      fixture.detectChanges();
    }
    function advance(ms: number) {
      vi.advanceTimersByTime(ms);
      fixture.detectChanges();
    }
    return { page, show, advance };
  }

  it('keeps the loading announcement screen-reader only for the entire wait', () => {
    const { page, show, advance } = render();
    show({ subject: 'your overview', phase: 'loading' });
    const status = page.querySelector('[role=status].sr-status');
    expect(status?.textContent).toContain('Loading your overview');
    advance(6500);
    expect(page.querySelector('[role=status]')).toBe(status);
    expect(page.querySelector('img, canvas')).toBeNull();
    show({ subject: 'your budget', phase: 'loading' });
    expect(status?.textContent).toContain('Loading your budget');
    show(null);
    expect(page.querySelector('[role=status]')).toBeNull();
  });

  it('keeps retry text still on a fast failure and changes just the button on a slow retry', () => {
    const { page, show, advance } = render();
    const error = { subject: 'your budget', phase: 'error', retry: vi.fn() } as const;
    show(error);
    const button = page.querySelector('button')!;
    const message = page.querySelector('[role=status]')!;
    const original = message.textContent;
    show({ ...error, phase: 'retrying' });
    expect(button.getAttribute('aria-disabled')).toBe('true');
    advance(40);
    expect(button.textContent.trim()).toBe('Try again');
    expect(message.textContent).toBe(original);
    show(error);
    advance(200);
    expect(button.textContent.trim()).toBe('Try again');
    show({ ...error, phase: 'retrying' });
    advance(159);
    expect(button.textContent.trim()).toBe('Try again');
    advance(1);
    expect(button.textContent.trim()).toBe('Trying again…');
    expect(message.textContent).toBe(original);
    show(error);
    expect(button.textContent.trim()).toBe('Try again');
    expect(message.textContent).toBe(original);
  });

  it('clears a stale retry when the next page is loading', () => {
    const { page, show, advance } = render();
    show({ subject: 'your overview', phase: 'retrying', retry: vi.fn() });
    advance(100);
    show({ subject: 'your budget', phase: 'loading' });
    advance(100);
    expect(page.querySelector('app-load-error')).toBeNull();
    expect(page.querySelector('[role=status]')?.textContent).toContain('your budget');
  });
});
