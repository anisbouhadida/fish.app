# 006 — Keep sign-out continuous and reveal Waterline after decode

- **Status** TODO
- **Commit** `336ca40` plus the existing local working tree
- **Severity** MEDIUM
- **Category** Continuity, privacy and accessibility
- **Estimated scope** Two slices of 3–5 files each
- **Dependencies** Check the signed-in layout changes from 001 and 002. The artwork change is independent.

## Problem

At 27.0–27.52 s the window goes blank after sign-out. The Sign in form then appears beside a flat panel and the image pops in around 28.18 s. Private content must disappear as soon as the session ends. The interval until the lazy public route mounts needs a safe visual state.

`src/app/auth/signed-in-layout.ts:104–108` follows the session check on line 21.

```ts
    effect((onCleanup) => {
      if (!this.auth.session()) void this.router.navigateByUrl('/sign-in');
      // Discard the visual snapshot with the previous owner's private views.
      onCleanup(() => transition.cancel());
    });
```

`src/app/app.routes.ts:32–35`

```ts
    path: 'sign-in',
    title: 'Sign in · Fish.app',
    canActivate: [signedOutGuard],
    loadComponent: () => import('./auth/sign-in/sign-in').then((module) => module.SignIn),
```

`src/app/auth/sign-in/waterline.ts:24–28`

```html
        alt=""
        priority
        (load)="onLoad()"
      />
      <canvas #water [width]="width" [height]="height" hidden></canvas>
```

## Target

While the sign-out request runs, preserve the focused button and the existing “Signing out…” feedback. Prepare the sign-in module and public artwork in parallel. On loss of session immediately destroy the private page, drafts, navigation and snapshots. Paint a public Fish.app brand and the sign-in layout’s lilac panel while the public route resolves. Let the form work immediately on mount. Reveal the decoded image and its reflection as one unit over 200 ms with `var(--fish-ease-out)` = `cubic-bezier(0.23, 1, 0.32, 1)`. For `prefers-reduced-motion: reduce`, use a 125 ms opacity change and a still photograph.

## Repo conventions to follow

Use `app-brand` from `src/app/shared/brand.ts`, the existing public layout in `src/app/auth/sign-in/sign-in.scss:1–32` and the responsive Waterline host in `src/app/auth/sign-in/waterline.scss:1–17,34–79`. Preserve the matte #d9d9fb, the existing 50% desktop split and the phone breakpoint at 52rem or aspect ratio up to 4/3. Keep the real image in NgOptimizedImage. Preserve `src/app/auth/sign-in/waterline-ripple.ts:14–15` with 2,100 ms arrival and 1,500 ms submission ripples, restricted to the reflection.

## Steps

### A. Bridge the lazy public route safely

1. In `src/app/auth/signed-in-layout.spec.ts` defer the sign-in route import while ending the mock session. Assert that the private fixture, draft controls and old screenshot are immediately absent. Check the public status, one main landmark and an operable skip link. Cover explicit sign-out, expiry, rejection, retry, account switch and double activation.
2. Extract the sign-in import into `src/app/auth/load-sign-in.ts` and reuse it from `src/app/app.routes.ts` and `src/app/auth/signed-in-layout.ts:110–120`. Keep the route lazy and guard intact. On an accepted sign-out press start a best-effort import and preload the same public `waterline.jpg` URL from the document base, once, without awaiting either. Use a deduplicated image preload link or equivalent browser hint. Deprioritize the photo relative to the route. Ignore speculative fetch failures, release rejected promises and retain the existing sign-out error path. Never gate auth on art or code.
3. In the session-null branch of `src/app/auth/signed-in-layout.ts` render a minimal public waiting view with brand, neutral panel and one `main#main-content` with `tabindex="-1"` and a polite “Opening sign in…” status. Share the necessary public layout rules via a scoped Sass partial with the sign-in view. Keep the same brand and panel geometry when the route replaces the waiting view. Hide the decorative area under the same forced-colors and compact viewport conditions. Do not clone the form or capture the departing private screen. Cancel active page transitions and dispose of startup status on session loss or owner change.
4. Handle failure of the actual public navigation separately from failure to sign out. Keep a safe public retry if the sign-in module fails after session loss. Offer “Try again” to reload the public sign-in route if the failed import is cached. Ignore stale completion after the user or route changes. A failed sign-out with the same live session still leaves the original button focused and eligible for retry.

### B. Fade in the approved photograph

5. In `src/app/auth/sign-in/waterline.ts:18–29,47–58` add a ready signal and bind it on the existing wrapper that contains the image and canvas. After load await `image.decode()` when supported. Guard against destruction and repeat callbacks. On decode rejection with a usable loaded image keep the static print. On genuine image failure leave a clean matte without a broken image icon. Preserve canvas failure handling and make the form independent of these operations.
6. In `src/app/auth/sign-in/waterline.scss` set `.artwork` to opacity 0 until ready and opacity 1 afterwards. Transition only opacity for 200 ms on the shared curve. Use 125 ms under reduced motion with enough specificity to override `src/styles.scss:366–374`. Keep the underlying panel and brand visible. Play the arrival ripple once as the decoded image becomes visible. A submission during decode takes precedence and must never wait for its ripple. Preserve the original mask, size, crop and canvas alignment.
7. Extend `src/app/auth/sign-in/sign-in.spec.ts:65–98` with delayed decode, cached load, blocked artwork, decode rejection, failed canvas, reduced motion, early submission and destruction before decode. Check that a late callback cannot restart animation after navigation.

## Boundaries

No changes to Supabase, session lifetime, guards, login validation, credentials, owner isolation, Budget pages or their loading behaviour. Do not hold a snapshot or store private data for continuity. No new artwork, dependencies, preloads at unrelated startup or transfer of the public form into the authenticated bundle. Preserve earlier shell changes and flag material drift.

## Verification

- [ ] On Node 24.15+ within 24.x run `npm test -- --watch=false --include=src/app/auth/signed-in-layout.spec.ts --include=src/app/auth/sign-in/sign-in.spec.ts --include=src/app/app.spec.ts` and `npm run build`. Expect successful tests and a lazy sign-in module.
- [ ] Using `npm start`, a synthetic local session and empty cache, separately delay sign-out, the public route module and the image by 2 s. Block each request in a separate attempt. Inspect recordings at normal speed and 10% speed on desktop and phone. Verify immediate keyboard input, 200% zoom, forced colors, reduced motion, focus, no duplicate artwork transfer and zero axe violations.
- [ ] Done when no presented frame after session removal shows private content or a blank viewport, the brand holds position, the photograph arrives smoothly and the form works before artwork arrives or when it fails.
