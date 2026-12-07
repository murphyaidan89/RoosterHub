# 16 Admin

Columns: Page · Feature · What it does · Who sees it · Integrations/agents · Phase · Source (v1 = original sitemap, New = added).

| Page | View / Feature | What it does | Who sees it | Integrations / Agents | Phase | Source |
| --- | --- | --- | --- | --- | --- | --- |
| Integrations | Monday.com import & transition sync | One-off import of boards, items, owners and dates into Projects/Tasks, then optional two-way sync while the team moves over. | Leadership/Ops | Monday.com API / MCP | MVP | New |
| Integrations | Connected apps & services | Status, last sync, errors, reconnect. | Leadership/Ops | All | MVP | v1 |
| Agents | Agents running & status | Each agent: last run, next run, success/fail, outputs awaiting approval, pause switch. | Leadership/Ops | Grok agents | MVP | v1 |
| Agents | Agent approval queue & logs | Everything an agent wants to send or change, with approve/edit/reject; full log. | Leadership/Ops | Grok agents | MVP | New |
| Users & Permissions | Users, roles, invites | Invite staff/freelancers/clients; set role; deactivate. | Leadership/Ops |  | MVP | New |
| Users & Permissions | Freelancer access expiry | Freelancer logins close automatically after the last job wraps (e.g. 14 days later); reopened when rebooked. | Leadership/Ops |  | MVP | New |
| Users & Permissions | Two-factor sign-in | Required for staff; optional for clients. | Leadership/Ops | Google SSO | MVP | New |
| Users & Permissions | Quarterly access review | Reminder to Leadership to review who can see what; one-click remove. | Leadership/Ops |  | v2 | New |
| Agents | Autonomy levels | Each agent set to Read and inform / Draft for approval / Act within limits; outbound messages, money and rights always need approval. | Leadership/Ops |  | MVP | New |
| Agents | AI policy & disclosure | Where AI is used in client work, labelling of AI-generated assets and agent messages (EU AI Act Article 50), ownership of AI-assisted output. | Leadership/Ops |  | MVP | New |
| Integrations | Hub MCP server | Hub actions exposed as tools with the same permission checks, so any MCP-compatible assistant can work in the hub. | Leadership/Ops | MCP | v2 | New |
| Agents | Agent costs | Grok spend per agent per month, cost per run, monthly cap with alert at 80% and automatic pause at 100%; stops runaway loops. | Leadership/Ops | Grok API | MVP | New |
| System Health | Error alerts & uptime | Errors and failed syncs flagged automatically to the admin. | Leadership/Ops | Sentry (or similar), Vercel | MVP | New |
| System Health | Test copy of the hub | Every change goes to a test version (Vercel preview + test database) before going live. | Leadership/Ops | Vercel, GitHub | MVP | New |
| Usage | Adoption analytics | Which pages and features are used, by whom, and how often; shows where people still go back to Monday. | Leadership/Ops | Product analytics (e.g. PostHog) | v2 | New |
| Training | Training mode & hub champions | Guided tours and short how-to videos per module; a named champion per team; tracks who has completed training. | Leadership/Ops |  | MVP | New |
| Demo Mode | Sample data & reset | Loads the realistic fictional sample data (see Demo Setup tab) and resets it to a clean starting state in one click before each demo. | Leadership/Ops |  | MVP | New |
| Automations | Rule builder | When X happens → do Y (e.g. status = Approved → notify finance). | Leadership/Ops |  | v2 | New |
| Settings | Deck templates | Which sections each project template and tier includes (e.g. Golf Course adds course map and club rules; Birdie drops talent). | Leadership/Ops |  | v2 | New |
| Settings | Fields, templates, statuses | Edit project templates, status lists, custom fields without code. | Leadership/Ops |  | v2 | New |
| Backups & Archive | Backup dashboard | Last Sunday archive: status, size, row counts per table, link to the Drive folder. Red alert if a run fails or is missing. | Leadership/Ops | Google Drive | MVP | New |
| Backups & Archive | Run backup now | Manual backup before big changes (e.g. a migration or new release). | Leadership/Ops |  | MVP | New |
| Backups & Archive | Restore test log | Record of quarterly test restores into a test copy of the hub, with who did it and whether it worked. | Leadership/Ops |  | v2 | New |
| Settings | Data retention & GDPR | How long data and backups are kept; handling deletion and access requests. | Leadership/Ops |  | v2 | New |
