// No service credentials, network calls, exports or persistent database writes.
// Both arguments must be operator-supplied private local files.
import { readFileSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';
import { readLegacyMemberSnapshot, importLegacyMembersIntoRecovery, RecoveryError } from '../storage/member-recovery.mjs';

let db;
try {
  if (process.argv.length !== 4) throw new RecoveryError('Usage: node scripts/preflight-member-recovery.mjs <offline-snapshot.sqlite> <configured-names.json>');
  const configured = JSON.parse(readFileSync(process.argv[3],'utf8'));
  const rows = readLegacyMemberSnapshot(process.argv[2],configured);
  db = await PGlite.create();
  await db.exec('CREATE SCHEMA veyra_recovery_offline');
  const query = async (sql,args) => {
    const r=await db.query(sql,args);
    return {rows:r.rows,rowCount:r.affectedRows ?? r.rows.length};
  };
  const pool={query,connect:async()=>({query,release(){}})};
  const {memberCount}=await importLegacyMembersIntoRecovery(pool,'veyra_recovery_offline',rows,configured);
  console.log(`Offline rehearsal passed: ${memberCount} member record(s) verified; zero sessions or quotas imported. No live data was changed.`);
} catch (error) {
  console.error(error instanceof RecoveryError ? error.message : 'Offline preflight failed. Verify the snapshot and configured-account name list.');
  process.exitCode=1;
} finally { await db?.close(); }
