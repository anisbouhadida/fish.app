# Fish.app · Overview progress

The owner approved revised B. Preserve the [current top cards](net-worth-views-plan.md) and typography. Show the month's income together, then spending and net savings side by side. Keep amounts in minor units, currencies independent and the [existing reporting rules](../docs/fish-app-v1.md) intact. The change uses existing data and routes.

## Acceptance and verification

- [x] **Income.** Keep the allocated amount once, under the budget headline. In Overview, show the selected month, received or expected pay and available after reserve. Check switching to a month with no plan, stable actions and independent savings.
- [x] **Progress.** Pair Spent with Net savings using the existing savings number styles and a shared percentage calculation. For EUR 1,950 allocated including EUR 500 in savings, EUR 1,344 spent uses 93% of EUR 1,450. EUR 400 saved reaches 80% of the EUR 500 target. Test partial, missing, zero, over-budget and negative savings cases before checking layout.
- [x] **Layout.** Match the approved desktop columns and mobile reading order. Check the two bars, captions, keyboard focus, selected month, separate EUR and DZD entries, retries and reflow against the built app with synthetic data.
- [x] **Final checks.** Run `npm test -- --watch=false`, `npm run build`, browser and axe checks. Record the evidence and update the relevant design and workflow notes. Keep release separate.

## Verification record

- All 167 Angular tests in 27 files passed. The production build, generated Worker headers and static asset checks passed.
- Chrome and WebKit ran the built app with synthetic data, including partial reports, missing and zero amounts, overspending, withdrawals, mixed currencies, an empty budget month and recovery from a savings request failure. The 74 axe scans across 320–1440 CSS px reported no violations. Three additional Chrome scans at 200% zoom passed without horizontal overflow.
- Checked keyboard and touch navigation, focus on retry, View savings and browser Back, button placement across month changes, and desktop and phone screenshots. The month field retains its width with reduced internal padding to fit longer localized month names. When both currencies have activity, the budget currency appears first.
- The browser checks used simulated service responses. Physical devices and screen readers were outside this pass. There were no database, API or deployment changes.
