# Rooster Production Hub

Creative operations and production hub for Rooster: sell, plan, shoot, deliver and get paid in one place, with AI agents drafting the admin and people deciding. See `CLAUDE.md` for the rules and `docs/` for the specs.

## Run it

```bash
npm install
npm run dev            # http://localhost:3000
```

With no keys at all the whole hub works: pick a person under "Sign in as". Records live in memory on the server (the same permission rules apply) and Admin → Workspace → "Restore starting records" puts them back. Every integration and agent uses its mock until its key is added.

### With the local database (row-level security on)

Needs Docker and the Supabase CLI (installed as a dev dependency).

```bash
npm run db:start       # prints the local URL, anon key and service role key
cp .env.example .env.local
# paste NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY and SUPABASE_SERVICE_ROLE_KEY into .env.local
npm run db:reset       # migrations + sign-ins
npm run db:seed        # sign-ins + the starting records
npm run test:db        # permission tests against the local database
npm run dev
```

The schema migration is generated: change `lib/db/registry.ts` or `lib/db/policies.ts`, then run `npm run db:schema`. It also writes `db/supabase/setup-all.sql`, the whole schema plus sign-ins in one file for the Supabase SQL editor.

## Checks

```bash
npm run lint && npm run typecheck && npm test && npm run test:e2e
PLAIN_POSTGRES=1 SUPABASE_DB_URL=postgres://… npm run test:db   # permission tests on a throwaway Postgres
```

## Sign-ins

| Role | Person | Lands on |
| --- | --- | --- |
| Leadership & Ops | Aidan Murphy, Managing Director | `/home` |
| Employee | Cian Doyle, Producer | `/home` |
| Freelance | Tom Ashworth, Camera Operator | `/portal/crew` |
| Client | Aoife Brennan, Kilbrannagh Golf & Country Club | `/portal/client` |

Six more of the team (Sinéad, Darragh, Orla, Ruairí, Fiona and a second client, Conor at Ballyfane Links) exist in the records. All people, companies and data are fictional; sign-ins share the password in `DEMO_USER_PASSWORD` (default `rooster-demo`).

## Where things are

- `app/(hub)/…` staff sections, `app/portal/client` and `app/portal/crew` the portals, `app/login` sign-in, `app/api/cron` scheduled jobs
- `components/data` grid, kanban, calendar, Gantt, gallery and form views, record drawer · `components/shell` app shell, nav, ⌘K, Ask the Hub
- `lib/db` registry, permission rules, memory and Supabase stores, starting records · `lib/auth` roles and sessions · `lib/jobs` daily and backup jobs
- `agents/<name>` prompt, config and tools for each of the 13 agents · `integrations/<tool>` adapters, each with a mock (`integrations/google` reads your own Gmail and Calendar)
- `db/supabase` config, migrations and seed · `db/tests` RLS permission tests · `scripts/` schema generator and record loader
- `docs/` specs, `docs/build-plan.md` progress, `docs/decisions.md` decisions

## Deploy (Vercel)

The repo is connected to the Vercel project `rooster-hub` (region Dublin, from `vercel.json`). Every pull request gets its own preview link. `vercel.json` also schedules the daily job (05:00 UTC) and the Sunday backup (02:00 UTC).

Environment variables in Vercel → Settings → Environment Variables:

| Name | Value | Needed for |
| --- | --- | --- |
| `NEXT_PUBLIC_DEMO_MODE` | `true` | "Sign in as" and the person switcher |
| `DEMO_SESSION_SECRET` | any long random string | sign-in without Supabase |
| `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY` | from the Supabase project (EU) | keeping records in the database |
| `CRON_SECRET` | any long random string | scheduled jobs |
| `XAI_API_KEY` | from xAI | real AI drafts instead of the built-in ones |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | Google OAuth client, see [docs/setup-google.md](docs/setup-google.md) | your own Gmail and Calendar on Home |

After changing a variable, redeploy so the preview picks it up.
