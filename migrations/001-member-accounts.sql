BEGIN;
CREATE TABLE IF NOT EXISTS veyra_accounts.members (
 id text PRIMARY KEY CHECK (id ~ '^member_[a-f0-9]{32}$'),
 username text NOT NULL UNIQUE CHECK (username ~ '^[a-z0-9_-]{3,32}$'),
 salt text NOT NULL CHECK (salt ~ '^[a-f0-9]{32}$'),
 hash text NOT NULL CHECK (hash ~ '^[a-f0-9]{64}$'),
 created_at timestamptz NOT NULL DEFAULT now(),
 suspended_at timestamptz
);
CREATE TABLE IF NOT EXISTS veyra_accounts.sessions (
 token_hash text PRIMARY KEY CHECK (token_hash ~ '^[a-f0-9]{64}$'),
 member_id text NOT NULL REFERENCES veyra_accounts.members(id) ON DELETE CASCADE,
 expires_at timestamptz NOT NULL
);
CREATE INDEX IF NOT EXISTS member_sessions_owner_idx ON veyra_accounts.sessions(member_id, expires_at);
REVOKE ALL ON veyra_accounts.members, veyra_accounts.sessions FROM PUBLIC;
COMMIT;
