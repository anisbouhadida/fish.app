# Fish.app · Design annual

**U2.1 approved, U2.2 shared theme implemented.** The owner selected the new identity, all six wireframes and the [fish symbol](../../public/fish.svg). [PRODUCT.md](../../PRODUCT.md) defines the jobs and financial rules. [DESIGN.md](../../DESIGN.md) records the visual direction. This guide describes the next Angular implementation. The wireframes are static first-screen studies with sample data. They show the intended state after U3 and U4.

| Task                                             | Desktop · 1440 × 960          | Phone · 375 × 812            |
| ------------------------------------------------ | ----------------------------- | ---------------------------- |
| Compare the latest review with this month's plan | [Overview](overview-1440.png) | [Overview](overview-375.png) |
| Update or carry forward each holding             | [Review](review-1440.png)     | [Review](review-375.png)     |
| Allocate pay and check what remains              | [Plan](plan-1440.png)         | [Plan](plan-375.png)         |

![Approved desktop Overview with separate net worth and monthly summaries](overview-1440.png)

## Proposed shared styles

These roles are implemented in the shared Angular Material theme and native controls. The machine-readable tokens and component examples are in DESIGN.md and the Impeccable design-system file. The contrast ratios below compare opaque sRGB colors in the design. They do not certify the rendered app.

| Role                   | Value                 | Application and contrast                                                                                                      |
| ---------------------- | --------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| Page / ink             | `#F5F4F6` / `#16181A` | 16.24∶1. Use ink for text, active underline, primary fill and wordmark.                                                       |
| Secondary text         | `#54545C`             | 6.84∶1 on the page. Dates, source details, instructions.                                                                      |
| Lilac                  | `#DCDDF3`             | 13.29∶1 with ink. Include current state or visible selection mark.                                                            |
| Divider                | `#C9C7C4`             | Decorative separation only.                                                                                                   |
| Control border / field | `#71717B` / `#FFFFFF` | Border against page 4.40∶1. Keep labels darker.                                                                               |
| Focus / actual series  | `#4E46A6`             | 6.96∶1 on page and 5.70∶1 on lilac. Use a 3 px offset outline with a light gap around filled actions.                         |
| Planned series / trend | `#54545C` / `#16181A` | Label the series, keep consistent order and distinguish bars by texture or direct labels. Include the exact comparison below. |
| Error / overage        | `#962E22`             | 7.07∶1 on page. Pair with a correction or explicit overage.                                                                   |
| Warning / success      | `#77480A` / `#2E634F` | 7.05∶1 and 6.36∶1 on page. Include the status in text.                                                                        |

- Use a 4 px spacing unit. Prefer 8, 12, 16, 24 and 32 px intervals. Allow 16 px phone gutters and a desktop content width up to 76 rem. Follow available space when changing columns.
- At the default root size use 14–15 px for supporting text, 16 px for input and body text, 20–24 px for section headings, 32/52 px for phone/desktop titles and 36/56 px for headline amounts. Implement as rem steps. Preserve two decimals. Give large values the full row when necessary.
- Use one current-page underline, underlined text actions, straight-edged filled and outlined controls, a 1 px rule between rows and a 44 px preferred target. Hover strengthens the underline or fill. A pressed state must remain visible. Use visible keyboard focus, even on a selected control. Keep reduced-motion and forced-colors support.
- Use the vector beside the visible name at 36 × 26 on desktop and about 28 × 20 on phones. Keep its proportions. Provide an empty alt or hide the inline SVG from assistive technology. Keep the Sample data label out of the personal workspace.

## What the owner needs

The owner enters most values at a desk. On a phone, the owner checks balances and makes quick changes. Both devices must support the whole task. The first view answers two questions together. What was net worth at the last review? How much pay is left to allocate this month?

On each editable Review and Plan row, show the amount box immediately. **Details** opens the other fields in place. A click on the amount is enough to start editing. Keep the amount in the same column when Details opens.

## Three screens

### Overview

- Start with the two independent summaries. On desktop, align their amounts and give each a direct action. On a phone, stack them before monthly reporting and net savings. At 375 × 812 both actions must be visible with the sample data.
- Keep the currency selector inside Net worth. Changing from EUR to DZD updates the net worth amount and change. Label the monthly plan with its own currency and month. Remember the chosen currency and month in the URL without putting amounts there.
- Show “Reviewed 1 Jun 2026” and the previous comparison date. Keep the exact save timestamp with the record. “Carried from 1 Jan 2026” refers to the source valuation. Avoid implying a new valuation or attributing a change in wealth to income.
- Keep Start plan and Open plan in the same position when the month changes. Show the allocated total once in Monthly budget. Under the top pair, align the month, pay and available after reserve in three equal columns. On phones, place the month above two rows with right-aligned amounts.
- Align Spent and Net savings with the two top columns. Use the same amount style, right-aligned percentages and thin bars with captions below. Use ink for spending, the error color for overspending and violet for savings. Show partial spending with its label and omit the percentage and bar until reporting is complete. Keep category comparisons and the emergency fund in Budget.
- Stack Spent before Net savings on phones. Show currencies separately, starting with the plan currency. Without a budget, show the dated savings section at full width. View savings opens the selected month in Budget.
- End at Net savings. Use a single View breakdown action on the Net worth card. Open Net worth in the selected currency.
- Load the two summaries independently. Guide first-time users from an empty Net worth page to Balances and from an empty monthly budget to Start plan. A missing review, failed history load or absent prior comparison cannot block planning.

### Net worth

- Pair the current net worth and its chart. Place **Manage balances** and **View history** under the amount on desktop and below the chart on phones. Use the filled button for Manage balances and an underlined link for View history.
- Place Solvency and Liquidity in two columns below the chart and its actions. Pair each figure with a caption. Open one full-width explanation at a time with the interpretation and calculation side by side on desktop and stacked on phones.
- Put each subtotal alongside its Assets or Liabilities heading. Show static category totals for open holdings and stack the columns on phones. Keep individual holdings and closures in Balances and History.
- Balances aligns holding names, types, dates and amounts. Keep Update, History and Close visible as text buttons in an Actions column on desktop and beneath the holding on phones. Show debt due and gold weight beside the amount. Edit in place and keep Save in the editor. Closed holdings are collapsed by default and sorted by closure date.
- History opens on the dated table. On phones, keep date, net worth and change visible, with more detail inside the date disclosures. Preserve legacy saved review links and explicit zero balances.
- Balances and History link back to Net worth and directly to each other. Keep the currency selector in the page heading and carry the selected currency between views.

### Plan

- Put the month and pay source first. Show the result and Save plan beside the allocations on desktop. A compact phone action area keeps the result and save within reach. At a short viewport or with the keyboard open, use an in-flow alternative with a jump link. Reserve space for sticky controls.
- Keep received pay, expected pay, currency, tax reserve, available amount and allocation total discoverable. On phones, keep the currency code in the summary and the selector in Pay and tax details. Put optional percentage targets and explanations in disclosures. Never hide the monthly reserve when it affects pay.
- Keep the original allocation order and row identity. Show the category and amount. Show the type on desktop and keep it in Details on phones. Use Details to edit the name or type, or remove a row. Rows with actuals keep their read-only amount and explain how to unlock it. A zero actual still locks its row. Show a live total with “Left to allocate”, “Fully allocated” or “Overallocated”. A missing pay amount prompts for pay. Invalid input suspends the total until corrected.
- Keep the existing Plan, Actuals, Savings and Emergency fund links and the active month. “Plan savings” leads to an editable allocation. It creates no contribution.

## Sample data and acceptance

All figures are synthetic. The six holdings and seven allocations reproduce the review fixture.

| Check             | Expected                                                                                                                                                                  |
| ----------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1 Jun 2026 review | EUR 36,700.00 assets less EUR 12,000.00 liabilities gives EUR 24,700.00, up EUR 500.00 since 1 Jan. DZD 45,000.00 stays separate.                                         |
| December 2026     | EUR 2,500.00 received, no reserve, EUR 1,830.00 allocated and EUR 670.00 left. This includes EUR 450.00 planned savings.                                                  |
| Reported activity | Rent EUR 800.00, Groceries EUR 360.00 and Travel EUR 0.00 are 3 of 5 spending categories. Groceries is EUR 60.00 over. Insurance and Occasional purchases are unreported. |
| Editing           | Groceries already has an actual. Clear it and save Actuals to unlock it, or use an unreported row. Increasing Insurance from EUR 60.00 to EUR 110.00 leaves EUR 620.00.   |
| Stress cases      | Test 320, 375, 768 and 1440 CSS pixels, 200% zoom, long names, maximum amounts, negative net worth, empty/error/retry states and keyboard-only navigation.                |

## How to implement U2.2

1. **Shell.** In `app.html`, `app.scss` and `auth/signed-in-layout.ts`, keep one main landmark on each route. Put the signed-in navigation before it. Make “Skip to content” the first keyboard stop. Keep the owner-keyed outlet and sign-out error behavior. Use one page heading, retarget `PageHeading` if the heading level changes and update its tests. Keep view links mounted during loading and retry.
2. **Theme.** Start with one Angular Material theme in `styles.scss`. Map its roles to shared CSS custom properties. Apply them to native controls and Material surfaces. Pass resolved chart colors to ECharts and share them with the Actuals legend. Keep chart animation off. Preserve the current chart data, currency units and exact tables.
3. **Controls.** Use typed reactive forms. Keep labels visible and meaningful names on fields, decimal input mode for money, tabular digits, 16 px edit text and a preferred 44 px touch area. Show focus on keyboard navigation, with an offset ring and enough space below sticky controls. Use a visible text label or symbol alongside every status color.
4. **States.** Keep the previous dimensions during loading where practical. Distinguish unreported, zero, unavailable and partial. Distinguish draft, saving, saved and save unconfirmed. A retry keeps the draft. A disabled edit explains how to unlock it. Open Details before focusing a hidden error, and keep error text linked to the field. Close Details without losing values or keyboard focus.
5. **Check.** Preserve URLs for Overview, saved reviews, sign-in and all four budget views. Recheck cancel → Back → confirm. Exercise the keyboard from skip link to sign-out, views, amount, Details, Save and Retry. Check focus at 200% zoom and on a 320 px viewport. Run the Angular tests and production build, inspect representative screenshots, and repeat axe across the shell and form states.

The U2.2 shared shell, type, spacing, controls, colors and focus rules are implemented. The Plan and Actuals redesign belongs to U3. Overview and Review layouts belong to U4. Do not change SQL, RPC contracts, history, retry keys or monetary calculations. No deployment is part of U2.

## Verification and evidence

Chrome rendered the studies at widths of 320, 375, 768 and 1440 CSS pixels without horizontal page overflow. At 375 × 812, Review net worth ended at 451 px and Open plan at 758 px. The first unlocked Plan amount was visible above the save area. Static frames do not verify live edits, zoom, keyboard access, scroll behavior, assistive technology or the final document heights. Recheck each on the implemented routes.

Impeccable supplied the [Design annual reference](https://impeccable.style/worlds/cards/design-annual-s-plate-section.webp). The owner chose its high-contrast text, lilac selection and aligned tables. The app uses conventional navigation and financial controls. UI/UX Pro Max supplied minimal grid, focus, chart and typed Angular form guidance. Its generic landing page and font recommendations were excluded. The [Web Interface Guidelines](https://raw.githubusercontent.com/vercel-labs/web-interface-guidelines/main/command.md) informed the keyboard, validation and navigation checks. The [improvement plan](../../tasks/ui-ux-improvement-plan.md) tracks subsequent milestones.

### Implemented shared theme

The [desktop](u2.2/overview-1440.png) and [phone](u2.2/overview-375.png) screenshots show the new identity on the existing Overview layout. [Actuals](u2.2/actuals-1440.png) shows the shared planned hatch, violet actual series and lilac table heading. The Plan and Review row compositions and the Overview summary positions are the targets for U3 and U4.

## Sign-in · Waterline

The owner approved an editorial sign-in composition with a black betta fish and its reflection on a lilac field. The wordmark and form use the shared typography, ink, page, focus, field and error colors. The artwork uses a locally hosted photograph with a matching `#D9D9FB` background. The image is decorative and hidden from assistive technology.

The [artwork and image generation guidelines](../../DESIGN.md#artwork-and-image-generation) record the shared Waterline art direction, approved reference image, inspirations, composition and original prompts for future imagery.

- Desktop pairs the full-height artwork with a centered form up to 25 rem wide. At 52 rem and below or a viewport aspect ratio of 4:3 or narrower, the artwork becomes a banner. Short screens retain a smaller artwork or the wordmark alone.
- The sign-in title uses 52–64 px on desktop, 40 px on phones and 32 px on short screens. Permanent labels use 15 px. Inputs use 16 px text, 12 px horizontal padding, white backgrounds and the shared square-edged boundaries. Controls are 52 px high on desktop and 48 px on phones.
- Use “Check your net worth and plan your budget.” The password visibility control says “Show” or “Hide” with the corresponding accessible name. Keep credentials compatible with password managers, focus the first invalid field and announce errors and pending authentication.
- A 2.1-second arrival ripple and a 1.5-second sign-in ripple animate only the reflection. The fish and form remain still. The button provides 120 ms press feedback. Reduced motion or a canvas failure uses the static artwork and the pending label. Authentication proceeds as soon as the form is submitted.

### Waterline release verification

- Implementation commit `dee0db8` was deployed to the production Fish.app Worker on 2026-12-23. Worker version `553daaf4-2212-4c00-a638-1898690e5afe` serves 100% of traffic. The previous compatible rollback version is `6be5699b-2d63-413f-8df0-439417483345`.
- All 123 Angular tests passed. The clean production build, hosted asset and credential verification, dependency audit and Wrangler dry run passed. All 11 hosted migrations match the repository.
- Local Chrome verified the animation fallback, reduced motion, validation, failed sign-in focus recovery and the responsive layout. Thirteen viewport configurations had zero axe violations. Pa11y reported zero issues.
- Live Chrome verified the artwork checksum, signed-out deep-link protection, invalid credentials, keyboard recovery, successful retry, authenticated reload and navigation, and sign-out. Desktop and mobile axe scans passed. The temporary Auth identity was removed and its absence confirmed.
