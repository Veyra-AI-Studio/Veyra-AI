CREATE TABLE readme_watches (
  id TEXT PRIMARY KEY,
  owner TEXT NOT NULL,
  repo TEXT NOT NULL,
  hours INTEGER NOT NULL CHECK(hours IN (1,24)),
  due INTEGER NOT NULL,
  paused INTEGER NOT NULL DEFAULT 0,
  lease TEXT,
  failures INTEGER NOT NULL DEFAULT 0,
  revision TEXT,
  log TEXT NOT NULL DEFAULT '[]',
  UNIQUE(owner,repo)
);
CREATE INDEX watch_due ON readme_watches(paused,due);
