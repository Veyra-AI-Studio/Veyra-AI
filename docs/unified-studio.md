# Veyra Studio — unified creative workspace

Studio is the default at `/` and can also be opened at `/?studio=chat`. Select Classic chat (`/?workspace=chat`) to return to the existing assistant, or Home & sign-in (`/?page=home`) for the existing public homepage. Explicit workspace, homepage and plans links are preserved. The sidebar groups Chat, Create, Visuals and Explore, with distinct Characters, Writing, Design, Photo and AI Images pages; old `creative` and `media` URLs resolve to equivalent tools. Model settings are tucked away until needed. The dedicated Models, APIs & keys page (`/?studio=connections`) offers guided source choices, a small on-device model list, clear provider/key steps, explicit model discovery using the selected provider’s existing API, and session-key clearing. Model discovery sends the key only to the selected provider and never sends chat text; user consent is still required per inference request. The OpenRouter directory loads all output modalities on demand via its public official catalog endpoint, without authentication. Search or filter all returned IDs; only models explicitly advertising text-chat completions may fill the active OpenRouter chat connection. A zero listed text-token price is not a promise of unlimited free access. Other modalities are reference only. Inference still requires a user-supplied key and per-request consent. Switching between Private chat and the connection page keeps the same chat session and in-memory key; reload or switch to another tool to clear it. Other tools retain independent connections. Export your work before switching pages or reloading. The same workspace is included in the standalone Local build. This does not replace the existing account, coding, trading, plugin or agent workspaces. Production accounts and gated cloud services remain unchanged.

| Workspace | Implemented experience | Free option |
| --- | --- | --- |
| Chat | Session-only conversation, prompt examples, response style, language preference, text export, optional browser speech input/read-aloud | On-device models (initial download, hardware-dependent); native browser AI if available |
| Characters | Original fictional personas, custom persona, bounded conversation and export | Same local model engine |
| Writing | Brainstorm, outline, draft, revise, continue, editable working document and export | Same local model engine |
| Compare | Same prompt to two selected models, sequential local inference, per-model results and elapsed times, stop and export | Choose two supported local models |
| Images | Procedural poster creator and browser-local photo editor; optional provider-backed image generation | Local design, editing and motion; AI inference requires an eligible provider key |

The design is inspired by the chat, creative, media and model-comparison workflows the owner referenced; it is original Veyra code, not a copy of their products. Model availability and compute limits vary. Veyra does not promise that all models are free, unrestricted, anonymous to their providers, or that replies are always correct.

## Privacy and cost

- Default chat/writing/compare is local. The selected model's weights are downloaded on first use and may remain in the browser's model cache. The user's device generates the text; the new workspace does not persist transcripts or media to Veyra storage. Close/reload or clear a workspace to discard its session content. Exports are deliberate local downloads.
- Hosted accounts retain their existing access and quota checks. Guest studio access does not grant a hosted inference entitlement. The provider connection requires explicit consent, a model ID and the user's own key where required; the key is held in session memory. Provider usage, data handling, and costs are their responsibility. No shared or third-party provider credentials are embedded.
- Browser microphone recognition and read-aloud are optional and may use the browser's own speech service; confirm before starting. Do not assume voice stays offline.
- Media editing runs on user-selected files locally. The procedural poster design is not generative AI inference. Optional paid image generation is not called by tests and should be verified using a deliberately authorized key and a benign prompt before advertising it as live.
- Do not disable provider protections or build unrestricted access claims. Existing account recovery and release hold remain unchanged.

## Next capabilities

Additional provider catalogs, live web research and saved libraries can build on the existing Veyra provider/agent/collection workspaces. Full hosted generative text-to-video, realtime character calls, interactive app generation and further media providers need independent integration, permission and cost verification. No fake token credits, balances or paid plans are enabled by this change.

## Responsive verification

The redesigned Local preview was exercised in headless Chromium at 1440×900, 1024×768, 390×844 and 320×720 across all seven tool pages (28 checks, no horizontal overflow). The desktop chat send button was visible without scrolling. Tested prompt presets, settings, clearing, custom character creation, writing stage selection, comparison configuration, local poster PNG export and mobile navigation without calling any inference provider.

## Classic chat appearance

Classic chat remains at `/?workspace=chat` with a minimal default backdrop, a single model selector in the composer, collapsible Tools and Library, optional prompt ideas and an on-demand workspace menu for temporary chat, cloud sign-in, status and the Cerberus partner link. Existing features, saved chats, provider access and user-selected wallpapers remain unchanged. Use Settings to choose a different background. Studio is still the default entry.
