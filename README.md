# Fish.app

Fish.app is a private personal finance application built with Angular 22. See the [PRD](docs/fish-app-prd.md), [V1 spec](docs/fish-app-v1.md), and [technical design](docs/fish-app-technical-design.md) for the planned workflows and architecture.

## Development

Use Node.js 24 LTS (24.15.0 or later within 24.x).

```sh
npm ci
```

## Supabase development

The local Supabase project ID is `fish`, and the linked hosted project is Fish.app. Start Docker Desktop, then run `npx supabase start --exclude realtime,storage-api,imgproxy,edge-runtime,logflare,vector,supavisor` from the repository for the current Postgres and Auth workflow. Use `npx supabase status` to obtain the local API URL and publishable key. Copy `.env.example` to `.env.local` if it does not already exist, then set `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY` to those local values. The npm start, build, watch, and test scripts generate the Angular client configuration from these two public values. Keep any privileged keys outside the frontend configuration.

Create your local owner account in Supabase Studio at `http://127.0.0.1:54323` under Authentication > Users. Select Add user and create a user with an email and a password of at least 12 characters. Then sign in to the Angular app with those credentials. Studio may show a generic API error when the password is too short. Public signups are disabled in `supabase/config.toml`.

Apply pending migrations to the running local stack with `npx supabase migration up`. Maintain the declarative schema in `supabase/schemas/`. Generate and apply local migrations with `npx supabase db schema declarative sync -f <name> --apply`. Refresh the client database types with `npx supabase gen types typescript --schema public > src/app/shared/database.types.ts`. Finance tables use owner-only RLS in the private `finance` schema.

Keep Supabase configuration, migrations, declarative schemas, Edge Functions, and synthetic seed data under `supabase/` in version control. Local CLI state such as `supabase/.temp/` and files containing secrets, including `supabase/functions/.env`, are ignored. For CLI usage, run `npx supabase --help` or read the [Supabase local development guide](https://supabase.com/docs/guides/local-development).

Local development uses the Docker stack; hosted changes require an approved migration and configuration push. Before a future hosted build, provide the hosted project URL and publishable key to the build environment.

## Run and verify

```sh
npm start
```

The development server is available at `http://localhost:4200/`.

```sh
npm run build
npm test -- --watch=false
npx supabase test db supabase/tests
```

The production build is a static Angular SPA in `dist/fish-app/browser`. The Cloudflare Workers Static Assets configuration in `wrangler.jsonc` includes SPA route fallback.

## Dated balance reviews

Sign in and choose **Review net worth**. Select a date before editing, add assets and liabilities, then choose **Save review**. The saved page has a reloadable link. On a subsequent review, untouched amounts retain their valuation dates. Choose **Confirm for this review** to record an unchanged amount with a fresh date.

Select **Close asset** or **Close liability** on an existing holding to record a final balance and closure date. Repaid liabilities require a final zero. The closing review keeps the final amount for reference and excludes it from net worth. Record any transferred proceeds in the receiving account. Drafts before the closure date still show the holding. Saved reviews remain unchanged.

Choose **Balance history** on an active or saved holding to see all recorded updates, including effective dates, save times, and previous and new amounts. Carrying a balance leaves its original entry intact.

`review_balances` reads a dated checklist or a saved snapshot. `balance_history` lists the owner’s updates for one holding. `save_review` writes the snapshot and changed balances in a single transaction. If another save changed the checklist, reload before editing again. Retrying the same draft after a failed response reuses its request ID.

## Net worth overview

The Overview displays the latest saved review for the selected currency, with assets, liabilities and changes from the preceding review in that currency. Expand the balance breakdown to see each holding and its valuation date. Current liabilities count in full toward debt due within a year. Earlier reviews with an explicit partial amount keep that recorded input. Open credit and long-term debts use their recorded portions due. Liquidity is unavailable when a required portion is missing or the denominator is zero.

The history chart and table use frozen review items returned by `review_history`. Select a review date in the table to reopen the saved snapshot.

## Monthly budget

Open **Budget** and select a month. A month link can be reopened at `/budget?month=YYYY-MM`. Enter expected and optional received take-home pay, an optional annual tax reserve, and editable allocations. The monthly reserve is rounded to the nearest minor unit (half up). Received pay, including zero, takes precedence over expected pay. The optional targets default to 50/30/20 and use available pay after the reserve.

Save to reopen the plan later. Each month has one currency and one owner-scoped plan. The database saves the header and lines together and rejects conflicting edits. For an empty month, choose **Copy last month** before entering any values to reuse the previous currency, categories and planned amounts. The new draft starts with blank income, reserve and actuals and the default 50/30/20 targets.

Open **Budget → Actuals** to compare reported amounts with the saved plan. Leave an amount blank when unknown, enter zero for no spending, or clear a prior amount and save to remove its report. The chart and table show each spending category. The totals compare only categories with reported amounts. Savings appear separately.

A reported spending amount locks that line’s category, type and planned amount. Clear the actual and save before editing the allocation. The plan currency is locked while any spending report exists. Use **Last month** on Overview or select a month to inspect allocations and follow an overage link to the corresponding report.

## Savings

Open **Budget → Savings** and choose a month. Select a bank account, investment, cash or gold holding open at month end. Enter a positive amount in its currency, choose contribution, withdrawal or interest, and optionally add a purpose. You can record activity without a budget plan. If a save cannot be confirmed, retry the same draft to avoid recording it twice.

Budget and Overview show monthly net savings by currency against the combined savings allocations. Withdrawals reduce contributions. Interest appears separately. With only interest or no entries, net savings remain unreported. Expand the breakdowns in Savings to see monthly and annual totals by destination and purpose.

Update balances in **Review**. Moving existing savings between holdings or revaluing gold changes the balances you report there. Record a contribution only when setting aside new money.
