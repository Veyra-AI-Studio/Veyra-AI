# Provider testing: Local and Render

## Two separate ways to connect

- **Veyra Local:** use on-device models without an API key, or use the Connect panel to enter an API key that belongs to you. A personal provider can bill its own account. Local keys are kept in the current browser session, not embedded into the downloadable executable or transferred to the Render workspace. Browser connectivity may vary by provider.
- **Veyra Cloud (test workspace):** a designated signed-in tester may send a small explicit test request to a server-configured model. The operator stores the provider's key on Render, not in the visitor's browser. The tester chooses from an operator-approved model list; the server validates the selection and uses its fixed provider endpoint. This is a separate test panel, not an entitlement upgrade or a new agent capability.

## Configure the Render preview service

1. Open [Veyra Auth Preview](https://dashboard.render.com/web/srv-dcm6j9ajnfac73cl1g40) in your own Render account. Do not change the production service to test experimental providers.
2. Under **Environment**, add only the provider secrets and non-secret configuration that you need. Follow [Render's environment-variable instructions](https://render.com/docs/configure-environment-variables). Do not overwrite an existing key with a blank template value; don't place a real key into Git, chat, screenshots, or any browser-delivered file.
3. Choose **Save only** until an approved build is ready. Saving and deploying may restart the instance; preserve the database before redeploying.
4. Configure an exact, comma-separated list of approved tester usernames and provider IDs. Merely having a key is not permission to use it. Keep public self-registration disabled or invitation-restricted until storage, abuse prevention, and account recovery are ready.
5. In each provider dashboard, set the lowest supported project spend or usage cap and pick a text model with published pricing. Disable automatic recharge and paid fallback if the provider supports them.

The hosted test flow requires explicit provider credential, model allowlisting and a conservative maximum-cost estimate for each request. On Render it also requires the opt-in [durable control database](durable-control.md); requests fail closed without it. Application quota accounting is a reservation, not a billing guarantee; provider-side controls are still essential, especially with Render's ephemeral SQLite storage.

### Environment variable checklist

Use a separate testing project/key at each provider. Create a tester's account first and verify its ownership before entering their exact username. Leave the allowlists empty to disable hosted testing.

```dotenv
# Comma-separated exact approved usernames and permitted provider IDs:
VEYRA_HOSTED_TEST_USERS=
VEYRA_HOSTED_TEST_PROVIDERS=
```

Each selected provider also needs three values: a private API key, a model identifier from its documentation or dashboard, and its conservative per-request cost ceiling in millionths of a US dollar. A cost of 10,000 microdollars means $0.01. Even for a zero-price model the reservation must be positive (a value of 1 is acceptable only when the configured model's cost is actually $0). Do not copy an example cost to a model without confirming its price and token limits.

| Provider ID | Credential | Pinned model | Cost reservation |
| --- | --- | --- | --- |
| openai | `OPENAI_API_KEY` | `OPENAI_TEST_MODEL` | `OPENAI_TEST_MAX_COST_MICROS` |
| openrouter | `OPENROUTER_API_KEY` | `OPENROUTER_MODEL` | `OPENROUTER_TEST_MAX_COST_MICROS` |
| groq | `GROQ_API_KEY` | `GROQ_MODEL` | `GROQ_TEST_MAX_COST_MICROS` |
| gemini | `GEMINI_API_KEY` | `GEMINI_MODEL` | `GEMINI_TEST_MAX_COST_MICROS` |
| anthropic | `ANTHROPIC_API_KEY` | `ANTHROPIC_MODEL` | `ANTHROPIC_TEST_MAX_COST_MICROS` |
| deepseek | `DEEPSEEK_API_KEY` | `DEEPSEEK_MODEL` | `DEEPSEEK_TEST_MAX_COST_MICROS` |
| mistral | `MISTRAL_API_KEY` | `MISTRAL_MODEL` | `MISTRAL_TEST_MAX_COST_MICROS` |
| cerebras | `CEREBRAS_API_KEY` | `CEREBRAS_MODEL` | `CEREBRAS_TEST_MAX_COST_MICROS` |
| sambanova | `SAMBANOVA_API_KEY` | `SAMBANOVA_MODEL` | `SAMBANOVA_TEST_MAX_COST_MICROS` |
| nvidia | `NVIDIA_API_KEY` | `NVIDIA_MODEL` | `NVIDIA_TEST_MAX_COST_MICROS` |
| together | `TOGETHER_API_KEY` | `TOGETHER_MODEL` | `TOGETHER_TEST_MAX_COST_MICROS` |
| cohere | `COHERE_API_KEY` | `COHERE_MODEL` | `COHERE_TEST_MAX_COST_MICROS` |
| cloudflare | `CLOUDFLARE_ACCOUNT_ID`, `CLOUDFLARE_API_TOKEN` | `CLOUDFLARE_MODEL` | `CLOUDFLARE_TEST_MAX_COST_MICROS` |

For OpenRouter, select only concrete model IDs (such as an eligible `:free` model), not an automatic routing or fallback alias. Perplexity is not enabled in this test panel; its current Agent API requires a separate adapter and search-cost controls. Hugging Face tokens are for model discovery, not this hosted chat endpoint.

Test caps are 2 requests per minute and 5 per UTC day for each tester, 25 per UTC day across all testers, with reserved cost ceilings of $0.05/tester/day and $0.25/all testers/day. Input is limited to 4 KiB and the configured provider is asked for at most 512 output tokens. Existing cloud quotas also apply; an unsuccessful request consumes its reservation. Limits depend on durable quota storage and correct pricing configuration.

## Test without exposing secrets

- Confirm a signed-out visitor and an unapproved member cannot access the hosted test endpoint.
- An approved member opens Settings → Connect → Hosted test access, chooses a configured company and model version, and deliberately submits a small non-sensitive prompt. The response should appear in the panel without exposing the operator's key.
- Check that unknown providers are rejected, unlisted models and mismatched provider/model selections are rejected, and exceeding quotas returns an appropriate message without a provider request.
- In Veyra Local, confirm switching back to on-device mode and disconnecting a personal key works. No local key should be sent to Veyra Cloud.
- Test providers individually with expendable test credits only after the operator explicitly enables the provider. Never run a real paid inference just to check a configuration without authorization.

Review provider-specific data handling, trial restrictions, and rate limits before using a shared provider or making this available to a public audience.

### Enable multiple model versions per company

Set the optional `PREFIX_TEST_MODELS` variable for any supported provider to a comma-separated list of up to ten exact, administrator-approved text model IDs. When omitted, the original singular model variable works unchanged. An explicit empty, invalid, or overlong list disables that provider. A multi-model request must specify an exact allowed model; an omitted model is accepted only for a single configured version. The provider key is unchanged, and quotas apply across all versions and providers. Set the provider's `*_TEST_MAX_COST_MICROS` to a conservative upper bound covering the most expensive enabled model; the service will not automatically discover, enable, or route to other models.

For example, after verifying that each NVIDIA model is available to your key and the preview terms permit your testing:

```dotenv
NVIDIA_TEST_MODELS=nvidia/nemotron-3.5-lightning-30b-a3b,poolside/laguna-xs-2.1,nvidia/nemotron-3.5-super-vl-120b-a12b
```

The list replaces `NVIDIA_MODEL` for hosted testing only. See [Laguna XS 2.1](https://docs.api.nvidia.com/nim/reference/poolside-laguna-xs-2-1-infer) and [Nemotron 3.5 Super](https://docs.api.nvidia.com/nim/reference/nvidia-nemotron-3_5-super-vl-120b-a12b-infer). These examples have not been tested against a live account. Free endpoint trials are development/testing only and subject to eligibility, quota and model availability.

### NVIDIA NIM preview endpoints

Use the [NVIDIA API catalog](https://build.nvidia.com/models?filters=nimType%3Anim_type_preview) to choose a text-chat model and obtain an NVIDIA Developer API key. NVIDIA's free endpoints are for development/testing, not production. For example, the [Nemotron 3.5 Lightning API reference](https://docs.api.nvidia.com/nim/reference/nvidia-nemotron-3-5-lightning-30b-a3b-infer) documents `nvidia/nemotron-3.5-lightning-30b-a3b`. Verify it is available to your key and suitable for the existing chat adapter before setting `NVIDIA_MODEL`. Set `NVIDIA_API_KEY` and a conservative positive `NVIDIA_TEST_MAX_COST_MICROS` reservation in the private Render environment, then allowlist `nvidia` and your approved tester usernames. The reservation is not a billing guarantee. Never put the key in browser code or GitHub. The Settings → Connect → Hosted test access section offers the NVIDIA test selector only to configured testers; the catalog link is informational.
