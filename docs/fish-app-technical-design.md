# Fish.app V1 technical design

## Decision

Build **one Angular 22 single-page app**, serve its static files on **Cloudflare Workers Static Assets**, and use **managed Supabase for Postgres and authentication**. Angular is the frontend. Supabase provides the backend through its Data API and Postgres functions. The Hostinger VPS is a fallback for serving the same build.

Fish.app is a private, online-first app for one user. The first delivery target is a usable annual review within two weeks. The monthly budget and savings flows follow the review, with the option to finish them in the same window. The [PRD](fish-app-prd.md) and [V1 spec](fish-app-v1.md) define the finance workflows and calculations.

| Backend option | Decision |
| --- | --- |
| **Angular + managed Supabase** | Use for V1. Supabase provides Postgres, sign-in, and a browser API. Owner-only database policies and a few transactional writes cover the manual workflows. [Supabase Angular guide](https://supabase.com/docs/guides/getting-started/tutorials/with-angular). |
| **Angular + NestJS + Postgres** | Revisit when there is a concrete need for an independent application server, such as long-running imports or integration workflows. For V1 it adds an application deployment and an API layer to maintain. The existing VPS could host that service later. [NestJS first steps](https://docs.nestjs.com/first-steps). |
| **Angular + browser-only storage** | Consider only if keeping financial data off a managed cloud becomes a requirement. It would require a dependable export and restore workflow and would tie access to the browser until synchronization is added. |

## Stack

| Layer | Choice |
| --- | --- |
| Frontend | **Angular 22**, Angular CLI, standalone components, Angular Router, typed reactive forms, and signals for view state. Use Node.js **24 LTS at 24.15.0 or later within 24.x** and TypeScript **6.0.x**, using the versions the CLI supports. Commit the npm lockfile. [Angular releases](https://angular.dev/reference/releases), [Angular version compatibility](https://angular.dev/reference/versions). |
| UI | **Angular Material and CDK 22.x**, with a single Material theme and a small amount of CSS for layout. Material supplies the forms, tables, dialogs, and controls needed for the review. Tailwind v4 supports Angular and can be added if the project needs a utility-first layout system. [Angular Material releases](https://github.com/angular/components/releases), [Tailwind Angular setup](https://tailwindcss.com/docs/installation/framework-guides/angular). |
| Charts | **Apache ECharts 6.x** via its TypeScript API, inside one small Angular component that owns chart initialization, resizing, and cleanup. Import the needed line, bar, and accessibility features. The chart and an adjacent readable table use the same data. No framework-specific chart wrapper is required. [ECharts releases](https://github.com/apache/echarts/releases), [selective imports](https://echarts.apache.org/handbook/en/basics/import/), [accessible chart descriptions](https://echarts.apache.org/handbook/en/best-practices/aria/). |
| Backend | Managed **Supabase Postgres + Auth**, preferably the Paris region if available for the chosen project. Use `@supabase/supabase-js` and generated database types. Track schema, policies, and functions as SQL migrations. Use the Supabase CLI and Docker for a local database with synthetic fixtures. [Available regions](https://supabase.com/regions), [database migrations](https://supabase.com/docs/guides/deployment/database-migrations). |
| Tests | **Vitest** through Angular CLI for calculations and UI state. Local Postgres checks for permissions and transactional writes. Smoke-test the deployed owner workflows in a browser. [Angular testing guide](https://angular.dev/guide/testing). |

## Frontend design

Use three primary screens. **Overview** leads with net worth, dated totals, and change since the last update in the selected currency. **Review** groups current holdings by assets and liabilities. A single inline editor saves one holding at a time. **Budget** opens on the current month and shows pay received, allocations, money left, and optional actuals. Put savings destinations and the emergency fund on the budget or overview so they are reachable without extra navigation.

Use a light theme, clear typography, aligned tabular amounts, and one restrained accent. Show text alongside color for negative amounts and budget variances. Support keyboard entry and responsive layouts. When a metric cannot be calculated, explain what is missing. Keep date and currency visible near each figure. Use a separate series or selector for each currency, with one closing point per valuation day with activity.

Keep code grouped by feature under `src/app/` (auth, review, dashboard, and budget). Put money and finance functions in a small shared domain module, and route Supabase calls through typed feature services. Use local state for drafts and server state for saved reviews. A route guard is for navigation. Postgres enforces access.

## Data and write model

| Area | Tables and rules |
| --- | --- |
| Holdings and balances | `holdings` represents bank accounts, cash, investments, gold, property, and debts. Store the owner, class, display name, currency, optional institution, structured account or investment type and closure date. Preserve legacy account text. `balance_entries` records the amount, effective date, save time, optional debt portion and optional gold weight in integer milligrams. Derive the latest balance from effective date, then save order, so a backdated entry cannot replace a newer balance. Keep the audit trail append-only. |
| Individual saves | `save_holding` serializes operations per owner and checks the current and selected-date entry IDs. `holding_saves` stores the request, entry reference, original currency totals before and after the save and whether it affected the current position. An identical retry returns the original outcome before checking versions. `cancel_holding_save` resolves the same request under the same lock, returning a committed outcome or recording cancellation. |
| Current balances and history | `holding_positions` reads the latest eligible entry per holding as of a date. `balance_history` returns each valuation. `daily_net_worth` groups closing positions by currency and effective date from the first independent valuation in each currency. Before that date the chart uses the last frozen review per day. `reviews` and `review_items` preserve earlier receipts. `review_history` and `review_balances` support their lists and links. |
| Budget | `monthly_budgets` stores the month, currency, expected and received pay, and optional method and tax reserve. `budget_lines` stores category, group, planned amount, and nullable actual. Enforce one plan per owner and calendar month. Copy prior rows when starting a new month. Save the header and lines together so a failed request cannot leave a partial plan. |
| Savings | `savings_entries` records month, destination, purpose, and contribution, withdrawal, or interest. Separately store emergency fund settings and the portion of any holding designated for it. Link a savings entry to its destination without modifying the holding value. Derive reported savings from those entries wherever the budget needs the same total. |

Use integer minor units in Postgres and TypeScript, with a shared safe range and validation for values and totals that cross the API. Format values at display time with `Intl.NumberFormat`. Keep EUR and DZD totals separate and calculate percentages from unrounded inputs. Store calendar dates as Postgres `date` and audit timestamps as `timestamptz`. A missing actual is `null`; a reported zero is `0`.

Use the Supabase Data API for owner-scoped reads and straightforward single-record writes. Use Postgres functions for `save_holding` and `save_budget` so each save succeeds or fails as a unit. Retain `save_review` for older clients. Keep review snapshots and append-only balance writes behind database functions, with the base tables in a schema the Data API does not expose. Functions run with caller privileges by default. Grant access deliberately, validate related rows against the same owner, and enforce ownership even for referenced holdings and review items. [Supabase database functions](https://supabase.com/docs/guides/database/functions), [Row Level Security](https://supabase.com/docs/guides/database/postgres/row-level-security/).

## Access, deployment, and recovery

- **Sign-in.** Provision the single owner account through Supabase administration. Disable public sign-ups. Apply RLS for every table with private data, check `auth.uid() = owner_id` on reads and writes, and deny anonymous access. Scope function grants to signed-in users. Ship only the Supabase project URL and publishable key in the browser, and keep privileged database credentials and secret keys outside the build. [Auth configuration](https://supabase.com/docs/guides/auth/general-configuration), [Supabase API keys](https://supabase.com/docs/guides/getting-started/api-keys/).
- **Frontend hosting.** Deploy the client build directory containing `index.html` (`dist/fish-app/browser`). Configure Wrangler's `assets.directory` and `assets.not_found_handling = "single-page-application"`. Use the assets-only deployment without a Worker script or Angular SSR. Start on the Cloudflare-provided URL and add a custom domain if useful. Static asset requests are free and unlimited within Cloudflare's asset platform limits. [Cloudflare SPA deployment](https://developers.cloudflare.com/workers/static-assets/routing/single-page-application/), [static asset billing and limits](https://developers.cloudflare.com/workers/static-assets/billing-and-limitations/).
- **VPS fallback.** Serve the same directory over HTTPS with the existing web server, or Caddy if a web server is needed. Set an `index.html` fallback for Angular routes. The browser still connects to Supabase. [Caddy SPA configuration](https://caddyserver.com/docs/caddyfile/patterns#single-page-apps-spas).
- **Supabase plan and backups.** Free is suitable for development and can serve V1 if you accept that it may pause after a week of low activity. That matters for an app used monthly or less. Check the project ahead of review day. Keep an encrypted database export after real reviews and before schema changes; practice restoring to a disposable database. A standard CLI dump excludes managed Auth data, so a fresh-project recovery must restore the owner identity through a supported Auth restore or provision the owner again and remap ownership. Consider Pro if you want continuous availability and managed daily backups. No paid upgrade is assumed. [Project pausing](https://supabase.com/docs/guides/platform/free-project-pausing), [database backups](https://supabase.com/docs/guides/platform/backups), [CLI dump behavior](https://supabase.com/docs/reference/cli/global-flags).

Commit migrations and synthetic fixtures only. Keep financial exports, workbooks, and credentials out of the repository and deployment artifacts. Use `npm ci`, `npm run build`, and `npm test -- --watch=false` after scaffolding. Test migrations locally before applying them to the hosted project.

## Two-week delivery target

| Window | Output |
| --- | --- |
| **Days 1–3** | Scaffold Angular and Material, create local schema and RLS, get owner sign-in working, and deploy an empty authenticated shell to Cloudflare. |
| **Days 4–7** | Deliver the annual-review path end to end. Add or update all holding types, save dated balances, and verify the EUR and DZD dashboard and timeline. Enter the current review manually. An earlier workbook snapshot can be entered as earlier valuations if useful. |
| **Days 8–11** | Deliver paycheck budgeting, optional actuals and 50/30/20, savings by destination, and emergency fund coverage. |
| **Days 12–14** | Verify calculations against V1 examples, test anonymous and second-user data isolation, test backdating and save retries, rehearse backup and recovery, and run the annual review on the deployed app. |

The annual-review release is ready when the owner can sign in, save individual holdings, reload them, see correct currency-separated net worth, and recover the data from a tested export. Prioritize those checks if time gets tight. Payslip extraction, bank-file imports, and the detailed income and expense statement are later work.
