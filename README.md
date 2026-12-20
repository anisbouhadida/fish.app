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

`review_balances` reads a dated checklist or a saved snapshot. `save_review` writes the snapshot and changed balances in a single transaction. Retrying the same draft after a failed response reuses its request ID.
