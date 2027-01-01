import assert from 'node:assert/strict';
import {mkdtempSync,rmSync,readFileSync} from 'node:fs';
import {resolve,join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {build} from 'esbuild';
import {createElement} from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
const folder=mkdtempSync(resolve('scripts/.studio-check-'));
try{
  const file=join(folder,'studio.mjs');
  await build({entryPoints:['app/studio-suite.tsx'],bundle:true,platform:'node',format:'esm',packages:'external',jsx:'automatic',outfile:file});
  const {StudioSuite,isStudioRequest}=await import(pathToFileURL(file));
  for(const [mode,markers] of Object.entries({chat:['Start a conversation','Free on-device model','Your message'],creative:['Characters','Writing Desk'],compare:['One prompt. Two perspectives.','Model A','Model B'],media:['Image studio','Photo editor']})){
    globalThis.location={search:'?studio='+mode};assert.equal(isStudioRequest(),true);
    const markup=renderToStaticMarkup(createElement(StudioSuite,{portable:true}));
    for(const marker of markers)assert.ok(markup.toLowerCase().includes(marker.toLowerCase()),mode+' missing '+marker);
    assert.match(markup,/Session-only/);assert.match(markup,/href="\/\?studio=chat"/);assert.doesNotMatch(markup,/api[_-]?key=[^&" ]+/i);
  }
  globalThis.location={search:'?page=home'};assert.equal(isStudioRequest(),false);
  assert.match(readFileSync('app/client.tsx','utf8'),/isStudioRequest\(\).*StudioSuite/);
  assert.match(readFileSync('app/portable.tsx','utf8'),/StudioSuite portable/);
  console.log('Studio guest routes, all four modes and portable entry markup passed.');
}finally{rmSync(folder,{recursive:true,force:true})}
