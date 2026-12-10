# Build plan

Work top to bottom. One milestone per Claude Code session, on its own branch, merged after the Vercel preview is reviewed. Tick the box when done (lint, typecheck and tests pass, preview checked).

## Phase 0 — Interview demo (the 12-step loop on sample data)
Goal: the whole site is navigable, and the core loop works end to end with zero API keys.

- [x] **M0 Scaffold.** Next.js + TypeScript + Tailwind + shadcn/ui; Supabase local; auth with four demo users and a role switcher; app shell with left nav for every section in `docs/sitemap-index.md`, client portal and freelancer portal routes. Every module gets a page; modules not yet built show a "Coming in phase X" page listing their planned features from `docs/modules/*.md`. Deploy to Vercel.
- [x] **M1 Data model, permissions, seed.** Migrations for all tables in `docs/data-model.md` (Phase 0 tables complete, others at least id + core fields). RLS for the four roles. Seed from `docs/demo-setup.md` (fictional names only) and a "Reset demo" button. Permission tests for every role.
- [x] **M2 Shared data table.** View switcher (grid, kanban, calendar, Gantt, gallery, form), saved views, filters, group-by, record drawer with comments and activity log, command bar search, notifications.
- [x] **M3 AI framework.** `/lib/ai` router (Grok default, mock mode), agent config format, `agent_runs`, approval queue page, cost logging and budgets, AI labels.
- [x] **M4 Sales.** Leads pipeline, clients, rate card, estimate builder, capacity check before quoting, estimate agent (draft).
- [x] **M5 Projects.** Templates (Golf Course, Sports Event, Hospitality) with tier picker that pre-loads deliverables, shoot days, crew roles, review rounds (`docs/golf-packages.md`); golf club location via Maps adapter (mock); tasks, phases, Gantt; Monday and Friday check-ins; reminders.
- [x] **M6 Deck builder.** Short brief form → deck agent first draft (`docs/deck-builder.md`); section owners and statuses; live-linked sections; client and crew views; shoot-day mode.
- [x] **M7 Crew.** Crew database, availability and holds, crew search tab (radius, roles, dates) → crew finder agent → crew report (`docs/crew-report.md`); add to database, pencil hold, draft email.
- [x] **M8 Shoot days.** Weather on calendar (adapter, mock), backup dates, 72h/24h weather agent, move-to-backup flow, call sheet builder and sending (`docs/call-sheet.md`), footage offload log, incident log.
- [x] **M9 Post and reviews.** Deliverables matrix, edit board, internal review gate, Frame.io adapter (mock) review rounds, review feedback agent (comments → tasks).
- [x] **M10 Finance.** Invoices, billing schedule, freelancer invoices, budget vs actual, margins (Leadership only), Xero adapter (mock), VAT and currencies.
- [x] **M11 Home and Ask the Hub.** Role-specific homes (dashboards for all four roles done early on sample data, 07/12/2026; switch to the database in M1), daily digest agent, waiting-on-me, upcoming shoots, Ask the Hub chat respecting permissions.
- [x] **M12 Admin and reports.** Agents dashboard (runs, costs, pause), integrations status, backup dashboard + Sunday backup job, users and access expiry, demo mode, AI ROI and creative ops KPI tiles.
- [x] **M13 Polish and demo run-through.** Walk the 12-step loop as each role; fix rough edges; empty states; loading states; mobile check of shoot-day mode; seed tells a coherent story (bad-weather shoot this week, overdue invoice, cut awaiting review).

> Built 07/12/2026 (M1–M13 in one pull request, stacked on the M0 and dashboards PRs). What changed from the plan is in `docs/decisions.md`. The hub runs fully with zero keys on an in-memory store; with Supabase keys it uses Postgres with row-level security generated from the same rules (`npm run db:schema`).

**Gate:** the demo runs end to end in 5 minutes, as every role, with no API keys.

## Phase 1 — MVP (real operating system for the team)
For each module in `docs/sitemap-index.md`, build every row with Phase = MVP, and swap mock adapters for real ones as keys arrive: Google Workspace (sign-in, Gmail, Calendar, Drive), Frame.io, Xero, Monday import + sync, Slack or Google Chat, Maps, weather, xAI.
Gate: the team works in the hub instead of Monday.

> 10/12/2026: real adapters for xAI (crew web search, call sheets, Ask the Hub, decks, review tasks), Open-Meteo weather, OpenStreetMap/Google place search, Resend email, Slack/Google Chat alerts, Frame.io (OAuth via Adobe) and Xero (OAuth). Each goes live when its keys are in Vercel; Admin → Integrations shows status and setup steps (`docs/setup-integrations.md`). Still mock or not built: e-signature, Drive backups, Sentry/PostHog.

## Phase 2 — Scale
All v2 rows: portals in full, creative assist, meeting notes, estimate learning, copy and captions, compliance check, content credentials, pitch builder, portal assistant, voice notes, hub MCP server, KPI dashboards.
Gate: leadership reviews KPI and AI ROI dashboards monthly.

## Phase 3 — AI studio
All v3 rows: performance feedback loop, QC agent, social analytics, publishing calendar, card payments, carbon estimates.
