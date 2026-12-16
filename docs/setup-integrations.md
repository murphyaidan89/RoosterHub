# Connecting the hub's outside services

Everything here is also on **Settings → Integrations** in the hub, with a status for each service and the same steps.

**Golden rule:** keys and secrets go only into Vercel (rooster-hub project → Settings → Environment Variables). Never paste them into the hub, a chat, an email or a document. After adding or changing any of them, redeploy: Deployments → the top one → ⋯ → Redeploy.

| Service | What it does | Cost | Vercel settings |
|---|---|---|---|
| AI (xAI Grok) | All agent drafts, crew web search, call sheets, Ask the Hub, digest, decks | Pay as you go | `XAI_API_KEY` |
| Weather (Open-Meteo) | Shoot-day forecasts, weather checks, sunset and golden hour | Free | none (already live) |
| Place search and maps | Type-ahead search for venues, map previews, distances to crew | Free (OpenStreetMap via Photon; Google maps embed) | optional `GOOGLE_MAPS_API_KEY` |
| Frame.io | Review links when a cut is signed off; pull client comments | Your plan | `FRAMEIO_CLIENT_ID`, `FRAMEIO_CLIENT_SECRET`, then Connect |
| Xero | Milestone invoices created in Xero as drafts | Your plan | `XERO_CLIENT_ID`, `XERO_CLIENT_SECRET`, then Connect |
| Email (Resend) | Sends what you approve: call sheets, shoot moves, crew emails, estimates, reminders | Free to 3,000/month | `RESEND_API_KEY`, `EMAIL_FROM` |
| Slack or Google Chat | Team heads-up for new approvals and bad weather | Free | `SLACK_WEBHOOK_URL` or `GOOGLE_CHAT_WEBHOOK_URL` |
| Scheduled jobs | 06:00 weather checks, reminders, check-ins; Sunday backup | Free | `CRON_SECRET` |
| Google, Monday.com | See `setup-google.md` and `setup-monday.md` | | |

## AI (xAI Grok)
1. console.x.ai → sign in → Billing: add credits.
2. API Keys → Create API key → copy.
3. Vercel: add `XAI_API_KEY`. Redeploy.

## Frame.io
Frame.io signs in through Adobe.
1. developer.adobe.com/console → sign in with the Adobe ID you use for Frame.io.
2. Create new project → Add API → Frame.io API → User Authentication → OAuth Web App.
3. Default redirect URI: `https://rooster-hub.vercel.app/api/integrations/frameio/callback`. Redirect URI pattern: `https://rooster-hub\.vercel\.app/api/integrations/frameio/callback`.
4. Copy the Client ID and Client secret into Vercel as `FRAMEIO_CLIENT_ID` and `FRAMEIO_CLIENT_SECRET`. Redeploy.
5. Hub → Settings → Integrations → Frame.io → Connect.
6. On each deliverable, paste the Frame.io link to the cut (the address bar when the file is open) before signing it off. Reviews → Pull comments brings comments in.

## Xero
1. developer.xero.com/app/manage → New app → Web app.
2. Company URL `https://rooster-hub.vercel.app`; redirect URI `https://rooster-hub.vercel.app/api/integrations/xero/callback`.
3. Configuration → copy Client id; Generate a secret → copy.
4. Vercel: `XERO_CLIENT_ID`, `XERO_CLIENT_SECRET` (and `XERO_SALES_ACCOUNT_CODE` if your sales account isn't 200). Redeploy.
5. Hub → Settings → Integrations → Xero → Connect → choose the organisation.

## Email (Resend)
1. resend.com → sign up.
2. Domains → Add domain → mavericksocial.com. Whoever manages the domain adds the DNS records shown; wait for Verified.
3. API Keys → Create (Sending access) → copy.
4. Vercel: `RESEND_API_KEY`, `EMAIL_FROM` (e.g. `Maverick Social <studio@mavericksocial.com>`), optional `EMAIL_REPLY_TO`. Redeploy.

## Slack or Google Chat
- Slack: api.slack.com/apps → Create New App → From scratch → Incoming Webhooks → On → Add New Webhook → pick channel → copy URL → Vercel `SLACK_WEBHOOK_URL`.
- Google Chat: open the space → space name → Apps & integrations → Webhooks → Add → copy URL → Vercel `GOOGLE_CHAT_WEBHOOK_URL`.

## Scheduled jobs
Vercel: `CRON_SECRET` = any long random password. Redeploy.

## Good to know
- Frame.io and Xero stay connected in the browser you connected them from (like Google). Connect again from another computer if needed.
- Without a key, each feature keeps working on its built-in version, so nothing breaks while you set things up.
