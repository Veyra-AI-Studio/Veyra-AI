import {readFile} from 'node:fs/promises';
import {hostedMemberPool} from '../member-pool.mjs';
let pool;
try {
 pool=await hostedMemberPool(process.env);
 if(!pool) throw Error('PostgreSQL mode required');
 const {rows:[p]}=await pool.query(`SELECT current_user AS role,
 has_function_privilege(current_user,'veyra_control.redeem_invite(bytea)','EXECUTE') AS redeem,
 has_table_privilege(current_user,'veyra_control.invites','SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER') AS invites,
 has_table_privilege(current_user,'veyra_control.audit_events','SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER') AS audit,
 pg_has_role(current_user,'veyra_app','MEMBER') AS admin`);
 if(p.role!=='veyra_public'||!p.redeem||p.invites||p.audit||p.admin) throw Error('Permission preflight failed');
 const client=await pool.connect();
 try {await client.query(await readFile(new URL('../migrations/001-member-accounts.sql',import.meta.url),'utf8'));}
 catch(e){await client.query('ROLLBACK');throw e;}finally{client.release();}
 console.log('Member migration and permission preflight passed');
} catch(e){console.error('Member migration failed',/^[A-Z0-9]{5}$/.test(e.code||'')?e.code:'CHECK_CONFIGURATION');process.exitCode=1;}
finally{await pool?.end();}
