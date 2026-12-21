# Veyra AI 1.7.0 beta 17

Includes the workspace refresh and a Windows fix for cleaning up the temporary daily-task test database.

- **Workspace:** The Plans menu and upgrade prompts are gone from normal navigation. Existing subscribers still have Settings → Account → Manage billing. Account entitlements and subscriptions were not modified.
- **Provider studio:** Connect OpenAI API models, Groq, OpenRouter, and other supported providers. Preview available models using a session-only key. A ChatGPT subscription is not an OpenAI API key.
- **Status:** The redesigned dashboard and signed-in indicator distinguish reachable, degraded, and unverified services, and show when and where a check came from.
- **Trading research:** Compare two historical paper strategies against a cost-matched buy-and-hold benchmark with configurable fees and slippage. No trades are placed. Local analysis remains available without gated Rates access.
- **Agent Mode:** Carries the prior beta features forward, adds cross-platform PR checks, and gates paid README proposal quota behind source validation. See the [acceptance checklist](https://github.com/lowtidecoder/Veyra-AI/blob/v1.7.0-beta.17/docs/agent-acceptance.md) for what is unverified or still missing.

Download the archive and checksum on this page. Extract to a fresh folder, install dependencies with Node 24, then run `npm ci`, `npm run build` and `npm start`. Use a separate staging data volume before enabling optional credentials. This is a self-hosted prerelease, not a deployment of the public hosted app.
