## Studio features introduced in v1.8.0-beta.1

The new home gallery connects directly to your signed-in workspace. In Code, select **OpenAI Coding API** to open the existing provider-key workflow. Use an eligible account and key, and load the model list before selecting a coding model (GPT-6.2 Sol recommended). Requests go directly from the session to the OpenAI Responses API with response storage disabled; provider terms, browser access, model access and charges apply. This does not connect the Codex desktop or CLI, execute shell commands, or reuse ChatGPT subscriptions. See [OpenAI code generation](https://developers.openai.com/api/docs/guides/code-generation). Existing provider and Code Pro entitlements are unchanged.

Hosted users can open dedicated Trading (`/trading`) and Account (`/account`) workspaces from the sidebar. Trading provides research and paper scenarios; transferring a draft to chat never sends it automatically. Account reports actual available plan and request-reservation counters when configured, not a universal free-token balance or upstream provider billing. Cloud access requires sign-in; Local runs separately without a Veyra account. Hosted users can open the dedicated Plugins workspace at `/plugins`; `/plugins/login` uses their existing Veyra account, and registration still follows the instance’s registration policy. Plugins → Import plugin metadata accepts local JSON from the [Veyra Plugins SDK](https://github.com/Veyra-AI-Studio/Veyra-Plugins), a complete MCP tools/list result (including compatible ChatGPT plugin servers), inline OpenAPI 3.x (including legacy GPT Actions), OpenAI Responses/Chat Completions custom functions, Anthropic Claude custom tools, or Google Gemini function declarations. OpenRouter, Groq and Mistral custom functions using the OpenAI-compatible declaration shape can use the same adapter. The provider directory contains official docs and illustrative local templates, not downloadable vendor apps. Only standalone custom function declarations are supported; built-in provider tools, full API requests, plugin packages, private subscriptions, authentication and executable handlers do not transfer. Review tools and permissions and save a local metadata record. This preview does not fetch remote manifests, store credentials, run scripts, make tool calls or install third-party code. Do not paste secrets or non-public data. Plugin records stay in browser storage until removed. The GitHub collection can look up a public repository through GitHub’s public API and save its public metadata and link on this device. It does not authenticate a GitHub account, prove repository ownership, access private repositories, or download, install, or execute repository code.

The account preview requires an invitation. Preserve and back up durable database storage before enabling production public registration. Email verification and account recovery are not included in the preview.

<div align="center">

<img src="docs/veyra-ai.png" alt="Veyra AI logo" width="104">

# Veyra AI

Veyra AI is an open-source AI workspace for conversations, coding, research, and market analysis. Access Veyra Cloud through your browser or run supported models privately on your computer with Veyra Local.

[Project site](https://veyra-ai.wisp.uno/) · [API docs](https://veyra-ai.wisp.uno/api/) · [Live demo](https://veyra-ai-vn8e.onrender.com/) · [Downloads](https://veyra-ai.wisp.uno/#setup) · [AI Discord](https://discord.gg/SpGRKHrmAe) · [Echo Discord](https://discord.gg/bttVsumf8E)

</div>

## Veyra Studio (creative workspace preview)

A unified, browser-local workspace for on-device chat, fictional characters, creative writing, side-by-side model comparison and browser-local image and animation tools. Studio opens by default at `/` (or directly at `/?studio=chat`) on a build containing this feature. Classic chat remains available at `/?workspace=chat`. Studio’s Models, APIs & keys page (`/?studio=connections`) configures the active Private chat session without saving secrets. Local profiles, browser-local history and a coding desk are available; provider keys remain session-only. The guest workspace defaults to device inference, while provider requests require explicit consent and appropriate account access. See [the Studio guide](docs/unified-studio.md) for privacy, provider limits and verification status.

## Search your conversations

Open **Search chats** and choose **Questions**, **Replies** or **Saved**. Type a phrase to see matching passages. Search runs in your browser and sends no requests to a model. [Try the sample](https://veyra-ai.wisp.uno/#demo).

## Choose where your model runs

| Mode | Best for | What you need |
| --- | --- | --- |
| **Browser** | Trying local chat without an API key | Download a model from the Library or discover one on Hugging Face. Transformers.js runs inference in your browser. |
| **Desktop** | Using a larger model on your machine | Install Ollama and choose a model that fits your memory and storage. |
| **Hosted** | Connecting to OpenAI or OpenRouter | Configure a provider. Prompts sent to hosted models leave your device and may incur charges. |

## Run with Docker

Install [Docker with Compose](https://docs.docker.com/compose/install/) and Git, then run the following in a terminal.

```bash
git clone https://github.com/Veyra-AI-Studio/Veyra-AI.git
cd Veyra-AI
docker compose up --build -d
```

Open **[localhost:3000](http://localhost:3000)**. The [Compose file](compose.yaml) binds the service to your computer and keeps data in the `veyra-data` volume. Use `docker compose logs -f veyra` to follow startup and `docker compose down` to stop the service while keeping that volume.

For a standalone installation, read the [Veyra Local guide](local/START-HERE.txt). Local packages omit cloud features.

For another hosted Node.js or Docker service, see the [alternate hosting and isolated preview guide](docs/alternate-hosting.md).

## Find models online

Open **Models → Discover** to search public Hugging Face models by name or publisher.
You can also paste a canonical Hugging Face model page or an `owner/model` ID.
Results are candidates, not compatibility promises: Preview checks for supported
single-file Q8 ONNX chat weights under 800 MB. Nothing downloads automatically.
The **Hosted** tab filters OpenRouter’s text-model catalog. Searching for a model
does not send chats or provider keys; using a hosted model can require its own key
and can incur charges.

## Explore the workspace

- **Veyra Code** · Paste code or attach a file, then choose Build, Debug, Explain, Refactor or Test. Standard and Plus add Review, Optimize and Document, which writes reference docs for the snippet.
- **Projects** · Plus members can group chats, branch a conversation and export it as Markdown.
- **[Trading terminal](TRADING.md)** · Study charts and backtest ideas with read-only Alpaca data.
- **[Veyra Echo](https://github.com/Veyra-AI-Studio/Veyra-Echo)** · Run a separate Discord assistant for your community.

## Veyra Support API

Use the [public FAQ demo](https://veyra-ai.wisp.uno/api/#live-demo) to try preset answers about Veyra AI, Veyra Echo, Cerberus Tickets, and Cerberus Music. The support API serves published FAQs with source links; it is separate from Veyra chat and does not read Discord conversations.

```sh
npm install @lowtidecoder/veyra-support@1.0.0
```

[API docs](https://veyra-ai.wisp.uno/api/) · [GitHub release](https://github.com/lowtidecoder/veyra-api/releases/tag/v1.0.0) · [npm package](https://www.npmjs.com/package/@lowtidecoder/veyra-support/v/1.0.0)

## Agent Mode

Agent Mode ships in the regular build since 1.7.0, with the [staging verification checklist](docs/agent-staging-checklist.md) listing what still has to be confirmed against live providers and a real GitHub write. Every release, beta prerelease and stable tag alike, keeps the `veyra-ai-<version>.tar.gz` bundle and its `.sha256` checksum on [GitHub Releases](https://github.com/Veyra-AI-Studio/Veyra-AI/releases); the tag itself is the source. Use the [rollout checklist](docs/agent-beta-rollout.md) to test a staging install before upgrading. The server bundle is separate from the public npm SDK and the browser-only Veyra Local ZIP.

## For developers

Use Node.js 24 or later. Run `npm ci`, `npm run build` and `npm test` before submitting a change. Keep provider credentials and optional Stripe billing secrets out of Git.

[Architecture](ARCHITECTURE.md) · [Contributing](CONTRIBUTING.md) · [Changelog](CHANGELOG.md) · [Report an issue](https://github.com/Veyra-AI-Studio/Veyra-AI/issues) · [MIT license](LICENSE)

## Updates

Sign in as `admin` at `/login`. While the app is visible, it checks for stable GitHub releases on startup and every 15 minutes. Review the release, finish drafts, disconnect session keys, then choose **Deploy on Render** and confirm. The **Later** button dismisses the notice for this tab.

[Veyra Local ZIP](https://veyra-ai-studio.github.io/Veyra-AI/Veyra-Local.zip) checks GitHub directly and offers a manual update. Extract into a fresh folder and restart. For Docker without Render, check out the reviewed release and run `docker compose up --build -d`.

For one-click deployment, link this repository to its own Render service and set **Auto-Deploy** to **Off**. Copy that service's [deploy hook](https://render.com/docs/deploy-hooks) into its private environment as `RENDER_DEPLOY_HOOK_URL`. Keep the URL secret and use a different hook for each service. Deploy this version manually once.

Without the hook, updates are advisory. Approval rechecks the latest stable tag and commit before asking Render to deploy that exact SHA. Check Render logs for completion. Back up persistent data before upgrading. Release checks send version lookup requests to GitHub without chat content.

### Veyra Cloud agent settings

Open **Agent settings and history** beside Agent Mode. Each signed-in account
has its own agent profile and can turn the calculator and UTC clock on or off.
This does not add GitHub access or permission to take external actions.

Run history is off by default. If enabled, the server keeps the latest 50 runs
for that account, with only timestamps, outcomes, and completed tool names.
Temporary chats skip history, and this log stores no prompt, answer, tool
arguments or tool output. Turning history off stops new entries, not existing
ones. History and settings use the deployment's SQLite data volume, so keep
that volume between restarts.

#### Read-only GitHub tools

Set `VEYRA_GITHUB_READ_REPOS` in the self-hosted server environment to allow
specific public repositories (for example `Veyra-AI-Studio/Veyra-AI,lowtidecoder/veyra-api`).
Leave it unset to disable the GitHub tools. In Agent Mode, choose a repository
in the composer for the next message only. It resets after sending; regenerate
does not reuse the previous GitHub selection.

The agent can read repository metadata or a short README excerpt, with a source
link. The server sends only fixed GET requests to GitHub, not your prompt, and
uses no GitHub token. Repository text it reads may be passed to the cloud model
as untrusted source data. Private repos, arbitrary files and refs, shell commands,
issues, commits, and pull-request writes are not supported.

**Preview a README patch:** With an approved repository selected, use the
document button next to the repository picker. Veyra loads the current public
root README and shows its source revision. Edit or paste a replacement, review
the unified diff, and download it as a `.patch` file. The edit and diff stay in
your browser; ordinary manual edits use no model or GitHub write. Closing the dialog discards
the unsaved draft. The preview accepts plain UTF-8 READMEs up to 45 KB and 1,000
lines. Refresh the preview if the source changes before you apply the patch.

Before export, **Check against GitHub** fetches the public README again, checks
that the source revision is unchanged, and replays the patch in your browser to
confirm it produces your draft. If the source changed, you can keep your draft
while loading the new baseline and review a fresh diff. Verification expires
after one minute or when the draft changes. It does not run repository code or
write to GitHub.

#### Draft GitHub PRs (maintainer opt-in)

Leave publishing variables unset for the read-only experience. To enable the
optional owner-only flow, set `VEYRA_GITHUB_PUBLISH_REPO` to one public, writable
repository already on the read allowlist. Save a *fine-grained*, single-repository
token as the server secret `VEYRA_GITHUB_PUBLISH_TOKEN` with **Contents: Read and
write** and **Pull requests: Read and write**. Do not use a classic PAT or commit
the token. Store and rotate it using your host's secret manager.

In patch review, run the preflight, confirm the destination and exact change,
then select **Approve & open draft PR**. Approval sends the reviewed public
README to the Veyra server for revalidation; the server then writes it to a new,
dedicated branch and opens a draft. It never writes to the default branch,
merges, or deploys. The same approval cannot write twice. Approval metadata is
stored, but the app does not persist the proposed text. If GitHub does not
confirm a write, inspect the linked branch before taking any further action.

Open **Agent settings and history → README publishing activity** to see the last
20 approved attempts. It shows recorded PRs and links to branches whose PR was
not confirmed. When the commit was recorded before an interrupted response,
**Check GitHub** looks for that exact branch and commit, without retrying the
write. A missing match does not prove nothing was written. The activity log
stores publication metadata, not README text or credentials.

Before approval, the review panel checks for an empty document, invalid Unicode
and conflict markers at the start of a line. These checks limit publishing only.
After approval but before reserving a slot or writing to GitHub, a separate
Node 24 process repeats the checks and replays the exact patch against the
fetched source. A failed, interrupted or unavailable check blocks publication.
The runner gets README data over stdin, an empty environment, a three-second
timeout and read permission for three fixed modules. Deploy the agents directory
alongside dist. This tests the README edit only. It never runs repository code,
installs dependencies or starts a shell, and is unsuitable for untrusted scripts.

#### Editable agent memory

Under **Agent settings and history → Agent memory**, enter up to 1,000
characters and choose **Save memory**. For example, “Use TypeScript for code
samples.” Each signed-in account has one optional note. The server stores it
as plain text in SQLite and sends it as user context to the hosted agent model
on subsequent non-temporary runs. Keep credentials and sensitive details out.
Neither the model nor a tool can edit this note.

Ordinary chat and temporary runs skip the note. Saving a profile does not
change memory. Choose **Clear** and then **Delete saved memory** to remove the
active note. This does not erase earlier conversations, backups or data already
sent to a provider. Memory does not grant tools or change GitHub permissions.

#### Download a single agent report

Choose **Download agent report** beside the copy button under a completed
Agent Mode reply. Plain text is suitable for reading and JSON for importing
into other tools. Both include the answer with any inline citations, completed
tool labels in order and the UTC export time. The browser builds the file
locally. It adds no prompt, memory, attachment or raw tool fields. Answers can
repeat sensitive information, so review them before sharing. Downloads from
temporary chats remain on your device.

#### Scheduled README checks

Set `VEYRA_GITHUB_READ_REPOS` and open **Agent settings and history → Scheduled
README checks**. Choose a public repository and an hourly or daily interval.
The first successful check records a baseline. Choose **Refresh results** to
see whether the README changed. Expand the latest result to inspect timestamps
and revision IDs. Pause stops future checks and discards any in-flight result.
Resume queues a check immediately. Removing a schedule also deletes its log.

The Node server claims one due check every 15 seconds while running. Keep the
SQLite volume between restarts. A missed interval produces one check when the
server returns. A crashed claim becomes eligible again after one minute.
Failed reads retry after 5 and then 15 minutes before returning to the normal
interval. A removed account or repository permission pauses the job at its
next check. There are up to three schedules per account, one per repository.
The scheduler allows six attempts per account and 40 per installation per UTC
hour. GitHub's own limits may also apply.

The scheduler uses only the public README reader. It does not call a model,
send credentials, execute repository code, publish changes or send alerts.
It stores the last successful blob ID and up to 20 outcomes per schedule,
independent of chat history. README text is discarded.

#### Named agents

Under **Agent settings and history → Create an agent**, choose a unique name
and optionally one allowed public GitHub repository. Each account can add eight
agents. Calculator, clock and history start off. Each agent has a separate
note and history. Select a repository again in the composer to allow a read
for one message. Repository scope is fixed at creation.

The selected agent resets to the default on reload. Named agents receive
only the current request and their own note. Chats are still visible to the
account. Deleting an agent clears its settings, note and history while keeping
chat messages. Account schedules and publication activity remain under the
default agent. Usage limits apply across all agents on the same account.

#### Cited research

In Agent Mode, open **Add a research source**, enter an exact English Wikipedia
article title such as Solar energy and send your question. The first model step
requests the selected summary. The server contacts a fixed Wikipedia endpoint
with the title only, rejects redirects and passes a bounded plain-text extract
as untrusted tool output. The selection clears after sending. The runtime adds
missing source URLs for successful Wikipedia and public GitHub reads. A source
link indicates a retrieved reference and does not verify every generated claim.

#### Desktop companion over MCP

Run the companion from a local source checkout with Node 24. In your desktop
MCP client, create a stdio server with command `node` and arguments
`/absolute/path/to/companion/stdio.mjs` and `/absolute/path/to/README.md`.
Choose only a file you are willing to share with the client and its model.
The client can read that startup snapshot, preview a replacement and run
isolated README checks. Restart the companion to load new file contents.

Optionally set `VEYRA_COMPANION_REPO=owner/repo` in that client's server
environment for two public GitHub reads. Omit the file argument to expose
only those reads. This is a local MCP server for desktop clients. It has no
HTTP listener, no shell tool, no write operations and no hosted connection.
It runs one operation at a time and never executes repository code.

#### Optional GitHub account verification

Use a dedicated GitHub OAuth App with device flow enabled. Set its public
`VEYRA_GITHUB_CLIENT_ID` on the server and restart. In the default agent's
settings, select **GitHub account → Connect GitHub**. Enter your code on
GitHub, then choose **Check authorization**. This requests no additional
scopes and rejects tokens that carry scopes. Use only your own device code.

The server asks GitHub's hosted MCP endpoint for `get_me` and displays only
the returned username. This requires access to that service. A rejected OAuth
token or unavailable endpoint fails verification. No token goes to a model,
browser or database. The server discards the token after the lookup and keeps
the name in memory for up to one hour. **Disconnect locally** clears local
state. Revoke the app separately in GitHub settings. This identity check
never grants repository access, links a login or enables publishing.

#### Discord Echo schedule status

The optional Echo `/checks` command returns the sender's scheduled repository
names, pause state, latest outcome and time. It cannot run a model, change
schedules or publish to GitHub. Set `VEYRA_ECHO_GUILD` to the Discord server ID
and `VEYRA_ECHO_USERS` to a JSON object mapping allowed Discord user IDs to
existing Veyra usernames. Only map identities you have verified.

Generate a separate secret with `node -e "console.log(require('node:crypto').randomBytes(32).toString('base64url'))"`.
Store it as `VEYRA_ECHO_SECRET` in both server environments. The bot can
assert any mapped sender, so protect this value and rotate it on both ends.
On Echo, configure `VEYRA_AI_ORIGIN` as the HTTPS server origin and
`VEYRA_ECHO_SENDERS` as comma-separated allowed Discord IDs. The API permits
six reads per sender per minute. Remove the secret to disable access.

#### Optional Agent Mode fallback and spending estimates

The first model is OpenAI. To offer a fallback, set `OPENROUTER_API_KEY`,
`VEYRA_AGENT_FALLBACK_MODEL` (vendor/model) and `VEYRA_AGENT_FALLBACK_TOOLS=true`
after checking tool support. The user must opt in for each new request. A
first-call 429, 502, 503 or 504 can switch that run to OpenRouter. The new
provider receives the task context, saved preferences and subsequent tool
results. No switch happens mid-run, in temporary mode or on credential errors.

For an estimated per-run budget, set `VEYRA_AGENT_MAX_USD` and both positive
input/output prices for each provider in .env.example. Veyra reserves the
serialized request size in UTF-8 bytes plus 1,024 as estimated input tokens
and 1,400 output tokens per attempt, including failed attempts. Missing prices
block that provider when budgeting is enabled. The estimate is not an invoice
or guaranteed billing cap. Set provider-side limits too. Without a dollar
budget, the existing message quotas, timeouts and step limits still apply.

#### AI-assisted README proposals

Choose an allowed repository in Agent Mode and open patch review. Under
**Suggest an edit with AI**, describe one small change and choose **Generate
and check**. This sends your instruction and the current public README to
OpenAI using the shared cloud quota. It omits chat history, memory and GitHub
credentials. The model can propose one unique text replacement. Veyra checks
the source revision, creates the diff and runs the isolated README checks
before showing the proposal. Cancel to stop generation. Review the diff and
check the baseline before export or the separate owner approval step. The
proposal route has no publishing capability.

#### Recurring AI tasks

Daily model calls are disabled by default. To offer them, configure OpenAI
and set `VEYRA_DAILY_TASKS=true` on the server. Set provider spending limits
before enabling. In Agent settings choose **Daily AI tasks**, enter the task
and approve recurring requests. Each account can keep two tasks across all
agents. The first run queues immediately, then every 24 hours. The Node
worker checks every 15 seconds. Keep the data volume and server online.

Tasks use the selected agent's permitted calculator and clock, shared cloud
quotas and any configured run budget. They omit chat history, memory, GitHub
access, provider fallback and external writes. They store the prompt, most
recent result (up to 12,000 characters) and 14 outcomes in SQLite as plain
text. Never schedule secrets. Refresh to see results. Pausing prevents future
requests and discards in-flight output. A request already sent may incur costs.
Deleting a task or its named agent removes the stored task and results.
Missed runs do not accumulate. To avoid repeated charges after interruption,
the next run is reserved before calling the provider. Failed paid requests
are not automatically retried.

#### Permission history

Open **Agent settings and history → Permission history** for the selected
agent's last 50 recorded profile permission, schedule and draft approval
events. Reopen to refresh. This metadata log is separate from optional run
history and does not include prompts, tool arguments, tokens or draft text.
Deleting a named agent deletes its log. Changes before the upgrade are not
backfilled. Credential detection is best effort. Check all content manually
before publishing or sharing.

Expand **Tool results** below a finished chat reply for calculator results,
UTC timestamps, archive status and the number of source characters read.
These summaries belong to the chat, not the separate server run log.

### Hosted sign-in and member registration (preview)

The hosted Node server serves a dedicated `/login` page. Existing `USERS_JSON`
accounts keep their credentials and the `admin` role. Login uses an HttpOnly,
SameSite cookie; HTTPS adds the Secure and host-only protections. Sign out from the
workspace sidebar. Existing Basic-auth automation for configured accounts remains supported.

Registration is **off by default**. For an isolated preview set
`VEYRA_REGISTRATION_ENABLED=true`, `VEYRA_REGISTRATION_PREVIEW=true`, and
`VEYRA_REGISTRATION_INVITE` to a private random code of at least 16 characters.
Use `PUBLIC_URL` for the exact public HTTPS origin (Render's documented
`RENDER_EXTERNAL_URL` is also accepted). No production API keys, billing credentials
or existing user data should be present in the preview.

New accounts require a unique username and matching password of at least 16
characters; passwords are salted and scrypt-hashed. Member sessions are independently
revocable and expire after seven days. Preview members get on-device chat and
user-supplied provider options, not the operator's paid server integrations,
administrator permissions or billing. The account store has a 100-member cap;
public self-service registration should be enabled only on an appropriately
secured service with a durable data volume. SQLite is stored in `data/veyra.sqlite`.
A free Render instance loses local files on sleep, restart or redeploy, so **do not
use that instance for real accounts**. Email verification, password recovery and
cross-device chat synchronization are not included in this preview.

**[Code signing policy and Windows download verification](docs/code-signing.md)** · Windows artifacts are not represented as signed unless actual Authenticode validation passes.
