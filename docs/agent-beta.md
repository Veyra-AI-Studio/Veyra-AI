# Veyra AI 1.7.0 beta 12

Set VEYRA_DAILY_TASKS=true to offer recurring requests. Users explicitly approve a task before the first paid run. Limit two per account, every 24 hours. Each task uses the chosen agent’s permitted calculator and clock without memory or external writes.

npm run check passed. Chromium verified consent, scheduling, displayed results and deletion with a mock provider. No live recurring calls were enabled.

This source prerelease includes earlier agent betas. Back up the data volume first. On Node 24 run npm ci, npm run check and npm start. See README for setup and limitations.
