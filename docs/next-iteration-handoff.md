# Fish.app · Next iteration handoff

**Production baseline · 2026-12-27, Silk B released**

## Current application

- Fish.app uses Silk B illustrations for empty states, longer waits and failed reads. [Live Fish.app](https://fish-app.anisbouhadida-dev.workers.dev/) · [Silk B release record](../tasks/first-use-plan.md#production-release)
- Release commit `0030b1f` is on `origin/main`. Cloudflare Worker version `ec1a60f3-7025-4adc-a72d-fd3990fda4e0` has served 100% of traffic since 18:01 UTC on December 27. The previous compatible Worker version is `9ba15e96-e8c6-4b59-9eed-86d1970bae9f`.
- Angular 22 standalone components, TypeScript, Angular Material, typed reactive forms, signals, ECharts, Supabase Postgres/Auth with owner-only RLS, and Cloudflare Workers Static Assets. Node.js 24 LTS (≥24.15.0).
- Production has all 22 migrations through `20261227161000_group_net_worth_history.sql`. All 12 finance tables have RLS. The six new RPCs grant execution to authenticated users and deny anonymous access. Finance and Auth counts matched the pre-release backup after test cleanup.
- The verified encrypted finance and Auth identity exports are in `2026-12-27-pre-ledger.GkBqbj` under the private Fish.app Backups directory. The recovery key is stored separately. Follow the [release and recovery runbook](../README.md#release-and-recovery) before future schema changes.

## Previous iteration · R1–R6

The owner reported inconsistent inputs and alignment on Review, incomplete asset classifications and a confusing save workflow. The approved iteration replaced the mandatory page-level review save with independent holding saves and addressed all six original R6 findings and the two follow-up findings. The complete scope, decisions, regression evidence and production release are in the [R1–R6 plan](../tasks/review-assets-plan.md#r6-production-release--2026-12-23).

- Add or update one asset or liability at a time. A successful save immediately affects net worth, including the first asset. Cancel discards the open edit, subject to reconciliation of a potentially committed request. Enter the full replacement balance. Moving from EUR 1,000 to EUR 1,500 increases net worth by EUR 500.
- The chart has one closing net worth point per currency per valuation day. Individual balance history retains every save. The headline compares the current position with the previous saved total. Historical corrections preserve later entries and the current comparison. Legacy frozen review receipts remain accessible.
- Bank account types are structured choices. The Investment account choice is routed to Investments, with one total per account and its institution. Direct investments are supported. Gold has optional weight recorded with each dated valuation in integer milligrams. Only its monetary value enters net worth.
- Forms have aligned controls, native date inputs, local Save and Cancel actions, input validation with field-level errors and keyboard focus restoration. Date rollover refreshes untouched defaults and preserves deliberate dates. Definitive rejection permits correction with a fresh request ID. Uncertain saves retain the original item and request ID until resolved. Pointer presses keep actions stable during blur validation.

**Verification and remaining work**

- 157 Angular tests, 369 pgTAP checks, 17 API functions, a clean hosted build, static asset and credential checks, and synthetic upgrade and recovery rehearsals passed. The dependency audit reported zero vulnerabilities.
- Chrome and WebKit exercised R1–R6, including four viewport widths, 200% zoom, keyboard and touch interactions, date rollover, concurrent edits, save retries and history. All scanned states passed axe. The iPhone 16 simulator measured creation, update and closure date controls at 327 × 44 CSS px.
- Live verification covered first save, a lost-response retry, the EUR 1,000 to EUR 1,500 replacement, one daily chart point, investment account classification, gold weight, currency separation, reload, Budget navigation and sign-out. All 20 served assets matched the verified build. Five hosted axe scans passed. All temporary test accounts and records were removed, and the final production counts matched the pre-release counts.
- Physical-device use, mobile keyboard Return and full VoiceOver remain unverified for R6. The owner's phone confirmation and VoiceOver waiver applied to the earlier U5 release. The owner authorized R6 deployment after the completed independent review and the follow-up regression checks.

**Next task.** Review the owner's next production findings and establish their priorities and acceptance criteria. R1–R6 is complete. The next iteration has no defined scope yet.

## Read selectively

Start with this handoff and [AGENTS.md](../AGENTS.md). Load the relevant sections of the following documents as the feedback requires them.

| Reference                                                           | Purpose                                                                          |
| ------------------------------------------------------------------- | -------------------------------------------------------------------------------- |
| [PRODUCT.md](../PRODUCT.md) and [DESIGN.md](../DESIGN.md)           | User context and approved visual identity                                        |
| [PRD](fish-app-prd.md)                                              | Product purpose and scope                                                        |
| [V1 spec](fish-app-v1.md)                                           | Workflows, financial rules and worked examples                                   |
| [Technical design](fish-app-technical-design.md)                    | Architecture, persistence and deployment                                         |
| [Design system](../design-system/fish-app/MASTER.md)                | Approved Design annual composition and visual examples                           |
| [Review assets plan](../tasks/review-assets-plan.md)                | R1–R6 requirements, financial rules, regression evidence and production release  |
| [UI/UX improvement plan](../tasks/ui-ux-improvement-plan.md)        | U1–U5 implementation, independent reviews and final release record               |
| [V1 completion record](../tasks/todo.md) and [README](../README.md) | Previous milestones and operational instructions, including release and recovery |

## Product constraints

- Preserve exact integer minor units and separate EUR and DZD. Keep valuation dates, save timestamps and legacy review dates distinct. Protect later balances from backdated edits. Preserve the independent save workflow and one chart point per currency per valuation day.
- Preserve missing versus zero actuals, reported-category identity, signed savings activity and emergency reserve eligibility. Keep monthly activity independent of account valuations.
- Retain draft protection, idempotent retries, stable holding identity and owner-only access. Any intentional change to financial behavior belongs in the updated specification with worked examples.
- The approved Design annual identity uses black text, lilac selection, aligned tables, inline editing and Details disclosures. Desktop and phone support the complete workflow. Follow the Waterline artwork guidelines in [DESIGN.md](../DESIGN.md#artwork-and-image-generation) for any new artwork.
- Use synthetic fixtures in development and screenshots. Production contains personal financial data. Follow the release and recovery instructions before hosted changes.

## Financial ledger release

The owner approved the chart and category breakdown as the Net worth landing page. **Manage balances** and **View history** sit beside the chart on desktop and below it on phones. The secondary pages link to each other and back to Net worth in the selected currency. See the [Net worth navigation plan](../tasks/net-worth-navigation-plan.md).

The [Overview progress plan](../tasks/overview-progress-plan.md) records the released Overview refinement, revised B. Allocated appears only in Monthly budget. The selected month, pay and available after reserve precede the paired Spent and Net savings sections. The spending percentage requires complete reports and a positive spending budget.

The [Balances ledger plan](../tasks/balances-ledger-plan.md) records the ledger, its independent review and the fixes for concurrent updates and closures. The [Milestone 2 specification](related-balances.md) defines the related balances workflow, atomic save, comparison, correction and recovery rules. Milestone 2 passed [independent review and local verification](../tasks/balances-ledger-plan.md#independent-review-and-local-verification). Chrome and WebKit passed live checks using disposable accounts, and all 20 served assets matched the release build. See the [production verification record](../tasks/balances-ledger-plan.md#production-release--2026-12-27). Physical mobile keyboard and VoiceOver checks remain open.

## Recommended workflow

Use **GPT-6.3-Astra High** for reasoning-heavy stages and fresh independent reviews, and **Sol** for implementation and release. Choose only the skills needed for each stage.

| Stage                         | Model                                            | Skills and deliverable                                                                                                                                                                                                                                                                                                   |
| ----------------------------- | ------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 1. Review real-use feedback   | Astra High                                       | Agent Skills `idea-refine`, `interview-me`, `context-engineering`. Reproduce issues, understand the desired outcomes and group feedback by workflow.                                                                                                                                                                     |
| 2. Shape and plan             | Astra High                                       | `planning-and-task-breakdown`, `spec-driven-development`, `api-and-interface-design` when contracts change. Produce a prioritized iteration plan with acceptance criteria, dependencies and review checkpoints. Update specs when needed.                                                                                |
| 3. Design affected screens    | Astra High for direction, Sol for implementation | `impeccable` (shape/clarify/layout as applicable), `ui-ux-pro-max`, `web-design-guidelines`, `frontend-ui-engineering`. Show revised wireframes when interaction or visual direction materially changes. Preserve the approved identity by default.                                                                      |
| 4. Implement small milestones | Sol                                              | `incremental-implementation`, `test-driven-development`, `angular-developer`, plus `supabase` and `supabase-postgres-best-practices` for data changes. Run focused tests and update the plan with evidence.                                                                                                              |
| 5. Verify and challenge       | Astra High                                       | `doubt-driven-development`, `code-review-and-quality`, `accessibility-engineering`, `browser-testing-with-devtools`. Independently review consequential changes, reproduce findings, fix them and rerun affected tests. Use a fresh context for large milestones.                                                        |
| 6. Ship                       | Sol                                              | `git-workflow-and-versioning`, `shipping-and-launch`, `wrangler`, `documentation-and-adrs`. Commit verified slices, run final regression/build checks, obtain release authorization, push, deploy and verify hosted behavior with scoped synthetic data. Record the deployed commit, Worker version and rollback target. |

Routine UI fixes can stay on Sol. Switch to Astra High for ambiguous requirements, financial semantics, data model or navigation changes, and substantive pre-release review. Batch related small changes before switching models. After an independent review, address findings and verify the affected behavior and regression suite. Decide whether another independent review is warranted by the scope and risk of the changes.

## Verification commands

- `npm test -- --watch=false` and `npm run build`
- `npx supabase test db supabase/tests` for database and migration checks against local Supabase
- `npm run verify:api` and `npm run verify:recovery` when applicable, using the local Supabase stack
- Run [verify-review-pointer.mjs](../scripts/verify-review-pointer.mjs) for Review interaction changes. It uses a running local app, local Supabase and Playwright Chrome and WebKit, with optional `FISH_PLAYWRIGHT_MODULE` and `FISH_REVIEW_URL` settings.
- For visible changes, verify keyboard flows, responsive layouts (320–1440 CSS px), zoom and axe. Include mobile keyboard and touch checks when affected.
- Follow the README for database checks, hosted configuration, dry run, deployment and rollback.

## Opening prompt for a fresh chat

> Read AGENTS.md and docs/next-iteration-handoff.md. Review my production feedback and help me define the next iteration of Fish.app using the relevant Agent Skills. Load the existing product, design and technical references only as needed. Before implementation, agree on priorities, acceptance criteria and a milestone plan. Tell me when to switch models for each stage.
