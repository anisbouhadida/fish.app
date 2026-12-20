# Fish.app V1 implementation plan

M0 turns the [PRD](../docs/fish-app-prd.md#acceptance-criteria), [V1 workflows](../docs/fish-app-v1.md) and [technical design](../docs/fish-app-technical-design.md) into an [ordered checklist](todo.md). Use the checklist to track progress. M1–M5 are complete locally. Run M8 before using the annual review with real data. Continue V1 feature work at T28 after M5 review.

## First usable release

The two-week target is a private annual review. The owner can sign in, enter assets and debts in one sitting, save, reload and explain each currency's total. A subsequent review preserves the first one. A tested restore must recover both. Prioritize this path if time is tight.

M1–M3 deliver that workflow. Run the release checks in M8 on the annual build before using real data, then repeat them for full V1 after M7. M4–M7 add monthly planning, comparison, savings and emergency coverage. Bank connections, imports, payslip extraction, currency conversion and the full income and expense statement stay in [later releases](../docs/fish-app-prd.md#later-releases).

## Task index

| Milestone                                                | Tasks   | Depends on                    | Demonstration                                                    | PRD criteria   |
| -------------------------------------------------------- | ------- | ----------------------------- | ---------------------------------------------------------------- | -------------- |
| [M1 · First review](todo.md#m1-first-review)             | T01–T09 | Existing sign-in              | Add holdings and debts, save once and reload the dated list      | 1, 2, 7        |
| [M2 · Overview](todo.md#m2-overview)                     | T10–T13 | M1                            | Inspect separate EUR and DZD totals, ratios, changes and history | 1, 2, 7        |
| [M3 · Review history](todo.md#m3-review-history)         | T14–T17 | M1, M2                        | Carry a value, close a debt, backdate a review and retry a save  | 1, 2, 7        |
| [M4 · Paycheck plan](todo.md#m4-paycheck-plan)           | T18–T23 | M1 money and navigation       | Allocate pay with optional targets and reopen the month          | 3, 7           |
| [M5 · Monthly comparison](todo.md#m5-monthly-comparison) | T24–T27 | M4, M2 chart                  | Report partial actuals and revise the next month                 | 3, 4, 7        |
| [M6 · Savings](todo.md#m6-savings)                       | T28–T31 | M3 holdings, M5 actuals       | Trace a contribution once through Budget and Overview            | 5, 7           |
| [M7 · Emergency fund](todo.md#m7-emergency-fund)         | T32–T35 | M5 expenses, M6 destinations  | Change the baseline and inspect coverage and gap                 | 6, 7           |
| [M8 · Release](todo.md#m8-release)                       | T36–T39 | M3 for annual, M7 for full V1 | Restore a backup and exercise the deployed workflows             | All applicable |

Work in milestone order by default. Pure calculation tests can proceed alongside their SQL counterparts once inputs are agreed. Serialize schema changes, generated types, routing and edits to the same screen. Keep the annual release independently buildable while monthly features are under development.

## Where to build

- Extend [the lazy routes](../src/app/app.routes.ts) with protected `/review` and `/budget`. Keep `/` for [Overview](../src/app/dashboard/overview/overview.ts). Move its sign-out and session-loss handling into the shared authenticated layout so direct links behave consistently. Reuse [Auth](../src/app/auth/auth.ts) and [SupabaseClient](../src/app/shared/supabase-client.ts).
- Follow [AGENTS.md](../AGENTS.md) for Angular 22. Use typed reactive forms for drafts, signals for view state and typed feature services for persistence. Keep pure functions under `src/app/shared/`. Each detail view and chart uses the same calculated rows as its headline and readable table. Keep savings and emergency controls reachable from Budget or Overview.
- Follow [local setup](../README.md#supabase-development) for project `fish`. Keep the generated public types in sync with the review functions. Maintain declarative SQL under `supabase/schemas/`, migrations under `supabase/migrations/` and synthetic pgTAP cases under `supabase/tests/`.

## Data contracts and failure cases

| Risk                                | Decision                                                                                                                                                                                                                                  | Test that catches a regression                                                                                                 |
| ----------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| A crafted request crosses owners    | Derive ownership from the session. Apply RLS to every private record, check referenced IDs against the same owner and restrict function grants. Keep review storage outside exposed schemas. Use caller privileges by default.            | Exercise reads, writes and nested references as owner, second user and anonymous caller through the API.                       |
| Precision loss or mixed currencies  | Parse decimal input into integer minor units. Enforce a shared safe range for values and totals in SQL and TypeScript. Group by currency before arithmetic. Round ratios only for display.                                                | Test fractional input, overflows, zero, missing inputs and identical numeric amounts in both currencies.                       |
| Partial writes or duplicate reviews | Save new holdings, changed entries, review header and frozen items together via `save_review`. Scope a unique request ID to the owner. Reuse it for a retry of the same payload. Return the original result and reject conflicting reuse. | Inject an invalid final row, race two identical submissions and retry after a lost response. Count all affected rows.          |
| History changes retroactively       | Append effective dates and save timestamps with deterministic tie-breaking. Freeze labels, classifications, amounts, due portions and valuation dates. Read charts from snapshots ordered by review date.                                 | Insert an older review last, then close a debt. Compare earlier snapshots field by field.                                      |
| A plan loses its original figures   | Save one header and its lines per owner and calendar month atomically via `save_budget`. Copy planned values into independent rows. Limit actuals edits to reported fields.                                                               | Load two months, revise the second, then verify the first. Fail one line and reload the full prior version.                    |
| Savings counted twice               | Derive reported savings from entries by month and currency. Preserve holdings as manual valuations. Count only designated accessible portions toward emergency coverage.                                                                  | Transfer €200, revalue gold and record interest separately. Check income, contributions, coverage and net worth independently. |

## Decisions to confirm during implementation

T04 uses the dated balance rule below. The remaining defaults are proposals for cases the examples leave open. Resolve each before its listed task and record any change in the relevant spec.

| Before | Question                                           | Proposed behavior                                                                                                                                                                          |
| ------ | -------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| T04    | Which balances belong in a backdated review?       | Offer the latest entry effective on or before the selected date. Require explicit historical input for an item with only later values if included. Order same-day reviews by save order.   |
| T18    | How should fractional minor units be allocated?    | Round the monthly tax reserve to the nearest minor unit, half up. Distribute target remainders by largest fractional share with stable group order for ties. Preserve the available total. |
| T29    | How should withdrawals appear in reported savings? | Show contributions and withdrawals separately and use their difference for monthly net savings. Keep interest separate. Show an unreported month as unavailable.                           |
| T32    | Which months qualify for a median?                 | Use prior months in the same currency with every selected expense reported, including explicit zeroes. Take the median of monthly sums. Show the included months.                          |

## Working and verification loop

1. Read the next unchecked task, its linked workflow, existing types and nearby tests. Check `git status --short`. Use `incremental-implementation` and `test-driven-development` to reproduce the expected behavior with a failing test, implement it and rerun the focused check.
2. For database work, use `api-and-interface-design` and `security-and-hardening`. Review SQL, privileges and isolation with synthetic records locally. For Angular use `frontend-ui-engineering` and the repository's `angular-developer` conventions. Verify version-sensitive APIs with `source-driven-development`.
3. Run the applicable checks below and the task's specific verification. At every checkpoint run the full tests and build, review the diff for regressions and exercise the integrated path. Use `code-review-and-quality` and an independent review of ownership, concurrent writes and financial calculations. Record failures and fixes before checking off the task.
4. At a handoff, record the last completed task, next task, changed files or commit, commands and outcomes, and open decisions in the checklist. Keep evidence synthetic. Include UI screenshots and migration or configuration changes in the relevant PR.

| Check    | How to run from the repository root                                                                                                                                                                                                                                                                                                                                                    |
| -------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Setup    | Use Node 24.15.0 or later in 24.x and `npm ci` on a clean checkout. Follow the README for Docker, local Auth and public client configuration.                                                                                                                                                                                                                                          |
| Unit     | Run `npm test -- --watch=false --include='**/money.spec.ts'` with the relevant spec filename. Run `npm test -- --watch=false` and `npm run build` at checkpoints.                                                                                                                                                                                                                      |
| Database | Run `npx supabase db schema declarative sync -f review_storage --apply` with the task's migration name locally. Inspect the generated migration and run `npx supabase test db supabase/tests`. Refresh `src/app/shared/database.types.ts` from successful `npx supabase gen types typescript --schema public` output when the API changes. Replay migrations on a disposable database. |
| Browser  | Run `npm start` and check the task at `http://localhost:4200/`. Test direct navigation, reload, session expiry, empty and failed requests, keyboard focus and narrow layouts. Run axe and manually verify WCAG AA including contrast, labels and chart alternatives.                                                                                                                   |
| Release  | Use `shipping-and-launch` with the M8 checklist. Verify a recovery path before hosted changes. Follow the README's approval requirement for hosted migrations and configuration.                                                                                                                                                                                                       |
