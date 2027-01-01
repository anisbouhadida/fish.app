# 001 — Keep one fish through the first signed-in read

- **Status** TODO
- **Commit** `336ca40` plus the existing local working tree
- **Severity** HIGH
- **Category** Continuity and timing
- **Estimated scope** 5–7 files, one shell integration and its tests
- **Dependencies** None

## Problem

At 8.42–8.75 s on a signed-in reload the workspace fish disappears, the header stands alone for about 300 ms and the same fish returns for Overview. Angular replaces the two owners at different times. The startup time can be consumed on a null read before child activation. Confirm this path with a failing integration test.

`src/app/app.html:8–10` lives under the fallback for `routeReady()`.

```html
  <main class="app-shell startup-read">
    <app-page-status [read]="{ phase: 'loading', subject: 'your workspace' }" />
  </main>
```

`src/app/auth/signed-in-layout.ts:81–82`

```html
          <app-page-status [read]="page()?.pageRead?.() ?? null" [compact]="budget()" />
          <router-outlet (activate)="page.set($event)" (deactivate)="page.set(null)" />
```

`src/app/shared/page-status.ts:141–148`

```ts
      const subject = this.loading();
      const start = initial;
      initial = null;
      const illustrated = !!subject && !this.compact() && !this.errorSubject();
      const continuing = waitingForPage && illustrated;
      waitingForPage = illustrated;
      this.elapsedFor.set(null);
      if (!subject) return;
```

## Target

One startup deadline at `workspaceStart() + 300` ms. Announce the wait immediately. Keep the exact same Turn element, canvas, worker and status node until usable content or an error takes over. Change the caption once in place when the subject becomes known. Add the real header without moving the fish. Show ready content immediately even at 299 or 301 ms. Keep the original 200 ms entry and 125 ms exit using `var(--fish-ease-out)`, defined as `cubic-bezier(0.23, 1, 0.32, 1)`. With `prefers-reduced-motion: reduce`, use the still print and a single 125 ms fade. Keep keyboard focus immediately visible.

## Repo conventions to follow

Use Angular 22 signals, typed inputs and optional injection for the app-scoped handoff. Follow the app-local provider in `src/app/app.ts:8–19` and the inert leave handler in `src/app/shared/page-status.ts:119–134`. Keep lazy routes lazy. The top-level component must not import Auth or SignedInLayout at runtime.

## Steps

1. Extend `src/app/app.spec.ts` with a real App → SignedInLayout → synthetic lazy child. The child exposes a signal of type `PageRead | null`. Defer route resolution and its data independently. Use the mock session already in the spec and the timer pattern from `src/app/shared/page-status.spec.ts:6–29`. Capture the initial fish and assert node identity after activation. Also test activation at 210 ms with the result at 260 ms and at 450 ms. A subject change before the deadline must neither reveal early nor restart the wait.
2. Give the initial loading status one stable owner in `src/app/app.html` and `src/app/app.ts`. Keep it mounted outside the branch that inserts the skip link. Provide a small app-scoped startup state in `src/app/shared/startup-read.ts`. Represent waiting for the child separately from an activated child with a ready null read. Bind the active outlet's loading subject through a typed signal. Store only that subject and the initial deadline. End startup permanently on the first usable result, terminal error, public route, owner change or Budget activation. Keep route failure recovery via the existing startup error branch.
3. In `src/app/auth/signed-in-layout.ts`, connect the initial child to that state when present. Skip the local loading announcement while startup owns it. Hand errors, retries and all later reads to the existing owner-scoped PageStatus. Keep the actual outlet mounted throughout. Treat an activated component with no pageRead as ready. Preserve the standalone layout path for RouterTestingHarness without an App provider. Clear the connection on destruction and session loss.
4. In `src/app/shared/page-status.ts`, consume the initial deadline only for the first applicable loading read. Keep an unexpired deadline when the subject changes. When already illustrated, update the text without recreating the view. On completion pass null through the leave handler before removing any enclosing host. Never carry an expired startup deadline to another visit.
5. In `src/styles.scss:148–151,168–194`, preserve the existing header reservation and artwork dimensions. During the handoff the startup layer must be out of flow and pointer-transparent, aligned at the original document position. Before activation it owns the main landmark. Once the routed main exists use a labelled status region for the temporary layer and a single routed main with the live skip target. Avoid a second visible heading or an empty spacer in normal flow. Do not cover the header at narrow widths.

## Boundaries

Keep the pre-JavaScript status and the unavailable-page reload pose in `src/index.html`. Preserve the initial direct-load Tab order and subsequent heading focus in `src/app/shared/page-heading.ts`. Preserve Budget’s compact still, 160 ms wait and existing routes. No changes under `src/app/budget/`, dependencies, data caching, worker drawing edits or saved session details. Preserve unrelated local edits. Flag material source drift before changing the affected design.

## Verification

- [ ] Run `npm test -- --watch=false --include=src/app/app.spec.ts --include=src/app/shared/page-status.spec.ts --include=src/app/auth/signed-in-layout.spec.ts` and `npm run build` under Node 24.15+ within 24.x. Expect success.
- [ ] With `npm start` and a synthetic signed-in session, disable cache, reload directly into /, /review and /savings. Delay route code 4 s and data another 700 ms. Record normal speed, inspect frames at 10% speed and check the fish position across header insertion at 320, 390 and 1440 CSS px. Test reduced motion, sign-in redirect, startup failure, retry and a redirect to Budget.
- [ ] Done when no presented frame between the two labels loses the visible illustration, the canvas survives, only one live status announces this wait, and early results never mount a fish. Verify one main landmark, keyboard focus and zero axe violations throughout.
