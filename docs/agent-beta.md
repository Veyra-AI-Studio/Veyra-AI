# Veyra AI 1.7.0 beta 2

Agent Mode can now remember preferences between runs. Open **Agent settings and history → Agent memory**, enter a short note such as “Use TypeScript examples”, and choose **Save memory**. To remove it, choose **Clear** and then **Delete saved memory**.

- One optional note per account, up to 1,000 characters. Existing accounts start with no note.
- Ordinary chat and temporary runs skip saved memory. Run history excludes the note.
- Notes are stored in plain text in SQLite and sent to the cloud model for non-temporary agent runs. Leave out secrets.

This source prerelease includes the beta 1 GitHub tools and README checks. Use Node 24, run `npm ci`, `npm run check` and `npm start`. Back up the data volume before upgrading. Startup adds the agent_memory table. Use a separate test installation while the agent changes await review.
