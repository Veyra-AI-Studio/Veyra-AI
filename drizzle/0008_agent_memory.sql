CREATE TABLE agent_memory (
  owner TEXT PRIMARY KEY NOT NULL,
  note TEXT NOT NULL CHECK (length(note) BETWEEN 1 AND 1000)
);
