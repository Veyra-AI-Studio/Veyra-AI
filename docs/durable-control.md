# Durable hosted identity and provider-test budgets (preview)

The free Render filesystem is ephemeral. Having `DB_*` environment variables
present does not make SQLite persistent. This opt-in storage backend keeps
member accounts, session hashes and hosted-test budget counters in PostgreSQL.
Other workspace data, including agent history, billing records, settings in the
SQLite database, and other API rate limits remain local. This is an incremental
migration, not a complete durable workspace. Do not use it to claim all data is
preserved or enable public registration.

## Before deployment

- Keep the live preview and production unchanged while inspecting and backing
  up any existing data. The free Render tier has no interactive shell; a new
  deploy can destroy local SQLite data. This change does not recover files that
  were already erased and does not automatically transfer existing SQLite rows.
- Use a dedicated PostgreSQL database/role for staging if possible. If the
  operator explicitly approves sharing a database, provision a separate schema
  like `veyra_preview` owned by the preview service role. Never reuse the admin
  service's `veyra_control` schema or give the preview role access to unrelated
  records. The schema must already exist; the app only creates three tables in
  that schema, transactionally. Use restricted credentials, verify TLS with the
  provider CA, and keep them private. The app does not read other schemas.
- Stop registration and hosted testers before migration. Preserve existing
  member IDs, password hashes, sessions and outstanding quotas before switching.
  For disposable preview data the operator may instead explicitly approve a new
  empty schema and reverify tester account ownership. Do not let a new account
  claim an allowlisted former username.
- Set these names in the preview only. Do not overwrite existing secret values:
  `DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USER`, `DB_PASSWORD`, `DB_SSL=true`,
  `DB_CA_CERT` (the actual trusted PEM certificate), `VEYRA_CONTROL_SCHEMA=veyra_preview`,
  and `VEYRA_DURABLE_CONTROL=true`. No `sslmode=disable` or insecure TLS fallback.
  Keep provider spend caps in effect. The application will fail startup if the
  opted-in database cannot be initialized; it never silently returns to SQLite.
- Hosted provider test routes on Render reject requests until the durable
  storage backend is enabled. Existing local development tests remain available.
  This protects the explicit hosted-test budgets, not all other operator-funded
  normal chat/agent features, which have their own independent usage controls.

## Verification

`node --test storage/postgres-control.test.mjs` executes PostgreSQL SQL on an
embedded PGlite engine, reopens a database, confirms existing member records,
revocable sessions, and per-user provider test quota survival, and checks that
an unrelated namespace is unchanged. It does not verify your external database
credentials, TLS endpoint, backups, multiple live clients, or provider inference.

Before declaring success, use a separate disposable preview with verified TLS,
register an approved synthetic user, check authentication and hosted-test budget
accounting with a mock provider, restart, and repeat using the same account and
budget. Test failure paths and account isolation with no actual paid calls.
