# Personal Finance V1

V1 has two main actions. **Review net worth** when balances need a refresh, typically every six to twelve months. **Plan this month's pay** when salary arrives, then optionally compare the plan with the month's actual totals. Savings can be recorded by destination and purpose as part of the monthly workflow. See the [app brief](personal-finance-app-brief.md) and [product requirements](personal-finance-prd.md).

## Net worth review

1. Start a review with a date that defaults to today. Show existing items and their last recorded amounts and dates. Update amounts in one list, add new items inline, and flag values carried forward with their original dates. Save the review even when some items are still estimates.
2. For a bank account, record its name, institution, type, currency, and balance. Cash can be entered without an institution. Track investments, physical gold, and property with a name, category, currency, and manually estimated current value. Track liabilities with a name, currency, and remaining amount owed.
3. Keep a history of updates with the effective balance date, save time, previous amount, and new amount. Save balance updates and their history together. A backdated balance adds history. The most recent effective date, then the latest save on that date, determines the current amount. For a closed account or repaid debt, record its final balance and closure date and retain prior history.
4. Save a snapshot of the items included in each review. Past snapshots remain available when a new item is added or an existing value changes. Use the review dates for the chart. The dashboard shows when the review was saved and the dates of the underlying values.

Show liquid assets, investments, property and other assets, current liabilities, open credit, and long-term debts. An account or debt appears once even if it also supports a savings goal or budget category. Store amounts owed as positive values and subtract them.

| Metric | Calculation and display |
| --- | --- |
| **Net worth** | Assets minus liabilities for each currency. Show the latest review total, asset and liability subtotals, and a line through saved reviews. |
| **Change since last review** | Latest review minus previous review for the same currency. Show the change in assets and liabilities separately. Make newly added items visible in the comparison. |
| **Solvency and liquidity** | Net worth divided by assets, and liquid assets divided by liabilities due within one year. Show ratios only when the inputs are available and the denominator is positive. Include the short-term portion of an existing debt without adding it again to total debt. |

Use separate EUR and DZD totals and series. An increase in reported net worth can include valuation changes or newly tracked items. The app presents the change in wealth alongside monthly income and savings when those figures are available.

## Monthly paycheck budget

1. Open the month and start with last month's categories and planned amounts, or a blank plan. Enter expected take-home income, then update the available amount with actual take-home pay when it arrives. Keep expected and received amounts distinct. For a French salary, use the amount actually paid after withholding. [Service Public payslip guide](https://www.service-public.gouv.fr/particuliers/vosdroits/F559).
2. Allocate the available amount to essentials, required debt payments, discretionary spending, occasional purchases, and savings. Keep the spreadsheet categories editable, including living expenses, separately paid taxes, asset purchases, and discretionary spending. Show the amount left to allocate and flag an overallocated plan. An optional reserve for tax outside payroll withholding uses the expected annual amount divided by 12 and counts once in the plan.
3. Offer **50/30/20** targets on the same screen. The split uses available income after any tax reserve. Needs include required debt payments. The 20% target includes savings and extra debt repayment. Keep planned amounts editable even when they differ from the targets.
4. Review last month using optional actual totals by category. Compare planned and actual spending in paired bars. Show what was under or over plan for the categories reported. Keep missing actuals blank and preserve explicit zeroes. Carry edits forward into the next month without changing the prior month's plan.

The dashboard shows monthly pay, how it was allocated, and how actuals compare where data is available. Budget actuals are monthly totals entered once, so the budget can be used without collecting individual expenses.

## Savings and emergency fund

- Record a monthly contribution or withdrawal against a destination and an optional purpose. Destinations can include a savings or investment account, cash, or physical gold. Purposes can include emergency fund, security reserve, retirement, or another custom label. Keep the purpose independent of the destination so it can span more than one account without adding a second asset.
- Show how much was set aside by month and year, where it went, and what it was for. An optional interest amount credited can be recorded separately. A recorded contribution counts once in the budget's reported savings and stays separate from the account valuation. Moving money already set aside between destinations does not create new savings. Record the purchase of tracked gold as a savings allocation when that is its purpose. The gold's estimated value is maintained in the balance review.
- For the emergency fund, choose a target number of months (six by default, as in the workbook) and a monthly expense baseline. Use selected expenses you would keep paying in an interruption, either from your budget or from the median across months with complete actuals. Show target amount, accessible savings designated for the fund, months covered, and the funding gap. For an account shared by several purposes, count only the portion reserved for the emergency fund. [CFPB emergency fund guide](https://www.consumerfinance.gov/an-essential-guide-to-building-an-emergency-fund/).

## Later releases

The fuller income and expense statement brings together income sources and spending categories over months and years. Payslip extraction should create a draft the user can check before saving. Expense capture can use manual entries or user-supplied bank exports with preview and duplicate checks. Live bank connections are out of scope. Earlier ideas such as cash forecasts, detailed debt payoff scenarios, tax records, and financial calculators can be evaluated after the main workflows work end to end.

## Calculation examples

Use these examples to verify the course rules in the main workflows. All amounts in each example use the same currency.

| Task | Example | Expected result |
| --- | --- | --- |
| **Review net worth** | Assets of €10,000, including €3,000 in liquid assets. Liabilities of €4,000, of which €1,500 is due within one year. | Net worth is €6,000, solvency is 60%, and liquid assets cover current liabilities 2 times. Show net worth first and the ratios in the breakdown. |
| **Plan this month's pay** | €2,000 available after any tax reserve, with 50/30/20 selected. The editable plan allocates €1,850. | Targets are €1,000 for needs, €600 for wants, and €400 for savings or extra debt repayment. The plan has €150 left to allocate. |
| **Review last month's spending** | Groceries were planned at €300 and reported at €330. A second category has no reported actual. | Groceries show €30 over plan. The second category shows no variance until an actual is entered. |
| **Set money aside** | €200 of new savings moves from checking into an existing savings account. Both updated balances are included in the next review, with no fees or valuation changes. | Monthly savings contributions increase by €200. Net worth and income are unaffected by the transfer. |
| **Check my emergency fund** | €1,000 in monthly expenses to maintain, a six-month target, and €2,500 in accessible money designated for the fund. | Target is €6,000, coverage is 2.5 months, and €3,500 remains to reach the goal. |

Show the amount and the next action in each workflow. For example, **€150 left to allocate** appears beside the budget categories and **€3,500 still needed** appears beside the emergency fund balance. Let the user open the calculation details if they want to check the inputs.

## Workbook decisions retained

- **Balance sheet** keeps per-currency totals, category subtotals, and solvency and liquidity formulas. Zero denominators show as unavailable. Charts use the same saved review data as the dashboard.
- **Income statement** informs the expense categories and the six-month emergency fund baseline. Savings contributions remain separate from credited interest. Annual income and expense analysis belongs to the later statement feature.
- **Budget statement** informs the optional 50/30/20 targets and the reserve for tax outside payroll withholding. Targets, planned amounts, and actuals are distinct. An amount exactly on target meets it.
