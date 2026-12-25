export async function hostedMemberPool(env=process.env) {
 if(env.VEYRA_MEMBER_STORAGE!=='postgres') return null;
 for(const key of ['DB_HOST','DB_PORT','DB_NAME','DB_USER','DB_PASSWORD','DB_CA_CERT']) {
  if(!env[key]) throw new Error('Hosted member database configuration incomplete');
 }
 if(env.DB_SSL!=='true'||env.DB_USER!=='veyra_public') throw new Error('Restricted TLS database credentials required');
 const port=Number(env.DB_PORT);
 if(!Number.isInteger(port)||port<1||port>65535) throw new Error('Invalid database port');
 const {Pool}=await import('pg');
 const pool=new Pool({host:env.DB_HOST,port,database:env.DB_NAME,user:env.DB_USER,password:env.DB_PASSWORD,ssl:{ca:env.DB_CA_CERT.replace(/\\n/g,'\n'),rejectUnauthorized:true},max:2,connectionTimeoutMillis:5000,idleTimeoutMillis:10000});
 pool.on('error',()=>console.error('Member database connection error'));
 try {
  await pool.query('SELECT 1');
  return pool;
 } catch(error) {
  await pool.end();
  throw new Error('Hosted member database unavailable');
 }
}
