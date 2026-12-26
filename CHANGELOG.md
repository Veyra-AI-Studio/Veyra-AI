# Veyra AI 1.8.0-beta.4

Preview release candidate; production unchanged. The Windows Local binary remains unsigned.

## Security and packaging

- Update the Zod dependency to the patched 4.6.7 release.
- Include durable PostgreSQL storage modules in clean source archives and validate the archive before release.

- Exercise recovery of synthetic PostgreSQL records and document session invalidation/quota reconciliation. No live backup or recovery was performed.
- Harden release archives: read-only builds, pinned stable or numbered-beta tags, checksum verification and no replacement of published assets.

## Trading research

- Historical watchlist snapshot cards retain the last explicitly loaded series for each ticker during the current panel session.
- Risk & Journal workspace includes cash-funded paper sizing, two-sided costs, stop-gap stress, nine price shocks and an editable session scenario journal.
- Strategy comparison adds observed-bar volatility, unannualized return/volatility, worst bar, chronological half-window returns and higher-cost sensitivity.
- No real orders, live broker connectivity or automatic AI requests.

# Veyra AI 1.8.0-beta.3

Preview build. Production is unchanged.

- Conversation-first chat layout, compact workspace navigation, sidebar chat search and model shortcuts.
- Dedicated hosted Trading and Account workspaces. Trading is simulated/research only, with explicit review and one-time transfer of AI drafts. Account shows reported membership and actual personal request limits when enabled; no universal free-token balance or provider charges are assumed.
- Clear distinction between Cloud sign-in and account-free desktop Local, with responsive public pages and the supplied official transparent Veyra AI and Echo branding.
- Cross-provider custom function/MCP/OpenAPI metadata import and review; third-party plugins are not executed.
- Local includes the responsive conversation interface and updated branding, retains on-device/BYOK access, and does not require Cloud login. Windows beta executable remains unsigned; check its exact SHA-256 and signing status.

# Veyra AI 1.8.0-beta.2

Review candidate; production remains unchanged.

- Responsive gateway footer, corrected public links and an optional, dismissible Veyra Local download reminder.
- Real authenticated username in the hosted workspace, account settings and signed-in homepage. Local mode remains usable without an account; its optional Cloud link opens a distinct Render session without sending local data or secrets.
- Editable stock and ETF watchlist, paper strategy comparison and risk-aware AI research drafts. Imported broker data is local to the open portfolio panel; the virtual wallet is simulated only. Alpaca Paper snapshot export uses a fixed read-only paper API; other live connections are not enabled.
- Restored canonical organization release and health URLs; same-version stable releases can upgrade a beta. Versioned Local artifacts include SHA-256 checksums.
- Public account registration, live paid inference and external broker OAuth remain pending durable storage and live staging verification. No funds, real brokerage orders or account transfers are part of this release.

# Veyra AI 1.8.0-beta.1

Preview release: new invite-gated account pages, matching Studio homepage, all-provider visual selection and curated open-source project gallery with illustrative previews. Signed-in workspace links open coding, provider and plugin tools.

- **Coding API:** supported OpenAI coding models via Responses API with the user's own temporary API key on eligible accounts. No desktop/Codex session or executable coding agent is connected, and ChatGPT subscription access is separate. The current membership controls are unchanged.
- **Plugin registry:** review and locally save Veyra manifest, MCP tool-list or inline OpenAPI metadata. Explicit tool and permission review; no code, remote endpoint or plugin execution.
- **Registration:** invite-gated preview only. Do not open durable public registration before persistent database storage and recovery/security review.
- Provider and project illustrations are original visual representations, not official screenshots or popularity rankings.

Follow the existing deployment instructions; do not overwrite production data. No live paid inference was performed for this release.

# Veyra AI 1.7.0

Agent Mode beta is now part of the regular build, and the workspace, provider and trading views have been refreshed.

- **Agent Mode:** named agents with separate memory, permissions and history; scoped tool toggles with an audit view; run history and cancellation; optional editable memory; cited Wikipedia research; GitHub read tools that only touch an allowlisted repo; README patch preview, isolated README checks and a draft pull request created only after owner approval; scheduled README checks; optional daily AI tasks with consent and quotas; TXT and JSON report exports. Tool-capable models are required, and none of the external integrations switch on until their own credentials are set.
- **Workspace:** the Plans comparison is gone from normal navigation while existing subscriptions still open from Settings → Account → Manage billing. Service status now distinguishes reachable, degraded and unverified providers.
- **Provider studio:** connect OpenAI API models, Groq, OpenRouter and other supported providers. A ChatGPT subscription is not an OpenAI API key.
- **Discover:** models can be searched live in the Hugging Face catalogue and loaded through a local endpoint.
- **Trading research:** compare two historical paper strategies against a cost-matched buy-and-hold benchmark with configurable fees and slippage. No trades are placed.
- **Veyra Code Pro:** the new **Document** task writes reference documentation for a snippet or an attached file. Like Review and Optimize it needs an active paid membership on hosted replies.

Staging checks for the Agent Mode integrations are in [docs/agent-staging-checklist.md](docs/agent-staging-checklist.md). They need live provider and GitHub credentials and are not confirmed by this release. Back up the database before upgrading and keep the previous release to hand.

# Veyra AI 1.6.0

A new desktop download page pairs an illustrated landscape with a local search demo. Admins can review and approve pinned Render updates. The standalone download keeps installation under your control.

# Veyra AI 1.5.0

## Search inside your conversations

Open Search chats and narrow results to questions, replies or saved messages. A preview shows the first matching passage from each chat, with a result count as you type. Searches run on your device.

[Try the sample search](https://lowtidecoder.github.io/Veyra-AI/) · [Docker setup](https://github.com/lowtidecoder/Veyra-AI#run-with-docker)

This release includes the coding workspace, desktop model support and market research tools from the 1.4 codebase. Use the source archive or rebuild your existing Compose deployment with `docker compose up --build -d`. The separately hosted standalone download has its own update cycle.

# Veyra AI 1.3.0

- Open Models → Desktop to choose among five local models from 1.4 to 43 GB. Install Ollama first. Allow your trusted Veyra origin in Ollama if needed. The terminal command can download weights when browser downloads are blocked. Connecting still requires local API access. Check available memory and each model’s license.
- Open Trading for read-only research. Use a Twelve Data key or a simple CSV with Date (YYYY-MM-DD) and Close columns. Set the ticker yourself for CSV files. Pro uses up to 60 observations and Max uses 250. Review /brief, /trend or /risk before sending calculated figures to the selected model. Verify data independently.
- Service status checks 11 public endpoints. Unavailable checks retry from your browser, disclosing your IP to the provider. Reachability does not guarantee access to a particular model.
- Refreshed home, mobile announcements, reduced-motion controls and fewer intermediate local chat updates. No mobile binaries are included.

Run npm ci and npm run check on Node 24 before deploying. Keep existing persistent data and environment settings. Back up your database first.
