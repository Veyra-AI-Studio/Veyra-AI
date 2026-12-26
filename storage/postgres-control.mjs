// Durable storage for the hosted identity and provider test budgets. Other
// workspace data remains in the existing SQLite database; do not advertise this
// as a complete workspace migration. No connection is made unless opted in.
export function controlConfig(env) {
  if (env.VEYRA_DURABLE_CONTROL !== 'true') return null;
  const schema = env.VEYRA_CONTROL_SCHEMA;
  const host = env.DB_HOST, port = Number(env.DB_PORT || 5432);
  if (!/^veyra_[a-z][a-z0-9_]{0,42}$/.test(schema || '') || schema === 'veyra_control' ||
      typeof host !== 'string' || !/^[a-zA-Z0-9.-]+$/.test(host) || !Number.isInteger(port) || port < 1 || port > 65535 ||
      !env.DB_NAME || !env.DB_USER || !env.DB_PASSWORD || !['true','require','verify-full'].includes(env.DB_SSL) ||
      !env.DB_CA_CERT?.includes('-----BEGIN CERTIFICATE-----')) {
    throw new Error('Durable control requires a dedicated Veyra schema, database credentials and verified TLS CA.');
  }
  return { schema, connection: { host, port, database: env.DB_NAME, user: env.DB_USER, password: env.DB_PASSWORD,
    ssl: { rejectUnauthorized: true, ca: env.DB_CA_CERT.replace(/\\n/g, '\n') },
    max: 4, connectionTimeoutMillis: 5000, idleTimeoutMillis: 30_000, statement_timeout: 5000 } };
}

// Query facade takes a pg Pool-compatible object; the migration is namespaced
// and transactional. Never interpolate arbitrary identifiers or credentials.
export async function createPostgresControl(pool, schema) {
  if (!/^veyra_[a-z][a-z0-9_]{0,42}$/.test(schema || '') || schema === 'veyra_control') throw new Error('Invalid dedicated Veyra schema.');
  const s = `"${schema}"`;
  const members = `${s}.member_accounts`, sessions = `${s}.member_sessions`, quotas = `${s}.hosted_test_quota`;
  async function transaction(fn) {
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      const result = await fn(client);
      await client.query('COMMIT');
      return result;
    } catch (error) {
      await client.query('ROLLBACK').catch(() => {});
      throw error;
    } finally { client.release(); }
  }
  await transaction(async db => {
    // Serialize concurrent initializations for this schema, not other tenants.
    await db.query('SELECT pg_advisory_xact_lock(hashtext($1))', [schema]);
    // Provision the dedicated schema explicitly before opt-in. Never create a
    // schema or acquire privileges automatically on a shared database.
    const namespace = await db.query('SELECT to_regnamespace($1) AS namespace', [schema]);
    if (!namespace.rows[0]?.namespace) throw new Error('Dedicated control schema does not exist.');
    await db.query(`CREATE TABLE IF NOT EXISTS ${members} (id TEXT PRIMARY KEY, username TEXT UNIQUE NOT NULL, salt TEXT NOT NULL, hash TEXT NOT NULL, created BIGINT NOT NULL)`);
    await db.query(`CREATE TABLE IF NOT EXISTS ${sessions} (token_hash TEXT PRIMARY KEY, owner TEXT NOT NULL, credential TEXT NOT NULL, expires BIGINT NOT NULL)`);
    await db.query(`CREATE INDEX IF NOT EXISTS member_sessions_owner ON ${sessions}(owner)`);
    await db.query(`CREATE INDEX IF NOT EXISTS member_sessions_expiry ON ${sessions}(expires)`);
    await db.query(`CREATE TABLE IF NOT EXISTS ${quotas} (key TEXT PRIMARY KEY, period BIGINT NOT NULL, used INTEGER NOT NULL CHECK (used >= 0))`);
  });
  const first = async (sql, args) => (await pool.query(sql, args)).rows[0] ?? null;
  return {
    memberById: id => first(`SELECT id,username,salt,hash FROM ${members} WHERE id=$1`, [id]),
    memberByName: name => first(`SELECT id,username,salt,hash FROM ${members} WHERE username=$1`, [name]),
    session: token => first(`SELECT owner,credential,expires FROM ${sessions} WHERE token_hash=$1`, [token]),
    createMember: (id, name, salt, hash, created) => transaction(async db => {
      // Preserve the 100-member cap even with concurrent registrations.
      await db.query(`LOCK TABLE ${members} IN SHARE ROW EXCLUSIVE MODE`);
      const r = await db.query(`INSERT INTO ${members} (id,username,salt,hash,created) SELECT $1,$2,$3,$4,$5 WHERE (SELECT count(*) FROM ${members})<100 ON CONFLICT DO NOTHING`, [id,name,salt,hash,created]);
      return r.rowCount === 1;
    }),
    startSession: (previous, owner, credential, token, now, expires) => transaction(async db => {
      await db.query(`LOCK TABLE ${sessions} IN SHARE ROW EXCLUSIVE MODE`);
      if (previous) await db.query(`DELETE FROM ${sessions} WHERE token_hash=$1`, [previous]);
      await db.query(`DELETE FROM ${sessions} WHERE expires<=$1`, [now]);
      await db.query(`DELETE FROM ${sessions} WHERE owner=$1 AND token_hash IN (SELECT token_hash FROM ${sessions} WHERE owner=$1 ORDER BY expires DESC, token_hash DESC OFFSET 9)`, [owner]);
      await db.query(`INSERT INTO ${sessions} (token_hash,owner,credential,expires) VALUES($1,$2,$3,$4)`, [token,owner,credential,expires]);
    }),
    revokeSession: token => pool.query(`DELETE FROM ${sessions} WHERE token_hash=$1`, [token]),
    quotaUsed: async (key, period) => {
      if (!Number.isSafeInteger(period) || period < 0) throw new Error('Invalid quota period.');
      const row = await first(`SELECT used FROM ${quotas} WHERE key=$1 AND period=$2`, [key,period]);
      const used = row?.used ?? 0;
      if (!Number.isSafeInteger(used) || used < 0) throw new Error('Invalid quota counter.');
      return used;
    },
    reserve: async (key, period, amount, limit) => {
      if (![period, amount, limit].every(Number.isSafeInteger) || period < 0 || amount < 1 || amount > limit) return false;
      const row = await first(`INSERT INTO ${quotas} AS q (key,period,used) VALUES($1,$2,$3)
        ON CONFLICT(key) DO UPDATE SET used=CASE WHEN q.period=excluded.period THEN q.used+excluded.used ELSE excluded.used END,
          period=excluded.period WHERE q.period<excluded.period OR (q.period=excluded.period AND q.used+excluded.used<=$4)
        RETURNING used`, [key,period,amount,limit]);
      return !!row && row.used <= limit;
    },
  };
}

export async function connectPostgresControl(env) {
  const config = controlConfig(env);
  if (!config) return null;
  const { Pool } = await import('pg');
  const pool = new Pool(config.connection);
  // Never log the driver's details, which can include infrastructure identifiers.
  pool.on('error', () => console.error('Durable control database connection interrupted.'));
  try { return await createPostgresControl(pool, config.schema); }
  catch { await pool.end().catch(() => {}); throw new Error('Durable control database unavailable; refusing to use temporary storage.'); }
}
