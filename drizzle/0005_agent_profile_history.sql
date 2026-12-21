CREATE TABLE agent_profiles (
  owner TEXT PRIMARY KEY NOT NULL,
  name TEXT NOT NULL,
  calculator INTEGER NOT NULL CHECK (calculator IN (0, 1)),
  clock INTEGER NOT NULL CHECK (clock IN (0, 1)),
  save_history INTEGER NOT NULL CHECK (save_history IN (0, 1))
);
CREATE TABLE agent_runs (
  owner TEXT NOT NULL,
  id TEXT NOT NULL,
  started INTEGER NOT NULL,
  finished INTEGER,
  status TEXT NOT NULL CHECK (status IN ('running','completed','blocked','step-limit','cancelled','failed')),
  tools TEXT NOT NULL DEFAULT '[]',
  PRIMARY KEY (owner, id)
);
CREATE INDEX agent_runs_recent ON agent_runs(owner, started DESC, id DESC);
