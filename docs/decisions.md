# Decisions log

Answers agreed so far.

| Decision | Answer | What it means for the build | Affects |
| --- | --- | --- | --- |
| Second review additions | All added | Footage offload checks, travel, incidents and working hours, tiers for every template, social copy, ad compliance, content credentials, publishing calendar, usage buyouts, pitch builder, portal assistant, voice notes, VAT and currencies, contracts, carbon, training. | Sitemap v2, Data Model, Integrations & Agents |
| Build blueprint | Written as a companion doc | Phases: 0 demo, 1 MVP, 2 scale, 3 AI studio. Stack: Next.js on Vercel, GitHub, Postgres (Supabase or Neon, EU), Grok via a model router. | All tabs |
| Further additions (agreed) | All 12 extra ideas in, plus weather calendar and call sheet builder | Demo mode (sample data, reset, role switcher), capacity check, estimate learning, rebooking & upgrades, case studies, footage library, weather backup plans, access expiry & 2FA, agent cost caps, error alerts & test copy, usage analytics. | Sitemap v2, Call Sheet, Demo Setup |
| Backups | Automatic weekly archive every Sunday to Google Drive | Full database + every table as CSV + decks as PDF + file links, zipped and encrypted into a dated Drive folder; second copy elsewhere; quarterly restore test. | Backup Plan, 16 Admin, Data Model |
| Task system vs Monday.com | Recommended (to confirm): hub owns tasks | Import from Monday, run two-way sync during the move, then retire it. Fallback if the team wants to keep Monday: Monday stays the task board and the hub reads and writes it through the API. | 05 Projects, 16 Admin, Integrations |
| Task reminders | Agents nudge, people confirm | Reminder agent pings before and after due dates; accuracy agent suggests status updates from evidence; owners confirm every change. Mandatory check-in on first login every Monday (plan the week) and Friday (wrap the week). | 05 Projects, Integrations & Agents |
| Project deck | AI builds first draft, team takes over | Every project gets one live deck from a short brief. It's the source of truth from concept to shoot day, shared with client and crew in role-filtered views. | 05 Projects, Deck Builder, Data Model |
| Crew search by location | Agent searches around the golf club | Golf club location captured at project setup; Crew Search tab runs the agent within a set radius (default 50 miles) and returns a crew report document. | 05 Projects, 09 Crew, Crew Report, Data Model |
| Golf Course tiers | Birdie, Eagle, Albatross | Golf Course projects must pick a tier; the tier drives what gets pre-loaded. Contents on the Golf Packages tab are placeholders until confirmed. | Golf Packages, 05 Projects, Data Model |
| Accounting software | Undecided: hub is a demo for an interview | Show Xero in the demo, running on seeded mock data behind an adapter. In the interview, say the adapter means any accounting tool can be connected. | Integrations & Agents, 10 Finance |
| Rates & margins visibility | Leadership/Ops only | Crew day rates, rate card, estimates, budgets, profitability and margins hidden from Employee, Freelance and Client roles. | Roles & Permissions, 09 Crew, 10 Finance, 11 Reports |
| Video & large files | Link only | Footage and cuts stay in Frame.io and Drive/Dropbox; the hub stores URLs and Frame.io IDs. | 05 Projects, 07 Post, Integrations |

## Build decisions

Decisions made while building, newest last. Format: date · decision · why.

| Date | Decision | Why |
| --- | --- | --- |
| 07/12/2026 | Where the docs disagree on phase, `docs/build-plan.md` wins for Phase 0. The client portal, shoot-day mode, move-to-backup, estimate agent, footage library, case study and growth agent get thin demo versions in their milestones; the full feature stays in its v2 row. | The demo has to walk the whole 12-step loop, which touches several v2 rows. |
| 07/12/2026 | Employees get project-status reports (roles table), not nothing (11 Reports says Leadership only). Freelancers can view selected SOPs (roles table) although 13 Knowledge doesn't list them. | `docs/roles-permissions.md` is the more specific source on access. |
| 07/12/2026 | Employees can't see estimates at all, not just estimate costs. | `roles-permissions.md` hides Estimates & Rate card from Employees; the stricter reading is the safer one. |
| 07/12/2026 | Every change is written to the activity log from M1; the audit-trail screen stays v2. | CLAUDE.md rule 6 needs the data from day one; 00 Global only schedules the UI. |
| 07/12/2026 | One chat-notification adapter (Slack or Google Chat), mock first. | The integrations list has both a v2 Slack/Teams row and an MVP Slack/Google Chat row. |
| 07/12/2026 | Next.js 16.5 with the App Router, without Cache Components (`cacheComponents` off). | Almost every page reads the signed-in user, so pages are dynamic anyway; Cache Components would add Suspense boundaries everywhere for no gain. Revisit for public pages. |
| 07/12/2026 | Supabase project lives in `/db` (`db/supabase/…`), driven with `supabase --workdir db`. | CLAUDE.md puts migrations, RLS and seed in `/db`; the CLI needs a `supabase/` folder, so `/db` is its working directory. |
| 07/12/2026 | Roles are a Postgres enum on `profiles`; RLS policies use `current_app_role()`, `is_staff()` and `is_leadership()` (security definer). Expired freelancer access returns no role. | Permissions live in the database; one set of helpers keeps every policy consistent. |
| 07/12/2026 | Demo sign-in signs in as a real seeded user (password `rooster-demo`, `.example` addresses), and the role switcher re-signs in rather than filtering the UI. | What you see as a role is what the database allows that role, which is the point of the demo. |
| 07/12/2026 | With no Supabase keys, demo sign-in falls back to an HMAC-signed session cookie. | Keeps a Vercel preview usable with zero keys. M0 shows no data, so nothing depends on RLS yet; from M1 the preview needs a Supabase project. |
| 07/12/2026 | Unbuilt sections render "Coming in phase X" pages by parsing `docs/modules/*.md` at runtime, filtered to the viewer's role; portal versions hide the internal build plan. A unit test checks the parsed counts against `docs/sitemap-index.md`. | The roadmap in the app can't drift from the docs, and an employee never sees a list of leadership-only features. |
| 07/12/2026 | shadcn/ui components were written into `components/ui` by hand (same API as the registry). | The shadcn registry wasn't reachable from the build environment; `components.json` is in place so `npx shadcn add` works later. |
| 07/12/2026 | Database permission tests are plain SQL (`db/tests/*.sql`, run by `npm run test:db`). With `PLAIN_POSTGRES=1` they load a small Supabase stub, so CI can run them without Docker. | Docker images couldn't be pulled in the build environment; the same files run against local Supabase. |
| 07/12/2026 | Vercel region `dub1` (Dublin) in `vercel.json`. | EU hosting, closest to the team. |
| 07/12/2026 | Navigation groups: Work, Make, Business, Studio; plus a Build roadmap page for staff. | Keeps 15 sections scannable; the roadmap page helps tell the build story in the interview. |
| 07/12/2026 | `vercel.json` pins the framework to Next.js and sets the install and build commands. | The Vercel project was imported while `main` held only docs, so Vercel couldn't detect Next.js; pinning it in the repo makes every preview build the same way whatever the dashboard says. |
| 07/12/2026 | Google Gmail and Calendar adapter built ahead of plan (it's a Phase 1 swap, Home is M11), with only a minimal "Your day" card on Home: next three meetings, three emails needing a reply, unread count. No digest agent or AI ranking yet. | Aidan asked to see their own inbox and calendar in the hub now. |
| 07/12/2026 | Read-only scopes only (`gmail.readonly`, `calendar.readonly`), via each person's own OAuth consent; plain fetch to Google's REST APIs, no `googleapis` SDK. | Reading is all Home needs; agents draft, people decide. The SDK is large for four GET calls. |
| 07/12/2026 | The refresh token is stored in an AES-GCM encrypted, httpOnly cookie in the connecting browser, bound to the hub user id, not in the database. Key derived from `GOOGLE_CLIENT_SECRET` (+ `DEMO_SESSION_SECRET`). Revisit when Google SSO and M1 tables land (move to an encrypted per-user row). | There is no hosted database yet, and a personal token shouldn't live in shared storage. Binding to the user id means switching role hides it. |
| 07/12/2026 | In demo mode Home shows sample data by default; after connecting it shows the real account only for that browser session, with a "Show sample data" switch and Disconnect (which also revokes at Google). Outside demo mode the real account is the default. | A real personal inbox must never appear in the CEO demo by accident. |
| 07/12/2026 | "Needs a reply" = unread inbox mail from the last 7 days, excluding Promotions, Social, Updates, Forums and mail from yourself. | A simple, explainable rule until the digest agent (M11) ranks messages. |
| 07/12/2026 | Connecting Google isn't written to the activity log yet. | The activity log table arrives in M1; nothing about the connection is stored server-side. |
