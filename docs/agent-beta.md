# Veyra AI 1.7.0 beta 14

This prerelease adds a downloadable self-hosting bundle tested from a fresh extraction. It includes the Agent Mode server and all earlier agent beta changes. It does not deploy Veyra or publish anything to npm.

1. Download and extract `veyra-ai-1.7.0-beta.14.tar.gz`. The adjacent `.sha256` file lets you verify the download against the release: run `sha256sum -c veyra-ai-1.7.0-beta.14.tar.gz.sha256` where both files are saved.
2. Open the extracted folder. With Node.js 24, run `npm ci`, then `npm run build`.
3. Start with `HOST=127.0.0.1 PORT=3000 npm start` (on PowerShell, set `$env:HOST = '127.0.0.1'; $env:PORT = '3000'` before `npm start`). Open http://localhost:3000.
4. For a staging or production install, read [the beta rollout checklist](agent-beta-rollout.md) before adding any provider or GitHub credentials.

The separate [Veyra Support SDK](https://www.npmjs.com/package/@lowtidecoder/veyra-support) remains on npmjs.org; no registry change is needed to use it.
