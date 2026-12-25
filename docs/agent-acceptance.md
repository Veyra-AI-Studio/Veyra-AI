# Agent Mode acceptance (`Veyra-AI-Studio/Veyra-AI#1`)

This pass integrates the previously separate Agent Mode beta branches into one review candidate. The following is the scope of the implementation, not a claim that all integrations are deployed or that the issue is closed.

| Area | In this candidate | Still to verify or extend |
| --- | --- | --- |
| Agent run, workspaces and permissions | Bounded model tool calls, streaming and cancellation, optional history and editable memory, named agents, scoped tool toggles, audit views | Staging run with live provider and two disposable accounts |
| GitHub and desktop MCP | Allowlisted public README reads, preview and isolated README checks, one-use owner approval, post-write reconciliation, local stdio companion | One real, separately approved draft PR on a disposable repo; no repository code execution or arbitrary shell is exposed |
| Research and connectors | Public Wikipedia lookup with citations; optional GitHub identity verification through MCP | Staging OAuth verification and additional narrowly scoped work/messaging connectors; arbitrary browsing is not included |
| Jobs and Discord Echo | Persistent README checks, optional daily AI jobs with consent and quotas, Echo status endpoint with sender mapping | Verify the matching Echo bot in a test guild; no live schedules or provider charges were enabled |
| Artifacts, routing and cost | TXT and JSON reports; explicit OpenRouter fallback on selected first-call failures; per-run cost estimates | Verify an approved real fallback round trip; estimates are not billing guarantees |
| Trade workspace | Read-only market data and paper scenario comparison with fees and slippage | No live order placement or automated securities purchases |

Run `npm run check` and both GitHub Actions checks before promoting the candidate. Follow the [staging rollout checklist](agent-beta-rollout.md) before enabling external integrations, and use the [staging verification checklist](agent-staging-checklist.md) to record the result of each "still to verify" item. Tests with provider or GitHub stand-ins verify behavior but are not proof of a live write, a real OAuth grant, or production readiness.
