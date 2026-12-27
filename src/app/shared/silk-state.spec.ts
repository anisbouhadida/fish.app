import { DeferBlockBehavior, DeferBlockState, TestBed } from '@angular/core/testing';
import { SilkState } from './silk-state';

describe('SilkState', () => {
  it('shows the same decorative pose for each state and keeps the wake exclusive to loading', async () => {
    TestBed.configureTestingModule({ deferBlockBehavior: DeferBlockBehavior.Playthrough });
    const fixture = TestBed.createComponent(SilkState);
    const host: HTMLElement = fixture.nativeElement;
    for (const [state, pose] of [
      ['empty', 'still'],
      ['error', 'dive'],
      ['loading', 'turn'],
      ['error', 'dive'],
    ]) {
      fixture.componentRef.setInput('state', state);
      await fixture.whenStable();
      if (state === 'loading') {
        const [block] = await fixture.getDeferBlocks();
        await block.render(DeferBlockState.Complete);
      }
      const art = host.querySelector('img')!;
      expect(art.getAttribute('src')).toBe('silk-' + pose + '.webp');
      expect(art.alt).toBe('');
      expect(art.closest('[aria-hidden=true]')).not.toBeNull();
      expect(host.querySelectorAll('svg')).toHaveLength(state === 'loading' ? 1 : 0);
      expect(host.querySelectorAll('img')).toHaveLength(1);
    }
    fixture.componentRef.setInput('illustrated', false);
    await fixture.whenStable();
    expect(host.querySelector('img,svg,.print')).toBeNull();
  });

  it('submerges only a loaded error illustration on retry, then clears it on a fast success', async () => {
    TestBed.configureTestingModule({ deferBlockBehavior: DeferBlockBehavior.Manual });
    const fixture = TestBed.createComponent(SilkState);
    const host: HTMLElement = fixture.nativeElement;
    fixture.componentRef.setInput('state', 'error');
    fixture.detectChanges();
    const [error] = await fixture.getDeferBlocks();
    await error.render(DeferBlockState.Complete);
    const tail = host.querySelector('img')!;
    tail.dispatchEvent(new Event('load'));
    fixture.detectChanges();
    expect(tail.classList.contains('shown')).toBe(true);
    fixture.componentRef.setInput('state', 'loading');
    fixture.detectChanges();
    expect(host.querySelector('.submerge')?.getAttribute('src')).toBe('silk-dive.webp');
    expect(host.querySelector('svg')).toBeNull();
    fixture.componentRef.setInput('state', 'empty');
    fixture.detectChanges();
    expect(host.querySelector('img')).toBeNull();
    const [empty] = await fixture.getDeferBlocks();
    await empty.render(DeferBlockState.Complete);
    expect(host.querySelector('img')?.getAttribute('src')).toBe('silk-still.webp');
  });

  it('reserves space before fetching the turning fish', async () => {
    TestBed.configureTestingModule({ deferBlockBehavior: DeferBlockBehavior.Manual });
    const fixture = TestBed.createComponent(SilkState);
    fixture.componentRef.setInput('state', 'loading');
    fixture.detectChanges();
    const host: HTMLElement = fixture.nativeElement;
    expect(host.querySelector('.print')).toBeTruthy();
    expect(host.querySelector('img,svg')).toBeNull();
    const [block] = await fixture.getDeferBlocks();
    await block.render(DeferBlockState.Complete);
    expect(host.querySelector('img')?.getAttribute('src')).toBe('silk-turn.webp');
  });
});
