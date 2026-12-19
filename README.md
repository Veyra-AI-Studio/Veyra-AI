<div align="center">

<img src="https://veyra-ai-vn8e.onrender.com/favicon.svg" alt="Veyra AI" width="120" />

# Veyra AI

**Self-hosted AI chat with on-device inference, optional cloud integrations, and a built-in code & trading assistant.**

[![Node.js](https://img.shields.io/badge/Node.js-24-339933?logo=node.js&logoColor=white)](https://nodejs.org/)
[![MIT License](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)
[![Docker](https://img.shields.io/badge/Docker-Compose-2496ED?logo=docker&logoColor=white)](docker-compose.yml)
[![Latest Release](https://img.shields.io/badge/Release-1.4-green)](https://github.com/lowtidecoder/Veyra-AI/blob/main/CHANGELOG.md)

[Live Demo](https://veyra-ai-vn8e.onrender.com/) · [Discord](https://discord.gg/d9pKS3YaQ) · [Downloads](https://veyra-ai-studio.viridmap32.chatgpt.site/?page=download) · [Report a Bug](https://github.com/lowtidecoder/Veyra-AI/issues)

</div>

---

## ✨ Features

> **One workspace. Your choice of AI.** Draft a story, review code, or explore market data — run a model on your device or connect your favorite provider.

| Feature | Description |
|---|---|
| 💬 **On-device chat** | Browser-based inference using Transformers.js. No API key required for local chat. |
| 🧠 **Model Market** | Browse the **Library** (Q8 models), **Discover** via Hugging Face, or use **Hosted** providers (OpenRouter, OpenAI)[reference:3]. |
| 🖥️ **Desktop models** | Ollama integration supporting 5 local models from 1.4 GB to 43 GB. |
| 🛠️ **Veyra Code** | Code assistant with **Build**, **Debug**, **Explain**, **Refactor**, and **Test** modes. Paste code or attach files[reference:4]. |
| 📈 **Trading terminal** | Intraday research terminal, chart studies, and backtesting with **Alpaca** integration. Read-only by design[reference:5][reference:6]. |
| 🗂️ **Projects & branching** | Max members can organize chats into projects, branch conversations, and export as Markdown[reference:7]. |
| 📦 **Veyra Local** | Prebuilt ZIPs for Windows, macOS, and Linux. No account required; cloud features excluded[reference:8]. |
| 📊 **Service Status** | Monitors 11 public endpoints, with reports generated twice hourly via GitHub Actions[reference:9]. |
| 🔌 **Optional integrations** | Bring your own OpenAI API key, Stripe subscriptions (Free / Pro / Max), and Discord community bot (Veyra Echo). |

---

## 🚀 Quick Start

### Docker Compose (recommended)

```bash
git clone https://github.com/lowtidecoder/Veyra-AI.git
cd Veyra-AI
docker compose up --build -d
