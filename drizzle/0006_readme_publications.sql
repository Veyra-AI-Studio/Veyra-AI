CREATE TABLE readme_publications (
  owner TEXT NOT NULL,
  id TEXT NOT NULL,
  repo TEXT NOT NULL,
  branch TEXT NOT NULL,
  created INTEGER NOT NULL,
  pr_number INTEGER,
  PRIMARY KEY(owner,id)
);
CREATE INDEX readme_publish_recent ON readme_publications(owner,created DESC);
