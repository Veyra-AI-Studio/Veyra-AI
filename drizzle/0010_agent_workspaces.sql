ALTER TABLE agent_profiles ADD COLUMN workspace_user TEXT;
ALTER TABLE agent_profiles ADD COLUMN repo TEXT;
CREATE INDEX agent_workspaces ON agent_profiles(workspace_user);
