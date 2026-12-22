# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Fish.app is a private workspace for an individual who receives pay in France and tracks holdings in EUR and DZD. The owner uses a desktop for detailed entry and a phone for checks and quick updates. Both devices support the complete workflow.

## Product Purpose

In one visit, the owner should be able to see net worth at the last review and what remains to allocate this month. Periodically, the owner updates balances, allocates take-home pay, compares reported totals with the plan and checks where savings are held.

## Positioning

The owner enters dated valuations and monthly totals by hand. An unchanged holding can carry its last valuation date into a new review. A user can plan before receiving pay and report only the categories they know. Daily transactions and bank connections are outside V1.

## Operating Context

Sign in to the online workspace. Use Overview for a dated comparison and the current month, Review for assets and liabilities, and Budget for Plan, Actuals, Savings and Emergency fund. A first budget is independent of a first review. Keep saved reviews and earlier months available across visits.

## Capabilities and Constraints

- Use integer minor units. Keep EUR and DZD separate throughout. A selected balance currency never converts a monthly budget.
- Keep review date, valuation date and save time distinct. Backdated changes preserve later balances. A closure retains history and excludes the final balance from totals.
- Received pay takes precedence over expected pay, including zero. Deduct the monthly reserve for taxes outside payroll once. Percentage targets are optional.
- A blank actual is unreported. A zero is reported. A reported allocation stays locked until its actual is cleared. Compare only reported categories.
- Contributions less withdrawals give net savings. Show interest separately. Activity, plans and account valuations are different records. Only eligible designated portions count toward emergency coverage.
- Keep owner-only access, safe retries and draft protection. Never include credentials or personal financial data in examples.

## Brand Commitments

The product name is Fish.app. The owner approved the [fish symbol](public/fish.svg) alongside the name. Use plain language that describes the financial action and the time or source of the amount.

## Evidence on Hand

The [PRD](docs/fish-app-prd.md), [V1 workflows and worked examples](docs/fish-app-v1.md), [technical design](docs/fish-app-technical-design.md) and [UI review](tasks/ui-ux-improvement-plan.md) document the product. Design examples use synthetic data.

## Product Principles

- Put the decision beside the information needed to make it.
- Preserve what was reported, when it was valued and what remains unknown.
- Make corrections possible without losing unrelated work.
- Keep planning, activity and balances independently understandable.

## Accessibility & Inclusion

Meet WCAG AA and pass axe checks. Preserve keyboard entry and visible focus, announce changes and associate errors with controls. Provide exact text or tabular equivalents for charts. Keep tasks usable with zoom, touch and narrow screens.
