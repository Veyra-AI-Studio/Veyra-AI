# Architecture

This document describes how Veyra AI is put together. It's aimed at contributors and self-hosters who want to understand the moving parts.

---

## 🗺️ High-level overview

```
┌──────────────────────────────────────────────────────────────┐
│                        Browser (client)                       │
│                                                               │
│  ┌───────────┐  ┌───────────────┐  ┌──────────────────────┐  │
│  │  Chat UI  │  │  On-device    │  │  Projects / branching │  │
│  │  (app/)   │  │  inference    │  │  + Markdown export    │  │
│  └─────┬─────┘  └───────┬───────┘  └──────────┬───────────┘  │
│        │                │                      │              │
└────────┼────────────────┼──────────────────────┼──────────────┘
         │                │                      │
         │  HTTPS         │  (local, no network) │
         ▼                ▼                      ▼
┌──────────────────────────────────────────────────────────────┐
│                     Veyra server (Node.js)                    │
│                                                               │
│  ┌────────────┐ ┌────────────┐ ┌───────────┐ ┌────────────┐ │
│  │  API       │ │  Model     │ │  Billing  │ │  Status    │ │
│  │  routes    │ │  Market    │ │  (Stripe) │ │  monitor   │ │
│  └─────┬──────┘ └─────┬──────┘ └─────┬─────┘ └─────┬──────┘ │
│        │              │              │             │         │
└────────┼──────────────┼──────────────┼─────────────┼─────────┘
         │              │              │             │
         ▼              ▼              ▼             ▼
   ┌──────────┐  ┌─────────────┐ ┌─────────┐  ┌──────────────┐
   │ SQLite / │  │ HuggingFace │ │ Stripe  │  │ 11 public    │
   │ local    │  │ OpenRouter  │ │  API    │  │ endpoints    │
   │ storage  │  │ OpenAI      │ └─────────┘  └──────────────┘
   └──────────┘  │ Ollama      │
                 └─────────────┘
```

---

## 🧩 Components

### Browser client (`app/`)

- **Chat UI** — welcome screen, sidebar, composer, settings, message rendering.
- **On-device inference** — loads and runs models in the browser so chat works with **no API key**.
- **Projects & branching** — organizes conversations, supports branches, exports Markdown.
- **Veyra Code** — Build, Debug, Explain, Refactor, Test modes layered over the chat interface.

### Server (`server.mjs`, `api.ts`)

- Serves the app and exposes JSON API routes.
- Proxies requests to configured external providers when the user opts in.
- Handles auth/sessions, billing webhooks, and status monitoring.
- Never required for on-device chat — the app degrades gracefully without it.

### Model Market

A single UI over three sources:

| Source | Backing | Notes |
|---|---|---|
| **Library** | Local/bundled Q8 models | Downloads on demand |
| **Discover** | Hugging Face catalog | Search + fetch |
| **Hosted** | OpenRouter, OpenAI | Requires a configured key |

### Veyra Local

Prebuilt artifacts for Windows, macOS, and Linux produced by `npm run package:local`. Runs without an account and without a hosted backend.

### Veyra Code

Prompt templates plus a mode selector. Each mode changes the system prompt and the expected output shape (e.g. Debug emphasizes root-cause analysis; Test emits runnable test cases). Modes are intentionally thin — they should reuse the same inference path as chat.

Modes are `Build`, `Debug`, `Explain`, `Refactor` and `Test` on the free tier, plus `Review`, `Optimize` and `Document` for Code Pro. `Document` writes reference documentation for a pasted snippet or attached file: purpose, parameters, return value, errors and a usage example. Its prompt lives in `tasks` in `app/shared.ts`, and the cloud route's `focus.task` enum must list every mode.

### Trading research

Read-only research terminal. Input comes from Twelve Data or a CSV upload. Commands:

- `/brief` — summarize a position or symbol
- `/trend` — describe recent price direction
- `/risk` — surface volatility and downside considerations

No order execution and no write access to any exchange.

### Service Status

Monitors **11 public endpoints**. Checks run **twice hourly via GitHub Actions**, which publish a report consumed by the Status view.

---

## 🔄 Request flows

### On-device chat (default)

1. User sends a message in the browser.
2. The client loads/uses a local model and generates the reply.
3. The conversation is saved locally and optionally to server storage.
4. **No model traffic leaves the device.**

### Hosted chat (opt-in)

1. User sends a message.
2. The client calls the Veyra server.
3. The server forwards to OpenRouter / OpenAI using the user's configured key.
4. The response streams back to the client and is persisted.

### Model Market browse

1. Client calls `GET /api/markets`.
2. Server aggregates Library, Discover, and Hosted metadata.
3. Client renders the unified catalog and triggers downloads/provisioning on selection.

### Status check

1. GitHub Actions runs on a twice-hourly schedule.
2. It probes 11 endpoints and writes the report.
3. The Status view reads the latest report.

---

## 💾 Storage

- Local runtime data lives in the data directory (`data/` by default, git-ignored).
- Conversations, projects, and branches are stored locally; SQLite `[confirm engine]` backs the server-side store.
- Backups: archive the data directory before upgrading.

> **Warning:** never expose the data directory or credentials over plain HTTP.

---

## 🔐 Security model

- **Local-first**: default paths keep conversations on the device.
- **Opt-in secrets**: API keys (OpenAI, Stripe, Twelve Data) are only used when set.
- **TLS in production**: put Veyra behind a TLS-terminating reverse proxy (Caddy, Nginx, Traefik) before exposing it beyond `localhost`.
- **Stripe webhooks** must be verified with `STRIPE_WEBHOOK_SECRET`.
- **Least privilege**: Trading research is read-only by design.

---

## 🧱 Extensibility

### Adding a model provider

1. Implement the provider adapter used by Hosted models.
2. Read credentials from an env var; keep it optional.
3. Expose the provider in the Model Market's Hosted source.
4. Document the env var in `.env.example` and `README.md`.

### Adding a Market source

1. Implement the source interface (list + metadata).
2. Register it in the Market aggregator used by `GET /api/markets`.
3. Add it to the feature table in `README.md`.

### Adding a Veyra Code mode

1. Add the mode to the Code mode selector.
2. Define its system prompt and any output formatting.
3. Add a test covering the prompt/output contract.

---

## ⚙️ Background jobs

| Job | Trigger | Output |
|---|---|---|
| Service Status | GitHub Actions, twice hourly | Status report for 11 endpoints |
| Billing sync | Stripe webhooks | Subscription state |
| Local packaging | `npm run package:local` | Veyra Local ZIPs |

---

## 🔗 Related docs

- [README.md](README.md) — overview and quick start
- [CONTRIBUTING.md](CONTRIBUTING.md) — dev setup and PR process
- [`.env.example`](.env.example) — configuration reference
