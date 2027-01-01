# 005 — Reveal each late result in place and prepare the chart early

- **Status** TODO
- **Commit** `336ca40` plus the existing local working tree
- **Severity** MEDIUM
- **Category** Performance, continuity and accessibility
- **Estimated scope** Two slices of 3–5 files each
- **Dependencies** Independent of 001–004. Verify inside the finished navigation flow.

## Problem

At 12.8–14.1 s, Net worth appears with a blank chart, then a loading message, then the plot. At 18.35–18.85 s Overview also shows a brief status after its page reveal. The chart import starts only after points exist. Two different places in the deferred template can announce the same loading state.

`src/app/review/net-worth-details.ts:67–71`

```ts
  protected readonly chart = resource({
    params: () =>
      this.view() === 'breakdown' && this.worth.chartPoints().length ? true : undefined,
    loader: ({ previous }) => loadChart(previous.status === 'error'),
  });
```

`src/app/review/net-worth-details.html:91–96`

```html
              } @else {
                <p class="chart-placeholder full" role="status">Loading chart…</p>
              }
            } @placeholder {
              <p class="chart-placeholder full" role="status">Loading chart…</p>
            }
```

`src/app/dashboard/overview/overview.html:32–33`

```html
      @if (worth.history.isLoading()) {
        <div class="read-status"><p role="status" class="read-label">Loading net worth…</p></div>
```

## Target

Make the first usable answer available at once. Fetch the chart code concurrently with breakdown data and draw only once the plot is visible and has data. Where figures are pending, reserve their real footprint and show quiet static bars immediately when the surrounding section is revealed. Keep a single accessible status per pending region. Only expose the secondary loading text visually after 1,000 ms of uninterrupted waiting in that region. New values fade in independently over 150 ms. Keep the existing 200 ms chart fade. All fades use `var(--fish-ease-out)` = `cubic-bezier(0.23, 1, 0.32, 1)`. For `prefers-reduced-motion: reduce` keep a single 125 ms opacity change without staggering. Focused elements appear immediately.

## Repo conventions to follow

Reuse `src/app/shared/pending-amount.ts:4–23`, a decorative 4.5em × 0.7em bar in `var(--fish-selection)` (#dcddf3) with a forced-colors outline. Preserve the headline space from `src/app/dashboard/overview/overview.scss:161–169` and `src/app/review/net-worth-details.scss:22–25`. Preserve 13rem chart height, 11rem at widths up to 47.5rem and the existing 1.25rem date allowance for one point. Keep the fallback table and the explicit chart retry safeguards in `src/app/review/net-worth-details.ts:18–41`.

## Steps

### A. Prepare the lazy chart during data loading

1. Extend `src/app/review/review.spec.ts` with deferred positions and history, then a separately controlled module promise. Check import start before any evidence of points, no blocking of the main read, reuse of an in-flight load and a failed speculative import followed by explicit recovery.
2. Move the existing dynamic import helper from `src/app/review/net-worth-details.ts:18–41` to `src/app/review/chart-loader.ts`. Export a typed `loadChart(retry: boolean)` and a small warm-up function. Share an in-flight promise for the module only. A recommended shape for warming is `void loadChart(false).catch(() => undefined)`. Handle rejected preparation, release the failed promise and let the normal consumer surface a failure if needed. Keep the same-origin chunk checks and explicit retry URL logic. Never trigger an automatic cache-busting retry.
3. In `src/app/review/review.ts:267–291`, after parsing the real query and enabling the reads, warm only when `!id && view === 'breakdown'`. Cover the initial default view even when `changed` is false. Do not await preparation. Avoid redundant calls on currency changes. NetWorthDetails is behind `!pageRead()` in `src/app/review/review.html:37,102–104`, so moving the trigger to the details constructor would be too late.
4. In `src/app/review/net-worth-details.ts`, use the shared helper while retaining the real points check for consuming a chart and the existing typed retry path. Preserve viewport-based drawing, verified history, hatching for failed periods, recent balances fallback and empty state. Empty history must never report a speculative import failure.

### B. Keep the placeholder stable while independent reads finish

5. Add a pending amount at the existing Overview net worth location in `src/app/dashboard/overview/overview.html:32–42` and at the Net worth balance slot in `src/app/review/net-worth-details.html:13–24`. Import PendingAmount into the latter component. Keep the existing labels and live semantics. Scope styles in the matching `overview.scss` and `net-worth-details.scss` to these slots. Keep the delayed text inside reserved space and the bar decorative. Leave the Monthly budget section unchanged.
6. In `src/app/review/net-worth-details.html:58–96` give the plot one stable pending region outside the deferred branches. Show a short, centered lilac bar with no invented chart shape. When no points are ready, announce “Loading history…” once, updating the same status to “Loading chart…” only if the plot is still pending. Use the deferred block for mounting the chart. Its placeholder must not add another live region. Remove the pending presentation on readiness, empty results or failure. When some history is usable, leave it visible and use the existing partial-history notice.
7. Scope styles for these placeholders to override the generic 200 ms suppression in `src/styles.scss:158–165`. Set decorative bars to `animation: none` in their slots. Keep the accessible status mounted with visual opacity zero until the 1,000 ms text threshold, then fade over 150 ms using the shared curve. Use a single continuously mounted wrapper so the delay does not restart across history and code phases. For reduced motion keep the delay and reveal text without movement. Leave global Budget and other placeholder styles alone. Reuse `.read-result` from `src/app/shared/_page-motion.scss:37–74` for newly resolved amounts. Do not remount the surrounding page or replay its title.
8. Extend `src/app/dashboard/overview/overview.spec.ts` and `src/app/review/review.spec.ts:137–167` for alternating completion orders. Check late zero, empty results, missing values, partial errors, retained focus and a single status per task. Confirm row height and chart position in the browser.

## Boundaries

Keep ECharts lazy outside the breakdown route. No new dependencies, financial caches, fake values, shimmers, count-up effects, amount changes, savings or Budget edits. Do not change the underlying history reads, retry policy, route semantics or currency rules. Preserve unrelated edits and report material drift.

## Verification

- [ ] On Node 24.15+ within 24.x run `npm test -- --watch=false --include=src/app/dashboard/overview/overview.spec.ts --include=src/app/review/review.spec.ts --include=src/app/shared/finance-chart.spec.ts` plus the new loader test if separate. Run `npm run build` and confirm the chart stays a lazy chunk.
- [ ] Run `npm start` with local synthetic records. Use a cold browser network trace with each of history, chart code and current balances delayed independently by 250 ms and 3 s. The chart request should begin before the slow data resolves. Test a blocked chart chunk and retry. Check 320, 390 and 1440 CSS px, zoom, keyboard, reduced motion, forced colors and axe. Inspect a recording frame by frame at 10% speed.
- [ ] Done when the plot occupies one stable slot, the 250 ms case shows no brief secondary text, slow cases remain understandable, the next figure appears without moving buttons and the page stays usable with a failed chart. Run `node scripts/verify-review-pointer.mjs` against a local app and local Supabase for Review interaction regression coverage.
