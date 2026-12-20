<div align="center">

<img src="docs/orb.webp" alt="" width="104">

# Veyra AI

**Self-hosted chat, coding help and market research**

[Project site](https://lowtidecoder.github.io/Veyra-AI/) · [Live demo](https://veyra-ai-vn8e.onrender.com/) · [Downloads](https://veyra-ai-studio.viridmap32.chatgpt.site/?page=download) · [Discord](https://discord.gg/d9pKS3YaQ)

</div>

## Search your conversations

Open **Search chats** and choose **Questions**, **Replies** or **Saved**. Type a phrase to see matching passages. Search runs in your browser and sends no requests to a model. [Try the sample](https://lowtidecoder.github.io/Veyra-AI/).

## Choose where your model runs

| Mode | Best for | What you need |
| --- | --- | --- |
| **Browser** | Trying local chat without an API key | Download a model from the Library or discover one on Hugging Face. Transformers.js runs inference in your browser. |
| **Desktop** | Using a larger model on your machine | Install Ollama and choose a model that fits your memory and storage. |
| **Hosted** | Connecting to OpenAI or OpenRouter | Configure a provider. Prompts sent to hosted models leave your device and may incur charges. |

## Run with Docker

Install [Docker with Compose](https://docs.docker.com/compose/install/) and Git, then run the following in a terminal.

```bash
git clone https://github.com/lowtidecoder/Veyra-AI.git
cd Veyra-AI
docker compose up --build -d
```

Open **[localhost:3000](http://localhost:3000)**. The [Compose file](compose.yaml) binds the service to your computer and keeps data in the `veyra-data` volume. Use `docker compose logs -f veyra` to follow startup and `docker compose down` to stop the service while keeping that volume.

For a standalone installation, read the [Veyra Local guide](local/START-HERE.txt). Local packages omit cloud features.

## Explore the workspace

- **Veyra Code** · Paste code or attach a file, then choose Build, Debug, Explain, Refactor or Test.
- **Projects** · Max members can group chats, branch a conversation and export it as Markdown.
- **[Trading terminal](TRADING.md)** · Study charts and backtest ideas with read-only Alpaca data.
- **[Veyra Echo](https://github.com/lowtidecoder/Veyra-Echo)** · Run a separate Discord assistant for your community.

## For developers

Use Node.js 24 or later. Run `npm ci`, `npm run build` and `npm test` before submitting a change. Keep provider credentials and optional Stripe billing secrets out of Git.

[Architecture](ARCHITECTURE.md) · [Contributing](CONTRIBUTING.md) · [Changelog](CHANGELOG.md) · [Report an issue](https://github.com/lowtidecoder/Veyra-AI/issues) · [MIT license](LICENSE)
