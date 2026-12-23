# Fish.app · Saving assets and updating net worth

**Approved iteration plan (2026-12-23).** The owner wants each saved asset to count toward net worth immediately, a single balance field where entering EUR 1,500 replaces EUR 1,000 as the current value, and one total per investment account. The owner approved the plan and one chart point per day. See the [V1 financial rules](../docs/fish-app-v1.md#net-worth-review) and [Design annual](../DESIGN.md).

## First visit and later updates

1. **First visit.** Keep the Review tab for now. Show “Add what you own and what you owe”, Add asset and Add liability. Let the first asset establish the first net worth figure. Until then, show an empty state. Opening an editor never creates an item.
2. **Save asset.** Save one holding and its first dated valuation together. Show the new row and updated net worth in Review immediately after success. Overview reflects the same figures on opening, including after signing in on another device. Eligible accounts are available in Savings and Emergency fund. Cancel discards just the open entry.
3. **Update later.** Select an amount or choose Update on the row. Keep the current balance and its date visible. Show a single New balance field prefilled with the last recorded amount. Select the existing value for easy replacement on entry. Preview the resulting net worth and change from the previous total once the new balance is valid. Save changes updates just this holding. Cancel restores its last saved state. The next asset can be entered whenever the owner wants.
4. **History follows each save.** Retire the page-level Save review action, Go to save links, progress counters and mandatory finish step. The date belongs to the valuation. Default it to today. Show other holdings with their latest known amounts and original dates. Leave each untouched holding alone.

### The owner's example

The checking account is the only holding. On the first visit, the owner enters EUR 1,000 and chooses Save asset. Six months later they enter the complete new balance of EUR 1,500.

```text
Net worth                                         EUR 1,000.00
Assets                                            [+ Add asset]
───────────────────────────────────────────────────────────────
Everyday                                          EUR 1,000.00
Checking account · Example Bank           Valued 23 Dec 2026

New balance                       Valuation date
[                      1500.00]   [23/06/2027                 ]
Net worth after saving                            EUR 1,500.00
Change in net worth                                +EUR 500.00
                                    [Cancel]     [Save changes]
```

On phones, stack the date below the amount and keep the preview directly above the actions.

**After Save changes** the row and Overview both show EUR 1,500. The chart has a first point of EUR 1,000 and another six months later at EUR 1,500. The increase is EUR 500. Only an explicit entry in Budget records income, spending or savings activity.

### Change in net worth

For the affected currency, **change = net worth after this save minus net worth immediately before it**. Compute both totals from assets less liabilities. Use the previous saved total even when it is zero. With no prior total, show the first amount alone. Label the result “Since last update”. Keep the preview local until the save succeeds.

| Example | Previous total | New total | Change |
| --- | ---: | ---: | ---: |
| Checking goes from EUR 1,000 to EUR 1,500, plus EUR 300 cash and EUR 200 debt throughout | EUR 1,100 | EUR 1,600 | +EUR 500 |
| Later that day checking changes to EUR 1,450 | EUR 1,600 | EUR 1,550 | −EUR 50 |
| Debt then falls from EUR 200 to EUR 150 | EUR 1,550 | EUR 1,600 | +EUR 50 |

DZD activity leaves the last EUR comparison intact. If a backdated entry only changes history, say “Earlier balance saved” and keep the current comparison. An identical retry must return the original comparison.

### Proposed history rules

- Use the latest saved balance per open holding as of today. Compute net worth separately for EUR and DZD. Keep the valuation date distinct from save time. Show when older amounts contribute to the current total. With one asset, show “Net worth · EUR 1,000.00” and “Based on 1 asset”. A first point has no comparison.
- Plot one closing position per currency per valuation day with activity. Five saves today update today's point five times. Keep all five saves in the individual balance histories. Keep the headline comparison tied to the previous save even when the chart groups multiple updates. Identify newly tracked assets. Adding an existing account to Fish.app can increase recorded wealth without creating income.
- A backdated entry affects the dated series until a later valuation of that holding takes precedence. If two entries share a valuation date, the later save wins. Show the saved balance for the selected date when backdating. For historical previews use totals on the selected date before and after the correction. Label that date explicitly.
- Retain V1 review links, frozen totals, dates and same-day receipts exactly as saved. Use their last recorded position per currency per day for the historical chart until the first individual valuation date in that currency. From that date calculate daily positions from dated entries, including subsequent V1 activity. Show older receipts separately from the calculated series. Test the boundary between the final V1 point and the first individual save, including a backdated correction.
- Keep balance history and closure under Details. Show the final balance and the effect on net worth before closing. Use explicit closure actions. For liabilities, use the same Save liability, Save changes and Cancel pattern with absolute amounts owed, due portions and repayment rules. A saved holding stays available in its history.

## What the screenshots reveal

- [holding-row.scss:21](../src/app/review/holding-row.scss#L21) and [holding-row.html:107](../src/app/review/holding-row.html#L107) mix bottom-aligned selects with top-aligned field wrappers. The Name error enlarges the grid row. In the captures the selects also render shorter and rounder despite [shared control styles](../src/styles.scss#L208). Check actual browser rendering separately from grid alignment.
- [review.ts:207](../src/app/review/review.ts#L207) inserts a row and focuses the amount before the user chooses a type. [holding-row.html:7](../src/app/review/holding-row.html#L7) uses the whole group's touched state. Leaving Amount can show an error on an untouched Name. The blank row changes the count and the first-use instructions.
- [holding-row.html:279](../src/app/review/holding-row.html#L279) offers removal and a jump to the footer. [review-service.ts](../src/app/review/review-service.ts) sends the entire checklist. The existing draft ID prevents duplicate submissions. It cannot restore unfinished work by itself.

## The editor

Replace Remove asset and Go to save in the editor with Cancel and Save asset. Keep the editor in Assets where the new row will appear. Replace the section's add trigger with the open editor while creating an asset. Start with focus on Type. Default the valuation date to today, or to the selected date when entering older balances. Show a visible amount label in the editor. Collapse to a compact row after the server acknowledges the save.

### Desktop, first account

```text
Review net worth
Add what you own and what you owe.

Assets
──────────────────────────────────────────────────────────────────
New asset
Type                             Name
[Bank account                ▾]  [Everyday                       ]

Account type                     Institution
[Checking account            ▾]  [Example Bank                   ]

Balance                         Currency       Valuation date
[                      1200.00] [EUR       ▾]  [23/12/2026       ]

                                         [Cancel]     [Save asset]
```

### Phone, gold

```text
Assets
────────────────────────────
New asset
Type
[Gold                     ▾]
Name
[                          ]
Enter a name.
Weight in grams (optional)
[                    31.103]
Total value
[                   2100.00]
Currency
[EUR                      ▾]
Valuation date
[23/12/2026                ]

[Cancel]        [Save asset]
```

Use the existing Helvetica Neue stack, white square fields and ink primary action. Use a common 44 px minimum control height and 16 px edit text. Keep native select behavior, a visible arrow and focus ring, including in forced colors. Align label and control tracks across each row. Errors wrap below their own control. At narrow widths, stack in reading order. Keep both actions together in flow and clear of the keyboard.

Show a field error after leaving that field or attempting its save. Associate errors with the field and focus the first invalid input on submit. A blank balance is missing. Explicit zero is valid. Type changes keep shared inputs and exclude hidden values and validators. Opening a form adds zero items. Cancel returns focus to the trigger and discards only this editor's unsubmitted changes. A failed save keeps the inputs available for correction or retry.

## Asset details

| Type | Proposed inputs and rules |
| --- | --- |
| Bank account | Require Name, Account type, Institution and Balance. Offer Checking account (current account), Savings account, Regulated savings account, Money market deposit account, Investment account and Other bank account. Use a prompt until chosen. Other reveals a short custom label. Keep product names such as Livret A in Name. |
| Investment | Ask **How is it held?** Offer Investment account, Direct stake in a business, Other direct investment. For an account, label Name as Account name and require Institution. For a business use Business name and Value of your stake. For other investments use Name and Total value. |
| Gold | Require Name and Total value. Offer Weight in grams (optional). Accept a positive decimal with up to three places, using comma or point. Store exact integer milligrams, with blank recorded as unknown. The owner enters the value of all the gold in the row. |
| Cash, Property, Other asset | Keep Name, Currency, valuation date and the relevant balance or estimated value. Cash needs no institution. |

Selecting **Investment account** under Bank account opens the same fields as **Investment → Investment account**. Carry the name, institution, value, currency and date across. Show “This account counts toward Investments. Enter its full value once.” Both paths save one `investment` holding. The institution and account name describe that holding. Each account has one manually entered total. Keep similar names distinguishable by stable ID, including across retries.

Fish.app counts bank and cash balances as liquid and offers them as reserve sources. Use the investment category for the account total so it contributes once to Investments, can receive savings entries, and stays outside the reserve picker. Keep the bank list focused on accessible deposits. Keep legacy account text verbatim, including unknown labels. A free-text label alone must never trigger reclassification of an existing bank balance. [Net worth](../src/app/shared/net-worth.ts#L43) · [Reserve sources](../supabase/schemas/60-emergency-fund.sql#L45)

Store account and investment details with the holding and freeze them in any saved historical record that displays them. Preserve existing holding IDs, categories and currencies. Allow older investments with missing details to carry forward. Show saved details on the row, in Details and in history where relevant. Check Savings labels for missing or duplicated account text.

Keep gold weight with its dated valuation. Prefill the prior weight when updating the value. An untouched holding keeps its original entry. A changed weight requires a dated valuation with the total explicitly confirmed. Show historical weight alongside historical value when available. Avoid copying a future weight into a backdated entry.

### Acceptance examples

- Checking balance EUR 1,200, investment account EUR 5,000 and 31.103 g of gold valued at EUR 2,100 yield EUR 8,300 in assets and EUR 1,200 liquid. Adding DZD 40,000 cash produces its own DZD total. Recording a savings transfer creates no extra valuation.
- A direct 10% stake valued by its owner at EUR 800 adds EUR 800. The input asks for the value of the person's share.
- `31,103` g stores 31,103 mg. A later valuation of 20 g leaves the first valuation at 31.103 g. A subsequent backdated 25 g entry between those dates leaves 20 g current. Reject zero weight, negative weight and excess precision. Accept an explicit zero monetary value.

## Build order and checkpoints

| Priority | Work | Evidence required |
| --- | --- | --- |
| R1 · First | Fix field alignment and validation timing in `holding-row` and `holding-form`. | Compare Cash, Bank account, Investment and Gold before and after errors. Moving from Type to Currency leaves an untouched Name quiet. Test shared liability fields too. |
| R2 · After workflow agreement | Implement one complete Cash path from save through reload to history. Start with the database contract and owner isolation tests, then wire the Review service, editor and Overview. | Save EUR 0, cancel a second asset, sign back in and recover exactly one item. A failed write leaves no partial record. Demonstrate the agreed chart behavior. |
| R3 · After R2 | Add inline replacement balances, date corrections, closures and the equivalent liability flow. | Test a changed amount, an unchanged confirmation, an older entry, a savings conflict and a stale tab. Verify the EUR 1,000 to EUR 1,500 example in Review, Overview and history. |
| R4 · After R2 and R3 | Add the bank menu and investment details together. Extend persisted metadata, then forms, display labels and fixtures. | Exercise both paths to an investment account, a direct business stake, Other, duplicate names, legacy text and reserve eligibility. |
| R5 · After R2 and R3 | Add dated gold weight and its display in history. | Round-trip the weight examples and a legacy record with no weight. Verify currency totals. |
| R6 · After all slices | Run regression, migration and accessibility checks. Update the workflow docs with the agreed behavior and record results. | Independent review of totals, transaction boundaries, history and desktop and phone evidence before requesting release authorization. |

R1 and R2 use Sol. Review the first end-to-end path with Astra High after R2, then use Sol for R3 through R5. Return to Astra High for R6 review and use Sol for any fixes and the authorized release.

## Persistence and verification

The existing page sends all rows to a single review transaction. The new flow needs an independent write for a holding and a read of current balances that works without a completed V1 review.

| Operation | Contract to verify |
| --- | --- |
| Save one holding | Create the holding with its first valuation, or append a dated entry to its existing ID. Under the owner lock, capture the previous and resulting per-currency net worth together with the saved entry ID, effective date and save order. Return and retain the comparison for reload and retry. Refresh the applicable balances after a backdated save. |
| Read balances as of a date | Use the latest eligible entry per holding, ordered by effective date and save order. Exclude future and closed balances from current totals. Let Overview show the currencies present even before any review exists. Distinguish a failed load from zero holdings. |
| Read net worth history | Derive the daily positions from the same effective balances as the current total. Include prior amounts, closures and same-day ordering. Show the underlying rows for a selected point. Provide stable access to the existing frozen receipts. |

Include closure events in the series even though closed holdings disappear from the active list. If the last holding closes, distinguish a recorded zero position from a currency the owner has never tracked.

Check [Overview](../src/app/dashboard/overview/overview.ts) and [comparisons](../src/app/shared/review-comparison.ts). Both currently depend on completed reviews. Invalidate reads after each successful write. Verify that the last chart total matches the current amount for that currency. If a holding has no earlier value, mark it newly tracked. For updates with the same amount, require an explicit confirmation to record a new valuation date.

Use the Angular 22 typed forms and the owner-scoped Supabase API. Extend [the declarative schema](../supabase/schemas/00-schema.sql), [review writes and reads](../supabase/schemas/10-reviews.sql) and [history](../supabase/schemas/20-review-history.sql) with a new migration and regenerated client types. Check the [Savings](../supabase/schemas/50-savings-entries.sql) and [Emergency fund](../supabase/schemas/60-emergency-fund.sql) consumers as part of the same contract.

- Each save writes one complete, valid change atomically. Validate the active type on both sides. Use stable identifiers, owner-only RLS and the existing per-owner serialization. Check the expected version before applying an edit. A stale tab keeps its typed values and shows the newer record for reconciliation.
- Give each save intent a stable request ID. Under the same lock, resolve retries before version checks. Repeating a request returns the original result. Reject an ID reused with different data. Test double-clicks, a lost response, reload, retry and two tabs. A late response must never replace a newer view or reveal another owner's data.
- Preserve integer minor units, separate currency totals, valuation dates, actual save time and same-day ordering. Retain earlier snapshots, closure history, duplicate-name references and backdated inclusions. Continue to support existing callers during rollout. Verify both upgrades from synthetic V1 data and a fresh database.
- Protect unsaved inputs on navigation, date changes and browser unload. Clear sensitive state on session loss. Only an explicit save can submit the active editor. Test Enter, mobile return, Cancel, retry and focus restoration. Avoid nested forms and accidental page submission.

Run focused tests for each milestone, then the full suite using Node 24.15+ within 24.x and local synthetic data.

```sh
npm test -- --watch=false
npm run build
npx supabase test db supabase/tests
npm run verify:api
npm run verify:recovery
```

Recreate the four production states with synthetic data. Compare field edges and heights before and after a Name error, including a wrapped message. Check WebKit and Chromium, 320, 375, 768 and 1440 CSS px, 200% zoom, keyboard-only entry, mobile keyboard, touch, reduced motion, visible focus and WCAG AA. Require zero axe violations. Save desktop and phone evidence for a first asset, an update and a failed save.


## R1 and R2 checkpoint · 2026-12-23

### Implemented locally

- [x] R1. Shared square native selects, 44 px control height, top-aligned field grids and validation that appears on the affected touched field or on submission. New assets open at Type. The existing row editor shares the alignment and validation changes.
- [x] R2. A separate inline new holding editor provides Cancel and Save asset or Save liability. A blank editor has no effect on the saved holding list or current net worth. Successful saves reload the list, restore focus and announce completion. A lost response keeps the request ID and typed values for retry. Cancel after an attempted save first checks the saved list.
- [x] R2. `save_holding` creates one holding and first entry atomically. Owner RLS, an owner-scoped request ID, saved before/after totals and aggregate checks support safe retries. `daily_net_worth` reconstructs the positions after the first independent valuation per currency. The Overview chart groups legacy points by day and retains links to frozen V1 receipts. The headline uses the recorded previous net worth when the latest independent save is applicable.
- [x] Astra High reviewed R1 and R2. R1 passed the local checks. R2 needs changes before R3. See the [independent review](#independent-review--2026-12-23).

### Verification

- Angular 125 tests across 25 files and the production build passed.
- Local Supabase migration applied. Eight pgTAP files with 214 checks passed, including explicit zero, failed writes, retry, separate currencies, daily grouping, backdated additions, total limits and cross-owner access.
- Local Data API verification passed for all 15 RPCs. Synthetic encrypted recovery, schema upgrade and replay, ownership remapping, restored daily history and post-restore write passed.
- Chrome checked all four requested asset categories at 320, 375, 768 and 1440 CSS px, with aligned 44 px fields after a Name error, no page overflow and zero axe violations in the six scanned states. The independent cash save, zero, cancellation, lost-response retry by pointer and keyboard, reload, sign-out/sign-in persistence and Overview daily total passed. See [desktop editor](../design-system/fish-app/r2/editor-1440.png), [phone editor](../design-system/fish-app/r2/editor-375.png), [retry](../design-system/fish-app/r2/retry-320.png) and [Overview](../design-system/fish-app/r2/overview-1440.png).
- R3 still owns the existing balance-update, confirmation and closure workflow. The existing bulk save remains available only for changes to existing holdings during this local checkpoint. R4 owns structured account and investment types. R5 owns gold weight. WebKit, physical touch, native zoom and the full regression are pending at the R6 checkpoint.

Migration: `20261223120500_holding_saves.sql` in `supabase/migrations/`. The declarative counterpart is `supabase/schemas/70-holding-saves.sql`. Hosted deployment awaits the completed iteration and release review.

## Independent review · 2026-12-23

**R1 passes the local checkpoint. R2 needs changes.** Use Sol for the fixes below, starting with a failing regression test for each case. R3 can start once the save and history checks below pass. Keep the planned replacement of the bulk editor in R3.

### Required before R3

1. **High · Cancel can lose track of a committed asset.** In [cancelNew](../src/app/review/review.ts#L255), a list read can finish before an in-flight write commits. Reproduced in Chrome by holding the original save transaction open in local Postgres, simulating a lost connection, clicking Cancel, then committing. Review still showed EUR 1,000. The database had EUR 1,050. Re-entering the EUR 50 asset created a second one. Resolve the request ID under the same owner lock as the write. If cancellation wins, record that outcome so a delayed write cannot commit under that ID. If the write wins, refresh and tell the user it was saved. Check both orderings, an offline retry, and intentional same-name additions with distinct IDs.
2. **High · Enter can save the wrong item.** The [hidden submit button](../src/app/review/review.html#L235) still submits the form. [submit](../src/app/review/review.ts#L349) redirects any submit to the open draft. With Wallet at EUR 1,000, fill a new EUR 50 asset, edit Wallet to EUR 1,200 and press Enter in Wallet. Chrome saved the EUR 50 draft and left Wallet unchanged. With no draft, Enter on a pristine Wallet created a V1 receipt even though Save review was hidden. Scope submission to the intended editor, guard the parent submit handler and test both cases in a real browser. Enter in the new editor should still save it once.
3. **High · Review can show a stale saved total.** [refreshRows](../src/app/review/review.ts#L285) keeps the old source of a dirty row. [currentTotals](../src/app/review/review.ts#L68) then includes that source. Reproduced with EUR 1,000 Wallet, EUR 50 cash and an unsaved Wallet edit to EUR 1,200. A second session saved Wallet at EUR 1,500. Saving another EUR 100 in the first session showed EUR 1,150 instead of EUR 1,650. Compute totals from the fresh saved list. Preserve the typed edit and its original version for conflict detection. Test a concurrent closure too.
4. **High · A backdated V1 edit can make daily totals unreadable.** [save_review](../supabase/schemas/10-reviews.sql#L113) checks the receipt only. Reproduced with DZD amounts in minor units. Save A at 100 on day one and B at 9,007,199,254,740,891 on day two. Edit A to 101 on day one through V1. The RPC accepted it and day two reached 9,007,199,254,740,992, which [sumAmounts](../src/app/shared/money.ts#L42) rejects. Share the affected-date aggregate guard across both write paths. Test atomic rollback, including separate asset and liability limits and unaffected currencies.
5. **Medium · Keep the previous comparison through retries and older corrections.** [save_holding](../supabase/schemas/70-holding-saves.sql#L34) returns only an ID. After another save the original before/after totals cannot be read through the API. Return the original outcome for each request while keeping the newest view current. Separately, [latest_save](../supabase/schemas/70-holding-saves.sql#L91) drops the comparison after any later V1 entry. In local SQL, a July EUR 100 V1 balance plus a July EUR 50 independent addition produced 100 → 150. Adding a June EUR 80 valuation for the first holding left July at EUR 150 but cleared both comparison fields. Overview then falls back to +EUR 70 since June. Require +EUR 50 since last update. Also test a later V1 change that really does change today's total.

### History details to retain through R3

- [Daily holdings and receipt links](../src/app/dashboard/overview/overview.html#L269) need stable references for namesakes and ordinals for same-second receipts. Chrome displayed two identical lines for the two EUR 50 assets. Use the existing holding reference helper and distinguish asset and liability amounts.
- [Daily timestamps](../supabase/schemas/70-holding-saves.sql#L87) use only entries effective on the plotted date. A later backdated addition can change that total. Label the timestamp precisely or use the latest contributing save. [was_carried](../supabase/schemas/10-reviews.sql#L126) also misses independently created entries carried into their first V1 receipt. Verified the incorrect carried flag through the local API.
- [Overview](../src/app/dashboard/overview/overview.ts#L69) still derives the current amount from frozen receipts for currencies without individual saves. Check a V1-only currency with a backdated addition or future receipt alongside a second currency with independent saves. Preserve the frozen chart and read today's position separately where needed.

### Independent verification

Node 24.22.2. All 125 Angular tests, the production build and header check, 214 pgTAP checks, all 15 local API checks and the synthetic upgrade, restore and replay passed. Migration and declarative SQL matched byte for byte. The additional scenarios above exposed gaps in that coverage.

Isolated Chrome via Playwright against the local production build and synthetic Supabase accounts. Checked Cash, Bank account, Investment and Gold at 320, 375, 768 and 1440 CSS px. Fields stayed 44 px tall and aligned on desktop after the Name error. Untouched Name stayed quiet. No horizontal overflow. Axe found no violations across the four editor widths, a dirty row after a new save, and expanded daily history. WebKit, native zoom, physical touch and screen-reader behavior remain unverified in this review.

## R2 corrections · 2026-12-23

**All five required findings are resolved and verified locally. R3 is ready to start.**

- [x] Cancel resolves the request under the owner lock. A cancelled request retains a durable record with no holding or valuation. A committed request returns its original outcome. An uncertain cancellation keeps the editor open until the user can confirm it.
- [x] Enter in an existing row cannot submit an open new holding editor or a pristine checklist. Enter within the new editor saves that holding.
- [x] Review totals use the refreshed saved balances, including when another client updated or closed a holding. The original edit and entry ID stay available for reconciliation.
- [x] The independent and legacy save functions share an affected-date aggregate check. Asset and liability limits are checked independently in each currency, and an invalid transaction rolls back.
- [x] Independent saves return the holding ID, entry ID and original before/after net worth on every identical retry. After cutover, the daily history comparison also recognizes legacy transactions which change the latest position. Superseded historical corrections preserve the preceding comparison.

Added migration `20261223143000_holding_save_reconciliation.sql`, updated the declarative schema and regenerated the client types. The legacy `save_review` signature and frozen receipts are preserved. The new independent API now returns JSON with the original outcome, and `cancel_holding_save` returns that outcome or null for a cancelled request.

Verification on Node 24.22.2 and the local Supabase stack:

- 128 Angular tests (25 files), production build and static Worker header checks passed. The new component tests initially reproduced the submission and stale-total failures.
- 239 pgTAP checks (9 files) passed. The new SQL regression file initially reproduced the history and overflow failures. Coverage includes both cancellation orderings, stable retries, namesakes, owner isolation, separate currency and debt limits, and whole-transaction comparisons for legacy changes.
- All 16 local Data API RPCs, anonymous and foreign-owner access checks, synthetic schema upgrade, clean replay, encrypted backup and restore, owner remapping and post-restore writes passed. The restore check retains both the original save outcome and the cancelled request.
- Chrome reproduced the reviewed scenarios against the built app with disposable accounts. Cancel waited for an uncommitted save, reported its success after commit, and showed EUR 1,050. A cancellation performed before the delayed write rejected that write, including after an offline cancellation retry. Enter on an existing amount left the new editor open and wrote no holding. Enter on a pristine row wrote no receipt. An explicit Enter within the new editor saved once. After a concurrent edit, Review showed the saved EUR 1,600 while the EUR 1,200 draft remained intact. The concurrent closure case also passed in Angular.
- The Overview browser check kept +EUR 50 after an earlier correction, then showed +EUR 30 after a later real change. Retrying the earlier save returned its original comparison. Original R2 browser checks for explicit zero, retry after lost response, cancel, reload, sign-out/sign-in and one daily chart point passed again.
- Four asset categories remained aligned at 320, 375, 768 and 1440 CSS px. Axe reported zero violations in the tested editor, error, dirty-row and history states. The full cross-browser and physical-device checks remain part of R6.

The history presentation items listed under the independent review remain part of R3. No hosted deployment has been performed.

## R3 checkpoint · 2026-12-23

**Implemented and verified locally. R4 is ready to start.**

- [x] Review opens today's saved positions. The page-wide review date, progress counters, Go to save links and bulk Save review action have been retired. Existing frozen V1 receipt links and the V1 database API are still available.
- [x] Selecting a saved amount or choosing Update opens a single inline editor, selects the previous absolute amount and defaults the valuation date to today. The current balance remains visible. The preview shows the resulting net worth and change in its currency. Unchanged balances require confirmation. Cancel discards the edit, or reconciles an uncertain prior write under the owner lock.
- [x] A dated correction loads the recorded balances as of that date, shows before/after totals for the date and preserves a later current value. Existing holdings with future valuations can receive an earlier value. A closed holding can receive a correction strictly before its closure date via Details, without reopening. Closure and repayment retain final balances in history, exclude them from current net worth and preserve a recorded zero when the final holding is closed.
- [x] Every independent update checks the current and selected-date entry versions under the owner lock. Stale edits keep typed inputs, show the refreshed position and require an explicit reconciliation. Retries return the original saved outcome before checking versions. Closure uses the same owner lock as savings, rejects conflicting savings activity and requires a final liability balance of zero.
- [x] Overview derives its current headline and chart from the same daily position after cutover. V1-only currencies read today's positions separately from frozen receipts. One point per currency per valuation day remains in the chart. Earlier-only corrections preserve the preceding current comparison. Newly tracked accounts are identified even when added on a day with existing activity. Same-name holdings have stable references, same-second V1 receipt links have ordinals, and the dated position timestamp reflects the contributing saved values. Expanded balance histories refresh after a successful save.

The R3 migrations extend the independent holding operation, expose owner-scoped dated positions, recognize independently created carried entries in V1 receipts, preserve corrections before closure, and return newly tracked holding identity with daily comparisons. The declarative schema and generated public client types are updated. The existing amount range, owner isolation, and separate EUR and DZD semantics remain enforced. Bank and investment classifications belong to R4, and gold weight to R5.

### R3 verification

- Node 24.22.2, 129 Angular tests across 25 test files, the production build and Worker static-file and header checks passed. The previous bulk-specific UI tests were replaced with independent-update scenarios, and the new tests cover confirmation, focus, historical preview, stale refresh and concurrently closed holdings, lost responses, duplicate activation, owner changes during a save, navigation and unload, and refreshed balance history.
- Local Supabase passed 284 pgTAP checks across ten files. Tests include the V1 upgrade boundary, earlier and future valuations, same-day confirmation, backdated corrections to closed holdings, final asset and liability balances, closure conflicts with savings, separate currencies, owner isolation, newly tracked accounts and safe retries. All 17 public RPCs passed local Data API verification. Synthetic schema upgrade, clean replay, encrypted backup/restore, ownership remapping, original create/update outcomes, cancellation records and post-restore writes passed.
- Isolated Chrome verified the owner's EUR 1,000 → EUR 1,500 example with a +EUR 500 preview and headline comparison. The test also exercised unchanged confirmation, an older correction, a stale save and reconciliation, closure conflict, liability replacement and repayment, lost-response retry, closed-history correction, reload and sign-in persistence. The rendered chart and history table showed one point per recorded day. Separate browser runs repeated R2's first asset, zero, cancellation orderings, offline retry and intentional namesakes.
- Four widths (320, 375, 768 and 1440 CSS px) had 44 px aligned update controls and no horizontal overflow. Axe found zero violations in the final tested editor, conflict, lost-response, closure, and Overview states. See the [desktop update](../design-system/fish-app/r3/update-1440.png), [phone update](../design-system/fish-app/r3/update-375.png), [stale edit](../design-system/fish-app/r3/stale-320.png), [closed holdings](../design-system/fish-app/r3/closed-1440.png) and [rendered history](../design-system/fish-app/r3/history-1440.png).

Full WebKit, native zoom, physical touch and screen-reader checks remain at R6. All changes are local, with no hosted database or Worker deployment.

## R4 checkpoint · 2026-12-23

**Implemented and verified locally. R5 is ready to start.**

- [x] The new bank form presents Checking account (current account), Savings account, Regulated savings account, Money market deposit account, Investment account and Other bank account. The type starts at a prompt. Other requires a custom label of up to 80 characters.
- [x] Investment asks how the holding is held. Investment account requires its institution and account name. Direct stake in a business asks for the business name and value of the owner's stake. Other direct investment asks for name and total value. Hidden fields are excluded from saved data and validation.
- [x] Choosing Investment account in the bank menu moves to the Investment form with the shared name, institution, amount, currency and date intact. The holding-type menu receives focus and the form explains that the account counts toward Investments. Both entry paths send the same category and holding type. Identical retries return the same holding; intentional namesakes retain distinct references.
- [x] New independent bank and investment creations require valid structured codes at the database boundary. Standard bank descriptions are generated from the chosen code, while Other stores the entered label. Investment accounts hold their own institution and remain outside liquid assets and Emergency fund. Investments remain eligible Savings destinations. Existing V1 creation and receipt reads remain compatible. Existing bank labels and unclassified investments are preserved without inferred classification; balance updates work for those holdings.
- [x] Saved classifications and institution appear in Review, Details, Overview, frozen receipts and dated history. Savings destination and activity labels include the holding description and institution, omit missing and repeated text, and put a namesake's stable reference beside its name. The destination field has room for longer labels. Desktop valuation controls share a row and stack on narrow screens.

Migration `20261223162000_holding_classification.sql` adds nullable structured metadata to holdings and frozen review items, extends the owner-scoped RPC results and validates new independent creations. Metadata belongs to the immutable holding; V1 receipts copy it when saved. No balance or category is changed during the migration. The declarative schema and generated TypeScript API types are updated.

### R4 verification

- 135 Angular tests across 26 files, the production build and static Worker header checks passed. Component and domain tests cover the bank prompt, Other validation, routing between the two investment-account paths, preservation of shared values, hidden metadata, and Savings labels.
- 332 pgTAP checks across 11 files and all 17 Data API endpoints passed. The worked example gives EUR 8,300 in assets with EUR 1,200 in liquid balances. The EUR 800 business stake adds exactly EUR 800, while DZD 40,000 remains separate. Tests cover each bank type, custom labels, valid and invalid combinations, namesakes, stable retry outcomes, V1 receipt metadata, legacy balance updates, separate currencies, owner permissions, and rejection of an investment account as an emergency reserve portion. Recording a savings contribution leaves its valuation and total net worth intact.
- Synthetic V1 and pre-R4 independent holdings survived upgrade with their original labels and classifications. Migration replay and direct declarative schema replay both restored an encrypted synthetic backup, including structured classifications, history, original save outcomes, cancellation records and remapped owners. Post-restore writes passed.
- The real local Chrome journey exercised both investment account entry paths, a lost-response retry, direct business and other investments, a custom bank account, legacy accounts, gold value, DZD cash, saved details, Overview history and the Savings and Emergency fund screens. The R2 first-asset journey and the R3 individual update, correction, closure and retry journey passed again. All disposable test accounts were removed.
- Update controls and the new asset form were checked at 320, 375, 768 and 1440 CSS px. The Type, Name, classification, institution and valuation controls measured 44 px and remained aligned after errors on desktop, with no page overflow. Axe reported zero violations across the tested forms, retry, Savings, Emergency fund and Overview states.

Visual evidence: [desktop bank form](../design-system/fish-app/r4/bank-error-1440.png), [desktop investment account](../design-system/fish-app/r4/investment-account-1440.png), [phone investment account](../design-system/fish-app/r4/investment-account-375.png), [business stake](../design-system/fish-app/r4/business-375.png), [Other bank account](../design-system/fish-app/r4/other-bank-375.png), [Savings selection](../design-system/fish-app/r4/savings-1440.png), [accessible reserves](../design-system/fish-app/r4/reserve-1440.png) and [history](../design-system/fish-app/r4/history-1440.png).

R5 still owns dated gold weight. Full WebKit, native zoom, physical touch and screen-reader checks remain scheduled for R6. All changes remain local. No hosted database or Worker deployment has been performed.

## R5 checkpoint · 2026-12-23

**Implemented and verified locally. R6 independent review is ready to start with Astra High.**

- [x] The Gold editor requires a name and total value and offers optional weight in grams. A comma or point is accepted with up to three decimal places. Positive safe integer milligrams preserve the exact quantity. Blank means unknown, while zero monetary value is valid.
- [x] Each dated valuation stores its own weight. Updates prefill the weight recorded as of the selected date and retain explicitly typed weight when the date changes. A changed weight requires explicit confirmation of the total value for that date. An earlier correction preserves later amounts and weights.
- [x] Gold weight appears in Review, balance history, Overview breakdown, daily history and frozen receipts. A closure retains its final recorded weight and value in history. Currency totals are calculated using monetary values alone.
- [x] Older records retain unknown weight. Older callers that omit weight carry the selected date's weight forward, and explicit null records an unknown quantity. New saves reject non-gold and invalid weights. Existing owner isolation, entry version checks, confirmation, idempotency and dated net worth comparisons are preserved.

Migration `20261223170000_dated_gold_weight.sql` adds nullable milligram columns to dated entries and frozen receipt items, validates both independent and legacy write paths, and extends dated read results. Declarative schema and public API types are synchronized.

### R5 verification

- 139 Angular tests across 27 files, the production build and static Worker header checks passed. New tests cover exact decimal conversion, range rejection, optional weight, explicit zero total, hidden fields, earlier-date prefill, confirmation and current-position preservation.
- All 364 pgTAP checks across 12 files and all 17 local Data API RPCs passed. New database tests cover the 31.103 g → 20 g → backdated 25 g example, weight-only saves, clearing weight, legacy clients, frozen receipts, closure, retry, separate currencies and owner isolation.
- Synthetic pre-R5 upgrade retained old gold entries and original save outcomes. Encrypted backup and restore, owner remapping, migration replay, declarative replay, dated weight history and post-restore writes passed.
- Isolated Chrome exercised first-time gold entry, invalid weight, switching asset types, 31,103 g input, a later 20 g update and a backdated 25 g correction, confirmation, clearing weight, explicit zero value and the Overview breakdown. Current net worth stayed EUR 1,600 after the historical correction. The R3 and R4 browser journeys passed again. Synthetic local test accounts were removed.
- Gold form controls were 44 px and aligned at desktop widths, with no overflow at 320, 375, 768 and 1440 CSS px. Axe reported zero violations in the tested validation, confirmation, correction, history and Overview states. Visual evidence: [desktop new gold](../design-system/fish-app/r5/new-gold-1440.png), [phone new gold](../design-system/fish-app/r5/new-gold-375.png), [desktop update](../design-system/fish-app/r5/update-gold-1440.png), [phone historical correction](../design-system/fish-app/r5/correction-375.png) and [dated weight history](../design-system/fish-app/r5/history-1440.png).

Full WebKit, native zoom, physical touch, screen-reader, and independent R1–R5 review remain scheduled for R6. All changes remain local. No hosted database or Worker deployment has been performed.

## R6 independent review · 2026-12-23

**Changes requested before release.** Astra High reviewed the local R1–R5 changes against the approved plan. Sol should address the six findings below, add regression tests and repeat the affected checks. The review changed workflow documentation and recorded evidence. Application and migration fixes are pending. No deployment took place.

### Findings and regression checks

1. **High · A tab open across midnight can save the wrong day and lose the current comparison.** [Review](../src/app/review/review.ts#L168) captures today on load and reuses it for [new edits](../src/app/review/review.ts#L191), [writes and refreshes](../src/app/review/review.ts#L288). [The RPC](../supabase/schemas/70-holding-saves.sql#L115) checks versions as of that date. I advanced the browser’s calendar from 23 to 24 December while leaving Review open at EUR 1,000. A separate client saved EUR 1,500 for the 24th. Opening Update in the old tab still defaulted to the 23rd. It accepted EUR 1,200 and showed “Wallet saved” and EUR 1,200. Overview showed EUR 1,500 with +EUR 300 since the 23rd. The daily RPC reported 1,000 → 1,200 as the last current save. The correct current comparison was +EUR 500. Refresh the local day and positions when resuming or opening an editor, and recheck the day before saving. Preserve typed edits, explicitly chosen historical dates and the identity of uncertain retries. Test both an idle page and a draft spanning midnight, with and without a concurrent update. A genuine earlier correction must leave the last current comparison intact.
2. **High · A missing prior valuation is treated as zero, and backfilling history can introduce a headline change.** With EUR 1,000 as the only save, enter EUR 800 for the day before the first valuation. [The preview](../src/app/review/update-holding.ts#L147) says “No earlier balance” but displays EUR 0 before and +EUR 800 change. After saving, [Overview](../src/app/dashboard/overview/overview.html#L41) substitutes a +EUR 200 daily difference for the previous absence of a headline comparison. Keep missing totals distinct from recorded zero. Show only the resulting amount when the currency has no prior position on that date. Retain the original current comparison, including its absence, and keep +EUR 200 in daily history. Test a prior zero, another holding in that currency, and an unrelated DZD balance. [Preview evidence](../design-system/fish-app/r6/earliest-preview.png)
3. **Medium · The native iOS date field misses the shared control dimensions.** An iPhone 16 simulator running iOS 18.4 WebKit measured the valuation date at 116 × 31 CSS px in both editors. Neighboring inputs measured 327 × 44 px. Desktop WebKit at phone width passed, so include the native iOS control in the retest. The [shared input rules](../src/styles.scss#L208) predate this iteration. Make date fields fill their column with a minimum 44 px height while preserving the native picker, readable localized dates, focus and keyboard access. Recheck closure dates too. [New asset](../design-system/fish-app/r6/ios-new.png) · [Update](../design-system/fish-app/r6/ios-update.png)
4. **Medium · Unbroken names cause horizontal scrolling.** At 320 CSS px a 27-character synthetic account label widened the Chrome update page to 343 px. A 120-character stress case reached 1,260 px in Chrome and 1,364 px in WebKit. The [editor legend](../src/app/review/new-holding.scss#L8) and [save status](../src/app/review/review.html#L112) both display user-entered text. Constrain and wrap these strings without clipping the name or amount. Test after creating, editing, cancelling, closing and saving at 320 px and 200% zoom. [Stress case](../design-system/fish-app/r6/long-name-320.png)
5. **Medium · Newly tracked labels disagree and namesakes lose their references.** Add a second holding on a new valuation day and then update the original that day. In both engines the summary still listed the second holding as newly tracked, but its breakdown row lost “New”. [Overview](../src/app/dashboard/overview/overview.ts#L170) can return daily snapshot objects while [Breakdown](../src/app/dashboard/overview/breakdown.html#L17) compares by object identity against [copied current rows](../src/app/dashboard/history-service.ts#L146). Match by holding ID and use the same comparison period in both places. With two Wallet balances of EUR 1,550 the rows had distinct references, but the [newly tracked summary](../src/app/dashboard/overview/overview.html#L232), [editor heading](../src/app/review/update-holding.html#L11) and save status used only “Wallet”. Carry the existing stable reference through those surfaces and check identical balances and institutions. [Namesake example](../design-system/fish-app/r6/duplicates.png)
6. **Medium · Cancel loses the invoking control.** In Chrome, opening from the amount or from Details → Close asset and cancelling always focused Update. [Focus restoration](../src/app/review/review.ts#L368) chooses a target by holding state alone. Remember the invoking action and holding ID, restore the corresponding control after render and use a visible fallback if it disappeared. Verify keyboard activation and cancellation from Add, amount, Update, Close and Correct earlier balance for assets and liabilities.

### Verified locally

- Node 24.22.2. All 139 Angular tests in 27 files and 364 pgTAP checks in 12 files passed. The production build, generated Worker headers, static files and all 17 local Data API functions passed. Freshly generated public TypeScript types matched the workspace after formatting.
- The recovery rehearsal passed synthetic V1 and pre-R4/R5 upgrades, migration and declarative replay, encrypted restore, ownership remapping, reports, isolation and post-restore writes. The full database suite exercised owner-only access, currency separation, backdating, closures, request cancellation, invalid writes and frozen receipts.
- Replayed R2–R5 Chrome journeys against the local build. The R2 layout assertion accounted for R5’s paired weight/value and currency/date rows. Checked account classifications, reserves, savings, gold weights, lost responses, sign-in persistence, liability repayment, closure conflicts and earlier corrections.
- Independent WebKit 27.2 and Chrome 159 checks used disposable local accounts. A lost response and retry produced one bank account. EUR 1,000 → EUR 1,500 previewed +EUR 500. Two tabs then changed the same account. The second retained its proposed EUR 1,550, reconciled against EUR 1,600 and saved with −EUR 50 since last update. A separate simultaneous retry returned the same result. Five saves on one date retained five balance entries, one closing point at EUR 1,550 and +EUR 250 since the last save.
- Each engine passed 24 axe scans covering five editor types at 320, 375, 768 and 1440 CSS px plus failed saves and updates at desktop and phone widths. Type and Currency stayed aligned through Name and wrapped amount errors. Keyboard focus began at Type. Untouched Name stayed quiet. Forced colors, reduced motion, emulated touch and keyboard entry were exercised. Native Chrome 200% zoom measured 720 CSS px in a 1440 px window. Validation, update and Overview passed axe at that zoom. The accessibility tree exposed field labels, required and invalid states, alerts, preview values and actions.
- The iOS simulator used a temporary WKWebView around the local build with the software decimal keyboard open. The save actions were reachable by scrolling. The temporary simulator and R6 accounts were removed. A physical phone, mobile keyboard Return and a full VoiceOver session remain unverified for this iteration. The previous U5 phone check and VoiceOver waiver belong to that earlier release.
- Updated the [README](../README.md#dated-balance-reviews), [brief](../docs/fish-app-brief.md), [PRD](../docs/fish-app-prd.md), [V1 workflow](../docs/fish-app-v1.md#net-worth-review) and [technical design](../docs/fish-app-technical-design.md#data-and-write-model) with the agreed workflow.

### Visual evidence

| State | Desktop | Phone width |
| --- | --- | --- |
| First bank account | [1440 px](../design-system/fish-app/r6/first-1440.png) | [375 px](../design-system/fish-app/r6/first-375.png) |
| Update and preview | [1440 px](../design-system/fish-app/r6/update-1440.png) | [375 px](../design-system/fish-app/r6/update-375.png) |
| Lost response | [1440 px](../design-system/fish-app/r6/failure-1440.png) | [375 px](../design-system/fish-app/r6/failure-375.png) |

[Wrapped validation errors](../design-system/fish-app/r6/bank-error-1440.png) · [Chrome at 200%](../design-system/fish-app/r6/zoom.png)

## R6 corrections · 2026-12-23

**All six findings addressed and verified locally. Ready for the final independent review.**

- [x] Review refreshes the current day and saved positions when the page resumes or an editor opens. A draft crossing midnight refreshes before submission, keeps typed values and explicitly selected dates, updates an untouched default date and requires another save. Concurrent changes require reconciliation. An uncertain retry keeps the original request ID and valuation payload while using the fresh as-of date. Post-save and cancellation reads use the current day. Migration `20261223181000_current_holding_comparison.sql` excludes superseded independent entries from the current comparison, including a delayed write from an older client.
- [x] An absent prior currency position has a resulting total alone in the preview. Recorded zero still qualifies for a comparison. Backfilling a valuation before the first save leaves the headline comparison absent, while the daily history shows the difference between recorded positions.
- [x] The date control fills its column and measures 44 CSS px high in native iOS, including creation, update and closure. The input retains its native date type and localized date display.
- [x] Long unbroken names wrap in editor legends and save status messages. A 120-character name fits at 320 CSS px after adding, editing, cancelling, saving and closing.
- [x] Newly tracked labels use holding identity rather than object identity. Identical names and amounts have their stable references in the overview summary, editor legend, save status and breakdown.
- [x] Cancel restores the initiating control for amount, Update, Close and Correct earlier balance, with a visible fallback when the original action is unavailable. Add keeps its existing focus behavior.

### Verification

- All 149 Angular tests in 27 files and 369 pgTAP checks in 12 files passed. New regression tests cover calendar rollover, concurrent changes across days, explicitly selected dates, uncertain retries, missing versus zero prior totals, matching namesake references and focus restoration. SQL checks cover a first backfill and an earlier-day write superseded by the current day's valuation.
- Production build, static Worker checks, all 17 local API functions, synthetic upgrade, migration and declarative replay, encrypted restore, ownership remapping, reports and post-restore writes passed.
- Chrome 159 and WebKit 27.2 repeated the R6 layout and save journeys at 320, 375, 768 and 1440 CSS px. The earlier EUR 800 valuation kept current EUR 1,000 and no earlier headline comparison. The daily history retained +EUR 200. After midnight the concurrent EUR 1,500 record loaded before editing, and saving EUR 1,200 yielded a matching current total in Review and Overview, with −EUR 300 since last update on Overview. The final build also exercised a draft spanning midnight and long-name creation, update, cancellation, save and closure in both engines. The tested settled states had zero axe violations.
- The R2, R3, R4 and R5 Chrome journeys passed again, including lost responses, stale edits, liability repayment, investment accounts, reserve eligibility and gold history. Native Chrome 200% zoom checks passed with no horizontal overflow and zero axe violations.
- The iPhone 16 simulator with iOS 18.4 measured the creation, update and closure dates at 327 × 44 CSS px. The decimal keyboard and save actions were visible in the tested layouts. The temporary simulator and synthetic accounts were removed.

Visual evidence includes the [historical preview](../design-system/fish-app/r6-fixes/earliest-preview.png), [namesakes](../design-system/fish-app/r6-fixes/duplicates.png), [320 px long name](../design-system/fish-app/r6-fixes/long-name-320.png), [closed long name](../design-system/fish-app/r6-fixes/closed-long-name-webkit.png), [native iOS creation](../design-system/fish-app/r6-fixes/ios-new.png), [native iOS update](../design-system/fish-app/r6-fixes/ios-update.png), [native iOS closure](../design-system/fish-app/r6-fixes/ios-closure.png) and [200% Chrome zoom](../design-system/fish-app/r6-fixes/zoom.png).

Physical-device testing, mobile keyboard Return and a full VoiceOver session remain unverified. The final independent verification is assigned to Astra High under the approved plan. All implementation and verification remain local.

## Final independent verification · 2026-12-23

**Two corrections remain before release.** Astra High reviewed the uncommitted R1–R6 workspace based on `54720f5a`. The original six scenarios passed when their actions completed. Additional checks exposed two cases in the date and cancellation workflows. This pass changed only the review record and synthetic screenshots. No deployment took place.

### Follow-up for Sol

1. **High · A rejected save can leave the editor on yesterday’s date.** [Review sets attempted before the request](../src/app/review/review.ts#L371) and keeps it set after a definitive validation rejection. This skips [refresh on resume](../src/app/review/review.ts#L179) and [the new-entry date check](../src/app/review/review.ts#L350). The [update editor](../src/app/review/update-holding.ts#L205) also treats the next submission as a retry. In Chrome and WebKit, create EUR 1,000 cash on December 23, then try adding EUR 90,071,992,547,409.91 to trigger the aggregate limit. Advance to December 24, resume and change the rejected amount to EUR 45. The successful request sent December 24 as today but December 23 as the untouched valuation date. The database stored December 23. In a second test, November savings correctly prevented a November 30 closure. On December 1 the editor still limited the closure date to November 30. Entering December 1 disabled submission. Reopening allowed that same closure. [Month-end evidence](../design-system/fish-app/r6-final/month-webkit.png)

   Separate definitive rejection from uncertainty about a committed request. After rejection, refresh the day, bounds and positions, retain typed values and deliberate dates, and ask the owner to review an updated default before saving. Test both cases above alongside stale edits, lost responses and cancellation. Preserve the original payload and request ID when retrying a genuinely uncertain save, including after a failed post-save read.

2. **Medium · Inline validation can move Cancel or Save during a click.** In the [new editor](../src/app/review/new-holding.html#L6) and [update editor](../src/app/review/update-holding.html#L5), leaving an invalid field inserts an error above the action row. Open Close asset and leave Final balance blank. Press the center of Cancel, hold for 110 ms and release at the same coordinates. In both engines the button moved from y=911 to y=941 CSS px before release. The pointer landed outside the button and the editor stayed open. This also occurred with a blank new Name, an empty replacement balance and an invalid amount when pressing Save. A wrapped error moved Save by 53 px. [Before pressing Cancel](../design-system/fish-app/r6-final/before-webkit.png) · [After release](../design-system/fish-app/r6-final/after-webkit.png)

   Keep the intended target stable through pointer activation and preserve native click cancellation when the pointer moves away. Add browser regression checks with separate press and release events. Verify that one click cancels with no write and restores focus, and that one invalid Save focuses the first invalid field. Cover creation, editing and closure, including wrapped errors. Keyboard activation and clicking Cancel with a valid final amount both passed.

### What passed

- Node 24.22.2 ran 149 Angular tests across 27 files. All 369 pgTAP checks across 12 files and all 17 local API functions passed. Generated public types matched after formatting. The production build, static files, Worker headers, synthetic upgrades, migration and declarative replay, encrypted restore, owner remapping, isolation and post-restore writes passed.
- R1–R5 browser journeys passed for first use, zero, sign-in persistence, immediate saves, replacements, stale edits, history, repayment, closure, both investment account paths, direct investments, Savings, reserve eligibility and dated gold weight. EUR 1,000 to EUR 1,500 showed +EUR 500. Five same-day saves produced five entries, one chart point and the correct last-save change.
- **R6.1** Idle rollover, an open draft, concurrent changes with an explicit historical date and an actual lost response across midnight passed in both engines. The retry kept its request ID and payload and created one entry. A backfill after reconciliation left EUR 1,550 current with +EUR 50 since last update. See the rejection exception above.
- **R6.2** A first backfill of EUR 800 left EUR 1,000 current with no headline comparison. Daily history showed +EUR 200. In an isolated copy, treating missing as zero caused the intended regression test to fail.
- **R6.3–4** The iPhone 16 simulator on iOS 18.4 measured all three date inputs at 327 × 44 CSS px. A 120-character name fit at 320 px through closure and at [200% Chrome zoom](../design-system/fish-app/r6-final/viewport.png). [Creation](../design-system/fish-app/r6-final/ios-4.png) · [Update](../design-system/fish-app/r6-final/ios-7.png) · [Closure](../design-system/fish-app/r6-final/ios-11.png)
- **R6.5–6** Identical account names, institutions and amounts retained distinct references in save status, editor and Overview. The summary and breakdown agreed after a subsequent update. Keyboard Cancel restored visible focus to Add, amount, Update, Close and Correct earlier balance for both assets and liabilities in each engine. See the pointer exception above.
- Chrome 159 and WebKit 27.2 passed the 48 editor, failure and update axe scans at the planned widths. Additional scans included long labels, closed holdings, duplicate accounts, zoom, Savings, Emergency fund and Overview. No violations were reported in the scanned states. Physical phone use, mobile keyboard Return and a full VoiceOver session remain unverified. The temporary simulator and disposable local accounts were removed.

| Fresh browser evidence | Desktop | Phone width |
| --- | --- | --- |
| First bank account | [1440 px](../design-system/fish-app/r6-final/first-1440.png) | [375 px](../design-system/fish-app/r6-final/first-375.png) |
| Replacement and preview | [1440 px](../design-system/fish-app/r6-final/update-1440.png) | [375 px](../design-system/fish-app/r6-final/update-375.png) |
| Lost response | [1440 px](../design-system/fish-app/r6-final/failure-1440.png) | [375 px](../design-system/fish-app/r6-final/failure-375.png) |

## R6 follow-up corrections · 2026-12-23

**Both findings fixed locally.** Ready for focused independent verification by Astra High.

- A definitive server rejection clears the pending save and gives the corrected submission a fresh request ID. Review refreshes the date and positions on resume, before submission, or when a rejection arrives after midnight. The default valuation or closure date advances, typed values and deliberate historical dates are retained, and the owner reviews the refreshed draft before saving. The rejected aggregate-limit example records EUR 45 on December 24. The November savings conflict can be corrected and closed on December 1 in the same editor.
- A save with an uncertain outcome retains the exact submitted item and request ID. The fields stay visible and disabled while the outcome is unresolved. Retry checks the original request, including after a failed post-save read, with the current as-of date. Cancel still resolves the request before leaving the editor. Stale versions still require reconciliation.
- The action row in both editors prevents pointer-driven blur during a press. The native click remains responsible for Save or Cancel, including cancellation when a mouse is released outside the target. Invalid submission still announces errors and focuses the first invalid field. Keyboard and touch activation retain their existing behavior.

### Verification

- All 157 Angular tests in 27 files passed, including eight additional tests for definitive rejection, midnight rollover, explicit historical dates, closure, post-write read failure, and pointer activation.
- All 369 pgTAP tests in 12 files, all 17 API functions, production build and static Worker checks, migration and declarative replay, synthetic upgrade, encrypted restore, owner remapping and post-restore writes passed.
- The R1–R5 Chrome journeys, 48 R6 Chrome and WebKit axe scans across 320, 375, 768 and 1440 CSS px, 200% zoom, and classification, gold, retry and closure workflows passed again. The scanned states reported zero axe violations.
- Added a repeatable [browser regression script](../scripts/verify-review-pointer.mjs). Run it against the local app with Chrome and WebKit available through Playwright. The script accepts `FISH_PLAYWRIGHT_MODULE` for an external playwright-core installation and `FISH_REVIEW_URL` for a local server (defaults to http://127.0.0.1:4200). It creates and removes disposable local users and covers separate press and release, drag-off cancellation, invalid Save, focus restoration and touch cancellation in both engines at all four planned widths.
- Both engines exercised a real rejected new asset and month-end closure, a lost-response retry and a separately injected failed positions read after a successful write. The latter two returned the original request outcome and produced exactly one valuation. Explicit historical dates survived reconciliation with a concurrent save. All ten keyboard cancellation paths per engine and the 320 px long-name states passed.
- The iPhone 16 simulator running iOS 18.4 again measured all three date controls at 327 × 44 CSS px. Physical-device testing, mobile keyboard Return and full VoiceOver remain unverified. The disposable simulator and all synthetic test accounts were removed.

[Uncertain save, phone](../design-system/fish-app/r6-followup/failure-375.png) · [Desktop](../design-system/fish-app/r6-followup/failure-1440.png) · [iOS creation](../design-system/fish-app/r6-followup/ios-4.png) · [iOS update](../design-system/fish-app/r6-followup/ios-7.png) · [iOS closure](../design-system/fish-app/r6-followup/ios-11.png).

No hosted database or Worker deployment performed.

## R6 production release · 2026-12-23

**Released.** The owner authorized deployment after the independent R6 review, follow-up fixes and full local verification. An additional independent review was not required. Physical-device testing, mobile keyboard Return and full VoiceOver remain unverified for this iteration.

- Release source commit `4678da3`. A clean archive installed with `npm ci`, passed all 157 Angular tests and built with the hosted publishable configuration. Dependency audit reported zero vulnerabilities. The hosted static asset verifier and Wrangler dry run passed.
- Before migration, a new encrypted finance export and encrypted Auth identity list were saved outside the checkout using the existing recovery certificate and separate key. Decryption and all nine finance COPY statements were verified. Production aggregate row counts were recorded privately.
- The linked Fish.app Supabase project received the nine reviewed migrations, through `20261223181000_current_holding_comparison.sql`. All 20 migration revisions now match. Production row counts matched the pre-migration records. All ten finance tables have RLS enabled, and all 17 application RPCs use caller privileges with authenticated grants and no anonymous execute access.
- Cloudflare published Worker version `fb1d62a0-5286-4af4-8114-98c708af0ed6` at 15:54 UTC, serving 100% of traffic. All 20 served assets matched the verified build byte for byte. The protected deep link, security headers, disabled public sign-ups and anonymous read denial passed.
- A disposable hosted account verified first-use Review, a lost successful save response and exact retry producing one asset, EUR 1,000 to EUR 1,500 replacement, +EUR 500 headline change, one daily history point, the bank-to-investment path, exact gold weight, separate EUR and DZD totals, reload, Budget navigation and authenticated deep-link protection after sign-out. Five live axe scans returned zero violations. The smoke test initially encountered the production CSP blocking an inline test script and a currency assertion before navigation settled. Using browser evaluation and waiting for the currency headline allowed the complete journey to pass. All disposable hosted accounts and data were removed. A final query confirmed pre-release row counts and zero synthetic release accounts.
- The preceding compatible Worker version is `553daaf4-2212-4c00-a638-1898690e5afe`. The [release and recovery runbook](../README.md#release-and-recovery) covers rollback. Keep the migrated database in place.

Live application [Fish.app](https://fish-app.anisbouhadida-dev.workers.dev/).
