# 002 — Acknowledge navigation immediately and reserve Turn for long waits

- **Status** TODO
- **Commit** `336ca40` plus the existing local working tree
- **Severity** HIGH
- **Category** Purpose, frequency and interruptibility
- **Estimated scope** Two slices of 3–5 files each
- **Dependencies** 001 for distinguishing startup from subsequent reads. Coordinate the snapshot release with 004.

## Problem

Between 12 and 25.2 s the recording shows seven full-page fish appearances. At 21.35–21.79 s and 24.72–25.26 s a destination is nearly ready when the illustration enters. The destination link can already look selected above the previous page, with no indication of a pending change during an earlier lazy download.

`src/app/auth/signed-in-layout.ts:38–39`

```html
            <a routerLink="/review" routerLinkActive="active" ariaCurrentWhenActive="page"
              >Net worth</a
            >
```

`src/app/shared/page-status.ts:152–156`

```ts
      // A second navigation interrupts the old snapshot. Carry a visible
      // Turn forward, or start its entrance instead of leaving an empty main.
      if (continuing) this.startedAt = Math.min(now, this.startedAt);
      else this.startedAt = (resume ? start : now) + (illustrated ? 300 : 160);
      const delay = this.startedAt - now;
```

`src/app/shared/_page-motion.scss:23–25`

```scss
html:has(#main-content .turn.waiting)::view-transition-old(fish-page) {
  animation-play-state: paused;
}
```

## Target

Use immediate, stationary feedback in the existing header. For a switch between signed-in sections use **1,000 ms from the start of the destination data read** as the first threshold to test for the illustration. This is a proposed visibility threshold based on the short repeats in the recording. Never add a timer to navigation or data delivery.

| State | Presentation |
| --- | --- |
| Link press or navigation started | Show a pending underline on the intended link immediately. Keep the current route accessible and its draft guard active while code loads. |
| Destination loading for 0–999 ms | Show one live loading status. Keep the inert outgoing snapshot where available, with a live header. A usable result goes directly to content. |
| Still loading at 1,000 ms | Release the snapshot into a single illustrated Turn. A second navigation updates any already visible Turn in place. |
| Success, error, cancellation or supersession | Settle to the current route or newest pending target immediately. Cancel obsolete timers and announcements. |

Startup and first authenticated entry keep 300 ms, including direct deep links. In-page edits, month and currency changes, same-URL navigation, retry and error illustrations keep their existing treatment. Budget keeps its compact 160 ms status and existing navigation styling.

## Repo conventions to follow

Reuse the 3 px reserved border in `src/app/auth/signed-in-layout.scss:15–28`. Show a dotted line in `var(--fish-ink)` for pending and the existing solid border for active, with no extra horizontal space. Do not change font weight on press. Keep `aria-current="page"` tied to active routing. Use signals and the existing Angular Router with `withViewTransitions` in `src/app/app.config.ts:9–16`. Keep the 200 ms content fade and 125 ms exit on `var(--fish-ease-out)` = `cubic-bezier(0.23, 1, 0.32, 1)`. Keyboard feedback is immediate. Under `prefers-reduced-motion: reduce` use a static line, still print and a single 125 ms content fade.

## Steps

### A. Give the destination immediate feedback

1. In `src/app/auth/signed-in-layout.spec.ts`, hold a lazy navigation open before activation. Assert a pending destination with the previous link still current. Test guard denial, failed import, back/forward, supersession and final success. Inspect the label and highlight after each signal update.
2. In `src/app/auth/signed-in-layout.ts`, derive the pending section from the router's current navigation URL, using the first primary segment for `/`, `/review` and `/savings`. Use the redirected URL when available. Carry pending feedback after activation with the active child's loading read. Filter out in-place updates and routes to or from Budget. Track navigation identity so a cancelled older operation cannot clear a newer one. Clear on failure, success, sign-out and owner switch.
3. Add scoped `:active` and `.pending` styling to the three eligible anchors in `src/app/auth/signed-in-layout.scss`. Use class bindings, preserve outline and pointer hit area. Style the pending destination distinctly from the final bold underline while the previous page is visible. Keep exactly one truthful current link. Avoid layout shifts as weight changes by reserving the final label width if necessary. No animation or continuously travelling progress line.

### B. Separate short section changes from startup

4. In `src/app/shared/page-status.spec.ts`, cover the navigation delay at 299, 300, 700, 999 and 1,000 ms, success at 1,001 ms, plus interruption both before and after reveal. Test app startup at 300 ms and preserve the existing compact Budget assertions. Add snapshot cancellation coverage in `src/app/shared/page-transition.spec.ts`.
5. Pass the timing mode from the signed-in shell to `src/app/shared/page-status.ts` as a typed input with first-read behaviour by default. Latch the mode when a new wait starts. Use the section identities already in `src/app/shared/page-transition.ts:6–11` for qualifying changes, independent of browser support for snapshots. Keep one absolute deadline for a contiguous wait. An interruption must not force an invisible Turn to mount early. A visible Turn must not restart. Test that a result before the deadline creates neither a new image nor worker.
6. In `src/app/shared/page-transition.ts:18–40`, expose whether this navigation actually has a usable outgoing snapshot. Clear it on skip, rejection, cancellation, completion and session changes, checking transition identity. If there is no snapshot or it disappears early, show a static accessible destination caption in the reserved status area immediately for a pending section change. Use the existing `Loading {{ request.subject }}…` text only once, with the same reserved art space and no second live region. Insert Turn above it only at the deadline. Avoid an empty main in browsers without View Transitions. Keep native snapshots inert and header links operable.
7. Update only the relevant non-Budget guidance in `DESIGN.md:190,202–206` with the tested threshold and interruption rules. Distinguish the lazy download from the data wait. Preserve the existing route matching and unsaved draft checks in `src/app/app.routes.ts:41–43`.

## Boundaries

No edits under `src/app/budget/`, to Budget’s link or routing, to financial data access, history, draft guards or error retries. No financial caches, cloned controls, fake progress percentages, new dependencies or blocking navigation promises. Keep existing unrelated work and the startup changes from 001. Flag material drift in the target code.

## Verification

- [ ] On Node 24.15+ within 24.x run `npm test -- --watch=false --include=src/app/auth/signed-in-layout.spec.ts --include=src/app/shared/page-status.spec.ts --include=src/app/shared/page-transition.spec.ts --include=src/app/app.spec.ts` and `npm run build`. Expect success.
- [ ] With `npm start` and synthetic fixtures repeat Overview → Net worth → Savings → Overview seven times. Delay a lazy module by 2 s separately from data reads of 80, 700, 999, 1,001 and 4,000 ms. Check at 100% and 10% speed on phone and desktop, with View Transitions enabled and unavailable, with reduced motion, keyboard and touch. Navigate again during each phase. Cancel leaving a dirty edit.
- [ ] Done when every attempted switch has immediate feedback, 700 ms returns go straight to content without an illustrated interlude, long waits show one Turn, no retired request wins and the active link and focus settle correctly. Record observed counts and flag any lingering flashes near the threshold. Verify axe and unchanged Budget behaviour.
