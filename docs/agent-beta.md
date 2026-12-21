# Veyra AI 1.7.0 beta 4

Open **Agent settings and history → Scheduled README checks**, choose an allowed public repository and schedule hourly or daily checks. Refresh results to see the initial baseline and later changes. You can pause, resume or remove any schedule.

The scheduler uses the public README reader without credentials or model calls. Keep the Node server running and preserve its SQLite volume. Each account can schedule three repositories. Each schedule retains 20 outcomes and retries failed reads twice. No notifications or automatic writes.

This source prerelease includes report downloads, editable memory and earlier GitHub tools. Back up your data volume before upgrading. On Node 24, run `npm ci`, `npm run check` and `npm start`. Set `VEYRA_GITHUB_READ_REPOS` to the public repositories you want available. See README for limits.
