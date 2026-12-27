# Fish.app · Net worth navigation

The owner approved the revised navigation preview. This replaces the default Balances view and three tabs in the [previous plan](net-worth-views-plan.md). Keep the typography and layout conventions of [Overview](overview-progress-plan.md). Preserve the [financial rules](../docs/fish-app-v1.md) and the existing independent save workflow.

## Implementation and acceptance

- [x] **Routing.** Open the chart and breakdown at `/review` from the main header and Overview’s **View breakdown** action. Keep existing `view=breakdown` links working. Use explicit `view=balances` and `view=history` destinations. Keep EUR or DZD across links, saves, browser navigation and saved receipt returns. Check existing links and verification scripts that assume Balances is the default. Test draft and pending save guards first.
- [x] **Net worth.** Show the date, total and change since the last update beside the existing daily chart. Place the filled **Manage balances** button and underlined **View history** link below the amount and change on desktop. On phones place both below the chart, before the breakdown. Keep the current total stable when inspecting older points. Test no holdings, one recorded date, chart failure and retry. Keep management accessible in empty and error states.
- [x] **Breakdown.** Put each subtotal beside its Assets or Liabilities heading. Show category totals for open holdings as static rows. Keep closed holdings in Balances and History. Retain solvency, liquidity and calculation details. Stack columns on small screens. Remove the repeated totals and bottom navigation.
- [x] **Balances.** Show a return link to Net worth and a direct View history link. Align expandable holding names, dates, amounts and Update actions. Keep adding, editing, previewing, closing, correcting and viewing individual balance histories available. Check refresh after saving and switching currencies.
- [x] **History.** Show a return link to Net worth and a direct Manage balances link. Start with the newest recorded date. Keep daily changes distinct from last-save changes, preserve earlier saved receipts and expand dates for details. On phones show date, net worth and change up front.
- [x] **Verification.** Run focused regressions, the full Angular suite, production build and Review interaction checks. Compare synthetic desktop and phone captures with the revised preview. Check keyboard, focus, touch, browser Back, 320–1440 CSS px, 200% zoom and axe. Update workflow and design notes with verification results. Release stays separate.

## Verification

- All 167 Angular tests and the configured production build passed. The build verified its static assets and Worker headers.
- Chrome and WebKit passed the existing balance interaction checks against local Supabase with temporary synthetic accounts. The checks covered pointer and touch interactions, invalid saves, focus, and reconciliation across views after adding, updating and closing a holding.
- With synthetic responses, both browsers passed 78 axe scans at 320–1440 CSS px. Three additional scans passed at 200% zoom in Chrome. Verified the EUR and DZD journeys, keyboard chart inspection, disclosure controls, browser Back, empty and single-date states, and recovery from history and chart loading failures.
- Captured the built desktop and phone layouts with synthetic data. Physical devices and screen readers were outside this pass. The changes are local and unreleased.

## Approved follow-up · B, editorial indicators

- [x] Place Solvency and Liquidity between the chart with its actions and the static category breakdown. Match the approved B preview. Use two equal columns, prominent values, short captions and chevrons. On phones keep the columns side by side with each label above its value and caption. Preserve the current typography and dividers.
- [x] Replace the shared calculation disclosure with a button for each metric. Show one full-width explanation at a time. Put the plain-language interpretation beside the formula and actual amounts on desktop, then stack them on phones. Allow a second tap or Escape to close. Support keyboard navigation, visible focus and expanded state.
- [x] Use the selected currency and the existing net worth calculations. Explain net worth under Solvency and the debt due within 12 months under Liquidity. Handle a negative net worth, zero assets, zero liquid assets, no debt due and missing amounts due. Keep closed positions out of the summary.
- [x] Check EUR 34,600.00 divided by EUR 40,400.00 gives 85.64% and EUR 10,200.00 divided by EUR 2,000.00 gives 5.1×. Verify switching currencies with an explanation open, edge cases, desktop and phone layouts, keyboard, touch, zoom and axe. Run the Angular suite and production build and update design notes.

### Editorial indicators verification

- All 172 Angular tests and the production build passed. The ratio tests cover negative and zero net worth, zero assets, zero liquid assets, missing amounts due and no debt due.
- Chrome and WebKit passed 102 axe scans on the built app with synthetic data at widths from 320 to 1440 CSS pixels. Four additional scans passed at 200% zoom in Chrome. Verified opening and switching explanations with keyboard and touch, closing with Escape, restoring focus and updating an open explanation when switching currencies.
- Captured desktop and phone screenshots with synthetic data. Physical device and screen reader checks were outside this pass. The changes are local and unreleased.
