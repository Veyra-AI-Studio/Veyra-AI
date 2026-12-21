# Veyra AI 1.7.0 beta 10

When configured by the operator, allow one fallback to a tool-capable OpenRouter model for an overloaded first OpenAI request. Consent applies only to this run. Temporary runs stay on OpenAI. Configure per-run estimates and provider rates as documented in README.

All 41 tests and integration checks passed. Provider errors, credentials, consent and budget boundaries were tested with mocks. Pricing estimates are not guaranteed billing caps.

This source prerelease includes earlier agent betas. Back up the data volume first. On Node 24 run npm ci, npm run check and npm start. See README for setup and limitations.
