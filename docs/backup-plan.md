# Backup & archive plan

Three layers: always-on backups for quick undo, a weekly Sunday archive you own in Google Drive, and checks to prove it works.

| Layer | Item | How it works | How often | Why |
| --- | --- | --- | --- | --- |
| 1. Always on | Database point-in-time recovery | Your database host keeps continuous backups so you can roll back to any minute in the last 7+ days (Supabase, Neon and similar offer this). | Continuous | Fixes 'someone deleted a project yesterday'. |
| 1. Always on | Code in GitHub | Every version of the hub's code is already saved; Vercel can redeploy any past version. | Every change | Fixes 'a release broke the site'. |
| 1. Always on | Video & large files | Stay in Frame.io and Drive/Dropbox (links only). Final masters copied to a long-term archive folder at project wrap, because Frame.io projects can be deleted or expire. | At project wrap | Footage isn't lost if a Frame.io project is removed. |
| 2. Weekly archive | When | Every Sunday at 02:00 (Irish time), when nobody is working. Runs as a scheduled job (Vercel Cron or GitHub Actions), not an AI agent, so it's predictable. | Weekly |  |
| 2. Weekly archive | What's in it | • Full database dump (.sql) to rebuild the hub exactly • Every table as CSV (opens in Excel/Sheets with no software needed) • Every project deck as PDF • Comments, activity log, agent logs • List of all file links and Frame.io / Monday / accounting IDs • README explaining every table and field | Weekly | CSV + README is what protects you if the software changes: anyone can read it. |
| 2. Weekly archive | What's NOT in it | Passwords, API keys and login tokens (kept in Vercel's secret settings instead). Video files (too large; they live in Frame.io/Drive). |  | Stops a backup leak exposing logins. |
| 2. Weekly archive | Where it goes | Google Shared Drive → 'Rooster Hub Archive' → '2026-12-06' style dated folders. One encrypted .zip per week. | Weekly | Only Leadership/Ops can access the folder. |
| 2. Weekly archive | Second copy | Same zip copied to a separate storage account that locks files so they can't be deleted for 90 days. | Weekly | The '3-2-1' rule: 3 copies, 2 places, 1 off-site. |
| 3. Retention | How long to keep | Last 8 weekly archives · last 12 monthly (first Sunday of each month) · one per year forever. |  | Keeps storage small while covering long timelines. |
| 4. Checks | Automatic checks | After each run: file opens, row counts match the live database, checksum saved. Leadership gets a message if it fails or doesn't run. | Weekly | A backup nobody checks is a backup you don't have. |
| 4. Checks | Restore test | Once a quarter, rebuild a test copy of the hub from the latest archive and confirm it works. | Quarterly | Proves you could actually recover. |
| 5. GDPR | Personal data in backups | Backups contain crew and client details, so they're encrypted, access-limited, and expire on the retention schedule. Note this in the privacy policy. |  | Ireland/EU requirement. |
