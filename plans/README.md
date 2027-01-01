# Fish.app · Motion handoff for Sol

**Current loading behavior** follows [DESIGN.md](../DESIGN.md#silk-b-for-application-states). Use page-first loading everywhere, including after sign-in and on Budget. [Plan 007](007-page-first-navigation.md) records the earlier comparison. Its separate loading illustration and caption have been retired.

## Earlier motion review · 001–006

**Implemented locally.** This handoff records all six improvements and the three opportunities from the motion review.

The baseline is the **working tree on `336ca40`**, including local files that are absent from that commit. Preserve those changes. The cited snippets reflect that tree before the implementation steps. Do not replace it with a clean checkout. The six plans contain the implementation targets, files, tests and completion criteria. The implementation is in the working tree.

### Previous execution order

| Order | Plan | Severity | Dependency | Status |
| --- | --- | --- | --- | --- |
| 1 | [001 · Keep the startup fish mounted](001-continuous-startup.md) | High | None | Implemented |
| 2 | [003 · Start water and fins on the first drawable frame](003-start-on-first-frame.md) | High | Verify with 001 | Implemented |
| 3 | [002 · Make navigation respond immediately and reduce repeated loaders](002-navigation-feedback.md) | High | 001 | Implemented |
| 4 | [004 · Separate the departing page and arriving fish](004-separate-snapshot-and-turn.md) | High | 002 | Implemented |
| 5 | [005 · Stabilize partial answers and prepare the chart early](005-progressive-results.md) | Medium | Check with 002 and 004 | Implemented |
| 6 | [006 · Bridge sign-out and fade in Waterline](006-sign-out-and-waterline.md) | Medium | Integrate with 001 and 002 | Implemented |

Keep related edits together in this order because 001, 002, 003 and 004 share PageStatus. Follow the [repository guidance](../AGENTS.md), [iteration handoff](../docs/next-iteration-handoff.md) and [design system](../DESIGN.md). Use Angular 22 standalone components, typed signals, existing CSS tokens and the approved artwork. Write a failing regression test before each fix. Record observations and verification beside each checkpoint. If preceding plans have moved the cited lines, follow the corresponding code and preserve the earlier changes.

## What should feel different

- **Startup** gives immediate accessible feedback. After 300 ms the illustration can appear once, remaining in place while the header and updated caption arrive. Its 3.5 s motion begins on the worker’s first drawable frame. It can settle naturally or yield to content at any time.
- **Within the app** the selected destination responds at once. Brief waits go straight to the new page. Start by testing a 1,000 ms threshold for showing the full illustration during an eligible section change, measured from the destination read. Navigation and usable results are never delayed. At a sustained wait, separate the old page and new illustration by a 60 ms visual offset.
- **Partial results** appear independently in their final positions. Use static lilac placeholders. Prepare chart code alongside the Net worth data. A visible extra loading message should be rare.
- **Sign-out** clears all private content immediately at session loss. The branded public layout holds the space for Sign in. The form is usable even with a slow or unavailable photograph.
- **Budget** retains its page, links, behaviour, 160 ms compact still and existing transitions. Do not edit `src/app/budget/`. Test Savings through the shared shell. Preserve Budget’s existing uncommitted work. Keep the monthly summary on Overview untouched.

The 1,000 ms visibility threshold and 60 ms overlap adjustment are proposed tuning values. Check them against real browser frames. Do not add minimum dwell times. If an interrupted or borderline request still flashes, adjust the presentation and record the reason. Keep numbers, navigation and focused controls steady. No new dependencies, backend work, hosted changes or release actions.

## Checkpoints and evidence

Use synthetic local data only. The reference recording is the 17.13.09 capture from 29 December, lasting 30.77 s. Recreate the timing locally without copying the recording, real balances, credentials or session data into the repo. The first run must include delayed code, images and worker loading as well as API delays.

### A · Reload and artwork

- [ ] Reproduce 8.42–8.75 s with a signed-in hard reload, empty cache, slow lazy route and delayed first read. Check the original fish node and canvas, a single announcement, the live header, late artwork, motion preference changes and interruption. Include a direct deep link, public redirect and an initial route failure.
- [ ] Verify 001 and 003 with focused tests and build. Record the total number of illustrated entrances, first-frame behaviour and any unsupported browser fallback.

### B · Navigation and visual continuity

- [ ] Replay the seven changes from 12–25.2 s starting on Overview. Visit Net worth → Savings → Overview → Net worth → Overview → Savings → Net worth. Repeat with 80, 700 and 4,000 ms waits, then immediately around the 1,000 ms threshold. Delay the lazy module separately. Include redirects, rapid reversals, keyboard focus, cancelled drafts, failures, retry and a browser without native View Transitions.
- [ ] Verify 002 and 004 with focused tests and build. Count illustrated appearances for each run. Check that the old chart is never legible under the fish, no blank hold appears, and controls remain available when ready. Confirm an unchanged Budget visit.

### C · Partial data, privacy and final regression

- [ ] Reproduce the partial chart at 12.8–14.1 s and late Overview answer at 18.35–18.85 s. Compare chart fetch start to data completion. Test slow, empty, partial and failed results and retry. Reproduce the 27–28.2 s sign-out sequence with separate delays for auth, module and image. Check an expired session and owner switch.
- [ ] Run the focused 005 and 006 checks, then `npm test -- --watch=false` and `npm run build` with Node 24.15+ within 24.x. Run `node scripts/verify-review-pointer.mjs` against local Supabase and the running local app. Use the existing external Playwright and axe paths when needed. Record which checks ran, pass counts and any remaining limitations.
- [ ] Review desktop and phone in Chromium and WebKit at normal speed, then replay at 10% and inspect transition frames. Cover 320, 390 and 1440 CSS px, 200% zoom, touch, keyboard, reduced motion, forced colors, single main and live regions, and zero axe violations. Distinguish physical device checks from emulation. Capture synthetic before/after evidence for review.
- [ ] Update the statuses above with evidence. Summarize the final timings, any tradeoffs and unresolved checks for independent review. No release was requested.

## Implementation verification

- The signed-in reload, illustration threshold and sign-out bridge have regression tests. All 231 tests passed in 33 files. The production build and static output checks passed.
- Chromium and WebKit passed synthetic browser scenarios at 390 and 1440 CSS px. The startup fish survived the real route handoff, a delayed worker still drew its first frame, short navigation skipped the fish, and the public sign-out surface covered a delayed route. All 16 axe scans across both engines passed.
- Both engines verified that chart code starts during the data wait, the pending plot uses a single status, the navigation fallback works without View Transitions, and reduced motion leaves both fish still. The sign-in form accepted input before the delayed Waterline photo appeared.
- In Chromium’s sampled frames, the old page was below 6% opacity when the fish first became visible. Reduced-motion content arrives at full contrast immediately, with brief fades reserved for decorative artwork.
- The full Review pointer regression, including axe, passed against local Supabase in Chrome and WebKit at 320, 375, 768 and 1440 CSS px. It also covered save, closure and related balances. Browser checks used emulated viewports and touch.
- The navigation illustration threshold is 1,000 ms from the destination read. The 60 ms offset applies only to an illustrated entrance with an outgoing snapshot. Cold startup keeps its original 300 ms threshold.
