# Contributing to Veyra AI

Thanks for your interest in improving Veyra! This guide covers how to set up a dev environment, the conventions we follow, and how to get a change merged.

By participating, you agree to follow our [Code of Conduct](CODE_OF_CONDUCT.md).

---

## 🧑‍💻 Development setup

### Requirements

- **Node.js 24** (see `.nvmrc` if present)
- **Docker** (optional, for container testing)
- **Ollama** (optional, only if working on desktop model features)

### Local setup

```bash
git clone https://github.com/Veyra-AI-Studio/Veyra-AI.git
cd Veyra-AI
npm install
cp .env.example .env   # fill in only what you need
npm run dev
```

The app should now be available at **http://localhost:3000**.

### Docker

```bash
docker compose up --build
```

---

## 📁 Project structure

```
Veyra-AI/
├── app/               # Frontend UI (chat, welcome screen, sidebar, settings)
├── [api.ts]           # API route definitions
├── [server.mjs]       # Server entrypoint
├── docs/              # Extended documentation
├── data/              # Local runtime data (git-ignored)
├── .env.example       # Environment variable template
└── docker-compose.yml
```

> If your actual layout differs, update this tree so new contributors can find things quickly.

---

## 🧭 Where to start

| Area | Files | Notes |
|---|---|---|
| Chat UI | `app/` | Welcome screen, composer, message rendering |
| Inference | `[client inference module]` | Browser-side model loading |
| Model Market | `[market module]` | Library / Discover / Hosted sources |
| Veyra Code | `[code module]` | Build / Debug / Explain / Refactor / Test modes |
| Server & API | `server.mjs`, `api.ts` | Routes, auth, proxying to providers |
| Billing | `[billing module]` | Stripe plans and webhooks |
| Status monitor | `[status module]` | Endpoint checks + GitHub Actions report |

Look for issues tagged [`good first issue`](https://github.com/Veyra-AI-Studio/Veyra-AI/labels/good%20first%20issue) or [`help wanted`](https://github.com/Veyra-AI-Studio/Veyra-AI/labels/help%20wanted).

---

## 🌿 Branching & commits

- Branch from `main`: `git checkout -b feat/short-description`
- Use [Conventional Commits](https://www.conventionalcommits.org/):

| Prefix | Use for |
|---|---|
| `feat:` | New feature |
| `fix:` | Bug fix |
| `docs:` | Documentation only |
| `refactor:` | Code change that isn't a fix or feature |
| `test:` | Adding or fixing tests |
| `chore:` | Build, deps, tooling |

Example: `feat: add CSV upload to trading research`

---

## ✅ Before you open a PR

- [ ] `npm run lint` passes
- [ ] `npm run test` passes (or note which tests are affected)
- [ ] Changes are covered by tests where practical
- [ ] `README.md` or `docs/` updated if behavior changed
- [ ] No secrets, API keys, or `.env` files committed
- [ ] PR description explains **what** changed and **why**

---

## 🔀 Pull request process

1. Open the PR against `main` using the template.
2. Link related issues (`Closes #123`).
3. Keep PRs focused — one logical change per PR is much easier to review.
4. A maintainer will review. Address feedback with new commits (no force-push during review unless asked).
5. Once approved and green, a maintainer will squash-merge.

---

## 🐛 Reporting bugs

Open an issue with:

- **What you expected** vs **what happened**
- **Steps to reproduce**
- **Environment**: OS, browser, Node version, Docker vs Node, local vs hosted models
- **Logs / screenshots** (redact any keys or personal data)

---

## 💡 Feature requests

Open an issue describing the **problem** first, then the proposed solution. Explain who benefits and whether it fits the project's self-hosted, privacy-first direction.

---

## 🔌 Adding an integration

If you're adding a model provider, market source, or Code mode:

1. Implement behind the existing interface (see `ARCHITECTURE.md → Extensibility`).
2. Gate it behind an env var so it stays **optional**.
3. Document the new env var in `.env.example` and `README.md`.
4. Never make an integration required for core chat to work.

---

## 📚 Documentation contributions

Docs-only PRs are welcome and reviewed quickly. Keep the README as a **front door** — detailed material belongs in `docs/`.

---

## 📄 License

By contributing, you agree that your contributions will be licensed under the project's `[LICENSE]` license.
