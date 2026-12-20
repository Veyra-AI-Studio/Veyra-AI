# Unreleased

- Veyra Code Pro gains a **Document** task. Paste a snippet or attach a file and it writes reference documentation: purpose, parameters, return value, errors and a usage example. Like Review and Optimize it needs an active Pro or Max membership on hosted replies.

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
