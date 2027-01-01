import type { AnimationCallbackEvent } from '@angular/core';

// Retire only what was on screen. Angular can remove a reservation before
// its delayed entrance, or replace it immediately with usable values.
export function retireLoading({ target, animationComplete }: AnimationCallbackEvent) {
  if (
    !(target instanceof HTMLElement) ||
    !window.matchMedia?.('(prefers-reduced-motion: no-preference)').matches
  ) {
    animationComplete();
    return;
  }
  const line = target.classList.contains('waterline');
  const art = target.parentElement?.querySelector('app-load-error:not(.recovered) .art');
  if (!line && !art) {
    animationComplete();
    return;
  }
  target.inert = true;
  target.classList.add('retiring');
  const style = getComputedStyle(target);
  const opacity = Number(style.opacity);
  if (!opacity) {
    animationComplete();
    return;
  }
  const easing = style.getPropertyValue('--fish-ease-out').trim();
  let frames: Keyframe[] = [{ opacity, easing }, { opacity: 0 }];
  let duration = 125;
  if (line && art) {
    // The canvas surface is at row 341 of the 440px print. Measure once
    // so a wrapped heading or month selector doesn't change the landing.
    const from = target.getBoundingClientRect();
    const to = art.getBoundingClientRect();
    if (from.width && to.width) {
      const distance = to.top + to.height * (341 / 440) - from.top;
      const transform = `translateY(${distance}px) scaleX(${to.width / from.width})`;
      frames = [
        { transform: 'none', opacity, easing: 'cubic-bezier(0.4, 0, 0.2, 1)' },
        { transform, opacity: opacity * 0.65, offset: 0.72 },
        { transform, opacity: 0 },
      ];
      duration = 180;
    }
  }
  const fade = target.animate(frames, { duration, fill: 'forwards' });
  void fade.finished.then(animationComplete, animationComplete);
}
