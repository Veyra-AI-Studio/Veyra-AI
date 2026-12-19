<div align="center">

<img src="[path/to/logo-or-banner.png]" alt="Veyra AI" width="600" />

# Veyra AI

**Self-hosted AI chat with on-device inference, optional cloud integrations, and a built-in code assistant.**

[![Node.js](https://img.shields.io/badge/Node.js-24-339933?logo=node.js&logoColor=white)](https://nodejs.org/)
[![MIT License](https://img.shields.io/badge/License-[LICENSE]-blue.svg)](LICENSE)
[![Docker](https://img.shields.io/badge/Docker-Compose-2496ED?logo=docker&logoColor=white)](docker-compose.yml)
[![Build](https://img.shields.io/github/actions/workflow/status/lowtidecoder/Veyra-AI/[workflow].yml?label=build)](https://github.com/lowtidecoder/Veyra-AI/actions)

[Live Demo]([[live-url](https://veyra-ai-studio.viridmap32.chatgpt.site/)]) · [Discord]([discord-invite]) · [Docs]([docs-url]) · [Report a Bug](https://github.com/lowtidecoder/Veyra-AI/issues)

</div>

---

![Veyra AI screenshot or GIF]([path/to/screenshot.gif])

## ✨ Features

| Feature | Description |
|---|---|
| 💬 **On-device chat** | Browser-based inference — no API key required to start chatting. |
| 🧠 **Model Market** | Browse a curated **Library** (Q8 models), **Discover** models on Hugging Face, or use **Hosted** providers (OpenRouter, OpenAI). |
| 🖥️ **Desktop models** | Ollama integration with 5 local models ranging from 1.4 GB to 43 GB. |
| 🛠️ **Veyra Code** | Code assistant with **Build**, **Debug**, **Explain**, **Refactor**, and **Test** modes. |
| 📦 **Veyra Local** | Prebuilt downloads for Windows, macOS, and Linux — no account required. |
| 🗂️ **Projects & branching** | Organize chats into projects, branch conversations, and export as Markdown. |
| 📈 **Trading research** | Read-only trading terminal using Twelve Data or CSV input, with `/brief`, `/trend`, and `/risk` commands. |
| 📊 **Service Status** | Monitors 11 public endpoints, with reports generated twice hourly via GitHub Actions. |
| 🔌 **Optional integrations** | Bring your own OpenAI API key, or enable Stripe subscriptions (Free / Pro / Max plans). |

---

## 🚀 Quick Start

### Docker Compose (recommended)

```bash
git clone https://github.com/lowtidecoder/Veyra-AI.git
cd Veyra-AI
docker compose up --build -d
```

Then open **http://localhost:3000**.

### Node.js

> Requires **Node.js 24**.

```bash
git clone https://github.com/lowtidecoder/Veyra-AI.git
cd Veyra-AI
npm install
npm run dev
```

---

## 🔧 Configuration

Most features work out of the box. The following are **optional** and only needed if you want cloud models, billing, or trading data.

<details>
<summary><strong>Environment variables</strong></summary>

Create a `.env` file in the project root:

```env
# Optional: OpenAI-compatible hosted models
OPENAI_API_KEY=

# Optional: Stripe billing (Free / Pro / Max)
STRIPE_SECRET_KEY=
STRIPE_WEBHOOK_SECRET=

# Optional: Trading research data
TWELVE_DATA_API_KEY=

# Server
PORT=3000
```

See `[.env.example]` for the full list of supported variables.

</details>

<details>
<summary><strong>Authentication & secrets</strong></summary>

- Veyra stores user data locally in the data directory.
- If you enable account login, set a strong session secret in your environment.
- **Never expose Basic credentials or API keys over plain HTTP** — put the app behind a TLS-terminating reverse proxy (e.g. Caddy, Nginx, Traefik) when exposing it beyond `localhost`.

</details>

<details>
<summary><strong>API endpoints</strong></summary>

| Endpoint | Purpose |
|---|---|
| `GET /api/models` | List available models |
| `GET /api/status` | Service status of monitored endpoints |
| `GET /api/markets` | Model Market catalog |

More routes are defined in `[api.ts]` and `[server.mjs]`.

</details>

<details>
<summary><strong>Backups & upgrades</strong></summary>

Back up the data directory before upgrading:

```bash
# Adjust the path to match your deployment
tar -czf veyra-backup-$(date +%F).tar.gz ./data
```

</details>

---

## 🧭 How it works

Veyra runs as a single self-hosted service. Chat inference happens in the browser by default using on-device models; when you connect a hosted provider or OpenAI key, requests are routed through the server instead. The **Model Market** aggregates three sources — a local Q8 library, Hugging Face discovery, and hosted providers — behind a single UI.

For architecture details, see [`ARCHITECTURE.md`](ARCHITECTURE.md) *(or `docs/`)*.

---

## 🗺️ Roadmap

- [x] On-device browser inference
- [x] Model Market (Library / Discover / Hosted)
- [x] Veyra Code assistant modes
- [x] Prebuilt Veyra Local downloads
- [x] Service Status monitoring
- [x] Optional OpenAI + Stripe integrations
- [ ] `[next feature]`
- [ ] `[next feature]`

---

## 🤝 Contributing

Contributions are welcome!

1. Fork the repo
2. Create a branch: `git checkout -b feat/my-feature`
3. Commit your changes: `git commit -m "feat: add my feature"`
4. Push and open a Pull Request

Please read [`CONTRIBUTING.md`](CONTRIBUTING.md) before submitting large changes.

---

## 💬 Support

- **Discord**: [discord-invite]
- **Issues**: [github.com/lowtidecoder/Veyra-AI/issues](https://github.com/lowtidecoder/Veyra-AI/issues)
- **Docs**: [docs-url]

---

## 📄 License

Released under the `[LICENSE]` license. See [`LICENSE`](LICENSE) for details.
