# Veyra AI 1.7.0 beta 8

Set VEYRA_GITHUB_CLIENT_ID for a dedicated OAuth app with device flow. Verify a public username in default Agent settings through the hosted GitHub MCP get_me tool. Tokens are discarded after lookup. This does not grant publishing access.

All 38 tests and integration checks passed. OAuth and hosted MCP were tested with mock services only. A live connection requires a compatible GitHub OAuth application and MCP access.

This source prerelease includes earlier agent betas. Back up the data volume first. On Node 24 run npm ci, npm run check and npm start. See README for setup and limitations.
