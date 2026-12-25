import test from 'node:test';
import assert from 'node:assert/strict';
import {registerMember} from './member-postgres.mjs';
const input={id:'member_'+'a'.repeat(32),username:'tester',salt:'a'.repeat(32),hash:'b'.repeat(64),invite:'A'.repeat(43)};
function fixture({valid=true,duplicate=false}={}) {
 const calls=[];
 const client={async query(sql,args){calls.push(sql);if(sql.startsWith('SELECT')){assert.equal(args[0].length,32);return {rows:[{id:valid?'invite-id':null}]};}if(sql.startsWith('INSERT')&&duplicate)throw Object.assign(new Error('duplicate'),{code:'23505'});return {};},release(){calls.push('release');}};
 return {calls,pool:{async connect(){return client;}}};
}
test('valid invite commits account and redemption together',async()=>{const {calls,pool}=fixture();assert.equal(await registerMember(pool,input),true);assert.deepEqual(calls.map(x=>x.split(' ')[0]),['BEGIN','SELECT','INSERT','COMMIT','release']);});
test('invalid invite rolls back without account insertion',async()=>{const {calls,pool}=fixture({valid:false});assert.equal(await registerMember(pool,input),false);assert.deepEqual(calls.map(x=>x.split(' ')[0]),['BEGIN','SELECT','ROLLBACK','release']);});
test('duplicate account rolls back redemption',async()=>{const {calls,pool}=fixture({duplicate:true});assert.equal(await registerMember(pool,input),false);assert.deepEqual(calls.map(x=>x.split(' ')[0]),['BEGIN','SELECT','INSERT','ROLLBACK','release']);});
test('malformed token never connects',async()=>{assert.equal(await registerMember({connect(){throw Error('unexpected');}},{...input,invite:'bad'}),false);});
