# Fish.app V1

V1 has two main actions. **Review net worth** when balances need a refresh, typically every six to twelve months. **Plan this month's pay** when salary arrives, then optionally compare the plan with the month's actual totals. Savings can be recorded by destination and purpose as part of the monthly workflow. See the [app brief](fish-app-brief.md) and [product requirements](fish-app-prd.md).

## Net worth review

1. Open Review to see saved balances and their dates. **Add asset** and **Add liability** open an inline editor. Save one holding at a time. Each successful save counts immediately. Cancel discards the pending edit. Unedited holdings keep their original valuations.
2. Enter a name, currency, full amount and valuation date, defaulting to today. A blank amount is missing and zero is valid. Bank accounts require an institution and account type. Offer checking, savings, regulated savings, money market deposit, investment account and other bank account. Other requires a label. Keep existing free-text labels as entered.
3. For investments, choose an investment account, a direct stake in a business or another direct investment. Both account entry paths record one investment with its institution, account name and full value. A business stake uses the value of the owner’s share. Bank and cash balances are liquid. Investment accounts count toward investments and can receive savings entries.
4. Record gold’s total monetary value and optional positive weight in grams. Accept a decimal comma or point and up to three decimal places. Keep exact integer milligrams on the valuation. A blank weight means unknown. Prefill the weight as of the selected date. Require explicit confirmation of the total when changing weight. Only the monetary amount affects net worth.
5. Select an amount or **Update** to replace a balance. Show the saved amount and date alongside the editable value. Preview the resulting net worth and change before saving. Confirm an unchanged balance to give it a new date. For earlier corrections show before and after figures for the selected date. Order valuations by effective date, breaking ties by save order. Keep every entry in **Details → Balance history**, including save time and previous and new amounts.
6. A closure records the final value and excludes the holding from net worth as of the closure date. Repaid liabilities require zero. Keep a recorded zero position when the last holding closes. Corrections before closure preserve the closed state. A savings destination must stay open through its last recorded savings month.
7. Plot one closing position per currency per valuation day with activity. Before the first individual valuation in that currency, use the last frozen receipt per review day. From that valuation onward, derive positions from all dated entries. Retain frozen receipts and their links, including multiple receipts on one day.

Show liquid assets, investments, property and other assets, current liabilities, open credit, and long-term debts. An account or debt appears once even if it also supports a savings goal or budget category. Store amounts owed as positive values and subtract them.

| Metric | Calculation and display |
| --- | --- |
| **Net worth** | Assets minus liabilities for each currency. Show today’s total, asset and liability subtotals, and a line through daily positions. |
| **Since last update** | Subtract the preceding saved net worth in the same currency, including zero. Show the first total alone. A history-only correction preserves the current comparison. Show changes between daily positions separately and identify newly tracked holdings. |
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
| **Update a balance** | Replace €1,000 with €1,500 and then €1,450 on the same valuation day. | The two changes are +€500 and −€50. The chart closes at €1,450 for that day. Balance history keeps both updates. |
| **Plan this month's pay** | €2,000 available after any tax reserve, with 50/30/20 selected. The editable plan allocates €1,850. | Targets are €1,000 for needs, €600 for wants, and €400 for savings or extra debt repayment. The plan has €150 left to allocate. |
| **Review last month's spending** | Groceries were planned at €300 and reported at €330. A second category has no reported actual. | Groceries show €30 over plan. The second category shows no variance until an actual is entered. |
| **Set money aside** | €200 of new savings moves from checking into an existing savings account. Both updated balances are included in the next review, with no fees or valuation changes. | Monthly savings contributions increase by €200. Net worth and income are unaffected by the transfer. |
| **Check my emergency fund** | €1,000 in monthly expenses to maintain, a six-month target, and €2,500 in accessible money designated for the fund. | Target is €6,000, coverage is 2.5 months, and €3,500 remains to reach the goal. |

Show the amount and the next action in each workflow. For example, **€150 left to allocate** appears beside the budget categories and **€3,500 still needed** appears beside the emergency fund balance. Let the user open the calculation details if they want to check the inputs.

## Workbook decisions retained

- **Balance sheet** keeps per-currency totals, category subtotals, and solvency and liquidity formulas. Zero denominators show as unavailable. Charts and current totals use the same dated balances after individual tracking begins.
- **Income statement** informs the expense categories and the six-month emergency fund baseline. Savings contributions remain separate from credited interest. Annual income and expense analysis belongs to the later statement feature.
- **Budget statement** informs the optional 50/30/20 targets and the reserve for tax outside payroll withholding. Targets, planned amounts, and actuals are distinct. An amount exactly on target meets it.
