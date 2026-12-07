# Data model — the tables behind the pages

Airtable-style: each table can be shown as Grid / Kanban / Calendar / Gantt / Gallery / Form. Build these in your database (e.g. Postgres via Supabase/Neon on Vercel) before the pages.

| Area | Table | Key fields | Links to | Notes |
| --- | --- | --- | --- | --- |
| Core | Users | Name, email, role (Leadership/Ops, Employee, Freelance, Client), team, day rate/cost rate, active | Time entries, Tasks, Leave | Drives permissions everywhere. |
| Core | Clients | Company, brands, billing address, payment terms, accounting ID, owner | Contacts, Leads, Projects, Invoices | Accounting ID keeps it synced. |
| Core | Contacts | Name, company, title, email, phone, type (client/venue/supplier/agency) | Clients, Projects | Auto-created from Gmail threads. |
| Sales | Leads | Client, stage, value, probability, source, expected start, owner | Clients, Estimates, Projects | Weighted value = value × probability. |
| Sales | Estimates | Lead/project, version, line items, subtotal, markup, total, status | Rate card, Projects | Approved estimate becomes the project budget. |
| Sales | Rate Card | Item, category (crew/kit/post/licence), unit, cost, sell price | Estimates, Budget lines |  |
| Sales | Packages | Template (Golf Course), tier (Birdie/Eagle/Albatross), included deliverables, shoot days, crew, review rounds, price | Projects, Estimates, Rate card | Price visible to Leadership/Ops only. |
| Projects | Projects | Name, client, template type, package tier, producer, phase, status, start/end, budget, health | Nearly everything | The hub's central record. |
| Projects | Tasks | Title, project, phase, assignee, due, status, priority, parent task, depends on, last updated, last confirmed by owner, Monday item ID | Projects, Users | Subtasks = tasks with a parent. |
| Production | Decks | Project, version, status, share link, client-approved date, locked by | Projects, Deck Sections | One live deck per project; versions are snapshots. |
| Production | Deck Sections | Deck, section type, order, content, linked table/record, owner, status (AI draft/In progress/Client approved/Locked), client-visible, crew-visible | Decks, Users, any linked table | Live-linked sections render from the linked table. |
| Production | References | Deck, image/video link, source URL, tags, note, picked by | Deck Sections | Store links and source, not copies of others' work. |
| Production | Offload Logs | Shoot day, card, camera, drives copied to, checksum verified, by, at, card cleared | Shoot Days, Users | Card can't be marked cleared until two verified copies exist. |
| Production | Incidents | Shoot day, type, description, photos, people involved, follow-up, closed | Shoot Days |  |
| Production | Travel Bookings | Shoot day, person, type (flight/hotel/mileage/per diem), cost, status | Shoot Days, Crew, Projects |  |
| Production | Shoot Days | Project, date, backup date, location, call time, wrap time, weather limits (rain, wind), status | Projects, Crew bookings, Kit bookings, Call sheets |  |
| Production | Locations | Name, type (golf club, venue…), address, latitude/longitude, contact, permit needed, photos, notes | Shoot Days |  |
| Production | Call Sheets | Shoot day, version, sent at, recipients, confirmations | Shoot Days, Crew | Generated, not hand-built. |
| Production | Equipment | Item, owned/rented, serial, value, status | Kit bookings, Shoot Days |  |
| Crew | Crew (Freelancers) | Name, roles, base town, latitude/longitude, travel radius, access expires, day rate (Leadership only), kit, showreel, rating, docs status, GDPR consent/source | Crew bookings, Availability, Freelancer invoices | Linked to a User once they log in. |
| Crew | Crew Searches | Project, centre location, radius, roles, dates, run by, run at, status, report link | Projects, Locations, Agent Runs | One record per agent run, so searches can be re-run or compared. |
| Crew | Crew Search Results | Search, name, role, base town, distance, in database (Y/N), availability, contact, portfolio, source URL, action taken | Crew Searches, Crew | Results can be promoted into the Crew table. |
| Crew | Crew Bookings | Crew, project, shoot day(s), rate, status (pencil/confirmed/released) | Crew, Shoot Days, POs | Hold expiry date field. |
| Post | Deliverables | Project, title, platform, aspect ratio, duration, version, due, status, QC passed | Review rounds, Shots |  |
| Post | Review Rounds | Deliverable, round #, Frame.io link, status, comment count, approved by | Deliverables, Tasks | Frame.io IDs stored for sync. |
| Post | Social Copy | Deliverable, platform, caption, hashtags, on-screen text, language, approved | Deliverables |  |
| Post | Content Credentials | Deliverable/file, AI tools used, credential attached, label shown | Deliverables | Supports AI Act labelling. |
| Finance | Usage Buyouts | Client, deliverable, media (paid/organic), territory, start, expiry, renewal fee, status | Clients, Deliverables | Renewal prompts. |
| Finance | Contracts | Party (client/crew/supplier), type (MSA/SOW/freelancer), signed, renewal date, file link | Clients, Crew |  |
| Sales | Pitches | Prospect, type (credentials/tender), due, status, deck link | Leads, Case Studies |  |
| Post | Licences | Asset, source, licence type, territories, start/expiry | Deliverables, Projects | Expiry alerts. |
| Finance | Invoices (AR) | Client, project, number, amount, issued, due, status, accounting ID | Clients, Projects | Accounting software is the source of truth. |
| Finance | Freelancer Invoices (AP) | Crew, booking, amount, status, approved by, paid date | Crew bookings, Projects |  |
| Finance | Purchase Orders | Supplier, project, budget line, amount, status | Projects, Suppliers |  |
| Finance | Expenses | Person, project, category, amount, receipt, status | Projects, Users |  |
| People | Time Entries | User, project, task, date, hours, billable | Users, Projects | Feeds profitability. |
| People | Leave | User, type, start, end, status, approver | Users | Feeds resourcing. |
| System | Nudges | Task or check-in, user, type (reminder/check-in/escalation/Monday check-in/Friday check-in), tasks reviewed, tasks changed, channel, sent at, response, responded at | Tasks, Users, Agent Runs | Shows whether reminders are working and who ignores them. |
| Production | Weather Checks | Shoot day, checked at, forecast summary, limits breached, recommendation, action taken | Shoot Days |  |
| Post | Footage Clips | Project, Frame.io/Drive link, tags, shot type, time of day, owner, usage rights, expiry, reusable (Y/N) | Projects, Licences | Links only. |
| Sales | Case Studies | Project, summary, stills, results, client approval status, published URL | Projects, Clients |  |
| System | Agent Runs | Agent, trigger, started, finished, status, output, needs approval, approved by, tokens used, cost | Any record | Powers Admin → Agents. |
| System | Backups | Run date, type (weekly/manual), status, file size, row counts per table, checksum, Drive link, second-copy link, verified | — | Powers the backup dashboard and failure alerts. |
| System | Activity Log | Record, field, old value, new value, by (user/agent), when | Any record | Audit trail. |
