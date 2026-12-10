# Rooster Production Hub

Creative operations and production hub for Rooster, a high-end social video production agency. One place to sell, plan, shoot, deliver and get paid, with AI agents drafting most admin. Works like Airtable/Asana: every table has grid, kanban, calendar, Gantt, gallery and form views.

Read `docs/architecture.md` before any work, `docs/build-plan.md` to see where we are, and the relevant `docs/modules/*.md` file before building a module.

## Stack
- Next.js (App Router, TypeScript strict), deployed on Vercel (EU region)
- Supabase: Postgres + Auth + row-level security + pgvector (EU region). Local dev via Supabase CLI.
- Tailwind + shadcn/ui; TanStack Table for grids; a calendar and Gantt component for those views
- Vercel AI SDK as the model router; xAI Grok is the default model (`@ai-sdk/xai`), any agent can switch model via config
- Vercel Cron for schedules; Inngest (or Trigger.dev) for long-running agent jobs and retries
- Sentry for errors, PostHog (EU) for usage
- Zod for every input; Vitest for unit tests; Playwright for end-to-end and permission tests

## Non-negotiable rules
1. **Permissions live in the database.** Row-level security enforces the four roles. Never rely on hiding things in the UI.
   - Leadership & Ops: everything.
   - Employee: no crew day rates, rate card, estimates' costs, budgets, margins, profitability.
   - Freelance: only their own bookings, call sheets, shoot-day deck (no rates/budgets/internal notes), their own invoices.
   - Client: only their own projects, client view of decks, reviews, deliverables, invoices. Never costs or internal notes.
2. **Agents draft, people decide.** Anything sent to a client or crew member, anything that moves money, and any change to usage rights goes through the approval queue. Agent autonomy levels: 1 read and inform, 2 draft for approval, 3 act within limits (low-risk, logged, reversible). Outbound messages, money and rights are always level 2.
3. **Link, don't store.** No video or large files in the hub. Store URLs and external IDs (Frame.io, Drive, Dropbox).
4. **Every integration sits behind an adapter** in `/integrations/<tool>` with a `mock` implementation. If the env key is missing, the mock is used, so the demo runs with zero keys.
5. **Every agent works without an API key** in mock mode (returns realistic canned drafts), so the demo never breaks.
6. **Every record** has `created_at`, `updated_at`, `created_by`, `updated_by`, `actor_type` ('person' | 'agent'). Every change goes to the activity log.
7. **AI labelling:** agent-written messages and AI-generated assets are labelled as AI (EU AI Act Article 50).
8. **Rates, costs and margins** use money columns in cents plus a currency code (EUR default; GBP, USD supported).
9. Irish/UK English in all UI copy. Dates DD/MM/YYYY, Europe/Dublin time zone, miles for crew search distance.
10. Never commit secrets. All keys in `.env.local` (and Vercel env), listed in `.env.example`.

## Folder layout
```
/app            routes, one folder per module, plus /portal/client and /portal/crew
/components     shared UI: data-table + view switcher, record drawer, approval card, comments
/db             migrations, RLS policies, seed (docs/demo-setup.md), reset script
/integrations   one adapter per tool (google, frameio, xero, monday, maps, weather, slack, esign)
/agents         one folder per agent: prompt.md, tools.ts, config.ts (level, model, budget), tests
/jobs           scheduled jobs: reminders, check-ins, weather checks, Sunday backup
/lib            auth, permissions helpers, money, dates, ai router, activity log
/docs           specs (read-only reference) + decisions.md
```

## Working rhythm
- Work one milestone at a time from `docs/build-plan.md`. Plan first, then build, then test, then update the checkbox in build-plan.md.
- Write permission tests before the feature: a freelancer must never see a rate; a client must never see another client.
- Run `npm run lint`, `npm run typecheck`, `npm test` before saying a milestone is done.
- Record any decision you had to make in `docs/decisions.md` (date, decision, why).
- If a spec is unclear, choose the simplest option that matches `docs/architecture.md`, note it in decisions.md, and keep going.

## Commands (keep this list current)
- `npm run dev` · `npm run lint` · `npm run typecheck` · `npm test` · `npm run test:e2e` (builds, then runs Playwright with zero keys)
- `npm run db:start` / `npm run db:stop` (local Supabase via the CLI, Docker needed; project lives in `db/supabase`)
- `npm run db:reset` (migrate + sign-ins) · `npm run db:seed` (sign-ins + starting records) · `npm run test:db` (RLS permission tests in `db/tests`; `PLAIN_POSTGRES=1` for a throwaway Postgres)
- `npm run db:schema` regenerates the Supabase migration and `db/supabase/setup-all.sql` from `lib/db/registry.ts` + `lib/db/policies.ts`. Never hand-edit the generated migration.
- Next.js here is 16.x: read `node_modules/next/dist/docs/` before using an API you're unsure of (`proxy.ts` replaces middleware).
