# Fish.app · Overview and Net worth

The owner approved the three Net worth views and one change to the Overview preview. **View breakdown** is the only navigation button in the Net worth card. It opens Breakdown in the selected currency. The header’s **Net worth** link opens Balances. Overview ends at Net savings.

Follow the [iteration handoff](../docs/next-iteration-handoff.md) and [Design annual](../DESIGN.md). Keep the existing work on monthly reporting and savings. This is a navigation and presentation change. Preserve the [financial rules](../docs/fish-app-v1.md) and existing saved review links.

## Implementation order

- [x] **1. Balances.** In `src/app/review/` and `app.routes.ts`, keep `/review` as the default destination. Title it Net worth. Use Budget’s secondary navigation pattern for Balances, Breakdown and History. Share the EUR/DZD selection across views. Show the current dated total, assets and liabilities without counts or introductory copy. Retain inline updates, closures and individual balance histories. Test switching views and currencies, browser navigation, unsaved edits and pending saves. The existing guard only checks changes to `saved`.
- [x] **2. Breakdown.** Reuse the existing category disclosures and calculations from `dashboard/overview/breakdown` and `shared/net-worth.ts`. Place assets and liabilities side by side on desktop and stack them on phones. Show solvency and liquidity, with formulas under “How it’s calculated”. Test missing amounts due, zero denominators, closed holdings and refresh after saving.
- [x] **Checkpoint.** Verify that balances and category totals reconcile in each currency after adding, editing and closing a holding. Test an empty currency and a first save.
- [x] **3. History.** Move the chart, dated table and earlier receipts together. Keep one closing point per currency per valuation day. Show newest dates first with expandable holdings and save times. On phones show date, net worth and change, with assets and liabilities in the disclosure. Verify same-day saves, backdated corrections, missing comparisons and legacy receipts. Preserve the distinction between the headline’s last update and the history table’s previous recorded date.
- [x] **4. Overview.** Keep the currency selector, date, amount and change. Replace the current action with one bottom-aligned **View breakdown** button. Use the selected currency, for example `/review?view=breakdown&currency=DZD`. Remove the lower chart, breakdown and history once their destinations work. Check that a first-time user can reach Balances from an empty Breakdown. Test both entry points and confirm the selected budget month survives browser Back.
- [x] **Final verification.** Update affected documentation and UI assertions. Run `npm test -- --watch=false`, `npm run build` and the review pointer checks from the handoff. Verify desktop and phone layouts, keyboard, touch, zoom and axe with synthetic data. Capture the four screens for refinement.


## Verification record

- 162 Angular tests in 27 files pass, including currency-scoped editing, navigation guards and the transferred history and breakdown checks.
- The configured production build and static file verification pass.
- Chrome and WebKit passed the local Supabase pointer regression at 320, 375, 768 and 1440 CSS pixels. First save, replacement and closure reconcile across all three Net worth views. Test accounts and records were cleaned up.
- The built app passed 40 axe scans across the four views at widths of 320, 375, 768, 1176 and 1440 CSS pixels. Synthetic browser journeys exercised keyboard and touch navigation, empty currencies, full-width history disclosures, unsaved-edit confirmation and browser Back. Reflow was also checked at 720 CSS pixels, equivalent to the available width at 200% zoom on a 1440 px viewport. Physical-device zoom and screen-reader use remain unverified.
- Screenshots were captured from the built app with synthetic fixtures for desktop and phone refinement.
