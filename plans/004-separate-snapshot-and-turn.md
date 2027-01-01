# 004 — Separate the outgoing figures from the incoming fish

- **Status** TODO
- **Commit** `336ca40` plus the existing local working tree
- **Severity** HIGH
- **Category** Continuity and interruptibility
- **Estimated scope** 2–4 files, CSS and transition regression coverage
- **Dependencies** 002 for the outgoing snapshot and long-wait condition

## Problem

At 15.22 s the new fish and caption sit across the old Net worth graph. The same double exposure appears around 21.36 s and 24.72 s. The old page and incoming illustration use fast starts at the same instant.

`src/app/shared/_page-motion.scss:16–20`

```scss
::view-transition-old(fish-page) {
  animation: release-page 150ms var(--fish-ease-out) both;
  mix-blend-mode: normal;
  object-position: top;
}
```

`src/app/shared/page-status.ts:75–81`

```scss
    .turn {
      transition: opacity 200ms var(--fish-ease-out);
    }
    .turn.waiting,
    .turn.departing {
      opacity: 0;
    }
```

## Target

Keep the existing 150 ms snapshot release. For an actual outgoing snapshot yielding to an illustrated status, offset **only the illustration and its caption** by 60 ms, then fade in over 200 ms. The shared curve `var(--fish-ease-out)` is `cubic-bezier(0.23, 1, 0.32, 1)`. At 60 ms the outgoing snapshot has about 7.5% opacity left. The result should read as one continuous dissolve. The 60 ms offset is visual only. A result at any point renders immediately.

```scss
html:active-view-transition #main-content .turn.revealing:not(.waiting, .departing) {
  transition-delay: 60ms;
}
```

Scope this rule to `@media (prefers-reduced-motion: no-preference)` and to the actual snapshot handoff. Remove the delay on departure. During `prefers-reduced-motion: reduce`, skip the outgoing snapshot fade into Turn and use just the 125 ms still-image fade. Keep keyboard focus immediate.

## Repo conventions to follow

Use the existing CSS view-transition pseudo-elements and the interruptible class change in `src/app/shared/page-status.ts:119–134`. Preserve the 30 ms direct heading offset, 60 ms summary and 90 ms detail offsets in `src/app/shared/_page-motion.scss:58–75`. The navigation stays live and the outgoing capture stays pointer-transparent.

## Steps

1. In `src/app/shared/page-status.spec.ts` test the distinction between a snapshot releasing to a fish, an ordinary initial read, an already visible fish and a direct content swap. Include a read that finishes during the 60 ms offset. Use a browser capture for actual pseudo-element opacity since a DOM unit test cannot verify pixels.
2. Mark the incoming status `revealing` in `src/app/shared/page-status.ts` only for the transition from waiting to newly illustrated during a live outgoing capture. Use the snapshot signal from `src/app/shared/page-transition.ts`. Keep the normal startup, fallback caption with no snapshot, already visible Turn, error Dive, direct content and Budget paths independent. A class bound to the entire lifetime of a loading request cannot distinguish these cases.
3. Add the scoped rule in `src/app/shared/_page-motion.scss`. Resume the old snapshot at the reveal threshold immediately. Ensure the old snapshot has a finite release on success, failure and cancellation. When reduced motion is active, scope the zero-duration old release to the illustrated handoff. Keep the existing single 125 ms reduced opacity change.
4. In `src/app/shared/page-status.ts` retain the 125 ms exit with zero delay, reverse from current opacity and immediately make departing content inert. If interrupted before entry begins, remove the invisible status without painting it. Never let a queued entrance turn a completed wait visible. Confirm that the outgoing fish releases before the new summary becomes prominent. Do not defer interaction, labels or screen reader status.

## Boundaries

No financial blur, moving amounts, layout animation, duplicate DOM snapshots, JS sleep, dependency or artwork changes. Leave Budget and `src/app/budget/` alone. Keep keyboard and reduced-motion overrides, error transitions and any edits from 001–003. Flag material source drift.

## Verification

- [ ] With Node 24.15+ within 24.x run `npm test -- --watch=false --include=src/app/shared/page-status.spec.ts --include=src/app/shared/page-transition.spec.ts` and `npm run build`. Expect success.
- [ ] Run `npm start` against local synthetic data. Switch from a populated chart to Savings and a populated Overview to Net worth. Hold the new reads to the 1,000 ms threshold plus 20, 60, 100 and 500 ms. Check Chrome and WebKit at natural speed, then replay a recording at 10% and examine frames around the overlap. Compare with a fast direct swap, disabled View Transitions, reduced motion and keyboard navigation.
- [ ] Done when no outgoing figures or lines remain legible through the incoming illustration, no blank hold occurs and a result during the offset never flashes a fish. Verify stable focus, immediate header interaction and no retained transition after rapid redirects.
