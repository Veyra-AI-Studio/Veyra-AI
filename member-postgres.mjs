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
 const result=await pool.query('SELECT id,username,salt,hash FROM veyra_accounts.members WHERE username=$1',[username]);
 return result.rows[0];
}
