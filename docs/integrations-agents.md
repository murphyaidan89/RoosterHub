# Integrations & Grok agents

Rule of thumb: agents read and draft freely; anything that emails a client or crew, or changes money, goes through Admin → Agent approval queue.

| Type | Name | Direction / Trigger | What it does | Phase | Notes & guardrails |
| --- | --- | --- | --- | --- | --- |
| Integration | Gmail | Two-way | Read threads, link to records, send approved drafts | MVP | Use Google Workspace OAuth; same login as SSO. |
| Integration | Google Calendar | Two-way | Meetings on Home; shoot days, holds and leave pushed to calendars | MVP |  |
| Integration | Frame.io | Two-way | Assets, versions, comments, approval status | MVP | Webhooks for new comments. |
| Integration | Accounting software (Xero for the demo) | Two-way | Clients, invoices, bills, payments, P&L by project | MVP | Demo runs on seeded mock data behind an accounting adapter, so Xero / QuickBooks / Sage can be swapped in later without touching the pages. |
| Integration | Google Drive / Dropbox | Link | Project folders auto-created from template; hub stores links only | MVP | Decided: no video or large files stored in the hub, links only. |
| Integration | E-sign (DocuSign / Dropbox Sign) | Out + status | Estimates, crew agreements, releases | v2 |  |
| Integration | Slack / Teams | Out | Notifications and approvals | v2 | Optional if the hub's own notifications are enough. |
| Integration | Google Maps / Places API | In | Find the golf club, store coordinates, calculate crew distance and drive time | MVP |  |
| Integration | Monday.com | Import, then two-way during transition | Bring existing boards and tasks into the hub | MVP | GraphQL API and MCP server available; Grok agents are supported. |
| Integration | Slack / Google Chat | Out | Where reminders and check-ins are sent, with reply buttons | MVP | Pick whichever the team already uses. |
| Integration | Google Drive Shared Drive (backups) | Out | Weekly archive folder | MVP | Company-owned Shared Drive, not a personal account, so it survives people leaving. |
| Integration | Second backup location (e.g. Backblaze B2 / AWS S3 / Cloudflare R2) | Out | Copy of each archive that can't be edited or deleted for a set period | v2 | Protects against Drive deletion, account lockout or ransomware. |
| Integration | Weather API (e.g. Met Éireann / Open-Meteo) | In | Forecasts on the calendar, call sheets and 72h checks; typical weather for dates beyond forecast range | MVP | Forecasts are only reliable ~10–14 days out; label anything further as typical weather, not a forecast. |
| Integration | Sentry (or similar) | In | Error alerts | MVP |  |
| Integration | PostHog (or similar) | In | Usage analytics | v2 | Keep it EU-hosted for GDPR. |
| Integration | C2PA content credentials tooling | Out | Attach a record of how AI-assisted files were made | v2 |  |
| Integration | Stripe | In | Client card payments from portal | v3 | Only if clients ask to pay by card. |
| Integration | Social platform APIs | In | Post-delivery performance for client reports | v3 |  |
| Agent | Daily Digest agent | Scheduled 7am | Top 3 priorities, next meetings, messages needing reply | MVP | Read-only — safe to run unattended. |
| Agent | Email triage & draft agent | New email | Summarise, link to client/project, draft reply | MVP | Never sends without a human click. |
| Agent | Brief-to-project agent | Brief received | Parses brief → proposes project, deliverables matrix and tasks from template | v2 | Human confirms. |
| Agent | Deck agent | Short brief submitted; on request for refresh | Writes the first draft deck from brief + project + tier template; later flags stale sections and suggests updates | MVP | Drafts only: marked 'AI draft' until a team member edits; never edits Locked or Client approved sections. Reference images linked with source, for internal mood-boarding. |
| Agent | Reminder agent | Scheduled (hourly) + due dates | Pings assignees before and after due dates with one-tap actions; escalates to the producer after two ignored nudges | MVP | Respects quiet hours and shoot days. Batches reminders into one message rather than many. |
| Agent | Task accuracy agent | Signals from Frame.io, Gmail, Calendar, Drive + weekly | Suggests status updates from evidence (version uploaded, client approval email, shoot day passed) and flags stale tasks | MVP | Suggests, never changes on its own: the owner confirms each update. |
| Agent | Weather agent | 72h and 24h before each outdoor shoot | Checks forecast against the shoot's limits; recommends go / watch / move to backup | MVP | Recommends only; the producer decides. |
| Agent | Growth agent | Monthly + seasonal | Rebooking prompts and tier upgrade suggestions with drafted emails | v2 | Drafts only; account owner sends. |
| Agent | Tagging agent | New footage uploaded | Tags clips for the footage library | v2 | Never changes usage rights; those are set by a person. |
| Agent | Copy and captions agent | Cut approved | Platform captions, hashtags, on-screen text, translated subtitles | v2 | Approved with the cut. |
| Agent | Compliance check agent | Before delivery | Flags issues against advertising codes, alcohol rules and platform ad policies | v2 | Flags only; a person signs off. |
| Agent | Pitch builder agent | On request | Drafts credentials decks and tender responses | v2 | Only uses case studies the client approved. |
| Agent | Client portal assistant | Client asks a question | Answers from that client's own project data | v2 | Can't see other clients, costs or internal notes; labelled as AI. |
| Agent | Voice notes agent | Voice note recorded | Turns spoken notes into tasks, notes or call sheet changes | v2 | Call sheet changes go to the producer to approve. |
| Agent | Estimate agent | On request | Drafts estimate from brief + rate card + similar past projects, using quoted-vs-actual history to correct lines that usually run over | v2 | Human edits and sends. |
| Agent | Call sheet agent | Shoot day ready | Builds call sheet, emails crew, chases confirmations | MVP | Approve first send. |
| Agent | Crew finder agent | Run from project Crew Search tab or standalone | Searches crew DB by distance from the golf club, then public web sources for missing roles; writes the crew report document | MVP | Contacting crew stays human. Only collect business contact details people have published for work; store the source link (GDPR). |
| Agent | Review feedback agent | New Frame.io comments | Groups comments into editor tasks; flags out-of-scope asks | MVP |  |
| Agent | Deliverables QC agent | Final version uploaded | Checks specs vs matrix (ratio, duration, captions present) | v3 |  |
| Agent | Invoice chaser agent | Invoice overdue | Drafts polite reminders on a schedule | v2 | Approval queue at first; client relationships are at stake. |
| Agent | Forecast agent | Weekly | Cash and revenue forecast commentary for leadership | v2 |  |
