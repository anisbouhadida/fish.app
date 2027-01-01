# 003 — Start fin and water motion on the first drawable frame

- **Status** TODO
- **Commit** `336ca40` plus the existing local working tree
- **Severity** HIGH
- **Category** Timing and performance
- **Estimated scope** 3 implementation files and 1–2 tests
- **Dependencies** Can run independently. Apply after 001 to test the shared startup lifetime.

## Problem

During the long workspace wait at 3.8–8.4 s, most sampled frames show very little movement. Slow art or worker downloads can use up part or all of the 3.5 s animation. The video alone cannot establish how much time each resource consumed.

`src/app/shared/fish-turn.ts:45–49`

```ts
  protected async animate(print: HTMLImageElement, canvas: HTMLCanvasElement) {
    const motion = window.matchMedia?.('(prefers-reduced-motion: no-preference)');
    if (!motion?.matches || !canvas.transferControlToOffscreen || document.hidden) return;
    const start = performance.timeOrigin + this.startedAt();
    if (performance.now() - this.startedAt() >= 3500) return;
```

`src/app/shared/fish-turn.worker.ts:22–31`

```ts
  const render = turn(ctx, data.image);
  let first = true;
  function draw() {
    const t = (performance.timeOrigin + performance.now() - data.start) / 1000;
    if (t >= 3.5) {
      postMessage('settled');
      return;
    }
    render(t);
    if (first) postMessage('playing');
```

## Target

The worker owns the visual clock. Frame one draws the original pose at exactly zero elapsed seconds after image decode and mesh preparation. The existing motion rises over 0.4 s, settles from 2.22 to 3.5 s, and ends on the print. The two ripples retain their starts at 0.44 and 1.69 s. No looping, extra amplitude, replay on caption change or minimum visible time. Use this timing inside the worker.

```ts
  let firstFrame: number | undefined;
  function draw(now: number) {
    firstFrame ??= now;
    const t = (now - firstFrame) / 1000;
```

## Repo conventions to follow

Follow the static-first fallback in `src/app/shared/fish-turn.ts:9–19,52–85`. Keep the canvas off the Angular thread and use the existing worker requestAnimationFrame callback. Preserve opacity-only entry at 200 ms and exit at 125 ms with `var(--fish-ease-out)` = `cubic-bezier(0.23, 1, 0.32, 1)`. Under `prefers-reduced-motion: reduce`, use the still image and 125 ms opacity feedback with no worker.

## Steps

1. Add `src/app/shared/fish-turn.spec.ts`. Mock matchMedia, bitmap creation, transfer and Worker. Delay the image load by 4 s. Assert that a still-pending visible wait starts a single worker and the print stays until its playing message. Test destroy during decode, motion preference changes, worker errors and a result that arrives before the image.
2. In `src/app/shared/page-status.ts:47`, replace the FishTurn binding with `<app-fish-turn />`. Keep the delay clock internal to PageStatus. Remove the timing input and early elapsed-time exit in `src/app/shared/fish-turn.ts:39,48–49`. Send only `{ surface, image }` and the existing transfer list at line 82. Guard all asynchronous stages against destruction, hidden documents and reduced motion. Close a bitmap whose ownership was never transferred.
3. Remove `start` from the worker message in `src/app/shared/fish-turn.worker.ts:13–17`. Use the callback timestamp above after `turn(ctx, data.image)`. Keep the single playing acknowledgement after the first draw. At 3.5 s send settled once and schedule no more frames. Preserve the existing transfer, cleanup and fallback on unsupported canvas or failed worker.
4. Exercise the worker with a controlled frame timeline in a focused test or browser harness. Start with an arbitrary late timestamp, sample again at +440, +1690, +3499 and +3500 ms. Check zero initial phase, changing fin and reflection frames, stable head, settlement and termination. Account for cleanup during the parent’s exit so a cleared canvas cannot flash.

## Boundaries

Leave the mesh, approved artwork, palette, head mask, ripple equations, error Dive, sign-in Waterline and Budget untouched. Do not warm the worker for brief requests, add dependencies or hold results to finish the sequence. Preserve any timing changes from 001. Flag material source drift.

## Verification

- [ ] Run `npm test -- --watch=false --include=src/app/shared/fish-turn.spec.ts --include=src/app/shared/page-status.spec.ts` and `npm run build` with Node 24.15+ within 24.x. Expect success.
- [ ] Run `npm start` locally with synthetic data. Delay the image, then separately delay the worker by 4 s while keeping the read pending for 9 s. Inspect the recorded first and last frames at 10% playback in Chrome. Test WebKit with and without worker support. Toggle reduced motion and background the tab mid-turn.
- [ ] Done when every supported long wait starts from rest once, the visible print survives loading and worker failure, and the destination can interrupt at any point without a jump, an empty canvas or a surviving worker.
