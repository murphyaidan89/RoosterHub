# Architecture and product rules

Condensed from the Build Blueprint. If `docs/blueprint.md` is present (exported from the Blueprint doc), it is the long-form version of this file.

## Goals
- One source of truth: every project, task, crew booking, deck, review and invoice lives in or links from the hub.
- Brief to shoot in minutes: a two-line brief becomes a project, deck, crew shortlist and call sheet.
- Healthier margins: capacity checked before quoting, live budgets, estimates that learn from past jobs.
- AI-forward: agents draft, check and remind; people decide, approve and create.

## Users and roles
| Role | Lands on | Can't see |
| --- | --- | --- |
| Leadership & Ops | Full hub, reports, admin | Nothing |
| Employee | Home, projects, production, post | Crew day rates, rate card, budgets, margins |
| Freelance | Freelancer portal | Anything outside their bookings; access closes 14 days after their last job |
| Client | Client portal | Internal notes, other clients, costs |

Sign-in: Google Workspace for staff (two-factor required), magic links for freelancers and clients. Demo mode adds a role switcher and four demo users.

## Core workflow (the demo follows this loop on a Golf Course Albatross project)
1. Lead and brief (inbox or portal form)
2. Capacity check and estimate (estimate agent)
3. Project set up from template: tier (Birdie / Eagle / Albatross) and golf club location
4. Deck first draft (deck agent) from a short brief
5. Crew search around the golf club and bookings (crew finder agent)
6. Shoot day: weather on the calendar, backup date, 72h/24h weather check, call sheet builder, footage offload checks
7. Edit and internal review gate
8. Client review in Frame.io; comments become editor tasks
9. Deliver against the deliverables matrix (copy, captions, compliance check, content credentials)
10. Invoice and paid (accounting sync)
11. Wrap: retro, case study, footage library, quoted-vs-actual saved
12. Rebook next season or upgrade tier (growth agent) → back to 1

## Shared UI patterns (build once, reuse everywhere)
- **Data table** with view switcher: grid, kanban (group by any single-select), calendar (any date field), Gantt/timeline (start + end), gallery, form. Saved personal and shared views, filters, sort, group-by.
- **Record drawer**: fields, linked records, comments with @mentions, attachments as links, activity history.
- **Approval card**: what an agent wants to send or change, with approve / edit / reject.
- **Global**: command bar (⌘K) search, notifications, quick add, Ask the Hub chat panel.

## AI layer
- Agent definition = prompt + allowed tools + autonomy level + model + monthly budget + owner. Stored in `/agents/<name>/config.ts`. New agents via config, not new plumbing.
- Every run logged in `agent_runs` (trigger, input refs, output, tokens, cost, status, approval).
- Level 2 outputs go to `approvals`; nothing is sent until a person approves.
- Budgets: alert at 80%, automatic pause at 100%.
- Grounding: agents search `knowledge_chunks` (pgvector) of past briefs, decks, retros and SOPs before drafting.
- Ask the Hub: chat that answers from hub data **using the asker's permissions** (query through RLS as that user), with links to the records used.
- Mock mode when no API key: realistic canned outputs so every flow is demoable.
- Full catalogue: `docs/integrations-agents.md`.

## Data
- Around 50 tables; field lists in `docs/data-model.md`. Projects are the centre.
- External IDs (Frame.io, Monday, Xero, Drive) stored on records so syncs never duplicate.
- Money in integer cents + currency. VAT rate on invoice lines.

## Security, privacy, compliance
- RLS on every table; sensitive columns (rates, costs, margins) only returned to Leadership & Ops (use separate tables or views if column-level is awkward).
- Freelancer access auto-expires; quarterly access review reminder.
- EU hosting; crew finder stores only published business contact details plus source URL; retention schedule.
- AI Act Article 50: label AI chat and agent messages; tag AI-generated assets; C2PA content credentials (v2).
- Advertising compliance check and on-set incident log / working-hours alerts.

## Backup and resilience
- Supabase point-in-time recovery; code in GitHub; Vercel rollbacks.
- Sunday 02:00 Europe/Dublin job: full dump + every table as CSV + README + decks as PDF → encrypted zip to a Google Shared Drive folder, plus a second locked copy. Verify row counts and checksum; alert on failure. Detail: `docs/backup-plan.md`.
- If an integration is down, queue the sync and keep working.

## Design direction
Premium, calm and fast, like a high-end studio's internal tool: dense information without clutter, strong typography, neutral palette with one accent, excellent dark mode, keyboard-first. Think Linear meets Airtable. Mobile-friendly for producers on set (shoot-day mode works on a phone with poor signal).
