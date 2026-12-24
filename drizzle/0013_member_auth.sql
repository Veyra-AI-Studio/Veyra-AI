CREATE TABLE member_accounts (
  id TEXT PRIMARY KEY,
  username TEXT NOT NULL UNIQUE,
  salt TEXT NOT NULL,
  hash TEXT NOT NULL,
  created INTEGER NOT NULL
);
CREATE TABLE member_sessions (
  token_hash TEXT PRIMARY KEY,
  owner TEXT NOT NULL,
  credential TEXT NOT NULL,
  expires INTEGER NOT NULL
);
CREATE INDEX member_sessions_owner ON member_sessions(owner);
CREATE INDEX member_sessions_expiry ON member_sessions(expires);
