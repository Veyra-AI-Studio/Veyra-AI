CREATE TABLE daily_tasks (
  id TEXT PRIMARY KEY,
  owner TEXT NOT NULL,
  agent_key TEXT NOT NULL,
  prompt TEXT NOT NULL,
  due INTEGER NOT NULL,
  paused INTEGER NOT NULL DEFAULT 0,
  lease TEXT,
  output TEXT,
  log TEXT NOT NULL DEFAULT '[]'
);
CREATE INDEX daily_due ON daily_tasks(paused,due);
CREATE INDEX daily_owner ON daily_tasks(owner,agent_key);
