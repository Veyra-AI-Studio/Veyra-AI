# Agent Mode staging verification checklist

Companion to [agent-beta-rollout.md](agent-beta-rollout.md) and [agent-acceptance.md](agent-acceptance.md).
The table in `agent-acceptance.md` lists six areas "still to verify". This file turns each one into
the concrete check to run on a staging box, with the environment variables that switch the feature on
and the endpoint or file that shows the result.

Nothing here is a claim that a check has passed. Tick a box only after recording the evidence
(commit, date, account, request/response) next to it.

`node scripts/staging-runbook.mjs` reports, per section, which switches are set, which are missing
and which configuration rules the checklist states are broken, and runs the smoke checks that need
no paid call or write. It never ticks a box: a green section means the install is reachable and
configured, not that the live check was performed. Pass `--env .env.staging --url <origin>
--user <name> --password <password>` for the signed-in checks, or `--offline` for the configuration
report alone.

## Before you start

- A staging install of the latest `main`, with its own data directory and its own database. Never
  point staging at production data.
- Two disposable accounts in `USERS_JSON`, e.g. `{"admin":"…","other":"…"}`, each password at least
  16 characters. `server.mjs` refuses shorter ones.
- `PUBLIC_URL` set to the staging origin; it is used for the same-origin checks on writes.
- One tool-capable provider key in `OPENAI_API_KEY`. A key with no credits is enough for the
  isolation and validation checks below, but not for the runs that must actually complete.
- Set provider-side spending limits before any check that can call a paid model, and keep
  `VEYRA_DAILY_TASKS` unset until its own section.

Record for each item: who ran it, when, on which commit, and what the response was. A check that
depends on a live provider or a live GitHub write is not satisfied by a stand-in; the stand-in tests
in `npm run check` already cover the mechanics.

## 1. Agent run, workspaces and permissions

Environment: `OPENAI_API_KEY` with credits. No other integration needed.

- [ ] Sign in as `admin`, open Agent settings, and confirm run history is **off** by default
      (`GET /api/agent` returns `runs: []` on a fresh account).
- [ ] Ask for a task that needs two tool calls. Confirm streaming events arrive in order and the
      final summary matches the tool output — not a canned string.
- [ ] Cancel a run mid-stream and confirm no further events arrive and the run is not recorded as
      successful.
- [ ] Enable history, run again, and confirm the run appears under `admin` and **not** under
      `other` (`GET /api/agent` with the other account's credentials).
- [ ] Create a named agent, give it a scoped tool set, and confirm the toggle actually withholds the
      other tools for that agent.
- [ ] Edit memory on the agent, start a new run, and confirm the edit is used; then confirm the
      other account cannot read it.
- [ ] Change a permission and confirm the change is recorded in the audit view
      (`SELECT seq,at,action FROM agent_audit` for that owner).

## 2. GitHub and desktop MCP

Environment: `VEYRA_GITHUB_READ_REPOS` (allowlist), and for publication both
`VEYRA_GITHUB_PUBLISH_REPO` and `VEYRA_GITHUB_PUBLISH_TOKEN`. The token must be a **fine-grained**
token matching `github_pat_…`; classic `ghp_…` tokens are rejected on purpose by `publishConfig`.
Use a disposable repository you own and a token scoped only to it.

- [ ] With the allowlist set, read a public README from an allowed repo. Confirm a repo **not** on
      the allowlist is refused, and that an arbitrary URL or shell command is not accepted.
- [ ] Ask for a README edit. Confirm you get a preview and a downloadable patch, and that **no**
      write happens before approval.
- [ ] Run the isolated README check on the proposed patch and read the result.
- [ ] Approve once. Confirm exactly one branch `veyra/readme-<id>` and one **draft** pull request are
      created in the disposable repo, and that a second approval with the same id is refused.
- [ ] Confirm the post-write reconciliation reports the branch and PR, and that a stale draft
      (the README changed since the preview) is rejected rather than applied.
- [ ] Start the local stdio companion and confirm it answers scoped README checks only.

## 3. Research and connectors

Environment: nothing for Wikipedia; `VEYRA_GITHUB_CLIENT_ID` for the GitHub identity check (a
dedicated OAuth App with device flow enabled).

- [ ] Select an English Wikipedia article by title and confirm the run cites the summary it
      actually fetched. Confirm a title with a URL, a slash or a credential in it is rejected
      (`articleTitle` in `agents/research.mjs`).
- [ ] Confirm the model cannot supply network parameters — only the title the user typed.
- [ ] With `VEYRA_GITHUB_CLIENT_ID` unset, confirm the GitHub account panel is hidden and the
      endpoint answers `{state:'disabled'}` rather than erroring.
- [ ] With it set, start the device flow, approve the code at github.com/login/device, and confirm
      the panel shows the linked login. Confirm the token is not stored: check the database and the
      response bodies.
- [ ] Confirm the linked identity does **not** enable publishing, and that a second account does not
      inherit the link.

## 4. Jobs and Discord Echo

Environment: `VEYRA_DAILY_TASKS=true` for daily tasks (needs a provider key with credits);
`VEYRA_ECHO_SECRET` (32 random bytes, base64url), `VEYRA_ECHO_GUILD` (numeric guild id) and
`VEYRA_ECHO_USERS` (JSON map of Discord user id → Veyra account) for Echo.

- [ ] Leave `VEYRA_DAILY_TASKS` unset and confirm `GET /api/agent/daily` reports `enabled: false`
      and that creating a task is refused.
- [ ] Enable it, create one task on a disposable account, and confirm it runs once, records a log
      entry, and is not replayed after a restart. Confirm the quota stops it rather than charging
      again.
- [ ] Confirm a task whose account or workspace was removed ends as `Access removed` and is paused,
      not retried.
- [ ] With Echo configured, call `GET /api/echo/checks` from the bot with the secret, guild and
      sender headers. Confirm only the mapped sender's checks come back.
- [ ] Confirm a wrong secret, wrong guild, unknown sender or a request over the per-minute limit is
      refused with 403, and that the response contains only `repo`, `paused`, `latest`, `at`.
- [ ] Run the real Echo bot in a test guild and confirm the mapping in `VEYRA_ECHO_USERS` is the one
      the bot actually sends.

## 5. Artifacts, routing and cost

Environment: `OPENROUTER_API_KEY`, `VEYRA_AGENT_FALLBACK_MODEL` (vendor/model),
`VEYRA_AGENT_FALLBACK_TOOLS=true`, and the price variables if you want a hard cap:
`VEYRA_AGENT_MAX_USD`, `VEYRA_PRIMARY_INPUT_PER_MILLION`, `VEYRA_PRIMARY_OUTPUT_PER_MILLION`,
`VEYRA_FALLBACK_INPUT_PER_MILLION`, `VEYRA_FALLBACK_OUTPUT_PER_MILLION`.

- [ ] Download a run report as text and as JSON and confirm both contain the run you just did.
- [ ] With fallback configured, leave the consent checkbox **off** and confirm the run never
      touches OpenRouter — including when the primary provider is busy.
- [ ] Turn consent on, force a primary failure (a 429/502/503/504 on the first call), and confirm
      the run completes on the fallback model and the transcript shows which provider answered.
- [ ] Confirm a run that already got a successful response from the primary does **not** switch
      providers mid-run.
- [ ] Set `VEYRA_AGENT_MAX_USD` low and confirm the run stops with `Agent run budget exceeded`
      instead of continuing to spend. Treat the per-run estimate as an estimate, not a bill.

## 6. Trade workspace

Environment: none on the server. The Twelve Data key is typed into the page itself
(**Connect Twelve Data**, `app/equities.tsx`) and sent directly to Twelve Data; it is not read from
the server environment, so `TWELVE_DATA_API_KEY` in `.env.example` is not what switches this
workspace on. Leave it blank and enter a personal key in the panel.

- [ ] Open the trade workspace and confirm quotes load and are labelled read-only.
- [ ] Compare two paper scenarios with fees and slippage and confirm the arithmetic matches the
      inputs you typed.
- [ ] Confirm there is no order-placement control anywhere in the workspace and no endpoint that
      would place one.

## When every box is ticked

Promote only after `npm run check` and both GitHub Actions checks pass on the commit you tested.
Record the staging results separately from the prerelease: a prerelease build does not confirm
production credentials, a live OAuth grant or a real GitHub write. If a migration ran during
staging, restore from the pre-upgrade backup into a separate volume and verify it with the previous
release before switching traffic.
