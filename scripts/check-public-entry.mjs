// Public gateway rendering and publication link checks; no provider calls or accounts created.
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { build } from 'esbuild';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

const folder=mkdtempSync(resolve('scripts/.entry-check-'));
try{
  const file=join(folder,'access.mjs');
  await build({entryPoints:['app/access-choices.tsx'],bundle:true,platform:'node',format:'esm',packages:'external',jsx:'automatic',outfile:file});
  const {AccessChoices}=await import(pathToFileURL(file));
  const page=options=>renderToStaticMarkup(createElement(AccessChoices,{signin:'/login?return_to=%2F',signedIn:false,registration:false,...options}));
  const closed=page({});
  assert.match(closed,/ACCOUNT REQUIRED/);
  assert.match(closed,/NO ACCOUNT REQUIRED/);
  assert.match(closed,/href="\/login\?return_to=%2F"/);
  assert.match(closed,/Registration is currently closed/);
  assert.doesNotMatch(closed,/href="\/register"/);
  assert.match(closed,/href="\/\?page=download"/);
  assert.match(closed,/On a phone or tablet\?/);
  const enabled=page({registration:true});
  assert.match(enabled,/href="\/register"/);
  assert.match(enabled,/invitation may be required/);
  const active=page({signedIn:true,registration:true});
  assert.match(active,/Open Cloud workspace/);
  assert.doesNotMatch(active,/href="\/register"/);
  const failed=page({error:true,registration:true});
  assert.match(failed,/Retry connection/);
  assert.doesNotMatch(failed,/href="\/register"/);
  assert.match(failed,/href="\/\?page=download"/);
  const docs=readFileSync('docs/index.html','utf8');
  for(const url of ['https://veyra-ai-vn8e.onrender.com/login','https://veyra-ai-vn8e.onrender.com/?page=home','https://github.com/Veyra-AI-Studio/Veyra-AI/releases','Veyra-Local.zip'])assert.ok(docs.includes('href="'+url+'"'));
  for(const id of ['access','local-access','setup','updates','demo'])assert.ok(docs.includes('id="'+id+'"'));
  assert.match(docs,/Cloud requires an account\. Local does not/);
  assert.match(docs,/Desktop downloads are not iOS or Android apps/);
  assert.doesNotMatch(docs,/veyra-auth-preview\.onrender\.com/);
  assert.match(readFileSync('public/index.html','utf8'),/href="\/access-choices.css"/);
  assert.match(readFileSync('public/access-choices.css','utf8'),/@media\(max-width:700px\)/);
  console.log('Public landing links, Cloud account states, desktop-only Local, and responsive access card markup passed.');
}finally{rmSync(folder,{recursive:true,force:true});}
