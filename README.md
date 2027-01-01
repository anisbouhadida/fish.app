# Fish.app

Fish.app is a private personal finance application built with Angular 22. See the [PRD](docs/fish-app-prd.md), [V1 spec](docs/fish-app-v1.md), and [technical design](docs/fish-app-technical-design.md) for the planned workflows and architecture.

The [hosted application](https://fish-app.anisbouhadida-dev.workers.dev/) requires an owner login. In the linked production project, open **Authentication → Users → Add user → Create new user**. Enter the owner's email and a unique password and confirm the account. Keep public sign-ups disabled. The local account and the release test identity are separate from the permanent hosted login.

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

Local development uses the Docker stack. Review and approve the target, migrations and configuration before every hosted push. Never copy hosted credentials into local fixtures or source control.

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

## Profile and settings

Open the account menu in the signed-in header. **Profile** (`/profile`) shows the account email and creation date. You can edit the display name, choose Ink, Pearl or initials, and change your password. **Settings** (`/settings`) controls the monthly budgeting style, the currency for new plans, currencies shown in Net worth and Savings, and the number format for displayed amounts. Under **Appearance → Language**, choose English (the default) or Français. Fish.app saves the language on your account and reloads the same page. Save or cancel any budget target edits first. Changing languages leaves the number format and your own labels alone. The theme stays light.

### Translations

Mark template text with Angular’s `i18n` and `i18n-*` attributes and use `$localize` for TypeScript messages. Run `npm run extract-i18n` to refresh `src/locale/messages.en.json`, then update the matching IDs and placeholders in `messages.fr.json`. Run `npm test -- --watch=false` to check both catalogs.

The static app uses Angular runtime localization. A tab remembers only its last language code for first paint. Fish.app loads the French catalog and locale data before evaluating the routes and components. The signed-in profile takes precedence when a session starts or changes.

Preferences live in the signed-in user's Supabase Auth metadata. They never determine data access. Enable **Require current password when changing password** in the hosted Auth settings before release. The local configuration enables it on the next stack start. The app also checks the current password in a temporary session before submitting the change.

## Dated balance reviews

Open **Review** and choose **Add asset** or **Add liability**. Enter the full balance, currency and valuation date. Choose **Save asset** or **Save liability** to include it in net worth immediately. You can leave after any save. **Cancel** discards the open edit.

Select a saved amount or **Update**, enter the complete replacement balance, check the preview and choose **Save changes**. For example, replacing €1,000 with €1,500 adds €500 to net worth. Confirm an unchanged balance to record a new date. Other holdings keep their amounts and dates. For an earlier correction, check the figures for that date. A later valuation takes precedence.

- Choose an account type and institution for bank accounts. **Investment account** opens the investment fields. Enter the account name, institution and full account value once. A business investment uses the value of your own stake.
- For gold, enter the total value. Optional weight accepts grams with up to three decimal places, including `31,103` or `31.103`. Confirm the total when changing or clearing a recorded weight.
- Open **Details → Balance history** for effective dates, save times and values. Choose **Close asset** or **Close liability** to record a final balance and closure date. Repaid debts require zero. The final balance stays in history and drops out of net worth from closure. Record proceeds in the receiving account. A closed holding allows corrections before closure.

If a save response is lost, retry the same values. **Cancel** checks whether the save already went through. If another session changed the balance, choose **Refresh and review** and check your typed value against the latest position.

## Net worth overview

Overview shows the latest balances for each currency. **Since last update** compares net worth immediately before and after the latest save affecting that currency’s current position. The history chart shows one closing position per valuation day. Multiple saves on one day can therefore give a different headline change and daily change. On Net worth, choose **View history** and expand a date for the underlying holdings. Choose **Manage balances** to add or update holdings. Older saved reviews remain available through their receipt links.

The breakdown shows current category totals. Open **Manage balances** for valuation dates and closed holdings. Select **Solvency** or **Liquidity** under the chart for an explanation and the amounts used. Current liabilities count in full toward debt due within a year. Earlier reviews with an explicit partial amount keep that input. Open credit and long-term debts use recorded portions due. Liquidity is unavailable when a required portion is missing or the denominator is zero.

## Monthly budget

Open **Budget** and select a month. Use the two recent month shortcuts or **Choose** to browse other years. The selected plan has a direct link at `/budget?month=YYYY-MM`. Start plans for the current month or a future month. Past months without plans stay empty. Existing plans can be corrected.

In **Settings → Monthly budget**, choose 50/30/20 or set custom percentages totaling 100% or fixed amounts for Needs, Wants and Savings. Percentage targets use available pay after the monthly tax reserve. Fixed amounts are specific to a currency. The main currency in **Settings → Currencies** applies to new plans.

In **Edit plan**, the allocation bar compares planned amounts with targets. Received pay, including zero, takes precedence over expected pay. The optional annual tax reserve is divided by twelve and rounded half up in minor units. Add allocations in the editor. **Copy last month** copies categories into a blank plan and brings planned amounts across only when the currency matches. Each monthly plan saves atomically and rejects conflicting changes.

Choose **View actuals** to compare spending with the plan. Blank means unknown and zero means no spending. You can change a planned amount after reporting spending. Clear the actual before changing the underlying category or type. The chart and differences cover spending, with monthly savings contributions shown separately on the plan.

## Savings

**Overview** shows all-time net savings and the top two destinations in the selected currency. Monthly budget progress uses contributions in the plan currency. **Savings → Activity** has a separate month picker and a chart range selector. Open a month directly at `/savings?month=YYYY-MM`. Use **View report** for more detail.

Choose **Record activity**, enter a positive amount and select the account. A contribution increases its balance and the month's budget savings. A withdrawal decreases its balance and net savings. Interest increases the balance only. A transfer moves funds between different accounts in the same currency and leaves total savings and the budget unchanged. The app records activity in your books and does not initiate bank transfers.

Choose **Edit** on an entry to preview an adjustment or deletion. Confirming saves a revision and recalculates affected balances and budget contributions. A later manual valuation takes precedence for that account. Entries recorded before automatic balance updates remain report-only, including corrections, to prevent double counting. Use **Net worth → Manage balances** for manual valuations.

## Emergency fund

Open **Savings → Emergency fund** for a saved plan with spending categories. Choose expenses you would keep paying during an interruption and set a target in whole months. The default is six. The plan method works without any actuals. The median method uses earlier budgets in the same currency where every selected expense has an actual, including zero. Expand **How it’s calculated** to see which months qualified.

Settings apply across budgets in the same currency. **Copy last month** retains category identity even when you rename an expense. If a selected expense is missing, review the selection before saving.

Enter only the portion of each bank or cash balance you can use for emergencies. The database uses the browser’s time zone to determine today’s date, even when viewing an earlier budget. Closed holdings and portions above the available balance are excluded until corrected. Saving the settings leaves balances and savings entries unchanged.

**Plan savings** opens the selected month’s editable Emergency fund allocation or starts a blank one. Choose an amount and save the plan. Record actual contributions separately in **Savings**.

## Release and recovery

Run the local stack and the checks above, followed by the two release checks below. Use OpenSSL with CMS and AES-256-GCM support and Docker with the local `supabase_db_fish` container. Keep the repository root as the working directory.

```sh
npm run verify:api
npm run verify:recovery
```

For signed-in browser coverage, build against the local stack, then run `node scripts/verify-finance-ui.mjs`. Set `FISH_PLAYWRIGHT_MODULE` to the Playwright Core installation, `FISH_AXE_PATH` to axe.min.js for accessibility checks, and optionally `FISH_WEBKIT=1` to run WebKit. This test uses temporary local data and cleans it up.

The [API check](scripts/verify-data-api.mjs) requires the local API on port 54321. It provisions two synthetic Auth users, checks each exposed application function and removes those users and their rows. The [recovery rehearsal](scripts/rehearse-recovery.mjs) creates three uniquely named disposable databases inside the local container. It upgrades annual fixtures, encrypts a finance-only data dump, restores into databases built from migrations and declarative schemas, and remaps the owner. It compares counts and reports, checks isolation, writes a new review and removes its databases and temporary files. The rehearsal uses a minimal Auth identity table. The API check covers real Supabase Auth.

### Back up and restore owner data

1. After real reviews and before schema changes, record the migration revision and owner UUID privately. In a protected directory outside the checkout, use a restricted file creation mask such as `umask 077`. Use a trusted recovery certificate whose private key is backed up separately. Test the certificate and key before relying on them.
2. Export the linked project's `finance` data with COPY and sequence state. The example assumes `BACKUP` is a fresh absolute filename and `CERT` points to the public recovery certificate. Run from the linked checkout. The encrypted pre-launch public schema backup predates the finance tables and cannot recover later reviews.

   ```sh
   set -o pipefail
   npx supabase db dump --remote --schema finance --data-only --use-copy |
     openssl cms -encrypt -binary -aes-256-gcm -outform DER -out "$BACKUP" "$CERT"
   ```

3. Verify successful exit of both commands. Decrypt into a private temporary file on an encrypted volume. Confirm authenticated decryption succeeds before executing any SQL. Keep the original encrypted backup intact.

   ```sh
   openssl cms -decrypt -binary -inform DER -in "$BACKUP" -recip "$CERT" -inkey "$KEY" -out "$RESTORE_SQL"
   ```

4. Apply the matching migrations to an empty disposable Supabase project. Restore the owner using a supported Auth backup or provision a replacement through Auth administration. For a replacement, remap only the original UUID in the `owner_id` column of each finance COPY block, preserving all other IDs, text and sequence values. The rehearsal's `remap` function demonstrates the single-owner check. Stop for unexpected owners or a different dump format.
5. Inspect the SQL, confirm the target is disposable and use `psql -X -v ON_ERROR_STOP=1 --single-transaction -d "$RESTORE_DB" -f "$RESTORE_SQL"` with a protected connection configuration. Compare table counts, dated snapshots, budgets, reported zeroes, savings and emergency portions. Verify a second identity cannot read or change the restored records. Check the next save, remove plaintext and release the recovery environment when finished. Require a separate reviewed cutover before changing production.

### Publish or roll back the frontend

Use a clean build directory with only the hosted `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY` as application configuration. Run `npm ci`, `npm run build` and `node scripts/verify-build.mjs --hosted` with the linked project reference available. The build checks asset types and common credential patterns and generates Cloudflare [static asset headers](https://developers.cloudflare.com/workers/static-assets/headers/). Review the resulting bundle, then run `npx wrangler deploy --dry-run`. After approval and database checks, deploy with `npx wrangler deploy`. Record the Worker version and test sign-in, deep links, retry, reload and sign-out.

For a regression, select a known compatible Worker version from `npx wrangler deployments list` and use the [Cloudflare rollback procedure](https://developers.cloudflare.com/workers/configuration/versions-and-deployments/rollbacks/). On a first deployment with no previous Worker version, rebuild a tested compatible client with hosted public configuration and redeploy it. Keep the migrated database in place. Recheck saved snapshots and monthly reports before reopening the app.
