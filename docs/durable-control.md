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
  member IDs and password hashes, reconcile outstanding quotas, and require
  fresh login: do not import old sessions or reset spending counters to zero.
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

## Legacy SQLite account recovery preflight

The legacy hosted member schema in `drizzle/0013_member_auth.sql` uses
`id, username, salt, hash, created`. The current PostgreSQL member table has
the same fields and compatible scrypt credential derivation; existing passwords
do not need to be exposed or rehashed. This is **account-only recovery**, not
a whole-workspace migration or production cutover.

The production source stores SQLite in `data/veyra.sqlite` in WAL mode.
On a free Render web service with no supported shell or persistent disk, a
consistent database snapshot may not be obtainable. Do not restart, redeploy,
invent a network export route, copy just the live SQLite main file, or treat
an empty replacement schema as recovery. If no authorized backup exists, stop
and record that account recovery cannot be proven. Obtain explicit approval
before an account reset or a different hosting/storage plan.

If an authorized, consistent SQLite backup **already exists**, keep it offline
in access-restricted encrypted storage. Capture provenance, exact source commit,
timestamp, account count, and backup checksum separately; ensure the snapshot
was obtained using SQLite's supported online backup procedure or while the
source was safely stopped. Copying only the main file while WAL is active can silently miss newer transactions.
Prepare and verify a standalone snapshot in DELETE journal mode on a private
copy, not by modifying the active source database. Do not remove WAL/SHM files
from an active database to make preflight pass.

On a trusted local computer with Node 24 and the pinned development dependencies
installed, prepare a private JSON file containing **only** the verified current
configured account names, not passwords, API keys or the full `USERS_JSON`
value. An explicit empty list is appropriate only if no configured identities
exist. Use synthetic names for a rehearsal. Then run:

```sh
node scripts/preflight-member-recovery.mjs /private/offline-backup.sqlite /private/configured-names.json
```

The command opens the supplied SQLite snapshot read-only; checks the expected
schema, journal mode, integrity, member cap, canonical IDs, usernames and hash
formats; rejects duplicate identities and configured/reserved-name collisions;
then imports only those five fields into a fresh in-memory PostgreSQL engine,
using a transaction and exact row verification. It checks the target member,
session and quota tables are empty before import. It prints only an aggregate
member count or a redacted failure, never identities, salts, hashes or paths.
No database connection credentials or network access are used. There is no
automatic export, remote import, database provisioning, source deletion or
persistent recovery output. A passed preflight is not a proof of live recovery
or snapshot freshness.

The isolated import helper accepts only an explicitly provisioned
`veyra_recovery_*` schema and refuses a nonempty target: accounts, old session
hashes and outstanding quota records cannot be overwritten. Before any
authorized external recovery, use a separate, empty database and restricted
role with verified TLS, validate a synthetic login and restart, and reconcile
account ownership and resets against the latest available backup. The helper
does not transfer old sessions or quota counters; require fresh login and
keep all hosted inference/testing disabled until authoritative spending
records are reconciled. Run isolated restore verification before any service
switch. Existing SQLite workspace data, including chats/agent history, local
billing and settings, is not read or copied by this tool. Those records need
their own backup, migration and retention plan.

`node --test storage/member-recovery.test.mjs` uses exclusively synthetic
legacy SQLite and embedded PostgreSQL data to verify unchanged source bytes,
format/collision checks, fresh login after reopen, rejected old sessions,
namespace isolation, nonempty-target refusal, all-or-nothing rollback, and
aggregate-only CLI output redaction.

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

## Backup and recovery rehearsal

The automated backup test creates two separate embedded PostgreSQL instances
with exclusively synthetic identities and quota records, archives one, restores
into the other, and confirms the restored snapshot is independent of its source.
It also demonstrates that recovery from an older snapshot can resurrect revoked
sessions and omit later budget reservations. This is a local restore rehearsal,
not evidence that the hosting provider has a usable production backup.

For a real recovery drill, use a restricted operator account and a **separate,
empty recovery database** with verified TLS. Do not copy all schemas from a shared
database or restore over the live database. Disable registration and hosted
inference/testing before the drill; account passwords and session hashes are
sensitive even in backups. Use the provider's encrypted, access-controlled
backup workflow or a schema-specific logical backup. Consult the official
[PostgreSQL pg_dump guide](https://www.postgresql.org/docs/current/app-pgdump.html),
[pg_restore guide](https://www.postgresql.org/docs/current/app-pgrestore.html)
and [Aiven backup guidance](https://aiven.io/docs/products/postgresql/howto/create-manual-backups).
Confirm current plan and retention before provisioning anything; managed restore
may require a new billable service.

1. Confirm the source database, role, schema, TLS, and backup timestamp. Back up
   only the dedicated Veyra application schema, not the admin control schema.
   Keep credentials out of command arguments, logs, GitHub and chat.
2. Verify the encrypted archive and keep it in restricted storage. Restore into
   a newly provisioned disposable database using a dedicated role; do not use
   options that drop objects in the existing application database.
3. With synthetic test accounts, verify login, password hashes, member isolation,
   quota records, and database restart. Never let a recovered session remain
   valid: invalidate all restored member sessions in the recovery environment
   before switching traffic. Later revocations and password resets may be lost;
   verify current account ownership and reconcile changes before allowing login.
4. Recover hosted inference budgets from authoritative billing/usage logs.
   If usage cannot be reconciled, keep hosted testing and server-funded inference
   disabled through at least the next applicable quota reset. Do not replenish
   quotas based on an old snapshot. Keep public registration closed.
5. Record the backup timestamp, exact tested application commit, restore result,
   recovery point/time, and remaining SQLite-data limitations. Obtain explicit
   approval before changing production database credentials or routes.

No automated test reads or writes real hosted member records, downloads provider
backups, or provisions a billable database.
