# Fish.app · First visit, loading and recovery

## Current local direction

Follow [Silk B for application states](../DESIGN.md#silk-b-for-application-states) for the current behavior. Full-page failures use the animated dive across signed-in pages. Overview and Net worth each have one recovery action for partial failures. Net worth reads can fail independently. Budget keeps its full-page recovery, with partial failures deferred to the Budget redesign.

The premium experience standard in [DESIGN.md](../DESIGN.md#overview) applies to future work. For short waits, keep the outgoing page visible where browser support allows. After 300 ms, Turn fades in with gently moving fins and rippling water. Show the next page as soon as it has useful data, fading in the heading, summary and details in order. Budget retains its compact still illustration. Overview and Net worth keep usable results visible while pending amounts use pale lilac placeholders. Next, review empty states and confirm that each appears only when the relevant reads establish what is missing.

### Local verification history

The transition pass covered 228 passing Angular tests, a production build and static asset checks. Chromium and WebKit used synthetic responses at 320, 390, 768, 1024 and 1440 CSS pixels. All 220 axe scans were clear. At a simulated 210 ms wait, both browsers kept the outgoing page visible and skipped the fish. Checks also covered slow and interrupted loads, keyboard navigation, reduced motion and partial responses. Without the View Transitions API, the page body can briefly be empty before content fades in. Physical devices, screen readers and live network timing remain unverified.

The loading pass covered 219 passing Angular tests, a production build and static asset checks. Chromium and WebKit used synthetic responses at 320, 390, 768 and 1440 CSS pixels. The 152 axe scans found no violations. Checks included motion settling, reduced motion, the static fallback, partial reads, navigation between failed pages and retry. Physical devices, screen readers and live backend timing remain unverified.

The earlier Net worth pass covered 212 passing Angular tests and a successful production build. Browser checks used synthetic data for seven Net worth scenarios across four viewport widths in Chromium and WebKit. The Overview pass covered six partial failure combinations across four widths.

### Earlier full-page error checks

All 199 Angular tests passed, along with the production build and static asset checks. Chromium and WebKit each covered 11 simulated failure cases at 320, 390 and 1440 CSS pixels. The 66 axe scans found no violations. Browser checks also covered repeated failures, recovery, reduced motion and the static fallback with canvas disabled. These checks used synthetic responses and browser viewports. Physical devices, screen readers and live backend behavior remain unverified.

## Original Silk B release

**Implemented in Angular · Silk B** · The [shared state component](../src/app/shared/silk-state.ts) uses a resting betta for an empty state, a turning fish for a wait, and a disappearing tail for a failed read. The login photograph and database are unchanged.

[Original comparison](../design-system/fish-app/first-use/index.html) · [Study recording](../design-system/fish-app/first-use/silk-retry.gif) · [Final art direction](../design-system/fish-app/first-use/DESIGN.md) · [Artwork and prompts](../design-system/fish-app/first-use/artwork.md)

### Original implementation notes

Only one illustration appears on a screen. Each independent request retains its status and retry action. Overview waits for successful reads before showing the two setup actions together. It describes the selected month and known balances without inferring that the account has no older plans. This uses the existing reads for history, the month’s plan and savings activity for the year.

### Original implementation checks

All 197 Angular tests passed. The production build and static asset checks passed without size warnings. Chromium and WebKit each covered 272 combinations of viewport, screen and state with synthetic responses. The checks found no axe violations or page overflow. The viewport widths ranged from 320 to 1440 CSS pixels. Cases included slow loads, independent failed reads, retry with the keyboard, missing artwork, reduced motion and populated accounts. In the 390 px Net worth recording the actions stayed at the same vertical position during error, retry and recovery.

The mobile checks used browser viewports. Physical devices, VoiceOver and production network timing remain unverified.

### Production release

- Commit `0030b1f` was pushed to `origin/main` and deployed to Fish.app on December 27, 2026 at 18:01 UTC. Worker version `ec1a60f3-7025-4adc-a72d-fd3990fda4e0` serves 100% of traffic. The prior version `9ba15e96-e8c6-4b59-9eed-86d1970bae9f` is the frontend rollback target.
- The clean hosted build, build verification and Wrangler dry run passed. All 23 served files matched the build. Four hosted deep links returned the application with Content Security Policy.
- Chromium and WebKit passed 80 hosted accessibility and layout checks across desktop and phone viewports. The checks used synthetic responses for sign-in, data reads, retry and sign-out. Separate signed-out browser checks verified the real sign-in page and protected redirects with the production Content Security Policy active. The linked authentication endpoint confirmed that public sign-up is disabled.

## Original comparison

The following comparison and proposed criteria document the original design study at `c2993ae`. The prototype keeps both assignments for comparison. The app always uses B.

![Fish.app Silk loading and error comparison](../design-system/fish-app/first-use/silk.png)

[Mobile comparison](../design-system/fish-app/first-use/silk-mobile.png) · [First visit](../design-system/fish-app/first-use/first-visit.png) · [First visit on mobile](../design-system/fish-app/first-use/first-visit-mobile.png) · [Net worth](../design-system/fish-app/first-use/net-worth.png) · [Savings on mobile](../design-system/fish-app/first-use/savings-mobile.png)

## Try the transition

Press **Play both** for a synchronized retry. Select any drawing for an Overview example. The dark toolbar changes the mapping, screen and scenario. Select Silk to return. All states opens the shared empty illustration with the selected set. The sample includes eight financial screens, a saved review and workspace startup. The sample month list uses English labels to keep the comparison consistent across browsers. Editing, saving and live requests are outside this study.

| Scenario | What to look for |
| --- | --- |
| Empty | One illustration introduces both first actions. Start plan preserves the month. Open Plan and check the empty allocation row. |
| Partial failures | Select Overview and switch among net worth, savings and budget requests. In Savings, compare a failed report and a failed destination list. Only independently verified amounts stay in view. |
| Workspace and saved review | A wait can resolve through Show result. A failed request has a retry. A saved review never offers an empty account setup. |
| [Loading](../design-system/fish-app/first-use/loading.png) | The waiting section shows the turning fish in B. Select Show result to reveal the sample data. |
| [Load error](../design-system/fish-app/first-use/error.png) | On Overview, savings and balances stay visible. Retry budget restores the plan. Try another view for a different failed request. |
| One balance | Open Net worth. A single valuation day gives one point and no invented change. Select DZD, then EUR. |
| Plan only | The plan works without a balance. Actuals knows the spending categories. No spending has been reported. |
| [Partial month](../design-system/fish-app/first-use/partial.png) | Transport is explicitly zero and two categories are blank. Interest is known while net savings is unavailable. |
| Complete month | Spending is EUR 950 of 1,000. Net savings is EUR 320 of 400. Both percentages now have a valid basis. |
| [New month](../design-system/fish-app/first-use/new-month.png) | January keeps the last dated net worth. Plan offers December’s allocations. Last month returns to December. |

## Findings and proposed acceptance criteria

### Milestone 1 · First visit and balances

1. **Overview.** The [template](../src/app/dashboard/overview/overview.html) hides the switch when there are no currencies. It sends first-time users to another empty screen through View breakdown. Without a plan the pay row and Spent disappear, and Net savings fills the width. The budget request also gates the independently sourced savings area. Use one welcome illustration for a confirmed first visit with both actions and direct links to Actuals and Savings. Keep EUR/DZD and the month controls. On a returning visit retain pay, available after reserve, Spent and Net savings even when one read fails. Add balance should take the selected currency directly to the ledger with both asset and liability options. Keep View breakdown available. Start plan should preserve the selected month. Each section owns its loading and error feedback.
2. **Net worth.** Removing the [chart](../src/app/review/net-worth-details.html) lets the actions move into its grid column and removes both indicators and the financial breakdown. Reserve the chart area, use the illustrated betta with no axes until the first real date, then plot actual daily closes. Place Manage balances and View history under the headline at every width. Keep Solvency, Liquidity, Assets and Liabilities visible. Explain missing inputs, such as unknown amounts due. A genuine zero or closed position still has history. Multiple saves on one day may change the headline comparison while the chart still has one point.
3. **Balances and History.** The [ledger](../src/app/review/review.html) loses its column headings and archive when no rows exist. Keep the two section headers, add actions and one short empty row per table. Use the compact mobile equivalent. Keep Closed holdings with a count and the dated history headings. Row-specific Update, History, Close and related actions require a real holding. Preserve prior receipts, draft safeguards and date order.

### Milestone 2 · Monthly budget

4. **Plan.** In [budget.html](../src/app/budget/budget.html), typing removes the entire starter row. In the local app at 390 px the pay input moved from y 418 to 318 CSS px on the first edit. Give Copy last month space in the Pay heading. Offer it when prior allocations are available and protect an existing draft. Keep [allocation headings](../src/app/budget/allocations.html) with one no-rows message, Add allocation and the summary. Show known zero totals. Leave available pay and remaining amounts unknown until pay is entered.
5. **Actuals.** A plan without spending rows replaces the report with a paragraph. With rows, [the report](../src/app/budget/actuals.html) also changes before any actuals are entered. Keep the report heading, comparison columns, chart location and savings summary. Without spending categories, explain the missing prerequisite in the first row and place Plan this month directly under that explanation. Show reporting totals only once spending rows exist. With categories, show planned amounts from the start. Count reported rows including explicit zero. Compare matched rows only, mark missing actuals in text and leave missing bars unplotted. Preserve known budget targets alongside the count. Show a whole-month percentage only when reporting is complete and the target is positive.
6. **Savings.** The [report](../src/app/budget/savings-report.html) can lose its three totals, and a quiet month can read like an empty year. Keep the selected month, target if known, contribution, withdrawal and interest slots. Retain annual history when the month is empty. Show net zero when entries cancel, negative net for net withdrawals, and a dash when there is only interest. In [entry](../src/app/budget/savings.html), explain eligibility at month end and link directly to Manage balances. For the implementation, put the destination prerequisite and action above the three disclosures on mobile in every state. Show the exact month-end date and a short list of eligible holdings when none qualify. Keep transfers in the balance workflow.
7. **Emergency fund.** The same spending check replaces nearly the whole [calculator](../src/app/budget/emergency-fund.html). Keep expenses, target, accessible reserve and both configuration areas. Offer Plan this month beside the resting fish when spending categories are missing. Introduce Still needed and coverage when the plan supports them. Let users calculate from a valid planned baseline before actuals. A zero or unknown baseline gives no coverage ratio. Show existing bank and cash portions only when independently verified for the relevant date and currency. A missing plan cannot establish a currency, a target or a zero reserve.

### Milestone 3 · Transitions, accessibility and regression

- **App startup and saved reviews.** The [document](../src/index.html) and [app shell](../src/app/app.html) both show a wait. Keep one stable, labeled workspace wait across bootstrap. The [entry point](../src/main.ts) needs a visible recovery action for startup failure. A saved review should keep the route back to history. Leave credentials, configuration and sign-out messages inline.
- **One illustration per view.** Use a shared state map. A blocking failure takes priority over a long wait, then an empty prerequisite. Each section still owns its status, context and recovery action. Keep chart-only failures near View history, and small empty lists or missing ratios in text. Preserve the edit and request identity if a save outcome is uncertain. Restrict the illustrated error to failed reads and workspace startup.

- **First use requires evidence.** An empty period alone cannot establish that the account is new. Check for balances and history across currencies, prior plans and savings across periods. Prefer existing owner-scoped reads. Where they cannot answer this, use the quiet fallback until a bounded owner-only existence check is available. Avoid downloading historical financial records just to choose artwork.
- **Keep context.** Show the heading and section structure while loading. Announce status once. Keep known independent figures visible. Never show the previous month’s amount under a newly selected month, show an error as an empty state or replace a failed request with a start action. In-flight responses must match the selected context.
- **Keep values honest.** A dash has an accessible reason. A dashed rule is decorative. A reported zero is a number. Render percentages only with a valid basis. Keep separate EUR and DZD rows when applicable and preserve integer minor units. Only real rows create row actions. Do not fabricate a chart or a sample balance in the app.
- **Verify implementation.** Test both first-save orders, a first liability, closed-only history, two saves in a day, backdating, a plan without pay, savings-only plans, blank versus zero, target zero, over-allocation, negative savings, partial failures and rapid period changes. Check focus and announcements, keyboard draft protection, retry, reduced motion, slow images, 200% zoom, long localized dates and large figures. Reserve intrinsic image dimensions using NgOptimizedImage. Test Chrome, WebKit, physical mobile keyboard and VoiceOver. Run Angular tests, production build and axe on the implemented workflows.

## Original study evidence and limits

A local synthetic account reproduced the blank, first-balance, missing-currency and partial-reporting paths. In the live local UI, reporting zero for only one of two categories preserved the zero but left the scope of reporting unclear. Test records and the temporary account were removed.

The offline Silk comparison passed 778 layout and asset checks in each of Chrome and WebKit at 320, 390, 768, 1024 and 1440 CSS px. Both assignments were exercised on the eight main screens, saved review and workspace. The 644 axe scans found no violations. A separate contrast check covers primary buttons in table rows. Tests also exercised keyboard replay, changing the loading illustration in place, both results appearing together, early navigation during retry, independent savings failures and reduced motion. No animations ran in the reduced-motion loading test.

The review identified three issues that were corrected. The horizon now stays inside the viewport. On mobile Actuals the explanation now precedes the action, and the primary link stays readable on its dark background. An independent screenshot review favored B for mobile legibility. This is a design judgment. Neither option has been user tested. The study used desktop browsers with simulated viewport sizes.
