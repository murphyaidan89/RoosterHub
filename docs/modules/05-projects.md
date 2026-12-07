# 05 Projects

Columns: Page · Feature · What it does · Who sees it · Integrations/agents · Phase · Source (v1 = original sitemap, New = added).

| Page | View / Feature | What it does | Who sees it | Integrations / Agents | Phase | Source |
| --- | --- | --- | --- | --- | --- | --- |
| New Project | Project templates | Templates: Hospitality, Sports Event, Golf Course, Other — each pre-loads phases, tasks, deliverables and checklists. | Leadership/Ops, Employee |  | MVP | v1 |
| New Project | Golf Course → package tier picker | Choosing the Golf Course template asks for a tier: Birdie, Eagle or Albatross. The tier sets deliverables, shoot days, crew, review rounds and budget (see Golf Packages tab). | Leadership/Ops, Employee |  | MVP | New |
| New Project | Sports Event & Hospitality tiers | Both templates get three package tiers like Golf Course, pre-loading deliverables, shoot days, crew and review rounds. Names and contents TBC. | Leadership/Ops, Employee |  | MVP | New |
| New Project | Golf club location | After picking the tier, enter the golf club (search by name or address). It's saved with map coordinates and becomes the default shoot location and the centre point for crew search. | Leadership/Ops, Employee | Google Maps / Places API | MVP | New |
| New Project | Tier upgrade / change | Move a project up a tier; extra deliverables and tasks are added and a change order is raised. | Leadership/Ops |  | v2 | New |
| New Project | Create from won estimate / brief | Pull client, budget and deliverables across automatically. | Leadership/Ops, Employee | Brief agent | v2 | New |
| Projects | All projects | Grid / Kanban by stage / Timeline across all projects; filter by client, producer, status. | Leadership/Ops, Employee |  | MVP | New |
| Project page | Overview | Status, client, producer, key dates, budget vs actual, health flag. | Leadership/Ops, Employee |  | MVP | New |
| Project page | Tasks & subtasks | Assignee, due date, status, priority, dependencies, comments, attachments. | Leadership/Ops, Employee |  | MVP | v1 |
| My Tasks | Agent reminders | Reminder agent pings the assignee before a task is due (e.g. 2 days, morning of) and when it goes overdue, with one-tap actions: Done / Snooze / Need more time / Blocked. | Leadership/Ops, Employee | Reminder agent; in-app, email, Slack or Google Chat | MVP | New |
| My Tasks | Agent status check-ins | Task accuracy agent spots tasks that look out of date and asks the owner to confirm: 'Rough cut uploaded to Frame.io — mark Rough Cut done?' The person confirms; the agent never changes status silently. | Leadership/Ops, Employee | Task accuracy agent, Frame.io, Gmail, Calendar | MVP | New |
| My Tasks | Monday login check-in: plan the week | First login on a Monday opens a check-in screen before Home: this week's tasks and due dates, anything overdue from last week, shoot days coming up. Confirm or change each in one tap. | Leadership/Ops, Employee | Task accuracy agent | MVP | New |
| My Tasks | Friday login check-in: wrap the week | First login on a Friday opens a check-in: update status on everything touched this week, tasks with no update in 7+ days, missing due dates, and the agent's suggested updates to confirm. | Leadership/Ops, Employee | Task accuracy agent | MVP | New |
| My Tasks | Check-in rules | Takes about 2 minutes; can be snoozed once (up to 2 hours), then stays pinned on Home until done. If someone hasn't logged in by 11am, the prompt is sent to them by message instead. Days off and leave are skipped. | Leadership/Ops, Employee | Reminder agent | MVP | New |
| My Tasks | Check-in completion | Leadership sees who has completed this week's Monday and Friday check-ins, and how many tasks were updated. | Leadership/Ops |  | MVP | New |
| My Tasks | Notification preferences | Choose channels, quiet hours and how often to be nudged; shoot days auto-mute non-urgent reminders. | Leadership/Ops, Employee |  | MVP | New |
| Project page | Task health | For producers and leadership: tasks overdue, unassigned, stale or blocked per project, with escalation if a nudge is ignored twice. | Leadership/Ops | Task accuracy agent | v2 | New |
| Project page | Phases | Pre-production / Production / Post-production / Delivery (add Delivery & wrap as a 4th phase). | Leadership/Ops, Employee |  | MVP | v1 |
| Project page | Timeline / Calendar / Gantt views |  | Leadership/Ops, Employee |  | MVP | v1 |
| Project page | Crew Search tab → set up search | Pre-filled from the project: crew roles from the package tier, shoot dates, golf club location. User sets the search radius (default 50 miles, slider 10–150) and can add or remove roles. | Leadership/Ops, Employee | Crew finder agent | MVP | New |
| Project page | Crew Search tab → run agent | Agent checks the crew database first (distance from the club, roles, availability on shoot dates), then searches public sources for anyone missing. Progress and status shown live. | Leadership/Ops, Employee | Crew finder agent, Google Maps | MVP | New |
| Project page | Crew Search tab → crew report | Returns a shortlist document per role (see Crew Report tab), saved to the project and openable as a Google Doc or PDF. | Leadership/Ops, Employee | Crew finder agent, Google Drive | MVP | New |
| Project page | Crew Search tab → act on results | From each row: add to crew database, pencil a hold, or draft an availability email (human sends). Past searches kept as a history. | Leadership/Ops, Employee | Gmail | MVP | New |
| Project page | Deck tab → short brief | Short form: objective, key messages, audience, must-haves, reference links, tone words. Client, golf club, tier, dates and deliverables are already known from the project. | Leadership/Ops, Employee, Client |  | MVP | New |
| Project page | Deck tab → AI first draft | Deck agent builds the full deck from the brief + project data (see Deck Builder tab): 2–3 concept routes, mood board, visual style, script outline, shot list, shoot-day plan. Every AI slide is marked 'AI draft'. | Leadership/Ops, Employee | Deck agent | MVP | New |
| Project page | Deck tab → team editing | Slide editor with an owner and status per section (AI draft → In progress → Client approved → Locked), comments and @mentions. Team takes over from the AI draft. | Leadership/Ops, Employee |  | MVP | New |
| Project page | Deck tab → live-linked sections | Shot list, schedule, crew, kit, call sheet, location and deliverables sections are live views of the hub's tables, so the deck never goes out of date. Editing in the deck updates the record and vice versa. | Leadership/Ops, Employee |  | MVP | New |
| Project page | Deck tab → share with client | Client view hides internal sections (budget, rates, internal notes). Client comments and approves per section in the portal. | Leadership/Ops, Employee, Client |  | MVP | New |
| Project page | Deck tab → shoot day mode | Phone-friendly view for crew on the day: running order, call sheet, shot list with tick-off, contacts, map. Works with poor signal at the course. | Leadership/Ops, Employee, Freelance |  | v2 | New |
| Project page | Deck tab → versions & export | Version history, lock approved versions, export to PDF / Google Slides / PowerPoint. | Leadership/Ops, Employee | Google Drive | v2 | New |
| Project page | Deck tab → AI refresh | Agent flags sections that are out of step (e.g. a new deliverable not in the shot list) and suggests updates; never overwrites team edits. | Leadership/Ops, Employee | Deck agent | v2 | New |
| Project page | Files | Links to the project folder in Drive/Dropbox and to Frame.io; no files stored in the hub. | Leadership/Ops, Employee | Google Drive / Dropbox | MVP | New |
| Project page | Budget tab | Estimate vs actuals by line; POs and expenses roll up here. | Leadership/Ops | Accounting | MVP | New |
| Project page | Folder and naming automation | Drive and Frame.io folders created from a template with house naming rules when the project is set up. | Leadership/Ops, Employee | Google Drive, Frame.io | MVP | New |
| Project page | Scope tracker | Contracted deliverables and review rounds vs actual; over-scope asks become change orders. | Leadership/Ops | Review feedback agent | v2 | New |
| Project page | Retro at wrap | 15-minute structured retro; learnings feed templates, estimates and the knowledge base. | Leadership/Ops, Employee |  | v2 | New |
| Project page | Wrap & close-out | Final invoice, archive footage, case study, client feedback survey. | Leadership/Ops, Employee |  | v2 | New |
