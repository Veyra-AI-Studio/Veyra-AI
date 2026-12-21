# Veyra AI 1.7.0 beta 15

**Search models online.** Open **Models → Discover**. Enter a model or publisher name to search Hugging Face live instead of filtering only the initial catalog. You can also paste a public Hugging Face model link or an `owner/model` ID.

- Browser results are candidates. Preview checks file size, format, architecture and chat compatibility before any model can be downloaded.
- **Hosted** still filters the OpenRouter catalog separately. A paid provider may require a key and charge for usage, but searching for a model doesn’t send chat messages or provider keys.
- Local downloads remain opt-in and no provider or model is switched automatically.

This includes the earlier Agent Mode betas. Download the server bundle and checksum below, verify the checksum, extract to a fresh directory, and run `npm ci`, `npm run build`, then `npm start` with Node 24. See the [beta rollout checklist](https://github.com/lowtidecoder/Veyra-AI/blob/v1.7.0-beta.15/docs/agent-beta-rollout.md) before enabling optional credentials or upgrading a persistent installation. This release does not deploy the public hosted app or change the FAQ service.
