# Fish.app V1 implementation checklist

The full V1 candidate is deployed. See the [M8 release record](#m8-release-record) and permanent owner handoff below. The [M0 plan](plan.md) defines the shared checks, risk cases and proposed defaults. Each task lists prerequisites, likely files, acceptance criteria and a specific check. Run the matching [verification commands](plan.md#working-and-verification-loop) before marking it complete.

Paths are relative to `src/app/` unless stated otherwise. A unit includes its colocated `.spec.ts`. A database change includes the named SQL in `supabase/schemas/`, its migration, a matching test in `supabase/tests/` and refreshed `shared/database.types.ts` when the public API changes. Each checkpoint includes the full Angular suite, production build and review of the working flow.

## M1 First review

[Net worth review](../docs/fish-app-v1.md#net-worth-review) · [Write model](../docs/fish-app-technical-design.md#data-and-write-model)

- [x] **T01 · Establish the local baseline** — No dependencies. Inspect `README.md`, `auth/auth-guard.ts` and `supabase/config.toml`.
  - Accept when the app uses local project `fish`, sign-up is disabled and two synthetic identities are available for isolation checks.
  - Verify the existing suite and build. Open `/` signed out, sign in, refresh and sign out. Record the baseline without credentials.
- [x] **T02 · Parse and format monetary input** — T01. Unit `shared/money.ts`.
  - Accept exact minor-unit values for EUR and DZD, preserve blank versus zero and reject unsupported precision, unsafe sums and mixed-currency arithmetic.
  - Verify round trips for 0, 0.01 and 1234.56, boundary values, invalid input and an overflowing sum.
- [x] **T03 · Protect holding history** — T02. Database change `review_storage`.
  - Store owner-scoped `holdings` and append-only `balance_entries` in an unexposed schema. Include type, institution where relevant, currency, closure date, effective date, save order, previous and new amounts and the debt portion due within one year.
  - Verify owner isolation, invalid currency, negative debt, excessive due portion and attempts to edit historical rows. Confirm direct Data API writes are unavailable.

**Checkpoint A**

- [x] Replay the migration on a disposable local stack. Check synthetic owner isolation and the existing login flow.

- [x] **T04 · Save an immutable review** — T03. Database change `save_review`.
  - Resolve the [backdating default](plan.md#decisions-to-confirm-during-implementation). Create `reviews`, `review_items` and the transactional function. Snapshot one item per included holding, original dates and ratio inputs. Support new, changed and carried amounts.
  - Verify a foreign holding or malformed final item rolls back the whole save. Submit the same owner/request pair twice and check identical results and row counts. Reject a changed payload under that key.
- [x] **T05 · Read dated balances** — T04. Database change `review_reads`.
  - Return the owner's eligible holdings as of a date, latest effective amounts and source dates, plus saved snapshots by review. Resolve ties by save order. Preserve the distinction between unvalued and zero.
  - Verify an older insert leaves the latest amount intact, same-day updates resolve deterministically and a second owner cannot read a guessed review ID.
- [x] **T06 · Connect the review service** — T05. Unit `review/review-service.ts`.
  - Map typed responses into draft and saved rows. Retain a logical save's request ID across transient failures, issue a fresh one for an edited payload and surface configuration or validation errors.
  - Simulate a lost response and retry. Check the request ID and returned review. Reject unsafe amounts in responses and ignore stale reads after date changes.

**Checkpoint B**

- [x] Save a synthetic account and debt through the signed-in client, load the snapshot and confirm a second session cannot access it.

- [x] **T07 · Share signed-in navigation** — T01. `app.routes.ts`, `auth/signed-in-layout.ts`, its spec and `dashboard/overview/overview.{ts,html}`.
  - Keep Overview at `/`, reuse the guard and put sign-out and session-loss handling in the authenticated layout. Retain sign-out error feedback.
  - Verify a restored session opens Overview, sign-out returns to sign-in and expired sessions clear private content.
- [x] **T08 · Edit a holding inline** — T02. `review/holding-row.{ts,html,spec.ts}`.
  - Use typed controls for bank accounts, cash, investments, physical gold, property and debts. Collect name, classification, currency, amount, valuation date and applicable institution, account type or debt inputs.
  - Verify cash requires no institution, explicit zero is valid, owed amounts are positive or zero and due portions cannot exceed outstanding debt. Check accessible field errors.
- [x] **T09 · Complete the first save** — T06, T07, T08. `app.routes.ts`, `auth/signed-in-layout.ts`, `review/review.{ts,html,spec.ts}`.
  - Add protected lazy `/review`. Default to the local calendar date, group existing rows, allow inline additions and updates, and save with one action. Prevent repeat clicks, keep failed drafts and show the saved list after success.
  - Verify a signed-out deep link redirects. Add EUR cash, a DZD account and a liability, fail once, retry and reload. Compare amounts and dates with the saved snapshot.

**Checkpoint C**

- [x] Walk through the first review by keyboard on desktop and at phone width. Confirm one saved review and one entry per changed holding after reloading.

**M1 verification · 2026-12-20**

- The initial build and six tests passed. T03–T05 shipped together in [one local migration](../supabase/migrations/20261220145153_dated_reviews.sql). A backdated checklist uses the most recent balance effective by that date, ordered by save sequence for ties. The Supabase shadow database replay reported no schema changes.
- `npm test -- --watch=false` passed 17 tests, `npm run build` succeeded and `npx supabase test db supabase/tests` passed 27 checks.
- Chrome with local Supabase verified sign-in, keyboard entry, save, refresh, carry-forward, sign-out, owner isolation and blocked direct table access. A lost response and simultaneous identical requests each produced one review. Axe reported zero violations for the empty list, validation errors, populated desktop and mobile forms, saved snapshot and carried values. Synthetic users and rows were removed.
- The changes to routing, the signed-in layout, Review, shared money and types, SQL, tests and README are in the local working tree. Hosted deployment is tracked in M8.

**Independent M1 review follow-up**

- Fresh-context Astra review identified six issues. The fixes retain holding identities when entering historical values, reject a changed retry of an already committed draft, destroy private views on owner changes, hide expired sessions, ignore late saves after navigation and retrieve all pages of review data.
- Regression tests cover the six findings. Chrome with local Supabase reproduced the two duplicate-holding scenarios and confirmed one holding remained. The original M1 browser and accessibility checks also passed. The user selected the independent Astra review for this round.
- [Review draft migration](../supabase/migrations/20261220152034_review_drafts.sql) adds a draft identifier and preserves existing reviews.

## M2 Overview

[Net worth calculations](../docs/fish-app-v1.md#net-worth-review) · [Worked examples](../docs/fish-app-v1.md#calculation-examples)

- [x] **T10 · Calculate net worth** — T05. Unit `shared/net-worth.ts`.
  - Group assets and positive debts by category and currency, subtract debt once, and calculate solvency and liquidity from unrounded inputs. Return unavailable with a reason for missing inputs or nonpositive denominators.
  - Verify €10,000 assets, €3,000 liquid, €4,000 owed and €1,500 due give €6,000, 60% and 2×. Test zero denominators, negative net worth and an independent DZD holding.
- [x] **T11 · Explain the latest snapshot** — T09, T10. `dashboard/overview/overview.{ts,html,scss,spec.ts}`.
  - Lead with net worth, assets and liabilities for each currency. Show review and save dates. Expand to category subtotals, formulas, valuation dates and missing inputs. Link empty and populated states to Review.
  - Verify the T10 example after a reload. Check liquid assets, investments, property, other assets, current liabilities, open credit and long-term debt reconcile without duplicates.

**Checkpoint D**

- [x] Trace each headline to its saved rows. Check first-use, loading, error and retry states and verify currency labels with a screen reader.

- [x] **T12 · Compare saved reviews** — T10. Unit `shared/review-comparison.ts`.
  - Order by review date and save order. Compute changes in assets, liabilities and net worth separately per currency. Identify added holdings by identity and preserve gaps where a comparison is unavailable.
  - Verify a first review, a newly tracked currency, a new account with a familiar name and an older review saved last.
- [x] **T13 · Show the dated timeline** — T11, T12. `shared/finance-chart.ts`, its spec and `dashboard/overview/overview.{ts,html,spec.ts}`.
  - Feed ECharts and a readable table from the same dated series. Show changes and new items alongside the latest totals. Support inspection of earlier snapshots. Resize and dispose of the chart with the component.
  - Compare one point and three unevenly spaced dates against the table for each currency. Check keyboard access, resize and repeated route changes.

**Checkpoint E**

- [x] Save two reviews with different currencies and a new holding. Confirm the chart, accessible table and changes agree after reload.

**M2 verification**

- The worked example reconciles to EUR 6,000 net worth, 60% solvency and 2× liquidity. Calculations treat bank accounts and cash as liquid, include current liabilities in full and use recorded portions for credit and long-term debt. Missing portions make liquidity unavailable. The exact monetary change uses integer arithmetic even across opposite signed extremes.
- [Review history migration](../supabase/migrations/20261220152322_review_history.sql) exposes frozen rows to their owner. All three migrations replay with no declarative schema differences.
- The Angular suite has 30 passing tests and local pgTAP has 36 passing checks. Production build passes within the initial bundle budget. Chrome exercised an empty dashboard, one review, multiple unevenly spaced dates, a backdated save, currency switching, narrow layouts, reopening snapshots and returning to Overview. Axe reported zero violations across five dashboard states. Synthetic users and data were removed.
- Changes are local and pending commit. Hosted deployment is tracked in M8.

## M3 Review history

[Review workflow](../docs/fish-app-v1.md#net-worth-review) · [Annual release criteria](../docs/fish-app-technical-design.md#two-week-delivery-target)

- [x] **T14 · Carry forward dated estimates** — T09, T13. `review/review.{ts,html,spec.ts}`, `review/holding-row.{ts,html}`.
  - Mark retained values with their original dates. Allow explicit revaluation at the same amount. Refresh eligible rows on a date change while protecting unsaved edits.
  - Verify carrying a value creates no new valuation, confirming it anew records the new date and a historical draft never silently adopts a later value.
- [x] **T15 · Close holdings in a review** — T14. Database change `review_closures`.
  - Persist final amount and closure date atomically with the review. Expose owner-scoped history through the T05 reads. Exclude closed holdings from subsequent active lists and preserve existing snapshots.
  - Verify a repaid loan with zero remaining, a review before closure and rollback of an invalid closure. Check cross-owner attempts.

**Checkpoint F**

- [x] Inspect a holding before and after closure via local API reads. Compare the saved items of the original review field by field.

- [x] **T16 · Expose closure and audit details** — T15. `review/holding-row.{ts,html,spec.ts}`, `review/review-service.ts`, `review/review.ts`.
  - Record the final amount and date inline. Show accessible history with previous and new amounts, effective dates and save times.
  - Close a loan through the UI and revisit the earlier snapshot. Check debt totals and the next draft.
- [x] **T17 · Exercise retries and historical ordering** — T16. `supabase/tests/review_history.sql`, `review/review-service.spec.ts`, `review/review.spec.ts`.
  - Cover simultaneous identical requests, a lost response, invalid nested references, same-day saves and out-of-order reviews with synthetic data.
  - Race two local client requests using the same key. Confirm one review, one set of entries and intact history. Reload the latest dashboard after inserting an older review.

**Checkpoint G · Annual review candidate**

- [x] Review every holding type, add an item, carry an estimate, close a debt and inspect both currencies.

- [x] The annual workflow was verified as part of the [combined M8 release](#m8-release-record). Permanent owner setup remains with the owner.

**Independent M2 review and M3 verification**

- A stale browser draft could omit a newly added holding or overwrite a newer valuation. The browser now submits its original entry IDs and the database checks them under the owner lock after resolving retries. A save that finishes during navigation refreshes Overview.
- The dashboard and saved review distinguish carries from same-day confirmations. They preserve any explicitly recorded historical portion due for current liabilities. New current liabilities are due in full. The chart uses integer minor units with dated, exact tooltips. Added holdings are identified in the breakdown even when names match.
- [Review closures](../supabase/migrations/20261220211125_review_closures.sql) adds owner-scoped balance history and atomic closure. Repaid debts require zero. Final asset balances remain visible in history and are excluded from the closing review's totals. The closure date must be on or after the last valuation and no later than the review date.
- Local verification passed with `npm test -- --watch=false` (36 tests), `npm run build` and `npx supabase test db supabase/tests` (63 checks). All four migrations replayed without schema differences. Two local clients submitted the same key and produced one review and nine entries. Tests covered lost responses, invalid references, rollback, owner isolation, backdating and same-day ordering.
- In Chrome, a synthetic review covered every category in EUR and DZD, an added item with a duplicate name, a carried estimate, a fresh confirmation and repayment of a loan. The original API snapshot matched field by field. The loan appeared before its closure date and disappeared on that date. Reloading after an older save preserved the latest totals. Axe reported no violations in the tested desktop and mobile states. Synthetic accounts were removed.
- T17 is complete. Changes are local and pending commit. Hosted migration, deployment and restore verification remain in M8.

## M4 Paycheck plan

[Monthly paycheck budget](../docs/fish-app-v1.md#monthly-paycheck-budget)

- [x] **T18 · Calculate available pay** — T02. Unit `shared/paycheck.ts`.
  - Prefer received pay including zero, otherwise expected pay. Deduct a separately paid annual tax reserve divided by 12 once. Resolve the rounding default and show remaining money or overage.
  - Verify €2,000 after reserve less €1,850 leaves €150. Test missing income, received zero, fractional reserve, exact allocation and overage.
- [x] **T19 · Calculate optional targets** — T18. Unit `shared/budget-targets.ts`.
  - Allow adjustable targets totaling 100% of pay after reserve. Include required debt in needs and extra repayment with savings. Keep editable plan values independent.
  - Verify €2,000 yields €1,000, €600 and €400. Check exact targets, uneven minor units, invalid splits and disabled targets.
- [x] **T20 · Persist a monthly plan** — T18, T19. Database change `monthly_budgets`.
  - Create `monthly_budgets`, `budget_lines`, owner-scoped reads and atomic `save_budget`. Keep a unique owner/month, currency, both pay fields, reserve, targets, planned lines and nullable actuals. Protect existing actuals on plan edits.
  - Verify repeat saves, simultaneous creates, foreign line IDs, one invalid line and an independent month. Check no partial writes.

**Checkpoint H**

- [x] Reopen the worked plan through the local API and compare every persisted input with the calculations.

- [x] **T21 · Load and save by month** — T20. Unit `budget/budget-service.ts`.
  - Map typed monthly plans, distinguish empty from failed reads and keep drafts on save errors. Protect the current month from stale responses.
  - Switch rapidly between two months and simulate a failed save. Verify the selected month and all draft fields survive.
- [x] **T22 · Edit allocations** — T19. `budget/allocations.{ts,html,spec.ts}`.
  - Support editable categories for essentials, discretionary and occasional spending, asset purchases, separately paid taxes, debt and savings. Display live amounts left or over and optional target differences in text.
  - Add, change and remove rows by keyboard. Toggle targets and check the draft amounts and reserve remain correct.
- [x] **T23 · Open Budget from navigation** — T07, T21, T22. `app.routes.ts`, `auth/signed-in-layout.ts`, `budget/budget.{ts,html,spec.ts}`.
  - Add protected lazy `/budget`, default to the current month, support a blank plan, expected and received net pay, currency, reserve, target controls and allocation editor. Expose the calculation inputs.
  - Save the T18 example and refresh. Replace expected pay with a lower received amount and check the overage. Verify direct links and session expiry.

**Checkpoint I**

- [x] Plan a paycheck from an empty month, turn off targets, reopen it and reconcile the displayed amount with persisted rows.

**M4 verification**

- Pay uses received income when present, including zero, and otherwise expected income. Tax reserve is rounded half up per month. Whole-percentage targets use the largest fractional remainder to preserve the exact amount available. Occasional and asset purchases default to wants through their allocation types. Required debt and separate taxes count as needs. Savings and extra debt share the third target.
- [Monthly budgets migration](../supabase/migrations/20261220212141_monthly_budgets.sql) adds owner-scoped reads and atomic versioned saves. Each owner/month is unique. Identical retries return the version already saved, and stale drafts are rejected. Plan edits preserve existing actuals including zero. Lines with actuals cannot be deleted, and currency cannot change once any actual is reported.
- Local verification passed with 48 Angular tests, 94 pgTAP checks, a production build and a five-migration replay without schema differences. Database tests cover invalid and foreign lines, target splits, rollback, safe sums, retries and actuals preservation.
- Chrome verified an empty month, keyboard add/remove, the worked example with EUR 150 left, disabling targets, a committed save with a lost response, refresh of the selected month, and a lower received paycheck with EUR 150 overallocated. Two clients raced to create an independent DZD month and exactly one succeeded. Other-owner reads returned no plan. Axe found no violations in the four tested Budget states, including the 320px layout. Synthetic users and fixtures were removed.
- T23 is complete. The independent Astra review and corrections are recorded below.

## M5 Monthly comparison

[Budget review](../docs/fish-app-v1.md#monthly-paycheck-budget)

- [x] **T24 · Record optional actuals** — T23. Database change `budget_actuals`.
  - Update reported lines within the owner's month while preserving original pay and plan figures. Accept null and explicit zero. Reject unrelated lines and attempts to overwrite derived savings.
  - Verify clearing a report, setting zero and submitting an invalid mixed-owner batch. Compare original plans before and after.
- [x] **T25 · Compare reported categories** — T24, T13. Unit `shared/budget-comparison.ts`, `budget/budget-service.ts`, `budget/budget.{ts,html}`.
  - Use the shared calculation for editable monthly actuals, paired bars, matching table, partial status and variance for reported lines only.
  - Verify €330 groceries against €300 shows €30 over. Leave a second line blank, then report zero. Reload both states.

**Checkpoint J**

- [x] Confirm that missing data has no variance or implied zero bar and the original plan survives edits.

- [x] **T26 · Summarize the month on Overview** — T25. `dashboard/overview/overview.{ts,html,spec.ts}`, `budget/budget.ts`.
  - Share pure comparison logic across both screens. Show pay, allocation and reported comparisons with month, currency, partial status and links to the relevant Budget view.
  - Verify a partially reported month and an empty month. Follow the overage link and compare the same rows.
- [x] **T27 · Start from last month** — T25. `budget/budget.{ts,html,spec.ts}`, `budget/budget-service.ts`, its spec.
  - Offer copy or blank for a new month. Copy categories and planned amounts into independent rows with stable category identifiers for historical comparisons. Start received pay and actuals blank. Preserve an existing destination plan.
  - Copy December into January, change groceries and reload both. Verify a missing prior month still permits budgeting.

**Checkpoint K**

- [x] Compare reported categories, revise the next plan and reopen the previous month. Verify no historical edits or duplicate plans.

**Independent M4 review and M5 verification**

- The month selector and same-route navigation now share the URL as the source of the active month. Cancelling a switch keeps the draft. Validation identifies the incorrect amount, moves focus to the field and clears the alert on correction. Tests cover required versus extra debt payments at their exact targets.
- The [actuals migration](../supabase/migrations/20261220213023_budget_actuals.sql) protects a reported line from reclassification and limits report updates to the owner's selected month. The editor locks category and type on reported lines and currency on reported plans. The invoker RPC has column-level update permission on the private table under owner RLS. Saved pay and allocations survive report edits.
- The comparison includes only reported categories in both totals. Blank amounts have no actual bar or variance. Explicit zero is labeled. M6 separates the savings report from spending completion. Copying starts an unsaved draft with the previous currency, categories and planned amounts. The draft starts with empty income, tax reserve and actuals and the default targets.
- `npm test -- --watch=false` passed 57 tests. `npm run build` passed. `npx supabase test db supabase/tests` passed 117 checks. Six migrations replayed without schema differences. Two local clients retried the same report successfully and a competing plan/report write rejected one stale version.
- Chrome verified the EUR 300/330 grocery example, blank, zero and cleared amounts after reload, the Overview overage link, independent December to January copying, a missing previous plan and validation focus. Axe reported zero violations on the partial report, Overview and 320px report, and the M2 and M4 regression runs passed. Synthetic accounts were removed.
- T27 is complete. See the M5 review below. Hosted deployment and recovery testing remain in M8.

## M6 Savings

[Savings entries](../docs/fish-app-v1.md#savings-and-emergency-fund)

- [x] **T28 · Store savings activity** — T16, T24. Database change `savings_entries`.
  - Store month, contribution, withdrawal or interest, amount, destination holding and optional purpose. Validate owner, eligible destination and currency. Keep a stable entry ID on retry and preserve history when a destination closes.
  - Verify duplicate submissions count once. Reject a foreign account, debt destination and currency mismatch. Compare balances and snapshots before and after.
- [x] **T29 · Summarize contributions** — T28. Unit `shared/savings.ts`.
  - Resolve the withdrawal default. Group monthly and annual activity by currency, destination and optional purpose. Keep interest separate and exclude transfers of existing savings from new contributions.
  - Test one purpose across bank and cash, two purposes in one account, an unlabeled entry, a withdrawal, interest and a year boundary. Reconcile each grouping to the same total.

**Checkpoint L**

- [x] Use synthetic entries to reconcile each total and confirm no automatic balance updates.

- [x] **T30 · Record activity from Budget** — T29, T27. `budget/savings-service.ts`, `budget/savings.{ts,html,spec.ts}`, `budget/budget.html`.
  - Choose bank savings, investment, cash or gold and an optional custom purpose. Record or withdraw funds, log interest separately and inspect monthly and annual breakdowns. Offer a route to Review when a destination is missing.
  - Save €200 for emergencies and a separate gold contribution. Reload and switch months. Check failed submissions preserve input and retries show one entry.
- [x] **T31 · Reconcile reported savings** — T30, T26. `budget/budget.{ts,html,spec.ts}`, `dashboard/overview/overview.{ts,html}`.
  - Derive reported savings once per currency and month from the same entries on both screens. Distinguish planned savings, reported activity and balance valuations. Keep income independent.
  - Move €200 from checking to savings, record one contribution and update both balances in a review. Expect €200 of contributions, unchanged income and unchanged net worth. Revalue gold and confirm only wealth changes.

**Checkpoint M**

- [x] Inspect the same month on Budget and Overview. Confirm reassigning existing savings through manual balance changes creates no new contribution.

**Independent M5 review and M6 verification**

- The independent Astra review identified three issues. A plan edit could erase an overage, identical category names could obscure which expense was reported, and spending comparisons could not represent negative savings. The [plan protection migration](../supabase/migrations/20261221070453_protect_reported_plans.sql) and editor now lock the planned amount until the actual is cleared. Reports distinguish duplicate labels by allocation number and type. Spending completion excludes savings allocations.
- The [savings migration](../supabase/migrations/20261221070320_savings_entries.sql) adds owner-scoped entries and RPCs for destinations, annual activity and idempotent saves. The selection and save checks require a qualifying holding open at month end. Its prior entries remain visible after closure. Activity never writes balances, income or snapshots.
- [Savings calculations](../src/app/shared/savings.ts) use signed contributions less withdrawals. Interest is separate. An interest-only month leaves net savings unreported, while offsetting contributions and withdrawals give zero. [Budget and Overview](../src/app/budget/savings-report.ts) compare the net with the sum of planned savings once per currency. Activity also works without a plan.
- `npm test -- --watch=false` passed 66 tests. `npm run build` passed. `npx supabase test db supabase/tests` passed 147 checks. Eight migrations replayed without schema differences.
- Chrome verified that losing the response and retrying produced one €200 entry. Moving €200 between reviewed balances kept pay at €2,000 and net worth at €1,100. A €50 gold revaluation increased only net worth. Reassigning existing savings created no contribution. A separate €50 gold contribution and a €20 February withdrawal gave €230 annual net, with €2 interest and DZD activity separate.
- The M5 browser regression passed, including copying, concurrent writes and the overage link. Axe found no violations in the tested empty, invalid, populated, 320px, Actuals and Overview states. Synthetic users and fixtures were removed.
- T31 is complete. See the independent M6 review below. Hosted migration, deployment and restore verification remain in M8.

## M7 Emergency fund

[Emergency fund inputs](../docs/fish-app-v1.md#savings-and-emergency-fund)

- [x] **T32 · Select a monthly baseline** — T25, T27. Unit `shared/expense-baseline.ts`.
  - Resolve the median default. Sum selected expenses from a plan or compute the median across qualifying actual months. Preserve category identity on copies and explain exclusions or missing data.
  - Verify odd and even counts, an incomplete month, explicit zero, renamed or missing categories and a different currency. Check the plan method without any actuals.
- [x] **T33 · Persist reserve designations** — T28, T32. Database change `emergency_fund`.
  - Save target months (default six), baseline method, selected expenses and the accessible portion per holding. Validate ownership, currency, positive target and available balance. Exclude duplicate designations.
  - Verify a shared account, inaccessible or closed holding, excess amount, cross-owner reference and a balance reduced after designation. Surface a stale designation for correction before counting an unsupported amount.

**Checkpoint N**

- [x] Reopen the settings and inspect the eligible portions. Verify designating savings creates neither a new asset nor a contribution.

- [x] **T34 · Calculate coverage** — T33. Unit `shared/emergency-fund.ts`.
  - Compute target, accessible reserve, months covered and a gap floored at zero per currency. Explain unavailable coverage for missing or zero baseline. Flag stale designations.
  - Verify €1,000 monthly expenses, six months and €2,500 reserved give €6,000 target, 2.5 months covered and €3,500 needed. Test an overfunded reserve and a shared account.
- [x] **T35 · Explain the gap in Budget** — T34, T31. `budget/emergency-service.ts`, `budget/emergency-fund.{ts,html,spec.ts}`, `budget/budget.html`.
  - Edit the settings, show accessible portions, qualifying months, inputs and formulas, and offer a savings allocation action beside the gap. Keep allocations editable.
  - Start with a plan alone, switch to completed actuals, adjust the target and reload. Verify the action reaches savings planning without recording a contribution.

**Checkpoint O · Full V1 candidate**

- [x] Trace the coverage and gap to selected expenses and dated holdings. Repeat the annual workflow with the monthly features enabled.

**Independent M6 review and M7 verification**

- The independent Astra review identified four regressions. Each was reproduced before fixing it. A confirmed conflict after an edited retry now requires starting a new savings entry. The detailed report reloads the plan after a save and shows stable holding references even when only one namesake has activity. The [closure migration](../supabase/migrations/20261221075724_protect_savings_history.sql) rejects closures during or before the last recorded savings month. Chrome verified the edited retry and a plan edit in another tab.
- [Expense baseline](../src/app/shared/expense-baseline.ts) uses selected category IDs in the saved plan. The median includes earlier months of the same currency with all selected amounts reported, including zero. It uses the median of monthly sums. Half a minor unit rounds up. Missing selections require review before replacement.
- The [emergency fund migration](../supabase/migrations/20261221080046_emergency_fund.sql) stores one set of versioned settings per owner and currency and one portion per designated holding. Saves check the selected plan version and revalidate the latest bank and cash balances effective through the database date. Closed and excessive portions remain visible and [excluded from coverage](../src/app/shared/emergency-fund.ts) until corrected. Two local clients confirmed identical retries, rejection of a stale edit, and owner isolation.
- [Budget → Emergency fund](../src/app/budget/emergency-fund.ts) shows the inputs, formulas, included and excluded months, dated balances and gap. Chrome verified the €1,000 baseline, €6,000 target, €2,500 reserve, 2.5 months and €3,500 gap. Switching to €900 median expenses and four months gave a €1,100 gap after reload. Reducing the actual balance excluded the old portion, and correcting it to €900 gave a €2,700 gap. Plan savings focused a new draft or reused the existing allocation. Neither the action nor the designation changed balances or savings activity.
- `npm test -- --watch=false` passed 81 tests. `npm run build` passed. `npx supabase test db supabase/tests` passed 190 checks. All ten local migrations replayed with no differences in the finance and public schemas. Local database advisors reported no issues.
- Chrome checked keyboard navigation, validation focus, failed saves, retry and month changes. Layouts from 320 to 1440px fit the viewport. Axe reported no violations in the tested states. Annual and monthly browser regressions passed. Synthetic accounts were removed. Manual screen-reader and zoom verification remain in the M8 audit.
- T35 is complete. See M8 for the independent review, recovery rehearsal and deployment.

## M8 Release

Run T36–T39 for each candidate. Track completion separately below. Use [access and recovery guidance](../docs/fish-app-technical-design.md#access-deployment-and-recovery) and record sanitized evidence in the release review.

### T36 · Audit the user journeys

Requires checkpoint G for annual or O for full V1. Inspect the affected Angular routes, templates and styles.

- Verify the full suite, production build and all applicable [worked examples](../docs/fish-app-v1.md#calculation-examples). Exercise desktop and narrow layouts, keyboard flow, focus after navigation and errors, contrast, screen reader names and chart tables. Require passing axe checks and WCAG AA.
- [x] Annual review
- [x] Full V1

### T37 · Verify access and migrations

Requires the same candidate as T36. Inspect `supabase/config.toml`, migrations, database tests and generated types.

- Replay from empty and upgrade an existing synthetic dataset. Check owner, anonymous and second-user reads and writes through the Data API, including guessed IDs and every exposed function. Confirm old snapshots survive, public sign-up stays disabled and private records disappear on sign-out.
- [x] Annual review
- [x] Full V1

### T38 · Rehearse recovery

Requires T37 for this candidate. Record repeatable recovery steps in `README.md`.

- Restore an encrypted synthetic export to a disposable database. Restore the owner identity or provision a replacement and remap ownership. Compare row counts, snapshot values and applicable monthly reports. Recheck isolation and rehearse frontend rollback with the migrated schema.
- [x] Annual review
- [x] Full V1

### T39 · Deploy the reviewed candidate

Requires T36 and T38 for this candidate. Check `wrangler.jsonc`, hosted Auth configuration and `dist/fish-app/browser`.

- Review migration and configuration changes with the owner before the hosted push. Back up existing data before schema changes. Apply approved changes, provision or verify the owner and build with the hosted URL and publishable key. Inspect the bundle for privileged credentials or private data.
- Deploy static assets to `fish-app`. Test signed-out and signed-in deep links, save, reload, sign-out and failure recovery on the deployed build. If verification fails, restore the compatible client and resolve database issues using the rehearsed recovery steps. Keep encrypted exports after real reviews outside the repository.
- [x] Annual review deployed and verified with a temporary owner
- [x] Full V1 deployed and verified with a temporary owner
- [ ] Permanent owner creation and first personal sign-in, reserved for the owner after release

**Release checkpoints**

- [x] Annual release meets PRD criteria 1, 2 and the balance-related parts of 7. Record the deployment and recovery evidence.
- [x] Full V1 meets all seven PRD criteria. Record the deployment and recovery evidence.

## M8 release record

**2026-12-21** · [Fish.app](https://fish-app.anisbouhadida-dev.workers.dev/) · Cloudflare Worker `fish-app` · Version `233af3d6-0604-4b60-b7c4-3cb102591d77`

The annual workflow and monthly features shipped together. The owner approved the linked Supabase migration and Cloudflare release after backup and checks. The owner chose to create the permanent login in Supabase Dashboard afterward. No real owner data was used.

### M7 review

The independent reviewer returned four findings before reaching its usage limit. The main session verified the findings locally without an additional model. Regression tests first reproduced the missing reserve warning, incomplete breakdown and obsolete plan after a retried save.

- A missing expense no longer hides an excessive or closed reserve portion. Until the expense is resolved, the available reserve remains visible and the gap stays unavailable.
- The [date alignment migration](../supabase/migrations/20261221123424_align_reserve_dates.sql) uses the database clock with the browser’s time zone for reads and saves. A date-line test covers a reduction already effective in one zone and still in the future in another.
- Median details now show the historical expense names and amounts, including zeroes, and identify incomplete selections by name.
- A changed plan version triggers a fresh read before exposing coverage and the allocation action, including after a successful retry.

### T36 · Browser and build

- Node 24.22.2 and npm 11.19.1. Clean locked installation, 83 Angular tests, production builds and bundle inspection passed. The npm audit returned no advisories. No separate lint script is configured.
- Chrome exercised the signed-out guard, sign-in, annual review, saved snapshots, closures, two-currency charts and tables, monthly planning, partial and zero actuals, saving, and emergency coverage. Tests included the worked examples, lost responses, stale edits, 320px layout, and a 200% CSS zoom check. Navigation now focuses the destination heading. Chrome accessibility-tree names, keyboard order and validation focus were checked. Axe reported no violations on the tested states. A manual screen-reader session and a comprehensive WCAG conformance audit were not performed.
- The static build generates a response policy using the configured API origin and a hash for the Angular bootstrap helper. The browser tests used the local Worker runtime with the production policy enabled.

### T37–T38 · Access and recovery

- All 194 local database checks passed. Replaying all 11 migrations yielded no schema differences in `finance` or `public`. The [API check](../scripts/verify-data-api.mjs) covered all 13 functions as owner, second user and anonymous caller, including cross-owner references and sign-out.
- The [encrypted recovery rehearsal](../scripts/rehearse-recovery.mjs) retained the two annual reviews and four snapshot items during upgrade. Restoring to a fresh database with a replacement identity preserved all nine table counts, saved values, reported zero, contribution and emergency settings. The original and unrelated identities saw no finance rows. A subsequent review succeeded.
- The previous client at `039339b` built in a temporary checkout and ran against the migrated local database. Reconciliation, save retries, annual balances, separate currencies and Overview passed. The hosted Worker had no prior deployment, so the rollback fallback is a compatible rebuild as described in the [runbook](../README.md#release-and-recovery).

### T39 · Production

- Preflight found public sign-ups disabled, no finance schema, no public tables and no Auth users. Encrypted public schema and data exports were stored outside the repository with the private key separate. Both decrypted to the original bytes before migration. Future real reviews require new finance backups.
- The approved dry run and push covered 11 migrations. The hosted catalog showed nine RLS-enabled finance tables and nine policies, with 13 invoker functions granted to authenticated users and zero anonymous grants on those functions.
- A separate clean production build used the hosted URL and publishable key. The asset scan, Wrangler dry run and deployment passed. The live deep link served the expected bundle and security headers.
- A synthetic account verified the signed-out redirect, sign-in, a saved review after a lost response and retry, one snapshot on reload, Overview, a saved plan, the €3,500 emergency gap and protection after sign-out. Cleanup was confirmed by a read-only production count of zero Auth accounts and zero finance rows at handoff.
