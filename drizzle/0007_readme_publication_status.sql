ALTER TABLE readme_publications ADD COLUMN head_sha TEXT;
ALTER TABLE readme_publications ADD COLUMN base_ref TEXT;
ALTER TABLE readme_publications ADD COLUMN recovered INTEGER NOT NULL DEFAULT 0 CHECK (recovered IN (0,1));
