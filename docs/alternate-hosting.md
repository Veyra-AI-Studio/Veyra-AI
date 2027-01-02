# Host Veyra outside Render

Veyra's hosted backend is a standard Node.js 24+ HTTP server with a Dockerfile. It does not require Render. The browser-only Local ZIP and static marketing site are not substitutes for the authenticated Node backend.

## Choose a preview host

| Host | Why consider it | What to verify first |
| --- | --- | --- |
| [Altare Free](https://altare.gg/en/help/getting-started/free-package) | Free plan advertises 4 GB RAM, 1.25 shared cores, 15 GB disk, no card and no idle sleep. | There is only one free application slot. Do not replace a running Lavalink node or another existing application. Confirm available capacity, HTTPS and durable storage. |
| [Railway Free](https://docs.railway.com/pricing/free-plan) | GitHub and Dockerfile deployments with a generated HTTPS domain. | Verify current usage allowance, 512 MB service RAM limit, sleeping rules and volume availability. A preview can stop when credits are exhausted. |
| [Northflank Sandbox](https://northflank.com/pricing) | Docker-compatible sandbox services. | A payment method is required; do not provision paid capacity. |

These are candidate hosts, not confirmed deployments. Plan terms checked January 1, 2027; verify the actual account's allowance before creating anything. Keep the current Render service intact while testing an isolated alternative.

## Altare or any Node application host

1. Create a **new preview app**, only if a free/unoccupied slot exists. Select the reviewed source commit in this repository.
2. Choose Node.js 24 or newer, install with `npm ci --no-audit --no-fund`, build with `npm run build`, start with `npm start`. For a Docker-capable host, prefer the existing [Dockerfile](../Dockerfile) and its standard port 3000.
3. Set `HOST=0.0.0.0`. Use the host's assigned `PORT` (or 3000 where fixed). After assigning the host's public HTTPS address, set `PUBLIC_URL` to its exact origin, without a path. The application uses that origin for cookies and request validation.
4. Keep auto-deploy disabled while testing. Set a fresh preview-only `USERS_JSON` admin credential in the host's secret/environment manager. Do not share a password or a provider key in code, chat, or deployment logs.
5. Keep registration closed and server-funded inference/Stripe/Render hooks unset for the initial smoke test. The public directory can be browsed without a key; on-device models do not require server-funded inference. See [Altare App Hosting](https://docs.altare.gg/apps) and [Docker app hosting](https://docs.altare.gg/apps/docker).

## Railway or another Dockerfile host

Create a new service using GitHub and the repository Dockerfile. Use the platform-assigned port, generate a public HTTPS domain, set the same private environment values, and use `/api/config` as a lightweight public startup check (HTTP 200 with guest scope). Do not enable a paid upgrade or expose a database port publicly. [Railway deployment documentation](https://docs.railway.com/deploy/deployments) and [volume documentation](https://docs.railway.com/reference/volumes) describe these controls.

For durable workspace state, the runtime must have a writable persistent volume at `/app/data` (Docker) or the application's `data/` directory. Verify permissions for the Docker non-root `node` user before relying on the volume. Do not run the container as root simply to work around a volume-permission error. An ephemeral service is suitable only for disposable preview tests.

## Database and acceptance checks

Aiven PostgreSQL is optional and **does not migrate the whole workspace**. For a durable-account preview, provision a new isolated schema and least-privileged DB role; use the existing `.env.example` variables `VEYRA_DURABLE_CONTROL=true`, `VEYRA_CONTROL_SCHEMA`, `DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USER`, `DB_PASSWORD`, `DB_SSL=true`, and `DB_CA_CERT`. The code requires verified TLS. Never reuse a live schema or copy production secrets into a disposable preview.

Before changing production traffic:

- Check HTTPS, `/api/config`, the public homepage, and Studio's default route.
- Verify sign-in/sign-out, isolated preview invitation and revocable session behavior using test accounts only.
- Check that the SQLite volume remains writable and data survives a deliberate preview restart/redeploy; check Postgres account persistence separately if enabled.
- Verify guest inference entitlements and user-key consent before enabling any paid integration.
- Back up and verify restoration of production SQLite and any PostgreSQL control schema separately. Review deployment/rollback and user-data migration requirements. Do not change DNS or switch the Local app's canonical Cloud link until the new host is approved and verified.

No production migration or alternate-host account creation is implied by this guide.
