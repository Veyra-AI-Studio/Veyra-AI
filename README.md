# Veyra AI

[Terminal 1.4 · Market data, backtests and Alpaca setup](TRADING.md)

[New in 1.3.0](CHANGELOG.md) · Desktop models, stock research and service monitoring

[Website](https://veyra-ai-studio.viridmap32.chatgpt.site/) · [Downloads](https://veyra-ai-studio.viridmap32.chatgpt.site/?page=download) · [Discord](https://discord.gg/d9pKS3YaQ) · [Support](mailto:lowtidecoder@proton.me) · [Terms](https://veyra-ai-studio.viridmap32.chatgpt.site/?page=terms) · [Privacy](https://veyra-ai-studio.viridmap32.chatgpt.site/?page=privacy)

Self-host a customizable AI chat assistant with browser-based inference, saved chats, prompts, profiles and optional Stripe subscriptions. No ChatGPT hosting account or API key is required for local chat.

## Model market

[Service status](https://veyra-ai-studio.viridmap32.chatgpt.site/?page=status) · [Cerberus Music partner](https://cerberusmusic.org/) · [Community support](https://discord.gg/d9pKS3YaQ)

- **Library** lets you preview a prompt and download compatible Q8 models into your browser. Model weights stay outside Git.
- **Discover** uses the Hugging Face catalog. **Hosted** lists OpenRouter models and features direct OpenAI options including GPT-6.3 Astra. Availability depends on your provider account and API billing.
- Open **Settings → Connect** to use a temporary, low-limit provider key. Requests go from your browser to the selected provider. Never share a key or put it in a public build.
- **Service status** uses official reports and catalog checks. The page refreshes every 90 seconds while visible. A successful check cannot guarantee that a particular account can generate replies.
- The self-hosted server exposes GET endpoints at `/api/models`, `/api/models?source=cloud`, `/api/status` and `/api/markets`. Discovery requires login and currency data requires a paid plan.

## Updating an installation

Visible browser tabs compare public/release.json against the installed build and GitHub main every 15 minutes. A newer GitHub version opens a review link. The browser never runs downloaded repository code. After a server upgrade, reload when prompted. Finish drafts and temporary chats first. Session-only keys must be reconnected.

Back up the data directory or Docker volume and keep the same origin, account identities and billing secrets. Review the changes, then run these commands from a clean checkout on main.

```sh
git pull --ff-only
docker compose up -d --build
```

Keep the named volume. Changing the site origin or clearing browser storage can make saved chats, downloads and preferences unavailable. The portable build supports local chat without the hosted API routes.

## Start with Docker Compose

Clone this repository, then run the following in its root.

```sh
docker compose up --build -d
```

Open **http://localhost:3000**. The service binds to localhost. Stop it with `docker compose down`. The named volume retains SQLite data. Back up the volume before upgrades. Removing the volume destroys account and billing records.

## Start with Node.js

Use Linux or macOS with Node.js 24, npm and tar.

```sh
git clone https://github.com/lowtidecoder/veyra-ai.git
cd veyra-ai
npm ci
npm run build
npm test
npm start
```

The build retrieves a checksum-verified Transformers.js archive from npm. Open http://localhost:3000 and choose on-device chat. If the browser has no built-in model, approve the initial download of Qwen2.5 0.5B Instruct from Hugging Face (roughly 550 MB). Browser cache space and memory affect availability. The compact model can make mistakes. Chats, attachments and bookmarks stay in that browser. Temporary chats are held in memory. Dictation may use the browser vendor's service.

## Access and branding

The landing page, source links and policies are public. Chat requires login. Without USERS_JSON the first run creates a random password for admin in data/admin-password. Read it privately using `cat data/admin-password` or `docker compose exec veyra cat /app/data/admin-password`. Never check this file into source control. Sign in, then set a Discord invite and public support address in Brand studio. Review the included policy templates in app/entry.tsx for your own installation before public use. To configure logins yourself, set USERS_JSON to a JSON object mapping usernames to unique random passwords of at least 16 characters. The reserved username admin controls Brand studio, pricing and previews. To generate a local administrator login in a fresh checkout, run this once before starting.

```sh
umask 077
node -e "console.log('USERS_JSON='+JSON.stringify({admin:require('node:crypto').randomBytes(24).toString('hex')}))" > .env.local
node --env-file=.env.local server.mjs
# For Docker use this instead of the node server command
# docker compose --env-file .env.local up --build -d
```

Read the generated password privately from .env.local. Keep this file and all API keys outside version control. Add more users to the JSON object as needed and restart. Never reassign usernames because they identify stored memberships and tools. Authentication uses browser HTTP Basic for protected routes. Close the browser session to clear credentials. There is no public registration or password recovery. Use a proper identity provider before opening paid self-registration.

For a public domain, put a TLS reverse proxy in front of localhost port 3000, set PUBLIC_URL to the exact HTTPS origin and preserve the Origin header. Apply login rate limits at the proxy. Never expose Basic credentials over plain HTTP. Run a single server per SQLite database. Store data/ on persistent storage. For a custom port set PORT and PUBLIC_URL together. GitHub Pages cannot run this backend.

## Optional integrations

- For signed-in cloud replies, provide OPENAI_API_KEY on the server and optionally OPENAI_MODEL. Cloud requests send conversation context and attachment text to the provider and may incur costs.
- Free includes local chat. Pro defaults to $9.99/month for 25 personal prompts, one profile and individual exports. Max defaults to $19.99/month for 100 prompts, ten profiles and bulk export. Personal tools sync to the account database. All plans use the same on-device model.
- Use a dedicated Stripe account or sandbox. Set STRIPE_ACCOUNT_ID, STRIPE_SECRET_KEY and STRIPE_WEBHOOK_SECRET in server secrets. Allow the restricted key to read the account, subscriptions and invoices, manage customers, prices, products, Checkout sessions and portal configurations and sessions. The server checks the live account before enabling purchases. Use separate databases and Stripe environments per deployment.
- Register the HTTPS endpoint /api/billing/webhook for checkout.session.completed, checkout.session.async_payment_succeeded, checkout.session.async_payment_failed, invoice.paid, invoice.payment_failed, invoice.payment_action_required, customer.subscription.created, customer.subscription.updated, customer.subscription.deleted, customer.subscription.paused and customer.subscription.resumed.
- Checkout creates the needed prices and customer portal configuration on demand. The portal enables invoice history, payment updates, immediate prorated plan switches and end-of-period cancellation. Automatic tax is off. Review tax settings and test the complete payment lifecycle in a sandbox before going live. Only the admin can run test checkout. The included tests simulate Stripe without network calls.
- This deployment starts with empty storage. No hosted accounts, subscriptions, database records or production secrets are bundled. Do not redirect an existing production webhook to this separate instance.

## Optional owner setup screen

On an HTTPS deployment with an admin account, you can enter a restricted live Stripe key from **Plans → Connect Stripe**. First configure STRIPE_ACCOUNT_ID and STRIPE_WEBHOOK_SECRET. Generate a separate BILLING_VAULT_KEY with `openssl rand -base64 32` and keep it in your server secrets. Leave STRIPE_SECRET_KEY unset for this option. Back up the encryption key separately from SQLite. Never commit credentials.

The server checks the account and read access before encrypting the key with AES-GCM. The stored key can be replaced under Manage plans. A server-provided STRIPE_SECRET_KEY takes priority. Validate write permissions and checkout in a separate sandbox before activating live payments. When billing is off, guests can try example captions locally without creating a subscription.

## Veyra Code

Choose Code on the welcome screen or Veyra Code in the sidebar. Pick Build, Debug, Explain, Refactor or Test and a language. Auto uses the language in your request. Paste code or attach a small source file. Enter inserts a line and Ctrl/Command + Enter sends the request. Select the X to return to regular chat without losing your draft.

Code mode uses the current AI engine. The compact model works best with small examples. Review and test generated code separately. Code blocks support copy and plain-text download. The composer checks for several common credential formats, but it can miss secrets. Remove sensitive data before pasting or uploading code.

[Veyra Echo](https://github.com/lowtidecoder/Veyra-Echo), our Discord chatbot, is available to self-host. Follow the [community](https://discord.gg/d9pKS3YaQ) for updates.


## Veyra Local download

[Download the free local edition](https://veyra-ai-studio.viridmap32.chatgpt.site/?page=download) for Windows, macOS or Linux. This is a prebuilt, browser-based ZIP requiring Node.js 24. Extract it and double-click Start Veyra.cmd on Windows or run `node start.mjs` in the extracted folder. No Veyra account is needed. Use a private browser profile since other users of that profile can access chats. The model downloads separately on first use. Cloud and subscription features are excluded.

To package a local edition from this repository on Linux or macOS, install the zip utility, run `npm ci`, `npm run build`, then `npm run package:local`. The result is dist/Veyra-Local.zip.

## Max projects

On the web, Max members can choose a chat’s menu and set its Project field. Select the project above Recent chats to filter and export its conversations together as Markdown. New chats created within that filter inherit the project. Choose Branch under an assistant reply to continue in a separate conversation without changing the original. Projects and branches are stored in the current browser, separate from synced prompts and profiles.

## Veyra Echo and GitHub Pages

[Discord bot setup](https://github.com/lowtidecoder/Veyra-Echo) · [Deploy Echo to Render](https://render.com/deploy?repo=https://github.com/lowtidecoder/Veyra-Echo)

For the free open-source downloads website select Settings → Pages → Deploy from a branch → main → /docs → Save. The static site links to the hosted Local ZIP. Keep subscriptions, authentication and secrets on the application server. Echo runs as a separate worker using [its own deployment configuration](https://github.com/lowtidecoder/Veyra-Echo/blob/main/render.yaml).

## Development

Run `npm ci` with Node.js 24, then `npm run check` to build and run all three test suites. Billing tests use simulated Stripe responses. No live keys are required.

| Path | Purpose |
| --- | --- |
| `app/client.tsx` | Web application entry point |
| `app/portable.tsx` | Local edition entry point |
| `api.ts`, `app/api/` | Server exports and request handlers |
| `server.mjs`, `runtime.mjs` | HTTP server and SQLite runtime |
| `drizzle/` | Database migrations |
| `public/`, `docs/` | Application assets and GitHub Pages site |
| `scripts/` | Checks and local packaging |

Run individual suites with `npm run test:code`, `npm run test:billing` or `npm run test:entry`. Build first for the entry test. Use Prettier 3 with the repository configuration. Keep generated bundles, local databases and credentials out of commits.

## License

See LICENSE for the project license. Third-party fonts and inference libraries retain their respective licenses in public/ and public/engine/. Downloaded model weights are governed by their own license.

Made with love by [LowTideCoder](https://guns.lol/lowtidecoder).

### Provider monitoring

The official repository checks public endpoints via GitHub Actions twice hourly and writes report.json on the veyra-health branch. The status page uses these timestamped results only when both direct checks fail. Reports expire after 90 minutes. Browser retries contact GitHub and providers directly without API keys. Forks do not run this workflow by default.
