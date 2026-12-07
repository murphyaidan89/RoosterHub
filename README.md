# Rooster Production Hub

Creative operations and production hub for Rooster: sell, plan, shoot, deliver and get paid in one place, with AI agents drafting the admin and people deciding. See `CLAUDE.md` for the rules and `docs/` for the specs.

## Run it

```bash
npm install
npm run dev            # http://localhost:3000
```

That's enough for the demo: with no keys at all, sign in as any of the four demo roles from the sign-in page.

### With the local database (row-level security on)

Needs Docker and the Supabase CLI (installed as a dev dependency).

```bash
npm run db:start       # prints the local URL and anon key
cp .env.example .env.local
# paste NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY into .env.local
npm run db:reset       # migrations + demo users
npm run test:db        # permission tests against the local database
npm run dev
```

## Checks

```bash
npm run lint && npm run typecheck && npm test && npm run test:e2e
```

## Demo logins

| Role | Person | Lands on |
| --- | --- | --- |
| Leadership & Ops | Niamh Gallagher, Managing Director | `/home` |
| Employee | Cian Doyle, Producer | `/home` |
| Freelance | Tom Ashworth, Camera Operator | `/portal/crew` |
| Client | Aoife Brennan, Kilbrannagh Golf & Country Club | `/portal/client` |

All people, companies and data are fictional. Seeded users share the password `rooster-demo`.

## Where things are

- `app/(hub)/…` staff sections, `app/portal/client` and `app/portal/crew` the portals, `app/login` sign-in
- `components/shell` app shell, nav, ⌘K, role switcher · `components/coming-soon` pages generated from `docs/modules`
- `lib/auth` roles, demo users, sessions · `lib/nav/sections.ts` every section, who sees it and when it's built
- `integrations/google` Gmail and Calendar adapter (live, read-only) and its mock
- `db/supabase` config, migrations and seed · `db/tests` RLS permission tests
- `docs/` specs, `docs/build-plan.md` progress, `docs/decisions.md` decisions

## Deploy (Vercel)

The repo is connected to the Vercel project `rooster-hub` (region Dublin, from `vercel.json`). Every pull request gets its own preview link.

Environment variables in Vercel → Settings → Environment Variables:

| Name | Value | Needed from |
| --- | --- | --- |
| `NEXT_PUBLIC_DEMO_MODE` | `true` | M0 |
| `DEMO_SESSION_SECRET` | any long random string | M0 |
| `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` | from the Supabase project (EU) | M1 |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | Google OAuth client, see [docs/setup-google.md](docs/setup-google.md) | Optional: real Gmail and Calendar on Home |

After changing a variable, redeploy so the preview picks it up.
