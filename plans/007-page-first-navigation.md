# Fish.app · Page first navigation and Water & fins on entry

**Historical plan.** The [current design](../DESIGN.md#silk-b-for-application-states) uses A for all page loads, including sign-in. The loading illustration and caption in B have been retired.

**Approved for Sol to implement locally.** Start from the current working tree on `336ca40`, including the uncommitted implementation of 001–006 and Budget work. Preserve unrelated changes. This plan replaces the old navigation and startup decisions in those plans. Follow [AGENTS.md](../AGENTS.md) and [DESIGN.md](../DESIGN.md#silk-b-for-application-states). No release requested.

The user likes the way components appear. The problem comes earlier. On a slow connection the old page sits still with a dotted underline, making a successful click feel ignored. The destination should start appearing as soon as the user chooses it. Budget is now included, with its current design and calculations intact.

## Approved interaction

| Event | Immediate response | While waiting | When ready |
| --- | --- | --- | --- |
| A · Navigate within the app | Move the solid selection and start showing the destination heading, even on the first download of a feature. | Sweep one fine line along the divider. Reserve missing values in the real page layout. Keep independent controls usable. | Stop the sweep on the first usable answer. Reveal each remaining answer in place. |
| A · Change a tab, month or currency | Keep the shared heading and unaffected controls fixed. Respect draft guards. | Apply the same treatment to the part that changed. | Show only results for the latest accepted selection. |
| B · Open the workspace | Announce loading once. Show the real page heading when known and a static divider. | After 145 ms show one centered Turn with moving water and fins and a short caption. | Fade the fish out and reveal content immediately. Switch to A if the user navigates elsewhere. |

The approved interactive study is `fish-navigation-prototype.html` beside `fish-navigation.mp4` in the conversation's local visualization folder. Replay A and B at 90, 650, 2,500 and 6,500 ms. The study uses synthetic screens and separate mode controls. Ship the automatic choice above. Budget extends the same direction to Plan and Actuals. Use Angular templates and real pending states in production. Never hide sample or previous financial values behind visual masks.

### Motion reference

- **A** Fade the departing content over 145 ms. Start the heading after 24 ms and fade it in over 180 ms. The outgoing fade and new heading overlap. Never wait for the exit, module or data before giving feedback. Keep the heading in position through activation and data arrival.
- **Divider** Use the existing edge below the title or tabs. Clip a 44% wide sweep to a 2 px pale lilac track (`#cfcfe6`). Use `linear-gradient(90deg, transparent, #7674a6 25%, #242235 75%, transparent)` with translateX from −88% to 226% in 1.45 s, repeating with `cubic-bezier(.4,0,.6,1)`. Fade in over 140 ms after 42 ms and out over 125 ms. Show it only while pending. No second animated rule at the section level.
- **Reservations** After 100 ms fade static lilac bars into their final positions over 170 ms. Stagger groups by 30 ms up to 60 ms. Use the existing pending amount styles and selection color. Reference sizes are .64em high, 4.3em wide for totals, 6.25rem for regular values and 9.5rem for text. Bound widths on small screens. Right-align numeric columns. Skip pending visuals that have yet to start when the data arrives.
- **B** Count 145 ms once from workspace entry, including bootstrap time. Fade Turn in over 170 ms and out from current opacity over 125 ms. Use the full 3∶2 artwork at `clamp(165px, 17vw, 210px)` wide. Center it below the rule with `clamp(34px, 8vh, 94px)` top space, a 9 px gap and a 550-weight caption at `clamp(18px, 1.45vw, 22px)`. Keep the existing 3.5 s sequence starting on the first drawable frame and the still fallback.
- **Results** Preserve the Fish.app ease-out and 200 ms summary and detail fades at 60 and 90 ms. If the layout is already visible, reveal only late values over 150–180 ms. No replay of visible groups or minimum display times. Focused content is immediately legible. Reduced motion uses static feedback and immediate results.

## Implementation order

Write a failing regression test for each behavior before changing it. Keep the app usable between steps. Paths below are relative to `src/app/` unless stated otherwise.

### 1. Separate workspace entry from navigation

- [ ] Trace `app.ts`, `app.html`, `app.scss`, `../index.html`, `auth/sign-in/sign-in.ts`, `auth/signed-in-layout.ts`, `shared/startup-read.ts`, `shared/page-read.ts` and `shared/page-status.ts`. Cover authenticated reload, direct deep links including Budget and first entry after sign-in. The previous successful navigation alone cannot identify entry after sign-in.
- [ ] Use one entry deadline across bootstrap, authentication, lazy code and first data. Keep the pre-JavaScript fallback accessible. Reveal no private information before authentication. Keep the same Turn instance and canvas when the route subject resolves. Avoid duplicate headings, status announcements or a second loading state underneath it.
- [ ] End B on the first usable result, confirmed empty state, terminal failure or user navigation. Do not restart it for retries, additional reads, back/forward or rapid reversals. Immediately clear private views on expiry, sign-out or owner change. Cancel obsolete callbacks and artwork work. Preserve the sign-out bridge and Waterline.

### 2. Make navigation visible before the network responds

- [ ] In the signed-in layout, reflect the latest destination from navigation start. A lightweight shared heading and divider can appear while lazy code downloads, then hand off in the same position to the real feature. Use the same visible titles as the page templates. Keep one main landmark, one accessible heading and one loading announcement. Apply visual selection immediately and reserve aria-current for the active route.
- [ ] Preserve the lazy route matching order in `app.routes.ts`. Draft guards must still catch edits made during downloads. Keep a guarded editor available while awaiting a leave decision and give immediate feedback at the navigation and divider. Never simulate guard approval. On cancellation restore the selection, focus, scroll and draft. On redirect, interruption or import failure clear pending state for the correct navigation ID only. Make late completions harmless.
- [ ] Keep valid links and controls usable. Use the existing `shared/page-heading.ts` focus behavior without a second focus move at data arrival. Do not steal focus from an action taken while waiting. Keep the pending area busy without silencing its status. Decorative bars and rules are inaccessible to assistive technology. Ensure no inert duplicate links enter the tab order.

### 3. Render real layouts during A

| Surface | Change and regression coverage |
| --- | --- |
| Overview | In `dashboard/overview/overview.html`, remove the all-or-nothing loading gate. Reserve summary, breakdown, monthly plan and Savings answers independently. Check View breakdown, Open plan, Last month and Actuals links. Preserve the confirmed first-use state. |
| Net worth | In `review/review.html` and `review/net-worth-details.html`, expose the title and safe actions early. Cover Manage balances, View history, return links, saved review and currency changes. Keep early chart preparation, verified points and local fallback. Never present a pending receipt as a new review. |
| Savings | Keep `budget/savings-page.html` and `budget/monthly-header.ts` stable for Activity and Emergency fund. The parent uses the child's read signal. Keep required children mounted as the snapshot and report resolve. In `budget/savings.html` and `budget/savings-report.html`, replace loading illustrations with in-place reservations. Preserve independent answers, error recovery and drafts. |
| Budget | In `budget/budget.html` and `budget/budget.ts`, lift the monthly header out of the loading gate. Preserve the accepted month and Plan/Actuals selection. Reserve Pay, Allocations and summary space on Plan and the real rows and chart area in `budget/actuals.html`. Do not mount editable placeholders or expose Copy or Save until the matching plan is known. Create a blank plan only on a successful missing-plan result. Check repeated month changes, guarded drafts, saves, conflicts, short viewports and the shared Savings report. |

Maintain distinct pending, failed, empty, unreported and zero states. Never infer a currency or show figures for a different month. Keep partial results and retry only failed reads. Preserve full-page Dive, the retry delay, Still for empty states, inline validation and save progress.

### 4. Delete superseded code and tests

- [ ] Remove frozen route snapshots from `app.config.ts`, `shared/page-transition.ts`, the signed-in layout and `shared/_page-motion.scss`. Remove unused view-transition selectors, snapshot waits, handoff offsets, dotted pending styles and bindings. Retain the component reveals.
- [ ] Remove the 1 s navigation fish, fallback caption layout, Budget-only 160 ms compact loader, obsolete Budget exclusions and unused inputs from PageStatus and callers. Check LoadError consumers before deleting compact styles. Preserve the independent 160 ms retry feedback.
- [ ] After migrating the last caller, remove loading-only branches, stroke, droplets, wake, trace and shown animations from `shared/silk-state.*` and `../styles.scss`. Audit silk-rule, read-label, startup-delay and local chart statuses. Keep structural dividers, empty artwork and meaningful local status text. Remove unused imports, timers, assets specific to dead paths and tests asserting old behavior. Check remaining references across the repo before deleting any shared asset.
- [ ] Update behavioral tests and current implementation docs. Keep artifact studies and previous review evidence historical. Do not ship the prototype.

## Acceptance and evidence

- [ ] Delay lazy code separately from API requests, including both delays together. Capture click, first feedback, first answer and final answer. At 90 ms see no flash of bars or fish. At 650, 2,500 and 6,500 ms see the destination before data and no Turn on A. B shows at most one continuous Turn. Check both sides of 100 and 145 ms. Repeat on every signed-in route, including Budget deep links and post-login entry.
- [ ] Test rapid changes and reversals, browser history, legacy Savings redirects, blocked navigation, editing during download, errors, retry, owner switch and sign-out. Check partial and out-of-order responses. No stale amounts, double announcements, stuck sweeps, hidden focus or late animation replays.
- [ ] Use synthetic data in Chromium and WebKit at 320, 390 and 1440 CSS px. Verify keyboard, touch, 200% zoom, reduced motion, forced colors and axe. Inspect normal speed and slowed playback. Capture a short before/after for review and distinguish emulation from device checks.
- [ ] With Node 24.15+ within 24.x run focused specs, `npm test -- --watch=false`, `npm run build` and `node scripts/verify-review-pointer.mjs` with the running local app and local Supabase. Record actual results, timing changes, evidence and any unverified cases here for review.

## Implementation and verification

- The signed-in shell shows the pending destination during lazy downloads. For pages with editable drafts, the solid underline and divider respond while the editor stays available until the leave guard accepts. Cancellation restores the active selection and keeps the draft.
- The workspace uses one Turn across bootstrap and the first usable read, including post-sign-in navigation and Budget deep links. The old browser snapshots, dotted selection, navigation Turn, compact Budget loader and section loading artwork are removed.
- Overview and Net worth keep their real page layouts while answers arrive. Budget keeps its month and tabs visible while the plan resolves. Savings preserves its independently useful report and editor.
- The production build and static output checks passed. All 228 unit tests in 33 files passed on Node 24.22.2.
- Chromium and WebKit passed 30 axe scans at 320, 390 and 1440 CSS px. The synthetic browser run covered 90 ms, 650 ms, 2.5 s and 6.5 s waits, delayed lazy downloads, post-login entry, reduced-motion Budget entry, and a Budget draft edited during a download. Dismissing the discard prompt preserved the draft.
- Browser checks used emulated viewports. Physical-device review and a frame-by-frame comparison remain open.
- The local Supabase Review regression passed in Chrome and WebKit, including pointer cancellation, invalid saves, keyboard focus, touch, balance updates and closure, and related balances workflows.
