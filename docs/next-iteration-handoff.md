# Fish.app · Next iteration handoff

**Baseline · 2026-12-23**

## Current application

- V1 (M0–M8) and the refined UI (U1–U5) are complete and deployed. [Live Fish.app](https://fish-app.anisbouhadida-dev.workers.dev/)
- Implementation commit `75109bd`, release report `dbea409`, physical phone confirmation `6cd511a` on `main`. Cloudflare serves Worker version `6be5699b-2d63-413f-8df0-439417483345`. The previous compatible version is `233af3d6-0604-4b60-b7c4-3cb102591d77`.
- Angular 22 standalone components, TypeScript, Angular Material, typed reactive forms, signals, ECharts, Supabase Postgres/Auth with owner-only RLS, and Cloudflare Workers Static Assets. Node.js 24 LTS (≥24.15.0).
- Overview combines dated net worth with the month's remaining allocation. Review handles holdings, liabilities, carried valuations, backdating and closures. Budget includes Plan, Actuals, Savings and Emergency fund.
- Final verification passed 118 Angular tests, 84 local accessibility scans and seven hosted scans with zero axe violations. All 11 migrations match production. Hosted smoke tests, API isolation, recovery rehearsal and owner-reported physical phone checks passed. The owner waived VoiceOver testing for this release.
- The owner is now using the production app and has new UI/UX feedback and feature requests. Their specifics and priorities will be established in the next conversation.

## Read selectively

Start with this handoff and [AGENTS.md](../AGENTS.md). Load the relevant sections of the following documents as the feedback requires them.

| Reference                                                           | Purpose                                                                          |
| ------------------------------------------------------------------- | -------------------------------------------------------------------------------- |
| [PRODUCT.md](../PRODUCT.md) and [DESIGN.md](../DESIGN.md)           | User context and approved visual identity                                        |
| [PRD](fish-app-prd.md)                                              | Product purpose and scope                                                        |
| [V1 spec](fish-app-v1.md)                                           | Workflows, financial rules and worked examples                                   |
| [Technical design](fish-app-technical-design.md)                    | Architecture, persistence and deployment                                         |
| [Design system](../design-system/fish-app/MASTER.md)                | Approved Design annual composition and visual examples                           |
| [UI/UX improvement plan](../tasks/ui-ux-improvement-plan.md)        | U1–U5 implementation, independent reviews and final release record               |
| [V1 completion record](../tasks/todo.md) and [README](../README.md) | Previous milestones and operational instructions, including release and recovery |

## Product constraints

- Preserve exact integer minor units and separate EUR and DZD. Keep review, valuation and save dates distinct and protect later balances from backdated edits.
- Preserve missing versus zero actuals, reported-category identity, signed savings activity and emergency reserve eligibility. Keep monthly activity independent of account valuations.
- Retain draft protection, idempotent retries, stable holding identity and owner-only access. Any intentional change to financial behavior belongs in the updated specification with worked examples.
- The approved Design annual identity uses black text, lilac selection, aligned tables, inline amount inputs and Details disclosures. Desktop is the primary editing context, and the phone supports checking values and quick updates.
- Use synthetic fixtures in development and screenshots. Production contains personal financial data. Follow the release and recovery instructions before hosted changes.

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

Routine UI fixes can stay on Sol. Switch to Astra High for ambiguous requirements, financial semantics, data model or navigation changes, and substantive pre-release review. Batch related small changes before switching models.

## Verification commands

- `npm test -- --watch=false` and `npm run build`
- `npm run verify:api` and `npm run verify:recovery` when applicable, using the local Supabase stack
- For visible changes, verify keyboard flows, responsive layouts (320–1440 CSS px), zoom and axe. Include mobile keyboard and touch checks when affected.
- Follow the README for database checks, hosted configuration, dry run, deployment and rollback.

## Opening prompt for a fresh chat

> Read AGENTS.md and docs/next-iteration-handoff.md. Review my production feedback and help me define the next iteration of Fish.app using the relevant Agent Skills. Load the existing product, design and technical references only as needed. Before implementation, agree on priorities, acceptance criteria and a milestone plan. Tell me when to switch models for each stage.
