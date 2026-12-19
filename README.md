# Personal Finance

A private personal finance application built with Angular 22. See the [PRD](docs/personal-finance-prd.md), [V1 spec](docs/personal-finance-v1.md), and [technical design](docs/personal-finance-technical-design.md) for the planned workflows and architecture.

## Development

Use Node.js 24 LTS (24.15.0 or later within 24.x).

```sh
npm ci
npm start
```

The development server is available at `http://localhost:4200/`.

```sh
npm run build
npm test -- --watch=false
```

The production build is a static Angular SPA in `dist/personal-finance/browser`. The Cloudflare Workers Static Assets configuration in `wrangler.jsonc` includes SPA route fallback.

## Scaffold

Angular Router, Angular Material and CDK, ECharts, and the Supabase JavaScript client are installed. The app has one light Material theme and a minimal root component. Feature routes, finance workflows, Supabase Auth and schema migrations will be implemented in subsequent work.
