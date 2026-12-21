CREATE TABLE agent_audit (
  seq INTEGER PRIMARY KEY,
  owner TEXT NOT NULL,
  at INTEGER NOT NULL DEFAULT (unixepoch()*1000),
  action TEXT NOT NULL
);
CREATE INDEX agent_audit_recent ON agent_audit(owner,seq DESC);
CREATE TRIGGER agent_audit_limit AFTER INSERT ON agent_audit BEGIN
  DELETE FROM agent_audit WHERE owner=NEW.owner AND seq IN (
    SELECT seq FROM agent_audit WHERE owner=NEW.owner ORDER BY seq DESC LIMIT -1 OFFSET 50
  );
END;
CREATE TRIGGER agent_created AFTER INSERT ON agent_profiles BEGIN
  INSERT INTO agent_audit(owner,action) VALUES(NEW.owner,'Profile created · calculator ' ||
    CASE NEW.calculator WHEN 1 THEN 'on' ELSE 'off' END || ' · UTC clock ' ||
    CASE NEW.clock WHEN 1 THEN 'on' ELSE 'off' END || ' · history ' ||
    CASE NEW.save_history WHEN 1 THEN 'on' ELSE 'off' END);
END;
CREATE TRIGGER agent_permissions AFTER UPDATE ON agent_profiles
WHEN OLD.calculator<>NEW.calculator OR OLD.clock<>NEW.clock OR OLD.save_history<>NEW.save_history BEGIN
  INSERT INTO agent_audit(owner,action) VALUES(NEW.owner,'Permissions saved · calculator ' ||
    CASE NEW.calculator WHEN 1 THEN 'on' ELSE 'off' END || ' · UTC clock ' ||
    CASE NEW.clock WHEN 1 THEN 'on' ELSE 'off' END || ' · history ' ||
    CASE NEW.save_history WHEN 1 THEN 'on' ELSE 'off' END);
END;
CREATE TRIGGER agent_removed AFTER DELETE ON agent_profiles BEGIN
  DELETE FROM agent_audit WHERE owner=OLD.owner;
END;
CREATE TRIGGER daily_added AFTER INSERT ON daily_tasks BEGIN
  INSERT INTO agent_audit(owner,action) VALUES(NEW.agent_key,'Daily AI task approved');
END;
CREATE TRIGGER daily_changed AFTER UPDATE OF paused ON daily_tasks WHEN OLD.paused<>NEW.paused BEGIN
  INSERT INTO agent_audit(owner,action) VALUES(NEW.agent_key,CASE NEW.paused WHEN 1 THEN 'Daily AI task paused' ELSE 'Daily AI task resumed' END);
END;
CREATE TRIGGER daily_removed AFTER DELETE ON daily_tasks BEGIN
  INSERT INTO agent_audit(owner,action) VALUES(OLD.agent_key,'Daily AI task deleted');
END;
CREATE TRIGGER watch_added AFTER INSERT ON readme_watches BEGIN
  INSERT INTO agent_audit(owner,action) VALUES(NEW.owner,'README checks enabled');
END;
CREATE TRIGGER watch_changed AFTER UPDATE OF paused ON readme_watches WHEN OLD.paused<>NEW.paused BEGIN
  INSERT INTO agent_audit(owner,action) VALUES(NEW.owner,CASE NEW.paused WHEN 1 THEN 'README checks paused' ELSE 'README checks resumed' END);
END;
CREATE TRIGGER watch_removed AFTER DELETE ON readme_watches BEGIN
  INSERT INTO agent_audit(owner,action) VALUES(OLD.owner,'README checks deleted');
END;
CREATE TRIGGER draft_approved AFTER INSERT ON readme_publications BEGIN
  INSERT INTO agent_audit(owner,action) VALUES(NEW.owner,'Draft PR approved');
END;
CREATE TRIGGER draft_recorded AFTER UPDATE OF pr_number ON readme_publications
WHEN NEW.pr_number IS NOT NULL AND OLD.pr_number IS NULL BEGIN
  INSERT INTO agent_audit(owner,action) VALUES(NEW.owner,'Draft PR confirmed');
END;
