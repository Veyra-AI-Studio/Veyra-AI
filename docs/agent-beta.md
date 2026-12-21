# Veyra AI 1.7.0 beta 1

This source preview combines the agent work in #5, #6, #7, #8 and #10 for testing.
Use a separate data volume and a test repository. Stable installations stay on the stable channel.

- Choose calculator and clock access per account. Enable metadata history to review up to 50 runs.
- Set `VEYRA_GITHUB_READ_REPOS` to select public repositories for Agent Mode. Choose one in the composer for a single request.
- Preview, verify and export README edits. Publishing is disabled by default. See the README for the optional owner-only draft PR setup.
- Before a write, a separate Node process checks the reviewed README and replays the patch. This does not run arbitrary repository tests.

Run `npm ci`, `npm run check` and `npm start` with Node 24. Keep the agents directory alongside dist.
GitHub write tests use a mock server. MCP, unattended jobs and general code execution are outside this preview.
