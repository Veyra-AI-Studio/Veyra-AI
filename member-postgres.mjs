import {createHash} from 'node:crypto';

// Pool is injected by the hosted backend. No admin credentials are needed.
export async function registerMember(pool,{id,username,salt,hash,invite}) {
 if(typeof invite!=='string'||! /^[A-Za-z0-9_-]{43}$/.test(invite)) return false;
 const digest=createHash('sha256').update(invite).digest();
 const client=await pool.connect();
 try {
  await client.query('BEGIN');
  const result=await client.query('SELECT veyra_control.redeem_invite($1) AS id',[digest]);
  if(!result.rows[0]?.id){await client.query('ROLLBACK');return false;}
  await client.query('INSERT INTO veyra_accounts.members(id,username,salt,hash) VALUES($1,$2,$3,$4)',[id,username,salt,hash]);
  await client.query('COMMIT');
  return true;
 } catch(error) {
  await client.query('ROLLBACK');
  if(error.code==='23505') return false;
  throw error;
 } finally {client.release();}
}

export async function findMember(pool,username) {
 const result=await pool.query('SELECT id,username,salt,hash FROM veyra_accounts.members WHERE username=$1 AND suspended_at IS NULL',[username]);
 return result.rows[0];
}

export async function createMemberSession(pool,memberId,tokenHash,expiresAt) {
 const result=await pool.query(
 'INSERT INTO veyra_accounts.sessions(token_hash,member_id,expires_at) SELECT $1,id,$3 FROM veyra_accounts.members WHERE id=$2 AND suspended_at IS NULL RETURNING member_id',
 [tokenHash,memberId,expiresAt]);
 return result.rowCount===1;
}

export async function lookupMemberSession(pool,tokenHash) {
 const result=await pool.query(
 'SELECT m.id,m.username FROM veyra_accounts.sessions s JOIN veyra_accounts.members m ON m.id=s.member_id WHERE s.token_hash=$1 AND s.expires_at>now() AND m.suspended_at IS NULL',
 [tokenHash]);
 return result.rows[0];
}

export async function revokeMemberSession(pool,tokenHash) {
 await pool.query('DELETE FROM veyra_accounts.sessions WHERE token_hash=$1',[tokenHash]);
}

export async function purgeExpiredSessions(pool) {
 await pool.query('DELETE FROM veyra_accounts.sessions WHERE expires_at<=now()');
}
