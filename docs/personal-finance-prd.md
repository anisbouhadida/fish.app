# Personal Finance App PRD

## Goal

Give an individual one place to see what they own and owe, decide how to use their monthly pay, and see whether their financial position is improving. The initial user receives salary in France, tracks holdings in EUR and DZD, and manages finances through periodic reviews and spreadsheets.

The first release is successful when the user can update their net worth in one sitting, allocate a paycheck, review last month's plan with the totals they have, and see where their savings are held. Daily use and bank connections are unnecessary.

## V1 requirements

| Capability | Required behavior |
| --- | --- |
| **Net worth review** | Open a dated checklist of accounts, cash, investments, gold, property, and debts. Update existing amounts or add an item in the same flow. Keep dated history and allow prior values to be carried forward with their dates visible. |
| **Net worth dashboard** | Show assets minus liabilities, category subtotals, latest review and source dates, and changes from the preceding review. The timeline uses saved review dates. Separate totals and charts by currency. |
| **Paycheck budget** | Enter expected and received net salary in a monthly plan. Reuse the previous plan or start fresh. Allocate amounts to essentials, discretionary and occasional spending, debt, and savings. Show what's left and support optional 50/30/20 targets. |
| **Budget review** | Let users record optional monthly actual totals and compare those categories with what was planned. Use the results to revise the next month while preserving past plans. |
| **Savings** | Record amounts set aside or withdrawn, with a destination and an optional purpose. Show monthly and annual contributions by purpose and destination. Support bank savings, investments, cash, and gold. Interest credited can be noted separately. |
| **Emergency fund** | Show the designated accessible reserve, target, months of coverage, and amount still needed. Use the user's selected expense baseline and target number of months. |

### Reporting rules

- Compare net worth at saved review dates. Show recorded dates on older values and identify items added since the prior review. Display unavailable comparisons when there is no earlier review. EUR and DZD stay separate in V1. A combined total would require an explicit exchange-rate policy.
- Keep budget plans, monthly actuals, savings contributions, and balance valuations distinct. A budget allocation is an intention. A savings entry records money set aside. A balance review records what is currently held. Moving an existing balance, or revaluing gold or investments, does not create new income or a new contribution.
- Net worth answers whether recorded assets minus debts have increased. Actual income, spending, and savings answer different questions about cash during a period. Present them alongside each other when available and avoid attributing a net worth change to earnings without supporting data.
- Keep financial records available across sessions. Enter balances and monthly amounts by hand in V1. An entered zero means none and missing values display as unavailable where they affect a calculation.

## Course principles by task

| Task | Finance tool | Requirement |
| --- | --- | --- |
| **Review what I own and owe** | Balance sheet, net worth, solvency, and liquidity | Use dated current values and outstanding balances. Show total assets, debts, and net worth first. Make the solvency and liquidity ratios available in the breakdown with their inputs. |
| **Decide what to do with my paycheck** | Take-home budget and spending categories | Start from available income. Allocate essential, discretionary, and occasional expenses, debt payments, and savings. Show remaining money or an overage as the plan changes. Keep personal targets adjustable, including the workbook's 50/30/20 split. |
| **Check last month and adjust** | Budget variance and the planning cycle | Compare the original plan with reported actuals by category and carry changes into the next plan. Label partial months and preserve the original plan so the comparison stays meaningful. |
| **Set money aside** | Goal-based savings and emergency liquidity | Show where money was set aside and what it is for. Compare the accessible amount reserved for emergencies with the cost of maintaining selected expenses. |
| **Understand progress over time** | Net worth trend and income and expense statement | In V1, use saved reviews for wealth trends and reported contributions for savings trends. The later statement adds income, spending, cash surplus or deficit, and savings ratios from complete reporting periods. |

Use plain-language labels such as **Left to allocate**, **Over plan**, and **Months covered**. Pair each with a relevant action. Open the category allocations when money is left, open last month's comparison when reviewing an overage, and show the emergency fund gap beside the option to allocate savings. Reveal formulas and source amounts on demand. An empty month can still be budgeted, and a net worth review can use the latest recorded values with their dates visible. [Course notes on getting started](<knowledge/Introduction to personal financial planning - Section 1 : Getting started.md>), [course notes on financial tools](<knowledge/Introduction to personal financial planning - Section 2 : Basic tools of personal finance.md>), [course notes on liquid assets](<knowledge/Managing Personal Cash and Credit - Section 1 : Managing liquid assets.md>).

## Later releases

- **Income statement.** Break down earnings by source and compare months and years. Start with manual entry, then support reviewing amounts extracted from French payslips, including net pay and withholding as separate fields.
- **Expense statement.** Support manual expenses or imports from user-downloaded bank files. Show a preview, allow category corrections, and avoid duplicates before saving. Handle transfers and credit card payments so the same expense is counted once. Build monthly and annual views for spending, surplus, and savings. The app should operate without live bank connections.
- **Additional tools.** Consider cash forecasts for upcoming bills, debt payoff and debt service analysis, time-value-of-money calculators for savings and borrowing decisions, and tax records for annual review. For projections, state the rate, term, payment timing, and inflation assumption if used. Treat the result as a scenario. Keep any tax analysis specific to a country and tax year.

## Acceptance criteria

1. I can refresh a review after six or twelve months, add a new account or liability during the review, and see a new net worth point. The previous review keeps its values, and carried-forward estimates show their dates.
2. I can see totals for EUR and DZD independently. A first review shows its own totals without implying a prior change. Marking a paid debt as closed keeps it in earlier reviews.
3. I can enter one net paycheck amount, see how much is unallocated, and adjust or ignore the optional 50/30/20 targets. Starting the next month reuses my plan without changing the old one.
4. I can compare last month's reported actuals with its plan even if other categories are blank. The app distinguishes missing figures from zero and flags spending above plan in reported categories.
5. I can record savings for an emergency fund in a bank account and separately record cash or gold held for another purpose. Contributions appear once and manual balance updates still determine the value on the net worth dashboard.
6. I can see the emergency fund coverage and shortfall from my designated balance and expense baseline. The app can calculate these figures without transaction history.
7. I can inspect how the app calculated a headline amount and tell which inputs I entered, which came from an older review, and which are missing. A transfer between holdings changes where the money is shown and leaves total net worth and income unchanged when there are no fees or valuation changes.

The [app brief](personal-finance-app-brief.md) describes the product direction. The [V1 spec](personal-finance-v1.md) defines the workflows and workbook-derived calculations. The [technical design](personal-finance-technical-design.md) covers platform choices and the two-week delivery target.
