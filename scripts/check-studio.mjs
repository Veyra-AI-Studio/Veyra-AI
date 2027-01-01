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
  const {StudioSuite,isStudioRequest,studioMode}=await import(pathToFileURL(file));
  for(const [mode,markers] of Object.entries({chat:['What can I help you with?','Free on-device model','Your message','studio-chat-settings'],characters:['Character gallery','Send message','Model settings'],writing:['Writing workflow','Working material','Generated text'],compare:['Compare responses','Model A','Model B'],design:['Design canvas','Export PNG','Motion clip'],photo:['Photo editor','Upload','Export edited PNG'],images:['AI image inference','API key','Save generated PNG'],creative:['Character gallery'],media:['Design canvas','Motion clip']})){
    globalThis.location={search:'?studio='+mode};assert.equal(isStudioRequest(),true);
    const markup=renderToStaticMarkup(createElement(StudioSuite,{portable:true}));
    for(const marker of markers)assert.ok(markup.toLowerCase().includes(marker.toLowerCase()),mode+' missing '+marker);
    assert.match(markup,/Session-only/);assert.match(markup,/aria-label="Studio tools"/);assert.match(markup,/aria-label="Mobile Studio tools"/);assert.match(markup,/aria-current="page"/);assert.match(markup,/More Veyra tools/);assert.match(markup,/href="\/\?studio=chat"/);assert.doesNotMatch(markup,/api[_-]?key=[^&" ]+/i);
  }
  assert.equal(studioMode('creative').id,'characters');assert.equal(studioMode('media').id,'design');assert.equal(studioMode('unknown').id,'chat');
  const css=readFileSync('app/studio-suite.css','utf8');assert.match(css,/grid-template-columns:230px minmax\(0,1fr\)/);assert.match(css,/@media\(max-width:780px\)/);assert.match(css,/@media\(max-width:460px\)/);
  globalThis.location={search:'?page=home'};assert.equal(isStudioRequest(),false);
  assert.match(readFileSync('app/client.tsx','utf8'),/isStudioRequest\(\).*StudioSuite/);
  assert.match(readFileSync('app/portable.tsx','utf8'),/StudioSuite portable/);
  console.log('Studio guest routes, all seven tools, aliases, grouped navigation, responsive rules and portable entry markup passed.');
}finally{rmSync(folder,{recursive:true,force:true})}
