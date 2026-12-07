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
